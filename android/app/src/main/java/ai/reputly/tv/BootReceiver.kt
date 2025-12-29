package ai.reputly.tv

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.util.Log
import ai.reputly.tv.data.DeviceLogger
import ai.reputly.tv.sync.MediaSyncWorker

/**
 * BootReceiver - Launches the app automatically when device boots
 * 
 * Features:
 * - Listens for BOOT_COMPLETED and related intents
 * - Starts KioskWatchdogService for app recovery
 * - Launches OfflinePlayerActivity for offline-first playback
 * - Triggers initial media sync after boot
 * - Supports Fire TV, Android TV, and standard Android devices
 * 
 * Note: Only auto-starts if the device is already paired (has Screen ID).
 * Unpaired devices will not auto-start to avoid Fire TV parental control issues.
 */
class BootReceiver : BroadcastReceiver() {
    
    companion object {
        private const val TAG = "BootReceiver"
        // Auto-start is enabled for kiosk/signage use
        private const val AUTO_START_ENABLED = true
        private const val LAUNCH_DELAY_MS = 2000L
    }
    
    override fun onReceive(context: Context, intent: Intent) {
        val action = intent.action
        Log.d(TAG, "BootReceiver triggered with action: $action")
        
        if (!AUTO_START_ENABLED) {
            Log.d(TAG, "Auto-start disabled")
            return
        }
        
        if (action == Intent.ACTION_BOOT_COMPLETED ||
            action == "android.intent.action.QUICKBOOT_POWERON" ||
            action == "android.intent.action.REBOOT") {
            
            Log.d(TAG, "Device boot detected, checking pairing status...")
            
            // Only auto-start if device is already paired
            val hasScreenId = ScreenPreferences.hasScreenId(context)
            if (!hasScreenId) {
                Log.d(TAG, "Device not paired, skipping auto-start to avoid Fire TV PIN prompt")
                return
            }
            
            Log.d(TAG, "Device is paired, starting Reputly TV")
            
            // Log boot event
            val deviceLogger = DeviceLogger.getInstance(context)
            deviceLogger.logDeviceBootDetected()
            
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
            
            // Trigger media sync on boot
            try {
                MediaSyncWorker.enqueueOneTimeSync(context)
                MediaSyncWorker.enqueuePeriodicSync(context)
                Log.d(TAG, "Media sync scheduled")
            } catch (e: Exception) {
                Log.e(TAG, "Failed to schedule media sync: ${e.message}")
            }
            
            // Delay before launching activity (allows system to settle)
            android.os.Handler(android.os.Looper.getMainLooper()).postDelayed({
                launchApp(context)
            }, LAUNCH_DELAY_MS)
        }
    }
    
    private fun launchApp(context: Context) {
        try {
            // Launch OfflinePlayerActivity for offline-first playback
            val launchIntent = Intent(context, OfflinePlayerActivity::class.java).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP)
                addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP)
            }
            
            context.startActivity(launchIntent)
            Log.d(TAG, "OfflinePlayerActivity launched successfully after boot")
        } catch (e: Exception) {
            Log.e(TAG, "Failed to launch app: ${e.message}")
            
            // Fallback to PairingActivity if OfflinePlayer fails
            try {
                val fallbackIntent = Intent(context, PairingActivity::class.java).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP)
                }
                context.startActivity(fallbackIntent)
                Log.d(TAG, "Fallback to PairingActivity")
            } catch (e2: Exception) {
                Log.e(TAG, "Fallback launch also failed: ${e2.message}")
            }
        }
    }
}
