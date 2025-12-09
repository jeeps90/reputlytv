package ai.reputly.tv

import android.app.Activity
import android.app.AlertDialog
import android.app.DownloadManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import androidx.core.content.FileProvider
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

data class AppVersionInfo(
    val latestVersionCode: Int,
    val latestVersionName: String,
    val apkUrl: String,
    val forceUpdate: Boolean,
    val releaseNotes: String?
)

class UpdateChecker(private val activity: Activity) {
    
    companion object {
        private const val TAG = "UpdateChecker"
        private const val APK_FILENAME = "reputly-tv-update.apk"
    }
    
    private val handler = Handler(Looper.getMainLooper())
    private var downloadReceiver: BroadcastReceiver? = null
    private var downloadId: Long = -1
    
    fun checkForUpdates(onComplete: (() -> Unit)? = null) {
        thread {
            try {
                // First, fetch admin PIN from player config if we have a screen ID
                fetchAdminPinFromConfig()
                
                val url = URL("${BuildConfig.CMS_BASE_URL}/api/app-version")
                val connection = url.openConnection() as HttpURLConnection
                connection.requestMethod = "GET"
                connection.connectTimeout = 10000
                connection.readTimeout = 10000
                
                val responseCode = connection.responseCode
                if (responseCode == 200) {
                    val response = connection.inputStream.bufferedReader().readText()
                    val json = JSONObject(response)
                    
                    val versionInfo = AppVersionInfo(
                        latestVersionCode = json.getInt("latestVersionCode"),
                        latestVersionName = json.getString("latestVersionName"),
                        apkUrl = json.getString("apkUrl"),
                        forceUpdate = json.optBoolean("forceUpdate", false),
                        releaseNotes = json.optString("releaseNotes", null)
                    )
                    
                    connection.disconnect()
                    
                    val currentVersionCode = BuildConfig.VERSION_CODE
                    
                    if (versionInfo.latestVersionCode > currentVersionCode) {
                        Log.d(TAG, "Update available: ${versionInfo.latestVersionName} (${versionInfo.latestVersionCode})")
                        handler.post {
                            showUpdateDialog(versionInfo, onComplete)
                        }
                    } else {
                        Log.d(TAG, "App is up to date")
                        handler.post { onComplete?.invoke() }
                    }
                } else {
                    connection.disconnect()
                    Log.e(TAG, "Version check failed: $responseCode")
                    handler.post { onComplete?.invoke() }
                }
            } catch (e: Exception) {
                Log.e(TAG, "Version check error: ${e.message}")
                handler.post { onComplete?.invoke() }
            }
        }
    }
    
    /**
     * Fetch admin PIN from player config API for remote PIN provisioning
     * This allows admins to set tenant-specific PINs from the CMS
     */
    private fun fetchAdminPinFromConfig() {
        try {
            val screenId = ScreenPreferences.getScreenId(activity)
            if (screenId.isNullOrEmpty()) {
                Log.d(TAG, "No screen ID, skipping admin PIN fetch")
                return
            }
            
            val url = URL("${BuildConfig.CMS_BASE_URL}/api/player-config/$screenId")
            val connection = url.openConnection() as HttpURLConnection
            connection.requestMethod = "GET"
            connection.connectTimeout = 10000
            connection.readTimeout = 10000
            
            val responseCode = connection.responseCode
            if (responseCode == 200) {
                val response = connection.inputStream.bufferedReader().readText()
                val json = JSONObject(response)
                
                // Check if adminPin is provided in config
                val adminPin = json.optString("adminPin", null)
                if (!adminPin.isNullOrEmpty() && adminPin.length >= 4) {
                    KioskManager.setAdminPin(activity, adminPin)
                    Log.d(TAG, "Admin PIN updated from server config")
                }
            }
            connection.disconnect()
        } catch (e: Exception) {
            Log.e(TAG, "Failed to fetch admin PIN: ${e.message}")
            // Non-fatal, continue with existing PIN
        }
    }
    
    private fun showUpdateDialog(versionInfo: AppVersionInfo, onComplete: (() -> Unit)?) {
        try {
            val builder = AlertDialog.Builder(activity)
            
            if (versionInfo.forceUpdate) {
                builder.setTitle("Required Update")
                builder.setMessage(
                    "A required update (v${versionInfo.latestVersionName}) is available to continue using Reputly TV.\n\n" +
                    (versionInfo.releaseNotes ?: "")
                )
                builder.setCancelable(false)
                builder.setPositiveButton("Update Now") { dialog, _ ->
                    dialog.dismiss()
                    downloadAndInstall(versionInfo.apkUrl)
                }
            } else {
                builder.setTitle("Update Available")
                builder.setMessage(
                    "A new version of Reputly TV (v${versionInfo.latestVersionName}) is available.\n\n" +
                    (versionInfo.releaseNotes ?: "")
                )
                builder.setPositiveButton("Update Now") { dialog, _ ->
                    dialog.dismiss()
                    downloadAndInstall(versionInfo.apkUrl)
                }
                builder.setNegativeButton("Later") { dialog, _ ->
                    dialog.dismiss()
                    onComplete?.invoke()
                }
            }
            
            builder.show()
        } catch (e: Exception) {
            Log.e(TAG, "Error showing update dialog: ${e.message}")
            onComplete?.invoke()
        }
    }
    
    private fun downloadAndInstall(apkUrl: String) {
        try {
            val downloadDialog = createDownloadDialog()
            downloadDialog.show()
            
            val downloadManager = activity.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
            
            val apkFile = File(activity.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), APK_FILENAME)
            if (apkFile.exists()) {
                apkFile.delete()
            }
            
            val request = DownloadManager.Request(Uri.parse(apkUrl))
                .setTitle("Reputly TV Update")
                .setDescription("Downloading update...")
                .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE)
                .setDestinationInExternalFilesDir(activity, Environment.DIRECTORY_DOWNLOADS, APK_FILENAME)
                .setAllowedOverMetered(true)
                .setAllowedOverRoaming(true)
            
            downloadId = downloadManager.enqueue(request)
            
            downloadReceiver = object : BroadcastReceiver() {
                override fun onReceive(context: Context?, intent: Intent?) {
                    val id = intent?.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1)
                    if (id == downloadId) {
                        downloadDialog.dismiss()
                        unregisterReceiver()
                        installApk(apkFile)
                    }
                }
            }
            
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                activity.registerReceiver(
                    downloadReceiver,
                    IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE),
                    Context.RECEIVER_EXPORTED
                )
            } else {
                @Suppress("UnspecifiedRegisterReceiverFlag")
                activity.registerReceiver(
                    downloadReceiver,
                    IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE)
                )
            }
            
        } catch (e: Exception) {
            Log.e(TAG, "Download error: ${e.message}")
            showErrorDialog("Failed to download update. Please try again.")
        }
    }
    
    private fun createDownloadDialog(): AlertDialog {
        val layout = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(50, 50, 50, 50)
            gravity = Gravity.CENTER
        }
        
        val progressBar = ProgressBar(activity, null, android.R.attr.progressBarStyleHorizontal).apply {
            isIndeterminate = true
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
        }
        
        val textView = TextView(activity).apply {
            text = "Downloading update..."
            gravity = Gravity.CENTER
            setPadding(0, 20, 0, 0)
        }
        
        layout.addView(progressBar)
        layout.addView(textView)
        
        return AlertDialog.Builder(activity)
            .setTitle("Updating Reputly TV")
            .setView(layout)
            .setCancelable(false)
            .create()
    }
    
    private fun installApk(apkFile: File) {
        try {
            val uri = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                FileProvider.getUriForFile(
                    activity,
                    "${activity.packageName}.fileprovider",
                    apkFile
                )
            } else {
                Uri.fromFile(apkFile)
            }
            
            val intent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(uri, "application/vnd.android.package-archive")
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_GRANT_READ_URI_PERMISSION
            }
            
            activity.startActivity(intent)
            
            handler.postDelayed({
                showPostInstallMessage()
            }, 1000)
            
        } catch (e: Exception) {
            Log.e(TAG, "Install error: ${e.message}")
            showErrorDialog("Failed to install update. Please try again.")
        }
    }
    
    private fun showPostInstallMessage() {
        try {
            AlertDialog.Builder(activity)
                .setTitle("Update Installing")
                .setMessage("Please complete the installation when prompted, then reopen Reputly TV.")
                .setPositiveButton("OK", null)
                .show()
        } catch (e: Exception) {
            Log.e(TAG, "Error showing post-install message: ${e.message}")
        }
    }
    
    private fun showErrorDialog(message: String) {
        try {
            AlertDialog.Builder(activity)
                .setTitle("Update Error")
                .setMessage(message)
                .setPositiveButton("OK", null)
                .show()
        } catch (e: Exception) {
            Log.e(TAG, "Error showing error dialog: ${e.message}")
        }
    }
    
    private fun unregisterReceiver() {
        try {
            downloadReceiver?.let {
                activity.unregisterReceiver(it)
            }
        } catch (e: Exception) {
            Log.e(TAG, "Error unregistering receiver: ${e.message}")
        }
        downloadReceiver = null
    }
    
    fun cleanup() {
        unregisterReceiver()
    }
}
