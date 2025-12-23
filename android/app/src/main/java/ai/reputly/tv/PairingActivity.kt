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
import android.widget.Toast
import okhttp3.OkHttpClient
import okhttp3.Request
import java.util.concurrent.TimeUnit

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
        Log.d(TAG, "=== validateAndPair() ENTERED ===")
        
        val screenId = screenIdInput.text.toString().trim()
        Log.d(TAG, "Screen ID from input: '$screenId'")
        
        if (screenId.isEmpty()) {
            Log.d(TAG, "Screen ID is empty, showing error")
            showError("Please enter a Screen ID")
            return
        }
        
        // Validate screen ID format (alphanumeric, reasonable length)
        if (!screenId.matches(Regex("^[a-zA-Z0-9_-]{3,50}$"))) {
            Log.d(TAG, "Screen ID format invalid: $screenId")
            showError("Invalid Screen ID format")
            return
        }
        
        // Start validation
        setLoading(true)
        showStatus("Connecting...")
        hideError()
        Log.d(TAG, "Starting network validation for: $screenId")
        
        // FIRE TV SAFE: Use dedicated Thread with OkHttp synchronous call
        Thread {
            Log.d(TAG, "Background thread started")
            var responseCode = -1
            var responseBody = ""
            var errorMessage = ""
            
            try {
                val apiUrl = "${BuildConfig.CMS_BASE_URL}/api/player-config/$screenId"
                Log.d(TAG, "API URL: $apiUrl")
                
                // OkHttp client with timeouts
                val client = OkHttpClient.Builder()
                    .connectTimeout(15, TimeUnit.SECONDS)
                    .readTimeout(15, TimeUnit.SECONDS)
                    .writeTimeout(15, TimeUnit.SECONDS)
                    .build()
                
                val request = Request.Builder()
                    .url(apiUrl)
                    .get()
                    .build()
                
                Log.d(TAG, "Executing OkHttp request...")
                val response = client.newCall(request).execute()
                responseCode = response.code
                responseBody = response.body?.string() ?: ""
                response.close()
                
                Log.d(TAG, "Response code: $responseCode")
                Log.d(TAG, "Response body length: ${responseBody.length}")
                
            } catch (e: Exception) {
                errorMessage = e.message ?: "Unknown error"
                Log.e(TAG, "Network exception: $errorMessage")
                Log.e(TAG, "Stack trace: ", e)
            }
            
            Log.d(TAG, "Switching to UI thread...")
            
            // Handle response on UI thread
            runOnUiThread {
                Log.d(TAG, "On UI thread, responseCode=$responseCode")
                setLoading(false)
                
                when (responseCode) {
                    200 -> {
                        Log.d(TAG, "=== VALIDATION SUCCESS ===")
                        Log.d(TAG, "Saving screen ID: $screenId")
                        
                        // CRITICAL: Save screen ID BEFORE launching PlayerActivity
                        ScreenPreferences.setScreenId(this@PairingActivity, screenId)
                        
                        // Verify save
                        val savedId = ScreenPreferences.getScreenId(this@PairingActivity)
                        Log.d(TAG, "Verified saved screen ID: $savedId")
                        
                        // Show success toast
                        Toast.makeText(this@PairingActivity, "Connected!", Toast.LENGTH_SHORT).show()
                        
                        Log.d(TAG, "Calling launchPlayerActivity()...")
                        launchPlayerActivity()
                    }
                    404 -> {
                        Log.d(TAG, "Screen not found (404)")
                        Toast.makeText(this@PairingActivity, "Screen not found", Toast.LENGTH_SHORT).show()
                        showError("Screen not found. Check your Screen ID.")
                    }
                    -1 -> {
                        Log.d(TAG, "Network error: $errorMessage")
                        Toast.makeText(this@PairingActivity, "Network error", Toast.LENGTH_SHORT).show()
                        showError("Network error. Check your connection.")
                    }
                    else -> {
                        Log.d(TAG, "Unexpected response: $responseCode")
                        Toast.makeText(this@PairingActivity, "Error: $responseCode", Toast.LENGTH_SHORT).show()
                        showError("Connection error ($responseCode). Please try again.")
                    }
                }
            }
        }.start()
        
        Log.d(TAG, "Background thread started (async)")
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
        Log.d(TAG, "=== launchPlayerActivity() ENTERED ===")
        try {
            // OFFLINE-FIRST: Launch OfflinePlayerActivity (native ExoPlayer-based player)
            // instead of the WebView-based PlayerActivity for HK1 RBOX compatibility
            val intent = Intent(this, OfflinePlayerActivity::class.java)
            // Use NEW_TASK + CLEAR_TOP for clean navigation
            intent.flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            
            Log.d(TAG, "Intent created with flags: NEW_TASK | CLEAR_TOP")
            Log.d(TAG, "Launching OfflinePlayerActivity...")
            
            startActivity(intent)
            
            Log.d(TAG, "startActivity() completed successfully")
            Log.d(TAG, "Calling finish()...")
            
            finish()
            
            Log.d(TAG, "=== OfflinePlayerActivity launch SUCCESS ===")
        } catch (e: Exception) {
            Log.e(TAG, "=== CRITICAL: launchPlayerActivity() FAILED ===")
            Log.e(TAG, "Exception: ${e.message}", e)
            Toast.makeText(this, "Failed to launch player", Toast.LENGTH_LONG).show()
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
