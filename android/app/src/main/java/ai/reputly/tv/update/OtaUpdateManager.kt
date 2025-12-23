package ai.reputly.tv.update

import android.app.DownloadManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.util.Log
import androidx.core.content.FileProvider
import ai.reputly.tv.BuildConfig
import ai.reputly.tv.data.AppDatabase
import ai.reputly.tv.data.OtaUpdateInfo
import ai.reputly.tv.sync.DeviceSyncResponse
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.util.Calendar

class OtaUpdateManager(private val context: Context) {

    companion object {
        private const val TAG = "OtaUpdateManager"
        private const val APK_FILENAME = "reputly-tv-update.apk"
        private const val SCHEDULED_INSTALL_HOUR = 3
    }

    private val db = AppDatabase.getInstance(context)
    private val downloadManager = context.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
    private var currentDownloadId: Long = -1

    suspend fun checkForUpdate(syncResponse: DeviceSyncResponse): UpdateCheckResult {
        val latestVersion = syncResponse.latestAppVersion ?: return UpdateCheckResult.NoUpdate
        val updateUrl = syncResponse.updateUrl ?: return UpdateCheckResult.NoUpdate
        val isMandatory = syncResponse.updateMandatory

        val currentVersion = BuildConfig.VERSION_NAME
        
        if (!isNewerVersion(latestVersion, currentVersion)) {
            Log.d(TAG, "Current version $currentVersion is up to date (server: $latestVersion)")
            return UpdateCheckResult.NoUpdate
        }

        Log.d(TAG, "Update available: $currentVersion -> $latestVersion (mandatory: $isMandatory)")

        val existingUpdate = withContext(Dispatchers.IO) {
            db.otaUpdateInfoDao().get()
        }

        if (existingUpdate?.latestVersion == latestVersion && 
            existingUpdate.downloadStatus == OtaUpdateInfo.STATUS_DOWNLOADED &&
            existingUpdate.downloadedApkPath != null) {
            val apkFile = File(existingUpdate.downloadedApkPath)
            if (apkFile.exists()) {
                Log.d(TAG, "Update already downloaded: ${existingUpdate.downloadedApkPath}")
                return if (isMandatory) {
                    UpdateCheckResult.MandatoryUpdateReady(existingUpdate.downloadedApkPath)
                } else {
                    UpdateCheckResult.OptionalUpdateReady(existingUpdate.downloadedApkPath, existingUpdate.scheduledInstallTime)
                }
            }
        }

        val updateInfo = OtaUpdateInfo(
            latestVersion = latestVersion,
            updateUrl = updateUrl,
            isMandatory = isMandatory,
            downloadStatus = OtaUpdateInfo.STATUS_PENDING
        )
        
        withContext(Dispatchers.IO) {
            db.otaUpdateInfoDao().upsert(updateInfo)
        }

        return if (isMandatory) {
            UpdateCheckResult.MandatoryUpdateAvailable(latestVersion, updateUrl)
        } else {
            UpdateCheckResult.OptionalUpdateAvailable(latestVersion, updateUrl)
        }
    }

    suspend fun downloadUpdate(updateUrl: String, version: String): DownloadResult {
        try {
            Log.d(TAG, "Starting APK download from: $updateUrl")

            withContext(Dispatchers.IO) {
                db.otaUpdateInfoDao().updateDownloadStatus(
                    OtaUpdateInfo.STATUS_DOWNLOADING,
                    null
                )
            }

            val downloadDir = context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS)
                ?: return DownloadResult.Error("Downloads directory not available")

            val apkFile = File(downloadDir, APK_FILENAME)
            if (apkFile.exists()) {
                apkFile.delete()
            }

            val request = DownloadManager.Request(Uri.parse(updateUrl)).apply {
                setTitle("Reputly TV Update v$version")
                setDescription("Downloading app update...")
                setDestinationUri(Uri.fromFile(apkFile))
                setNotificationVisibility(DownloadManager.Request.VISIBILITY_HIDDEN)
                setAllowedNetworkTypes(
                    DownloadManager.Request.NETWORK_WIFI or 
                    DownloadManager.Request.NETWORK_MOBILE
                )
            }

            currentDownloadId = downloadManager.enqueue(request)
            Log.d(TAG, "Download enqueued with ID: $currentDownloadId")

            return DownloadResult.Started(currentDownloadId, apkFile.absolutePath)

        } catch (e: Exception) {
            Log.e(TAG, "Download failed: ${e.message}", e)
            withContext(Dispatchers.IO) {
                db.otaUpdateInfoDao().updateDownloadStatus(
                    OtaUpdateInfo.STATUS_FAILED,
                    null
                )
            }
            return DownloadResult.Error(e.message ?: "Unknown error")
        }
    }

    suspend fun onDownloadComplete(downloadId: Long) {
        if (downloadId != currentDownloadId) return

        try {
            val query = DownloadManager.Query().setFilterById(downloadId)
            val cursor = downloadManager.query(query)
            
            if (cursor.moveToFirst()) {
                val statusIndex = cursor.getColumnIndex(DownloadManager.COLUMN_STATUS)
                val status = cursor.getInt(statusIndex)
                
                if (status == DownloadManager.STATUS_SUCCESSFUL) {
                    val uriIndex = cursor.getColumnIndex(DownloadManager.COLUMN_LOCAL_URI)
                    val localUri = cursor.getString(uriIndex)
                    val filePath = Uri.parse(localUri).path ?: ""
                    
                    Log.d(TAG, "Download completed: $filePath")
                    
                    withContext(Dispatchers.IO) {
                        db.otaUpdateInfoDao().updateDownloadStatus(
                            OtaUpdateInfo.STATUS_DOWNLOADED,
                            filePath
                        )
                    }

                    val updateInfo = withContext(Dispatchers.IO) {
                        db.otaUpdateInfoDao().get()
                    }

                    if (updateInfo?.isMandatory == true) {
                        promptInstall(filePath)
                    } else {
                        scheduleInstallOutsidePlaybackHours()
                    }
                } else {
                    Log.e(TAG, "Download failed with status: $status")
                    withContext(Dispatchers.IO) {
                        db.otaUpdateInfoDao().updateDownloadStatus(
                            OtaUpdateInfo.STATUS_FAILED,
                            null
                        )
                    }
                }
            }
            cursor.close()
        } catch (e: Exception) {
            Log.e(TAG, "Error processing download completion: ${e.message}", e)
        }
    }

    private suspend fun scheduleInstallOutsidePlaybackHours() {
        val calendar = Calendar.getInstance()
        
        if (calendar.get(Calendar.HOUR_OF_DAY) >= SCHEDULED_INSTALL_HOUR) {
            calendar.add(Calendar.DAY_OF_YEAR, 1)
        }
        calendar.set(Calendar.HOUR_OF_DAY, SCHEDULED_INSTALL_HOUR)
        calendar.set(Calendar.MINUTE, 0)
        calendar.set(Calendar.SECOND, 0)

        val scheduledTime = calendar.timeInMillis
        
        withContext(Dispatchers.IO) {
            db.otaUpdateInfoDao().updateScheduledInstallTime(scheduledTime)
        }

        Log.d(TAG, "Update scheduled for ${calendar.time}")
    }

    suspend fun checkScheduledInstall(): Boolean {
        val updateInfo = withContext(Dispatchers.IO) {
            db.otaUpdateInfoDao().get()
        } ?: return false

        if (updateInfo.downloadStatus != OtaUpdateInfo.STATUS_DOWNLOADED) {
            return false
        }

        val scheduledTime = updateInfo.scheduledInstallTime ?: return false
        
        if (System.currentTimeMillis() >= scheduledTime) {
            val apkPath = updateInfo.downloadedApkPath
            if (apkPath != null && File(apkPath).exists()) {
                Log.d(TAG, "Scheduled install time reached, prompting install")
                promptInstall(apkPath)
                return true
            }
        }

        return false
    }

    fun promptInstall(apkPath: String) {
        try {
            val apkFile = File(apkPath)
            if (!apkFile.exists()) {
                Log.e(TAG, "APK file not found: $apkPath")
                return
            }

            val apkUri = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                FileProvider.getUriForFile(
                    context,
                    "${context.packageName}.fileprovider",
                    apkFile
                )
            } else {
                Uri.fromFile(apkFile)
            }

            val installIntent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(apkUri, "application/vnd.android.package-archive")
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_GRANT_READ_URI_PERMISSION
            }

            context.startActivity(installIntent)
            Log.d(TAG, "Install prompt shown for: $apkPath")

        } catch (e: Exception) {
            Log.e(TAG, "Failed to prompt install: ${e.message}", e)
        }
    }

    suspend fun getPendingUpdate(): OtaUpdateInfo? {
        return withContext(Dispatchers.IO) {
            db.otaUpdateInfoDao().get()
        }
    }

    suspend fun clearPendingUpdate() {
        withContext(Dispatchers.IO) {
            db.otaUpdateInfoDao().clear()
        }

        val downloadDir = context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS)
        val apkFile = File(downloadDir, APK_FILENAME)
        if (apkFile.exists()) {
            apkFile.delete()
        }
    }

    private fun isNewerVersion(serverVersion: String, currentVersion: String): Boolean {
        try {
            val serverParts = serverVersion.split(".").map { it.toIntOrNull() ?: 0 }
            val currentParts = currentVersion.split(".").map { it.toIntOrNull() ?: 0 }

            val maxLength = maxOf(serverParts.size, currentParts.size)
            for (i in 0 until maxLength) {
                val serverPart = serverParts.getOrElse(i) { 0 }
                val currentPart = currentParts.getOrElse(i) { 0 }
                
                if (serverPart > currentPart) return true
                if (serverPart < currentPart) return false
            }
            return false
        } catch (e: Exception) {
            Log.e(TAG, "Version comparison failed: ${e.message}")
            return false
        }
    }

    sealed class UpdateCheckResult {
        object NoUpdate : UpdateCheckResult()
        data class MandatoryUpdateAvailable(val version: String, val url: String) : UpdateCheckResult()
        data class OptionalUpdateAvailable(val version: String, val url: String) : UpdateCheckResult()
        data class MandatoryUpdateReady(val apkPath: String) : UpdateCheckResult()
        data class OptionalUpdateReady(val apkPath: String, val scheduledTime: Long?) : UpdateCheckResult()
    }

    sealed class DownloadResult {
        data class Started(val downloadId: Long, val filePath: String) : DownloadResult()
        data class Error(val message: String) : DownloadResult()
    }
}
