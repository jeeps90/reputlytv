# Reputly TV - Android WebView App

A kiosk-mode Android application for displaying Reputly TV digital signage content on Android devices, including Fire TV and Android TV boxes.

## Features

- **Fullscreen WebView** - Displays your Reputly TV player URL without browser chrome
- **Kiosk Mode** - Immersive fullscreen that hides navigation and status bars
- **Auto-Start on Boot** - Automatically launches when device powers on
- **Keep Screen Awake** - Prevents screen from turning off during playback
- **Fire TV Compatible** - Optimized for Amazon Fire TV Stick and Fire TV devices

## Building the APK

### Prerequisites

1. **Android Studio** (Arctic Fox 2020.3.1 or newer recommended)
   - Download from: https://developer.android.com/studio

2. **JDK 11+** (bundled with Android Studio)

3. **Android SDK** with:
   - Android SDK Platform 34 (or higher)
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

## Configuration

The app is pre-configured to load:
```
https://tv.reputly.ai
```

To change this, modify `MainActivity.kt`:
```kotlin
private val playerUrl = "https://your-domain.com"
```

## Kiosk Mode Setup

For true kiosk mode (prevents users from exiting the app):

### Fire TV
1. Set as default launcher (requires ADB):
```bash
adb shell pm set-home-activity ai.reputly.tv/.MainActivity
```

### Android TV / Box
Use a device management solution or set the app as the default launcher in settings.

## Troubleshooting

### App not auto-starting on boot
- Ensure "Auto-start" or similar permission is enabled in device settings
- Some devices require the app to be added to a whitelist

### Black screen / Content not loading
- Verify the device has internet connectivity
- Check that the player URL is correct
- Ensure WebView is up to date

### Screen rotation issues
- The app respects the screen rotation setting configured in Reputly Display CMS
- For landscape-only displays, lock orientation in device settings

## Package Information

- **Package Name**: `ai.reputly.tv`
- **Version**: 1.0.0
- **Min SDK**: 21 (Android 5.0 Lollipop)
- **Target SDK**: 34 (Android 14)

## Support

For questions or issues, contact Reputly support.
