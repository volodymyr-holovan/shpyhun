# Releasing

## Versions

`version` in `package.json` (`x.y.z`) is the only version number. Android reads it in `android/app/build.gradle` (`versionName = x.y.z`, `versionCode = x*10000 + y*100 + z`); iOS gets it from `scripts/sync-native-version.mjs`; Settings shows it.

## Android release

From a clean working tree on `main`, in Git Bash:

```bash
scripts/android-release.sh patch "Fix the timer sound on Android 15"   # or minor / major / 1.4.0 / current
```

Google Play gets a bundle of its own, uploaded by hand: [PLAY-MARKET.md](PLAY-MARKET.md).

The script:
1. refuses to run without the signing key, with uncommitted changes, or without `gh` logged in;
2. bumps the version (`npm version … --no-git-tag-version`);
3. runs the typecheck, unit tests and content check;
4. builds the signed, minified release APK and verifies the signature;
5. commits `Release x.y.z`, tags `vx.y.z`, pushes, and creates the GitHub release with `Shpyhun-x.y.z.apk` attached.

Installed apps see the release on their next start (or when they are brought back after an hour), or immediately from *Settings → Updates*.

Release notes are written in **English** (the repository language). Keep them short: what players notice.

## Before releasing

- [ ] **Patch notes** of the version stand first in `src/core/news/notes/uk.ts`, `de.ts` and `en.ts`, and `core.news.strip` names its main news (`src/core/i18n/*/news.ts`). A list of lines is enough; a large version may have pages with pictures (`src/core/news/scenes.tsx`). The tests fail without them.
- [ ] Unit, content and web e2e tests pass.
- [ ] `node scripts/layout-sweep.mjs` shows no new issues.
- [ ] `node scripts/monkey.mjs` and `node scripts/monkey-online.mjs <game>` find nothing wrong (thousands of taps, on one phone and in a room); so does `node scripts/spoil.mjs` (starts with broken saved data).
- [ ] Device suite on the emulator passes (`node scripts/android-e2e.mjs`), plus `android-smoke-release.mjs` on the release APK.
- [ ] If the updater changed: `scripts/android-update-test.mjs` with an older build signed with the same key.
- [ ] CI is green on `main`.

## Online rooms and older versions

Every phone in a room runs the rules, so two versions with different rules must not share one. Decide it for each online game before a release:

- **Mafia**: raise `MAFIA_ONLINE_V` (`src/games/mafia/online/logic.ts`). The lobby names the phones that need an update and the deal waits for them.
- **Bunker**: change `ROOM_TAG` (`src/games/bunker/online/logic.ts`). A phone with another tag leaves with «Кімнату створено в іншій версії застосунку»; version 1.5.0 says «Це код кімнати іншої гри».
- **Spy**: a saved room of the last release must still play on. «Схоже слово» needs every phone to know it: each says `SPY_ONLINE_V` (`src/games/spy/online/logic.ts`) with its name, and the lobby names the ones to update.
- **All the other games**: change `ROOM_TAG` in the game's `online/logic.ts` (`artist-2`, `tlumach-2`, `telephone-1`, `justone-2`, `codenames-2`, `balderdash-1`, `fibs-2`; 1.12.0 changed five of them), as for Bunker.
- **Room codes**: 1.6.1 made them short. A room it creates cannot be entered from 1.6.0, whose field takes digits only; 1.6.1 enters rooms of both.

## The signing key

`android/keystore/shpyhun-release.jks` and its passwords in `android/keystore/keystore.properties` sign every release. Android installs an update only when it is signed with the same key, and the in-app updater checks this too.

- It is never committed (`.gitignore`).
- **Keep an offline backup.** If it is lost, existing installs cannot be updated; players would have to uninstall (losing their modules unless they saved a backup) and install a new app.

## The web version

Live since 23 December 2026 at <https://volodymyr-holovan.github.io/shpyhun/>. `.github/workflows/pages.yml` runs the CI checks, builds `dist/` and deploys it to GitHub Pages on every `v*` tag, so each Android release also updates the site. Visitors get the new version with their next visit, without being asked (docs/ARCHITECTURE.md, «Builds»). By hand: *Actions → Pages → Run workflow*, with the tag of the release that is out.

What makes it run, all in the repository's settings:

- *Pages → Build and deployment → Source*: **GitHub Actions**;
- *Environments → github-pages*: deployments are allowed from `main` and from tags `v*`;
- *Secrets and variables → Actions → Variables*: `PUBLISH_WEB` = `true`. Without it release tags skip the site.

Another host for `dist/` must not answer with `Vary: Origin`: the browser would then not find the files of the offline copy again, and the app would not open without a network. GitHub Pages does not.

To take the site down: *Settings → Pages → Unpublish site*, and delete `PUBLISH_WEB`.

Not checked yet on real phones: open the address on an iPhone and an Android phone, deal a round, try it in flight mode, send a room link through Telegram.

### The address

`VITE_PUBLIC_URL` is the build's public address, set in `.env.production` for every build, the Android app included. It goes into shared links, the preview tags for chats and the menu's share button. The build uses relative paths, so the same `dist/` works at a domain root or in a subfolder. For a custom domain set the repository variable `PUBLIC_URL` (*Settings → Secrets and variables → Actions → Variables*), which overrides the default in `pages.yml`, and update `.env.production`. Players' modules are stored per address: after a move they stay behind at the old one, so decide on a domain early.

### What a link shows

`index.html` is in **English**: the title, the description, the list for readers without JavaScript and the preview picture, for a messenger reads the page once and shows everybody the same, whatever their language. The app itself then opens in the language of the browser and takes the title, the name under the icon and the manifest (`manifest-<lang>.webmanifest`, made by the build) from it. Messengers keep a preview for days; Telegram's is renewed by sending the address to [@WebpageBot](https://t.me/WebpageBot).

### Links that open the app

Android opens a link to the site in the app by itself only when the site says the app is its own, in a file at the **root of the host**: `https://volodymyr-holovan.github.io/.well-known/assetlinks.json`. The root of a `github.io` address belongs to a repository named `volodymyr-holovan.github.io`, which does not exist yet. Until it does, players allow the links in the app's settings, and «Відкрити в застосунку» on the web join screen works without that.

The file names the package `com.volodymyrholovan.shpyhun` and the SHA-256 of the release certificate (`apksigner verify --print-certs` on a released APK). Android reads it when the app is installed or updated; `adb shell pm get-app-links com.volodymyrholovan.shpyhun` then says `verified`. An address with a custom domain needs the file there and the new host in `AndroidManifest.xml` and `DevicePlugin.LINK_HOST`.

### Updates on the site

Open pages keep running the version they started with. The new one installs in the background and the menu offers «Оновити», so a deployment never breaks a running round. `tests/e2e/web.spec.ts` checks this from a subfolder.

After changing the crow or the colours, run `node scripts/render-icons.mjs`: every icon and launch picture (web, Android, iOS) comes from the one drawing. After changing the menu, a game's tile or the list of games, run `node scripts/render-web-assets.mjs` with the dev server up: `public/preview-en.jpg` is a picture of the real menu with the English names of the games.

## The test version

The branch `test` is `main` plus what is being tried out: since 2 January 2027 the English version, later bots. Nothing on it reaches `main` without the owner's word. Whoever has the **testers' code** (*Settings → Tester code*) is moved to it and finds the way back in the same place (`src/core/platform/tester.ts`).

**The code.** One for everybody, ten symbols in two groups, written like room codes. The app holds only its PBKDF2 hash, and the code stands nowhere in this repository, commits and release notes included. `node scripts/tester-code.mjs` makes a new one, prints it once and writes its hash; commit that on `main` and release. Whoever is already in stays in. The app, the site and the branch are public, so the code is a sign on a door and not a lock: nothing secret goes on the branch.

**Numbers.** From 50 on, the last number belongs to test versions: 1.13.50, 1.13.51… follow 1.13.0 and its fixes, and 1.14.0 is newer than all of them. So an ordinary release with a new middle number takes testers along, and a tester who goes back to the ordinary version gets it with that release: Android installs nothing older.

| Where from | What the code does |
|---|---|
| Web | goes to `beta/` on the same site; every later start goes there too. The ordinary page and the test page share the saved data, so neither may write what the other cannot read |
| APK from GitHub | the updater offers the newest release tagged `test-x.y.z` (read from the releases feed, `UpdaterPlugin.testRelease`), signed with the same key |
| Google Play | nothing yet: an app from Play may not update itself past Play. Once the app is there, the code opens the page where testers join a testing track |
| App Store | nothing yet: a beta belongs in TestFlight, the code will open its public link |

To publish one:

1. On `test`: `git merge main`, raise the version (`npm version 1.13.51 --no-git-tag-version`), write its patch notes in every language.
2. `scripts/android-release.sh current "What is new"` from the branch `test`: it tags `test-x.y.z` and publishes a pre-release, which phones without the code are not offered.
3. The site: `gh workflow run pages.yml --ref vX.Y.Z` with the tag of the release that is out. `pages.yml` always builds the branch `test` into `beta/` beside it.

To end a test: delete the branch `test` on GitHub and run step 3. Testers' starts then open the ordinary page again.

## iOS

Not released yet; see [IOS.md](IOS.md) for the checklist. iOS versions come from the same `package.json` version.
