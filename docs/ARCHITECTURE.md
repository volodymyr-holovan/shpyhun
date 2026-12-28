# Architecture

Shpyhun is a single-page web app (Vite + Preact + signals + TypeScript) that ships three ways from the same code: as a PWA in browsers, and wrapped by Capacitor as an Android and an iOS app. It is organised as a **core** shared by every game plus one folder per **game**.

```
src/
  main.tsx            boot: styles → storage → language → navigation → render
  room-link.ts        opening a room link (`#r=<code>&g=<game>`): strip, validate, ask, lead to the join screen
  app.tsx             app shell: renders the current route (core screen or a game's screen)
  backup.ts           one backup file for every game (Spy at the top level, as before 1.6; the others under `games`)
  boot.ts             bootApp() / resetApp(): open storage once, boot settings and every game
  i18n/catalog.ts     message catalog: what the start needs (a game's words come with its screens), all languages
  sw.js               service-worker template (PWA only; vite.config.ts fills in the asset list)
  core/
    i18n/             t(), tn(), locale, language resolution; Ukrainian core messages
    logic/            random (crypto RNG, weighted draws), deck (drawing from a long list without repeats), text (cleaning, normalising user text)
    platform/         platform.ts (web/native seam), native.ts (Capacitor shell), update.ts (GitHub updates),
                      link.ts (room links, pure), address.ts (the public web address), frame.ts (no running inside a frame)
    screens/          app-level screens: Menu (the game menu, start screen), Settings, update notice;
                      online/ (what the rooms of every game share; lazy): Room (the frame: door, search, sheets), Shared (entry, band with the code, people, sheets), Deal and OwnCard (secret cards), Step (the way to the next scene), AdminMenu
    net/              online play (docs/concepts/07-online.md): relays, room protocol, host election, the net store, people (members and their names), shell (a game's store for the shared screens), still (a room that stands still, for the layout sweep) (lazy)
    state/            storage.ts (async key/value, debounced writes), data.ts (boot reader, parsers), settings.ts, join.ts (a room link being opened), roster.ts (the people list every game seats), table.ts (who plays today), seats.ts (names written on the cover for tonight)
    styles/           tokens (colours, type), base, components, fonts, menu, home (start screens), pages (rules, settings), stage (a game in progress)
    ui/               components, icons, nav (screen stack + back handling), home (the start screen of every game), papercut (the drawings' knife strokes), slab (large words on a card), clock, people, lazy-game (a game's screens as a chunk), flood (a menu field grows into its game), device (haptics, sound, wake lock), scale (tablets), deal (the parts of the secret deal: useReveal, PassButton, RevealPad, and NextButton, which ignores the second half of a double tap), pass-round (the whole deal screen of Spy and the artist: cover, card, hand-over; a second look), role-card (the card, one size for all words), answer (the closed and open answers of the last screen), taps (what the fingers have just been doing), fit (the largest text that fits its box)
    assets/           fonts (Alegreya Sans, subset by scripts/build-fonts.py)
  games/
    types.ts          GameDefinition: what a game provides to the shell
    registry.ts       GAMES list, START_ROUTE, route → game lookup
    routes.ts         union of every game's route types
    spy/              the Spy game
      index.tsx       its GameDefinition
      routes.ts       spy/home, spy/setup, spy/game, spy/library, spy/module, spy/rules
      logic/          engine (pure state machine), pool (location pool), modules (parse/import/export)
      state/store.ts  signals, parsing, persistence, backup
      screens/        Home, Setup, Rules, game/ (deal, round, reveal), library/ (modules, editor, import/export)
      styles/         screens, game, library
      content/uk/     built-in location modules (JSON)
      content/        near-uk.ts (pairs for «Схоже слово»), near-lint (their rules, shared with scripts/check-content.mjs)
      i18n/uk/        Ukrainian messages (namespace `spy`)
    mafia/            «Мафія» (docs/concepts/06-mafia.md)
      routes.ts       mafia/home, mafia/setup, mafia/roles, mafia/rules, mafia/game
      logic/          roles (data), setup (mafia count, line-up), engine (pure game state: deal, night, dawn, vote, win), night (the narrated timeline)
      state/store.ts  mafia:setup, mafia:game (parsed defensively), undo stack
      screens/        Home, Setup, Roles, Rules, game/ (deal, hand-off, night, morning, day, vote, end)
      online/         online play (docs/concepts/10-mafia-online.md, stages M0–M2): logic (MafiaRoom, rules, the night's forms, slots and results, views, slices), store, screens (lazy)
      voice.ts        the narrator: recorded lines, timing even without sound
      art.ts          the role card illustrations (assets/cards/*.webp, drawn in VectorCraft)
      assets/         cards/, voice/ (AAC lines), fonts/ (Playfair Display subset)
      styles/         theme (tokens under :root.game-mafia), screens, setup, info, game
      i18n/uk/        Ukrainian messages (namespace `mafia`): roles, voice lines, rules
    bunker/           «Бункер» (docs/concepts/09-bunker.md): logic, content (cards, lint, war policy), state, screens, online/ (lazy), i18n/uk/
    tlumach/          «Alias» (docs/concepts/11-tlumach.md)
      logic/          engine (pure: turn, last word, review, circles; told the milliseconds left), words (drawing, the memory of played words), names, persist
      content/        uk/words-{easy,normal,hard}.txt (a word a line, append only; lazy chunks), lint (word rules shared with scripts/check-content.mjs)
      state/store.ts  tlumach:setup, tlumach:game (written at once), tlumach:seen
      state/table.ts  a running turn: the word, the clock (performance.now, never stored), the taps; the same in both ways to play
      screens/        Home, Setup, Rules, Game (shell), Turn (hand-over, count, word, pause, last word), Review (list, end)
      online/         rooms (docs/concepts/15-online-all.md §4): logic, store (the explainer's phone and what it tells the room), screens (lazy)
    artist/           «Зайвий художник» (docs/concepts/13-artist.md)
      logic/          engine (pure: deal, draw, talk, vote, end), line (a finger's touch → a short list of points → an SVG path), pencils (twelve colours), themes, persist
      content/        uk/themes.json (28 themes, 3,300 subjects), lint (rules shared with scripts/check-content.mjs)
      state/store.ts  artist:setup, artist:game (written at once), artist:seen, artist:history
      screens/        Home, Setup, Rules, Paper (the sheet), Game (draw, talk, vote and end; the deal is core/ui/pass-round)
      online/         rooms (docs/concepts/15-online-all.md §3): logic, store, screens (lazy)
android/              Capacitor Android project + local plugins (DevicePlugin, UpdaterPlugin)
ios/                  Capacitor iOS project + DevicePlugin.swift (prepared, not released)
scripts/              build, release, device tests, asset rendering, content checks
tests/                unit (Vitest), e2e (Playwright)
```

## Dependency direction

`core` never imports a game's runtime code, with three deliberate exceptions at the edges: `boot.ts`, `app.tsx` and `core/platform/native.ts` ask the **registry** which game owns a route. Types flow the other way only through `games/routes.ts` (type-only). Games import from `core` freely and never from each other.

## What loads when

The menu is drawn from the entry chunk: the core, every game's `index.tsx` (name, picture, saved state) and the few messages those need (`i18n/uk/shell.ts`; `tests/unit/texts.test.ts` checks that the first script asks for no other). A game's screens, messages and CSS are one chunk per game (`core/ui/lazy-game.tsx`), which `main.tsx` fetches in idle time right after the first paint (after opening the type once, `warmFonts`: the first text in a face is dear, and it is then not paid at a tap); a tap that comes earlier waits for its game. A room link fetches its game and the room side by side (`fetchRoom`), so a guest on a slow network does not wait for one after the other. Whatever is dear to make and not needed at every start (the browser's splitter of letters, collation, long patterns) is made at its first use (`core/logic/once.ts`). Online play and the word lists of «Alias» are further chunks, fetched when they are needed. In the web version the service worker keeps all of them for offline use, and an update downloads only the files whose content has changed. The narrator's recordings and the portraits (two thirds of the weight) are fetched last, two at a time, once the page has been quiet for some seconds.

Speed is checked where it hurts: `node scripts/perf-check.mjs` drives a production build in Chrome with the graphics card switched off (many computers and old phones draw that way) and counts the frames lost after every tap. Only transforms and opacity of small or flat things are animated; nothing takes a picture of the page.

## Navigation

`core/ui/nav.ts` keeps a stack of routes (`signal<Route[]>`). Browsers get one extra "trap" history entry while the user is deeper than the root, so the system back gesture is handled in-app; on Android the hardware back button calls `systemBack()` directly. Open sheets and dialogs register as **layers**, and back closes the top layer first. A game can install a **back guard** (for example "leave the round?").

Route names are namespaced `<gameId>/<screen>`; app-level screens (`settings`) have no prefix. The root route is `START_ROUTE` from the registry: the game menu (core route `menu`).

## Room links

`…/#r=A7K3M&g=spy` leads to the join screen of the game `g` (`GameDefinition.online`) with the code filled in. `main.tsx` takes the fragment off the address bar before anything else; `room-link.ts` checks it and hands the code to the shared `Entry` through `core/state/join.ts`. It asks first when a round on this phone, a room it is in, or a room it can return to is unfinished. A link opened over the running app arrives as `hashchange` and goes the same way. None of this imports `src/core/net`.

**In the installed app** the same links arrive from the system. The Android manifest claims `https://volodymyr-holovan.github.io/shpyhun/…` and `shpyhun://join/#…`; `nativeApi().links()` (`platform/native.ts`) reads the one the app was started with and listens for later ones, `parseAppLink` checks them, and `openRoomLink` does the rest. A link is used once: `MainActivity` drops it when the app is reopened from the recents or rebuilt by the system.

- **Which app opens a web address is Android's decision.** Without a statement on the site (see [RELEASING.md](RELEASING.md#links-that-open-the-app)) the player allows it once: *Settings → «Посилання на кімнати»* shows the state (`DomainVerificationManager`, Android 12 and later) and leads to the system's page.
- **In an Android browser** the join screen offers «Відкрити в застосунку», an `intent:` address with the `shpyhun` scheme; without the app it leads to the download page.
- **iPhone**: a home-screen web app cannot take links over; they open in Safari and work there. The native iOS app has the `shpyhun` scheme ready.
- **Computers**: an installed web app reuses its open window (`launch_handler` in the web manifest).

## State and storage

- One async key/value backend (`localStorage` in browsers and the WebView). Keys are prefixed `shpyhun.v1.` in storage; code sees them without the prefix.
- Storage is read **once** at boot (`bootApp`). The core boots `settings`; each game reads its own keys through a `Reader` that parses defensively and keeps unreadable values aside under `corrupt:*` keys instead of losing them.
- Writes are debounced per key and flushed when the page is hidden (phones kill background apps without warning). The running game is written immediately.
- Spy predates the multi-game layout, so its keys are unprefixed (`setup`, `modules`, `mod:<id>`, `builtinPrefs`, `history`, `game`). `roster` (the people list) now belongs to the core and is shared by every game. **New games prefix their keys `<gameId>:`** (Mafia: `mafia:setup`, `mafia:game`).

## The Spy engine

`games/spy/logic/engine.ts` is a pure state machine (deal → ready → round → reveal) with the clock and random source injected, so every rule is unit-tested. Randomness comes from `crypto.getRandomValues` with rejection sampling. Fairness weights make recent locations and the last spy less likely, never impossible. The public location list is frozen into the game when it is dealt, so a later library edit can't reveal the answer.

## Secrecy model

- The role card exists in the DOM only while `<html>` has the class `role-open`; hiding removes the class synchronously before any re-render, so an OS snapshot taken at that moment shows nothing.
- The deal (`docs/concepts/05-deal-flow-v2.md`): a deliberate tap on «Відкрити роль» (no swipe, no long rest) opens the role and it stays until «Передати», which hides it and advances in one action. The pass button arms only after the opening finger/key lifted (and 600 ms of viewing); it then needs a clean tap that started after arming. A hand-over guard (450 ms) ignores input right after the phone is passed on or a dialog closes. Leaving the app, losing focus, screen capture (iOS) or a minute untouched hides the role into a "seen, hidden" state whose main action is still «Передати»; a second look there is counted publicly.
- Secret routes are declared by each game (`isSecret`); the native shell blocks screenshots there (Android `FLAG_SECURE`, iOS app-switcher cover and capture detection).

## Safe areas

Every edge uses the `--safe-t/b/l/r` tokens (`core/styles/tokens.css`, from `env(safe-area-inset-*)`), never `env()` directly, so `scripts/layout-sweep.mjs … insets` can pretend to be a phone with a camera island and check that nothing readable or tappable sits under it. On Android `scripts/android-postsync.mjs` removes `viewport-fit=cover` from the app's copy of `index.html`: Capacitor then lays the WebView out inside the safe area on every WebView version (the tokens are 0 there) and paints the system-bar areas with the theme colour (`DevicePlugin.setWindowColor`). iOS and the PWA draw edge to edge and rely on the tokens.

## Platform layer

`core/platform/platform.ts` is the seam between web and native: file save/open, share, copy, vibration, keep-awake. Inside Capacitor, `native.ts` (loaded with a dynamic import only there) installs native implementations backed by the local `Device` plugin (Android Java, iOS Swift, same JS interface) and, on Android, the `Updater` plugin. Tablets get a larger UI by setting the viewport width from the WebView's size (`core/ui/scale.ts`), which keeps viewport units, media queries and touch coordinates consistent.

## Internationalisation

All user-visible text goes through `t()` / `tn()` with type-checked keys; see [I18N.md](I18N.md).

## Builds

- Web: `npm run build` → `dist/` with a strict CSP and a service worker for offline use. Paths are relative, so it runs in any folder; `VITE_PUBLIC_URL` is its public address ([RELEASING.md](RELEASING.md#the-web-version)).
- The web version opens from its own offline copy, so it starts at once; while it starts it asks the server which build is current (`version.json`, `core/ui/sw-register.ts`). A newer one is fetched and shown instead, before the menu is drawn or while nobody has touched it. A player who was quicker keeps their version; the new one takes over when the page is out of sight with only the menu open, or at the next start. Nobody is asked, and a page tries each build once, so it cannot go round in circles.
- Android: `scripts/android-build.sh` → web build, `cap sync`, Gradle (R8-minified, signed release APK ≈ 2.9 MB, 1.8 MB of it the narrator's voice and the Mafia cards); files only a browser asks for are left out by `scripts/android-postsync.mjs`.
- iOS: `npm run ios:sync`, then Xcode on a Mac ([IOS.md](IOS.md)).
- Version: `package.json` `version` is the single source (Android `versionName`/`versionCode`, iOS `MARKETING_VERSION`/`CURRENT_PROJECT_VERSION`, the Settings screen).
