# Reputly TV - Android WebView App

A kiosk-mode Android application for displaying Reputly TV digital signage content on Android devices, including Fire TV and Android TV boxes.

## Version 1.2.0 - Fire TV Stick Compatibility

This version includes critical fixes for Fire TV Stick (4K 2nd Gen) stability:

- **Delayed WebView Initialization** - 700ms delay before WebView setup prevents early GPU crashes
- **Software Rendering** - Uses LAYER_TYPE_SOFTWARE instead of hardware acceleration for WebView
- **Defensive Error Handling** - All WebView callbacks wrapped in try-catch to prevent silent crashes
- **Single Launcher Intent** - Combined LAUNCHER and LEANBACK_LAUNCHER in one intent-filter

## Features

- **On-Screen Pairing** - Enter Screen ID directly on the TV using the remote
- **Persistent Storage** - Screen ID stored locally, survives reboots
- **Fullscreen WebView** - Displays your Reputly TV player URL without browser chrome
- **Kiosk Mode** - Immersive fullscreen that hides navigation and status bars
- **Auto-Start on Boot** - Automatically launches and resumes playback on power-on
- **Keep Screen Awake** - Prevents screen from turning off during playback
- **Network Reconnection** - Auto-retries when network is lost
- **Manual Reset** - Long-press BACK for 5 seconds to unpair and re-enter Screen ID
- **Fire TV Compatible** - Optimized for Amazon Fire TV Stick and Fire TV devices

## Fire TV Stick Compatibility Notes

### Why Delayed WebView Initialization?

Fire TV Stick devices (especially the 4K 2nd Gen) can experience silent crashes when WebView is initialized too early in the Activity lifecycle. The GPU/rendering subsystem may not be fully ready, causing the app to exit without any visible error.

**Solution:** A 700ms delay between `onCreate()` and WebView creation allows the Activity to fully settle before WebView initialization.

### Why Software Rendering?

Fire TV Stick's WebView implementation can have issues with hardware-accelerated rendering for certain content. Using software rendering (`LAYER_TYPE_SOFTWARE`) is more stable, though it may have slightly lower performance.

**Configuration:**
- `android:hardwareAccelerated="false"` in AndroidManifest.xml for PlayerActivity
- `webView.setLayerType(View.LAYER_TYPE_SOFTWARE, null)` in code

### Why Single Launcher Intent-Filter?

Fire TV's launcher can behave unexpectedly when multiple intent-filters are present. Combining both `LAUNCHER` and `LEANBACK_LAUNCHER` categories in a single intent-filter ensures reliable app discovery and launch.

```xml
<intent-filter>
    <action android:name="android.intent.action.MAIN" />
    <category android:name="android.intent.category.LAUNCHER" />
    <category android:name="android.intent.category.LEANBACK_LAUNCHER" />
</intent-filter>
```

## How Screen Pairing Works

### First-Time Setup

1. Install the APK on your TV
2. Open the Reputly TV app
3. A pairing screen appears with "Link this screen"
4. Enter the Screen ID from your CMS (e.g., `abc123`)
5. Press "Connect"
6. If valid, the TV immediately starts displaying content

### Subsequent Launches

- The app automatically loads the paired screen content
- No pairing screen shown unless manually reset

### Resetting a Screen

If you need to pair the TV to a different screen:

1. While the player is running, **press and hold BACK for 5 seconds**
2. A confirmation dialog appears
3. Select "Reset" to clear the pairing
4. The app returns to the pairing screen

## Getting Screen IDs

Screen IDs are created in the Reputly Display CMS:

1. Log into https://tv.reputly.ai/admin
2. Go to **Screens**
3. Create a new screen or use an existing one
4. The Screen ID is the unique token shown for each screen (e.g., `abc123`)

The player URL format is:
```
https://tv.reputly.ai/p/{SCREEN_ID}
```

## Building the APK

### Build Requirements (IMPORTANT)

This project is configured to build cleanly with:

- **Android Gradle Plugin**: 8.2.2
- **Gradle Wrapper**: 8.5
- **JDK**: 17 (NOT JDK 21 - use JDK 17 only)
- **compileSdk / targetSdk**: 34
- **minSdk**: 23

**Do NOT use JDK 21** - the project is specifically configured for JDK 17 compatibility.

### Prerequisites

1. **Android Studio** (Hedgehog 2023.1.1 or newer recommended)
   - Download from: https://developer.android.com/studio

2. **JDK 17** (bundled with Android Studio, verify in Settings > Build > Gradle)

3. **Android SDK** with:
   - Android SDK Platform 34
   - Android SDK Build-Tools 34.0.0

### Build Steps

#### Option 1: Using Android Studio

1. Open Android Studio
2. Select "Open an existing project"
3. Navigate to the `android/` directory and open it
4. Wait for Gradle sync to complete
5. Go to **Build > Build Bundle(s) / APK(s) > Build APK(s)**
6. The APK will be in: `android/app/build/outputs/apk/release/app-release.apk`

#### Option 2: Using Command Line

```bash
# Navigate to android directory
cd android

# Make gradlew executable (Unix/Mac)
chmod +x gradlew

# Build debug APK
./gradlew assembleDebug

# Build release APK (unsigned)
./gradlew assembleRelease
```

APK locations:
- Debug: `app/build/outputs/apk/debug/app-debug.apk`
- Release: `app/build/outputs/apk/release/app-release-unsigned.apk`
- Universal (ARM64 + ARM): `app/build/outputs/apk/release/app-universal-release.apk`

### Signing for Release

For distribution, you need to sign the release APK:

1. Generate a keystore (one-time):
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

### Fire TV / Fire Stick

1. Enable "Apps from Unknown Sources":
   - Settings > My Fire TV > Developer Options > Apps from Unknown Sources > ON

2. Install via ADB:
```bash
adb connect <fire-tv-ip>:5555
adb install reputly-tv.apk
```

Or use apps like "Downloader" to sideload the APK from a URL.

### Android TV Box

1. Enable "Unknown Sources" in Settings
2. Transfer APK via USB or download directly
3. Use a file manager to install

## Uploading the APK

After building, upload the APK to the CMS:

1. Log in to the CMS at https://tv.reputly.ai
2. Go to **Administration > Reputly TV**
3. Upload the APK using the drag-and-drop interface
4. The APK becomes available for download at:
   ```
   https://tv.reputly.ai/downloads/reputly-tv.apk
   ```

## Network Behavior

- **Network Lost**: Shows "Reconnecting..." overlay, retries every 5 seconds
- **Screen Not Found**: If the CMS returns 404 (screen deleted), clears pairing and returns to setup
- **Connection Errors**: Continues retrying until connection restored

## Kiosk Mode Setup

For true kiosk mode (prevents users from exiting the app):

### Fire TV
Set as default launcher (requires ADB):
```bash
adb shell pm set-home-activity ai.reputly.tv/.PairingActivity
```

### Android TV / Box
Use a device management solution or set the app as the default launcher in settings.

## Troubleshooting

### App silently crashes on Fire TV Stick

This version (1.2.0) includes fixes for Fire TV Stick compatibility:
- Delayed WebView initialization (700ms)
- Software rendering instead of hardware acceleration
- Defensive error handling

If you still experience crashes:
1. Uninstall the old version completely
2. Reboot the Fire TV Stick
3. Install the new APK
4. Clear app data if needed

### "Screen not found" error during pairing
- Verify the Screen ID exists in the CMS
- Check that the screen hasn't been deleted
- Ensure correct capitalization (IDs are case-sensitive)

### App not auto-starting on boot
- Ensure "Auto-start" or similar permission is enabled in device settings
- Some devices require the app to be added to a whitelist

### Black screen / Content not loading
- Verify the device has internet connectivity
- Check that media has been assigned to the screen in the CMS
- Ensure WebView is up to date

### Need to change Screen ID
- Long-press BACK for 5 seconds to trigger reset dialog
- No ADB required for re-pairing

## Package Information

- **Package Name**: `ai.reputly.tv`
- **Version**: 1.2.0
- **Min SDK**: 23 (Android 6.0 Marshmallow)
- **Target SDK**: 34 (Android 14)

## Architecture

```
PairingActivity (LAUNCHER)
├── Screen ID input (DPAD-friendly)
├── API validation (GET /api/player-config/{id})
└── SharedPreferences storage

PlayerActivity (NO LAUNCHER - internal only)
├── Delayed WebView initialization (700ms)
├── Software rendering (LAYER_TYPE_SOFTWARE)
├── Defensive error handling
├── Reconnection overlay
└── Long-press reset handler (5 seconds)

BootReceiver
└── Launches appropriate activity based on pairing state
```

## Tested Devices

- ✅ Fire TV Stick 4K (2nd Gen) - v1.2.0 compatible
- ✅ Fire TV (TCL built-in)
- ✅ Generic Android TV boxes
- ✅ Android tablets (landscape mode)

## Support

For questions or issues, contact Reputly support.
