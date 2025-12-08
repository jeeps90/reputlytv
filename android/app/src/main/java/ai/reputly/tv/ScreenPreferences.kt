package ai.reputly.tv

import android.content.Context
import android.content.SharedPreferences

object ScreenPreferences {
    private const val PREFS_NAME = "reputly_tv_prefs"
    private const val KEY_SCREEN_ID = "reputly_screen_id"
    
    private fun getPrefs(context: Context): SharedPreferences {
        return context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    }
    
    fun getScreenId(context: Context): String? {
        return getPrefs(context).getString(KEY_SCREEN_ID, null)
    }
    
    fun setScreenId(context: Context, screenId: String) {
        getPrefs(context).edit().putString(KEY_SCREEN_ID, screenId).apply()
    }
    
    fun clearScreenId(context: Context) {
        getPrefs(context).edit().remove(KEY_SCREEN_ID).apply()
    }
    
    fun hasScreenId(context: Context): Boolean {
        return !getScreenId(context).isNullOrEmpty()
    }
}
