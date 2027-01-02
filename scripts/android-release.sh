#!/bin/bash
# Publish a new version of the Android app. Phones with the app installed see it on their
# next start (the app checks GitHub Releases at most every 6 hours, or at once from Settings).
#
#   scripts/android-release.sh patch "What changed"     1.1.0 → 1.1.1
#   scripts/android-release.sh minor "What changed"     1.1.0 → 1.2.0
#   scripts/android-release.sh 2.0.0 "What changed"     exact version
#   scripts/android-release.sh current "What changed"   publish package.json's version as is
#
# On the branch `test` it publishes a test version (docs/RELEASING.md): the tag is test-x.y.z with z from 50 on,
# and the release a pre-release that only phones with the testers' code are offered.
#
# Needs: a clean git tree, gh logged in, android/keystore/ (the signing key; never in git).
set -euo pipefail
cd "$(dirname "$0")/.."

BUMP="${1:-patch}"
NOTES="${2:-Fixes and improvements.}"

[ -f android/keystore/keystore.properties ] || { echo "Signing key missing (android/keystore/): without it the update will not install over existing versions."; exit 1; }
[ -z "$(git status --porcelain)" ] || { echo "Commit your changes first (git status is not clean)."; exit 1; }
gh auth status >/dev/null 2>&1 || { echo "gh is not logged in: run gh auth login"; exit 1; }

if [ "$BUMP" != "current" ]; then
  npm version "$BUMP" --no-git-tag-version >/dev/null
fi
V=$(node -p "require('./package.json').version")
BRANCH=$(git rev-parse --abbrev-ref HEAD)
case "$BRANCH:${V##*.}" in
  test:[5-9][0-9]) TAG="test-$V"; KIND=(--prerelease --latest=false) ;;
  test:*) echo "A test version ends in 50…99 (docs/RELEASING.md), not $V."; exit 1 ;;
  *:[5-9][0-9]) echo "$V is the number of a test version: release it from the branch test."; exit 1 ;;
  *) TAG="v$V"; KIND=(--latest) ;;
esac
if git rev-parse -q --verify "refs/tags/$TAG" >/dev/null; then
  echo "Tag $TAG already exists. Bump the version."
  exit 1
fi

echo "== Checks"
npm run typecheck >/dev/null
npx vitest run >/dev/null
npm run check:content >/dev/null

echo "== Build $V"
scripts/android-build.sh release >/dev/null
mkdir -p release
APK="release/Shpyhun-$V.apk"
cp android/app/build/outputs/apk/github/release/app-github-release.apk "$APK"
source scripts/android-env.sh
APKSIGNER="$(ls -d "$ANDROID_HOME"/build-tools/*/ | sort -V | tail -1)apksigner"
[ -f "$APKSIGNER.bat" ] && APKSIGNER="$APKSIGNER.bat"
"$APKSIGNER" verify "$APK" >/dev/null

echo "== Publish $TAG"
if [ -n "$(git status --porcelain)" ]; then
  git add -A
  git commit -q -m "Release $V"
fi
git tag -a "$TAG" -m "Shpyhun $V"
git push -q origin HEAD
git push -q origin "$TAG"
gh release create "$TAG" "$APK" "${KIND[@]}" --title "Shpyhun $V" --notes "$NOTES"
echo "Done: $(gh release view "$TAG" --json url -q .url)"
