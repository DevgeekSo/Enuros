# AimyBrowser Mobile (Android)

AimyBrowser mobile application built with React, Vite, and Capacitor.

## Prerequisites

- **Node.js** (v18+)
- **Java Development Kit (JDK 17)**
- **Android SDK** (Platforms 34 & 35, Build-Tools)

## Quick Build Commands

From the project root:

```bash
# Build the Android APK directly
npm run mobile:apk
```

Or from the `mobile` directory:

```bash
# Build web assets and sync with Capacitor
npm run mobile:build

# Build the debug APK with Gradle
npm run build:apk
```

## Generated APK Location

The assembled debug APK is generated at:
```
mobile/android/app/build/outputs/apk/debug/app-debug.apk
```

## Testing on Device / Emulator

1. Connect your Android phone via USB with USB Debugging enabled (or start an Android Emulator).
2. Install the APK via ADB:
   ```bash
   adb install -r android/app/build/outputs/apk/debug/app-debug.apk
   ```
3. Or open in Android Studio:
   ```bash
   npm run cap:open
   ```
