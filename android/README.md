# Reputly TV - Android WebView App

A kiosk-mode Android application for displaying Reputly TV digital signage content on Android devices, including Fire TV and Android TV boxes.

## Version 1.4.0-firestick-safe - Fire TV Stick Safe Build

This version implements **aggressive defensive measures** specifically for Fire TV Stick (4K 2nd Gen) stability. These fixes address the silent crash issue where the app would instantly close on Fire TV Stick devices while working perfectly on TCL Fire TV.

### Critical Fire TV Stick Fixes

| Fix | Description | Why Needed |
|-----|-------------|-----------|
| **Native XML Layouts** | Both activities use XML layouts that inflate INSTANTLY | Fire OS kills apps that don't show visible UI within ~2 seconds |
| **Immediate setContentView** | `setContentView()` called FIRST in `onCreate()` | Prevents Fire OS policy kill for slow UI |
| **Lightweight Activity** | Uses `Activity` instead of `AppCompatActivity` | Avoids heavy AppCompat initialization overhead |
| **Leanback-Safe Themes** | Uses `android:Theme.NoTitleBar` base, no animations | AppCompat themes can trigger Fire OS policy kill |
| **1000ms WebView Delay** | WebView created AFTER layout is visible | Fire Stick's GPU may not be ready immediately |
| **Application-Level HW Accel OFF** | `android:hardwareAccelerated="false"` at `<application>` level | Fire Stick's weak GPU crashes with hardware-accelerated WebView |
| **Software Layer Rendering** | `LAYER_TYPE_SOFTWARE` for WebView | Prevents GPU driver crashes on Fire Stick |
| **Defensive Callbacks** | All WebView callbacks wrapped in try-catch | Prevents WebView errors from crashing the app |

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

## Fire TV Stick Compatibility Details

### Why 1500ms WebView Delay?

Fire TV Stick devices (especially the 4K 2nd Gen) can experience **silent crashes** when WebView is initialized too early in the Activity lifecycle. The GPU/rendering subsystem may not be fully ready, causing the app to exit without any visible error.

**Solution:** A 1500ms delay between `onCreate()` and WebView creation allows the Activity to fully settle before WebView initialization. This is longer than typical but ensures maximum stability on Fire Stick.

### Why Application-Level Hardware Acceleration OFF?

Previous versions disabled hardware acceleration only at the Activity level. Fire TV Stick requires it to be disabled at the **application level** (`<application android:hardwareAccelerated="false">`) to fully prevent GPU initialization crashes.

**Note:** This means software rendering for the entire app, which is slower but 100% stable on Fire Stick's limited GPU.

### Why Software Rendering?

Fire TV Stick's WebView implementation can have issues with hardware-accelerated rendering. Using software rendering (`LAYER_TYPE_SOFTWARE`) provides:
- 100% stability on Fire Stick
- No GPU driver crashes
- Slightly lower performance (acceptable for signage content)

**Configuration:**
- `android:hardwareAccelerated="false"` at `<application>` level in AndroidManifest.xml
- `webView.setLayerType(View.LAYER_TYPE_SOFTWARE, null)` in code

### Why Full Try-Catch Wrapping?

Fire TV Stick can throw unexpected exceptions during Activity lifecycle. Wrapping the entire `onCreate()` in a try-catch ensures:
- App never silently crashes
- Falls back to PairingActivity if something goes wrong
- Provides logging for debugging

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

## Installation on Fire TV Stick

### IMPORTANT: Clean Install Procedure

For the Fire TV Stick Safe Build to work properly, follow this exact installation order:

1. **Settings → Applications → Reputly TV**
2. **Force Stop** the app
3. **Clear Cache**
4. **Uninstall** the app completely
5. **REBOOT Fire Stick** (critical step!)
6. **Install new APK**
7. **Open app**

### Installation Methods

#### Method 1: ADB Install

```bash
adb connect <fire-tv-ip>:5555
adb install -r reputly-tv.apk
```

#### Method 2: Downloader App

1. Install "Downloader" from Amazon App Store
2. Enter the APK URL: `https://tv.reputly.ai/downloads/reputly-tv.apk`
3. Install when prompted

### Enabling Unknown Sources

1. Settings > My Fire TV > Developer Options
2. Enable "Apps from Unknown Sources"

## Installation on Android TV Box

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

This version (1.3.0-firestick-safe) includes maximum defensive measures:
- 1500ms WebView initialization delay
- Application-level hardware acceleration disabled
- Full try-catch around onCreate
- Null guards on all window/decorView operations

If you still experience crashes:
1. **Uninstall** the old version completely
2. **Reboot** the Fire TV Stick
3. Install the new APK
4. Clear app data if needed

### App works on Fire TV but not Fire Stick

The Fire TV Stick has a weaker GPU and different WebView implementation. Version 1.3.0 specifically addresses this with:
- Application-level hardware acceleration OFF (not just activity level)
- 1500ms delay (not 700ms)
- Full defensive error handling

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
- **Version**: 1.4.0-firestick-safe
- **Min SDK**: 23 (Android 6.0 Marshmallow)
- **Target SDK**: 34 (Android 14)

## Architecture

```
PairingActivity (LAUNCHER)
├── Native XML layout (activity_pairing.xml) - INSTANT inflation
├── Extends Activity (not AppCompatActivity) - lightweight
├── setContentView FIRST in onCreate
├── Screen ID input (DPAD-friendly)
├── API validation (GET /api/player-config/{id})
└── SharedPreferences storage

PlayerActivity (NO LAUNCHER - internal only)
├── Native XML layout (activity_player.xml) - INSTANT inflation
├── Extends Activity (not AppCompatActivity) - lightweight
├── setContentView FIRST in onCreate
├── 1000ms delayed WebView initialization
├── Application-level hardware accel OFF
├── Software rendering (LAYER_TYPE_SOFTWARE)
├── Defensive WebView callbacks
├── Reconnection overlay
└── Long-press reset handler (5 seconds)

Themes (res/values/themes.xml)
├── Base: android:Theme.NoTitleBar (not AppCompat)
├── No window animations
├── Not translucent
└── Solid black background

BootReceiver
└── Launches appropriate activity based on pairing state
```

## Tested Devices

- ✅ Fire TV Stick 4K (2nd Gen) - v1.4.0-firestick-safe compatible
- ✅ Fire TV (TCL built-in)
- ✅ Generic Android TV boxes
- ✅ Android tablets (landscape mode)

## Version History

| Version | Date | Notes |
|---------|------|-------|
| 1.4.0-firestick-safe | Dec 2025 | Native XML layouts, immediate setContentView, lightweight Activity (not AppCompat), Leanback-safe themes |
| 1.3.0-firestick-safe | Dec 2025 | Maximum Fire TV Stick compatibility: 1500ms delay, app-level HW accel OFF, full try-catch, null guards |
| 1.2.0 | Dec 2025 | Fire TV Stick fixes: 700ms delay, activity-level HW accel OFF, defensive callbacks |
| 1.1.0 | Dec 2025 | Added on-screen pairing, Screen ID input |
| 1.0.0 | Nov 2025 | Initial release |

## Support

For questions or issues, contact Reputly support.
