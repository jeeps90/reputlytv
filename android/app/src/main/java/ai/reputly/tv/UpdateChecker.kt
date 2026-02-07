package ai.reputly.tv

import android.app.Activity
import android.app.AlertDialog
import android.app.DownloadManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.SharedPreferences
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.Gravity
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import androidx.core.content.FileProvider
import org.json.JSONObject
import java.io.File
import java.io.FileInputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import kotlin.concurrent.thread

data class AppVersionInfo(
    val latestVersionCode: Int,
    val latestVersionName: String,
    val apkUrl: String,
    val checksum: String?,
    val forceUpdate: Boolean,
    val releaseNotes: String?,
    val sizeBytes: Long
)

data class PendingUpdate(
    val versionCode: Int,
    val versionName: String,
    val apkPath: String,
    val checksum: String
)

class UpdateChecker(private val activity: Activity) {

    companion object {
        private const val TAG = "UpdateChecker"
        private const val APK_FILENAME = "exibit-tv-update.apk"
        private const val PREFS_NAME = "pending_update_prefs"
        private const val KEY_PENDING_VERSION_CODE = "pending_version_code"
        private const val KEY_PENDING_VERSION_NAME = "pending_version_name"
        private const val KEY_PENDING_APK_PATH = "pending_apk_path"
        private const val KEY_PENDING_CHECKSUM = "pending_checksum"
    }

    private val handler = Handler(Looper.getMainLooper())
    private var downloadReceiver: BroadcastReceiver? = null
    private var downloadId: Long = -1

    private fun getPrefs(): SharedPreferences {
        return activity.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    }

    /**
     * Called on app launch / BootReceiver to check for and install pending updates.
     * If a pending update exists, verify checksum and install.
     */
    fun checkAndInstallPendingUpdate(onComplete: (() -> Unit)? = null) {
        val pending = getPendingUpdate()
        if (pending == null) {
            Log.d(TAG, "No pending update found")
            onComplete?.invoke()
            return
        }

        Log.d(TAG, "Found pending update: v${pending.versionName} (${pending.versionCode})")

        val apkFile = File(pending.apkPath)
        if (!apkFile.exists()) {
            Log.w(TAG, "Pending update APK not found at ${pending.apkPath}, clearing")
            clearPendingUpdate()
            onComplete?.invoke()
            return
        }

        // Verify checksum
        val fileChecksum = computeSha256(apkFile)
        val expectedChecksum = pending.checksum.removePrefix("sha256:")
        if (fileChecksum != expectedChecksum) {
            Log.e(TAG, "Pending update checksum mismatch: expected=$expectedChecksum, got=$fileChecksum")
            clearPendingUpdate()
            apkFile.delete()
            onComplete?.invoke()
            return
        }

        Log.d(TAG, "Pending update checksum verified, triggering install")
        reportUpdateStatus("installed_on_reboot", pending.versionCode)
        installApk(apkFile)
        // Don't clear pending update here - clear after successful install
        // The app will restart after install, so the pending update will be checked again
    }

    fun checkForUpdates(onComplete: (() -> Unit)? = null) {
        thread {
            try {
                fetchAdminPinFromConfig()

                val screenId = ScreenPreferences.getScreenId(activity)
                val token = ScreenPreferences.getScreenToken(activity)

                if (token.isNullOrEmpty()) {
                    Log.d(TAG, "No screen token, skipping update check")
                    handler.post { onComplete?.invoke() }
                    return@thread
                }

                val url = URL("${BuildConfig.CMS_BASE_URL}/api/tv/app-latest")
                val connection = url.openConnection() as HttpURLConnection
                connection.requestMethod = "GET"
                connection.connectTimeout = 10000
                connection.readTimeout = 10000
                connection.setRequestProperty("Authorization", "Bearer $token")

                val responseCode = connection.responseCode
                if (responseCode == 200) {
                    val response = connection.inputStream.bufferedReader().readText()
                    val json = JSONObject(response)

                    val versionInfo = AppVersionInfo(
                        latestVersionCode = json.getInt("latestVersionCode"),
                        latestVersionName = json.getString("versionName"),
                        apkUrl = json.getString("apkUrl"),
                        checksum = json.optString("checksum", null),
                        forceUpdate = json.optBoolean("mandatory", false),
                        releaseNotes = json.optString("releaseNotes", null),
                        sizeBytes = json.optLong("sizeBytes", 0)
                    )

                    connection.disconnect()

                    val currentVersionCode = BuildConfig.VERSION_CODE

                    if (versionInfo.latestVersionCode > currentVersionCode) {
                        Log.d(TAG, "Update available: ${versionInfo.latestVersionName} (${versionInfo.latestVersionCode})")

                        // Check if we already have this version pending
                        val pending = getPendingUpdate()
                        if (pending != null && pending.versionCode == versionInfo.latestVersionCode) {
                            Log.d(TAG, "Update already downloaded and pending install")
                            handler.post { onComplete?.invoke() }
                            return@thread
                        }

                        handler.post {
                            downloadUpdate(versionInfo, onComplete)
                        }
                    } else {
                        // App is up to date, clear any stale pending updates
                        val pending = getPendingUpdate()
                        if (pending != null && pending.versionCode <= currentVersionCode) {
                            clearPendingUpdate()
                        }
                        Log.d(TAG, "App is up to date")
                        handler.post { onComplete?.invoke() }
                    }
                } else if (responseCode == 204) {
                    Log.d(TAG, "No update available (204)")
                    connection.disconnect()
                    handler.post { onComplete?.invoke() }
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

                val adminPin = json.optString("adminPin", null)
                if (!adminPin.isNullOrEmpty() && adminPin.length >= 4) {
                    KioskManager.setAdminPin(activity, adminPin)
                    Log.d(TAG, "Admin PIN updated from server config")
                }
            }
            connection.disconnect()
        } catch (e: Exception) {
            Log.e(TAG, "Failed to fetch admin PIN: ${e.message}")
        }
    }

    /**
     * Download the update APK silently. Does NOT trigger install immediately.
     * Saves as a pending update for install on next reboot/launch.
     */
    private fun downloadUpdate(versionInfo: AppVersionInfo, onComplete: (() -> Unit)?) {
        try {
            val downloadDialog = createDownloadDialog()
            downloadDialog.show()

            val downloadManager = activity.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager

            val apkFile = File(activity.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), APK_FILENAME)
            if (apkFile.exists()) {
                apkFile.delete()
            }

            // Build full APK URL
            val apkUrl = if (versionInfo.apkUrl.startsWith("http")) {
                versionInfo.apkUrl
            } else {
                "${BuildConfig.CMS_BASE_URL}${versionInfo.apkUrl}"
            }

            val request = DownloadManager.Request(Uri.parse(apkUrl))
                .setTitle("Exibit TV Update")
                .setDescription("Downloading v${versionInfo.latestVersionName}...")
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

                        // Verify checksum if provided
                        if (!versionInfo.checksum.isNullOrEmpty()) {
                            val expectedChecksum = versionInfo.checksum.removePrefix("sha256:")
                            val actualChecksum = computeSha256(apkFile)

                            if (actualChecksum != expectedChecksum) {
                                Log.e(TAG, "Checksum verification failed: expected=$expectedChecksum, actual=$actualChecksum")
                                reportUpdateStatus("failed", versionInfo.latestVersionCode, "Checksum verification failed")
                                apkFile.delete()
                                showErrorDialog("Update download corrupted. Will retry on next check.")
                                onComplete?.invoke()
                                return
                            }
                            Log.d(TAG, "Checksum verified for v${versionInfo.latestVersionName}")
                        }

                        // Save as pending update - do NOT install immediately
                        savePendingUpdate(PendingUpdate(
                            versionCode = versionInfo.latestVersionCode,
                            versionName = versionInfo.latestVersionName,
                            apkPath = apkFile.absolutePath,
                            checksum = versionInfo.checksum ?: ""
                        ))

                        reportUpdateStatus("downloading_pending_install", versionInfo.latestVersionCode)

                        Log.d(TAG, "Update v${versionInfo.latestVersionName} downloaded and saved as pending install")
                        showPendingInstallDialog(versionInfo)
                        onComplete?.invoke()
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
            showErrorDialog("Failed to download update. Will retry on next check.")
            onComplete?.invoke()
        }
    }

    private fun showPendingInstallDialog(versionInfo: AppVersionInfo) {
        try {
            AlertDialog.Builder(activity)
                .setTitle("Update Downloaded")
                .setMessage(
                    "Exibit TV v${versionInfo.latestVersionName} has been downloaded. " +
                    "It will be installed when the app restarts.\n\n" +
                    (versionInfo.releaseNotes ?: "")
                )
                .setPositiveButton("OK", null)
                .show()
        } catch (e: Exception) {
            Log.e(TAG, "Error showing pending install dialog: ${e.message}")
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
            .setTitle("Updating Exibit TV")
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

            // Clear pending update after triggering install
            clearPendingUpdate()

        } catch (e: Exception) {
            Log.e(TAG, "Install error: ${e.message}")
            showErrorDialog("Failed to install update. Will retry on next restart.")
        }
    }

    // --- Pending Update Persistence ---

    private fun savePendingUpdate(update: PendingUpdate) {
        getPrefs().edit().apply {
            putInt(KEY_PENDING_VERSION_CODE, update.versionCode)
            putString(KEY_PENDING_VERSION_NAME, update.versionName)
            putString(KEY_PENDING_APK_PATH, update.apkPath)
            putString(KEY_PENDING_CHECKSUM, update.checksum)
            apply()
        }
        Log.d(TAG, "Saved pending update: v${update.versionName} (${update.versionCode})")
    }

    private fun getPendingUpdate(): PendingUpdate? {
        val prefs = getPrefs()
        val versionCode = prefs.getInt(KEY_PENDING_VERSION_CODE, -1)
        if (versionCode == -1) return null

        return PendingUpdate(
            versionCode = versionCode,
            versionName = prefs.getString(KEY_PENDING_VERSION_NAME, "") ?: "",
            apkPath = prefs.getString(KEY_PENDING_APK_PATH, "") ?: "",
            checksum = prefs.getString(KEY_PENDING_CHECKSUM, "") ?: ""
        )
    }

    private fun clearPendingUpdate() {
        getPrefs().edit().clear().apply()
        Log.d(TAG, "Cleared pending update")
    }

    // --- SHA-256 Checksum ---

    private fun computeSha256(file: File): String {
        val digest = MessageDigest.getInstance("SHA-256")
        FileInputStream(file).use { fis ->
            val buffer = ByteArray(8192)
            var bytesRead: Int
            while (fis.read(buffer).also { bytesRead = it } != -1) {
                digest.update(buffer, 0, bytesRead)
            }
        }
        return digest.digest().joinToString("") { "%02x".format(it) }
    }

    // --- Status Reporting ---

    private fun reportUpdateStatus(status: String, versionCode: Int, error: String? = null) {
        thread {
            try {
                val token = ScreenPreferences.getScreenToken(activity) ?: return@thread
                val url = URL("${BuildConfig.CMS_BASE_URL}/api/tv/app-update-status")
                val connection = url.openConnection() as HttpURLConnection
                connection.requestMethod = "POST"
                connection.connectTimeout = 10000
                connection.readTimeout = 10000
                connection.setRequestProperty("Authorization", "Bearer $token")
                connection.setRequestProperty("Content-Type", "application/json")
                connection.doOutput = true

                val body = JSONObject().apply {
                    put("status", status)
                    put("versionCode", versionCode)
                    if (error != null) put("error", error)
                }

                connection.outputStream.bufferedWriter().use { it.write(body.toString()) }
                val responseCode = connection.responseCode
                Log.d(TAG, "Status report ($status): $responseCode")
                connection.disconnect()
            } catch (e: Exception) {
                Log.e(TAG, "Failed to report status: ${e.message}")
            }
        }
    }

    // --- Error Dialog ---

    private fun showErrorDialog(message: String) {
        try {
            AlertDialog.Builder(activity)
                .setTitle("Update Info")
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
