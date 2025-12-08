package ai.reputly.tv

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.graphics.Color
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
import android.view.Gravity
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
import android.widget.ProgressBar
import android.widget.TextView
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

/**
 * PlayerActivity - WebView-based signage player for Fire TV Stick compatibility
 * 
 * FIRE TV STICK SAFE BUILD (v1.3.0)
 * 
 * This activity implements aggressive defensive measures for Fire TV Stick stability:
 * 
 * 1. DELAYED WEBVIEW INITIALIZATION (1500ms)
 *    - Fire Stick's GPU/Surface may not be ready immediately after onCreate
 *    - Delay allows Activity to fully settle before WebView GPU initialization
 * 
 * 2. HARDWARE ACCELERATION DISABLED (Application + Activity level)
 *    - Fire Stick's weak GPU crashes with hardware-accelerated WebView
 *    - Software rendering is slower but 100% stable
 * 
 * 3. SOFTWARE LAYER RENDERING
 *    - LAYER_TYPE_SOFTWARE forces CPU rendering for WebView
 *    - Prevents GPU driver crashes on Fire Stick
 * 
 * 4. DEFENSIVE ERROR HANDLING
 *    - All WebView callbacks wrapped in try-catch
 *    - Prevents silent crashes from bubbling up
 * 
 * 5. NULL GUARDS
 *    - Guards against null context/window/decorView
 *    - Fire Stick can have timing issues with window attachment
 */
class PlayerActivity : AppCompatActivity() {

    companion object {
        private const val TAG = "ReputlyTV"
    }

    private var mainLayout: FrameLayout? = null
    private var webView: WebView? = null
    private var reconnectOverlay: LinearLayout? = null
    private var loadingOverlay: LinearLayout? = null
    private var wakeLock: PowerManager.WakeLock? = null
    private val handler = Handler(Looper.getMainLooper())
    private var isNetworkAvailable = true
    private var screenId: String = ""
    private var isActivityDestroyed = false
    private var isWebViewInitialized = false
    private var networkCallback: ConnectivityManager.NetworkCallback? = null
    private var connectivityManager: ConnectivityManager? = null
    
    // Long press tracking for reset
    private var backPressStartTime: Long = 0
    private val longPressThreshold = 5000L // 5 seconds
    
    // Retry interval
    private val retryInterval = 5000L // 5 seconds
    
    // FIRE TV STICK FIX: Increased delay to 1500ms for maximum stability
    // This ensures the Surface is fully ready before WebView initialization
    private val webViewInitDelay = 1500L

    // Player URL
    private val playerUrl: String
        get() = "${BuildConfig.CMS_BASE_URL}/p/$screenId"

    override fun onCreate(savedInstanceState: Bundle?) {
        // FIRE TV STICK FIX: Wrap entire onCreate in try-catch
        // This prevents any unexpected exception from crashing the app silently
        try {
            super.onCreate(savedInstanceState)
            
            Log.d(TAG, "PlayerActivity onCreate started")
            
            // Get screen ID from preferences
            val storedScreenId = ScreenPreferences.getScreenId(this)
            
            if (storedScreenId.isNullOrEmpty()) {
                // No screen ID, go to pairing - NEVER allow PlayerActivity without valid screen ID
                Log.d(TAG, "No screen ID found, launching PairingActivity")
                launchPairingActivity()
                return
            }
            
            // Store non-null screen ID
            screenId = storedScreenId
            Log.d(TAG, "Screen ID: $screenId")

            // FIRE TV STICK FIX: Null guard for window
            window?.let { win ->
                // Keep screen on - critical for signage
                win.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                win.addFlags(WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON)
                win.addFlags(WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD)
                win.addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED)
            }

            // Acquire wake lock (safe to call even if power service unavailable)
            acquireWakeLock()

            // Setup fullscreen immersive mode (with null guards)
            setupFullscreen()

            // Create main layout
            mainLayout = FrameLayout(this).apply {
                setBackgroundColor(Color.BLACK)
            }
            
            // Create loading overlay (shown during WebView init delay)
            createLoadingOverlay()
            
            // Create reconnect overlay
            createReconnectOverlay()
            
            setContentView(mainLayout)

            // Register network callback (with error handling)
            registerNetworkCallback()

            // FIRE TV STICK FIX: Delay WebView initialization by 1500ms
            // This is critical for Fire Stick stability - DO NOT reduce this delay
            Log.d(TAG, "Scheduling WebView initialization in ${webViewInitDelay}ms")
            handler.postDelayed({
                if (!isActivityDestroyed && screenId.isNotEmpty()) {
                    initializeWebView()
                }
            }, webViewInitDelay)
            
        } catch (e: Exception) {
            // FIRE TV STICK FIX: Catch any exception during onCreate
            // Log it and try to recover by launching pairing
            Log.e(TAG, "Exception in onCreate: ${e.message}", e)
            try {
                launchPairingActivity()
            } catch (e2: Exception) {
                Log.e(TAG, "Failed to launch PairingActivity: ${e2.message}")
                finish()
            }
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
            // FIRE TV STICK FIX: Null guard for context
            val context = this as? Context ?: return
            
            webView = WebView(context).apply {
                configureWebView()
            }
            
            mainLayout?.addView(webView, 0, FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            ))
            
            isWebViewInitialized = true
            Log.d(TAG, "WebView initialized successfully")
            
            // Load the player URL
            loadPlayer()
            
        } catch (e: Exception) {
            // WebView initialization failed - show error and retry
            Log.e(TAG, "WebView initialization failed: ${e.message}", e)
            showReconnectOverlay()
            handler.postDelayed({
                if (!isActivityDestroyed) {
                    initializeWebView()
                }
            }, retryInterval)
        }
    }
    
    private fun createLoadingOverlay() {
        try {
            loadingOverlay = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                gravity = Gravity.CENTER
                setBackgroundColor(Color.parseColor("#0a0a0a"))
                visibility = View.VISIBLE
            }
            
            val titleText = TextView(this).apply {
                text = "Reputly TV"
                textSize = 36f
                setTextColor(Color.parseColor("#00C46B"))
                gravity = Gravity.CENTER
            }
            loadingOverlay?.addView(titleText, LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = 40 })
            
            val progressBar = ProgressBar(this)
            loadingOverlay?.addView(progressBar, LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = 20 })
            
            val loadingText = TextView(this).apply {
                text = "Loading player..."
                textSize = 18f
                setTextColor(Color.parseColor("#888888"))
                gravity = Gravity.CENTER
            }
            loadingOverlay?.addView(loadingText)
            
            val screenIdText = TextView(this).apply {
                text = "Screen: $screenId"
                textSize = 14f
                setTextColor(Color.parseColor("#666666"))
                gravity = Gravity.CENTER
            }
            loadingOverlay?.addView(screenIdText, LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            ).apply { topMargin = 20 })
            
            mainLayout?.addView(loadingOverlay, FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            ))
        } catch (e: Exception) {
            Log.e(TAG, "Error creating loading overlay: ${e.message}")
        }
    }
    
    private fun hideLoadingOverlay() {
        handler.post {
            try {
                if (!isActivityDestroyed) {
                    loadingOverlay?.visibility = View.GONE
                }
            } catch (e: Exception) {
                // Swallow exception
            }
        }
    }
    
    private fun createReconnectOverlay() {
        try {
            reconnectOverlay = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                gravity = Gravity.CENTER
                setBackgroundColor(Color.parseColor("#CC000000"))
                visibility = View.GONE
            }
            
            val progressBar = ProgressBar(this)
            reconnectOverlay?.addView(progressBar, LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = 40 })
            
            val reconnectText = TextView(this).apply {
                text = "Reconnecting..."
                textSize = 24f
                setTextColor(Color.WHITE)
                gravity = Gravity.CENTER
            }
            reconnectOverlay?.addView(reconnectText)
            
            val screenIdText = TextView(this).apply {
                text = "Screen: $screenId"
                textSize = 14f
                setTextColor(Color.parseColor("#888888"))
                gravity = Gravity.CENTER
            }
            reconnectOverlay?.addView(screenIdText, LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            ).apply { topMargin = 20 })
            
            mainLayout?.addView(reconnectOverlay, FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            ))
        } catch (e: Exception) {
            Log.e(TAG, "Error creating reconnect overlay: ${e.message}")
        }
    }
    
    private fun showReconnectOverlay() {
        handler.post {
            try {
                if (!isActivityDestroyed) {
                    reconnectOverlay?.visibility = View.VISIBLE
                }
            } catch (e: Exception) {
                // Swallow exception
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
                // Swallow exception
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
                            // Screen not found, clear and return to pairing
                            clearAndLaunchPairing()
                        }
                        else -> {
                            // Retry after delay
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
        // FIRE TV STICK FIX: Force software rendering to prevent GPU crashes
        // This is critical for Fire Stick stability
        setLayerType(View.LAYER_TYPE_SOFTWARE, null)
        Log.d(TAG, "WebView layer type set to SOFTWARE")
        
        settings.apply {
            // Enable JavaScript
            javaScriptEnabled = true
            javaScriptCanOpenWindowsAutomatically = true

            // FIRE TV STICK FIX: Disable media autoplay until page fully loaded
            mediaPlaybackRequiresUserGesture = false
            
            // Cache settings
            cacheMode = WebSettings.LOAD_DEFAULT
            domStorageEnabled = true
            databaseEnabled = true

            // Display settings
            loadWithOverviewMode = true
            useWideViewPort = true
            builtInZoomControls = false
            displayZoomControls = false
            setSupportZoom(false)

            // Allow mixed content (http/https)
            mixedContentMode = WebSettings.MIXED_CONTENT_ALWAYS_ALLOW

            // FIRE TV STICK FIX: Custom user agent for identification
            userAgentString = "$userAgentString ReputlyTV/${BuildConfig.VERSION_NAME}"
        }

        // WebView client with FULL DEFENSIVE error handling
        webViewClient = object : WebViewClient() {
            override fun onReceivedError(
                view: WebView?,
                request: WebResourceRequest?,
                error: WebResourceError?
            ) {
                // FIRE TV STICK FIX: Do NOT call super to prevent potential crashes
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
                // FIRE TV STICK FIX: Handle legacy error callback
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

        // Chrome client with FULL DEFENSIVE error handling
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
        // FIRE TV STICK FIX: Null guards for window and decorView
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
            // Ignore - callback may already be unregistered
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
            if (keyCode == KeyEvent.KEYCODE_BACK) {
                if (backPressStartTime == 0L) {
                    backPressStartTime = System.currentTimeMillis()
                }
                return true
            }
        } catch (e: Exception) {
            Log.e(TAG, "Exception in onKeyDown: ${e.message}")
        }
        return super.onKeyDown(keyCode, event)
    }
    
    override fun onKeyUp(keyCode: Int, event: KeyEvent?): Boolean {
        try {
            if (keyCode == KeyEvent.KEYCODE_BACK) {
                val pressDuration = System.currentTimeMillis() - backPressStartTime
                backPressStartTime = 0L
                
                if (pressDuration >= longPressThreshold) {
                    showResetDialog()
                }
                return true
            }
        } catch (e: Exception) {
            Log.e(TAG, "Exception in onKeyUp: ${e.message}")
        }
        return super.onKeyUp(keyCode, event)
    }

    override fun onResume() {
        super.onResume()
        try {
            if (screenId.isEmpty()) return
            setupFullscreen()
            webView?.onResume()
        } catch (e: Exception) {
            Log.e(TAG, "Exception in onResume: ${e.message}")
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
