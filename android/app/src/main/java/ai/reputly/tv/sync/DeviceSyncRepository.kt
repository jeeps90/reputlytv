package ai.reputly.tv.sync

import android.content.Context
import android.util.Log
import ai.reputly.tv.BuildConfig
import ai.reputly.tv.data.*
import com.google.gson.Gson
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.util.concurrent.TimeUnit

class DeviceSyncRepository(private val context: Context) {
    
    companion object {
        private const val TAG = "DeviceSyncRepo"
    }
    
    private val client = OkHttpClient.Builder()
        .connectTimeout(30, TimeUnit.SECONDS)
        .readTimeout(60, TimeUnit.SECONDS)
        .build()
    
    private val gson = Gson()
    private val db = AppDatabase.getInstance(context)
    private val mediaDownloader = MediaDownloader(context)
    private val storageCleanup = StorageCleanup(context)
    
    suspend fun fetchDeviceSync(screenToken: String): Result<DeviceSyncResponse> = withContext(Dispatchers.IO) {
        try {
            val url = "${BuildConfig.CMS_BASE_URL}/api/device-sync/$screenToken"
            if (BuildConfig.DEBUG) Log.d(TAG, "Fetching device sync from: $url")
            
            val request = Request.Builder()
                .url(url)
                .header("User-Agent", "ReputlyTV/${BuildConfig.VERSION_NAME} Android")
                .get()
                .build()
            
            val response = client.newCall(request).execute()
            
            if (!response.isSuccessful) {
                Log.e(TAG, "Sync fetch failed: ${response.code}")
                return@withContext Result.failure(Exception("Sync failed: ${response.code}"))
            }
            
            val body = response.body?.string() ?: return@withContext Result.failure(Exception("Empty response"))
            if (BuildConfig.DEBUG) Log.d(TAG, "Sync response received: ${body.take(500)}...")
            
            val syncResponse = gson.fromJson(body, DeviceSyncResponse::class.java)
            Result.success(syncResponse)
            
        } catch (e: Exception) {
            Log.e(TAG, "Sync fetch error: ${e.message}", e)
            Result.failure(e)
        }
    }
    
    suspend fun sendHeartbeat(request: HeartbeatRequest): Result<HeartbeatResponse> = withContext(Dispatchers.IO) {
        try {
            val url = "${BuildConfig.CMS_BASE_URL}/api/device-heartbeat"
            if (BuildConfig.DEBUG) Log.d(TAG, "Sending heartbeat to: $url")
            
            val jsonBody = gson.toJson(request)
            val requestBody = jsonBody.toRequestBody("application/json".toMediaType())
            
            val httpRequest = Request.Builder()
                .url(url)
                .header("User-Agent", "ReputlyTV/${BuildConfig.VERSION_NAME} Android")
                .post(requestBody)
                .build()
            
            val response = client.newCall(httpRequest).execute()
            
            if (!response.isSuccessful) {
                Log.e(TAG, "Heartbeat failed: ${response.code}")
                return@withContext Result.failure(Exception("Heartbeat failed: ${response.code}"))
            }
            
            val body = response.body?.string() ?: return@withContext Result.failure(Exception("Empty response"))
            val heartbeatResponse = gson.fromJson(body, HeartbeatResponse::class.java)
            Result.success(heartbeatResponse)
            
        } catch (e: Exception) {
            Log.e(TAG, "Heartbeat error: ${e.message}", e)
            Result.failure(e)
        }
    }
    
    suspend fun syncScreen(syncResponse: DeviceSyncResponse): SyncResult {
        val errors = mutableListOf<String>()
        var mediaDownloaded = 0
        var mediaFailed = 0
        
        try {
            val screenConfig = syncResponse.screen ?: return SyncResult(
                success = false,
                mediaDownloaded = 0,
                mediaFailed = 0,
                mediaDeleted = 0,
                errors = listOf("No screen config")
            )
            
            val localScreen = LocalScreen(
                id = screenConfig.id,
                name = screenConfig.name,
                token = screenConfig.token,
                organizationId = screenConfig.organizationId,
                isActive = screenConfig.isActive,
                rotation = screenConfig.rotation,
                configVersion = syncResponse.configVersion,
                lastSyncAt = System.currentTimeMillis()
            )
            db.screenDao().upsert(localScreen)
            if (BuildConfig.DEBUG) Log.d(TAG, "Screen config saved: ${screenConfig.id}")
            
            val existingMedia = db.mediaDao().getAll().associateBy { it.remoteId }
            
            for (item in syncResponse.playlist) {
                val existing = existingMedia[item.mediaId]
                
                val localMedia = existing?.copy(
                    filenameOriginal = item.filenameOriginal,
                    mimeType = item.mimeType,
                    sizeBytes = item.sizeBytes,
                    checksum = item.checksum
                ) ?: LocalMedia(
                    remoteId = item.mediaId,
                    filenameOriginal = item.filenameOriginal,
                    mimeType = item.mimeType,
                    sizeBytes = item.sizeBytes,
                    checksum = item.checksum,
                    downloadStatus = LocalMedia.STATUS_PENDING
                )
                
                val mediaId = db.mediaDao().upsert(localMedia)
                val savedMedia = db.mediaDao().getById(mediaId) ?: continue
                
                val needsDownload = !savedMedia.isDownloaded || 
                    (item.checksum != null && savedMedia.checksum != item.checksum)
                
                if (needsDownload) {
                    if (BuildConfig.DEBUG) Log.d(TAG, "Downloading media: ${item.mediaId} with checksum: ${item.checksum}")
                    val downloadResult = mediaDownloader.downloadMedia(
                        media = savedMedia,
                        downloadUrl = item.downloadUrl,
                        expectedChecksum = item.checksum
                    )
                    if (downloadResult.isSuccess) {
                        mediaDownloaded++
                    } else {
                        mediaFailed++
                        val errorMsg = downloadResult.exceptionOrNull()?.message ?: "Unknown error"
                        errors.add("Failed to download ${item.filenameOriginal}: $errorMsg")
                        Log.e(TAG, "Download failed for ${item.filenameOriginal}: $errorMsg")
                    }
                }
            }
            
            db.playlistItemDao().deleteByScreenId(screenConfig.id)
            
            for (item in syncResponse.playlist) {
                val media = db.mediaDao().getByRemoteId(item.mediaId) ?: continue
                
                val playlistItem = LocalPlaylistItem(
                    screenId = screenConfig.id,
                    mediaLocalId = media.id,
                    mediaRemoteId = item.mediaId,
                    orderIndex = item.orderIndex,
                    displayDuration = item.displayDuration,
                    isScheduled = item.isScheduled,
                    scheduleStartTime = item.scheduleStartTime,
                    scheduleEndTime = item.scheduleEndTime,
                    scheduleDays = item.scheduleDays
                )
                db.playlistItemDao().upsert(playlistItem)
            }
            if (BuildConfig.DEBUG) Log.d(TAG, "Playlist saved: ${syncResponse.playlist.size} items")
            
            db.scheduleRuleDao().deleteByScreenId(screenConfig.id)
            val scheduleRules = syncResponse.scheduleRules.map { rule ->
                LocalScheduleRule(
                    screenId = screenConfig.id,
                    name = rule.name,
                    startTime = rule.startTime,
                    endTime = rule.endTime,
                    daysOfWeek = rule.daysOfWeek.joinToString(","),
                    isActive = rule.isActive
                )
            }
            db.scheduleRuleDao().upsertAll(scheduleRules)
            
            val validMediaIds = syncResponse.playlist.map { it.mediaId }.toSet()
            if (BuildConfig.DEBUG) Log.d(TAG, "Valid media IDs from server: $validMediaIds")
            
            val allLocalMedia = db.mediaDao().getAll()
            var deletedCount = 0
            for (localMedia in allLocalMedia) {
                if (localMedia.isProtected || localMedia.isDefaultAsset) {
                    if (BuildConfig.DEBUG) Log.d(TAG, "Skipping protected/default media: ${localMedia.remoteId}")
                    continue
                }
                
                if (localMedia.remoteId !in validMediaIds) {
                    if (BuildConfig.DEBUG) Log.d(TAG, "Authoritative cleanup: deleting stale media ${localMedia.remoteId} (${localMedia.filenameOriginal})")
                    try {
                        localMedia.localPath?.let { path ->
                            val file = java.io.File(path)
                            if (file.exists()) {
                                file.delete()
                                if (BuildConfig.DEBUG) Log.d(TAG, "Deleted file: $path")
                            }
                        }
                        db.mediaDao().delete(localMedia.id)
                        deletedCount++
                    } catch (e: Exception) {
                        Log.e(TAG, "Failed to delete stale media ${localMedia.remoteId}: ${e.message}")
                    }
                }
            }
            if (deletedCount > 0) {
                if (BuildConfig.DEBUG) Log.d(TAG, "Authoritative cleanup completed: deleted $deletedCount stale media items")
            }
            
            syncResponse.cleanupInstructions?.let { cleanup ->
                if (BuildConfig.DEBUG) Log.d(TAG, "Running additional server cleanup: ${cleanup.deleteMediaIds.size} items to delete")
                storageCleanup.performCleanup(
                    deleteMediaIds = cleanup.deleteMediaIds,
                    maxStorageBytes = cleanup.maxStorageBytes,
                    retentionDays = cleanup.retentionDays
                )
            }
            
            db.syncMetadataDao().upsert(
                SyncMetadata(SyncMetadata.KEY_CONFIG_VERSION, syncResponse.configVersion.toString())
            )
            
            updateSyncMetadata(SyncMetadata.STATUS_SUCCESS, null)
            
            if (BuildConfig.DEBUG) Log.d(TAG, "Sync complete: downloaded $mediaDownloaded, failed $mediaFailed, deleted $deletedCount")
            return SyncResult(
                success = true,
                mediaDownloaded = mediaDownloaded,
                mediaFailed = mediaFailed,
                mediaDeleted = deletedCount,
                errors = errors
            )
            
        } catch (e: Exception) {
            Log.e(TAG, "Sync error: ${e.message}", e)
            updateSyncMetadata(SyncMetadata.STATUS_FAILED, e.message)
            return SyncResult(
                success = false,
                mediaDownloaded = mediaDownloaded,
                mediaFailed = mediaFailed,
                mediaDeleted = 0,
                errors = errors + (e.message ?: "Unknown error")
            )
        }
    }
    
    private suspend fun updateSyncMetadata(status: String, error: String?) {
        db.syncMetadataDao().upsert(SyncMetadata(SyncMetadata.KEY_LAST_SYNC, System.currentTimeMillis().toString()))
        db.syncMetadataDao().upsert(SyncMetadata(SyncMetadata.KEY_SYNC_STATUS, status))
        error?.let { db.syncMetadataDao().upsert(SyncMetadata(SyncMetadata.KEY_SYNC_ERROR, it)) }
    }
    
    suspend fun getLastSyncTime(): Long? {
        return db.syncMetadataDao().getValue(SyncMetadata.KEY_LAST_SYNC)?.toLongOrNull()
    }
    
    suspend fun getSyncStatus(): String {
        return db.syncMetadataDao().getValue(SyncMetadata.KEY_SYNC_STATUS) ?: SyncMetadata.STATUS_IDLE
    }
    
    suspend fun hasLocalData(): Boolean {
        val screen = db.screenDao().getFirst()
        val playlistCount = screen?.let { db.playlistItemDao().countByScreenId(it.id) } ?: 0
        return screen != null && playlistCount > 0
    }
    
    suspend fun requestPairingCode(deviceId: String, deviceModel: String): Result<PairingCodeResponse> = withContext(Dispatchers.IO) {
        try {
            val url = "${BuildConfig.CMS_BASE_URL}/api/devices/pairing-code"
            if (BuildConfig.DEBUG) Log.d(TAG, "Requesting pairing code from: $url")
            
            val pairingRequest = PairingCodeRequest(
                deviceId = deviceId,
                deviceModel = deviceModel,
                appVersion = BuildConfig.VERSION_NAME
            )
            
            val jsonBody = gson.toJson(pairingRequest)
            val requestBody = jsonBody.toRequestBody("application/json".toMediaType())
            
            val httpRequest = Request.Builder()
                .url(url)
                .header("User-Agent", "ReputlyTV/${BuildConfig.VERSION_NAME} Android")
                .post(requestBody)
                .build()
            
            val response = client.newCall(httpRequest).execute()
            
            if (!response.isSuccessful) {
                Log.e(TAG, "Pairing code request failed: ${response.code}")
                return@withContext Result.failure(Exception("Pairing code request failed: ${response.code}"))
            }
            
            val body = response.body?.string() ?: return@withContext Result.failure(Exception("Empty response"))
            if (BuildConfig.DEBUG) Log.d(TAG, "Pairing code response: $body")
            
            val pairingResponse = gson.fromJson(body, PairingCodeResponse::class.java)
            Result.success(pairingResponse)
            
        } catch (e: Exception) {
            Log.e(TAG, "Pairing code request error: ${e.message}", e)
            Result.failure(e)
        }
    }
    
    suspend fun checkPairingStatus(code: String): Result<PairingStatusResponse> = withContext(Dispatchers.IO) {
        try {
            val url = "${BuildConfig.CMS_BASE_URL}/api/devices/pairing-status/$code"
            if (BuildConfig.DEBUG) Log.d(TAG, "Checking pairing status from: $url")
            
            val httpRequest = Request.Builder()
                .url(url)
                .header("User-Agent", "ReputlyTV/${BuildConfig.VERSION_NAME} Android")
                .get()
                .build()
            
            val response = client.newCall(httpRequest).execute()
            
            if (!response.isSuccessful) {
                Log.e(TAG, "Pairing status check failed: ${response.code}")
                return@withContext Result.failure(Exception("Pairing status check failed: ${response.code}"))
            }
            
            val body = response.body?.string() ?: return@withContext Result.failure(Exception("Empty response"))
            if (BuildConfig.DEBUG) Log.d(TAG, "Pairing status response: $body")
            
            val statusResponse = gson.fromJson(body, PairingStatusResponse::class.java)
            Result.success(statusResponse)
            
        } catch (e: Exception) {
            Log.e(TAG, "Pairing status check error: ${e.message}", e)
            Result.failure(e)
        }
    }
    
    suspend fun countDownloadedMedia(): Int = withContext(Dispatchers.IO) {
        try {
            db.mediaDao().getAll().count { it.downloadStatus == LocalMedia.STATUS_COMPLETE }
        } catch (e: Exception) {
            Log.e(TAG, "Error counting downloaded media: ${e.message}")
            0
        }
    }
}

data class SyncResult(
    val success: Boolean,
    val mediaDownloaded: Int,
    val mediaFailed: Int,
    val mediaDeleted: Int,
    val errors: List<String>
)
