# Releasing

## Versions

`version` in `package.json` (`x.y.z`) is the only version number. Android reads it in `android/app/build.gradle` (`versionName = x.y.z`, `versionCode = x*10000 + y*100 + z`); iOS gets it from `scripts/sync-native-version.mjs`; Settings shows it.

## Android release

From a clean working tree on `main`, in Git Bash:

```bash
scripts/android-release.sh patch "Fix the timer sound on Android 15"   # or minor / major / 1.4.0 / current
```

The script:
1. refuses to run without the signing key, with uncommitted changes, or without `gh` logged in;
2. bumps the version (`npm version … --no-git-tag-version`);
3. runs the typecheck, unit tests and content check;
4. builds the signed, minified release APK and verifies the signature;
5. commits `Release x.y.z`, tags `vx.y.z`, pushes, and creates the GitHub release with `Shpyhun-x.y.z.apk` attached.

Installed apps see the release on their next start (they check at most every 6 hours) or immediately from *Settings → Updates*.

Release notes are written in **English** (the repository language). Keep them short: what players notice.

## Before releasing

- [ ] Unit, content and web e2e tests pass.
- [ ] `node scripts/layout-sweep.mjs` shows no new issues.
- [ ] Device suite on the emulator passes (`node scripts/android-e2e.mjs`), plus `android-smoke-release.mjs` on the release APK.
- [ ] If the updater changed: `scripts/android-update-test.mjs` with an older build signed with the same key.
- [ ] CI is green on `main`.

## The signing key

`android/keystore/shpyhun-release.jks` and its passwords in `android/keystore/keystore.properties` sign every release. Android installs an update only when it is signed with the same key, and the in-app updater checks this too.

- It is never committed (`.gitignore`).
- **Keep an offline backup.** If it is lost, existing installs cannot be updated; players would have to uninstall (losing their modules unless they saved a backup) and install a new app.

## iOS

Not released yet; see [IOS.md](IOS.md) for the checklist. iOS versions come from the same `package.json` version.
