package ai.reputly.tv

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.util.Log
import android.view.KeyEvent
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast
import ai.reputly.tv.sync.DeviceSyncRepository
import ai.reputly.tv.sync.MediaSyncWorker
import ai.reputly.tv.sync.PairingStatusResponse
import ai.reputly.tv.sync.ScreenInfo
import ai.reputly.tv.data.AppDatabase
import ai.reputly.tv.data.SyncMetadata
import kotlinx.coroutines.*

class PairingActivity : Activity() {

    companion object {
        private const val TAG = "ExibitTv"
        private const val PAIRING_POLL_INTERVAL = 5000L
        private const val SYNC_CHECK_INTERVAL = 2000L
        private const val MAX_SYNC_WAIT_TIME = 120000L
    }

    private var currentStep = 1
    
    private lateinit var step1Welcome: LinearLayout
    private lateinit var step2Pairing: LinearLayout
    private lateinit var step3Network: LinearLayout
    private lateinit var step4Syncing: LinearLayout
    private lateinit var step5Finish: LinearLayout
    
    private lateinit var startSetupButton: Button
    private lateinit var pairingCode: TextView
    private lateinit var pairingProgress: ProgressBar
    private lateinit var pairingStatus: TextView
    private lateinit var retryPairingButton: Button
    private lateinit var networkIcon: TextView
    private lateinit var networkStatus: TextView
    private lateinit var networkContinueButton: Button
    private lateinit var syncingStatus: TextView
    private lateinit var syncingCount: TextView
    private lateinit var finishScreenName: TextView
    private lateinit var startPlaybackButton: Button
    private lateinit var errorText: TextView
    
    private val handler = Handler(Looper.getMainLooper())
    private val scope = CoroutineScope(Dispatchers.Main + SupervisorJob())
    
    private lateinit var syncRepository: DeviceSyncRepository
    private lateinit var db: AppDatabase
    
    private var updateChecker: UpdateChecker? = null
    private var versionTracker: VersionTracker? = null
    
    private var currentPairingCode: String? = null
    private var pairedScreen: ScreenInfo? = null
    private var isPairingPolling = false
    private var syncStartTime: Long = 0
    private var pairingStartTime: Long = 0
    private val PAIRING_TIMEOUT_MESSAGE_DELAY = 15000L

    override fun onCreate(savedInstanceState: Bundle?) {
        try {
            super.onCreate(savedInstanceState)
            
            Log.d(TAG, "PairingActivity onCreate started - 5 Step Wizard")
            
            setContentView(R.layout.activity_pairing)
            
            Log.d(TAG, "Layout inflated successfully")
            
            syncRepository = DeviceSyncRepository(this)
            db = AppDatabase.getInstance(this)
            
            if (ScreenPreferences.hasScreenId(this)) {
                Log.d(TAG, "Already paired, launching PlayerActivity")
                launchPlayerActivity()
                return
            }
            
            try {
                window?.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                window?.clearFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED)
                window?.clearFlags(WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON)
            } catch (e: Exception) {
                Log.e(TAG, "Error setting window flags: ${e.message}")
            }
            
            handler.postDelayed({
                if (!isFinishing) {
                    setupFullscreen()
                }
            }, 1500)
            
            bindViews()
            setupListeners()
            
            versionTracker = VersionTracker(this)
            versionTracker?.trackLaunch()
            
            updateChecker = UpdateChecker(this)
            updateChecker?.checkForUpdates()
            
            showStep(1)
            
            handler.postDelayed({
                try {
                    startSetupButton.requestFocus()
                } catch (e: Exception) {
                    Log.e(TAG, "Error requesting focus: ${e.message}")
                }
            }, 300)
            
        } catch (e: Exception) {
            Log.e(TAG, "Exception in onCreate: ${e.message}", e)
        }
    }
    
    private fun bindViews() {
        try {
            step1Welcome = findViewById(R.id.step1Welcome)
            step2Pairing = findViewById(R.id.step2Pairing)
            step3Network = findViewById(R.id.step3Network)
            step4Syncing = findViewById(R.id.step4Syncing)
            step5Finish = findViewById(R.id.step5Finish)
            
            startSetupButton = findViewById(R.id.startSetupButton)
            pairingCode = findViewById(R.id.pairingCode)
            pairingProgress = findViewById(R.id.pairingProgress)
            pairingStatus = findViewById(R.id.pairingStatus)
            retryPairingButton = findViewById(R.id.retryPairingButton)
            networkIcon = findViewById(R.id.networkIcon)
            networkStatus = findViewById(R.id.networkStatus)
            networkContinueButton = findViewById(R.id.networkContinueButton)
            syncingStatus = findViewById(R.id.syncingStatus)
            syncingCount = findViewById(R.id.syncingCount)
            finishScreenName = findViewById(R.id.finishScreenName)
            startPlaybackButton = findViewById(R.id.startPlaybackButton)
            errorText = findViewById(R.id.errorText)
        } catch (e: Exception) {
            Log.e(TAG, "Error binding views: ${e.message}")
        }
    }
    
    private fun setupListeners() {
        try {
            startSetupButton.setOnClickListener {
                goToStep(2)
            }
            
            retryPairingButton.setOnClickListener {
                requestNewPairingCode()
            }
            
            networkContinueButton.setOnClickListener {
                goToStep(4)
            }
            
            startPlaybackButton.setOnClickListener {
                launchPlayerActivity()
            }
        } catch (e: Exception) {
            Log.e(TAG, "Error setting up listeners: ${e.message}")
        }
    }
    
    private fun showStep(step: Int) {
        currentStep = step
        Log.d(TAG, "Showing step: $step")
        
        step1Welcome.visibility = if (step == 1) View.VISIBLE else View.GONE
        step2Pairing.visibility = if (step == 2) View.VISIBLE else View.GONE
        step3Network.visibility = if (step == 3) View.VISIBLE else View.GONE
        step4Syncing.visibility = if (step == 4) View.VISIBLE else View.GONE
        step5Finish.visibility = if (step == 5) View.VISIBLE else View.GONE
        
        hideError()
    }
    
    private fun goToStep(step: Int) {
        when (step) {
            2 -> {
                showStep(2)
                requestNewPairingCode()
            }
            3 -> {
                showStep(3)
                checkNetworkStatus()
                networkContinueButton.requestFocus()
            }
            4 -> {
                showStep(4)
                startSyncing()
            }
            5 -> {
                showStep(5)
                displayFinishScreen()
                startPlaybackButton.requestFocus()
                handler.postDelayed({
                    if (!isFinishing) {
                        Log.d(TAG, "Auto-launching player after setup complete")
                        launchPlayerActivity()
                    }
                }, 3000)
            }
            else -> showStep(step)
        }
    }
    
    private fun requestNewPairingCode() {
        Log.d(TAG, "Requesting new pairing code")
        
        pairingCode.text = "------"
        pairingStatus.text = "Generating code..."
        pairingProgress.visibility = View.VISIBLE
        retryPairingButton.visibility = View.GONE
        hideError()
        
        val deviceId = getReputlyDeviceId()
        val deviceModel = "${Build.MANUFACTURER} ${Build.MODEL}"
        
        scope.launch {
            try {
                val result = syncRepository.requestPairingCode(deviceId, deviceModel)
                
                if (result.isSuccess) {
                    val response = result.getOrNull()!!
                    currentPairingCode = response.code
                    
                    pairingCode.text = formatPairingCode(response.code)
                    pairingStatus.text = "Waiting for pairing..."
                    
                    startPairingPolling()
                } else {
                    Log.e(TAG, "Failed to get pairing code: ${result.exceptionOrNull()?.message}")
                    pairingStatus.text = "Failed to generate code"
                    pairingProgress.visibility = View.GONE
                    retryPairingButton.visibility = View.VISIBLE
                    retryPairingButton.requestFocus()
                    showError("Network error. Check your connection.")
                }
            } catch (e: Exception) {
                Log.e(TAG, "Exception requesting pairing code: ${e.message}")
                pairingStatus.text = "Error generating code"
                pairingProgress.visibility = View.GONE
                retryPairingButton.visibility = View.VISIBLE
                retryPairingButton.requestFocus()
                showError("Connection error. Please retry.")
            }
        }
    }
    
    private fun formatPairingCode(code: String): String {
        return if (code.length == 6) {
            "${code.substring(0, 3)} ${code.substring(3, 6)}"
        } else {
            code
        }
    }
    
    private fun getReputlyDeviceId(): String {
        return try {
            Settings.Secure.getString(contentResolver, Settings.Secure.ANDROID_ID) ?: "unknown-${System.currentTimeMillis()}"
        } catch (e: Exception) {
            "unknown-${System.currentTimeMillis()}"
        }
    }
    
    private fun startPairingPolling() {
        if (isPairingPolling) return
        isPairingPolling = true
        pairingStartTime = System.currentTimeMillis()
        
        Log.d(TAG, "Starting pairing status polling")
        pollPairingStatus()
    }
    
    private fun stopPairingPolling() {
        isPairingPolling = false
        handler.removeCallbacksAndMessages(null)
    }
    
    private fun pollPairingStatus() {
        if (!isPairingPolling || isFinishing) return
        
        val code = currentPairingCode ?: return
        
        scope.launch {
            try {
                val result = syncRepository.checkPairingStatus(code)
                
                if (result.isSuccess) {
                    val response = result.getOrNull()!!
                    handlePairingStatusResponse(response)
                } else {
                    Log.e(TAG, "Pairing status check failed: ${result.exceptionOrNull()?.message}")
                }
                
                if (isPairingPolling && !isFinishing) {
                    handler.postDelayed({ pollPairingStatus() }, PAIRING_POLL_INTERVAL)
                }
            } catch (e: Exception) {
                Log.e(TAG, "Exception checking pairing status: ${e.message}")
                if (isPairingPolling && !isFinishing) {
                    handler.postDelayed({ pollPairingStatus() }, PAIRING_POLL_INTERVAL)
                }
            }
        }
    }
    
    private fun handlePairingStatusResponse(response: PairingStatusResponse) {
        Log.d(TAG, "Pairing status: ${response.status}")
        
        when (response.status) {
            "paired" -> {
                Log.d(TAG, "Device paired successfully!")
                stopPairingPolling()
                
                pairedScreen = response.screen
                val screenToken = response.screen?.token
                
                if (screenToken != null) {
                    ScreenPreferences.setScreenId(this, screenToken)
                    Log.d(TAG, "Screen token saved: $screenToken")
                    
                    pairingProgress.visibility = View.GONE
                    pairingStatus.text = "Paired!"
                    
                    Toast.makeText(this, "Connected to ${response.screen?.name ?: "screen"}", Toast.LENGTH_SHORT).show()
                    
                    handler.postDelayed({
                        goToStep(4)
                    }, 1500)
                } else {
                    Log.e(TAG, "No screen token in pairing response")
                    showError("Pairing incomplete. Please try again.")
                }
            }
            "expired" -> {
                Log.d(TAG, "Pairing code expired")
                stopPairingPolling()
                pairingStatus.text = "Code expired"
                pairingProgress.visibility = View.GONE
                retryPairingButton.visibility = View.VISIBLE
                retryPairingButton.requestFocus()
            }
            "pending" -> {
                Log.d(TAG, "Still waiting for pairing...")
                val elapsedTime = System.currentTimeMillis() - pairingStartTime
                if (elapsedTime > PAIRING_TIMEOUT_MESSAGE_DELAY) {
                    pairingStatus.text = "Still pairing… This usually takes a few seconds.\nPlease keep this screen open."
                }
            }
        }
    }
    
    private fun checkNetworkStatus() {
        val isOnline = isNetworkAvailable()
        
        if (isOnline) {
            networkIcon.text = "✓"
            networkIcon.setTextColor(0xFF00C46B.toInt())
            networkStatus.text = "Connected to internet"
            networkStatus.setTextColor(0xFFFFFFFF.toInt())
        } else {
            networkIcon.text = "⚠"
            networkIcon.setTextColor(0xFFFFA500.toInt())
            networkStatus.text = "Internet unavailable – content will sync when connected"
            networkStatus.setTextColor(0xFFFFFFFF.toInt())
        }
    }
    
    private fun isNetworkAvailable(): Boolean {
        try {
            val connectivityManager = getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
            
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                val network = connectivityManager.activeNetwork ?: return false
                val capabilities = connectivityManager.getNetworkCapabilities(network) ?: return false
                return capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
            } else {
                @Suppress("DEPRECATION")
                val networkInfo = connectivityManager.activeNetworkInfo
                return networkInfo?.isConnected == true
            }
        } catch (e: Exception) {
            Log.e(TAG, "Error checking network: ${e.message}")
            return false
        }
    }
    
    private fun startSyncing() {
        Log.d(TAG, "Starting content sync")
        
        syncingStatus.text = "Syncing content..."
        syncingCount.text = ""
        syncStartTime = System.currentTimeMillis()
        
        MediaSyncWorker.enqueueOneTimeSync(this)
        
        monitorSyncProgress()
    }
    
    private fun monitorSyncProgress() {
        if (isFinishing) return
        
        scope.launch {
            try {
                val syncStatus = withContext(Dispatchers.IO) {
                    db.syncMetadataDao().getValue(SyncMetadata.KEY_SYNC_STATUS)
                }
                val downloadedCount = withContext(Dispatchers.IO) {
                    syncRepository.countDownloadedMedia()
                }
                
                syncingCount.text = if (downloadedCount > 0) "$downloadedCount media items" else ""
                
                when (syncStatus) {
                    SyncMetadata.STATUS_SUCCESS -> {
                        Log.d(TAG, "Sync completed successfully")
                        syncingStatus.text = "Sync complete!"
                        handler.postDelayed({
                            goToStep(5)
                        }, 1000)
                        return@launch
                    }
                    SyncMetadata.STATUS_FAILED -> {
                        Log.e(TAG, "Sync failed")
                        val elapsedTime = System.currentTimeMillis() - syncStartTime
                        if (elapsedTime < MAX_SYNC_WAIT_TIME) {
                            syncingStatus.text = "Retrying sync..."
                            MediaSyncWorker.enqueueOneTimeSync(this@PairingActivity)
                        } else {
                            syncingStatus.text = "Sync issues - continuing anyway"
                            handler.postDelayed({
                                goToStep(5)
                            }, 2000)
                            return@launch
                        }
                    }
                    SyncMetadata.STATUS_SYNCING -> {
                        syncingStatus.text = "Downloading media..."
                    }
                    else -> {
                        syncingStatus.text = "Syncing content..."
                    }
                }
                
                val elapsedTime = System.currentTimeMillis() - syncStartTime
                if (elapsedTime > MAX_SYNC_WAIT_TIME) {
                    Log.d(TAG, "Sync timeout - continuing anyway")
                    syncingStatus.text = "Continuing setup..."
                    handler.postDelayed({
                        goToStep(5)
                    }, 1000)
                    return@launch
                }
                
                handler.postDelayed({ monitorSyncProgress() }, SYNC_CHECK_INTERVAL)
                
            } catch (e: Exception) {
                Log.e(TAG, "Error monitoring sync: ${e.message}")
                handler.postDelayed({ monitorSyncProgress() }, SYNC_CHECK_INTERVAL)
            }
        }
    }
    
    private fun displayFinishScreen() {
        val screenName = pairedScreen?.name ?: "Your Screen"
        finishScreenName.text = screenName
    }
    
    private fun showError(message: String) {
        try {
            errorText.text = message
            errorText.visibility = View.VISIBLE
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
            val intent = Intent(this, OfflinePlayerActivity::class.java)
            intent.flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            
            Log.d(TAG, "Launching OfflinePlayerActivity...")
            startActivity(intent)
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
    
    override fun onKeyDown(keyCode: Int, event: KeyEvent?): Boolean {
        try {
            when (keyCode) {
                KeyEvent.KEYCODE_DPAD_CENTER,
                KeyEvent.KEYCODE_ENTER -> {
                    when (currentStep) {
                        1 -> if (startSetupButton.isFocused) {
                            goToStep(2)
                            return true
                        }
                        2 -> if (retryPairingButton.isFocused && retryPairingButton.visibility == View.VISIBLE) {
                            requestNewPairingCode()
                            return true
                        }
                        3 -> if (networkContinueButton.isFocused) {
                            goToStep(4)
                            return true
                        }
                        5 -> if (startPlaybackButton.isFocused) {
                            launchPlayerActivity()
                            return true
                        }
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
            if (keyCode == KeyEvent.KEYCODE_BACK) {
                when (currentStep) {
                    1 -> {
                        Log.d(TAG, "Back pressed on step 1 - exiting")
                        finish()
                        return true
                    }
                    2 -> {
                        stopPairingPolling()
                        showStep(1)
                        startSetupButton.requestFocus()
                        return true
                    }
                    3, 4, 5 -> {
                        if (ScreenPreferences.hasScreenId(this)) {
                            Log.d(TAG, "Back pressed on step $currentStep with screen ID - launching player")
                            launchPlayerActivity()
                        } else {
                            Log.d(TAG, "Back pressed on step $currentStep without screen ID - restarting setup")
                            stopPairingPolling()
                            showStep(1)
                            startSetupButton.requestFocus()
                        }
                        return true
                    }
                }
            }
        } catch (e: Exception) {
            Log.e(TAG, "Error in onKeyUp: ${e.message}")
        }
        return super.onKeyUp(keyCode, event)
    }
    
    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        when (currentStep) {
            1 -> {
                @Suppress("DEPRECATION")
                super.onBackPressed()
            }
            else -> {
                // Handle back in onKeyUp
            }
        }
    }
    
    override fun onDestroy() {
        try {
            stopPairingPolling()
            scope.cancel()
            updateChecker?.cleanup()
            updateChecker = null
        } catch (e: Exception) {
            Log.e(TAG, "Error in onDestroy: ${e.message}")
        }
        super.onDestroy()
    }
}
