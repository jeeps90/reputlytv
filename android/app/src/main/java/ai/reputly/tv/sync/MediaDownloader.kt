package ai.reputly.tv.sync

import android.content.Context
import android.util.Log
import ai.reputly.tv.data.AppDatabase
import ai.reputly.tv.data.LocalMedia
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.File
import java.io.FileOutputStream
import java.security.MessageDigest
import java.util.concurrent.TimeUnit

class MediaDownloader(private val context: Context) {
    
    companion object {
        private const val TAG = "MediaDownloader"
        private const val MEDIA_DIR = "media_files"
    }
    
    private val client = OkHttpClient.Builder()
        .connectTimeout(60, TimeUnit.SECONDS)
        .readTimeout(120, TimeUnit.SECONDS)
        .writeTimeout(60, TimeUnit.SECONDS)
        .build()
    
    private val db = AppDatabase.getInstance(context)
    private val mediaDao = db.mediaDao()
    
    private val mediaDir: File
        get() {
            val dir = File(context.filesDir, MEDIA_DIR)
            if (!dir.exists()) {
                dir.mkdirs()
            }
            return dir
        }
    
    suspend fun downloadMedia(
        media: LocalMedia,
        downloadUrl: String,
        onProgress: (Int) -> Unit = {}
    ): Result<String> = withContext(Dispatchers.IO) {
        try {
            Log.d(TAG, "Starting download for media ${media.remoteId}: $downloadUrl")
            
            mediaDao.updateDownloadProgress(media.id, LocalMedia.STATUS_DOWNLOADING, 0)
            
            val request = Request.Builder()
                .url(downloadUrl)
                .build()
            
            val response = client.newCall(request).execute()
            
            if (!response.isSuccessful) {
                Log.e(TAG, "Download failed with code: ${response.code}")
                mediaDao.updateDownloadProgress(media.id, LocalMedia.STATUS_FAILED, 0)
                return@withContext Result.failure(Exception("Download failed: ${response.code}"))
            }
            
            val body = response.body ?: run {
                mediaDao.updateDownloadProgress(media.id, LocalMedia.STATUS_FAILED, 0)
                return@withContext Result.failure(Exception("Empty response body"))
            }
            
            val contentLength = body.contentLength()
            val extension = getExtension(media.filenameOriginal, media.mimeType)
            val localFile = File(mediaDir, "${media.remoteId}$extension")
            
            var bytesDownloaded = 0L
            val buffer = ByteArray(8192)
            
            FileOutputStream(localFile).use { output ->
                body.byteStream().use { input ->
                    var read: Int
                    while (input.read(buffer).also { read = it } != -1) {
                        output.write(buffer, 0, read)
                        bytesDownloaded += read
                        
                        if (contentLength > 0) {
                            val progress = ((bytesDownloaded * 100) / contentLength).toInt()
                            onProgress(progress)
                            mediaDao.updateDownloadProgress(media.id, LocalMedia.STATUS_DOWNLOADING, progress)
                        }
                    }
                }
            }
            
            val localPath = localFile.absolutePath
            Log.d(TAG, "Download complete: $localPath (${bytesDownloaded} bytes)")
            
            mediaDao.updateDownloadComplete(media.id, LocalMedia.STATUS_COMPLETE, localPath)
            
            Result.success(localPath)
            
        } catch (e: Exception) {
            Log.e(TAG, "Download error for media ${media.remoteId}: ${e.message}", e)
            mediaDao.updateDownloadProgress(media.id, LocalMedia.STATUS_FAILED, 0)
            Result.failure(e)
        }
    }
    
    fun deleteMediaFile(localPath: String): Boolean {
        return try {
            val file = File(localPath)
            if (file.exists()) {
                file.delete()
            } else {
                true
            }
        } catch (e: Exception) {
            Log.e(TAG, "Error deleting file: $localPath", e)
            false
        }
    }
    
    fun getStorageUsed(): Long {
        return try {
            mediaDir.walkTopDown()
                .filter { it.isFile }
                .sumOf { it.length() }
        } catch (e: Exception) {
            Log.e(TAG, "Error calculating storage", e)
            0L
        }
    }
    
    fun getAvailableStorage(): Long {
        return try {
            context.filesDir.freeSpace
        } catch (e: Exception) {
            Log.e(TAG, "Error getting free space", e)
            0L
        }
    }
    
    fun getTotalStorage(): Long {
        return try {
            context.filesDir.totalSpace
        } catch (e: Exception) {
            Log.e(TAG, "Error getting total space", e)
            0L
        }
    }
    
    fun computeChecksum(file: File): String? {
        return try {
            val digest = MessageDigest.getInstance("MD5")
            file.inputStream().use { input ->
                val buffer = ByteArray(8192)
                var read: Int
                while (input.read(buffer).also { read = it } != -1) {
                    digest.update(buffer, 0, read)
                }
            }
            digest.digest().joinToString("") { "%02x".format(it) }
        } catch (e: Exception) {
            Log.e(TAG, "Error computing checksum", e)
            null
        }
    }
    
    private fun getExtension(filename: String, mimeType: String): String {
        val fromFilename = filename.substringAfterLast('.', "")
        if (fromFilename.isNotEmpty()) {
            return ".$fromFilename"
        }
        
        return when {
            mimeType.contains("jpeg") || mimeType.contains("jpg") -> ".jpg"
            mimeType.contains("png") -> ".png"
            mimeType.contains("gif") -> ".gif"
            mimeType.contains("webp") -> ".webp"
            mimeType.contains("mp4") -> ".mp4"
            mimeType.contains("webm") -> ".webm"
            else -> ""
        }
    }
}
