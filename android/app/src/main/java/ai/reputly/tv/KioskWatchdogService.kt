package ai.reputly.tv

import android.app.ActivityManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.util.Log

/**
 * KioskWatchdogService - Foreground service that monitors the app and relaunches it if killed
 * 
 * Features:
 * - Runs as foreground service to prevent Android from killing it
 * - Checks every 5 seconds if the app is in foreground
 * - Relaunches PlayerActivity or PairingActivity if app loses focus
 * - Survives app crashes and reboots (when started by BootReceiver)
 */
class KioskWatchdogService : Service() {

    companion object {
        private const val TAG = "KioskWatchdog"
        private const val CHANNEL_ID = "reputly_kiosk_channel"
        private const val NOTIFICATION_ID = 1001
        private const val CHECK_INTERVAL = 5000L // 5 seconds
        
        // Control flag - can be disabled for admin exit
        @Volatile
        var isKioskModeEnabled = true
    }

    private val handler = Handler(Looper.getMainLooper())
    private var isRunning = false

    private var consecutiveRelaunchAttempts = 0
    private val MAX_RELAUNCH_ATTEMPTS = 3

    private val watchdogRunnable = object : Runnable {
        override fun run() {
            if (!isRunning || !isKioskModeEnabled) {
                Log.d(TAG, "Watchdog stopped: running=$isRunning, kioskEnabled=$isKioskModeEnabled")
                return
            }

            try {
                val inForeground = isAppInForeground()
                Log.d(TAG, "Watchdog check: inForeground=$inForeground")
                
                if (!inForeground) {
                    consecutiveRelaunchAttempts++
                    Log.d(TAG, "App not in foreground, relaunch attempt #$consecutiveRelaunchAttempts")
                    
                    if (consecutiveRelaunchAttempts <= MAX_RELAUNCH_ATTEMPTS) {
                        relaunchApp()
                    } else {
                        // Reset counter after max attempts to try again later
                        Log.w(TAG, "Max relaunch attempts reached, resetting counter")
                        consecutiveRelaunchAttempts = 0
                    }
                } else {
                    // App is in foreground, reset counter
                    consecutiveRelaunchAttempts = 0
                }
            } catch (e: Exception) {
                Log.e(TAG, "Watchdog check failed: ${e.message}")
            }

            // Schedule next check
            if (isRunning && isKioskModeEnabled) {
                handler.postDelayed(this, CHECK_INTERVAL)
            }
        }
    }

    override fun onCreate() {
        super.onCreate()
        Log.d(TAG, "KioskWatchdogService onCreate")
        createNotificationChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        Log.d(TAG, "KioskWatchdogService onStartCommand")
        
        // Start as foreground service
        startForeground(NOTIFICATION_ID, createNotification())
        
        // Start watchdog loop
        if (!isRunning) {
            isRunning = true
            handler.postDelayed(watchdogRunnable, CHECK_INTERVAL)
        }

        // Return sticky so service restarts if killed
        return START_STICKY
    }

    override fun onBind(intent: Intent?): IBinder? {
        return null
    }

    override fun onDestroy() {
        Log.d(TAG, "KioskWatchdogService onDestroy")
        isRunning = false
        handler.removeCallbacks(watchdogRunnable)
        super.onDestroy()
        
        // Restart service if kiosk mode is still enabled
        if (isKioskModeEnabled) {
            Log.d(TAG, "Service destroyed but kiosk mode enabled, scheduling restart...")
            val restartIntent = Intent(applicationContext, KioskWatchdogService::class.java)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                startForegroundService(restartIntent)
            } else {
                startService(restartIntent)
            }
        }
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Reputly TV Player",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Keeps the digital signage player running"
                setShowBadge(false)
            }
            
            val notificationManager = getSystemService(NotificationManager::class.java)
            notificationManager?.createNotificationChannel(channel)
        }
    }

    private fun createNotification(): Notification {
        val intent = Intent(this, PlayerActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        
        val pendingIntent = PendingIntent.getActivity(
            this, 0, intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Notification.Builder(this, CHANNEL_ID)
                .setContentTitle("Reputly TV")
                .setContentText("Digital signage player active")
                .setSmallIcon(R.drawable.ic_launcher_foreground)
                .setContentIntent(pendingIntent)
                .setOngoing(true)
                .build()
        } else {
            @Suppress("DEPRECATION")
            Notification.Builder(this)
                .setContentTitle("Reputly TV")
                .setContentText("Digital signage player active")
                .setSmallIcon(R.drawable.ic_launcher_foreground)
                .setContentIntent(pendingIntent)
                .setOngoing(true)
                .build()
        }
    }

    private fun isAppInForeground(): Boolean {
        val activityManager = getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
        val appProcesses = activityManager.runningAppProcesses ?: return false
        
        for (appProcess in appProcesses) {
            if (appProcess.processName == packageName) {
                return appProcess.importance == ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND
            }
        }
        return false
    }

    private fun relaunchApp() {
        try {
            // Check if we have a screen ID to determine which activity to launch
            val screenId = ScreenPreferences.getScreenId(this)
            
            val intent = if (screenId.isNullOrEmpty()) {
                Intent(this, PairingActivity::class.java)
            } else {
                Intent(this, PlayerActivity::class.java)
            }
            
            intent.flags = Intent.FLAG_ACTIVITY_NEW_TASK or 
                          Intent.FLAG_ACTIVITY_CLEAR_TOP or 
                          Intent.FLAG_ACTIVITY_SINGLE_TOP
            
            startActivity(intent)
            Log.d(TAG, "App relaunched successfully")
        } catch (e: Exception) {
            Log.e(TAG, "Failed to relaunch app: ${e.message}")
        }
    }
}
