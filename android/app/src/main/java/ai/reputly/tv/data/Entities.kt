package ai.reputly.tv.data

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
    val createdAt: Long = System.currentTimeMillis()
) {
    companion object {
        const val STATUS_PENDING = "pending"
        const val STATUS_DOWNLOADING = "downloading"
        const val STATUS_COMPLETE = "complete"
        const val STATUS_FAILED = "failed"
    }
    
    val isImage: Boolean get() = mimeType.startsWith("image/")
    val isVideo: Boolean get() = mimeType.startsWith("video/")
    val isDownloaded: Boolean get() = downloadStatus == STATUS_COMPLETE && localPath != null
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
    val playlistItem: LocalPlaylistItem,
    val media: LocalMedia
)
