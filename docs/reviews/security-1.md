# Security review 1: «Шпигун» PWA

> Historical review record (written before the code moved to src/core and src/games/spy).

Date: 2026-11-28. Scope: `vite.config.ts`, `index.html`, `public/*`, `src/sw.js`, `src/main.tsx`, `src/app.tsx`, `src/platform.ts`, `src/state/*`, `src/logic/*`, `src/game/*`, `src/data/builtin.ts`, `src/ui/*` (including the new `slab.ts` and the layer stack in `nav.ts`), `src/screens/**`, `src/styles/*.css`, `package.json`, `package-lock.json`, `.npmrc`. This was a read-only review: no project files were changed.

How the claims were checked:
- `src/logic` and `src/ui/slab.ts` were bundled with esbuild into the scratchpad and timed with adversarial inputs in Node 22.
- Store round-trips were tested with a scratch vitest file that imports `src/state/store.ts`.
- A production build was written to a scratch `outDir` and served with `vite preview`. It was loaded in the browser pane to check for CSP violations, the DOM while a card is hidden and shown, what localStorage holds, and how the app behaves when the storage quota is full.
- `npm audit` and `npm audit --omit=dev` were run, and the lockfile was inspected.

Anything that was not verified at runtime is marked **(by reading)**.

## Summary

| # | Severity | Finding |
|---|---|---|
| 1 | Medium | Quadratic-time parsing (ReDoS / CPU DoS) on import, paste and backup restore: a 1 MB shared file freezes the tab for minutes |
| 2 | Medium | A resumed game truncates the public location list to 100 entries, so the answer is missing in 81% of resumes with all built-ins |
| 3 | Medium | A shared module can make every civilian's card look exactly like the spy card ("Ти шпигун" / "Тема невідома") |
| 4 | Medium | When the storage quota is full, all saved data is hidden and the app says storage is unavailable, so the user cannot back it up |
| 5 | Low | No error boundary and no boot-failure fallback: any render or boot exception gives a blank screen |
| 6 | Low | The service worker precache can capture a stale `index.html` from the HTTP cache, breaking the app offline |
| 7 | Low | The service worker will register inside a Capacitor Android WebView (`https://localhost`) and serve stale shells after app updates |
| 8 | Low | A maxed-out library cannot be restored from its own backup (1.5 MB file cap) |
| 9 | Low | Big pools: slab measuring takes seconds on every hand-over, and the full list is rewritten to localStorage on every game step |
| 10 | Low | CSP gaps: `frame-ancestors` cannot be set by meta, `blob:` is unnecessary, `default-src` could be `'none'`, no Trusted Types |
| 11 | Low | `windows-1251` fallback turns any non-UTF-8 file (UTF-16, binary, one stray byte) into importable mojibake |
| 12 | Low | Homoglyphs and combining-mark stacks pass `cleanLine` / `dedupeKey` |
| 13 | Info | The role, location and spy names are in plaintext localStorage (`shpyhun.v1.game`, `history`) |
| 14 | Info | History weighting gives players a statistical hint (recent locations and last spies are less likely) |
| 15 | Info | Small robustness items: SW registration can miss `load`, `pickTextFile` never settles without the `cancel` event, the manifest icons are missing, and there is no periodic update check |
| 16 | Info | Supply chain is clean; note `legacy-peer-deps` and install scripts |

---

## 1. Medium: quadratic-time parsing on import, paste and backup restore

**Where**
- `src/logic/text.ts:46`: `ORPHAN_JOINERS = /(^|\s)[J]+|[ZWJ/ZWNJ]+(?=\s|$)/gu`. The second alternative is O(n²) on a long run of ZWJ/ZWNJ that is not followed by a space.
- `src/logic/modules.ts:41`: `TRAILING_PUNCT = /[\s.,;:]+$/`. This is O(n²) on a long run of `.,;:` that is followed by another character. Chrome's irregexp retries the match from every start position.
- `src/logic/modules.ts:73-80`: `tidy()` removes one list marker per loop iteration and copies the whole string each time, so `"* * * * …x"` or `"1) 1) 1) …x"` costs O(n²).
- `src/logic/modules.ts:299`: `cur.body.every(b => b.trim() === '')` runs for every `>` line. Thousands of blank lines followed by thousands of `>` lines under a `#` heading cost O(n²).
- `src/logic/modules.ts:84`: `cleanItem` calls `cleanLine(raw, Number.MAX_SAFE_INTEGER)`. The full, uncapped line goes through every regex above, and the cap is only applied afterwards.

**Measured** (Node 22, the same V8 engine as Chrome / Android WebView):

| Input | 20k chars | 80k–100k chars | Extrapolated to the 1 M-char import limit |
|---|---|---|---|
| `'a' + ZWJ×N + 'b'` (cleanLine) | 0.84 s | 21 s (100k) | ~35 min |
| JSON `["a" + ZWJ×N + "b"]` (import) | 1.7 s | 27 s (80k) | ~70 min |
| `'a' + '.'×N + 'x'` (import, text) | 0.35 s | 9.3 s (100k) | ~15 min |
| `'* '×N/2 + 'x'` (tidy loop) | 0.22 s | 5.4 s (100k) | ~9 min |
| `# A` + N blank lines + N/2 `>` lines | 2.0 s | 16 s (80k) | ~40 min |

Linear inputs (20k–80k normal lines, deeply nested JSON, `__proto__` keys) all parse in under 0.5 s.

**Exploit.** Someone sends a module file (or text) through a messenger. The size checks pass: the file is under 1.5 MB, `parseImport` allows 1 M characters, and `PasteSheet` allows 1 M characters. The victim taps «Імпорт» and the main thread freezes. `ImportSheet` parses a picked file at once (`setTimeout(…, 0)`), and `PasteSheet` re-parses synchronously on every keystroke (`useMemo`, `PasteSheet.tsx:120-123`). The browser then shows "Page unresponsive" or the mobile OS kills the tab. A backup file does the same before the confirmation dialog appears, because `readBackup` → `parseUserModule` → `cleanList` → `cleanItem` runs on uncapped strings. Nothing is persisted, so a reload recovers. That keeps this at Medium rather than High, but the import path is the app's main way to receive outside content.

**Fix** (all of it is cheap):
1. Cap each raw item before any regex work. At the top of `cleanItem`, use `raw = raw.slice(0, 256)`. `tooLong` still works because 256 is greater than 40. In `cleanLine`, when `max` is finite, apply `input = input.slice(0, max * 8 + 64)` before `normalize`.
2. Make the two regexes linear. Both replacements below matched the original output on 300,000 random fuzz strings over `{a, space, tab, ZWNJ, ZWJ, VS16, '.', ',', 'б'}` and ran in 1–8 ms on 1 M-character inputs:
   ```ts
   // text.ts: replace ORPHAN_JOINERS
   const LEAD_JOINERS = new RegExp(`(^|\\s)[${JOINERS}]+`, 'gu');
   const ZW_RUN = new RegExp(`[${ZW_JOINERS}]+`, 'gu');
   const dropOrphanJoiners = (s: string) =>
     s.replace(LEAD_JOINERS, '$1').replace(ZW_RUN, (m, off: number, str: string) => {
       const next = str[off + m.length];
       return next === undefined || /\s/u.test(next) ? '' : m;
     });
   // modules.ts: replace TRAILING_PUNCT
   const trimTrailingPunct = (s: string) =>
     s.replace(/[\s.,;:]+/g, (m, off: number, str: string) => (off + m.length === str.length ? '' : m));
   ```
3. In `importSections`, keep a `bodyHasText` boolean on each `Section` instead of calling `cur.body.every(...)`.
4. Make the `tidy()` loop safe. The cap in step 1 bounds it. Alternatively, make `LIST_MARKER` remove a whole run of markers in one pass: `^(?:\s*(?:marker))+`.
5. Optionally, debounce `PasteSheet` the way `ImportSheet` is debounced, and run `parseImport` in a module Worker (`worker-src 'self'` already allows that).
6. Add regression tests that run each input above at 1 M characters with a time budget, for example under 500 ms.

## 2. Medium: a resumed game loses the answer from the public list

**Where.** `src/game/engine.ts:189-193` always freezes the public list into the game, and with `listSize: 0` that list is the whole pool. `src/state/store.ts:258` parses it back with `strArr(list, 100)`, so only the first 100 entries are kept, sorted alphabetically.

**Verified.** All 20 built-in modules give a 480-location pool. In 300 `startGame()` → JSON → `parseGame()` round trips, the location was missing from the resumed `list` in **243 cases (81%)**. A user pool can hold up to 20,480 locations.

**Effect.** After a reload or a crash mid-game («Продовжити»), the spy's list («Локації») is 100 alphabetically-first places and usually lacks the answer. The spy cannot win, and anyone who knows the rule learns that the answer sorts after the hundredth entry. The slab size is also recomputed from a different list after the resume (`RoleCard.tsx:32`). A crafted or corrupt `list: [""]` gives `[]`, which is truthy, so `useRoundList` returns an empty list.

**Fix.** In `parseGame`:
- Use a cap of `LIMITS.totalLocations + BUILTIN_MODULES.length`, or store `list` only when `listSize > 0` and keep `null` (rebuild from `moduleIds`) otherwise.
- After cleaning, if `list` is empty, set it to `null`.
- If `list` does not include `location` (compare by `dedupeKey`), add it and re-sort with `sortUk`.

Add a test that round-trips a game with more than 100 locations.

## 3. Medium: a shared module can make civilian cards look like spy cards

**Where.** `src/game/engine.ts:242-252` defines the spy card as `title: 'Ти шпигун'` with the note `'Тема невідома'`. `src/screens/game/RoleCard.tsx:51` decides which hint to show with `card.title === SPY_TITLE`. `cleanList` and `sanitizeModule` reserve nothing: `parseImport('# Тема невідома\nТи шпигун\nБанк')` imports both lines as they are (verified).

**Exploit.** A prank or malicious module named «Тема невідома» contains the location «Ти шпигун». It can also contain «ТИ ШПИГУН» or «Ти  шпигун», which look the same because the slab renders uppercase. When that location is dealt, every civilian gets a card identical to the spy card, including the spy hint line, because the hint is chosen by string comparison. The round is ruined, and players can be steered into accusing each other.

**Fix.**
- Return the role explicitly: `cardFor(...)` should return `{ title, note, spy: boolean }`, and `RoleCard` should use `card.spy`, never a title comparison.
- In `cleanList`, reject items whose `dedupeKey` equals `dedupeKey(SPY_TITLE)` or contains `dedupeKey('шпигун')`.
- Reject a module name or description whose `dedupeKey` equals `dedupeKey('Тема невідома')` (for example, rename it to «… (модуль)»).
- Report these items in `ParsedList` as rejected so the UI can say why.

## 4. Medium: a full storage quota hides all saved data

**Where.** `src/state/storage.ts:15-22`. `localBackend()` probes by writing a key. When the origin is at quota, `setItem` throws `QuotaExceededError`, the probe returns `null`, and `openStorage` switches to `memoryBackend()` and never reads the real data.

**Verified in the browser.** I saved a user module, filled localStorage to quota with filler keys, and reloaded. The home screen said «Браузер не дозволяє зберігати дані: налаштування й модулі зникнуть після закриття». The library did not show the module, although `localStorage['shpyhun.v1.mod:u-test']` was still there. «Зберегти копію» then exports the empty in-memory state, so the user cannot rescue their data from inside the app. One plausible way to reach this state is the accumulation of `corrupt:*` copies (`storage.ts:137-139`, up to 200 KB each and never pruned), or a page sharing the origin.

**Fix.**
- Probe by reading. Wrap `localStorage.length` / `getItem` in try/catch. If reads work but the probe write fails with `QuotaExceededError`, still return `readAll()`, keep the local backend, and report `'quota'`, not `'unavailable'`.
- Prune `corrupt:*` keys: keep at most 3, or drop those older than 30 days at boot.
- When `quota` is reported, offer «Зберегти копію» prominently.
- A write that fails is currently dropped (`storage.ts:105`). Keep it in `pending` so the next flush retries it.

## 5. Low: no error boundary, so any exception gives a blank screen

**Where.** `src/main.tsx:17-29` runs `void start()` with no `.catch`, and there is no `componentDidCatch` or `ErrorBoundary` anywhere (`grep` found none). In Preact, an exception thrown during render unmounts the whole tree. If anything in `bootStore`, `applyTheme` or `initNav` throws, `render()` is never called. For example, `MediaQueryList.addEventListener` does not exist before Safari 14, and `history.pushState` can throw in some embedded or sandboxed contexts. Either way the user sees an empty page with no way back.

**Fix.**
- Wrap `<App/>` in a small class component with `componentDidCatch`. It should show «Щось пішло не так» with a «Перезавантажити» button and a «Зберегти копію» button (call `flush()` first).
- Add `start().catch(showFatal)`, where `showFatal` renders a static fallback with `textContent`.
- Add `window.addEventListener('error' / 'unhandledrejection')` handlers that only flush storage.

## 6. Low: the service worker precache can capture a stale shell from the HTTP cache

**Where.** `src/sw.js:7` runs `cache.addAll(ASSETS)`. These requests go through the browser HTTP cache by default. If the host serves `index.html` with any caching (a CDN default or `max-age`), a new worker can precache an old `index.html` that references old hashed bundles. Those bundles are not in the new `ASSETS`, and the old cache is deleted on activate. Offline, the navigation then returns the stale shell, its script 404s, and the screen is blank. **(by reading)**: the SW could not register in the embedded preview browser ("unknown error fetching the script"), so the SW was not exercised at runtime.

**Fix.** Use `cache.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' })))`. Optionally, check after install that every asset URL in the cached `./` is in `ASSETS`. Serve `sw.js` and `index.html` with `Cache-Control: no-cache`.

Other service-worker observations, all **(by reading)**:
- Cache poisoning is not possible from runtime traffic. Only same-origin GET requests are handled, runtime responses are never written to the cache, and only `shpyhun-*` caches are deleted.
- The worker is scoped to `./`.
- Updates are gated on a user tap (`skip-waiting`).
- An installed app that is never closed keeps the old version until the user taps «Оновити» or all clients close. There is no `reg.update()` on `visibilitychange` (see 15).

## 7. Low (future Capacitor): the service worker registers inside the Android WebView

**Where.** `src/ui/sw-register.ts:10` only skips non-`http(s):` origins. Capacitor 6 and later serve Android apps from `https://localhost` by default, so the worker registers there (iOS uses `capacitor://` and is skipped). After a Play Store update, the old worker keeps serving the cached shell until the update prompt is accepted. This is the well-known "Capacitor app shows the old version" problem, and a release could mix assets from two versions.

**Fix.** Skip registration when `window.Capacitor?.isNativePlatform?.()` is true, or set `isNative` in `platform.ts` and check it. In native builds, also unregister any existing worker.

## 8. Low: a maxed-out library cannot be restored from its own backup

**Where.** `src/platform.ts:73` sets `MAX_FILE_BYTES = 1_500_000`. `src/state/store.ts:745-760` writes `makeBackup()` with `JSON.stringify(…, null, 1)`. At the documented limits (20,000 locations × 40 Cyrillic characters), each location line takes about 87 bytes in UTF-8, so the backup is about 1.74 MB and is rejected as «Файл завеликий». The JSON export from «Експорт усіх моїх» (indent 2) can likewise exceed `LIMITS.importChars = 1_000_000`. This hits only near the limits, but the failure is data loss.

**Fix.**
- Allow larger files for backups (for example 4 MB) by passing a limit into `pickTextFile`.
- Write backups without indentation.
- Give `readBackup` its own character cap, applied before `JSON.parse`.
- Add a test that a backup built at `LIMITS` still restores.

## 9. Low: performance cliffs with big pools

- `src/screens/game/RoleCard.tsx:24-39` and `src/ui/slab.ts:126-147`: `slabSpec` lays out every text in the public list, for up to about 31 font sizes. `<Deal key={id-dealIdx}>` (`Game.tsx:87`) remounts on every hand-over, so this runs again for each player and on every resize. With 20,000 locations it takes 1.9 s in Node using the fallback width function. In a real browser it calls `measureText`, and the width cache clears at 5,000 entries (`slab.ts:41`), so it thrashes. Every hand-over janks. **Fix:** compute the spec once per game, keyed by `g.id` and `measure`, in a module-level memo or the store. Dedupe tokens before measuring (the widest token and line count only depend on unique texts), and raise the cache size or key it per game.
- `src/state/store.ts:370-374`: the whole `game`, including a `list` of up to 20,000 strings (about 1 MB of JSON), is written synchronously to localStorage on every `recordOpen`, `dealNext`, check and timer action. **Fix:** do not persist the list when it is the full pool (see 2), or write it once under its own key.

## 10. Low: CSP (`vite.config.ts:32-53`)

The current policy is `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'`.

**Verified**:
- The built `index.html` has no inline script, `<style>` or `style=` attribute.
- At runtime, a `securitypolicyviolation` listener and the console recorded no violations through the home screen → deal → reveal flow.
- Preact applies style objects through CSSOM (`style.setProperty` / `style.cssText`), which `style-src 'self'` does not block. The same applies to `FitText`, `theme.ts` and the textarea in `copyText`.
- `data:` in `img-src` is required by the CSS `mask` / `--mark` SVG data URIs in `components.css:58-59`, `screens.css:101-102` and `game.css:312`.
- The fonts are local `woff2` files, so `font-src 'self'` is enough.

Gaps:
- `frame-ancestors` (and `report-uri` / `sandbox`) are ignored in a `<meta>` CSP, so the app can be framed. The practical risk is clickjacking «Скинути все», although it needs a 1.5 s hold. **Fix:** on the static host, send `Content-Security-Policy: frame-ancestors 'none'` (or `X-Frame-Options: DENY`) as a real header. Ideally send the whole policy as a header.
- `blob:` in `img-src` appears unnecessary. `saveFile` only uses the blob URL for an `<a download>` click, which is a download and not an image fetch. Remove it and test a download.
- Tighten further: `default-src 'none'` (all needed directives are already explicit), `connect-src 'none'` (the page never fetches; the SW's own fetches are not governed by the page's meta CSP), and `frame-src 'none'`.
- Trusted Types: the bundle reaches `innerHTML` only through Preact's `dangerouslySetInnerHTML` branch, which the app never uses. `require-trusted-types-for 'script'; trusted-types 'none'` should therefore be compatible. It is enforced in Chromium and Android WebView. Add it, and run the e2e suite against the production build.
- The dev server has no CSP, which is expected. Run the e2e suite against `vite preview` at least once per release so CSP regressions are caught.

## 11. Low: the `windows-1251` fallback (`src/platform.ts:108-118`)

Any buffer that is not valid UTF-8 is decoded as windows-1251, which maps every byte. As a result:
- A UTF-16 file (Notepad's "Unicode", with BOM `FF FE`) becomes alternating garbage and NUL characters. `cleanLine` strips the NULs, so the result is "А?Е?…"-style junk.
- An image or PDF imports as hundreds of garbage "locations", up to the cap.
- A UTF-8 file with a single stray byte turns all of its Cyrillic into mojibake («Ð°…»).

No security impact (Preact escapes everything), but it is a data-quality trap.

**Fix.**
- Detect BOMs first: `EF BB BF` → UTF-8, `FF FE` / `FE FF` → UTF-16LE/BE.
- Try UTF-8 in fatal mode. If that fails, decode as 1251 and accept it only if most letters are Cyrillic or Latin and there are almost no C0/C1 control characters.
- Otherwise use non-fatal UTF-8, or refuse with «Схоже, це не текстовий файл».
- Reject files containing NUL bytes as binary.

## 12. Low: homoglyphs and combining marks

`cleanLine` handles bidi controls, zero-width characters, tag characters, Hangul fillers, the braille blank, interlinear annotation characters and line separators well (all verified; see "Done well"). Two gaps remain, both verified:
- **Mixed-script homoglyphs.** `dedupeKey('Банк') !== dedupeKey('Бaнк')` (with a Latin `a`), so two visually identical entries can sit in the public list and in a module. In a game, the spy may pick the "wrong" Банк, and a list can be padded with look-alikes. **Fix:** in `dedupeKey`, fold Latin and Cyrillic confusables (а/a, е/e, о/o, р/p, с/c, х/x, і/i, у/y, К/K, М/M, Н/H, Т/T, В/B) to one script when a word mixes scripts. Optionally show a «змішані алфавіти» warning in the editor.
- **Combining-mark stacks («Zalgo»).** `'Банк' + 30 × U+0301` survives (33 code points ≤ 40) and renders as a tall tower that can overflow the role card and the list. A single base letter with 500 marks is dropped entirely, so the cut is uneven. **Fix:** in `cleanLine`, allow at most 2 consecutive `\p{M}` characters per base, for example `s.replace(/(\p{M}{2})\p{M}+/gu, '$1')`. That is linear because it uses a single greedy class with no alternation.

U+FFFC (object replacement) is not stripped and renders as a box. This is harmless, but it could be added to `INVISIBLE`.

## 13. Info: roles are readable in localStorage

`shpyhun.v1.game` holds `location`, `spies` (indices) and `players` in plaintext during the round (verified: `{"location":"Кабінет стоматолога","spies":[3],…}`). `shpyhun.v1.history` keeps the spy names of the last two rounds and the recent location keys after the game ends. Anyone who opens devtools, or a `file://` / USB-debugging session on Android, can read the role. For a pass-and-play party game on the host's own phone, this is acceptable: the threat model is someone glancing at the screen, not someone with devtools. Say so in the docs and do not try to hide it. If you want a speed bump, XOR-encode `location` and `spies` with a random per-game key held only in memory, which loses resume. That is not worth it.

Other leak checks, all verified:
- While the cover is shown, the DOM and the accessibility tree contain no role text. `cardFor` is computed but not rendered.
- `.role-card` has `visibility: hidden` unless `<html>` has `role-open`, and the hide handler drops that class synchronously on `pointerup`, `blur`, `pagehide`, `freeze` and when the page becomes hidden. That is good for app-switcher snapshots.
- `document.title` never changes. History state is only `{shpyhun:'trap'}`.
- Haptics are identical for spies and civilians (`haptic(18)`).
- Toasts and the `aria-live` regions announce nothing about roles.
- The spy and civilian cards share the line count and size.

For Capacitor, add `FLAG_SECURE` on Android during the deal and hide the content in `applicationWillResignActive` on iOS, because OS-level snapshots happen outside JavaScript's control.

## 14. Info: history weighting is a statistical hint

`src/game/engine.ts:135-158` gives the most recent ⌊pool/2⌋ locations weight 15 and others 100. The spies of the last round get 50, two rounds in a row get 25, and other players get 100. Spies and civilians can both use this: the spy can discount recently played places, and players can reason "X was spy last round, so less likely now". This is a deliberate design choice and not a vulnerability. Mention it in «Правила», or offer a "pure random" toggle. The RNG itself is sound: `crypto.getRandomValues` in batches, unbiased rejection sampling in `randInt`, and Fisher-Yates. `Math.random` appears in the bundle only inside Preact's internal event-key suffix.

## 15. Info: small robustness items

- `src/ui/sw-register.ts:11`: registration waits for `window 'load'`, but it is called after `await bootStore()`. If `load` has already fired (likely once storage becomes truly asynchronous with Capacitor Preferences), the worker never registers. **Fix:** `if (document.readyState === 'complete') go(); else addEventListener('load', go, { once: true })`.
- There is no `reg.update()`. A PWA kept in the background for days never checks for updates. Call `reg.update()` on `visibilitychange` → visible, at most once per hour.
- `src/platform.ts:101`: `pickTextFile` relies on the input's `cancel` event (Chrome 113+, Safari 16.4+). On older engines, a cancelled picker leaves the promise pending and the hidden `<input>` in the DOM. This is harmless, but resolve on the next `window` `focus` after a timeout.
- `index.html:17-18` and `public/manifest.webmanifest:12-15` reference `icon.svg`, `icon-180.png` and `icon-maskable.svg`, but `public/` holds only the manifest. On a static host these 404, and `vite preview` served `index.html` as `text/html` for them. Chrome will not treat the app as installable without valid icons.
- `ImportSheet` / `ExportSheet`: the download name comes from `fileNameFor`, which allows only letters, digits and dashes. `../../etc/passwd` becomes `etc-passwd.shpyhun.json`, and RLO plus `gpj.exe` becomes `gpj-exe.shpyhun.json` (verified). The backup name is a fixed pattern plus an ISO date. Good.
- Shared origin: the storage prefix `shpyhun.v1.` and the cache prefix `shpyhun-` avoid collisions, but any other app on the same origin (for example `user.github.io/other-app`) can read and modify this app's localStorage and register a broader-scope worker. Host it on its own origin or subdomain.

## 16. Info: supply chain

- `npm audit --omit=dev`: 0 vulnerabilities. `npm audit`: 0 vulnerabilities.
- `package.json` pins exact versions (preact 10.29.8, @preact/signals 2.11.4 with signals-core 1.14.5 from the lockfile, vite 7.3.8, vitest 4.1.12, typescript 5.9.3, @playwright/test 1.65.0). The lockfile is v3, every entry has `integrity`, and every package resolves from `registry.npmjs.org`.
- Install scripts: only `esbuild@0.28.2` (binary check) and `fsevents@2.3.3` (macOS only). Both are expected.
- The runtime dependencies are just Preact and Signals. The fonts are devDependencies copied into `src/assets`, so nothing loads from a CDN at runtime.
- `.npmrc` has `legacy-peer-deps=true`, which hides peer-dependency conflicts. Prefer resolving them and removing it. Use `npm ci` in CI. Consider `ignore-scripts=true` with an explicit `npm rebuild esbuild`.

---

## What is done well

- **No HTML sinks.** There is no `innerHTML`, `dangerouslySetInnerHTML`, `eval`, `new Function`, `window.open`, `target=_blank` or user-built `href`/`src`. All user text is rendered as Preact text children with `dir="auto"`. Styles are only numeric custom properties set through CSSOM.
- **Defensive parsing everywhere.** Code only reads own properties (`own()` / `hasOwnProperty`) and never spreads foreign objects. `__proto__` / `constructor` payloads have no effect (verified in import and backup). Every field is validated: enums with `oneOf`, numbers with `int` clamps, ids with `^[a-z0-9-]{1,64}$`, and built-in ids are rejected as user ids. Arrays are capped before mapping.
- **Fresh ids on import.** Imported modules always get new random ids, and replace targets come only from the user's existing modules.
- **Corruption is handled without loss.** A corrupt value is copied to `corrupt:*` before defaults take over. When the read itself fails, nothing is written. A corrupt `mod:*` key is removed once so it is not re-copied on every boot. Expired or invalid games are dropped quietly.
- **Text hygiene is unusually thorough.** NFC normalisation, and removal of bidi overrides and isolates (U+202A–202E, U+2066–2069), ALM U+061C, ZWSP, BOM, tag characters, Hangul fillers, the braille blank, the Mongolian vowel separator, interlinear annotation characters and C0/C1 controls (all verified). Emoji ZWJ sequences are kept, truncation never splits a grapheme, and the classes are built from code points, so no invisible characters live in the source.
- **Size limits come first.** The file size is checked before reading (1.5 MB) and the character count before parsing (1 M). Deeply nested JSON (100k levels) parses and is rejected in 10 ms.
- **Strong role secrecy at the UI level.** The card exists only while held, uses a CSS `visibility` gate tied to a synchronously removed class, hides on blur, pagehide, freeze and visibility changes, has a hand-over double-tap guard, publicly counts re-checks and extra opens, and gives spy and civilian cards the same size, line count and note length.
- **Crypto RNG with unbiased sampling** for location, spies and starter.
- **A strict build-time CSP** (`script-src 'self'`, `style-src 'self'` with no `unsafe-*`, `object-src 'none'`, `base-uri 'none'`, `form-action 'none'`) that the app actually honours: no violations were seen at runtime.
- **A conservative service worker.** It handles same-origin GET only, never caches runtime responses, uses versioned caches with cleanup, and updates only when the user agrees.
- **A minimal, pinned and audited dependency tree.**
