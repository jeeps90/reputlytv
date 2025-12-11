package ai.reputly.tv

import android.app.Activity
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.KeyEvent
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.view.inputmethod.EditorInfo
import android.widget.Button
import android.widget.EditText
import android.widget.ProgressBar
import android.widget.TextView
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

/**
 * PairingActivity - Screen ID input for Fire TV Stick
 * 
 * FIRE TV STICK SAFE BUILD:
 * - Uses native XML layout that inflates INSTANTLY
 * - setContentView called IMMEDIATELY in onCreate (before any other work)
 * - NO WebView usage
 * - Lightweight Activity (not AppCompatActivity)
 * - No heavy initialization before UI is visible
 * 
 * Fire OS will kill apps that don't show visible UI within ~2 seconds.
 * This activity shows a Leanback-compatible UI immediately.
 */
class PairingActivity : Activity() {

    companion object {
        private const val TAG = "ReputlyTV"
    }

    private lateinit var screenIdInput: EditText
    private lateinit var submitButton: Button
    private lateinit var errorText: TextView
    private lateinit var progressBar: ProgressBar
    private lateinit var statusText: TextView
    
    private val handler = Handler(Looper.getMainLooper())
    
    // Update checker for OTA updates
    private var updateChecker: UpdateChecker? = null
    
    // FIRE TV SAFE: No KioskManager during pairing to avoid parental control PIN
    // Kiosk mode only starts in PlayerActivity after pairing completes
    
    // Version tracker for OTA rollback safety
    private var versionTracker: VersionTracker? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        try {
            super.onCreate(savedInstanceState)
            
            Log.d(TAG, "PairingActivity onCreate started")
            
            // FIRE TV CRITICAL: Set content view IMMEDIATELY - first thing after super.onCreate
            // This prevents Fire OS from killing the app for not showing UI fast enough
            setContentView(R.layout.activity_pairing)
            
            Log.d(TAG, "Layout inflated successfully")
            
            // Now check if already paired (after UI is visible)
            if (ScreenPreferences.hasScreenId(this)) {
                Log.d(TAG, "Already paired, launching PlayerActivity")
                launchPlayerActivity()
                return
            }
            
            // Keep screen on (Fire TV safe - no FLAG_SHOW_WHEN_LOCKED or FLAG_TURN_SCREEN_ON)
            try {
                window?.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                // Clear any restrictive flags that might trigger parental control
                window?.clearFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED)
                window?.clearFlags(WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON)
            } catch (e: Exception) {
                Log.e(TAG, "Error setting window flags: ${e.message}")
            }
            
            // FIRE TV SAFE: Delay fullscreen setup to avoid parental control trigger
            // Apply immersive mode after a short delay, not during onCreate
            handler.postDelayed({
                if (!isFinishing) {
                    setupFullscreen()
                }
            }, 1500)
            
            // Bind views
            bindViews()
            
            // Setup listeners
            setupListeners()
            
            // Initialize version tracker and track launch
            versionTracker = VersionTracker(this)
            versionTracker?.trackLaunch()
            
            // FIRE TV SAFE: NO kiosk mode during pairing
            // KioskManager is NOT initialized to avoid any key interception
            // Kiosk mode only starts in PlayerActivity after pairing completes
            
            // Initialize update checker and check for updates
            updateChecker = UpdateChecker(this)
            updateChecker?.checkForUpdates()
            
            // Focus on input after a short delay
            handler.postDelayed({
                try {
                    screenIdInput.requestFocus()
                } catch (e: Exception) {
                    Log.e(TAG, "Error requesting focus: ${e.message}")
                }
            }, 300)
            
        } catch (e: Exception) {
            Log.e(TAG, "Exception in onCreate: ${e.message}", e)
            // Don't crash - just log the error
        }
    }
    
    private fun bindViews() {
        try {
            screenIdInput = findViewById(R.id.screenIdInput)
            submitButton = findViewById(R.id.submitButton)
            errorText = findViewById(R.id.errorText)
            progressBar = findViewById(R.id.progressBar)
            statusText = findViewById(R.id.statusText)
        } catch (e: Exception) {
            Log.e(TAG, "Error binding views: ${e.message}")
        }
    }
    
    private fun setupListeners() {
        try {
            // Handle Enter key on EditText
            screenIdInput.setOnEditorActionListener { _, actionId, _ ->
                if (actionId == EditorInfo.IME_ACTION_DONE) {
                    validateAndPair()
                    true
                } else {
                    false
                }
            }
            
            // Submit button click
            submitButton.setOnClickListener {
                validateAndPair()
            }
        } catch (e: Exception) {
            Log.e(TAG, "Error setting up listeners: ${e.message}")
        }
    }
    
    private fun validateAndPair() {
        val screenId = screenIdInput.text.toString().trim()
        Log.d(TAG, "validateAndPair called with screenId: $screenId")
        
        if (screenId.isEmpty()) {
            showError("Please enter a Screen ID")
            return
        }
        
        // Validate screen ID format (alphanumeric, reasonable length)
        if (!screenId.matches(Regex("^[a-zA-Z0-9_-]{3,50}$"))) {
            showError("Invalid Screen ID format")
            return
        }
        
        // Start validation
        setLoading(true)
        showStatus("Connecting...")
        hideError()
        
        // Use Thread for network call (guaranteed to work on all Fire TV)
        Thread {
            var responseCode = -1
            try {
                val apiUrl = "${BuildConfig.CMS_BASE_URL}/api/player-config/$screenId"
                Log.d(TAG, "Making API request to: $apiUrl")
                
                val url = URL(apiUrl)
                val connection = url.openConnection() as HttpURLConnection
                connection.requestMethod = "GET"
                connection.connectTimeout = 10000
                connection.readTimeout = 10000
                
                responseCode = connection.responseCode
                Log.d(TAG, "API response code: $responseCode")
                connection.disconnect()
            } catch (e: Exception) {
                Log.e(TAG, "Network exception: ${e.message}", e)
            }
            
            // Handle response on UI thread
            runOnUiThread {
                setLoading(false)
                
                when (responseCode) {
                    200 -> {
                        Log.d(TAG, "Screen validated successfully: $screenId")
                        ScreenPreferences.setScreenId(this@PairingActivity, screenId)
                        Log.d(TAG, "Screen ID saved, launching PlayerActivity...")
                        launchPlayerActivity()
                    }
                    404 -> {
                        Log.d(TAG, "Screen not found: $screenId")
                        showError("Screen not found. Check your Screen ID.")
                    }
                    -1 -> {
                        Log.d(TAG, "Network error (no response)")
                        showError("Network error. Check your connection.")
                    }
                    else -> {
                        Log.d(TAG, "Unexpected response: $responseCode")
                        showError("Connection error. Please try again.")
                    }
                }
            }
        }.start()
    }
    
    private fun setLoading(loading: Boolean) {
        try {
            progressBar.visibility = if (loading) View.VISIBLE else View.GONE
            submitButton.isEnabled = !loading
            screenIdInput.isEnabled = !loading
        } catch (e: Exception) {
            Log.e(TAG, "Error setting loading state: ${e.message}")
        }
    }
    
    private fun showStatus(message: String) {
        try {
            statusText.text = message
            statusText.visibility = View.VISIBLE
        } catch (e: Exception) {
            Log.e(TAG, "Error showing status: ${e.message}")
        }
    }
    
    private fun hideStatus() {
        try {
            statusText.visibility = View.GONE
        } catch (e: Exception) {
            // Ignore
        }
    }
    
    private fun showError(message: String) {
        try {
            errorText.text = message
            errorText.visibility = View.VISIBLE
            hideStatus()
        } catch (e: Exception) {
            Log.e(TAG, "Error showing error: ${e.message}")
        }
    }
    
    private fun hideError() {
        try {
            errorText.visibility = View.GONE
        } catch (e: Exception) {
            // Ignore
        }
    }
    
    private fun launchPlayerActivity() {
        Log.d(TAG, "launchPlayerActivity called")
        try {
            val intent = Intent(this, PlayerActivity::class.java)
            intent.flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK
            Log.d(TAG, "Starting PlayerActivity...")
            startActivity(intent)
            Log.d(TAG, "PlayerActivity started, finishing PairingActivity")
            finish()
        } catch (e: Exception) {
            Log.e(TAG, "CRITICAL: Failed to launch PlayerActivity: ${e.message}", e)
            showError("Failed to launch player. Please try again.")
        }
    }
    
    private fun setupFullscreen() {
        try {
            val win = window ?: return
            
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                win.insetsController?.let {
                    it.hide(WindowInsets.Type.statusBars() or WindowInsets.Type.navigationBars())
                    it.systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                }
            } else {
                val decorView = win.decorView ?: return
                @Suppress("DEPRECATION")
                decorView.systemUiVisibility = (
                    View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    or View.SYSTEM_UI_FLAG_FULLSCREEN
                    or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    or View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                    or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                )
            }
        } catch (e: Exception) {
            Log.e(TAG, "Error setting up fullscreen: ${e.message}")
        }
    }
    
    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        try {
            if (hasFocus) {
                setupFullscreen()
            }
        } catch (e: Exception) {
            Log.e(TAG, "Error in onWindowFocusChanged: ${e.message}")
        }
    }
    
    // Handle DPAD navigation
    override fun onKeyDown(keyCode: Int, event: KeyEvent?): Boolean {
        try {
            // FIRE TV SAFE: No kiosk manager interception during pairing
            when (keyCode) {
                KeyEvent.KEYCODE_DPAD_CENTER,
                KeyEvent.KEYCODE_ENTER -> {
                    if (submitButton.isFocused) {
                        validateAndPair()
                        return true
                    }
                }
            }
        } catch (e: Exception) {
            Log.e(TAG, "Error in onKeyDown: ${e.message}")
        }
        return super.onKeyDown(keyCode, event)
    }
    
    override fun onKeyUp(keyCode: Int, event: KeyEvent?): Boolean {
        try {
            // FIRE TV SAFE: Allow BACK key to work normally during pairing
            // No kiosk manager interception during pairing phase
            if (keyCode == KeyEvent.KEYCODE_BACK) {
                Log.d(TAG, "Back pressed - allowing normal exit")
                finish()
                return true
            }
        } catch (e: Exception) {
            Log.e(TAG, "Error in onKeyUp: ${e.message}")
        }
        return super.onKeyUp(keyCode, event)
    }
    
    /**
     * FIRE TV SAFE: Allow back button to work normally during pairing
     * This prevents parental control PIN trigger from blocked exit detection
     */
    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        Log.d(TAG, "Back pressed - allowing normal exit")
        @Suppress("DEPRECATION")
        super.onBackPressed()
    }
    
    override fun onDestroy() {
        try {
            updateChecker?.cleanup()
            updateChecker = null
        } catch (e: Exception) {
            Log.e(TAG, "Error cleaning up update checker: ${e.message}")
        }
        super.onDestroy()
    }
}
