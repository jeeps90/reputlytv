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
}

@Dao
interface PlaylistItemDao {
    @Query("SELECT * FROM playlist_items WHERE screenId = :screenId ORDER BY orderIndex")
    suspend fun getByScreenId(screenId: Int): List<LocalPlaylistItem>
    
    @Transaction
    @Query("""
        SELECT pi.*, m.* FROM playlist_items pi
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
