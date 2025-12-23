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

sealed class DownloadResult {
    data class Success(val localPath: String) : DownloadResult()
    data class Failed(val error: String, val retryable: Boolean = true) : DownloadResult()
    object ChecksumMismatch : DownloadResult()
}

class MediaDownloader(private val context: Context) {
    
    companion object {
        private const val TAG = "MediaDownloader"
        private const val MEDIA_DIR = "media_files"
        private const val TEMP_DIR = "media_temp"
        private const val MAX_RETRY_ATTEMPTS = 3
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
    
    private val tempDir: File
        get() {
            val dir = File(context.filesDir, TEMP_DIR)
            if (!dir.exists()) {
                dir.mkdirs()
            }
            return dir
        }
    
    suspend fun downloadMedia(
        media: LocalMedia,
        downloadUrl: String,
        expectedChecksum: String? = null,
        onProgress: (Int) -> Unit = {}
    ): Result<String> = withContext(Dispatchers.IO) {
        var lastError: Exception? = null
        
        for (attempt in 1..MAX_RETRY_ATTEMPTS) {
            Log.d(TAG, "Download attempt $attempt/$MAX_RETRY_ATTEMPTS for media ${media.remoteId}")
            
            val result = attemptDownload(media, downloadUrl, expectedChecksum, onProgress)
            
            when (result) {
                is DownloadResult.Success -> {
                    return@withContext Result.success(result.localPath)
                }
                is DownloadResult.ChecksumMismatch -> {
                    Log.w(TAG, "Checksum mismatch on attempt $attempt for media ${media.remoteId}")
                    if (attempt == MAX_RETRY_ATTEMPTS) {
                        mediaDao.updateDownloadProgress(media.id, LocalMedia.STATUS_FAILED, 0)
                        return@withContext Result.failure(Exception("Checksum verification failed after $MAX_RETRY_ATTEMPTS attempts"))
                    }
                }
                is DownloadResult.Failed -> {
                    lastError = Exception(result.error)
                    Log.e(TAG, "Download failed on attempt $attempt: ${result.error}")
                    if (!result.retryable || attempt == MAX_RETRY_ATTEMPTS) {
                        mediaDao.updateDownloadProgress(media.id, LocalMedia.STATUS_FAILED, 0)
                        return@withContext Result.failure(lastError)
                    }
                }
            }
        }
        
        mediaDao.updateDownloadProgress(media.id, LocalMedia.STATUS_FAILED, 0)
        Result.failure(lastError ?: Exception("Download failed after $MAX_RETRY_ATTEMPTS attempts"))
    }
    
    private suspend fun attemptDownload(
        media: LocalMedia,
        downloadUrl: String,
        expectedChecksum: String?,
        onProgress: (Int) -> Unit
    ): DownloadResult {
        var tempFile: File? = null
        
        try {
            Log.d(TAG, "Starting download for media ${media.remoteId}: $downloadUrl")
            
            mediaDao.updateDownloadProgress(media.id, LocalMedia.STATUS_DOWNLOADING, 0)
            
            val request = Request.Builder()
                .url(downloadUrl)
                .build()
            
            val response = client.newCall(request).execute()
            
            if (!response.isSuccessful) {
                Log.e(TAG, "Download failed with code: ${response.code}")
                return DownloadResult.Failed("Download failed: ${response.code}", retryable = response.code in 500..599)
            }
            
            val body = response.body ?: run {
                return DownloadResult.Failed("Empty response body", retryable = true)
            }
            
            val contentLength = body.contentLength()
            val extension = getExtension(media.filenameOriginal, media.mimeType)
            
            tempFile = File(tempDir, "${media.remoteId}_${System.currentTimeMillis()}$extension")
            val finalFile = File(mediaDir, "${media.remoteId}$extension")
            
            var bytesDownloaded = 0L
            val buffer = ByteArray(8192)
            
            FileOutputStream(tempFile).use { output ->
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
            
            Log.d(TAG, "Download complete to temp: ${tempFile.absolutePath} (${bytesDownloaded} bytes)")
            
            if (expectedChecksum != null) {
                val actualChecksum = computeChecksum(tempFile)
                if (actualChecksum == null) {
                    tempFile.delete()
                    return DownloadResult.Failed("Failed to compute checksum", retryable = true)
                }
                
                if (!actualChecksum.equals(expectedChecksum, ignoreCase = true)) {
                    Log.e(TAG, "Checksum mismatch: expected=$expectedChecksum, actual=$actualChecksum")
                    tempFile.delete()
                    return DownloadResult.ChecksumMismatch
                }
                
                Log.d(TAG, "Checksum verified successfully: $actualChecksum")
            }
            
            if (finalFile.exists()) {
                finalFile.delete()
            }
            
            val moveSuccess = tempFile.renameTo(finalFile)
            if (!moveSuccess) {
                tempFile.copyTo(finalFile, overwrite = true)
                tempFile.delete()
            }
            
            val localPath = finalFile.absolutePath
            Log.d(TAG, "File moved to final location: $localPath")
            
            mediaDao.updateDownloadComplete(media.id, LocalMedia.STATUS_COMPLETE, localPath)
            
            return DownloadResult.Success(localPath)
            
        } catch (e: Exception) {
            Log.e(TAG, "Download error for media ${media.remoteId}: ${e.message}", e)
            tempFile?.let { 
                try { it.delete() } catch (ignored: Exception) {}
            }
            return DownloadResult.Failed(e.message ?: "Unknown error", retryable = true)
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
    
    fun cleanupTempFiles() {
        try {
            tempDir.listFiles()?.forEach { file ->
                if (file.isFile) {
                    file.delete()
                }
            }
            Log.d(TAG, "Temp files cleaned up")
        } catch (e: Exception) {
            Log.e(TAG, "Error cleaning up temp files", e)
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
