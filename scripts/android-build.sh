#!/bin/bash
# Build the web app, copy it into the Android project and assemble the APK(s).
# Usage: scripts/android-build.sh [debug|release|both|play]   (play: the bundle for Google Play, docs/PLAY-MARKET.md)
set -e
cd "$(dirname "$0")/.."
source scripts/android-env.sh
npm run build >/dev/null
npx cap sync android >/dev/null
node scripts/android-postsync.mjs >/dev/null
cd android
case "${1:-both}" in
  debug) T=assembleGithubDebug ;;
  release) T=assembleGithubRelease ;;
  play) T=bundlePlayRelease ;;
  *) T="assembleGithubDebug assembleGithubRelease" ;;
esac
./gradlew.bat $T --console=plain -q 2>&1 | grep -vE "^w: |flatDir|^$" || true
ls -la app/build/outputs/apk/github/*/app-*.apk app/build/outputs/bundle/*/*.aab 2>/dev/null || true
