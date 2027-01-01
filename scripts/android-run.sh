#!/bin/bash
# Install an APK on the running emulator/device, launch it, screenshot after $2 seconds.
# Usage: scripts/android-run.sh debug|release [seconds] [shot-name]
set -e
cd "$(dirname "$0")/.."
source scripts/android-env.sh
ADB=adb
APK="android/app/build/outputs/apk/github/$1/app-github-$1.apk"
PKG=com.volodymyrholovan.shpyhun
SHOTS="${DEVICE_SHOTS:-.device-shots}"
$ADB install -r "$APK" 2>&1 | tail -1 | grep -q Success || { $ADB uninstall $PKG >/dev/null; $ADB install "$APK" 2>&1 | tail -1; }
$ADB shell am force-stop $PKG
$ADB logcat -c
$ADB shell monkey -p $PKG -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
sleep "${2:-6}"
mkdir -p "$SHOTS"
$ADB exec-out screencap -p > "$SHOTS/${3:-launch}.png"
$ADB logcat -d | grep -E "FATAL|AndroidRuntime" | head -20 || true
