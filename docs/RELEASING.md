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

## Online rooms and older versions

Every phone in a room runs the rules, so two versions with different rules must not share one. Decide it for each online game before a release:

- **Mafia**: raise `MAFIA_ONLINE_V` (`src/games/mafia/online/logic.ts`). The lobby names the phones that need an update and the deal waits for them.
- **Bunker**: change `ROOM_TAG` (`src/games/bunker/online/logic.ts`). A phone with another tag leaves with «Кімнату створено в іншій версії застосунку»; version 1.5.0 says «Це код кімнати іншої гри».
- **Spy**: nothing to raise as long as a saved room of the last release still plays on.

## The signing key

`android/keystore/shpyhun-release.jks` and its passwords in `android/keystore/keystore.properties` sign every release. Android installs an update only when it is signed with the same key, and the in-app updater checks this too.

- It is never committed (`.gitignore`).
- **Keep an offline backup.** If it is lost, existing installs cannot be updated; players would have to uninstall (losing their modules unless they saved a backup) and install a new app.

## The web version

`.github/workflows/pages.yml` runs the CI checks, builds `dist/` and deploys it to GitHub Pages at <https://volodymyr-holovan.github.io/shpyhun/>. Once it is live, it runs on `v*` tags, so every Android release also updates the site, and by hand (*Actions → Pages → Run workflow*). Until the owner sets the repository variable `PUBLISH_WEB`, release tags skip it and nothing is published.

### Going live (once, the owner)

1. *Settings → Pages → Build and deployment → Source*: **GitHub Actions**.
2. *Settings → Environments → github-pages → Deployment branches and tags*: add a **tag** rule `v*`. GitHub allows only the default branch there at first and would reject release tags.
3. *Settings → Secrets and variables → Actions → Variables*: add `PUBLISH_WEB` = `true`, so release tags publish the site too. Then *Actions → Pages → Run workflow* on `main` for the first deploy.
4. Open the address on a real iPhone and an Android phone: deal a round, try it in flight mode, send a room link through Telegram.
5. Add a file `.env.production` with the line `VITE_PUBLIC_URL=https://volodymyr-holovan.github.io/shpyhun/` and commit it. From the next release the Android app shares room links too. Without it the app shares only the code, as before.

### The address

`VITE_PUBLIC_URL` is the build's public address. It goes into shared links, the preview tags for chats and the menu's share button. The build uses relative paths, so the same `dist/` works at a domain root or in a subfolder. For a custom domain set the repository variable `PUBLIC_URL` (*Settings → Secrets and variables → Actions → Variables*), which overrides the default in `pages.yml`, and update `.env.production`. Players' modules are stored per address: after a move they stay behind at the old one, so decide on a domain early.

### Updates on the site

Open pages keep running the version they started with. The new one installs in the background and the menu offers «Оновити», so a deployment never breaks a running round. `tests/e2e/web.spec.ts` checks this from a subfolder.

After changing the crow or the colours, run `node scripts/render-icons.mjs`: every icon and launch picture (web, Android, iOS) comes from the one drawing. After changing the menu, a game's tile or the list of games, run `node scripts/render-web-assets.mjs` with the dev server up: `public/preview.jpg` is a picture of the real menu.

## iOS

Not released yet; see [IOS.md](IOS.md) for the checklist. iOS versions come from the same `package.json` version.
