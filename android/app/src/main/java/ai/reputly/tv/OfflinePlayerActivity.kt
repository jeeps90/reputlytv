package ai.reputly.tv

import android.app.Activity
import android.graphics.BitmapFactory
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.util.Log
import android.view.KeyEvent
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.widget.Button
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import android.app.AlertDialog
import android.os.Environment
import androidx.media3.common.MediaItem
import androidx.media3.common.Player
import androidx.media3.common.PlaybackException
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.ui.PlayerView
import ai.reputly.tv.data.*
import ai.reputly.tv.sync.DeviceSyncRepository
import ai.reputly.tv.sync.HeartbeatRequest
import ai.reputly.tv.sync.MediaSyncWorker
import ai.reputly.tv.sync.NetworkConnectivityMonitor
import ai.reputly.tv.sync.StorageCleanup
import ai.reputly.tv.sync.SyncEvents
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.collectLatest
import java.io.File
import java.text.SimpleDateFormat
import java.util.*

class OfflinePlayerActivity : Activity(), KioskManager.DiagnosticsCallback {

    companion object {
        private const val TAG = "OfflinePlayer"
        private const val HEARTBEAT_INTERVAL = 60_000L
        private const val PLAYLIST_REFRESH_INTERVAL = 30_000L
        private const val VIDEO_START_TIMEOUT_MS = 10_000L
        private const val MAX_CONSECUTIVE_FAILURES = 5
        private const val ERROR_RETENTION_HOURS = 24L
        private const val SCHEDULE_CHECK_INTERVAL = 60_000L
        private const val STALL_THRESHOLD_MS = 300_000L // 5 minutes
        private const val STALL_CHECK_INTERVAL_MS = 60_000L // Check every minute
    }

    private var rootLayout: FrameLayout? = null
    private var playerView: PlayerView? = null
    private var imageView: ImageView? = null
    private var waitingSyncOverlay: LinearLayout? = null
    private var diagnosticsOverlay: ScrollView? = null

    private var diagnosticsScreenInfo: TextView? = null
    private var diagnosticsPlaylistInfo: TextView? = null
    private var diagnosticsCurrentMedia: TextView? = null
    private var diagnosticsSyncStatus: TextView? = null
    private var diagnosticsLastSyncResult: TextView? = null
    private var diagnosticsStorageInfo: TextView? = null
    private var diagnosticsVersionInfo: TextView? = null
    private var diagnosticsUpdateInfo: TextView? = null
    private var diagnosticsScheduleInfo: TextView? = null
    private var diagnosticsFailedMediaList: TextView? = null
    
    private var btnForceSync: Button? = null
    private var btnClearCache: Button? = null
    private var btnClearMedia: Button? = null
    private var btnExportLogs: Button? = null
    
    private var isWithinScheduledHours = true
    private var scheduleRules: List<LocalScheduleRule> = emptyList()

    private var exoPlayer: ExoPlayer? = null
    private var wakeLock: PowerManager.WakeLock? = null
    private var kioskManager: KioskManager? = null
    private var networkConnectivityMonitor: NetworkConnectivityMonitor? = null

    private val handler = Handler(Looper.getMainLooper())
    private val scope = CoroutineScope(Dispatchers.Main + SupervisorJob())

    private lateinit var db: AppDatabase
    private lateinit var syncRepository: DeviceSyncRepository
    private lateinit var storageCleanup: StorageCleanup

    private var currentPlaylist: List<PlaylistItemWithMedia> = emptyList()
    private var currentIndex = 0
    private var screenId: Int = 0
    private var screenToken: String = ""
    private var screenRotation: Int = 0
    private var isActivityDestroyed = false
    private var isDiagnosticsVisible = false

    private var consecutiveFailures = 0
    private var isPlayingDefaultAsset = false
    private var videoStartTimeout: java.lang.Runnable? = null
    private var isVideoStarted = false
    private var syncEventJob: Job? = null
    private var pendingImageAdvance: java.lang.Runnable? = null
    
    private lateinit var deviceLogger: DeviceLogger
    private var loopCount = 0
    private var lastAdvanceTime = 0L
    private var stallCheckHandler: Handler? = null
    private var stallCount = 0

    private val heartbeatRunnable = object : Runnable {
        override fun run() {
            if (!isActivityDestroyed) {
                sendHeartbeat()
                handler.postDelayed(this, HEARTBEAT_INTERVAL)
            }
        }
    }

    private val playlistRefreshRunnable = object : Runnable {
        override fun run() {
            if (!isActivityDestroyed) {
                refreshPlaylist()
                handler.postDelayed(this, PLAYLIST_REFRESH_INTERVAL)
            }
        }
    }
    
    private val scheduleCheckRunnable = object : Runnable {
        override fun run() {
            if (!isActivityDestroyed) {
                checkScheduleAndManagePower()
                handler.postDelayed(this, SCHEDULE_CHECK_INTERVAL)
            }
        }
    }
    
    private fun startSyncEventListener() {
        syncEventJob?.cancel()
        syncEventJob = scope.launch {
            SyncEvents.syncCompleted.collectLatest { event ->
                if (BuildConfig.DEBUG) Log.d(TAG, "Received sync completed event: downloaded=${event.mediaDownloaded}, deleted=${event.mediaDeleted}")
                onSyncCompleted(event.mediaDownloaded, event.mediaDeleted)
            }
        }
        if (BuildConfig.DEBUG) Log.d(TAG, "SyncEvents listener started")
    }
    
    private fun onSyncCompleted(mediaDownloaded: Int, mediaDeleted: Int) {
        if (BuildConfig.DEBUG) Log.d(TAG, "Sync completed - reloading playlist (downloaded=$mediaDownloaded, deleted=$mediaDeleted)")
        
        scope.launch {
            try {
                if (screenId == 0) {
                    if (BuildConfig.DEBUG) Log.d(TAG, "No screen configured yet, skipping playlist reload")
                    loadScreenAndStartPlayback()
                    return@launch
                }
                
                val playlist = withContext(Dispatchers.IO) {
                    db.playlistItemDao().getPlayableItemsWithMedia(screenId)
                }
                
                // Verify files actually exist on disk
                val verifiedPlaylist = playlist.filter { item ->
                    val localPath = item.media.localPath
                    localPath != null && File(localPath).exists()
                }
                
                val filteredPlaylist = filterBySchedule(verifiedPlaylist)
                
                if (BuildConfig.DEBUG) Log.d(TAG, "Reloaded playlist after sync: ${filteredPlaylist.size} items (was ${currentPlaylist.size})")
                
                if (filteredPlaylist.isEmpty()) {
                    if (currentPlaylist.isNotEmpty() || isPlayingDefaultAsset) {
                        if (BuildConfig.DEBUG) Log.d(TAG, "Playlist now empty, switching to default asset")
                        currentPlaylist = emptyList()
                        if (!tryFallbackToDefaultAsset()) {
                            showWaitingOverlay()
                        }
                    }
                    return@launch
                }
                
                // Check if playlist actually changed
                val currentMediaIds = currentPlaylist.map { it.media.remoteId }.toSet()
                val newMediaIds = filteredPlaylist.map { it.media.remoteId }.toSet()
                val playlistChanged = currentMediaIds != newMediaIds || 
                    filteredPlaylist.size != currentPlaylist.size ||
                    isPlayingDefaultAsset
                
                if (playlistChanged) {
                    if (BuildConfig.DEBUG) Log.d(TAG, "Playlist changed - restarting playback")
                    
                    // Stop current playback
                    exoPlayer?.stop()
                    pendingImageAdvance?.let { handler.removeCallbacks(it) }
                    cancelVideoStartTimeout()
                    
                    // Update state
                    currentPlaylist = filteredPlaylist
                    currentIndex = 0
                    consecutiveFailures = 0
                    isPlayingDefaultAsset = false
                    
                    hideWaitingOverlay()
                    
                    // Ensure player is initialized
                    if (exoPlayer == null) {
                        initializeExoPlayer()
                    }
                    
                    // Start playback
                    playCurrentItem()
                    
                    if (BuildConfig.DEBUG) Log.d(TAG, "Playback restarted with new playlist")
                } else {
                    if (BuildConfig.DEBUG) Log.d(TAG, "Playlist unchanged after sync - ensuring playback is active")
                    // Even if playlist is unchanged, ensure image timer is active
                    // This handles edge case where timer was lost but playlist stayed same
                    ensurePlaybackActive()
                }
                
            } catch (e: Exception) {
                Log.e(TAG, "Error reloading playlist after sync: ${e.message}", e)
            }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        
        // Prevent screenshots and screen recording in production
        if (!BuildConfig.DEBUG) {
            window.setFlags(
                WindowManager.LayoutParams.FLAG_SECURE,
                WindowManager.LayoutParams.FLAG_SECURE
            )
        }
        
        if (BuildConfig.DEBUG) Log.d(TAG, "OfflinePlayerActivity onCreate")

        setContentView(R.layout.activity_offline_player)

        db = AppDatabase.getInstance(this)
        syncRepository = DeviceSyncRepository(this)
        storageCleanup = StorageCleanup(this)
        deviceLogger = DeviceLogger.getInstance(this)
        deviceLogger.logAppStarted()
        kioskManager = KioskManager(this).apply {
            setDiagnosticsCallback(this@OfflinePlayerActivity)
        }

        bindViews()
        setupFullscreen()
        acquireWakeLock()

        scope.launch(Dispatchers.IO) {
            storageCleanup.ensureDefaultAssetExists()
            cleanupOldErrors()
        }

        networkConnectivityMonitor = NetworkConnectivityMonitor(this).apply {
            start()
        }
        if (BuildConfig.DEBUG) Log.d(TAG, "NetworkConnectivityMonitor started")

        // Listen for sync completion events to reload playlist
        startSyncEventListener()

        MediaSyncWorker.enqueueOneTimeSync(this)
        MediaSyncWorker.enqueuePeriodicSync(this)

        loadScreenAndStartPlayback()
    }

    private fun bindViews() {
        rootLayout = findViewById(R.id.rootLayout)
        playerView = findViewById(R.id.player_view)
        imageView = findViewById(R.id.image_view)
        waitingSyncOverlay = findViewById(R.id.waitingSyncOverlay)
        diagnosticsOverlay = findViewById(R.id.diagnosticsOverlay)

        diagnosticsScreenInfo = findViewById(R.id.diagnosticsScreenInfo)
        diagnosticsPlaylistInfo = findViewById(R.id.diagnosticsPlaylistInfo)
        diagnosticsCurrentMedia = findViewById(R.id.diagnosticsCurrentMedia)
        diagnosticsSyncStatus = findViewById(R.id.diagnosticsSyncStatus)
        diagnosticsLastSyncResult = findViewById(R.id.diagnosticsLastSyncResult)
        diagnosticsStorageInfo = findViewById(R.id.diagnosticsStorageInfo)
        diagnosticsVersionInfo = findViewById(R.id.diagnosticsVersionInfo)
        diagnosticsUpdateInfo = findViewById(R.id.diagnosticsUpdateInfo)
        diagnosticsScheduleInfo = findViewById(R.id.diagnosticsScheduleInfo)
        diagnosticsFailedMediaList = findViewById(R.id.diagnosticsFailedMediaList)
        
        btnForceSync = findViewById(R.id.btnForceSync)
        btnClearCache = findViewById(R.id.btnClearCache)
        btnClearMedia = findViewById(R.id.btnClearMedia)
        btnExportLogs = findViewById(R.id.btnExportLogs)
        
        setupDiagnosticsButtons()
    }
    
    private fun setupDiagnosticsButtons() {
        btnForceSync?.setOnClickListener {
            if (BuildConfig.DEBUG) Log.d(TAG, "Force sync triggered from diagnostics")
            MediaSyncWorker.enqueueOneTimeSync(this)
            Toast.makeText(this, "Sync started...", Toast.LENGTH_SHORT).show()
        }
        
        btnClearCache?.setOnClickListener {
            if (BuildConfig.DEBUG) Log.d(TAG, "Clear cache triggered from diagnostics")
            scope.launch(Dispatchers.IO) {
                try {
                    storageCleanup.cleanupTempFiles()
                    withContext(Dispatchers.Main) {
                        Toast.makeText(this@OfflinePlayerActivity, "Cache cleared", Toast.LENGTH_SHORT).show()
                    }
                } catch (e: Exception) {
                    Log.e(TAG, "Failed to clear cache: ${e.message}")
                }
            }
        }
        
        btnClearMedia?.setOnClickListener {
            showClearMediaConfirmation()
        }
        
        btnExportLogs?.setOnClickListener {
            exportLogsToFile()
        }
    }
    
    private fun showClearMediaConfirmation() {
        AlertDialog.Builder(this)
            .setTitle("Clear All Media")
            .setMessage("This will delete all downloaded media. The app will re-download content on next sync. Continue?")
            .setPositiveButton("Clear") { _, _ ->
                scope.launch(Dispatchers.IO) {
                    try {
                        clearAllMedia()
                        withContext(Dispatchers.Main) {
                            Toast.makeText(this@OfflinePlayerActivity, "Media cleared. Syncing...", Toast.LENGTH_LONG).show()
                            MediaSyncWorker.enqueueOneTimeSync(this@OfflinePlayerActivity)
                        }
                    } catch (e: Exception) {
                        Log.e(TAG, "Failed to clear media: ${e.message}")
                    }
                }
            }
            .setNegativeButton("Cancel", null)
            .show()
    }
    
    private suspend fun clearAllMedia() {
        val mediaDir = File(filesDir, "media")
        if (mediaDir.exists()) {
            mediaDir.listFiles()?.forEach { file ->
                if (!file.name.contains("default")) {
                    file.delete()
                }
            }
        }
        db.mediaDao().getAll().forEach { media ->
            if (!media.isDefaultAsset && !media.isProtected) {
                db.mediaDao().delete(media.id)
            }
        }
        db.playlistItemDao().deleteByScreenId(screenId)
        if (BuildConfig.DEBUG) Log.d(TAG, "All media cleared")
    }
    
    private fun exportLogsToFile() {
        scope.launch(Dispatchers.IO) {
            try {
                val logDir = getExternalFilesDir(Environment.DIRECTORY_DOCUMENTS)
                val logFile = File(logDir, "reputly_tv_logs_${System.currentTimeMillis()}.txt")
                
                val logBuilder = StringBuilder()
                logBuilder.appendLine("=== Reputly TV Diagnostic Log ===")
                logBuilder.appendLine("Exported: ${SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.US).format(Date())}")
                logBuilder.appendLine("App Version: ${BuildConfig.VERSION_NAME} (${BuildConfig.VERSION_CODE})")
                logBuilder.appendLine()
                
                val screen = db.screenDao().getById(screenId)
                logBuilder.appendLine("=== Screen Info ===")
                logBuilder.appendLine("Screen ID: $screenId")
                logBuilder.appendLine("Screen Name: ${screen?.name ?: "Unknown"}")
                logBuilder.appendLine("Screen Token: ${screen?.token ?: "Unknown"}")
                logBuilder.appendLine()
                
                logBuilder.appendLine("=== Sync Status ===")
                val syncStatus = db.syncMetadataDao().getValue(SyncMetadata.KEY_SYNC_STATUS)
                val lastSync = db.syncMetadataDao().getValue(SyncMetadata.KEY_LAST_SYNC)
                val syncError = db.syncMetadataDao().getValue(SyncMetadata.KEY_SYNC_ERROR)
                logBuilder.appendLine("Status: $syncStatus")
                logBuilder.appendLine("Last Sync: ${lastSync?.toLongOrNull()?.let { SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.US).format(Date(it)) } ?: "Never"}")
                logBuilder.appendLine("Last Error: ${syncError ?: "None"}")
                logBuilder.appendLine()
                
                logBuilder.appendLine("=== Playback Errors (Last 24h) ===")
                val errors = db.playbackErrorDao().getAll().take(50)
                if (errors.isEmpty()) {
                    logBuilder.appendLine("No errors")
                } else {
                    errors.forEach { error ->
                        logBuilder.appendLine("[${SimpleDateFormat("HH:mm:ss", Locale.US).format(Date(error.timestamp))}] ${error.errorType}: ${error.mediaFilename} - ${error.errorMessage}")
                    }
                }
                logBuilder.appendLine()
                
                logBuilder.appendLine("=== Media Status ===")
                val allMedia = db.mediaDao().getAll()
                logBuilder.appendLine("Total media items: ${allMedia.size}")
                logBuilder.appendLine("Downloaded: ${allMedia.count { it.downloadStatus == LocalMedia.STATUS_COMPLETE }}")
                logBuilder.appendLine("Pending: ${allMedia.count { it.downloadStatus == LocalMedia.STATUS_PENDING }}")
                logBuilder.appendLine("Failed: ${allMedia.count { it.downloadStatus == LocalMedia.STATUS_FAILED }}")
                
                logFile.writeText(logBuilder.toString())
                
                withContext(Dispatchers.Main) {
                    Toast.makeText(this@OfflinePlayerActivity, "Logs exported to: ${logFile.name}", Toast.LENGTH_LONG).show()
                    if (BuildConfig.DEBUG) Log.d(TAG, "Logs exported to: ${logFile.absolutePath}")
                }
            } catch (e: Exception) {
                Log.e(TAG, "Failed to export logs: ${e.message}")
                withContext(Dispatchers.Main) {
                    Toast.makeText(this@OfflinePlayerActivity, "Failed to export logs", Toast.LENGTH_SHORT).show()
                }
            }
        }
    }
    
    private fun checkScheduleAndManagePower() {
        scope.launch {
            try {
                val rules = withContext(Dispatchers.IO) {
                    db.scheduleRuleDao().getActiveByScreenId(screenId)
                }
                scheduleRules = rules
                
                val wasWithinSchedule = isWithinScheduledHours
                isWithinScheduledHours = isCurrentlyWithinSchedule(rules)
                
                if (wasWithinSchedule && !isWithinScheduledHours) {
                    if (BuildConfig.DEBUG) Log.d(TAG, "Outside scheduled hours, releasing wake lock")
                    releaseWakeLock()
                    exoPlayer?.pause()
                } else if (!wasWithinSchedule && isWithinScheduledHours) {
                    if (BuildConfig.DEBUG) Log.d(TAG, "Within scheduled hours, acquiring wake lock")
                    acquireWakeLock()
                    if (currentPlaylist.isNotEmpty()) {
                        exoPlayer?.play()
                    }
                }
            } catch (e: Exception) {
                Log.e(TAG, "Error checking schedule: ${e.message}")
            }
        }
    }
    
    private fun isCurrentlyWithinSchedule(rules: List<LocalScheduleRule>): Boolean {
        if (rules.isEmpty()) return true
        
        val now = Calendar.getInstance()
        val currentDay = now.get(Calendar.DAY_OF_WEEK)
        val currentTimeStr = SimpleDateFormat("HH:mm", Locale.US).format(now.time)
        
        for (rule in rules) {
            val ruleDays = rule.daysOfWeek.split(",").mapNotNull { it.trim().toIntOrNull() }
            if (currentDay in ruleDays) {
                if (currentTimeStr >= rule.startTime && currentTimeStr <= rule.endTime) {
                    return true
                }
            }
        }
        return false
    }
    
    private fun releaseWakeLock() {
        try {
            wakeLock?.let {
                if (it.isHeld) {
                    it.release()
                    if (BuildConfig.DEBUG) Log.d(TAG, "WakeLock released")
                }
            }
        } catch (e: Exception) {
            Log.e(TAG, "Failed to release WakeLock: ${e.message}")
        }
    }

    private fun setupFullscreen() {
        window.addFlags(
            WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON or
            WindowManager.LayoutParams.FLAG_FULLSCREEN
        )

        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.R) {
            window.insetsController?.let {
                it.hide(WindowInsets.Type.statusBars() or WindowInsets.Type.navigationBars())
                it.systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            }
        } else {
            @Suppress("DEPRECATION")
            window.decorView.systemUiVisibility = (
                View.SYSTEM_UI_FLAG_FULLSCREEN or
                View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY or
                View.SYSTEM_UI_FLAG_LAYOUT_STABLE or
                View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN or
                View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
            )
        }
    }

    private fun acquireWakeLock() {
        try {
            val powerManager = getSystemService(POWER_SERVICE) as PowerManager
            wakeLock = powerManager.newWakeLock(
                PowerManager.FULL_WAKE_LOCK or PowerManager.ACQUIRE_CAUSES_WAKEUP,
                "ReputlyTV:OfflinePlayer"
            )
            wakeLock?.acquire(24 * 60 * 60 * 1000L)
            if (BuildConfig.DEBUG) Log.d(TAG, "WakeLock acquired")
        } catch (e: Exception) {
            Log.e(TAG, "Failed to acquire WakeLock: ${e.message}")
        }
    }

    private fun loadScreenAndStartPlayback() {
        scope.launch {
            try {
                val screen = withContext(Dispatchers.IO) {
                    db.screenDao().getFirst()
                }

                if (screen == null) {
                    if (BuildConfig.DEBUG) Log.d(TAG, "No screen configured, showing waiting overlay")
                    showWaitingOverlay()
                    handler.postDelayed({ loadScreenAndStartPlayback() }, 5000)
                    return@launch
                }

                screenId = screen.id
                screenToken = screen.token
                screenRotation = screen.rotation

                applyRotation(screenRotation)

                val playlist = withContext(Dispatchers.IO) {
                    db.playlistItemDao().getPlayableItemsWithMedia(screenId)
                }

                // Verify files actually exist on disk (cold-start protection)
                val verifiedPlaylist = playlist.filter { item ->
                    val localPath = item.media.localPath
                    if (localPath != null && File(localPath).exists()) {
                        true
                    } else {
                        Log.w(TAG, "Skipping missing file: ${item.media.filenameOriginal} (${localPath})")
                        false
                    }
                }
                
                val filteredPlaylist = filterBySchedule(verifiedPlaylist)

                if (filteredPlaylist.isEmpty()) {
                    if (BuildConfig.DEBUG) Log.d(TAG, "No playable items, attempting fallback to default asset")
                    if (!tryFallbackToDefaultAsset()) {
                        showWaitingOverlay()
                    }
                    handler.postDelayed({ loadScreenAndStartPlayback() }, 5000)
                    return@launch
                }

                currentPlaylist = filteredPlaylist
                currentIndex = 0
                consecutiveFailures = 0
                isPlayingDefaultAsset = false
                loopCount = 0
                lastAdvanceTime = System.currentTimeMillis()

                hideWaitingOverlay()
                initializeExoPlayer()
                
                // Log playback started
                deviceLogger.logPlaybackStarted(filteredPlaylist.size, !networkConnectivityMonitor!!.isOnline())
                
                playCurrentItem()
                startStallDetection()

                handler.post(heartbeatRunnable)
                handler.postDelayed(playlistRefreshRunnable, PLAYLIST_REFRESH_INTERVAL)
                handler.post(scheduleCheckRunnable)

            } catch (e: Exception) {
                Log.e(TAG, "Error loading screen: ${e.message}", e)
                logPlaybackError(0, "unknown", PlaybackError.TYPE_PLAYLIST_FAILED, e.message ?: "Unknown error")
                if (!tryFallbackToDefaultAsset()) {
                    showWaitingOverlay()
                }
                handler.postDelayed({ loadScreenAndStartPlayback() }, 5000)
            }
        }
    }

    private fun applyRotation(rotation: Int) {
        rootLayout?.rotation = when (rotation) {
            90 -> 90f
            180 -> 180f
            270 -> 270f
            else -> 0f
        }
    }

    private fun filterBySchedule(playlist: List<PlaylistItemWithMedia>): List<PlaylistItemWithMedia> {
        val now = Calendar.getInstance()
        val currentDay = now.get(Calendar.DAY_OF_WEEK)
        val currentTimeStr = SimpleDateFormat("HH:mm", Locale.US).format(now.time)

        return playlist.filter { item ->
            val playlistItem = item.playlistItem

            if (!playlistItem.isScheduled) {
                return@filter true
            }

            val scheduleDays = playlistItem.scheduleDays
            if (!scheduleDays.isNullOrEmpty()) {
                val days = scheduleDays.split(",").mapNotNull { it.trim().toIntOrNull() }
                if (days.isNotEmpty() && currentDay !in days) {
                    return@filter false
                }
            }

            val startTime = playlistItem.scheduleStartTime
            val endTime = playlistItem.scheduleEndTime

            if (!startTime.isNullOrEmpty() && !endTime.isNullOrEmpty()) {
                if (currentTimeStr < startTime || currentTimeStr > endTime) {
                    return@filter false
                }
            }

            true
        }
    }

    private fun initializeExoPlayer() {
        if (exoPlayer != null) return

        exoPlayer = ExoPlayer.Builder(this).build().apply {
            addListener(object : Player.Listener {
                override fun onPlaybackStateChanged(playbackState: Int) {
                    when (playbackState) {
                        Player.STATE_READY -> {
                            cancelVideoStartTimeout()
                            isVideoStarted = true
                            consecutiveFailures = 0
                            if (BuildConfig.DEBUG) Log.d(TAG, "Video playback started successfully")
                        }
                        Player.STATE_ENDED -> {
                            cancelVideoStartTimeout()
                            advanceToNextItem()
                        }
                        Player.STATE_BUFFERING -> {
                            if (BuildConfig.DEBUG) Log.d(TAG, "Video buffering...")
                        }
                        Player.STATE_IDLE -> {
                            if (BuildConfig.DEBUG) Log.d(TAG, "Player idle")
                        }
                    }
                }

                override fun onPlayerError(error: PlaybackException) {
                    cancelVideoStartTimeout()
                    handlePlaybackError(error)
                }

                override fun onIsPlayingChanged(isPlaying: Boolean) {
                    if (isPlaying && !isVideoStarted) {
                        cancelVideoStartTimeout()
                        isVideoStarted = true
                        consecutiveFailures = 0
                    }
                }
            })
        }

        playerView?.player = exoPlayer
    }

    private fun handlePlaybackError(error: PlaybackException) {
        val currentMedia = currentPlaylist.getOrNull(currentIndex)?.media
        val mediaRemoteId = currentMedia?.remoteId ?: 0
        val filename = currentMedia?.filenameOriginal ?: "unknown"
        
        Log.e(TAG, "ExoPlayer error for $filename: ${error.message} (code: ${error.errorCode})")
        
        val errorMessage = when (error.errorCode) {
            PlaybackException.ERROR_CODE_IO_FILE_NOT_FOUND -> "File not found"
            PlaybackException.ERROR_CODE_IO_NETWORK_CONNECTION_FAILED -> "Network error"
            PlaybackException.ERROR_CODE_DECODER_INIT_FAILED -> "Decoder init failed"
            PlaybackException.ERROR_CODE_DECODER_QUERY_FAILED -> "Decoder query failed"
            PlaybackException.ERROR_CODE_DECODING_FAILED -> "Decoding failed"
            PlaybackException.ERROR_CODE_AUDIO_TRACK_INIT_FAILED -> "Audio track init failed"
            PlaybackException.ERROR_CODE_PARSING_CONTAINER_UNSUPPORTED -> "Unsupported format"
            else -> error.message ?: "Unknown playback error"
        }
        
        logPlaybackError(mediaRemoteId, filename, PlaybackError.TYPE_EXOPLAYER_ERROR, errorMessage)
        
        consecutiveFailures++
        if (BuildConfig.DEBUG) Log.d(TAG, "Consecutive failures: $consecutiveFailures/$MAX_CONSECUTIVE_FAILURES")
        
        if (consecutiveFailures >= MAX_CONSECUTIVE_FAILURES && !isPlayingDefaultAsset) {
            Log.w(TAG, "Too many consecutive failures, falling back to default asset")
            logPlaybackError(0, "playlist", PlaybackError.TYPE_PLAYLIST_FAILED, 
                "Playlist failed after $MAX_CONSECUTIVE_FAILURES consecutive errors")
            tryFallbackToDefaultAsset()
        } else {
            advanceToNextItem()
        }
    }

    private fun startVideoStartTimeout() {
        cancelVideoStartTimeout()
        isVideoStarted = false
        
        videoStartTimeout = Runnable {
            if (!isVideoStarted && !isActivityDestroyed) {
                val currentMedia = currentPlaylist.getOrNull(currentIndex)?.media
                Log.w(TAG, "Video start timeout for: ${currentMedia?.filenameOriginal}")
                
                logPlaybackError(
                    currentMedia?.remoteId ?: 0,
                    currentMedia?.filenameOriginal ?: "unknown",
                    PlaybackError.TYPE_TIMEOUT,
                    "Video did not start within ${VIDEO_START_TIMEOUT_MS / 1000} seconds"
                )
                
                consecutiveFailures++
                if (consecutiveFailures >= MAX_CONSECUTIVE_FAILURES && !isPlayingDefaultAsset) {
                    tryFallbackToDefaultAsset()
                } else {
                    advanceToNextItem()
                }
            }
        }
        
        handler.postDelayed(videoStartTimeout!!, VIDEO_START_TIMEOUT_MS)
    }

    private fun cancelVideoStartTimeout() {
        videoStartTimeout?.let { handler.removeCallbacks(it) }
        videoStartTimeout = null
    }

    /**
     * Ensures playback is active - re-arms image timer if needed.
     * Called when playlist hasn't changed but we need to verify timer is running.
     */
    private fun ensurePlaybackActive() {
        if (currentPlaylist.isEmpty() || isActivityDestroyed) return
        
        val currentItem = currentPlaylist.getOrNull(currentIndex) ?: return
        
        // If current item is an image and visible, ensure timer is armed
        if (currentItem.media.isImage && imageView?.visibility == View.VISIBLE) {
            // Check if timer is already pending
            if (pendingImageAdvance == null) {
                if (BuildConfig.DEBUG) Log.d(TAG, "ensurePlaybackActive: Re-arming lost image timer")
                val displayDuration = currentItem.playlistItem.displayDuration
                val advanceRunnable = java.lang.Runnable {
                    if (!isActivityDestroyed) {
                        advanceToNextItem()
                    }
                }
                pendingImageAdvance = advanceRunnable
                handler.postDelayed(advanceRunnable, displayDuration * 1000L)
            }
        }
        
        // If current item is a video, ensure ExoPlayer is playing
        if (currentItem.media.isVideo && playerView?.visibility == View.VISIBLE) {
            if (exoPlayer?.isPlaying != true) {
                if (BuildConfig.DEBUG) Log.d(TAG, "ensurePlaybackActive: Resuming paused video")
                exoPlayer?.play()
            }
        }
    }
    
    private fun playCurrentItem() {
        if (currentPlaylist.isEmpty() || isActivityDestroyed) return

        if (currentIndex >= currentPlaylist.size) {
            currentIndex = 0
        }

        val item = currentPlaylist[currentIndex]
        val media = item.media
        val playlistItem = item.playlistItem

        if (BuildConfig.DEBUG) Log.d(TAG, "Playing item $currentIndex: ${media.filenameOriginal} (${media.mimeType})")

        scope.launch(Dispatchers.IO) {
            db.mediaDao().updateLastUsed(media.id, System.currentTimeMillis())
        }

        val localFile = media.localPath?.let { File(it) }
        if (localFile == null || !localFile.exists()) {
            Log.w(TAG, "Media file missing: ${media.localPath}")
            deviceLogger.logMediaFileMissing(media.remoteId, media.filenameOriginal)
            logPlaybackError(media.remoteId, media.filenameOriginal, 
                PlaybackError.TYPE_FILE_MISSING, "File not found: ${media.localPath}")
            consecutiveFailures++
            advanceToNextItem()
            return
        }
        
        // Log item rendered
        deviceLogger.logPlaybackItemRendered(media.remoteId, media.filenameOriginal, media.isVideo)

        isPlayingDefaultAsset = media.isDefaultAsset

        if (media.isVideo) {
            playVideo(localFile, playlistItem.displayDuration)
        } else if (media.isImage) {
            showImage(localFile, playlistItem.displayDuration)
        } else {
            Log.w(TAG, "Unsupported media type: ${media.mimeType}")
            logPlaybackError(media.remoteId, media.filenameOriginal, 
                PlaybackError.TYPE_UNSUPPORTED_FORMAT, "Unsupported mime type: ${media.mimeType}")
            consecutiveFailures++
            advanceToNextItem()
        }

        preloadNextItem()
    }

    private fun playVideo(file: File, displayDuration: Int) {
        cancelVideoStartTimeout()
        
        imageView?.visibility = View.GONE
        playerView?.visibility = View.VISIBLE

        exoPlayer?.let { player ->
            try {
                val mediaItem = MediaItem.fromUri(file.toURI().toString())
                player.setMediaItem(mediaItem)
                player.prepare()
                player.play()
                
                startVideoStartTimeout()
            } catch (e: Exception) {
                Log.e(TAG, "Error starting video playback: ${e.message}")
                val currentMedia = currentPlaylist.getOrNull(currentIndex)?.media
                deviceLogger.logMediaDecodeError(
                    currentMedia?.remoteId ?: 0,
                    currentMedia?.filenameOriginal ?: "unknown",
                    "Failed to start video: ${e.message ?: "Unknown error"}"
                )
                logPlaybackError(
                    currentMedia?.remoteId ?: 0,
                    currentMedia?.filenameOriginal ?: "unknown",
                    PlaybackError.TYPE_EXOPLAYER_ERROR,
                    "Failed to start video: ${e.message}"
                )
                consecutiveFailures++
                advanceToNextItem()
            }
        }
    }

    private fun showImage(file: File, displayDuration: Int) {
        cancelVideoStartTimeout()
        
        playerView?.visibility = View.GONE
        exoPlayer?.stop()
        exoPlayer?.clearMediaItems()

        try {
            val bitmap = BitmapFactory.decodeFile(file.absolutePath)
            if (bitmap != null) {
                imageView?.setImageBitmap(bitmap)
                imageView?.visibility = View.VISIBLE
                consecutiveFailures = 0

                // Cancel any pending image advance callback
                pendingImageAdvance?.let { handler.removeCallbacks(it) }
                
                // Schedule new image advance
                val advanceRunnable = java.lang.Runnable {
                    if (!isActivityDestroyed) {
                        advanceToNextItem()
                    }
                }
                pendingImageAdvance = advanceRunnable
                handler.postDelayed(advanceRunnable, displayDuration * 1000L)
            } else {
                Log.e(TAG, "Failed to decode image: ${file.absolutePath}")
                val currentMedia = currentPlaylist.getOrNull(currentIndex)?.media
                deviceLogger.logMediaDecodeError(
                    currentMedia?.remoteId ?: 0,
                    currentMedia?.filenameOriginal ?: "unknown",
                    "Failed to decode image bitmap"
                )
                logPlaybackError(
                    currentMedia?.remoteId ?: 0,
                    currentMedia?.filenameOriginal ?: "unknown",
                    PlaybackError.TYPE_DECODE_ERROR,
                    "Failed to decode image bitmap"
                )
                consecutiveFailures++
                advanceToNextItem()
            }
        } catch (e: Exception) {
            Log.e(TAG, "Error loading image: ${e.message}")
            val currentMedia = currentPlaylist.getOrNull(currentIndex)?.media
            deviceLogger.logMediaDecodeError(
                currentMedia?.remoteId ?: 0,
                currentMedia?.filenameOriginal ?: "unknown",
                "Image load exception: ${e.message ?: "Unknown error"}"
            )
            logPlaybackError(
                currentMedia?.remoteId ?: 0,
                currentMedia?.filenameOriginal ?: "unknown",
                PlaybackError.TYPE_DECODE_ERROR,
                "Image load exception: ${e.message}"
            )
            consecutiveFailures++
            advanceToNextItem()
        }
    }

    private fun tryFallbackToDefaultAsset(): Boolean {
        // Try to get default asset synchronously for immediate display
        val defaultAsset = runCatching {
            kotlinx.coroutines.runBlocking(Dispatchers.IO) {
                storageCleanup.getDefaultAsset()
            }
        }.getOrNull()
        
        if (defaultAsset != null && defaultAsset.localPath != null) {
            val file = File(defaultAsset.localPath)
            if (file.exists()) {
                if (BuildConfig.DEBUG) Log.d(TAG, "Falling back to default asset: ${defaultAsset.localPath}")
                isPlayingDefaultAsset = true
                hideWaitingOverlay()
                
                // Log fallback asset shown
                deviceLogger.logFallbackAssetShown("playlist_empty_or_failed")
                
                playerView?.visibility = View.GONE
                exoPlayer?.stop()
                exoPlayer?.clearMediaItems()
                
                val bitmap = BitmapFactory.decodeFile(file.absolutePath)
                if (bitmap != null) {
                    imageView?.setImageBitmap(bitmap)
                    imageView?.visibility = View.VISIBLE
                    return true
                }
            }
        }
        
        Log.w(TAG, "Default asset not available")
        return false
    }

    private fun advanceToNextItem() {
        if (isActivityDestroyed) return

        cancelVideoStartTimeout()

        if (isPlayingDefaultAsset) {
            return
        }

        // Update last advance time for stall detection
        lastAdvanceTime = System.currentTimeMillis()

        currentIndex++
        if (currentIndex >= currentPlaylist.size) {
            currentIndex = 0
            loopCount++
            if (BuildConfig.DEBUG) Log.d(TAG, "Playlist cycle complete, restarting from beginning (loop $loopCount)")
            deviceLogger.logPlaybackLoopCompleted(loopCount, currentPlaylist.size)
            // Refresh playlist in case content changed, then play
            refreshPlaylist()
        }
        
        // Log playback advanced
        deviceLogger.logPlaybackAdvanced(currentIndex, currentPlaylist.size)
        
        // Save playback snapshot
        savePlaybackSnapshot()
        
        // Always play next item (including after cycle reset)
        playCurrentItem()
    }
    
    private fun startStallDetection() {
        stallCheckHandler?.removeCallbacksAndMessages(null)
        stallCheckHandler = Handler(Looper.getMainLooper())
        stallCheckHandler?.postDelayed(object : Runnable {
            override fun run() {
                if (isActivityDestroyed) return
                
                val timeSinceLastAdvance = System.currentTimeMillis() - lastAdvanceTime
                if (timeSinceLastAdvance > STALL_THRESHOLD_MS && currentPlaylist.size > 1 && !isPlayingDefaultAsset) {
                    val currentMedia = currentPlaylist.getOrNull(currentIndex)?.media
                    deviceLogger.logPlaybackStalled(currentMedia?.remoteId, timeSinceLastAdvance)
                    stallCount++
                    recoverFromStall()
                }
                stallCheckHandler?.postDelayed(this, STALL_CHECK_INTERVAL_MS)
            }
        }, STALL_CHECK_INTERVAL_MS)
    }
    
    private fun recoverFromStall() {
        val currentMedia = currentPlaylist.getOrNull(currentIndex)?.media
        try {
            if (BuildConfig.DEBUG) Log.d(TAG, "Attempting to recover from stall by forcing advance")
            advanceToNextItem()
            deviceLogger.logPlaybackRecovered(currentMedia?.remoteId, "forced_advance")
        } catch (e: Exception) {
            if (BuildConfig.DEBUG) Log.d(TAG, "Forced advance failed, restarting playback")
            loadScreenAndStartPlayback()
            deviceLogger.logPlaybackRecovered(currentMedia?.remoteId, "restart_playback")
        }
    }
    
    private fun savePlaybackSnapshot() {
        scope.launch(Dispatchers.IO) {
            try {
                val currentItem = currentPlaylist.getOrNull(currentIndex)
                val snapshot = PlaybackSnapshot(
                    id = 1,
                    currentMediaRemoteId = currentItem?.media?.remoteId,
                    currentMediaFilename = currentItem?.media?.filenameOriginal,
                    playlistSize = currentPlaylist.size,
                    currentIndex = currentIndex,
                    loopCount = loopCount,
                    playbackMode = if (isPlayingDefaultAsset) PlaybackSnapshot.MODE_FALLBACK else PlaybackSnapshot.MODE_NORMAL,
                    isOfflineMode = !(networkConnectivityMonitor?.isOnline() ?: false),
                    lastAdvanceAt = lastAdvanceTime,
                    stallCount = stallCount
                )
                db.playbackSnapshotDao().upsert(snapshot)
            } catch (e: Exception) {
                if (BuildConfig.DEBUG) Log.e(TAG, "Failed to save playback snapshot: ${e.message}")
            }
        }
    }

    private fun preloadNextItem() {
        if (currentPlaylist.size <= 1) return

        val nextIndex = (currentIndex + 1) % currentPlaylist.size
        val nextItem = currentPlaylist[nextIndex]

        if (BuildConfig.DEBUG) Log.d(TAG, "Preloading next item: ${nextItem.media.filenameOriginal}")
    }

    private fun refreshPlaylist() {
        scope.launch {
            try {
                val playlist = withContext(Dispatchers.IO) {
                    db.playlistItemDao().getPlayableItemsWithMedia(screenId)
                }

                // Verify files actually exist on disk
                val verifiedPlaylist = playlist.filter { item ->
                    val localPath = item.media.localPath
                    localPath != null && File(localPath).exists()
                }

                val filteredPlaylist = filterBySchedule(verifiedPlaylist)

                if (filteredPlaylist.isEmpty() && currentPlaylist.isEmpty() && !isPlayingDefaultAsset) {
                    if (!tryFallbackToDefaultAsset()) {
                        showWaitingOverlay()
                    }
                    return@launch
                }

                if (filteredPlaylist.isNotEmpty()) {
                    hideWaitingOverlay()
                    
                    if (isPlayingDefaultAsset && filteredPlaylist.isNotEmpty()) {
                        if (BuildConfig.DEBUG) Log.d(TAG, "New content available, switching from default asset")
                        isPlayingDefaultAsset = false
                        consecutiveFailures = 0
                        currentPlaylist = filteredPlaylist
                        currentIndex = 0
                        playCurrentItem()
                        return@launch
                    }

                    if (filteredPlaylist != currentPlaylist) {
                        if (BuildConfig.DEBUG) Log.d(TAG, "Playlist updated: ${filteredPlaylist.size} items")

                        val currentMediaId = currentPlaylist.getOrNull(currentIndex)?.media?.id

                        currentPlaylist = filteredPlaylist

                        val newIndex = currentPlaylist.indexOfFirst { it.media.id == currentMediaId }
                        currentIndex = if (newIndex >= 0) newIndex else 0
                    }
                }
            } catch (e: Exception) {
                Log.e(TAG, "Error refreshing playlist: ${e.message}")
            }
        }
    }

    private fun showWaitingOverlay() {
        waitingSyncOverlay?.visibility = View.VISIBLE
        playerView?.visibility = View.GONE
        imageView?.visibility = View.GONE
    }

    private fun hideWaitingOverlay() {
        waitingSyncOverlay?.visibility = View.GONE
    }

    private fun logPlaybackError(mediaRemoteId: Int, filename: String, errorType: String, message: String) {
        scope.launch(Dispatchers.IO) {
            try {
                val error = PlaybackError(
                    mediaRemoteId = mediaRemoteId,
                    mediaFilename = filename,
                    errorType = errorType,
                    errorMessage = message
                )
                db.playbackErrorDao().insert(error)
                if (BuildConfig.DEBUG) Log.d(TAG, "Logged playback error: $errorType - $message")
            } catch (e: Exception) {
                Log.e(TAG, "Failed to log playback error: ${e.message}")
            }
        }
    }

    private suspend fun cleanupOldErrors() {
        try {
            val cutoffTime = System.currentTimeMillis() - (ERROR_RETENTION_HOURS * 60 * 60 * 1000L)
            db.playbackErrorDao().deleteOlderThan(cutoffTime)
            if (BuildConfig.DEBUG) Log.d(TAG, "Cleaned up old playback errors")
        } catch (e: Exception) {
            Log.e(TAG, "Error cleaning up old errors: ${e.message}")
        }
    }

    private fun sendHeartbeat() {
        scope.launch(Dispatchers.IO) {
            try {
                val storageUsed = db.mediaDao().getTotalDownloadedSize() ?: 0L
                val storageTotal = filesDir.totalSpace

                val currentMedia = currentPlaylist.getOrNull(currentIndex)?.media
                
                val unreportedCount = db.playbackErrorDao().getUnreportedCount()
                val unreportedErrors = db.playbackErrorDao().getUnreported()
                val errorMessages = unreportedErrors.take(10).map { 
                    "${it.errorType}: ${it.mediaFilename} - ${it.errorMessage}" 
                }

                val request = HeartbeatRequest(
                    screenId = screenToken,
                    appVersion = BuildConfig.VERSION_NAME,
                    storageUsedBytes = storageUsed,
                    storageTotalBytes = storageTotal,
                    lastSyncAt = System.currentTimeMillis(),
                    playbackStatus = when {
                        isPlayingDefaultAsset -> "fallback"
                        currentMedia != null -> "playing"
                        else -> "idle"
                    },
                    currentMediaId = currentMedia?.remoteId,
                    errors = errorMessages,
                    failureCount = consecutiveFailures,
                    unreportedErrorCount = unreportedCount
                )

                val result = syncRepository.sendHeartbeat(request)
                if (result.isSuccess) {
                    val response = result.getOrNull()
                    if (response?.forceSync == true) {
                        if (BuildConfig.DEBUG) Log.d(TAG, "Force sync requested")
                        MediaSyncWorker.enqueueOneTimeSync(this@OfflinePlayerActivity)
                    }
                    
                    if (unreportedErrors.isNotEmpty()) {
                        db.playbackErrorDao().markAsReported(unreportedErrors.map { it.id })
                        if (BuildConfig.DEBUG) Log.d(TAG, "Marked ${unreportedErrors.size} errors as reported")
                    }
                }
            } catch (e: Exception) {
                Log.e(TAG, "Heartbeat failed: ${e.message}")
            }
        }
    }

    private fun showDiagnosticsOverlay() {
        isDiagnosticsVisible = true
        diagnosticsOverlay?.visibility = View.VISIBLE

        scope.launch {
            try {
                val screen = withContext(Dispatchers.IO) {
                    db.screenDao().getById(screenId)
                }

                val syncStatus = withContext(Dispatchers.IO) {
                    db.syncMetadataDao().getValue(SyncMetadata.KEY_SYNC_STATUS)
                }

                val lastSync = withContext(Dispatchers.IO) {
                    db.syncMetadataDao().getValue(SyncMetadata.KEY_LAST_SYNC)
                }
                
                val syncError = withContext(Dispatchers.IO) {
                    db.syncMetadataDao().getValue(SyncMetadata.KEY_SYNC_ERROR)
                }

                val storageUsed = withContext(Dispatchers.IO) {
                    db.mediaDao().getTotalDownloadedSize() ?: 0L
                }
                
                val errorCount = withContext(Dispatchers.IO) {
                    db.playbackErrorDao().getUnreportedCount()
                }
                
                val recentErrors = withContext(Dispatchers.IO) {
                    db.playbackErrorDao().getUnreported().take(5)
                }
                
                val pendingUpdate = withContext(Dispatchers.IO) {
                    db.otaUpdateInfoDao().get()
                }
                
                val scheduleRulesLocal = withContext(Dispatchers.IO) {
                    db.scheduleRuleDao().getActiveByScreenId(screenId)
                }

                diagnosticsScreenInfo?.text = "Screen: ${screen?.name ?: "Unknown"} (ID: $screenId)"
                diagnosticsPlaylistInfo?.text = "Playlist: ${currentPlaylist.size} items, index: $currentIndex, failures: $consecutiveFailures"

                val currentMedia = currentPlaylist.getOrNull(currentIndex)?.media
                val mediaInfo = if (isPlayingDefaultAsset) "Default Asset (fallback)" 
                    else currentMedia?.filenameOriginal ?: "None"
                diagnosticsCurrentMedia?.text = "Current: $mediaInfo"

                val lastSyncFormatted = lastSync?.let {
                    SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.US).format(Date(it.toLongOrNull() ?: 0))
                } ?: "Never"
                diagnosticsSyncStatus?.text = "Sync: $syncStatus, Last: $lastSyncFormatted"
                
                val syncResultText = when {
                    syncError != null && syncError.isNotEmpty() -> "Last Error: $syncError"
                    syncStatus == SyncMetadata.STATUS_SUCCESS -> "Last Result: Success"
                    syncStatus == SyncMetadata.STATUS_FAILED -> "Last Result: Failed"
                    else -> "Last Result: --"
                }
                diagnosticsLastSyncResult?.text = syncResultText

                val storageMB = storageUsed / (1024 * 1024)
                val storageTotal = filesDir.totalSpace / (1024 * 1024)
                diagnosticsStorageInfo?.text = "Storage: ${storageMB}MB / ${storageTotal}MB used"

                diagnosticsVersionInfo?.text = "Version: ${BuildConfig.VERSION_NAME} (${BuildConfig.VERSION_CODE})"
                
                val updateText = if (pendingUpdate != null) {
                    "Update: v${pendingUpdate.latestVersion} (${pendingUpdate.downloadStatus})" +
                        if (pendingUpdate.isMandatory) " [MANDATORY]" else ""
                } else {
                    "Update: Up to date"
                }
                diagnosticsUpdateInfo?.text = updateText
                
                val scheduleText = if (scheduleRulesLocal.isEmpty()) {
                    "Schedule: Always on (no rules)"
                } else {
                    val withinSchedule = isCurrentlyWithinSchedule(scheduleRulesLocal)
                    "Schedule: ${scheduleRulesLocal.size} rules, Currently: ${if (withinSchedule) "ACTIVE" else "INACTIVE"}"
                }
                diagnosticsScheduleInfo?.text = scheduleText
                
                val failedMediaText = if (recentErrors.isEmpty()) {
                    "None"
                } else {
                    recentErrors.joinToString("\n") { 
                        "${it.mediaFilename}: ${it.errorType}" 
                    }
                }
                diagnosticsFailedMediaList?.text = failedMediaText

            } catch (e: Exception) {
                Log.e(TAG, "Error updating diagnostics: ${e.message}")
            }
        }
    }

    private fun hideDiagnosticsOverlay() {
        isDiagnosticsVisible = false
        diagnosticsOverlay?.visibility = View.GONE
    }

    override fun onKeyDown(keyCode: Int, event: KeyEvent?): Boolean {
        kioskManager?.onKeyDown(keyCode, event)
        return super.onKeyDown(keyCode, event)
    }

    override fun onKeyUp(keyCode: Int, event: KeyEvent?): Boolean {
        if (isDiagnosticsVisible && keyCode == KeyEvent.KEYCODE_DPAD_CENTER) {
            hideDiagnosticsOverlay()
            return true
        }

        if (kioskManager?.onKeyUp(keyCode, event) == true) {
            return true
        }

        return super.onKeyUp(keyCode, event)
    }

    override fun showDiagnostics() {
        showDiagnosticsOverlay()
    }

    override fun onResume() {
        super.onResume()
        setupFullscreen()
        
        // Resume video playback if applicable
        exoPlayer?.play()
        
        // Re-arm image advancement timer if we're displaying an image
        // This is critical when returning from background or after app restart
        if (currentPlaylist.isNotEmpty() && !isActivityDestroyed) {
            val currentItem = currentPlaylist.getOrNull(currentIndex)
            if (currentItem != null && currentItem.media.isImage && imageView?.visibility == View.VISIBLE) {
                if (BuildConfig.DEBUG) Log.d(TAG, "onResume: Re-arming image advancement timer")
                val displayDuration = currentItem.playlistItem.displayDuration
                pendingImageAdvance?.let { handler.removeCallbacks(it) }
                val advanceRunnable = java.lang.Runnable {
                    if (!isActivityDestroyed) {
                        advanceToNextItem()
                    }
                }
                pendingImageAdvance = advanceRunnable
                handler.postDelayed(advanceRunnable, displayDuration * 1000L)
            }
        }
    }

    override fun onPause() {
        super.onPause()
        exoPlayer?.pause()
    }

    override fun onDestroy() {
        isActivityDestroyed = true
        handler.removeCallbacks(heartbeatRunnable)
        handler.removeCallbacks(playlistRefreshRunnable)
        handler.removeCallbacks(scheduleCheckRunnable)
        pendingImageAdvance?.let { handler.removeCallbacks(it) }
        cancelVideoStartTimeout()
        
        // Cleanup stall detection handler
        stallCheckHandler?.removeCallbacksAndMessages(null)
        stallCheckHandler = null
        
        syncEventJob?.cancel()
        syncEventJob = null

        networkConnectivityMonitor?.stop()
        networkConnectivityMonitor = null
        if (BuildConfig.DEBUG) Log.d(TAG, "NetworkConnectivityMonitor stopped")

        exoPlayer?.release()
        exoPlayer = null

        scope.cancel()

        releaseWakeLock()

        super.onDestroy()
        if (BuildConfig.DEBUG) Log.d(TAG, "OfflinePlayerActivity destroyed")
    }

    override fun onBackPressed() {
        if (isDiagnosticsVisible) {
            hideDiagnosticsOverlay()
            return
        }
        kioskManager?.showAdminPinDialog()
    }
}
