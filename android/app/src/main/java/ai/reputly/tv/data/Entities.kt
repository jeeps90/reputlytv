package ai.reputly.tv.data

import androidx.room.Embedded
import androidx.room.Entity
import androidx.room.ForeignKey
import androidx.room.Index
import androidx.room.PrimaryKey

@Entity(tableName = "screens")
data class LocalScreen(
    @PrimaryKey
    val id: Int,
    val name: String,
    val token: String,
    val organizationId: Int,
    val isActive: Boolean = true,
    val rotation: Int = 0,
    val configVersion: Long = 0,
    val lastSyncAt: Long = 0,
    val createdAt: Long = System.currentTimeMillis()
)

@Entity(
    tableName = "media",
    indices = [Index(value = ["remoteId"], unique = true)]
)
data class LocalMedia(
    @PrimaryKey(autoGenerate = true)
    val id: Long = 0,
    val remoteId: Int,
    val filenameOriginal: String,
    val mimeType: String,
    val sizeBytes: Long,
    val checksum: String? = null,
    val localPath: String? = null,
    val downloadStatus: String = "pending",
    val downloadProgress: Int = 0,
    val lastUsedAt: Long = 0,
    val createdAt: Long = System.currentTimeMillis(),
    val isProtected: Boolean = false,
    val isDefaultAsset: Boolean = false
) {
    companion object {
        const val STATUS_PENDING = "pending"
        const val STATUS_DOWNLOADING = "downloading"
        const val STATUS_COMPLETE = "complete"
        const val STATUS_FAILED = "failed"
        const val DEFAULT_ASSET_REMOTE_ID = -1
    }
    
    val isImage: Boolean get() = mimeType.startsWith("image/")
    val isVideo: Boolean get() = mimeType.startsWith("video/")
    val isDownloaded: Boolean get() = downloadStatus == STATUS_COMPLETE && localPath != null
    val canBeDeleted: Boolean get() = !isProtected && !isDefaultAsset
}

@Entity(
    tableName = "playlist_items",
    foreignKeys = [
        ForeignKey(
            entity = LocalScreen::class,
            parentColumns = ["id"],
            childColumns = ["screenId"],
            onDelete = ForeignKey.CASCADE
        ),
        ForeignKey(
            entity = LocalMedia::class,
            parentColumns = ["id"],
            childColumns = ["mediaLocalId"],
            onDelete = ForeignKey.CASCADE
        )
    ],
    indices = [
        Index(value = ["screenId"]),
        Index(value = ["mediaLocalId"])
    ]
)
data class LocalPlaylistItem(
    @PrimaryKey(autoGenerate = true)
    val id: Long = 0,
    val screenId: Int,
    val mediaLocalId: Long,
    val mediaRemoteId: Int,
    val orderIndex: Int,
    val displayDuration: Int = 10,
    val isScheduled: Boolean = false,
    val scheduleStartTime: String? = null,
    val scheduleEndTime: String? = null,
    val scheduleDays: String? = null
)

@Entity(tableName = "sync_metadata")
data class SyncMetadata(
    @PrimaryKey
    val key: String,
    val value: String,
    val updatedAt: Long = System.currentTimeMillis()
) {
    companion object {
        const val KEY_LAST_SYNC = "last_sync_timestamp"
        const val KEY_SYNC_STATUS = "sync_status"
        const val KEY_CONFIG_VERSION = "config_version"
        const val KEY_SYNC_ERROR = "last_sync_error"
        
        const val STATUS_IDLE = "idle"
        const val STATUS_SYNCING = "syncing"
        const val STATUS_SUCCESS = "success"
        const val STATUS_FAILED = "failed"
    }
}

@Entity(tableName = "schedule_rules")
data class LocalScheduleRule(
    @PrimaryKey(autoGenerate = true)
    val id: Long = 0,
    val screenId: Int,
    val name: String,
    val startTime: String,
    val endTime: String,
    val daysOfWeek: String,
    val isActive: Boolean = true
)

data class PlaylistItemWithMedia(
    @Embedded val playlistItem: LocalPlaylistItem,
    @Embedded(prefix = "media_") val media: LocalMedia
)

@Entity(
    tableName = "playback_errors",
    indices = [Index(value = ["mediaRemoteId"])]
)
data class PlaybackError(
    @PrimaryKey(autoGenerate = true)
    val id: Long = 0,
    val mediaRemoteId: Int,
    val mediaFilename: String,
    val errorType: String,
    val errorMessage: String,
    val timestamp: Long = System.currentTimeMillis(),
    val isReported: Boolean = false
) {
    companion object {
        const val TYPE_EXOPLAYER_ERROR = "exoplayer_error"
        const val TYPE_TIMEOUT = "timeout"
        const val TYPE_FILE_MISSING = "file_missing"
        const val TYPE_DECODE_ERROR = "decode_error"
        const val TYPE_UNSUPPORTED_FORMAT = "unsupported_format"
        const val TYPE_PLAYLIST_FAILED = "playlist_failed"
    }
}

@Entity(tableName = "ota_update_info")
data class OtaUpdateInfo(
    @PrimaryKey
    val id: Int = 1,
    val latestVersion: String,
    val updateUrl: String,
    val isMandatory: Boolean = false,
    val downloadedApkPath: String? = null,
    val downloadStatus: String = STATUS_PENDING,
    val scheduledInstallTime: Long? = null,
    val createdAt: Long = System.currentTimeMillis(),
    val updatedAt: Long = System.currentTimeMillis()
) {
    companion object {
        const val STATUS_PENDING = "pending"
        const val STATUS_DOWNLOADING = "downloading"
        const val STATUS_DOWNLOADED = "downloaded"
        const val STATUS_FAILED = "failed"
        const val STATUS_INSTALLED = "installed"
        const val STATUS_SKIPPED = "skipped"
    }
}

@Entity(
    tableName = "device_logs",
    indices = [
        Index(value = ["timestamp"]),
        Index(value = ["level"]),
        Index(value = ["eventType"]),
        Index(value = ["isSynced"])
    ]
)
data class DeviceLogEvent(
    @PrimaryKey(autoGenerate = true)
    val id: Long = 0,
    val timestamp: Long = System.currentTimeMillis(),
    val level: String = LEVEL_INFO,
    val eventType: String,
    val appVersion: String? = null,
    val deviceModel: String? = null,
    val androidVersion: String? = null,
    val payload: String? = null,
    val isSynced: Boolean = false,
    val createdAt: Long = System.currentTimeMillis()
) {
    companion object {
        const val LEVEL_INFO = "INFO"
        const val LEVEL_WARN = "WARN"
        const val LEVEL_ERROR = "ERROR"
        
        const val EVENT_APP_STARTED = "APP_STARTED"
        const val EVENT_APP_RESUMED = "APP_RESUMED"
        const val EVENT_APP_PAUSED = "APP_PAUSED"
        const val EVENT_APP_STOPPED = "APP_STOPPED"
        const val EVENT_DEVICE_BOOT_DETECTED = "DEVICE_BOOT_DETECTED"
        
        const val EVENT_WIFI_CONNECTED = "WIFI_CONNECTED"
        const val EVENT_WIFI_DISCONNECTED = "WIFI_DISCONNECTED"
        const val EVENT_NETWORK_STATUS_CHANGED = "NETWORK_STATUS_CHANGED"
        
        const val EVENT_PAIRING_STARTED = "PAIRING_STARTED"
        const val EVENT_PAIRING_SUCCESS = "PAIRING_SUCCESS"
        const val EVENT_PAIRING_FAILED = "PAIRING_FAILED"
        
        const val EVENT_PLAYBACK_STARTED = "PLAYBACK_STARTED"
        const val EVENT_PLAYBACK_ITEM_RENDERED = "PLAYBACK_ITEM_RENDERED"
        const val EVENT_PLAYBACK_ADVANCED = "PLAYBACK_ADVANCED"
        const val EVENT_PLAYBACK_STALLED_DETECTED = "PLAYBACK_STALLED_DETECTED"
        const val EVENT_PLAYBACK_RECOVERED = "PLAYBACK_RECOVERED"
        const val EVENT_PLAYBACK_LOOP_COMPLETED = "PLAYBACK_LOOP_COMPLETED"
        
        const val EVENT_PLAYLIST_REFRESH_STARTED = "PLAYLIST_REFRESH_STARTED"
        const val EVENT_PLAYLIST_REFRESH_COMPLETED = "PLAYLIST_REFRESH_COMPLETED"
        const val EVENT_PLAYLIST_UNCHANGED = "PLAYLIST_UNCHANGED"
        
        const val EVENT_SYNC_STARTED = "SYNC_STARTED"
        const val EVENT_SYNC_COMPLETED = "SYNC_COMPLETED"
        const val EVENT_SYNC_FAILED = "SYNC_FAILED"
        
        const val EVENT_OFFLINE_MODE_ACTIVE = "OFFLINE_MODE_ACTIVE"
        const val EVENT_MEDIA_FILE_MISSING = "MEDIA_FILE_MISSING"
        const val EVENT_MEDIA_DECODE_ERROR = "MEDIA_DECODE_ERROR"
        
        const val EVENT_STORAGE_LOW = "STORAGE_LOW"
        const val EVENT_CACHE_CLEARED_DETECTED = "CACHE_CLEARED_DETECTED"
        const val EVENT_FALLBACK_DEFAULT_ASSET_SHOWN = "FALLBACK_DEFAULT_ASSET_SHOWN"
        
        const val EVENT_TOKEN_INVALID = "TOKEN_INVALID"
        const val EVENT_AUTH_FAILED = "AUTH_FAILED"
        const val EVENT_DIAGNOSTICS_UPLOAD = "DIAGNOSTICS_UPLOAD"
        
        const val MAX_LOCAL_LOGS = 500
    }
}

@Entity(tableName = "playback_snapshots")
data class PlaybackSnapshot(
    @PrimaryKey
    val id: Int = 1,
    val currentMediaRemoteId: Int?,
    val currentMediaFilename: String?,
    val playlistSize: Int,
    val currentIndex: Int,
    val loopCount: Int,
    val playbackMode: String,
    val isOfflineMode: Boolean,
    val lastAdvanceAt: Long,
    val stallCount: Int = 0,
    val updatedAt: Long = System.currentTimeMillis()
) {
    companion object {
        const val MODE_NORMAL = "normal"
        const val MODE_FALLBACK = "fallback"
    }
}
