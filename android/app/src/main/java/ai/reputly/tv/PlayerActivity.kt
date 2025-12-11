package ai.reputly.tv

import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.content.Context
import android.content.Intent
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.util.Log
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.webkit.ConsoleMessage
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

/**
 * PlayerActivity - WebView-based signage player for Fire TV Stick
 * 
 * FIRE TV STICK SAFE BUILD (v1.3.0):
 * 
 * This activity uses a hybrid approach for Fire TV stability:
 * 
 * 1. INSTANT XML LAYOUT INFLATION
 *    - setContentView called IMMEDIATELY in onCreate
 *    - Shows loading screen instantly to prevent Fire OS policy kill
 *    - No heavy initialization before UI is visible
 * 
 * 2. DELAYED WEBVIEW INITIALIZATION (1000-1500ms)
 *    - WebView created AFTER layout is visible
 *    - Prevents GPU crashes on Fire Stick's weak hardware
 * 
 * 3. SOFTWARE RENDERING
 *    - LAYER_TYPE_SOFTWARE for stable rendering
 *    - Hardware acceleration disabled at manifest level
 * 
 * 4. LIGHTWEIGHT ACTIVITY
 *    - Extends Activity (not AppCompatActivity)
 *    - Avoids heavy AppCompat initialization
 */
class PlayerActivity : Activity() {

    companion object {
        private const val TAG = "ReputlyTV"
    }

    private var mainLayout: FrameLayout? = null
    private var webViewContainer: FrameLayout? = null
    private var loadingOverlay: LinearLayout? = null
    private var reconnectOverlay: LinearLayout? = null
    private var loadingScreenIdText: TextView? = null
    private var reconnectScreenIdText: TextView? = null
    
    private var webView: WebView? = null
    private var wakeLock: PowerManager.WakeLock? = null
    private val handler = Handler(Looper.getMainLooper())
    private var isNetworkAvailable = true
    private var screenId: String = ""
    private var isActivityDestroyed = false
    private var isWebViewInitialized = false
    private var networkCallback: ConnectivityManager.NetworkCallback? = null
    private var connectivityManager: ConnectivityManager? = null
    
    // Update checker for OTA updates
    private var updateChecker: UpdateChecker? = null
    
    // Kiosk manager for admin access
    private var kioskManager: KioskManager? = null
    
    // FIRE TV SAFE: Kiosk mode only enabled AFTER page loads
    private var kioskEnabled = false
    
    // Version tracker for OTA rollback safety
    private var versionTracker: VersionTracker? = null
    
    // Long press tracking for reset (legacy, now using KioskManager)
    private var backPressStartTime: Long = 0
    private val longPressThreshold = 5000L // 5 seconds
    
    // Retry interval
    private val retryInterval = 5000L // 5 seconds
    
    // WebView initialization delay - 1000ms for Fire TV Stick stability
    private val webViewInitDelay = 1000L

    // Player URL
    private val playerUrl: String
        get() = "${BuildConfig.CMS_BASE_URL}/p/$screenId"

    override fun onCreate(savedInstanceState: Bundle?) {
        try {
            super.onCreate(savedInstanceState)
            
            Log.d(TAG, "PlayerActivity onCreate started")
            
            // FIRE TV CRITICAL: Set content view IMMEDIATELY - first thing after super.onCreate
            // This prevents Fire OS from killing the app for not showing UI fast enough
            setContentView(R.layout.activity_player)
            
            Log.d(TAG, "Layout inflated successfully")
            
            // Bind views immediately after setContentView
            bindViews()
            
            // Get screen ID from preferences
            val storedScreenId = ScreenPreferences.getScreenId(this)
            
            if (storedScreenId.isNullOrEmpty()) {
                Log.d(TAG, "No screen ID found, launching PairingActivity")
                launchPairingActivity()
                return
            }
            
            // Store non-null screen ID
            screenId = storedScreenId
            Log.d(TAG, "Screen ID: $screenId")
            
            // Update screen ID displays
            updateScreenIdDisplays()

            // FIRE TV SAFE: Keep screen on but don't use restrictive flags
            // FLAG_TURN_SCREEN_ON, FLAG_DISMISS_KEYGUARD, FLAG_SHOW_WHEN_LOCKED trigger parental control
            try {
                window?.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                // Clear any restrictive flags that might trigger parental control PIN
                window?.clearFlags(WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON)
                window?.clearFlags(WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD)
                window?.clearFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED)
            } catch (e: Exception) {
                Log.e(TAG, "Error setting window flags: ${e.message}")
            }

            // Acquire wake lock
            acquireWakeLock()

            // FIRE TV SAFE: Do NOT setup fullscreen here - delay until page loads
            // This prevents parental control PIN trigger

            // Register network callback
            registerNetworkCallback()

            // Initialize version tracker and track launch
            versionTracker = VersionTracker(this)
            versionTracker?.trackLaunch()
            
            // FIRE TV SAFE: Initialize kiosk manager but DON'T start kiosk mode yet
            // Kiosk mode will be enabled AFTER page loads to avoid parental control PIN
            kioskManager = KioskManager(this)
            // kioskManager?.startKioskMode() is called in onPageFinished
            
            // Initialize update checker and check for updates
            updateChecker = UpdateChecker(this)
            updateChecker?.checkForUpdates {
                // After update check completes, proceed with WebView initialization
            }

            // FIRE TV FIX: Delay WebView initialization
            // This allows the Activity and layout to fully settle before WebView GPU init
            Log.d(TAG, "Scheduling WebView initialization in ${webViewInitDelay}ms")
            handler.postDelayed({
                if (!isActivityDestroyed && screenId.isNotEmpty()) {
                    initializeWebView()
                }
            }, webViewInitDelay)
            
        } catch (e: Exception) {
            Log.e(TAG, "Exception in onCreate: ${e.message}", e)
            try {
                launchPairingActivity()
            } catch (e2: Exception) {
                Log.e(TAG, "Failed to launch PairingActivity: ${e2.message}")
                finish()
            }
        }
    }
    
    private fun bindViews() {
        try {
            mainLayout = findViewById(R.id.mainLayout)
            webViewContainer = findViewById(R.id.webViewContainer)
            loadingOverlay = findViewById(R.id.loadingOverlay)
            reconnectOverlay = findViewById(R.id.reconnectOverlay)
            loadingScreenIdText = findViewById(R.id.loadingScreenId)
            reconnectScreenIdText = findViewById(R.id.reconnectScreenId)
        } catch (e: Exception) {
            Log.e(TAG, "Error binding views: ${e.message}")
        }
    }
    
    private fun updateScreenIdDisplays() {
        try {
            loadingScreenIdText?.text = "Screen: $screenId"
            reconnectScreenIdText?.text = "Screen: $screenId"
        } catch (e: Exception) {
            Log.e(TAG, "Error updating screen ID displays: ${e.message}")
        }
    }
    
    /**
     * Initialize WebView with Fire TV Stick compatible settings
     * MUST be called after delay, not in onCreate directly
     */
    private fun initializeWebView() {
        if (isActivityDestroyed || isWebViewInitialized) return
        
        Log.d(TAG, "Initializing WebView")
        
        try {
            webView = WebView(this).apply {
                configureWebView()
            }
            
            webViewContainer?.addView(webView, FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            ))
            
            isWebViewInitialized = true
            Log.d(TAG, "WebView initialized successfully")
            
            // Load the player URL
            loadPlayer()
            
        } catch (e: Exception) {
            Log.e(TAG, "WebView initialization failed: ${e.message}", e)
            showReconnectOverlay()
            handler.postDelayed({
                if (!isActivityDestroyed) {
                    initializeWebView()
                }
            }, retryInterval)
        }
    }
    
    private fun hideLoadingOverlay() {
        handler.post {
            try {
                if (!isActivityDestroyed) {
                    loadingOverlay?.visibility = View.GONE
                }
            } catch (e: Exception) {
                Log.e(TAG, "Error hiding loading overlay: ${e.message}")
            }
        }
    }
    
    private fun showReconnectOverlay() {
        handler.post {
            try {
                if (!isActivityDestroyed) {
                    reconnectOverlay?.visibility = View.VISIBLE
                }
            } catch (e: Exception) {
                Log.e(TAG, "Error showing reconnect overlay: ${e.message}")
            }
        }
    }
    
    private fun hideReconnectOverlay() {
        handler.post {
            try {
                if (!isActivityDestroyed) {
                    reconnectOverlay?.visibility = View.GONE
                }
            } catch (e: Exception) {
                Log.e(TAG, "Error hiding reconnect overlay: ${e.message}")
            }
        }
    }
    
    private fun loadPlayer() {
        if (isActivityDestroyed || screenId.isEmpty() || webView == null) return
        
        Log.d(TAG, "Loading player URL: $playerUrl")
        hideReconnectOverlay()
        
        try {
            webView?.loadUrl(playerUrl)
        } catch (e: Exception) {
            Log.e(TAG, "Error loading URL: ${e.message}")
            showReconnectOverlay()
            handler.postDelayed({ validateScreenAndLoad() }, retryInterval)
        }
    }
    
    private fun validateScreenAndLoad() {
        if (isActivityDestroyed || screenId.isEmpty()) return
        
        thread {
            try {
                val url = URL("${BuildConfig.CMS_BASE_URL}/api/player-config/$screenId")
                val connection = url.openConnection() as HttpURLConnection
                connection.requestMethod = "GET"
                connection.connectTimeout = 10000
                connection.readTimeout = 10000
                
                val responseCode = connection.responseCode
                connection.disconnect()
                
                handler.post {
                    if (isActivityDestroyed || screenId.isEmpty()) return@post
                    
                    when (responseCode) {
                        200 -> {
                            hideReconnectOverlay()
                            loadPlayer()
                        }
                        404 -> {
                            clearAndLaunchPairing()
                        }
                        else -> {
                            showReconnectOverlay()
                            if (!isActivityDestroyed) {
                                handler.postDelayed({ validateScreenAndLoad() }, retryInterval)
                            }
                        }
                    }
                }
            } catch (e: Exception) {
                handler.post {
                    if (isActivityDestroyed) return@post
                    showReconnectOverlay()
                    if (!isActivityDestroyed) {
                        handler.postDelayed({ validateScreenAndLoad() }, retryInterval)
                    }
                }
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun WebView.configureWebView() {
        // FIRE TV SAFE: Do NOT set software layer here - delay until page loads
        // Setting it too early triggers parental control PIN
        // setLayerType will be called in onPageFinished
        Log.d(TAG, "WebView configured - software layer will be set after page loads")
        
        settings.apply {
            javaScriptEnabled = true
            javaScriptCanOpenWindowsAutomatically = true
            mediaPlaybackRequiresUserGesture = false
            cacheMode = WebSettings.LOAD_DEFAULT
            domStorageEnabled = true
            databaseEnabled = true
            loadWithOverviewMode = true
            useWideViewPort = true
            builtInZoomControls = false
            displayZoomControls = false
            setSupportZoom(false)
            mixedContentMode = WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
            userAgentString = "$userAgentString ReputlyTV/${BuildConfig.VERSION_NAME}"
        }

        webViewClient = object : WebViewClient() {
            override fun onReceivedError(
                view: WebView?,
                request: WebResourceRequest?,
                error: WebResourceError?
            ) {
                try {
                    if (request?.isForMainFrame == true && !isActivityDestroyed && screenId.isNotEmpty()) {
                        Log.e(TAG, "WebView error: ${error?.description}")
                        showReconnectOverlay()
                        handler.postDelayed({ validateScreenAndLoad() }, retryInterval)
                    }
                } catch (e: Exception) {
                    Log.e(TAG, "Exception in onReceivedError: ${e.message}")
                }
            }
            
            @Deprecated("Deprecated in Java")
            override fun onReceivedError(
                view: WebView?,
                errorCode: Int,
                description: String?,
                failingUrl: String?
            ) {
                try {
                    if (!isActivityDestroyed && screenId.isNotEmpty()) {
                        Log.e(TAG, "WebView legacy error: $description")
                        showReconnectOverlay()
                        handler.postDelayed({ validateScreenAndLoad() }, retryInterval)
                    }
                } catch (e: Exception) {
                    Log.e(TAG, "Exception in legacy onReceivedError: ${e.message}")
                }
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                try {
                    super.onPageFinished(view, url)
                    if (!isActivityDestroyed && screenId.isNotEmpty()) {
                        Log.d(TAG, "Page finished loading: $url")
                        hideReconnectOverlay()
                        hideLoadingOverlay()
                        
                        // FIRE TV SAFE: Now that page has loaded, enable kiosk mode
                        // This is AFTER user interaction (pairing), so it won't trigger PIN
                        if (!kioskEnabled) {
                            Log.d(TAG, "Enabling kiosk mode after page load")
                            kioskEnabled = true
                            kioskManager?.startKioskMode()
                            
                            // Set software layer for video compatibility
                            view?.setLayerType(View.LAYER_TYPE_SOFTWARE, null)
                            Log.d(TAG, "Software layer set after page load")
                        }
                        
                        // Setup fullscreen after page loads
                        setupFullscreen()
                    }
                } catch (e: Exception) {
                    Log.e(TAG, "Exception in onPageFinished: ${e.message}")
                }
            }
            
            override fun onPageStarted(view: WebView?, url: String?, favicon: android.graphics.Bitmap?) {
                try {
                    super.onPageStarted(view, url, favicon)
                    Log.d(TAG, "Page started loading: $url")
                } catch (e: Exception) {
                    Log.e(TAG, "Exception in onPageStarted: ${e.message}")
                }
            }
        }

        webChromeClient = object : WebChromeClient() {
            override fun onShowCustomView(view: View?, callback: CustomViewCallback?) {
                try {
                    super.onShowCustomView(view, callback)
                } catch (e: Exception) {
                    Log.e(TAG, "Exception in onShowCustomView: ${e.message}")
                }
            }

            override fun onHideCustomView() {
                try {
                    super.onHideCustomView()
                } catch (e: Exception) {
                    Log.e(TAG, "Exception in onHideCustomView: ${e.message}")
                }
            }
            
            override fun onConsoleMessage(consoleMessage: ConsoleMessage?): Boolean {
                try {
                    Log.d(TAG, "WebView console: ${consoleMessage?.message()}")
                    return super.onConsoleMessage(consoleMessage)
                } catch (e: Exception) {
                    return true
                }
            }
            
            override fun onProgressChanged(view: WebView?, newProgress: Int) {
                try {
                    super.onProgressChanged(view, newProgress)
                } catch (e: Exception) {
                    Log.e(TAG, "Exception in onProgressChanged: ${e.message}")
                }
            }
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
            Log.e(TAG, "Exception in setupFullscreen: ${e.message}")
        }
    }

    @SuppressLint("WakelockTimeout")
    private fun acquireWakeLock() {
        try {
            val powerManager = getSystemService(Context.POWER_SERVICE) as? PowerManager ?: return
            wakeLock = powerManager.newWakeLock(
                PowerManager.FULL_WAKE_LOCK or PowerManager.ACQUIRE_CAUSES_WAKEUP,
                "ReputlyTV::WakeLock"
            )
            wakeLock?.acquire()
            Log.d(TAG, "Wake lock acquired")
        } catch (e: Exception) {
            Log.e(TAG, "Failed to acquire wake lock: ${e.message}")
        }
    }

    private fun releaseWakeLock() {
        try {
            wakeLock?.let {
                if (it.isHeld) {
                    it.release()
                    Log.d(TAG, "Wake lock released")
                }
            }
        } catch (e: Exception) {
            Log.e(TAG, "Error releasing wake lock: ${e.message}")
        }
        wakeLock = null
    }

    private fun registerNetworkCallback() {
        try {
            connectivityManager = getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
            val networkRequest = NetworkRequest.Builder()
                .addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
                .build()

            networkCallback = object : ConnectivityManager.NetworkCallback() {
                override fun onAvailable(network: Network) {
                    try {
                        if (!isNetworkAvailable && !isActivityDestroyed && screenId.isNotEmpty()) {
                            isNetworkAvailable = true
                            Log.d(TAG, "Network available")
                            handler.post { 
                                if (!isActivityDestroyed && screenId.isNotEmpty()) {
                                    validateScreenAndLoad() 
                                }
                            }
                        }
                    } catch (e: Exception) {
                        Log.e(TAG, "Exception in onAvailable: ${e.message}")
                    }
                }

                override fun onLost(network: Network) {
                    try {
                        isNetworkAvailable = false
                        Log.d(TAG, "Network lost")
                        if (!isActivityDestroyed && screenId.isNotEmpty()) {
                            showReconnectOverlay()
                        }
                    } catch (e: Exception) {
                        Log.e(TAG, "Exception in onLost: ${e.message}")
                    }
                }
            }
            
            connectivityManager?.registerNetworkCallback(networkRequest, networkCallback!!)
            Log.d(TAG, "Network callback registered")
        } catch (e: Exception) {
            Log.e(TAG, "Failed to register network callback: ${e.message}")
        }
    }
    
    private fun unregisterNetworkCallback() {
        try {
            networkCallback?.let { callback ->
                connectivityManager?.unregisterNetworkCallback(callback)
                Log.d(TAG, "Network callback unregistered")
            }
        } catch (e: Exception) {
            // Ignore
        }
        networkCallback = null
    }
    
    private fun launchPairingActivity() {
        try {
            val intent = Intent(this, PairingActivity::class.java)
            intent.flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK
            startActivity(intent)
            finish()
        } catch (e: Exception) {
            Log.e(TAG, "Failed to launch PairingActivity: ${e.message}")
            finish()
        }
    }
    
    private fun showResetDialog() {
        try {
            val currentScreenId = screenId
            AlertDialog.Builder(this)
                .setTitle("Reset Screen Pairing")
                .setMessage("This will unpair this TV from Screen ID: $currentScreenId\n\nYou will need to enter a new Screen ID to continue.")
                .setPositiveButton("Reset") { _, _ ->
                    clearAndLaunchPairing()
                }
                .setNegativeButton("Cancel", null)
                .show()
        } catch (e: Exception) {
            Log.e(TAG, "Failed to show reset dialog: ${e.message}")
        }
    }
    
    private fun clearAndLaunchPairing() {
        screenId = ""
        ScreenPreferences.clearScreenId(this)
        launchPairingActivity()
    }

    override fun onKeyDown(keyCode: Int, event: KeyEvent?): Boolean {
        try {
            // FIRE TV SAFE: Only intercept keys when kiosk mode is enabled
            if (kioskEnabled) {
                // Let KioskManager track key presses for admin unlock
                kioskManager?.onKeyDown(keyCode, event)
                
                // KIOSK MODE: Block back button in player (user has already committed)
                // Long press detection for admin access
                if (keyCode == KeyEvent.KEYCODE_BACK) {
                    if (backPressStartTime == 0L) {
                        backPressStartTime = System.currentTimeMillis()
                    }
                    return true // Consume the event, preventing exit
                }
            }
        } catch (e: Exception) {
            Log.e(TAG, "Exception in onKeyDown: ${e.message}")
        }
        return super.onKeyDown(keyCode, event)
    }
    
    override fun onKeyUp(keyCode: Int, event: KeyEvent?): Boolean {
        try {
            // FIRE TV SAFE: Only intercept keys when kiosk mode is enabled
            if (kioskEnabled) {
                // Let KioskManager check for admin unlock sequences
                if (kioskManager?.onKeyUp(keyCode, event) == true) {
                    return true // KioskManager handled the event
                }
                
                // KIOSK MODE: Handle long press on back button for admin access
                if (keyCode == KeyEvent.KEYCODE_BACK) {
                    val pressDuration = System.currentTimeMillis() - backPressStartTime
                    backPressStartTime = 0L
                    
                    if (pressDuration >= longPressThreshold) {
                        // Show admin PIN dialog for long press
                        kioskManager?.showAdminPinDialog()
                    }
                    return true // Always consume back button in kiosk mode
                }
            }
        } catch (e: Exception) {
            Log.e(TAG, "Exception in onKeyUp: ${e.message}")
        }
        return super.onKeyUp(keyCode, event)
    }
    
    /**
     * KIOSK MODE: Block back button in player activity (only when enabled)
     * Admin must use PIN (long press back 5 seconds) to exit
     */
    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        // FIRE TV SAFE: Only block when kiosk is enabled
        if (kioskEnabled) {
            Log.d(TAG, "Back pressed - blocked in kiosk mode (use long press for admin)")
        } else {
            @Suppress("DEPRECATION")
            super.onBackPressed()
        }
    }

    override fun onResume() {
        super.onResume()
        Log.d(TAG, "=== PlayerActivity onResume ===")
        try {
            Log.d(TAG, "Screen ID: $screenId, kioskEnabled: $kioskEnabled")
            if (screenId.isEmpty()) {
                Log.d(TAG, "Screen ID empty, returning")
                return
            }
            // FIRE TV SAFE: Only setup fullscreen if kiosk is enabled
            if (kioskEnabled) {
                Log.d(TAG, "Setting up fullscreen (kiosk enabled)")
                setupFullscreen()
            }
            webView?.onResume()
            Log.d(TAG, "WebView resumed")
        } catch (e: Exception) {
            Log.e(TAG, "Exception in onResume: ${e.message}", e)
        }
    }

    override fun onPause() {
        super.onPause()
        try {
            webView?.onPause()
        } catch (e: Exception) {
            Log.e(TAG, "Exception in onPause: ${e.message}")
        }
    }

    override fun onDestroy() {
        Log.d(TAG, "PlayerActivity onDestroy")
        isActivityDestroyed = true
        screenId = ""
        
        // Cleanup update checker
        try {
            updateChecker?.cleanup()
            updateChecker = null
        } catch (e: Exception) {
            // Ignore
        }
        
        try {
            handler.removeCallbacksAndMessages(null)
        } catch (e: Exception) {
            // Ignore
        }
        
        unregisterNetworkCallback()
        releaseWakeLock()
        
        try {
            webView?.destroy()
        } catch (e: Exception) {
            Log.e(TAG, "Error destroying WebView: ${e.message}")
        }
        webView = null
        
        super.onDestroy()
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        try {
            if (hasFocus) {
                setupFullscreen()
            }
        } catch (e: Exception) {
            Log.e(TAG, "Exception in onWindowFocusChanged: ${e.message}")
        }
    }
}
