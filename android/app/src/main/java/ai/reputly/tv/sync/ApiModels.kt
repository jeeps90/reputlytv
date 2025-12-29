package ai.reputly.tv.sync

import com.google.gson.annotations.SerializedName

data class DeviceSyncResponse(
    val success: Boolean,
    val screen: ScreenConfig?,
    val playlist: List<PlaylistMediaItem>,
    val scheduleRules: List<ScheduleRuleItem>,
    val configVersion: Long,
    val serverTime: Long,
    val cleanupInstructions: CleanupInstructions?,
    val latestAppVersion: String? = null,
    val updateUrl: String? = null,
    val updateMandatory: Boolean = false,
    val uploadDiagnostics: Boolean? = null
)

data class ScreenConfig(
    val id: Int,
    val name: String,
    val token: String,
    val organizationId: Int,
    val isActive: Boolean,
    val rotation: Int
)

data class PlaylistMediaItem(
    val mediaId: Int,
    val filenameOriginal: String,
    val mimeType: String,
    val sizeBytes: Long,
    val checksum: String?,
    val downloadUrl: String,
    val orderIndex: Int,
    val displayDuration: Int,
    val isScheduled: Boolean,
    val scheduleStartTime: String?,
    val scheduleEndTime: String?,
    val scheduleDays: String?
)

data class ScheduleRuleItem(
    val id: Int,
    val name: String,
    val startTime: String,
    val endTime: String,
    val daysOfWeek: List<Int>,
    val isActive: Boolean
)

data class CleanupInstructions(
    val deleteMediaIds: List<Int>,
    val maxStorageBytes: Long,
    val retentionDays: Int
)

data class HeartbeatRequest(
    val screenId: String,
    val appVersion: String,
    val storageUsedBytes: Long,
    val storageTotalBytes: Long,
    val lastSyncAt: Long,
    val playbackStatus: String,
    val currentMediaId: Int?,
    val errors: List<String>,
    val failureCount: Int = 0,
    val unreportedErrorCount: Int = 0
)

data class HeartbeatResponse(
    val success: Boolean,
    val serverTime: Long,
    val forceSync: Boolean,
    val message: String?
)

data class PlayerConfigResponse(
    val screen: ScreenInfo?,
    val error: String?
)

data class ScreenInfo(
    val id: Int,
    val name: String,
    val token: String,
    val organizationId: Int,
    val isActive: Boolean,
    val rotation: Int
)

data class PairingCodeRequest(
    val deviceId: String,
    val deviceModel: String,
    val appVersion: String
)

data class PairingCodeResponse(
    val code: String,
    val expiresAt: String,
    val deviceId: String
)

data class PairingStatusResponse(
    val status: String,
    val screen: ScreenInfo?,
    val message: String?
)
