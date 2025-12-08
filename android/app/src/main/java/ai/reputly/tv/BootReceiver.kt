package ai.reputly.tv

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class BootReceiver : BroadcastReceiver() {
    
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == Intent.ACTION_BOOT_COMPLETED ||
            intent.action == "android.intent.action.QUICKBOOT_POWERON" ||
            intent.action == "android.intent.action.REBOOT") {
            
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
            context.startActivity(launchIntent)
        }
    }
}
