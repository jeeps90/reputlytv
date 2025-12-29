package ai.reputly.tv.sync

import android.content.Context
import android.util.Log
import androidx.work.*
import ai.reputly.tv.BuildConfig
import ai.reputly.tv.ScreenPreferences
import ai.reputly.tv.data.AppDatabase
import ai.reputly.tv.data.DeviceLogger
import ai.reputly.tv.data.SyncMetadata
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.util.concurrent.TimeUnit

class MediaSyncWorker(
    context: Context,
    params: WorkerParameters
) : CoroutineWorker(context, params) {
    
    companion object {
        private const val TAG = "MediaSyncWorker"
        const val WORK_NAME = "media_sync_worker"
        const val WORK_NAME_PERIODIC = "media_sync_periodic"
        private const val SYNC_INTERVAL_MINUTES = 15L
        
        fun enqueueOneTimeSync(context: Context) {
            if (BuildConfig.DEBUG) Log.d(TAG, "Enqueueing one-time sync with REPLACE policy")
            
            val constraints = Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build()
            
            val workRequest = OneTimeWorkRequestBuilder<MediaSyncWorker>()
                .setConstraints(constraints)
                .setBackoffCriteria(
                    BackoffPolicy.EXPONENTIAL,
                    30,
                    TimeUnit.SECONDS
                )
                .build()
            
            WorkManager.getInstance(context)
                .enqueueUniqueWork(
                    WORK_NAME,
                    ExistingWorkPolicy.REPLACE,
                    workRequest
                )
        }
        
        fun enqueuePeriodicSync(context: Context) {
            if (BuildConfig.DEBUG) Log.d(TAG, "Enqueueing periodic sync every $SYNC_INTERVAL_MINUTES minutes")
            
            val constraints = Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build()
            
            val workRequest = PeriodicWorkRequestBuilder<MediaSyncWorker>(
                SYNC_INTERVAL_MINUTES, TimeUnit.MINUTES
            )
                .setConstraints(constraints)
                .setBackoffCriteria(
                    BackoffPolicy.EXPONENTIAL,
                    30,
                    TimeUnit.SECONDS
                )
                .build()
            
            WorkManager.getInstance(context)
                .enqueueUniquePeriodicWork(
                    WORK_NAME_PERIODIC,
                    ExistingPeriodicWorkPolicy.KEEP,
                    workRequest
                )
        }
        
        fun cancelAllSync(context: Context) {
            WorkManager.getInstance(context).cancelUniqueWork(WORK_NAME)
            WorkManager.getInstance(context).cancelUniqueWork(WORK_NAME_PERIODIC)
        }
    }
    
    private val repository = DeviceSyncRepository(applicationContext)
    private val db = AppDatabase.getInstance(applicationContext)
    private val storageCleanup = StorageCleanup(applicationContext)
    private val mediaDownloader = MediaDownloader(applicationContext)
    private val deviceLogger = DeviceLogger.getInstance(applicationContext)
    
    override suspend fun doWork(): Result = withContext(Dispatchers.IO) {
        if (BuildConfig.DEBUG) Log.d(TAG, "Starting sync work")
        deviceLogger.logSyncStarted()
        
        try {
            db.syncMetadataDao().upsert(
                SyncMetadata(SyncMetadata.KEY_SYNC_STATUS, SyncMetadata.STATUS_SYNCING)
            )
            
            mediaDownloader.cleanupTempFiles()
            
            val screenToken = ScreenPreferences.getScreenId(applicationContext)
            if (screenToken.isNullOrEmpty()) {
                Log.w(TAG, "No screen token, skipping sync")
                return@withContext Result.success()
            }
            
            val storageStats = storageCleanup.getStorageStats()
            if (storageStats.usagePercent > 85) {
                Log.w(TAG, "Storage usage high (${storageStats.usagePercent}%), running cleanup first")
                storageCleanup.performCleanup()
            }
            
            val syncResponse = repository.fetchDeviceSync(screenToken)
            if (syncResponse.isFailure) {
                Log.e(TAG, "Failed to fetch sync data: ${syncResponse.exceptionOrNull()?.message}")
                db.syncMetadataDao().upsert(
                    SyncMetadata(SyncMetadata.KEY_SYNC_STATUS, SyncMetadata.STATUS_FAILED)
                )
                return@withContext Result.retry()
            }
            
            val syncData = syncResponse.getOrNull()!!
            
            // Always run syncScreen to ensure authoritative cleanup happens
            // The server is always authoritative when online - we must reconcile local state
            if (BuildConfig.DEBUG) Log.d(TAG, "Server fetch successful, performing authoritative sync with cleanup")
            val syncResult = repository.syncScreen(syncData)
            
            if (!syncResult.success) {
                Log.e(TAG, "Sync failed: ${syncResult.errors}")
                deviceLogger.logSyncFailed(syncResult.errors.joinToString("; "))
                return@withContext if (runAttemptCount < 3) Result.retry() else Result.failure()
            }
            
            sendHeartbeat(screenToken)
            
            // Emit sync completed event so the player can reload its playlist
            SyncEvents.notifySyncCompleted(
                mediaDownloaded = syncResult.mediaDownloaded,
                mediaDeleted = syncResult.mediaDeleted
            )
            
            // Log sync completion
            deviceLogger.logSyncCompleted(syncResult.mediaDownloaded, syncResult.errors.size)
            
            // Check if diagnostics upload was requested
            if (syncData.uploadDiagnostics == true) {
                if (BuildConfig.DEBUG) Log.d(TAG, "Diagnostics upload requested by server")
                val uploader = DiagnosticsUploader(applicationContext)
                val uploadResult = uploader.uploadLogs()
                if (uploadResult is DiagnosticsUploader.UploadResult.Success) {
                    uploader.clearDiagnosticsRequest()
                    if (BuildConfig.DEBUG) Log.d(TAG, "Diagnostics uploaded successfully")
                }
            }
            
            if (BuildConfig.DEBUG) Log.d(TAG, "Sync completed successfully")
            Result.success()
            
        } catch (e: Exception) {
            Log.e(TAG, "Sync worker error: ${e.message}", e)
            deviceLogger.logSyncFailed(e.message ?: "Unknown error")
            db.syncMetadataDao().upsert(
                SyncMetadata(SyncMetadata.KEY_SYNC_STATUS, SyncMetadata.STATUS_FAILED)
            )
            db.syncMetadataDao().upsert(
                SyncMetadata(SyncMetadata.KEY_SYNC_ERROR, e.message ?: "Unknown error")
            )
            
            if (runAttemptCount < 3) Result.retry() else Result.failure()
        }
    }
    
    private suspend fun sendHeartbeat(screenToken: String) {
        try {
            val storageStats = storageCleanup.getStorageStats()
            val lastSync = repository.getLastSyncTime() ?: 0L
            
            val heartbeat = HeartbeatRequest(
                screenId = screenToken,
                appVersion = BuildConfig.VERSION_NAME,
                storageUsedBytes = storageStats.usedBytes,
                storageTotalBytes = storageStats.totalBytes,
                lastSyncAt = lastSync,
                playbackStatus = "syncing",
                currentMediaId = null,
                errors = emptyList()
            )
            
            repository.sendHeartbeat(heartbeat)
        } catch (e: Exception) {
            Log.e(TAG, "Heartbeat error: ${e.message}")
        }
    }
}
