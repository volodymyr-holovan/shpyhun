#!/bin/bash
# Build the web app, copy it into the Android project and assemble the APK(s).
# Usage: scripts/android-build.sh [debug|release|both]
set -e
cd "$(dirname "$0")/.."
source scripts/android-env.sh
npm run build >/dev/null
npx cap sync android >/dev/null
node scripts/android-postsync.mjs >/dev/null
cd android
case "${1:-both}" in
  debug) T=assembleDebug ;;
  release) T=assembleRelease ;;
  *) T="assembleDebug assembleRelease" ;;
esac
./gradlew.bat $T --console=plain -q 2>&1 | grep -vE "^w: |flatDir|^$" || true
ls -la app/build/outputs/apk/*/app-*.apk
