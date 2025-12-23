package ai.reputly.tv.sync

import android.content.Context
import android.util.Log
import ai.reputly.tv.data.AppDatabase
import ai.reputly.tv.data.LocalMedia
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File

class StorageCleanup(private val context: Context) {
    
    companion object {
        private const val TAG = "StorageCleanup"
        private const val MAX_STORAGE_PERCENT = 0.70
        private const val RETENTION_DAYS = 30
        private const val MS_PER_DAY = 24 * 60 * 60 * 1000L
    }
    
    private val db = AppDatabase.getInstance(context)
    private val mediaDao = db.mediaDao()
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
                    if (media != null && deleteMedia(media)) {
                        deletedCount++
                        freedBytes += media.sizeBytes
                    }
                }
            }
            
            Log.d(TAG, "Cleaning up orphaned media")
            val orphanedMedia = mediaDao.getOrphanedMedia()
            for (media in orphanedMedia) {
                if (deleteMedia(media)) {
                    deletedCount++
                    freedBytes += media.sizeBytes
                    Log.d(TAG, "Deleted orphaned media: ${media.remoteId}")
                }
            }
            
            val cutoffTime = System.currentTimeMillis() - (retentionDays * MS_PER_DAY)
            val allMedia = mediaDao.getAll()
            val expiredMedia = allMedia.filter { 
                it.lastUsedAt > 0 && it.lastUsedAt < cutoffTime && it.isDownloaded 
            }
            for (media in expiredMedia) {
                val isInPlaylist = isMediaInPlaylist(media.id)
                if (!isInPlaylist && deleteMedia(media)) {
                    deletedCount++
                    freedBytes += media.sizeBytes
                    Log.d(TAG, "Deleted expired media: ${media.remoteId}")
                }
            }
            
            val effectiveMaxBytes = maxStorageBytes ?: calculateMaxStorage()
            val currentUsage = mediaDao.getTotalDownloadedSize() ?: 0L
            
            if (currentUsage > effectiveMaxBytes) {
                Log.d(TAG, "Storage over limit: ${currentUsage / 1024 / 1024}MB > ${effectiveMaxBytes / 1024 / 1024}MB")
                val mediaByLastUsed = allMedia
                    .filter { it.isDownloaded && !isMediaInPlaylist(it.id) }
                    .sortedBy { it.lastUsedAt }
                
                var currentSize = currentUsage
                for (media in mediaByLastUsed) {
                    if (currentSize <= effectiveMaxBytes) break
                    if (deleteMedia(media)) {
                        currentSize -= media.sizeBytes
                        deletedCount++
                        freedBytes += media.sizeBytes
                        Log.d(TAG, "Deleted for storage: ${media.remoteId}")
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
    
    private suspend fun deleteMedia(media: LocalMedia): Boolean {
        return try {
            media.localPath?.let { downloader.deleteMediaFile(it) }
            mediaDao.delete(media.id)
            true
        } catch (e: Exception) {
            Log.e(TAG, "Error deleting media ${media.remoteId}: ${e.message}")
            false
        }
    }
    
    private suspend fun isMediaInPlaylist(mediaLocalId: Long): Boolean {
        val playlistDao = db.playlistItemDao()
        val screenDao = db.screenDao()
        val screen = screenDao.getFirst() ?: return false
        val items = playlistDao.getByScreenId(screen.id)
        return items.any { it.mediaLocalId == mediaLocalId }
    }
    
    private fun calculateMaxStorage(): Long {
        val totalSpace = downloader.getTotalStorage()
        return (totalSpace * MAX_STORAGE_PERCENT).toLong()
    }
    
    private fun cleanupOrphanedFiles() {
        try {
            val mediaDir = File(context.filesDir, "media_files")
            if (!mediaDir.exists()) return
            
            val knownPaths = mutableSetOf<String>()
            
            mediaDir.listFiles()?.forEach { file ->
                val path = file.absolutePath
                if (path !in knownPaths && file.isFile) {
                    Log.d(TAG, "Deleting orphaned file: ${file.name}")
                    file.delete()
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
        val maxAllowed = (total * MAX_STORAGE_PERCENT).toLong()
        
        return StorageStats(
            usedBytes = used,
            availableBytes = available,
            totalBytes = total,
            maxAllowedBytes = maxAllowed,
            usagePercent = if (total > 0) (used.toDouble() / total * 100).toInt() else 0
        )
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
