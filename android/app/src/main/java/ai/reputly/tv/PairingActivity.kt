package ai.reputly.tv

import android.content.Intent
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.text.InputType
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.view.inputmethod.EditorInfo
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

class PairingActivity : AppCompatActivity() {

    private lateinit var screenIdInput: EditText
    private lateinit var submitButton: Button
    private lateinit var errorText: TextView
    private lateinit var progressBar: ProgressBar
    private lateinit var statusText: TextView
    
    private val handler = Handler(Looper.getMainLooper())

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        
        // Check if already paired
        if (ScreenPreferences.hasScreenId(this)) {
            launchPlayerActivity()
            return
        }
        
        // Keep screen on
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        
        // Setup fullscreen
        setupFullscreen()
        
        // Create UI programmatically
        createPairingUI()
    }
    
    private fun createPairingUI() {
        val mainLayout = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setBackgroundColor(Color.parseColor("#0a0a0a"))
            setPadding(80, 80, 80, 80)
        }
        
        // Logo/Title
        val titleText = TextView(this).apply {
            text = "Reputly TV"
            textSize = 48f
            setTextColor(Color.parseColor("#00C46B"))
            gravity = Gravity.CENTER
            typeface = android.graphics.Typeface.create("sans-serif-medium", android.graphics.Typeface.BOLD)
        }
        mainLayout.addView(titleText, LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        ).apply { 
            bottomMargin = 60
            gravity = Gravity.CENTER
        })
        
        // Subtitle
        val subtitleText = TextView(this).apply {
            text = "Link this screen"
            textSize = 28f
            setTextColor(Color.WHITE)
            gravity = Gravity.CENTER
        }
        mainLayout.addView(subtitleText, LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        ).apply { 
            bottomMargin = 20
            gravity = Gravity.CENTER
        })
        
        // Instructions
        val instructionText = TextView(this).apply {
            text = "Enter your Screen ID using the remote"
            textSize = 18f
            setTextColor(Color.parseColor("#888888"))
            gravity = Gravity.CENTER
        }
        mainLayout.addView(instructionText, LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        ).apply { 
            bottomMargin = 60
            gravity = Gravity.CENTER
        })
        
        // Screen ID Input
        screenIdInput = EditText(this).apply {
            hint = "Screen ID (e.g. abc123)"
            textSize = 24f
            setTextColor(Color.WHITE)
            setHintTextColor(Color.parseColor("#666666"))
            setBackgroundColor(Color.parseColor("#1a1a2e"))
            setPadding(40, 30, 40, 30)
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS
            imeOptions = EditorInfo.IME_ACTION_DONE
            gravity = Gravity.CENTER
            isFocusable = true
            isFocusableInTouchMode = true
            
            // Handle Enter key
            setOnEditorActionListener { _, actionId, _ ->
                if (actionId == EditorInfo.IME_ACTION_DONE) {
                    validateAndPair()
                    true
                } else {
                    false
                }
            }
        }
        mainLayout.addView(screenIdInput, LinearLayout.LayoutParams(
            600,
            ViewGroup.LayoutParams.WRAP_CONTENT
        ).apply { 
            bottomMargin = 40
            gravity = Gravity.CENTER
        })
        
        // Submit Button
        submitButton = Button(this).apply {
            text = "Connect"
            textSize = 20f
            setTextColor(Color.WHITE)
            setBackgroundColor(Color.parseColor("#00C46B"))
            setPadding(60, 30, 60, 30)
            isFocusable = true
            isFocusableInTouchMode = true
            
            setOnClickListener {
                validateAndPair()
            }
        }
        mainLayout.addView(submitButton, LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        ).apply { 
            bottomMargin = 40
            gravity = Gravity.CENTER
        })
        
        // Progress Bar
        progressBar = ProgressBar(this).apply {
            visibility = View.GONE
        }
        mainLayout.addView(progressBar, LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        ).apply { 
            bottomMargin = 20
            gravity = Gravity.CENTER
        })
        
        // Status Text
        statusText = TextView(this).apply {
            text = ""
            textSize = 16f
            setTextColor(Color.parseColor("#888888"))
            gravity = Gravity.CENTER
            visibility = View.GONE
        }
        mainLayout.addView(statusText, LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        ).apply { 
            bottomMargin = 20
            gravity = Gravity.CENTER
        })
        
        // Error Text
        errorText = TextView(this).apply {
            text = ""
            textSize = 18f
            setTextColor(Color.parseColor("#ef4444"))
            gravity = Gravity.CENTER
            visibility = View.GONE
        }
        mainLayout.addView(errorText, LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        ).apply { 
            gravity = Gravity.CENTER
        })
        
        setContentView(mainLayout)
        
        // Focus on input
        handler.postDelayed({
            screenIdInput.requestFocus()
        }, 500)
    }
    
    private fun validateAndPair() {
        val screenId = screenIdInput.text.toString().trim()
        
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
                    setLoading(false)
                    
                    if (responseCode == 200) {
                        // Valid screen ID
                        ScreenPreferences.setScreenId(this@PairingActivity, screenId)
                        launchPlayerActivity()
                    } else if (responseCode == 404) {
                        showError("Screen not found. Check your Screen ID.")
                    } else {
                        showError("Connection error. Please try again.")
                    }
                }
            } catch (e: Exception) {
                handler.post {
                    setLoading(false)
                    showError("Network error. Check your connection.")
                }
            }
        }
    }
    
    private fun setLoading(loading: Boolean) {
        progressBar.visibility = if (loading) View.VISIBLE else View.GONE
        submitButton.isEnabled = !loading
        screenIdInput.isEnabled = !loading
    }
    
    private fun showStatus(message: String) {
        statusText.text = message
        statusText.visibility = View.VISIBLE
    }
    
    private fun hideStatus() {
        statusText.visibility = View.GONE
    }
    
    private fun showError(message: String) {
        errorText.text = message
        errorText.visibility = View.VISIBLE
        hideStatus()
    }
    
    private fun hideError() {
        errorText.visibility = View.GONE
    }
    
    private fun launchPlayerActivity() {
        val intent = Intent(this, PlayerActivity::class.java)
        intent.flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK
        startActivity(intent)
        finish()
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
    
    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) {
            setupFullscreen()
        }
    }
    
    // Handle DPAD navigation
    override fun onKeyDown(keyCode: Int, event: KeyEvent?): Boolean {
        when (keyCode) {
            KeyEvent.KEYCODE_DPAD_CENTER,
            KeyEvent.KEYCODE_ENTER -> {
                if (submitButton.isFocused) {
                    validateAndPair()
                    return true
                }
            }
        }
        return super.onKeyDown(keyCode, event)
    }
}
