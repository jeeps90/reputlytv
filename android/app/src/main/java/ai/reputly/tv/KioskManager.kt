package ai.reputly.tv

import android.app.Activity
import android.app.AlertDialog
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.text.InputType
import android.util.Log
import android.view.KeyEvent
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast

/**
 * KioskManager - Coordinates kiosk mode features including:
 * - Secret key sequence detection (UP, DOWN, UP, DOWN, OK)
 * - Long press detection for admin access
 * - PIN verification dialog
 * - Safe admin exit
 */
class KioskManager(private val activity: Activity) {

    interface DiagnosticsCallback {
        fun showDiagnostics()
    }

    private var diagnosticsCallback: DiagnosticsCallback? = null

    fun setDiagnosticsCallback(callback: DiagnosticsCallback) {
        diagnosticsCallback = callback
    }

    companion object {
        private const val TAG = "KioskManager"
        private const val PIN_PREFS_NAME = "kiosk_prefs"
        private const val PIN_KEY = "admin_pin"
        
        // Default PIN - should be changed via remote config or admin panel
        // This is intentionally complex and should be documented for admins only
        private const val DEFAULT_ADMIN_PIN = "7391"
        
        // Long press threshold for DPAD_CENTER (8 seconds)
        private const val LONG_PRESS_THRESHOLD = 8000L
        
        // Key sequence: UP, DOWN, UP, DOWN, OK
        private val UNLOCK_SEQUENCE = listOf(
            KeyEvent.KEYCODE_DPAD_UP,
            KeyEvent.KEYCODE_DPAD_DOWN,
            KeyEvent.KEYCODE_DPAD_UP,
            KeyEvent.KEYCODE_DPAD_DOWN,
            KeyEvent.KEYCODE_DPAD_CENTER
        )
        
        // Timeout for key sequence (5 seconds)
        private const val SEQUENCE_TIMEOUT = 5000L
        
        /**
         * Set admin PIN remotely (called from server-side config)
         */
        fun setAdminPin(context: Context, pin: String) {
            val prefs = context.getSharedPreferences(PIN_PREFS_NAME, Context.MODE_PRIVATE)
            prefs.edit().putString(PIN_KEY, pin).apply()
            Log.d(TAG, "Admin PIN updated")
        }
    }

    private val handler = Handler(Looper.getMainLooper())
    private var keySequence = mutableListOf<Int>()
    private var lastKeyTime = 0L
    private var centerPressStartTime = 0L

    /**
     * Process key events for admin unlock detection
     * Returns true if the event was consumed
     */
    fun onKeyDown(keyCode: Int, event: KeyEvent?): Boolean {
        // Track DPAD_CENTER long press
        if (keyCode == KeyEvent.KEYCODE_DPAD_CENTER) {
            if (centerPressStartTime == 0L) {
                centerPressStartTime = System.currentTimeMillis()
            }
        }
        
        return false // Don't consume the event
    }

    fun onKeyUp(keyCode: Int, event: KeyEvent?): Boolean {
        val currentTime = System.currentTimeMillis()
        
        // Check for DPAD_CENTER long press
        if (keyCode == KeyEvent.KEYCODE_DPAD_CENTER) {
            val pressDuration = currentTime - centerPressStartTime
            centerPressStartTime = 0L
            
            if (pressDuration >= LONG_PRESS_THRESHOLD) {
                Log.d(TAG, "Long press detected, showing admin dialog")
                showAdminPinDialog()
                return true
            }
        }
        
        // Track key sequence
        if (currentTime - lastKeyTime > SEQUENCE_TIMEOUT) {
            keySequence.clear()
        }
        
        lastKeyTime = currentTime
        keySequence.add(keyCode)
        
        // Keep only the last N keys
        while (keySequence.size > UNLOCK_SEQUENCE.size) {
            keySequence.removeAt(0)
        }
        
        // Check if sequence matches
        if (keySequence == UNLOCK_SEQUENCE) {
            Log.d(TAG, "Unlock sequence detected")
            keySequence.clear()
            showAdminPinDialog()
            return true
        }
        
        return false
    }

    /**
     * Show admin PIN dialog
     */
    fun showAdminPinDialog() {
        try {
            val layout = LinearLayout(activity).apply {
                orientation = LinearLayout.VERTICAL
                setPadding(50, 30, 50, 30)
            }

            val label = TextView(activity).apply {
                text = "Enter Admin PIN:"
                textSize = 18f
            }
            layout.addView(label)

            val pinInput = EditText(activity).apply {
                inputType = InputType.TYPE_CLASS_NUMBER or InputType.TYPE_NUMBER_VARIATION_PASSWORD
                hint = "PIN"
                textSize = 24f
            }
            layout.addView(pinInput)

            AlertDialog.Builder(activity)
                .setTitle("Admin Access")
                .setView(layout)
                .setPositiveButton("Unlock") { _, _ ->
                    val enteredPin = pinInput.text.toString()
                    if (verifyPin(enteredPin)) {
                        showAdminMenu()
                    } else {
                        Toast.makeText(activity, "Invalid PIN", Toast.LENGTH_SHORT).show()
                    }
                }
                .setNegativeButton("Cancel", null)
                .setCancelable(true)
                .show()
        } catch (e: Exception) {
            Log.e(TAG, "Failed to show admin PIN dialog: ${e.message}")
        }
    }

    private fun verifyPin(pin: String): Boolean {
        // Check against stored PIN
        val storedPin = getStoredPin()
        return pin == storedPin
    }

    private fun getStoredPin(): String {
        // Try to get PIN from SharedPreferences (can be set remotely via player-config API)
        val prefs = activity.getSharedPreferences(PIN_PREFS_NAME, Context.MODE_PRIVATE)
        return prefs.getString(PIN_KEY, DEFAULT_ADMIN_PIN) ?: DEFAULT_ADMIN_PIN
    }

    /**
     * Show admin menu with options
     */
    private fun showAdminMenu() {
        val screenId = ScreenPreferences.getScreenId(activity) ?: "Not paired"
        val versionInfo = "Version: ${BuildConfig.VERSION_NAME} (${BuildConfig.VERSION_CODE})"
        
        val options = arrayOf(
            "Show Diagnostics",
            "Reset Pairing",
            "Exit Kiosk Mode",
            "Check for Updates",
            "Close App",
            "Cancel"
        )

        AlertDialog.Builder(activity)
            .setTitle("Admin Menu\n$versionInfo\nScreen: $screenId")
            .setItems(options) { _, which ->
                when (which) {
                    0 -> diagnosticsCallback?.showDiagnostics()
                    1 -> resetPairing()
                    2 -> exitKioskMode()
                    3 -> checkForUpdates()
                    4 -> closeApp()
                    // 5 = Cancel, do nothing
                }
            }
            .show()
    }

    private fun resetPairing() {
        AlertDialog.Builder(activity)
            .setTitle("Reset Pairing")
            .setMessage("This will unpair this device from the current screen. Continue?")
            .setPositiveButton("Reset") { _, _ ->
                ScreenPreferences.clearScreenId(activity)
                val intent = Intent(activity, PairingActivity::class.java)
                intent.flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK
                activity.startActivity(intent)
                activity.finish()
            }
            .setNegativeButton("Cancel", null)
            .show()
    }

    private fun exitKioskMode() {
        AlertDialog.Builder(activity)
            .setTitle("Exit Kiosk Mode")
            .setMessage("This will temporarily disable kiosk mode. The app will remain open but can be exited normally.")
            .setPositiveButton("Exit Kiosk") { _, _ ->
                // Disable watchdog service
                KioskWatchdogService.isKioskModeEnabled = false
                stopWatchdogService()
                Toast.makeText(activity, "Kiosk mode disabled", Toast.LENGTH_LONG).show()
            }
            .setNegativeButton("Cancel", null)
            .show()
    }

    private fun checkForUpdates() {
        Toast.makeText(activity, "Checking for updates...", Toast.LENGTH_SHORT).show()
        UpdateChecker(activity).checkForUpdates()
    }

    private fun closeApp() {
        AlertDialog.Builder(activity)
            .setTitle("Close App")
            .setMessage("This will close the Reputly TV app. Are you sure?")
            .setPositiveButton("Close") { _, _ ->
                // Disable kiosk mode first
                KioskWatchdogService.isKioskModeEnabled = false
                stopWatchdogService()
                
                // Small delay to let service stop
                handler.postDelayed({
                    activity.finishAffinity()
                }, 500)
            }
            .setNegativeButton("Cancel", null)
            .show()
    }

    private fun stopWatchdogService() {
        try {
            val intent = Intent(activity, KioskWatchdogService::class.java)
            activity.stopService(intent)
        } catch (e: Exception) {
            Log.e(TAG, "Failed to stop watchdog service: ${e.message}")
        }
    }

    /**
     * Start the kiosk watchdog service
     */
    fun startKioskMode() {
        KioskWatchdogService.isKioskModeEnabled = true
        try {
            val intent = Intent(activity, KioskWatchdogService::class.java)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                activity.startForegroundService(intent)
            } else {
                activity.startService(intent)
            }
            Log.d(TAG, "Kiosk watchdog service started")
        } catch (e: Exception) {
            Log.e(TAG, "Failed to start watchdog service: ${e.message}")
        }
    }
}
