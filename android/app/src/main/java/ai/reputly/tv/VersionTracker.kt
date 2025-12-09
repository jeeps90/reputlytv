package ai.reputly.tv

import android.content.Context
import android.content.SharedPreferences
import android.util.Log

/**
 * VersionTracker - Tracks app version history for OTA rollback safety
 * 
 * Features:
 * - Stores last known good version
 * - Tracks install attempt count
 * - Detects crash loops after update
 * - Supports rollback reporting to backend
 */
class VersionTracker(private val context: Context) {

    companion object {
        private const val TAG = "VersionTracker"
        private const val PREFS_NAME = "version_tracker"
        
        private const val KEY_LAST_KNOWN_GOOD_VERSION = "last_known_good_version"
        private const val KEY_LAST_KNOWN_GOOD_VERSION_CODE = "last_known_good_version_code"
        private const val KEY_CURRENT_LAUNCH_COUNT = "current_launch_count"
        private const val KEY_STABLE_LAUNCH_THRESHOLD = "stable_launch_threshold"
        private const val KEY_LAST_UPDATE_TIME = "last_update_time"
        private const val KEY_UPDATE_FAILED = "update_failed"
        
        // Number of successful launches before considering version stable
        private const val DEFAULT_STABLE_THRESHOLD = 3
        
        // Time window for crash detection (10 minutes)
        private const val CRASH_WINDOW_MS = 10 * 60 * 1000L
    }

    private val prefs: SharedPreferences = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    /**
     * Called on every app launch to track stability
     */
    fun trackLaunch() {
        val currentVersionCode = BuildConfig.VERSION_CODE
        val storedVersionCode = prefs.getInt(KEY_LAST_KNOWN_GOOD_VERSION_CODE, 0)
        
        if (storedVersionCode == 0) {
            // First launch ever - store current version as known good
            markVersionAsGood(BuildConfig.VERSION_NAME, currentVersionCode)
            Log.d(TAG, "First launch, version ${BuildConfig.VERSION_NAME} marked as good")
            return
        }
        
        if (currentVersionCode != storedVersionCode) {
            // Version changed - this is a new update
            val launchCount = prefs.getInt(KEY_CURRENT_LAUNCH_COUNT, 0) + 1
            prefs.edit().putInt(KEY_CURRENT_LAUNCH_COUNT, launchCount).apply()
            
            Log.d(TAG, "New version launch #$launchCount (v${BuildConfig.VERSION_NAME})")
            
            // Check if we've had enough successful launches
            val threshold = prefs.getInt(KEY_STABLE_LAUNCH_THRESHOLD, DEFAULT_STABLE_THRESHOLD)
            if (launchCount >= threshold) {
                markVersionAsGood(BuildConfig.VERSION_NAME, currentVersionCode)
                Log.d(TAG, "Version ${BuildConfig.VERSION_NAME} marked as stable after $launchCount launches")
            }
        } else {
            // Same version - increment launch count
            val launchCount = prefs.getInt(KEY_CURRENT_LAUNCH_COUNT, 0) + 1
            prefs.edit().putInt(KEY_CURRENT_LAUNCH_COUNT, launchCount).apply()
        }
    }

    /**
     * Check if we're experiencing a crash loop after update
     */
    fun isCrashLoopDetected(): Boolean {
        val lastUpdateTime = prefs.getLong(KEY_LAST_UPDATE_TIME, 0)
        val launchCount = prefs.getInt(KEY_CURRENT_LAUNCH_COUNT, 0)
        val currentVersionCode = BuildConfig.VERSION_CODE
        val storedVersionCode = prefs.getInt(KEY_LAST_KNOWN_GOOD_VERSION_CODE, 0)
        
        // If current version is newer than stored good version
        if (currentVersionCode > storedVersionCode) {
            val timeSinceUpdate = System.currentTimeMillis() - lastUpdateTime
            
            // If we've had many launches in a short time, it's a crash loop
            if (timeSinceUpdate < CRASH_WINDOW_MS && launchCount > 5) {
                Log.w(TAG, "Crash loop detected: $launchCount launches in ${timeSinceUpdate}ms")
                return true
            }
        }
        
        return false
    }

    /**
     * Mark current version as known good
     */
    fun markVersionAsGood(versionName: String, versionCode: Int) {
        prefs.edit()
            .putString(KEY_LAST_KNOWN_GOOD_VERSION, versionName)
            .putInt(KEY_LAST_KNOWN_GOOD_VERSION_CODE, versionCode)
            .putInt(KEY_CURRENT_LAUNCH_COUNT, 0)
            .putBoolean(KEY_UPDATE_FAILED, false)
            .apply()
    }

    /**
     * Record that an update is being installed
     */
    fun recordUpdateAttempt() {
        prefs.edit()
            .putLong(KEY_LAST_UPDATE_TIME, System.currentTimeMillis())
            .putInt(KEY_CURRENT_LAUNCH_COUNT, 0)
            .apply()
    }

    /**
     * Record that an update failed
     */
    fun recordUpdateFailure() {
        prefs.edit()
            .putBoolean(KEY_UPDATE_FAILED, true)
            .apply()
    }

    /**
     * Get the last known good version info
     */
    fun getLastKnownGoodVersion(): Pair<String, Int> {
        val versionName = prefs.getString(KEY_LAST_KNOWN_GOOD_VERSION, BuildConfig.VERSION_NAME) 
            ?: BuildConfig.VERSION_NAME
        val versionCode = prefs.getInt(KEY_LAST_KNOWN_GOOD_VERSION_CODE, BuildConfig.VERSION_CODE)
        return Pair(versionName, versionCode)
    }

    /**
     * Check if last update failed
     */
    fun didLastUpdateFail(): Boolean {
        return prefs.getBoolean(KEY_UPDATE_FAILED, false)
    }

    /**
     * Get version status for reporting to backend
     */
    fun getVersionStatus(): Map<String, Any> {
        val (goodVersion, goodCode) = getLastKnownGoodVersion()
        return mapOf(
            "currentVersion" to BuildConfig.VERSION_NAME,
            "currentVersionCode" to BuildConfig.VERSION_CODE,
            "lastKnownGoodVersion" to goodVersion,
            "lastKnownGoodVersionCode" to goodCode,
            "launchCount" to prefs.getInt(KEY_CURRENT_LAUNCH_COUNT, 0),
            "crashLoopDetected" to isCrashLoopDetected(),
            "updateFailed" to didLastUpdateFail()
        )
    }
}
