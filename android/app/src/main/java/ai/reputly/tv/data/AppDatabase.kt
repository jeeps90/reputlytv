package ai.reputly.tv.data

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase

@Database(
    entities = [
        LocalScreen::class,
        LocalMedia::class,
        LocalPlaylistItem::class,
        SyncMetadata::class,
        LocalScheduleRule::class,
        PlaybackError::class,
        OtaUpdateInfo::class,
        DeviceLogEvent::class,
        PlaybackSnapshot::class
    ],
    version = 4,
    exportSchema = false
)
abstract class AppDatabase : RoomDatabase() {
    abstract fun screenDao(): ScreenDao
    abstract fun mediaDao(): MediaDao
    abstract fun playlistItemDao(): PlaylistItemDao
    abstract fun syncMetadataDao(): SyncMetadataDao
    abstract fun scheduleRuleDao(): ScheduleRuleDao
    abstract fun playbackErrorDao(): PlaybackErrorDao
    abstract fun otaUpdateInfoDao(): OtaUpdateInfoDao
    abstract fun deviceLogDao(): DeviceLogDao
    abstract fun playbackSnapshotDao(): PlaybackSnapshotDao
    
    companion object {
        @Volatile
        private var INSTANCE: AppDatabase? = null
        
        fun getInstance(context: Context): AppDatabase {
            return INSTANCE ?: synchronized(this) {
                val instance = Room.databaseBuilder(
                    context.applicationContext,
                    AppDatabase::class.java,
                    "reputly_tv_db"
                )
                    .fallbackToDestructiveMigration()
                    .build()
                INSTANCE = instance
                instance
            }
        }
    }
}
