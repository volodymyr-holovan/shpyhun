#!/bin/bash
# Install an APK on the running emulator/device, launch it, screenshot after $2 seconds.
# Usage: scripts/android-run.sh debug|release [seconds] [shot-name]
ADB=/e/Android/sdk/platform-tools/adb
APK="/d/Projects/Spyfall/android/app/build/outputs/apk/$1/app-$1.apk"
PKG=com.volodymyrholovan.shpyhun
$ADB install -r "$APK" 2>&1 | tail -1 | grep -q Success || { $ADB uninstall $PKG >/dev/null; $ADB install "$APK" 2>&1 | tail -1; }
$ADB shell am force-stop $PKG
$ADB logcat -c
$ADB shell monkey -p $PKG -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
sleep ${2:-6}
mkdir -p /e/Android/shots/spy
$ADB exec-out screencap -p > /e/Android/shots/spy/${3:-launch}.png
$ADB logcat -d | grep -E "FATAL|AndroidRuntime|Capacitor|chromium" | grep -v "^--" | head -20
