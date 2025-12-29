package ai.reputly.tv.data

import androidx.room.*
import kotlinx.coroutines.flow.Flow

@Dao
interface ScreenDao {
    @Query("SELECT * FROM screens WHERE id = :id")
    suspend fun getById(id: Int): LocalScreen?
    
    @Query("SELECT * FROM screens WHERE token = :token")
    suspend fun getByToken(token: String): LocalScreen?
    
    @Query("SELECT * FROM screens LIMIT 1")
    suspend fun getFirst(): LocalScreen?
    
    @Query("SELECT * FROM screens")
    fun observeAll(): Flow<List<LocalScreen>>
    
    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(screen: LocalScreen)
    
    @Update
    suspend fun update(screen: LocalScreen)
    
    @Query("DELETE FROM screens WHERE id = :id")
    suspend fun delete(id: Int)
    
    @Query("UPDATE screens SET lastSyncAt = :timestamp, configVersion = :version WHERE id = :id")
    suspend fun updateSyncInfo(id: Int, timestamp: Long, version: Long)
}

@Dao
interface MediaDao {
    @Query("SELECT * FROM media WHERE remoteId = :remoteId")
    suspend fun getByRemoteId(remoteId: Int): LocalMedia?
    
    @Query("SELECT * FROM media WHERE id = :id")
    suspend fun getById(id: Long): LocalMedia?
    
    @Query("SELECT * FROM media")
    suspend fun getAll(): List<LocalMedia>
    
    @Query("SELECT * FROM media WHERE downloadStatus = :status")
    suspend fun getByDownloadStatus(status: String): List<LocalMedia>
    
    @Query("SELECT * FROM media WHERE downloadStatus = 'complete' AND localPath IS NOT NULL")
    suspend fun getDownloadedMedia(): List<LocalMedia>
    
    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(media: LocalMedia): Long
    
    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertAll(media: List<LocalMedia>)
    
    @Update
    suspend fun update(media: LocalMedia)
    
    @Query("DELETE FROM media WHERE id = :id")
    suspend fun delete(id: Long)
    
    @Query("DELETE FROM media WHERE remoteId = :remoteId")
    suspend fun deleteByRemoteId(remoteId: Int)
    
    @Query("UPDATE media SET downloadStatus = :status, downloadProgress = :progress WHERE id = :id")
    suspend fun updateDownloadProgress(id: Long, status: String, progress: Int)
    
    @Query("UPDATE media SET downloadStatus = :status, localPath = :localPath WHERE id = :id")
    suspend fun updateDownloadComplete(id: Long, status: String, localPath: String)
    
    @Query("UPDATE media SET lastUsedAt = :timestamp WHERE id = :id")
    suspend fun updateLastUsed(id: Long, timestamp: Long)
    
    @Query("""
        SELECT m.* FROM media m
        WHERE m.id NOT IN (
            SELECT DISTINCT mediaLocalId FROM playlist_items
        )
        AND m.downloadStatus = 'complete'
    """)
    suspend fun getOrphanedMedia(): List<LocalMedia>
    
    @Query("SELECT SUM(sizeBytes) FROM media WHERE downloadStatus = 'complete' AND localPath IS NOT NULL")
    suspend fun getTotalDownloadedSize(): Long?
    
    @Query("UPDATE media SET isProtected = :isProtected WHERE id = :id")
    suspend fun setProtected(id: Long, isProtected: Boolean)
    
    @Query("UPDATE media SET isProtected = :isProtected WHERE remoteId = :remoteId")
    suspend fun setProtectedByRemoteId(remoteId: Int, isProtected: Boolean)
    
    @Query("SELECT * FROM media WHERE isDefaultAsset = 1 LIMIT 1")
    suspend fun getDefaultAsset(): LocalMedia?
    
    @Query("SELECT * FROM media WHERE isProtected = 0 AND isDefaultAsset = 0 AND downloadStatus = 'complete'")
    suspend fun getDeletableMedia(): List<LocalMedia>
    
    @Query("""
        SELECT m.* FROM media m
        WHERE m.id NOT IN (
            SELECT DISTINCT mediaLocalId FROM playlist_items
        )
        AND m.downloadStatus = 'complete'
        AND m.isProtected = 0
        AND m.isDefaultAsset = 0
    """)
    suspend fun getOrphanedDeletableMedia(): List<LocalMedia>
    
    @Query("SELECT * FROM media WHERE isProtected = 1")
    suspend fun getProtectedMedia(): List<LocalMedia>
}

@Dao
interface PlaylistItemDao {
    @Query("SELECT * FROM playlist_items WHERE screenId = :screenId ORDER BY orderIndex")
    suspend fun getByScreenId(screenId: Int): List<LocalPlaylistItem>
    
    @Transaction
    @Query("""
        SELECT 
            pi.id, pi.screenId, pi.mediaLocalId, pi.mediaRemoteId, pi.orderIndex,
            pi.displayDuration, pi.isScheduled, pi.scheduleStartTime, pi.scheduleEndTime, pi.scheduleDays,
            m.id AS media_id,
            m.remoteId AS media_remoteId,
            m.filenameOriginal AS media_filenameOriginal,
            m.mimeType AS media_mimeType,
            m.sizeBytes AS media_sizeBytes,
            m.checksum AS media_checksum,
            m.localPath AS media_localPath,
            m.downloadStatus AS media_downloadStatus,
            m.downloadProgress AS media_downloadProgress,
            m.lastUsedAt AS media_lastUsedAt,
            m.createdAt AS media_createdAt,
            m.isProtected AS media_isProtected,
            m.isDefaultAsset AS media_isDefaultAsset
        FROM playlist_items pi
        INNER JOIN media m ON pi.mediaLocalId = m.id
        WHERE pi.screenId = :screenId
        AND m.downloadStatus = 'complete'
        AND m.localPath IS NOT NULL
        ORDER BY pi.orderIndex
    """)
    suspend fun getPlayableItemsWithMedia(screenId: Int): List<PlaylistItemWithMedia>
    
    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(item: LocalPlaylistItem): Long
    
    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertAll(items: List<LocalPlaylistItem>)
    
    @Query("DELETE FROM playlist_items WHERE screenId = :screenId")
    suspend fun deleteByScreenId(screenId: Int)
    
    @Query("DELETE FROM playlist_items WHERE id = :id")
    suspend fun delete(id: Long)
    
    @Query("SELECT COUNT(*) FROM playlist_items WHERE screenId = :screenId")
    suspend fun countByScreenId(screenId: Int): Int
}

@Dao
interface SyncMetadataDao {
    @Query("SELECT * FROM sync_metadata WHERE `key` = :key")
    suspend fun get(key: String): SyncMetadata?
    
    @Query("SELECT value FROM sync_metadata WHERE `key` = :key")
    suspend fun getValue(key: String): String?
    
    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(metadata: SyncMetadata)
    
    @Query("DELETE FROM sync_metadata WHERE `key` = :key")
    suspend fun delete(key: String)
}

@Dao
interface ScheduleRuleDao {
    @Query("SELECT * FROM schedule_rules WHERE screenId = :screenId AND isActive = 1")
    suspend fun getActiveByScreenId(screenId: Int): List<LocalScheduleRule>
    
    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertAll(rules: List<LocalScheduleRule>)
    
    @Query("DELETE FROM schedule_rules WHERE screenId = :screenId")
    suspend fun deleteByScreenId(screenId: Int)
}

@Dao
interface PlaybackErrorDao {
    @Query("SELECT * FROM playback_errors ORDER BY timestamp DESC")
    suspend fun getAll(): List<PlaybackError>
    
    @Query("SELECT * FROM playback_errors WHERE isReported = 0 ORDER BY timestamp DESC")
    suspend fun getUnreported(): List<PlaybackError>
    
    @Query("SELECT COUNT(*) FROM playback_errors WHERE isReported = 0")
    suspend fun getUnreportedCount(): Int
    
    @Query("SELECT COUNT(*) FROM playback_errors WHERE timestamp > :since")
    suspend fun getCountSince(since: Long): Int
    
    @Insert
    suspend fun insert(error: PlaybackError): Long
    
    @Query("UPDATE playback_errors SET isReported = 1 WHERE id IN (:ids)")
    suspend fun markAsReported(ids: List<Long>)
    
    @Query("UPDATE playback_errors SET isReported = 1")
    suspend fun markAllAsReported()
    
    @Query("DELETE FROM playback_errors WHERE timestamp < :before")
    suspend fun deleteOlderThan(before: Long)
    
    @Query("DELETE FROM playback_errors")
    suspend fun deleteAll()
}

@Dao
interface OtaUpdateInfoDao {
    @Query("SELECT * FROM ota_update_info WHERE id = 1")
    suspend fun get(): OtaUpdateInfo?
    
    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(updateInfo: OtaUpdateInfo)
    
    @Query("UPDATE ota_update_info SET downloadStatus = :status, downloadedApkPath = :path, updatedAt = :timestamp WHERE id = 1")
    suspend fun updateDownloadStatus(status: String, path: String?, timestamp: Long = System.currentTimeMillis())
    
    @Query("UPDATE ota_update_info SET scheduledInstallTime = :time, updatedAt = :timestamp WHERE id = 1")
    suspend fun updateScheduledInstallTime(time: Long, timestamp: Long = System.currentTimeMillis())
    
    @Query("DELETE FROM ota_update_info")
    suspend fun clear()
}

@Dao
interface DeviceLogDao {
    @Query("SELECT * FROM device_logs ORDER BY timestamp DESC LIMIT :limit")
    suspend fun getRecent(limit: Int): List<DeviceLogEvent>
    
    @Query("SELECT * FROM device_logs WHERE isSynced = 0 ORDER BY timestamp ASC LIMIT :limit")
    suspend fun getUnsynced(limit: Int): List<DeviceLogEvent>
    
    @Query("SELECT COUNT(*) FROM device_logs WHERE isSynced = 0")
    suspend fun getUnsyncedCount(): Int
    
    @Query("SELECT COUNT(*) FROM device_logs")
    suspend fun getCount(): Int
    
    @Query("SELECT * FROM device_logs WHERE level = :level ORDER BY timestamp DESC LIMIT :limit")
    suspend fun getByLevel(level: String, limit: Int): List<DeviceLogEvent>
    
    @Query("SELECT * FROM device_logs WHERE eventType = :eventType ORDER BY timestamp DESC LIMIT :limit")
    suspend fun getByEventType(eventType: String, limit: Int): List<DeviceLogEvent>
    
    @Insert
    suspend fun insert(log: DeviceLogEvent): Long
    
    @Insert
    suspend fun insertAll(logs: List<DeviceLogEvent>)
    
    @Query("UPDATE device_logs SET isSynced = 1 WHERE id IN (:ids)")
    suspend fun markAsSynced(ids: List<Long>)
    
    @Query("DELETE FROM device_logs WHERE id IN (SELECT id FROM device_logs ORDER BY timestamp ASC LIMIT :count)")
    suspend fun deleteOldest(count: Int)
    
    @Query("DELETE FROM device_logs WHERE timestamp < :before")
    suspend fun deleteOlderThan(before: Long)
    
    @Query("DELETE FROM device_logs WHERE isSynced = 1 AND timestamp < :before")
    suspend fun deleteSyncedOlderThan(before: Long)
    
    @Query("DELETE FROM device_logs")
    suspend fun deleteAll()
}

@Dao
interface PlaybackSnapshotDao {
    @Query("SELECT * FROM playback_snapshots WHERE id = 1")
    suspend fun get(): PlaybackSnapshot?
    
    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(snapshot: PlaybackSnapshot)
    
    @Query("UPDATE playback_snapshots SET stallCount = stallCount + 1, updatedAt = :timestamp WHERE id = 1")
    suspend fun incrementStallCount(timestamp: Long = System.currentTimeMillis())
    
    @Query("UPDATE playback_snapshots SET stallCount = 0, updatedAt = :timestamp WHERE id = 1")
    suspend fun resetStallCount(timestamp: Long = System.currentTimeMillis())
    
    @Query("DELETE FROM playback_snapshots")
    suspend fun clear()
}
