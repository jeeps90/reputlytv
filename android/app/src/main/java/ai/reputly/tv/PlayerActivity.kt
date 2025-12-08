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
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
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
 * FIRE TV STICK COMPATIBILITY NOTES:
 * - WebView initialization is DELAYED (700ms) to prevent early GPU crashes
 * - Software rendering (LAYER_TYPE_SOFTWARE) is used instead of hardware acceleration
 * - Hardware acceleration is disabled at manifest level for this activity
 * - Defensive error handling prevents crashes on WebView failures
 */
class PlayerActivity : AppCompatActivity() {

    private lateinit var mainLayout: FrameLayout
    private var webView: WebView? = null
    private lateinit var reconnectOverlay: LinearLayout
    private lateinit var loadingOverlay: LinearLayout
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
    
    // WebView initialization delay for Fire TV Stick stability
    private val webViewInitDelay = 700L

    // Player URL
    private val playerUrl: String
        get() = "${BuildConfig.CMS_BASE_URL}/p/$screenId"

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        
        // Get screen ID from preferences
        val storedScreenId = ScreenPreferences.getScreenId(this)
        
        if (storedScreenId.isNullOrEmpty()) {
            // No screen ID, go to pairing - NEVER allow PlayerActivity without valid screen ID
            launchPairingActivity()
            return
        }
        
        // Store non-null screen ID
        screenId = storedScreenId

        // Keep screen on - critical for signage
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        window.addFlags(WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON)
        window.addFlags(WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD)
        window.addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED)

        // Acquire wake lock
        acquireWakeLock()

        // Setup fullscreen immersive mode
        setupFullscreen()

        // Create main layout
        mainLayout = FrameLayout(this)
        mainLayout.setBackgroundColor(Color.BLACK)
        
        // Create loading overlay (shown during WebView init)
        createLoadingOverlay()
        
        // Create reconnect overlay
        createReconnectOverlay()
        
        setContentView(mainLayout)

        // Register network callback
        registerNetworkCallback()

        // FIRE TV FIX: Delay WebView initialization to prevent early crash
        // This allows the Activity to fully settle before WebView GPU initialization
        handler.postDelayed({
            if (!isActivityDestroyed && screenId.isNotEmpty()) {
                initializeWebView()
            }
        }, webViewInitDelay)
    }
    
    /**
     * Initialize WebView with Fire TV Stick compatible settings
     * MUST be called after delay, not in onCreate directly
     */
    private fun initializeWebView() {
        if (isActivityDestroyed || isWebViewInitialized) return
        
        try {
            webView = WebView(this).apply {
                configureWebView()
            }
            
            mainLayout.addView(webView, 0, FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            ))
            
            isWebViewInitialized = true
            hideLoadingOverlay()
            
            // Load the player URL
            loadPlayer()
        } catch (e: Exception) {
            // WebView initialization failed - show error and retry
            showReconnectOverlay()
            handler.postDelayed({
                if (!isActivityDestroyed) {
                    initializeWebView()
                }
            }, retryInterval)
        }
    }
    
    private fun createLoadingOverlay() {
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
        loadingOverlay.addView(titleText, LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        ).apply { bottomMargin = 40 })
        
        val progressBar = ProgressBar(this)
        loadingOverlay.addView(progressBar, LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        ).apply { bottomMargin = 20 })
        
        val loadingText = TextView(this).apply {
            text = "Loading player..."
            textSize = 18f
            setTextColor(Color.parseColor("#888888"))
            gravity = Gravity.CENTER
        }
        loadingOverlay.addView(loadingText)
        
        val screenIdText = TextView(this).apply {
            text = "Screen: $screenId"
            textSize = 14f
            setTextColor(Color.parseColor("#666666"))
            gravity = Gravity.CENTER
        }
        loadingOverlay.addView(screenIdText, LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        ).apply { topMargin = 20 })
        
        mainLayout.addView(loadingOverlay, FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT
        ))
    }
    
    private fun hideLoadingOverlay() {
        handler.post {
            if (!isActivityDestroyed) {
                loadingOverlay.visibility = View.GONE
            }
        }
    }
    
    private fun createReconnectOverlay() {
        reconnectOverlay = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setBackgroundColor(Color.parseColor("#CC000000"))
            visibility = View.GONE
        }
        
        val progressBar = ProgressBar(this)
        reconnectOverlay.addView(progressBar, LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        ).apply { bottomMargin = 40 })
        
        val reconnectText = TextView(this).apply {
            text = "Reconnecting..."
            textSize = 24f
            setTextColor(Color.WHITE)
            gravity = Gravity.CENTER
        }
        reconnectOverlay.addView(reconnectText)
        
        val screenIdText = TextView(this).apply {
            text = "Screen: $screenId"
            textSize = 14f
            setTextColor(Color.parseColor("#888888"))
            gravity = Gravity.CENTER
        }
        reconnectOverlay.addView(screenIdText, LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        ).apply { topMargin = 20 })
        
        mainLayout.addView(reconnectOverlay, FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT
        ))
    }
    
    private fun showReconnectOverlay() {
        handler.post {
            if (!isActivityDestroyed) {
                reconnectOverlay.visibility = View.VISIBLE
            }
        }
    }
    
    private fun hideReconnectOverlay() {
        handler.post {
            if (!isActivityDestroyed) {
                reconnectOverlay.visibility = View.GONE
            }
        }
    }
    
    private fun loadPlayer() {
        if (isActivityDestroyed || screenId.isEmpty() || webView == null) return
        hideReconnectOverlay()
        webView?.loadUrl(playerUrl)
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
        // FIRE TV FIX: Force software rendering to prevent GPU crashes
        // Hardware acceleration is also disabled at manifest level for this activity
        setLayerType(View.LAYER_TYPE_SOFTWARE, null)
        
        settings.apply {
            // Enable JavaScript
            javaScriptEnabled = true
            javaScriptCanOpenWindowsAutomatically = true

            // Media settings - critical for video playback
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

            // FIRE TV FIX: Append custom user agent for identification
            userAgentString = "$userAgentString ReputlyTV/${BuildConfig.VERSION_NAME}"
        }

        // WebView client with DEFENSIVE error handling - prevents crashes
        webViewClient = object : WebViewClient() {
            override fun onReceivedError(
                view: WebView?,
                request: WebResourceRequest?,
                error: WebResourceError?
            ) {
                // FIRE TV FIX: Defensive handling - do NOT call super to prevent potential crashes
                try {
                    // Only handle main frame errors
                    if (request?.isForMainFrame == true && !isActivityDestroyed && screenId.isNotEmpty()) {
                        showReconnectOverlay()
                        handler.postDelayed({ validateScreenAndLoad() }, retryInterval)
                    }
                } catch (e: Exception) {
                    // Swallow any exception to prevent crash
                }
            }
            
            @Deprecated("Deprecated in Java")
            override fun onReceivedError(
                view: WebView?,
                errorCode: Int,
                description: String?,
                failingUrl: String?
            ) {
                // FIRE TV FIX: Handle legacy error callback for older WebView versions
                try {
                    if (!isActivityDestroyed && screenId.isNotEmpty()) {
                        showReconnectOverlay()
                        handler.postDelayed({ validateScreenAndLoad() }, retryInterval)
                    }
                } catch (e: Exception) {
                    // Swallow any exception to prevent crash
                }
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                try {
                    super.onPageFinished(view, url)
                    if (!isActivityDestroyed && screenId.isNotEmpty()) {
                        hideReconnectOverlay()
                        hideLoadingOverlay()
                        // Ensure fullscreen after page load
                        setupFullscreen()
                    }
                } catch (e: Exception) {
                    // Swallow any exception to prevent crash
                }
            }
        }

        // Chrome client for fullscreen video support
        webChromeClient = object : WebChromeClient() {
            override fun onShowCustomView(view: View?, callback: CustomViewCallback?) {
                try {
                    super.onShowCustomView(view, callback)
                } catch (e: Exception) {
                    // Swallow any exception
                }
            }

            override fun onHideCustomView() {
                try {
                    super.onHideCustomView()
                } catch (e: Exception) {
                    // Swallow any exception
                }
            }
        }
    }

    private fun setupFullscreen() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.insetsController?.let {
                it.hide(WindowInsets.Type.statusBars() or WindowInsets.Type.navigationBars())
                it.systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            }
        } else {
            @Suppress("DEPRECATION")
            window.decorView.systemUiVisibility = (
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                or View.SYSTEM_UI_FLAG_FULLSCREEN
                or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                or View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
            )
        }
    }

    @SuppressLint("WakelockTimeout")
    private fun acquireWakeLock() {
        val powerManager = getSystemService(Context.POWER_SERVICE) as PowerManager
        wakeLock = powerManager.newWakeLock(
            PowerManager.FULL_WAKE_LOCK or PowerManager.ACQUIRE_CAUSES_WAKEUP,
            "ReputlyTV::WakeLock"
        )
        wakeLock?.acquire()
    }

    private fun releaseWakeLock() {
        wakeLock?.let {
            if (it.isHeld) {
                it.release()
            }
        }
        wakeLock = null
    }

    private fun registerNetworkCallback() {
        connectivityManager = getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        val networkRequest = NetworkRequest.Builder()
            .addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
            .build()

        networkCallback = object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: Network) {
                if (!isNetworkAvailable && !isActivityDestroyed && screenId.isNotEmpty()) {
                    isNetworkAvailable = true
                    handler.post { 
                        if (!isActivityDestroyed && screenId.isNotEmpty()) {
                            validateScreenAndLoad() 
                        }
                    }
                }
            }

            override fun onLost(network: Network) {
                isNetworkAvailable = false
                if (!isActivityDestroyed && screenId.isNotEmpty()) {
                    showReconnectOverlay()
                }
            }
        }
        
        try {
            connectivityManager?.registerNetworkCallback(networkRequest, networkCallback!!)
        } catch (e: Exception) {
            // Handle rare case where callback registration fails
        }
    }
    
    private fun unregisterNetworkCallback() {
        try {
            networkCallback?.let { callback ->
                connectivityManager?.unregisterNetworkCallback(callback)
            }
        } catch (e: Exception) {
            // Ignore - callback may already be unregistered
        }
        networkCallback = null
    }
    
    private fun launchPairingActivity() {
        val intent = Intent(this, PairingActivity::class.java)
        intent.flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK
        startActivity(intent)
        finish()
    }
    
    private fun showResetDialog() {
        val currentScreenId = screenId // Capture for dialog message
        AlertDialog.Builder(this)
            .setTitle("Reset Screen Pairing")
            .setMessage("This will unpair this TV from Screen ID: $currentScreenId\n\nYou will need to enter a new Screen ID to continue.")
            .setPositiveButton("Reset") { _, _ ->
                clearAndLaunchPairing()
            }
            .setNegativeButton("Cancel", null)
            .show()
    }
    
    private fun clearAndLaunchPairing() {
        // Clear screenId immediately to prevent any pending callbacks from using it
        screenId = ""
        ScreenPreferences.clearScreenId(this)
        launchPairingActivity()
    }

    // Handle long press on BACK for reset
    override fun onKeyDown(keyCode: Int, event: KeyEvent?): Boolean {
        if (keyCode == KeyEvent.KEYCODE_BACK) {
            if (backPressStartTime == 0L) {
                backPressStartTime = System.currentTimeMillis()
            }
            return true
        }
        return super.onKeyDown(keyCode, event)
    }
    
    override fun onKeyUp(keyCode: Int, event: KeyEvent?): Boolean {
        if (keyCode == KeyEvent.KEYCODE_BACK) {
            val pressDuration = System.currentTimeMillis() - backPressStartTime
            backPressStartTime = 0L
            
            if (pressDuration >= longPressThreshold) {
                showResetDialog()
            }
            return true
        }
        return super.onKeyUp(keyCode, event)
    }

    override fun onResume() {
        super.onResume()
        if (screenId.isEmpty()) return
        setupFullscreen()
        webView?.onResume()
    }

    override fun onPause() {
        super.onPause()
        webView?.onPause()
    }

    override fun onDestroy() {
        isActivityDestroyed = true
        screenId = "" // Clear immediately to prevent stale usage
        handler.removeCallbacksAndMessages(null)
        unregisterNetworkCallback()
        releaseWakeLock()
        webView?.destroy()
        webView = null
        super.onDestroy()
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) {
            setupFullscreen()
        }
    }
}
