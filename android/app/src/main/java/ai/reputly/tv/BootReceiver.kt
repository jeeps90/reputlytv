package ai.reputly.tv

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.util.Log

/**
 * BootReceiver - Launches the app automatically when device boots
 * 
 * FIRE TV SAFE: This receiver is DISABLED in AndroidManifest.xml
 * Fire TV triggers parental control PIN when apps auto-start on boot.
 * 
 * The receiver is kept as a no-op to prevent crashes if accidentally re-enabled.
 * To enable auto-start, user must explicitly approve the app first.
 * 
 * Original features (disabled):
 * - Listens for BOOT_COMPLETED and related intents
 * - Starts KioskWatchdogService for app recovery
 * - Launches appropriate activity based on pairing state
 * - Supports Fire TV, Android TV, and standard Android devices
 */
class BootReceiver : BroadcastReceiver() {
    
    companion object {
        private const val TAG = "BootReceiver"
        // Set to false to disable auto-start (Fire TV safe mode)
        private const val AUTO_START_ENABLED = false
    }
    
    override fun onReceive(context: Context, intent: Intent) {
        val action = intent.action
        Log.d(TAG, "BootReceiver triggered with action: $action")
        
        // FIRE TV SAFE: Don't auto-start to avoid parental control PIN
        if (!AUTO_START_ENABLED) {
            Log.d(TAG, "Auto-start disabled for Fire TV compatibility")
            return
        }
        
        if (action == Intent.ACTION_BOOT_COMPLETED ||
            action == "android.intent.action.QUICKBOOT_POWERON" ||
            action == "android.intent.action.REBOOT" ||
            action == Intent.ACTION_SCREEN_ON ||
            action == Intent.ACTION_USER_PRESENT) {
            
            // Enable kiosk mode
            KioskWatchdogService.isKioskModeEnabled = true
            
            // Start the watchdog service first
            try {
                val serviceIntent = Intent(context, KioskWatchdogService::class.java)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    context.startForegroundService(serviceIntent)
                } else {
                    context.startService(serviceIntent)
                }
                Log.d(TAG, "Watchdog service started")
            } catch (e: Exception) {
                Log.e(TAG, "Failed to start watchdog service: ${e.message}")
            }
            
            // Small delay before launching activity (allows system to settle)
            android.os.Handler(android.os.Looper.getMainLooper()).postDelayed({
                launchApp(context)
            }, 1000)
        }
    }
    
    private fun launchApp(context: Context) {
        try {
            // Check if we have a stored Screen ID
            val hasScreenId = ScreenPreferences.hasScreenId(context)
            
            // Launch appropriate activity based on pairing status
            val launchIntent = if (hasScreenId) {
                Intent(context, PlayerActivity::class.java)
            } else {
                Intent(context, PairingActivity::class.java)
            }
            
            launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            launchIntent.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP)
            launchIntent.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP)
            context.startActivity(launchIntent)
            
            Log.d(TAG, "App launched successfully, hasScreenId: $hasScreenId")
        } catch (e: Exception) {
            Log.e(TAG, "Failed to launch app: ${e.message}")
        }
    }
}
