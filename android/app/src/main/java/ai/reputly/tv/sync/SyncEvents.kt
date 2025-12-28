package ai.reputly.tv.sync

import android.util.Log
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.asSharedFlow

/**
 * Singleton event bus for sync completion notifications.
 * Allows MediaSyncWorker to notify OfflinePlayerActivity when sync completes,
 * so the player can reload its playlist from the database.
 */
object SyncEvents {
    private const val TAG = "SyncEvents"
    
    private val _syncCompleted = MutableSharedFlow<SyncCompletedEvent>(
        replay = 0,
        extraBufferCapacity = 1
    )
    
    val syncCompleted = _syncCompleted.asSharedFlow()
    
    fun notifySyncCompleted(mediaDownloaded: Int = 0, mediaDeleted: Int = 0) {
        val event = SyncCompletedEvent(
            timestamp = System.currentTimeMillis(),
            mediaDownloaded = mediaDownloaded,
            mediaDeleted = mediaDeleted
        )
        Log.d(TAG, "Emitting sync completed event: downloaded=$mediaDownloaded, deleted=$mediaDeleted")
        _syncCompleted.tryEmit(event)
    }
}

data class SyncCompletedEvent(
    val timestamp: Long,
    val mediaDownloaded: Int,
    val mediaDeleted: Int
)
