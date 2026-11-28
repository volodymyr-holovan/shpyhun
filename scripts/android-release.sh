#!/bin/bash
# Publish a new version of the Android app. Phones with the app installed see it on their
# next start (the app checks GitHub Releases at most every 6 hours, or at once from Settings).
#
#   scripts/android-release.sh patch "Що нового"     1.1.0 → 1.1.1
#   scripts/android-release.sh minor "Що нового"     1.1.0 → 1.2.0
#   scripts/android-release.sh 2.0.0 "Що нового"     exact version
#   scripts/android-release.sh current "Що нового"   publish package.json's version as is
#
# Needs: a clean git tree, gh logged in, android/keystore/ (the signing key; never in git).
set -euo pipefail
cd "$(dirname "$0")/.."

BUMP="${1:-patch}"
NOTES="${2:-Виправлення та покращення.}"

[ -f android/keystore/keystore.properties ] || { echo "Немає ключа підпису (android/keystore/). Без нього оновлення не встановиться поверх старої версії."; exit 1; }
[ -z "$(git status --porcelain)" ] || { echo "Спершу закомітьте зміни (git status не порожній)."; exit 1; }
gh auth status >/dev/null 2>&1 || { echo "gh не залогінений: gh auth login"; exit 1; }

if [ "$BUMP" != "current" ]; then
  npm version "$BUMP" --no-git-tag-version >/dev/null
fi
V=$(node -p "require('./package.json').version")
TAG="v$V"
if git rev-parse -q --verify "refs/tags/$TAG" >/dev/null; then
  echo "Тег $TAG уже існує. Збільште версію."
  exit 1
fi

echo "== Перевірки"
npm run typecheck >/dev/null
npx vitest run >/dev/null
npm run check:content >/dev/null

echo "== Збірка $V"
scripts/android-build.sh release >/dev/null
mkdir -p release
APK="release/Shpyhun-$V.apk"
cp android/app/build/outputs/apk/release/app-release.apk "$APK"
E:/Android/sdk/build-tools/36.0.0/apksigner.bat verify "$APK" >/dev/null

echo "== Публікація $TAG"
if [ -n "$(git status --porcelain)" ]; then
  git add -A
  git commit -q -m "Release $V"
fi
git tag -a "$TAG" -m "Шпигун $V"
git push -q origin HEAD
git push -q origin "$TAG"
gh release create "$TAG" "$APK" --title "Шпигун $V" --notes "$NOTES"
echo "Готово: $(gh release view "$TAG" --json url -q .url)"
