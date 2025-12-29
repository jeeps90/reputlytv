package ai.reputly.tv.sync

import android.content.Context
import android.util.Log
import ai.reputly.tv.BuildConfig
import ai.reputly.tv.ScreenPreferences
import ai.reputly.tv.data.AppDatabase
import ai.reputly.tv.data.DeviceLogEvent
import ai.reputly.tv.data.DeviceLogger
import ai.reputly.tv.data.PlaybackSnapshot
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

object DiagnosticsUploader {
    
    private const val TAG = "DiagnosticsUploader"
    private const val UPLOAD_BATCH_SIZE = 200
    private val dateFormat = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).apply {
        timeZone = TimeZone.getTimeZone("UTC")
    }
    
    suspend fun uploadLogs(context: Context): UploadResult = withContext(Dispatchers.IO) {
        val appContext = context.applicationContext
        val database = AppDatabase.getInstance(appContext)
        val deviceLogger = DeviceLogger.getInstance(appContext)
        val prefs = ScreenPreferences.getInstance(appContext)
        
        val token = prefs.token
        if (token.isNullOrBlank()) {
            if (BuildConfig.DEBUG) Log.d(TAG, "No token configured, skipping upload")
            return@withContext UploadResult.NoToken
        }
        
        val baseUrl = BuildConfig.CMS_BASE_URL
        if (baseUrl.isBlank()) {
            if (BuildConfig.DEBUG) Log.d(TAG, "No base URL configured, skipping upload")
            return@withContext UploadResult.NoBaseUrl
        }
        
        try {
            val unsyncedLogs = deviceLogger.getUnsyncedLogs(UPLOAD_BATCH_SIZE)
            if (unsyncedLogs.isEmpty()) {
                if (BuildConfig.DEBUG) Log.d(TAG, "No unsynced logs to upload")
                return@withContext UploadResult.Success(0)
            }
            
            if (BuildConfig.DEBUG) Log.d(TAG, "Uploading ${unsyncedLogs.size} logs")
            
            val payload = buildLogsPayload(unsyncedLogs)
            val success = uploadToServer(baseUrl, token, payload)
            
            if (success) {
                val ids = unsyncedLogs.map { it.id }
                deviceLogger.markAsSynced(ids)
                deviceLogger.logDiagnosticsUpload(unsyncedLogs.size, true)
                
                deviceLogger.cleanupOldSyncedLogs()
                
                if (BuildConfig.DEBUG) Log.d(TAG, "Successfully uploaded ${unsyncedLogs.size} logs")
                return@withContext UploadResult.Success(unsyncedLogs.size)
            } else {
                deviceLogger.logDiagnosticsUpload(unsyncedLogs.size, false)
                return@withContext UploadResult.ServerError
            }
        } catch (e: Exception) {
            if (BuildConfig.DEBUG) Log.e(TAG, "Failed to upload logs: ${e.message}")
            deviceLogger.logDiagnosticsUpload(0, false)
            return@withContext UploadResult.Error(e.message ?: "Unknown error")
        }
    }
    
    suspend fun uploadPlaybackSnapshot(context: Context): Boolean = withContext(Dispatchers.IO) {
        val appContext = context.applicationContext
        val database = AppDatabase.getInstance(appContext)
        val prefs = ScreenPreferences.getInstance(appContext)
        
        val token = prefs.token
        val baseUrl = BuildConfig.CMS_BASE_URL
        if (token.isNullOrBlank() || baseUrl.isBlank()) {
            return@withContext false
        }
        
        try {
            val snapshot = database.playbackSnapshotDao().get() ?: return@withContext false
            val payload = buildSnapshotPayload(snapshot)
            
            val url = URL("$baseUrl/api/screens/$token/playback-snapshot")
            val connection = url.openConnection() as HttpURLConnection
            
            connection.apply {
                requestMethod = "POST"
                setRequestProperty("Content-Type", "application/json")
                setRequestProperty("Accept", "application/json")
                doOutput = true
                connectTimeout = 10000
                readTimeout = 10000
            }
            
            OutputStreamWriter(connection.outputStream).use { writer ->
                writer.write(payload.toString())
                writer.flush()
            }
            
            val responseCode = connection.responseCode
            connection.disconnect()
            
            return@withContext responseCode in 200..299
        } catch (e: Exception) {
            if (BuildConfig.DEBUG) Log.e(TAG, "Failed to upload snapshot: ${e.message}")
            return@withContext false
        }
    }
    
    suspend fun clearDiagnosticsRequest(context: Context): Boolean = withContext(Dispatchers.IO) {
        val appContext = context.applicationContext
        val prefs = ScreenPreferences.getInstance(appContext)
        
        val token = prefs.token
        val baseUrl = BuildConfig.CMS_BASE_URL
        if (token.isNullOrBlank() || baseUrl.isBlank()) {
            return@withContext false
        }
        
        try {
            val url = URL("$baseUrl/api/screens/$token/clear-diagnostics-request")
            val connection = url.openConnection() as HttpURLConnection
            
            connection.apply {
                requestMethod = "POST"
                setRequestProperty("Content-Type", "application/json")
                doOutput = true
                connectTimeout = 10000
                readTimeout = 10000
            }
            
            connection.outputStream.close()
            
            val responseCode = connection.responseCode
            connection.disconnect()
            
            return@withContext responseCode in 200..299
        } catch (e: Exception) {
            if (BuildConfig.DEBUG) Log.e(TAG, "Failed to clear diagnostics request: ${e.message}")
            return@withContext false
        }
    }
    
    private fun buildLogsPayload(logs: List<DeviceLogEvent>): JSONArray {
        val jsonArray = JSONArray()
        
        for (log in logs) {
            val logJson = JSONObject().apply {
                put("timestamp", dateFormat.format(Date(log.timestamp)))
                put("level", log.level)
                put("eventType", log.eventType)
                log.appVersion?.let { put("appVersion", it) }
                log.deviceModel?.let { put("deviceModel", it) }
                log.androidVersion?.let { put("androidVersion", it) }
                log.payload?.let { put("payload", it) }
            }
            jsonArray.put(logJson)
        }
        
        return jsonArray
    }
    
    private fun buildSnapshotPayload(snapshot: PlaybackSnapshot): JSONObject {
        return JSONObject().apply {
            snapshot.currentMediaRemoteId?.let { put("currentMediaId", it) }
            snapshot.currentMediaFilename?.let { put("currentMediaFilename", it) }
            put("playlistSize", snapshot.playlistSize)
            put("currentIndex", snapshot.currentIndex)
            put("loopCount", snapshot.loopCount)
            put("playbackMode", snapshot.playbackMode)
            put("isOfflineMode", snapshot.isOfflineMode)
            put("lastAdvanceAt", dateFormat.format(Date(snapshot.lastAdvanceAt)))
            put("stallCount", snapshot.stallCount)
            put("updatedAt", dateFormat.format(Date(snapshot.updatedAt)))
        }
    }
    
    private fun uploadToServer(baseUrl: String, token: String, logs: JSONArray): Boolean {
        val url = URL("$baseUrl/api/screens/$token/logs")
        val connection = url.openConnection() as HttpURLConnection
        
        try {
            connection.apply {
                requestMethod = "POST"
                setRequestProperty("Content-Type", "application/json")
                setRequestProperty("Accept", "application/json")
                doOutput = true
                connectTimeout = 15000
                readTimeout = 15000
            }
            
            val payload = JSONObject().apply {
                put("logs", logs)
            }
            
            OutputStreamWriter(connection.outputStream).use { writer ->
                writer.write(payload.toString())
                writer.flush()
            }
            
            val responseCode = connection.responseCode
            
            if (responseCode in 200..299) {
                return true
            } else {
                if (BuildConfig.DEBUG) {
                    val errorBody = try {
                        connection.errorStream?.bufferedReader()?.readText()
                    } catch (e: Exception) { null }
                    Log.e(TAG, "Upload failed with code $responseCode: $errorBody")
                }
                return false
            }
        } finally {
            connection.disconnect()
        }
    }
    
    sealed class UploadResult {
        data class Success(val count: Int) : UploadResult()
        object NoToken : UploadResult()
        object NoBaseUrl : UploadResult()
        object ServerError : UploadResult()
        data class Error(val message: String) : UploadResult()
    }
}
