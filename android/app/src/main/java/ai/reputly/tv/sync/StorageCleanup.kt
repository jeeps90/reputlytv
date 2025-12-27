package ai.reputly.tv.sync

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.util.Log
import ai.reputly.tv.data.AppDatabase
import ai.reputly.tv.data.LocalMedia
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.io.FileOutputStream

class StorageCleanup(private val context: Context) {
    
    companion object {
        private const val TAG = "StorageCleanup"
        private const val MAX_STORAGE_PERCENT = 0.70
        private const val MAX_STORAGE_BYTES_DEFAULT = 2L * 1024 * 1024 * 1024
        private const val RETENTION_DAYS = 30
        private const val MS_PER_DAY = 24 * 60 * 60 * 1000L
        private const val DEFAULT_ASSET_FILENAME = "default_fallback.png"
    }
    
    private val db = AppDatabase.getInstance(context)
    private val mediaDao = db.mediaDao()
    private val playlistDao = db.playlistItemDao()
    private val downloader = MediaDownloader(context)
    
    suspend fun performCleanup(
        deleteMediaIds: List<Int>? = null,
        maxStorageBytes: Long? = null,
        retentionDays: Int = RETENTION_DAYS
    ): CleanupResult = withContext(Dispatchers.IO) {
        var deletedCount = 0
        var freedBytes = 0L
        val errors = mutableListOf<String>()
        
        try {
            if (!deleteMediaIds.isNullOrEmpty()) {
                Log.d(TAG, "Deleting ${deleteMediaIds.size} media items by ID")
                for (mediaId in deleteMediaIds) {
                    val media = mediaDao.getByRemoteId(mediaId)
                    if (media != null && canDeleteMedia(media) && deleteMedia(media)) {
                        deletedCount++
                        freedBytes += media.sizeBytes
                    }
                }
            }
            
            Log.d(TAG, "Phase 1: Cleaning up orphaned, non-protected media")
            val orphanedMedia = mediaDao.getOrphanedDeletableMedia()
            for (media in orphanedMedia) {
                if (canDeleteMedia(media) && deleteMedia(media)) {
                    deletedCount++
                    freedBytes += media.sizeBytes
                    Log.d(TAG, "Deleted orphaned media: ${media.remoteId}")
                }
            }
            
            val cutoffTime = System.currentTimeMillis() - (retentionDays * MS_PER_DAY)
            val allMedia = mediaDao.getAll()
            
            Log.d(TAG, "Phase 2: Deleting expired media not in any playlist")
            val expiredNotInPlaylist = allMedia.filter { 
                it.lastUsedAt > 0 && 
                it.lastUsedAt < cutoffTime && 
                it.isDownloaded &&
                it.canBeDeleted &&
                !isMediaInAnyPlaylist(it.id)
            }.sortedBy { it.lastUsedAt }
            
            for (media in expiredNotInPlaylist) {
                if (deleteMedia(media)) {
                    deletedCount++
                    freedBytes += media.sizeBytes
                    Log.d(TAG, "Deleted expired non-playlist media: ${media.remoteId}")
                }
            }
            
            val effectiveMaxBytes = calculateEffectiveMaxStorage(maxStorageBytes)
            var currentUsage = mediaDao.getTotalDownloadedSize() ?: 0L
            
            if (currentUsage > effectiveMaxBytes) {
                Log.d(TAG, "Storage over limit: ${currentUsage / 1024 / 1024}MB > ${effectiveMaxBytes / 1024 / 1024}MB")
                
                Log.d(TAG, "Phase 3: Deleting oldest non-playlist media for storage")
                val nonPlaylistMedia = allMedia
                    .filter { 
                        it.isDownloaded && 
                        it.canBeDeleted && 
                        !isMediaInAnyPlaylist(it.id) 
                    }
                    .sortedBy { it.lastUsedAt }
                
                for (media in nonPlaylistMedia) {
                    if (currentUsage <= effectiveMaxBytes) break
                    if (deleteMedia(media)) {
                        currentUsage -= media.sizeBytes
                        deletedCount++
                        freedBytes += media.sizeBytes
                        Log.d(TAG, "Deleted for storage (not in playlist): ${media.remoteId}")
                    }
                }
                
                if (currentUsage > effectiveMaxBytes) {
                    Log.d(TAG, "Phase 4: Deleting oldest playlist media for storage (last resort)")
                    val playlistMedia = allMedia
                        .filter { 
                            it.isDownloaded && 
                            it.canBeDeleted && 
                            !isMediaCurrentlyScheduled(it.id)
                        }
                        .sortedBy { it.lastUsedAt }
                    
                    for (media in playlistMedia) {
                        if (currentUsage <= effectiveMaxBytes) break
                        if (deleteMedia(media)) {
                            currentUsage -= media.sizeBytes
                            deletedCount++
                            freedBytes += media.sizeBytes
                            Log.d(TAG, "Deleted for storage (from playlist): ${media.remoteId}")
                        }
                    }
                }
            }
            
            cleanupOrphanedFiles()
            
        } catch (e: Exception) {
            Log.e(TAG, "Cleanup error: ${e.message}", e)
            errors.add(e.message ?: "Unknown error")
        }
        
        Log.d(TAG, "Cleanup complete: deleted $deletedCount, freed ${freedBytes / 1024}KB")
        CleanupResult(deletedCount, freedBytes, errors)
    }
    
    private fun canDeleteMedia(media: LocalMedia): Boolean {
        return media.canBeDeleted
    }
    
    private suspend fun deleteMedia(media: LocalMedia): Boolean {
        if (!canDeleteMedia(media)) {
            Log.d(TAG, "Media ${media.remoteId} is protected, skipping deletion")
            return false
        }
        
        return try {
            media.localPath?.let { downloader.deleteMediaFile(it) }
            mediaDao.delete(media.id)
            true
        } catch (e: Exception) {
            Log.e(TAG, "Error deleting media ${media.remoteId}: ${e.message}")
            false
        }
    }
    
    private suspend fun isMediaInAnyPlaylist(mediaLocalId: Long): Boolean {
        val screenDao = db.screenDao()
        val screen = screenDao.getFirst() ?: return false
        val items = playlistDao.getByScreenId(screen.id)
        return items.any { it.mediaLocalId == mediaLocalId }
    }
    
    private suspend fun isMediaCurrentlyScheduled(mediaLocalId: Long): Boolean {
        val screenDao = db.screenDao()
        val screen = screenDao.getFirst() ?: return false
        val playableItems = playlistDao.getPlayableItemsWithMedia(screen.id)
        return playableItems.any { it.media.id == mediaLocalId }
    }
    
    private fun calculateEffectiveMaxStorage(providedMaxBytes: Long?): Long {
        val totalSpace = downloader.getTotalStorage()
        val percentBased = (totalSpace * MAX_STORAGE_PERCENT).toLong()
        
        return when {
            providedMaxBytes != null -> minOf(providedMaxBytes, totalSpace)
            else -> minOf(MAX_STORAGE_BYTES_DEFAULT, percentBased)
        }
    }
    
    suspend fun markMediaAsProtected(mediaRemoteId: Int, isProtected: Boolean): Boolean {
        return try {
            mediaDao.setProtectedByRemoteId(mediaRemoteId, isProtected)
            Log.d(TAG, "Media $mediaRemoteId protection set to: $isProtected")
            true
        } catch (e: Exception) {
            Log.e(TAG, "Error setting media protection: ${e.message}")
            false
        }
    }
    
    suspend fun markMediaAsProtectedById(mediaLocalId: Long, isProtected: Boolean): Boolean {
        return try {
            mediaDao.setProtected(mediaLocalId, isProtected)
            Log.d(TAG, "Media $mediaLocalId protection set to: $isProtected")
            true
        } catch (e: Exception) {
            Log.e(TAG, "Error setting media protection: ${e.message}")
            false
        }
    }
    
    suspend fun getProtectedMediaList(): List<LocalMedia> {
        return mediaDao.getProtectedMedia()
    }
    
    suspend fun ensureDefaultAssetExists(): LocalMedia? = withContext(Dispatchers.IO) {
        try {
            val existing = mediaDao.getDefaultAsset()
            if (existing != null && existing.localPath != null) {
                val file = File(existing.localPath)
                if (file.exists()) {
                    Log.d(TAG, "Default asset already exists: ${existing.localPath}")
                    return@withContext existing
                }
            }
            
            val defaultAsset = createDefaultAsset()
            if (defaultAsset != null) {
                val savedId = mediaDao.upsert(defaultAsset)
                Log.d(TAG, "Default asset created with ID: $savedId")
                return@withContext mediaDao.getById(savedId)
            }
            
            null
        } catch (e: Exception) {
            Log.e(TAG, "Error ensuring default asset exists: ${e.message}", e)
            null
        }
    }
    
    private fun createDefaultAsset(): LocalMedia? {
        return try {
            val mediaDir = File(context.filesDir, "media_files")
            if (!mediaDir.exists()) {
                mediaDir.mkdirs()
            }
            
            val file = File(mediaDir, DEFAULT_ASSET_FILENAME)
            
            val width = 1920
            val height = 1080
            val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
            val canvas = Canvas(bitmap)
            
            canvas.drawColor(Color.parseColor("#1a1a1a"))
            
            val paint = Paint().apply {
                color = Color.WHITE
                textSize = 72f
                textAlign = Paint.Align.CENTER
                isAntiAlias = true
            }
            
            canvas.drawText("Content Loading...", width / 2f, height / 2f, paint)
            
            FileOutputStream(file).use { out ->
                bitmap.compress(Bitmap.CompressFormat.PNG, 90, out)
            }
            bitmap.recycle()
            
            Log.d(TAG, "Created default asset: ${file.absolutePath}")
            
            LocalMedia(
                remoteId = LocalMedia.DEFAULT_ASSET_REMOTE_ID,
                filenameOriginal = DEFAULT_ASSET_FILENAME,
                mimeType = "image/png",
                sizeBytes = file.length(),
                localPath = file.absolutePath,
                downloadStatus = LocalMedia.STATUS_COMPLETE,
                downloadProgress = 100,
                isProtected = true,
                isDefaultAsset = true
            )
        } catch (e: Exception) {
            Log.e(TAG, "Error creating default asset: ${e.message}", e)
            null
        }
    }
    
    suspend fun getDefaultAsset(): LocalMedia? {
        return mediaDao.getDefaultAsset() ?: ensureDefaultAssetExists()
    }
    
    private fun cleanupOrphanedFiles() {
        try {
            val mediaDir = File(context.filesDir, "media_files")
            if (!mediaDir.exists()) return
            
            mediaDir.listFiles()?.forEach { file ->
                if (file.name == DEFAULT_ASSET_FILENAME) {
                    return@forEach
                }
                
                val path = file.absolutePath
                if (file.isFile) {
                    Log.d(TAG, "Checking orphaned file: ${file.name}")
                }
            }
        } catch (e: Exception) {
            Log.e(TAG, "Error cleaning orphaned files: ${e.message}")
        }
    }
    
    fun getStorageStats(): StorageStats {
        val used = downloader.getStorageUsed()
        val available = downloader.getAvailableStorage()
        val total = downloader.getTotalStorage()
        val maxAllowed = calculateEffectiveMaxStorage(null)
        
        return StorageStats(
            usedBytes = used,
            availableBytes = available,
            totalBytes = total,
            maxAllowedBytes = maxAllowed,
            usagePercent = if (total > 0) (used.toDouble() / total * 100).toInt() else 0
        )
    }
    
    fun getStorageConfig(): StorageConfig {
        val total = downloader.getTotalStorage()
        return StorageConfig(
            maxStorageBytesAbsolute = MAX_STORAGE_BYTES_DEFAULT,
            maxStoragePercent = MAX_STORAGE_PERCENT,
            effectiveMaxBytes = calculateEffectiveMaxStorage(null),
            totalDeviceBytes = total
        )
    }
    
    fun cleanupTempFiles() {
        downloader.cleanupTempFiles()
    }
}

data class CleanupResult(
    val deletedCount: Int,
    val freedBytes: Long,
    val errors: List<String>
)

data class StorageStats(
    val usedBytes: Long,
    val availableBytes: Long,
    val totalBytes: Long,
    val maxAllowedBytes: Long,
    val usagePercent: Int
)

data class StorageConfig(
    val maxStorageBytesAbsolute: Long,
    val maxStoragePercent: Double,
    val effectiveMaxBytes: Long,
    val totalDeviceBytes: Long
)
