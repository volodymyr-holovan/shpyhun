# Development

Read [CLAUDE.md](../CLAUDE.md) (rules) and [ARCHITECTURE.md](ARCHITECTURE.md) (code layout) first.

## Setup

```bash
npm ci
npm run dev        # Vite dev server, http://localhost:5173
```

To try the app on real phones in the same Wi-Fi, run `npm run dev:phones`. It serves HTTPS on port 5443 with a self-signed certificate made once with `openssl` into the git-ignored `.dev-cert/`, and prints the addresses to open. Accept the certificate warning on each phone. HTTPS is required because online play uses WebCrypto, which browsers allow only on HTTPS or localhost. On one computer, several "phones" can be simulated with `http://p1.localhost:5173/`, `http://p2.localhost:5173/` and so on: each origin has its own storage.

`.npmrc` sets `legacy-peer-deps=true`. Node 22 is required (Capacitor 8).

## Checks

| Command | What it checks |
|---|---|
| `npm run typecheck` | TypeScript, including every i18n key |
| `npm test` | unit tests: engine, pool, store, modules, text, i18n-dependent output, scale, updater |
| `npm run check:content` | built-in modules, cards and words of every game: schema, duplicates, typography, taboos (`node scripts/check-content.mjs starts` lists «Alias» words that begin alike) |
| `node scripts/facts-check.mjs <category> [--all]` | the facts of «Брехалище» (`docs/facts/`): their form, and the passage of the source that proves each one, for somebody to read. `npm run facts` then writes the game's files |
| `npx playwright test --project=android-chrome --project=iphone-webkit --project=desktop-chrome` | e2e game flows in three browser engines (builds and serves on :4174) |
| `node scripts/fit-check.mjs [spy\|bunker\|tlumach\|artist\|telephone\|justone\|codenames\|balderdash\|fibs]` | every built-in location, card and word on its screen at 320×515, 320×568 and 360×640: nothing may overflow or scroll (needs `npm run dev`; the page's clock runs eight times faster, so a game takes under a minute or two) |
| `node scripts/jump-check.mjs [url] [chrome\|webkit\|desktop] [slowdown]` | taps through every game and follows each box frame by frame: nothing may change its place or size once a screen is drawn (needs `npm run dev`; «plus» in «Мафія», «Alias» and «Зайвий художник» is reported because the text itself changes) |
| `node scripts/layout-sweep.mjs [outDir] [filter]` | every screen and sheet at 12 viewport sizes: horizontal overflow, scrolling on screens that must fit, clipped text, overlapping elements; saves screenshots (needs `npm run dev`; uses the `window.__shpyhun` hook that dev builds expose) |
| `node scripts/layout-sweep.mjs [outDir] [filter] insets` | the same with safe areas of real phones (camera island, home indicator, landscape cutouts): nothing readable or tappable may sit under them |
| `node scripts/layout-sweep.mjs <outDir> [filter] still [base=url]` | the same cards and names every time: run it on two versions (`base=` for the other one) and compare the pictures after moving styles |
| `node scripts/monkey.mjs [filter] [seed=1] [rounds=5] [jobs=2] [slow=4] [calm]` | a stress test: from every state of the sweep it taps everything hundreds of times between two frames, drags several fingers about, turns the phone, presses back, sends the app away and calls it back, then checks for errors, cards left open, a back button that disagrees with the screen, a saved game that differs from the one played, anything left behind (needs `npm run dev`, and no edits meanwhile: a hot update reloads the page). Rooms have theirs in `tests/unit/online-stress.test.ts` |
| `node scripts/monkey-online.mjs [game] [phones=4] [rounds=3] [seed=1] [limit=100] [say=1]` | the same for rooms: real pages in one room over the local fake relay, everybody tapping while phones lose the network, are reloaded, put away and turned; then all of them must hold the same game within a minute, although each relay refuses what is over `limit` messages a minute, as public ones do. About 40 s a game |
| `node scripts/spoil.mjs [filter] [seed=1] [times=60] [jobs=3]` | starts a production build with saved data that has been spoiled on purpose (cut short, other types, doubled lists, thousands of letters) for a game in progress of every game: the menu must open, the game must be playable, nothing may throw. Needs `npm run dev` for making the data and `npm run build && npm run preview` for the start. About 3 min |

The online e2e spec (`tests/e2e/online.spec.ts`) plays rooms with several browser contexts against a local fake relay (`tests/e2e/relay.ts`). Only those test contexts redirect the sockets and bypass the CSP; the shipped CSP lists the public relays only.

`tests/e2e/web.spec.ts` covers the web version: room links over the same fake relay, with `dist/` served from a subfolder as on GitHub Pages and every request to the host recorded. To try that by hand: `npm run build && npx vite preview --base /shpyhun/`.

CI (`.github/workflows/ci.yml`) runs the typecheck, unit tests, content check and builds (web, Android debug, iOS simulator) on every push.

## Android

Tool paths come from `scripts/android-env.sh`, which defaults to Android Studio's SDK location and Gradle's JDK 21 and reads machine-specific overrides from the git-ignored `scripts/android-env.local.sh` (`ANDROID_HOME`, `JAVA_HOME`, `GRADLE_USER_HOME`, `DEVICE_SHOTS`). Use Git Bash and `source scripts/android-env.sh` before the device scripts.

```bash
scripts/android-build.sh debug|release|both   # web build → cap sync → Gradle
scripts/android-run.sh debug 8                # install on the running emulator, launch, screenshot after 8 s
node scripts/android-e2e.mjs                  # device suite: real taps through adb, assertions through DevTools (debug build)
node scripts/android-e2e.mjs tour <tag>       # screenshots of the main screens in the current display configuration
node scripts/android-e2e.mjs tlumach          # «Alias»: real touches, blocked screenshots, 90 s in the background cost no time
node scripts/android-e2e.mjs artist           # «Зайвий художник»: lines drawn with real touches, the edge gesture, blocked screenshots
node scripts/android-e2e.mjs telephone        # «Зіпсований телефон»: drawing, the keyboard under a drawing, the work kept while the app is away
node scripts/android-e2e.mjs justone|codenames|balderdash|fibs  # each of the four with real touches: the keyboard, covers, what may be photographed, a slip away and back
node scripts/android-e2e.mjs keyboard         # on-screen keyboard over the names field
node scripts/android-e2e.mjs online <spy|mafia|bunker|justone|codenames|balderdash|fibs>  # online play over the public relays: the app creates a room, headless browsers join it
node scripts/android-e2e.mjs bars             # the phone's own bars wear the colour of each game
node scripts/android-smoke-release.mjs        # smoke test of the signed release build (no DevTools there)
node scripts/android-update-test.mjs <ver>    # an older signed build must update itself from GitHub
```

Start the emulator with `scripts/android-emulator.sh` (in the background). It runs the host GPU without Vulkan, because the Vulkan path crashes the emulator on this machine and the software GPU (`swiftshader_indirect`) crashes it in long Mafia deals (an access violation in SwiftShader's shader JIT, exit code 139; the app itself stays healthy). On a machine without a usable GPU, set `EMU_GPU=swiftshader_indirect`. It keeps the emulator's temporary files on `EMU_TMP` (set in `android-env.local.sh`). A crashed emulator leaves `hardware-qemu.ini.lock` and `multiinstance.lock` in the AVD folder, and the next start then crashes at once; the script removes them when no emulator is running.

Keep the AVD and its data off a nearly full system drive. An AVD whose `config.ini` says `disk.dataPartition.path = <temp>` writes its 6 GB data partition into the system temp folder. When that drive fills up mid-game, the emulator dies with exit code 139, typically while the app decodes the role-card images in the deal. The fix:

- give the data partition a file next to the AVD (`disk.dataPartition.path = <avd dir>/userdata-qemu.img`);
- put the AVDs on a roomy drive (`ANDROID_AVD_HOME`, and the `path=` in `~/.android/avd/<name>.ini`);
- turn Vulkan off for every launch in `~/.android/advancedFeatures.ini` (`Vulkan = off`).

`node scripts/android-e2e.mjs mafia-stress` deals three games of 12 with real touches and checks memory, logcat crashes and renderer kills. Simulate other displays on the same emulator with `adb shell wm size 1600x2560; adb shell wm density 320` (10" tablet) and `adb shell wm size reset; adb shell wm density reset` afterwards.

Notes:
- The emulator image is `userdebug`, so every WebView there is debuggable; release builds are not (`run-as` refuses them).
- Playwright cannot attach to an Android WebView; the device scripts speak the DevTools protocol directly.

## iOS

See [IOS.md](IOS.md). On Windows only `npm run ios:sync` (copy + version sync) is possible; CI compiles the project on macOS.

## Writing code

- UI text: always `t()` / `tn()` ([I18N.md](I18N.md)).
- New screens: check them with the layout sweep at 320 px and on a tablet before committing.
- Secret information: only on routes the game declares in `isSecret`, only inside the reveal mechanics.
- Stored data: parse defensively, cap sizes, never trust imported files.
- Keep commits in English, imperative, with the why in the body.
