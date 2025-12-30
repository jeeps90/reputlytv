# Exibit TV - Android Digital Signage Player

A fully resilient, offline-first digital signage player for Android TV and HK1 RBOX devices. Designed for zero manual intervention after initial pairing.

## Version 2.0.0 - Offline-First Architecture

This version implements a complete offline-first architecture with native media playback, replacing the previous WebView-based approach for maximum reliability and performance.

## Features

- **Offline-First Architecture**: All media downloaded and stored locally for reliable playback without constant internet
- **Native Playback**: ExoPlayer for hardware-accelerated video, ImageView for images (no WebView)
- **Automatic Sync**: Background content updates every 15 minutes
- **Checksum Verification**: MD5 checksums verify download integrity with atomic replacement
- **Self-Healing**: Automatic error recovery and fallback content
- **OTA Updates**: Silent app updates with scheduled installation
- **Remote Monitoring**: Heartbeat system for device status tracking
- **Schedule-Aware**: Respects playback schedules, pauses outside configured hours

## Architecture

### Local Database (Room/SQLite)

| Entity | Purpose |
|--------|---------|
| LocalScreen | Screen configuration (name, token, rotation) |
| LocalMedia | Media files metadata, download status, checksums |
| LocalPlaylistItem | Playlist ordering with schedule rules |
| LocalScheduleRule | Screen-level playback schedules |
| SyncMetadata | Sync status, timestamps, errors |
| PlaybackError | Local error tracking for diagnostics |
| OtaUpdateInfo | Pending app update information |

### Sync Flow

```
Device Startup
     |
     +-> Check for paired screen token
     |
     +-> Trigger one-time sync (MediaSyncWorker)
     |        |
     |        +-> Fetch /api/device-sync/:token
     |        |
     |        +-> Compare config version (skip if unchanged)
     |        |
     |        +-> Download new/updated media
     |        |        |
     |        |        +-> Download to temp directory
     |        |        +-> Verify MD5 checksum
     |        |        +-> Atomic move to active directory
     |        |        +-> Retry up to 3 times on failure
     |        |
     |        +-> Update local database
     |
     +-> Start periodic sync (every 15 minutes)
```

### Playback Flow

```
OfflinePlayerActivity
     |
     +-> Load playlist from SQLite
     |
     +-> Filter by schedule (day of week, time range)
     |
     +-> Play media from local storage
     |        |
     |        +-> Video: ExoPlayer with hardware acceleration
     |        +-> Image: ImageView with configured duration
     |
     +-> Handle errors gracefully
     |        |
     |        +-> Log error to database
     |        +-> Skip to next item (max 5 consecutive failures)
     |        +-> Fall back to default asset if all fail
     |
     +-> Send heartbeat every 60 seconds
```

## Storage Policy

### Limits
- **Maximum**: 2GB or 70% of total storage (whichever is smaller)
- **Cleanup Trigger**: When storage exceeds limit

### Deletion Priority
1. **First**: Orphaned media not in any playlist
2. **Second**: Expired media sorted by last-played date
3. **Third**: Oldest non-playlist media under storage pressure
4. **Fourth**: Oldest playlist media (excluding currently scheduled)

### Protected Media
- Currently scheduled playlist items are never deleted
- Default fallback asset is never deleted
- Media explicitly marked as protected is never deleted

## Error Recovery

### Sync Failures
- Continue using last known configuration
- Retry on next scheduled sync
- Report error in heartbeat

### Download Failures
- Retry up to 3 times with checksum verification
- Mark as FAILED after max retries
- Skip failed media in playlist

### Playback Failures
- Auto-advance to next item on error
- 10-second timeout detection for stuck videos
- After 5 consecutive failures, show fallback asset
- All errors logged locally and reported in heartbeat

## Power Management

- Wake lock active during scheduled playback hours
- Screen stays on during playback (FLAG_KEEP_SCREEN_ON)
- Schedule-aware: pauses playback outside configured hours
- Auto-resume after device reboot

## OTA Updates

### Update Types
- **Mandatory**: Install prompt immediately after download
- **Optional**: Scheduled installation at 3 AM

### Update Flow
1. Check version during sync
2. Download APK silently via DownloadManager
3. Prompt or schedule installation
4. Rollback safety with version tracking

## Admin Diagnostics

Access via 5-second BACK button long-press:

- **Storage Info**: Used/total space, media count
- **Sync Status**: Last sync time, success/error
- **Schedule Info**: Active schedule rules
- **Failed Media**: List of recent playback errors
- **Actions**:
  - Force Sync: Trigger immediate content update
  - Clear Cache: Remove temp files only
  - Clear Media: Remove all downloaded media
  - Export Logs: Save diagnostics to shareable file

## How Screen Pairing Works

### First-Time Setup

1. Install the APK on your TV
2. Open the Exibit TV app
3. A pairing screen appears with "Link this screen"
4. Enter the Screen ID from your CMS (e.g., `abc123`)
5. Press "Connect"
6. If valid, the app starts syncing content and displays "Waiting for first sync..."
7. Once sync completes, playback begins automatically

### Subsequent Launches

- The app automatically loads content from local storage
- Background sync updates content every 15 minutes
- No internet required for playback after initial sync

### Resetting a Screen

1. While the player is running, **press and hold BACK for 5 seconds**
2. A confirmation dialog appears
3. Select "Reset" to clear the pairing
4. The app returns to the pairing screen

## API Endpoints

### GET /api/device-sync/:token
Returns screen configuration, playlist with media URLs and checksums.

```json
{
  "success": true,
  "screen": {
    "id": 1,
    "name": "Lobby Display",
    "rotation": 0,
    "configVersion": 1234567890
  },
  "playlist": [{
    "mediaId": 1,
    "filenameOriginal": "promo.mp4",
    "mimeType": "video/mp4",
    "sizeBytes": 10485760,
    "checksum": "d41d8cd98f00b204e9800998ecf8427e",
    "downloadUrl": "https://...",
    "orderIndex": 0,
    "displayDuration": 10,
    "isScheduled": false
  }],
  "scheduleRules": [],
  "mediaToDelete": [],
  "latestAppVersion": "2.0.0",
  "updateUrl": "https://...",
  "updateMandatory": false
}
```

### POST /api/device-heartbeat
Reports device status to CMS.

```json
{
  "screenId": "abc123",
  "appVersion": "2.0.0",
  "storageUsedBytes": 1073741824,
  "storageTotalBytes": 8589934592,
  "lastSyncAt": 1703347200000,
  "playbackStatus": "playing",
  "currentMediaId": 1,
  "failureCount": 0,
  "unreportedErrorCount": 0,
  "errors": []
}
```

## Building the APK

### Requirements
- Android Studio Arctic Fox or later
- Kotlin 1.9+
- JDK 17
- Android SDK Platform 34
- compileSdk / targetSdk: 34
- minSdk: 21

### Build Steps

```bash
cd android
chmod +x gradlew
./gradlew assembleRelease
```

APK location: `app/build/outputs/apk/release/app-release.apk`

### Signing for Release

1. Generate a keystore:
```bash
keytool -genkey -v -keystore reputly-tv.keystore -alias reputly-tv -keyalg RSA -keysize 2048 -validity 10000
```

2. Create `android/keystore.properties`:
```properties
storeFile=../reputly-tv.keystore
storePassword=your_store_password
keyAlias=reputly-tv
keyPassword=your_key_password
```

3. Build signed release:
```bash
./gradlew assembleRelease
```

## Installation

### HK1 RBOX / Android TV Box

1. Enable "Unknown Sources" in Settings > Security
2. Transfer APK via USB or download directly
3. Install using file manager or ADB:
```bash
adb install -r reputly-tv.apk
```

### Setting as Default Launcher (Kiosk Mode)

```bash
adb shell pm set-home-activity ai.reputly.tv/.PairingActivity
```

## Troubleshooting

### App shows "Waiting for first sync" indefinitely
- Check device has internet connectivity
- Verify Screen ID is valid in CMS
- Check CMS has media assigned to the screen

### Media not playing / black screen
- Open diagnostics (5-second BACK press)
- Check sync status and last sync time
- Use "Force Sync" to trigger immediate update
- Check for failed media in the list

### Storage full warnings
- The app automatically cleans up unused media
- Use "Clear Media" in diagnostics to force cleanup
- Reduce playlist size in CMS

### App not auto-starting on boot
- Ensure BootReceiver is enabled in AndroidManifest
- Some devices require app to be added to auto-start whitelist

## Package Information

- **Package Name**: `ai.reputly.tv`
- **Version**: 2.0.0
- **Min SDK**: 21 (Android 5.0 Lollipop)
- **Target SDK**: 34 (Android 14)

## Architecture Overview

```
ai.reputly.tv/
+-- PairingActivity         # Initial pairing screen (LAUNCHER)
+-- OfflinePlayerActivity   # Native media player
+-- PlayerActivity          # Legacy WebView player (deprecated)
+-- BootReceiver            # Auto-start on boot
+-- KioskManager            # Back button handling, diagnostics
|
+-- data/
|   +-- AppDatabase         # Room database singleton
|   +-- Entities            # LocalScreen, LocalMedia, etc.
|   +-- Daos                # Database access objects
|
+-- sync/
|   +-- MediaSyncWorker     # WorkManager background sync
|   +-- DeviceSyncRepository # API communication
|   +-- MediaDownloader     # Atomic download with checksum
|   +-- StorageCleanup      # Smart media cleanup
|   +-- ApiModels           # Request/response models
|
+-- update/
    +-- OtaUpdateManager    # Silent OTA updates
```

## Tested Devices

- HK1 RBOX (primary target)
- Generic Android TV boxes
- Android tablets (landscape mode)
- Fire TV (with hardware acceleration disabled)

## Version History

| Version | Date | Notes |
|---------|------|-------|
| 2.0.0 | Dec 2025 | Offline-first architecture, native ExoPlayer, Room database, checksum verification, OTA updates |
| 1.x | Nov-Dec 2025 | WebView-based player (deprecated) |

## Support

For questions or issues, contact Exibit support at support@exibit.ai.
