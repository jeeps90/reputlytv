package ai.reputly.tv.data

import android.content.Context
import android.os.Build
import android.util.Log
import ai.reputly.tv.BuildConfig
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import org.json.JSONObject

class DeviceLogger private constructor(context: Context) {
    
    private val database = AppDatabase.getInstance(context)
    private val logDao = database.deviceLogDao()
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val insertMutex = Mutex()
    
    private val appVersion: String = BuildConfig.VERSION_NAME
    private val deviceModel: String = Build.MODEL
    private val androidVersion: String = Build.VERSION.RELEASE
    
    companion object {
        private const val TAG = "DeviceLogger"
        
        @Volatile
        private var INSTANCE: DeviceLogger? = null
        
        fun getInstance(context: Context): DeviceLogger {
            return INSTANCE ?: synchronized(this) {
                INSTANCE ?: DeviceLogger(context.applicationContext).also { INSTANCE = it }
            }
        }
        
        private val SENSITIVE_PATTERNS = listOf(
            Regex("(jwt|token|password|api_key|secret|credential|auth)", RegexOption.IGNORE_CASE)
        )
    }
    
    fun logInfo(eventType: String, payload: Map<String, Any?>? = null) {
        log(DeviceLogEvent.LEVEL_INFO, eventType, payload)
    }
    
    fun logWarn(eventType: String, payload: Map<String, Any?>? = null) {
        log(DeviceLogEvent.LEVEL_WARN, eventType, payload)
    }
    
    fun logError(eventType: String, payload: Map<String, Any?>? = null) {
        log(DeviceLogEvent.LEVEL_ERROR, eventType, payload)
    }
    
    fun logError(eventType: String, error: Throwable, payload: Map<String, Any?>? = null) {
        val errorPayload = mutableMapOf<String, Any?>()
        payload?.let { errorPayload.putAll(it) }
        errorPayload["error_message"] = error.message
        errorPayload["error_type"] = error.javaClass.simpleName
        if (BuildConfig.DEBUG) {
            errorPayload["stack_trace"] = error.stackTraceToString().take(1000)
        }
        log(DeviceLogEvent.LEVEL_ERROR, eventType, errorPayload)
    }
    
    private fun log(level: String, eventType: String, payload: Map<String, Any?>?) {
        if (BuildConfig.DEBUG) {
            val logMessage = "[$eventType] ${payload?.let { sanitizePayload(it) } ?: ""}"
            when (level) {
                DeviceLogEvent.LEVEL_ERROR -> Log.e(TAG, logMessage)
                DeviceLogEvent.LEVEL_WARN -> Log.w(TAG, logMessage)
                else -> Log.d(TAG, logMessage)
            }
        }
        
        scope.launch {
            try {
                insertMutex.withLock {
                    val payloadJson = payload?.let { sanitizePayload(it) }
                    
                    val logEvent = DeviceLogEvent(
                        timestamp = System.currentTimeMillis(),
                        level = level,
                        eventType = eventType,
                        appVersion = appVersion,
                        deviceModel = deviceModel,
                        androidVersion = androidVersion,
                        payload = payloadJson
                    )
                    
                    logDao.insert(logEvent)
                    
                    enforceRingBuffer()
                }
            } catch (e: Exception) {
                if (BuildConfig.DEBUG) {
                    Log.e(TAG, "Failed to insert log: ${e.message}")
                }
            }
        }
    }
    
    private fun sanitizePayload(payload: Map<String, Any?>): String {
        val sanitized = payload.mapValues { (key, value) ->
            if (SENSITIVE_PATTERNS.any { it.containsMatchIn(key) }) {
                "[REDACTED]"
            } else {
                value
            }
        }
        return try {
            JSONObject(sanitized).toString()
        } catch (e: Exception) {
            sanitized.toString()
        }
    }
    
    private suspend fun enforceRingBuffer() {
        val count = logDao.getCount()
        if (count > DeviceLogEvent.MAX_LOCAL_LOGS) {
            val toDelete = count - DeviceLogEvent.MAX_LOCAL_LOGS + 50
            logDao.deleteOldest(toDelete)
        }
    }
    
    suspend fun getUnsyncedLogs(limit: Int = 200): List<DeviceLogEvent> {
        return logDao.getUnsynced(limit)
    }
    
    suspend fun getUnsyncedCount(): Int {
        return logDao.getUnsyncedCount()
    }
    
    suspend fun markAsSynced(ids: List<Long>) {
        if (ids.isNotEmpty()) {
            logDao.markAsSynced(ids)
        }
    }
    
    suspend fun getRecentLogs(limit: Int = 50): List<DeviceLogEvent> {
        return logDao.getRecent(limit)
    }
    
    suspend fun getErrorLogs(limit: Int = 50): List<DeviceLogEvent> {
        return logDao.getByLevel(DeviceLogEvent.LEVEL_ERROR, limit)
    }
    
    suspend fun cleanupOldSyncedLogs(olderThanDays: Int = 7) {
        val cutoff = System.currentTimeMillis() - (olderThanDays * 24 * 60 * 60 * 1000L)
        logDao.deleteSyncedOlderThan(cutoff)
    }
    
    fun logAppStarted() {
        logInfo(DeviceLogEvent.EVENT_APP_STARTED)
    }
    
    fun logAppResumed() {
        logInfo(DeviceLogEvent.EVENT_APP_RESUMED)
    }
    
    fun logAppPaused() {
        logInfo(DeviceLogEvent.EVENT_APP_PAUSED)
    }
    
    fun logAppStopped() {
        logInfo(DeviceLogEvent.EVENT_APP_STOPPED)
    }
    
    fun logDeviceBootDetected() {
        logInfo(DeviceLogEvent.EVENT_DEVICE_BOOT_DETECTED)
    }
    
    fun logWifiConnected(ssid: String? = null) {
        logInfo(DeviceLogEvent.EVENT_WIFI_CONNECTED, mapOf("ssid" to (ssid ?: "unknown")))
    }
    
    fun logWifiDisconnected() {
        logInfo(DeviceLogEvent.EVENT_WIFI_DISCONNECTED)
    }
    
    fun logNetworkStatusChanged(isConnected: Boolean, networkType: String? = null) {
        logInfo(DeviceLogEvent.EVENT_NETWORK_STATUS_CHANGED, mapOf(
            "is_connected" to isConnected,
            "network_type" to networkType
        ))
    }
    
    fun logPairingStarted(code: String) {
        logInfo(DeviceLogEvent.EVENT_PAIRING_STARTED, mapOf("code_prefix" to code.take(3)))
    }
    
    fun logPairingSuccess(screenId: Int) {
        logInfo(DeviceLogEvent.EVENT_PAIRING_SUCCESS, mapOf("screen_id" to screenId))
    }
    
    fun logPairingFailed(reason: String) {
        logError(DeviceLogEvent.EVENT_PAIRING_FAILED, mapOf("reason" to reason))
    }
    
    fun logPlaybackStarted(playlistSize: Int, isOffline: Boolean) {
        logInfo(DeviceLogEvent.EVENT_PLAYBACK_STARTED, mapOf(
            "playlist_size" to playlistSize,
            "is_offline" to isOffline
        ))
    }
    
    fun logPlaybackItemRendered(mediaId: Int, filename: String, isVideo: Boolean) {
        logInfo(DeviceLogEvent.EVENT_PLAYBACK_ITEM_RENDERED, mapOf(
            "media_id" to mediaId,
            "filename" to filename,
            "is_video" to isVideo
        ))
    }
    
    fun logPlaybackAdvanced(currentIndex: Int, totalItems: Int) {
        logInfo(DeviceLogEvent.EVENT_PLAYBACK_ADVANCED, mapOf(
            "current_index" to currentIndex,
            "total_items" to totalItems
        ))
    }
    
    fun logPlaybackStalled(mediaId: Int?, stallDurationMs: Long) {
        logError(DeviceLogEvent.EVENT_PLAYBACK_STALLED_DETECTED, mapOf(
            "media_id" to mediaId,
            "stall_duration_ms" to stallDurationMs
        ))
    }
    
    fun logPlaybackRecovered(mediaId: Int?, recoveryMethod: String) {
        logInfo(DeviceLogEvent.EVENT_PLAYBACK_RECOVERED, mapOf(
            "media_id" to mediaId,
            "recovery_method" to recoveryMethod
        ))
    }
    
    fun logPlaybackLoopCompleted(loopCount: Int, totalItems: Int) {
        logInfo(DeviceLogEvent.EVENT_PLAYBACK_LOOP_COMPLETED, mapOf(
            "loop_count" to loopCount,
            "total_items" to totalItems
        ))
    }
    
    fun logPlaylistRefreshStarted() {
        logInfo(DeviceLogEvent.EVENT_PLAYLIST_REFRESH_STARTED)
    }
    
    fun logPlaylistRefreshCompleted(itemCount: Int, newItems: Int) {
        logInfo(DeviceLogEvent.EVENT_PLAYLIST_REFRESH_COMPLETED, mapOf(
            "item_count" to itemCount,
            "new_items" to newItems
        ))
    }
    
    fun logPlaylistUnchanged() {
        logInfo(DeviceLogEvent.EVENT_PLAYLIST_UNCHANGED)
    }
    
    fun logSyncStarted() {
        logInfo(DeviceLogEvent.EVENT_SYNC_STARTED)
    }
    
    fun logSyncCompleted(downloadedFiles: Int, failedFiles: Int) {
        logInfo(DeviceLogEvent.EVENT_SYNC_COMPLETED, mapOf(
            "downloaded_files" to downloadedFiles,
            "failed_files" to failedFiles
        ))
    }
    
    fun logSyncFailed(reason: String) {
        logError(DeviceLogEvent.EVENT_SYNC_FAILED, mapOf("reason" to reason))
    }
    
    fun logOfflineModeActive(reason: String) {
        logWarn(DeviceLogEvent.EVENT_OFFLINE_MODE_ACTIVE, mapOf("reason" to reason))
    }
    
    fun logMediaFileMissing(mediaId: Int, filename: String) {
        logError(DeviceLogEvent.EVENT_MEDIA_FILE_MISSING, mapOf(
            "media_id" to mediaId,
            "filename" to filename
        ))
    }
    
    fun logMediaDecodeError(mediaId: Int, filename: String, errorMessage: String) {
        logError(DeviceLogEvent.EVENT_MEDIA_DECODE_ERROR, mapOf(
            "media_id" to mediaId,
            "filename" to filename,
            "error" to errorMessage
        ))
    }
    
    fun logStorageLow(availableMb: Long, requiredMb: Long) {
        logWarn(DeviceLogEvent.EVENT_STORAGE_LOW, mapOf(
            "available_mb" to availableMb,
            "required_mb" to requiredMb
        ))
    }
    
    fun logCacheClearedDetected() {
        logWarn(DeviceLogEvent.EVENT_CACHE_CLEARED_DETECTED)
    }
    
    fun logFallbackAssetShown(reason: String) {
        logWarn(DeviceLogEvent.EVENT_FALLBACK_DEFAULT_ASSET_SHOWN, mapOf("reason" to reason))
    }
    
    fun logTokenInvalid() {
        logError(DeviceLogEvent.EVENT_TOKEN_INVALID)
    }
    
    fun logAuthFailed(reason: String) {
        logError(DeviceLogEvent.EVENT_AUTH_FAILED, mapOf("reason" to reason))
    }
    
    fun logDiagnosticsUpload(logCount: Int, success: Boolean) {
        logInfo(DeviceLogEvent.EVENT_DIAGNOSTICS_UPLOAD, mapOf(
            "log_count" to logCount,
            "success" to success
        ))
    }
}
