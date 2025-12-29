package ai.reputly.tv.sync

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.net.wifi.WifiManager
import android.util.Log
import ai.reputly.tv.BuildConfig
import ai.reputly.tv.data.DeviceLogger

class NetworkConnectivityMonitor(private val context: Context) {
    
    companion object {
        private const val TAG = "NetworkMonitor"
    }
    
    private var connectivityManager: ConnectivityManager? = null
    private var networkCallback: ConnectivityManager.NetworkCallback? = null
    private var wasOffline = true
    private var isRegistered = false
    private val deviceLogger = DeviceLogger.getInstance(context)
    
    fun start() {
        if (isRegistered) {
            Log.d(TAG, "Already registered, skipping")
            return
        }
        
        try {
            connectivityManager = context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
            
            wasOffline = !isCurrentlyOnline()
            Log.d(TAG, "Initial network state: ${if (wasOffline) "OFFLINE" else "ONLINE"}")
            
            networkCallback = object : ConnectivityManager.NetworkCallback() {
                override fun onAvailable(network: Network) {
                    Log.d(TAG, "Network became available")
                    handleNetworkChange(true)
                }
                
                override fun onLost(network: Network) {
                    Log.d(TAG, "Network lost")
                    handleNetworkChange(false)
                }
                
                override fun onCapabilitiesChanged(
                    network: Network,
                    networkCapabilities: NetworkCapabilities
                ) {
                    val hasInternet = networkCapabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
                    val isValidated = networkCapabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
                    
                    if (hasInternet && isValidated) {
                        Log.d(TAG, "Network validated with internet capability")
                        handleNetworkChange(true)
                    }
                }
            }
            
            val networkRequest = NetworkRequest.Builder()
                .addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
                .build()
            
            connectivityManager?.registerNetworkCallback(networkRequest, networkCallback!!)
            isRegistered = true
            Log.d(TAG, "Network callback registered")
            
        } catch (e: Exception) {
            Log.e(TAG, "Failed to register network callback: ${e.message}", e)
        }
    }
    
    fun stop() {
        try {
            if (isRegistered && networkCallback != null) {
                connectivityManager?.unregisterNetworkCallback(networkCallback!!)
                isRegistered = false
                Log.d(TAG, "Network callback unregistered")
            }
        } catch (e: Exception) {
            Log.e(TAG, "Failed to unregister network callback: ${e.message}", e)
        }
        
        networkCallback = null
        connectivityManager = null
    }
    
    private fun handleNetworkChange(isOnline: Boolean) {
        val networkType = getNetworkType()
        deviceLogger.logNetworkStatusChanged(isOnline, networkType)
        
        if (isOnline) {
            val ssid = getWifiSsid()
            deviceLogger.logWifiConnected(ssid)
        } else {
            deviceLogger.logWifiDisconnected()
        }
        
        if (wasOffline && isOnline) {
            if (BuildConfig.DEBUG) Log.d(TAG, "Network changed: OFFLINE -> ONLINE, triggering sync")
            MediaSyncWorker.enqueueOneTimeSync(context)
        }
        wasOffline = !isOnline
    }
    
    private fun getNetworkType(): String {
        return try {
            val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
            val network = cm.activeNetwork ?: return "unknown"
            val capabilities = cm.getNetworkCapabilities(network) ?: return "unknown"
            
            when {
                capabilities.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> "wifi"
                capabilities.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> "cellular"
                capabilities.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) -> "ethernet"
                else -> "unknown"
            }
        } catch (e: Exception) {
            "unknown"
        }
    }
    
    private fun getWifiSsid(): String? {
        return try {
            val wifiManager = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
            val wifiInfo = wifiManager.connectionInfo
            wifiInfo?.ssid?.replace("\"", "")
        } catch (e: Exception) {
            null
        }
    }
    
    private fun isCurrentlyOnline(): Boolean {
        return try {
            val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
            val network = cm.activeNetwork ?: return false
            val capabilities = cm.getNetworkCapabilities(network) ?: return false
            
            capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) &&
                capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
        } catch (e: Exception) {
            Log.e(TAG, "Error checking network state: ${e.message}")
            false
        }
    }
    
    fun isOnline(): Boolean = isCurrentlyOnline()
}
