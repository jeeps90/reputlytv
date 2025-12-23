package ai.reputly.tv

import android.app.Activity
import android.graphics.BitmapFactory
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.util.Log
import android.view.KeyEvent
import android.view.Surface
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import androidx.media3.common.MediaItem
import androidx.media3.common.Player
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.ui.PlayerView
import ai.reputly.tv.data.*
import ai.reputly.tv.sync.DeviceSyncRepository
import ai.reputly.tv.sync.HeartbeatRequest
import ai.reputly.tv.sync.MediaSyncWorker
import kotlinx.coroutines.*
import java.io.File
import java.text.SimpleDateFormat
import java.util.*

class OfflinePlayerActivity : Activity(), KioskManager.DiagnosticsCallback {

    companion object {
        private const val TAG = "OfflinePlayer"
        private const val HEARTBEAT_INTERVAL = 60_000L
        private const val PLAYLIST_REFRESH_INTERVAL = 30_000L
    }

    private var rootLayout: FrameLayout? = null
    private var playerView: PlayerView? = null
    private var imageView: ImageView? = null
    private var waitingSyncOverlay: LinearLayout? = null
    private var diagnosticsOverlay: LinearLayout? = null

    private var diagnosticsScreenInfo: TextView? = null
    private var diagnosticsPlaylistInfo: TextView? = null
    private var diagnosticsCurrentMedia: TextView? = null
    private var diagnosticsSyncStatus: TextView? = null
    private var diagnosticsStorageInfo: TextView? = null
    private var diagnosticsVersionInfo: TextView? = null

    private var exoPlayer: ExoPlayer? = null
    private var wakeLock: PowerManager.WakeLock? = null
    private var kioskManager: KioskManager? = null

    private val handler = Handler(Looper.getMainLooper())
    private val scope = CoroutineScope(Dispatchers.Main + SupervisorJob())

    private lateinit var db: AppDatabase
    private lateinit var syncRepository: DeviceSyncRepository

    private var currentPlaylist: List<PlaylistItemWithMedia> = emptyList()
    private var currentIndex = 0
    private var screenId: Int = 0
    private var screenToken: String = ""
    private var screenRotation: Int = 0
    private var isActivityDestroyed = false
    private var isDiagnosticsVisible = false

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

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        Log.d(TAG, "OfflinePlayerActivity onCreate")

        setContentView(R.layout.activity_offline_player)

        db = AppDatabase.getInstance(this)
        syncRepository = DeviceSyncRepository(this)
        kioskManager = KioskManager(this).apply {
            setDiagnosticsCallback(this@OfflinePlayerActivity)
        }

        bindViews()
        setupFullscreen()
        acquireWakeLock()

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
        diagnosticsStorageInfo = findViewById(R.id.diagnosticsStorageInfo)
        diagnosticsVersionInfo = findViewById(R.id.diagnosticsVersionInfo)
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
            Log.d(TAG, "WakeLock acquired")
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
                    Log.d(TAG, "No screen configured, showing waiting overlay")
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

                val filteredPlaylist = filterBySchedule(playlist)

                if (filteredPlaylist.isEmpty()) {
                    Log.d(TAG, "No playable items, showing waiting overlay")
                    showWaitingOverlay()
                    handler.postDelayed({ loadScreenAndStartPlayback() }, 5000)
                    return@launch
                }

                currentPlaylist = filteredPlaylist
                currentIndex = 0

                hideWaitingOverlay()
                initializeExoPlayer()
                playCurrentItem()

                handler.post(heartbeatRunnable)
                handler.postDelayed(playlistRefreshRunnable, PLAYLIST_REFRESH_INTERVAL)

            } catch (e: Exception) {
                Log.e(TAG, "Error loading screen: ${e.message}", e)
                showWaitingOverlay()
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
                    if (playbackState == Player.STATE_ENDED) {
                        advanceToNextItem()
                    }
                }

                override fun onPlayerError(error: androidx.media3.common.PlaybackException) {
                    Log.e(TAG, "ExoPlayer error: ${error.message}")
                    advanceToNextItem()
                }
            })
        }

        playerView?.player = exoPlayer
    }

    private fun playCurrentItem() {
        if (currentPlaylist.isEmpty() || isActivityDestroyed) return

        if (currentIndex >= currentPlaylist.size) {
            currentIndex = 0
        }

        val item = currentPlaylist[currentIndex]
        val media = item.media
        val playlistItem = item.playlistItem

        Log.d(TAG, "Playing item $currentIndex: ${media.filenameOriginal} (${media.mimeType})")

        scope.launch(Dispatchers.IO) {
            db.mediaDao().updateLastUsed(media.id, System.currentTimeMillis())
        }

        val localFile = media.localPath?.let { File(it) }
        if (localFile == null || !localFile.exists()) {
            Log.w(TAG, "Media file missing: ${media.localPath}")
            advanceToNextItem()
            return
        }

        if (media.isVideo) {
            playVideo(localFile, playlistItem.displayDuration)
        } else if (media.isImage) {
            showImage(localFile, playlistItem.displayDuration)
        } else {
            Log.w(TAG, "Unsupported media type: ${media.mimeType}")
            advanceToNextItem()
        }

        preloadNextItem()
    }

    private fun playVideo(file: File, displayDuration: Int) {
        imageView?.visibility = View.GONE
        playerView?.visibility = View.VISIBLE

        exoPlayer?.let { player ->
            val mediaItem = MediaItem.fromUri(file.toURI().toString())
            player.setMediaItem(mediaItem)
            player.prepare()
            player.play()
        }
    }

    private fun showImage(file: File, displayDuration: Int) {
        playerView?.visibility = View.GONE
        exoPlayer?.stop()
        exoPlayer?.clearMediaItems()

        try {
            val bitmap = BitmapFactory.decodeFile(file.absolutePath)
            if (bitmap != null) {
                imageView?.setImageBitmap(bitmap)
                imageView?.visibility = View.VISIBLE

                handler.postDelayed({
                    if (!isActivityDestroyed) {
                        advanceToNextItem()
                    }
                }, displayDuration * 1000L)
            } else {
                Log.e(TAG, "Failed to decode image: ${file.absolutePath}")
                advanceToNextItem()
            }
        } catch (e: Exception) {
            Log.e(TAG, "Error loading image: ${e.message}")
            advanceToNextItem()
        }
    }

    private fun advanceToNextItem() {
        if (isActivityDestroyed) return

        currentIndex++
        if (currentIndex >= currentPlaylist.size) {
            currentIndex = 0
            refreshPlaylist()
        } else {
            playCurrentItem()
        }
    }

    private fun preloadNextItem() {
        if (currentPlaylist.size <= 1) return

        val nextIndex = (currentIndex + 1) % currentPlaylist.size
        val nextItem = currentPlaylist[nextIndex]

        Log.d(TAG, "Preloading next item: ${nextItem.media.filenameOriginal}")
    }

    private fun refreshPlaylist() {
        scope.launch {
            try {
                val playlist = withContext(Dispatchers.IO) {
                    db.playlistItemDao().getPlayableItemsWithMedia(screenId)
                }

                val filteredPlaylist = filterBySchedule(playlist)

                if (filteredPlaylist.isEmpty() && currentPlaylist.isEmpty()) {
                    showWaitingOverlay()
                    return@launch
                }

                if (filteredPlaylist.isNotEmpty()) {
                    hideWaitingOverlay()

                    if (filteredPlaylist != currentPlaylist) {
                        Log.d(TAG, "Playlist updated: ${filteredPlaylist.size} items")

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

    private fun sendHeartbeat() {
        scope.launch(Dispatchers.IO) {
            try {
                val storageUsed = db.mediaDao().getTotalDownloadedSize() ?: 0L
                val storageTotal = filesDir.totalSpace

                val currentMedia = currentPlaylist.getOrNull(currentIndex)?.media

                val request = HeartbeatRequest(
                    screenId = screenToken,
                    appVersion = BuildConfig.VERSION_NAME,
                    storageUsedBytes = storageUsed,
                    storageTotalBytes = storageTotal,
                    lastSyncAt = System.currentTimeMillis(),
                    playbackStatus = if (currentMedia != null) "playing" else "idle",
                    currentMediaId = currentMedia?.remoteId,
                    errors = emptyList()
                )

                val result = syncRepository.sendHeartbeat(request)
                if (result.isSuccess) {
                    val response = result.getOrNull()
                    if (response?.forceSync == true) {
                        Log.d(TAG, "Force sync requested")
                        MediaSyncWorker.enqueueOneTimeSync(this@OfflinePlayerActivity)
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

                val storageUsed = withContext(Dispatchers.IO) {
                    db.mediaDao().getTotalDownloadedSize() ?: 0L
                }

                diagnosticsScreenInfo?.text = "Screen: ${screen?.name ?: "Unknown"} (ID: $screenId)"
                diagnosticsPlaylistInfo?.text = "Playlist: ${currentPlaylist.size} items, index: $currentIndex"

                val currentMedia = currentPlaylist.getOrNull(currentIndex)?.media
                diagnosticsCurrentMedia?.text = "Current: ${currentMedia?.filenameOriginal ?: "None"}"

                val lastSyncFormatted = lastSync?.let {
                    SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.US).format(Date(it.toLongOrNull() ?: 0))
                } ?: "Never"
                diagnosticsSyncStatus?.text = "Sync: $syncStatus, Last: $lastSyncFormatted"

                val storageMB = storageUsed / (1024 * 1024)
                diagnosticsStorageInfo?.text = "Storage: ${storageMB}MB used"

                diagnosticsVersionInfo?.text = "Version: ${BuildConfig.VERSION_NAME} (${BuildConfig.VERSION_CODE})"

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
        exoPlayer?.play()
    }

    override fun onPause() {
        super.onPause()
        exoPlayer?.pause()
    }

    override fun onDestroy() {
        isActivityDestroyed = true
        handler.removeCallbacks(heartbeatRunnable)
        handler.removeCallbacks(playlistRefreshRunnable)

        exoPlayer?.release()
        exoPlayer = null

        scope.cancel()

        wakeLock?.let {
            if (it.isHeld) it.release()
        }

        super.onDestroy()
        Log.d(TAG, "OfflinePlayerActivity destroyed")
    }

    override fun onBackPressed() {
        if (isDiagnosticsVisible) {
            hideDiagnosticsOverlay()
            return
        }
        kioskManager?.showAdminPinDialog()
    }
}
