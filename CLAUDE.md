# Development rules for AI assistants

These rules apply to every task in this repository unless the owner's request explicitly says otherwise. Read them before planning any change. They restate what the owner asked for while building the app; when a request conflicts with a rule, follow the request and mention the conflict.

## The product

- **Shpyhun («Шпигун»)** is a pass-and-play party game for one phone: everyone except the spy sees the same location. The app only deals roles secretly, runs an optional timer and manages location sets ("modules"). People play out loud; the app never judges the game.
- It is a **collection of party games** behind a game menu (see `docs/ADDING-A-GAME.md`): «Шпигун», «Мафія» (`docs/concepts/06-mafia.md`), «Бункер» (`docs/concepts/09-bunker.md`), «Alias» (`docs/concepts/11-tlumach.md`, word explaining in teams; the name is Latin and never declined, the id in code stays `tlumach`), «Зайвий художник» (`docs/concepts/13-artist.md`, one drawing for the whole table, a line each; `artist` in code), «Зіпсований телефон» (`docs/concepts/16-broken-telephone.md`, a task is drawn, the drawing described, the description drawn again; `telephone` in code), «Just One» (`docs/concepts/19-just-one.md`, one-word hints, those alike go out), «Codenames» (`docs/concepts/20-codenames.md`, a board of 25 words, two teams, two captains), «17%» (`docs/concepts/21-balderdash.md`, invented meanings of a rare word; the owner's own name for the game known as Balderdash, `balderdash` in code) and «Брехалище» (`docs/concepts/22-fibs.md`, lies in the gap of a true fact; the owner's own name for the game known as Fibbage, `fibs` in code; its facts live with their sources in `docs/facts/`). Games of others keep their original names in Latin letters, never declined, unless the owner names them; their words, pictures and rules texts are ours. Every game is played on one phone and, by a room code, on several (`docs/concepts/07-online.md`, `15-online-all.md`); in a room its code is always in the corner of the screen. The menu is built for thirty games and more: shelves, tags, favourites and a search that understands descriptions with mistakes (`docs/concepts/17-many-games.md`). Mafia deals secret roles and either serves as the host's notebook or hosts the game itself, speaking the commands in recorded Ukrainian.
- Three Spy modes: **associations** (each player says one word about the location), **questions** (players ask each other questions) and **a similar word** («Схоже слово», `docs/concepts/14-near-word.md`: the spy's word is a little different and nobody knows who the spy is).

## Non-negotiable product rules

1. **Fastest possible start.** Someone grabs the phone, enters the number of players and plays. The player count is the only required input. Player names are optional (default «Гравець 1», «Гравець 2», …); the timer is optional (off, auto by group size, or manual). Never add a required step before the deal.
2. **Any group size from one device**, from 3 to 99 players.
3. **Secrecy first.** A role opens with a deliberate tap on its cover and stays on screen until that player presses «Передати», which hides it and hands over in one action; the next player always gets their own cover, never the previous card. Also: a hand-over guard against double taps, a pass button that the opening tap can never trigger, roles hidden immediately when the app loses focus (and after a minute untouched), screenshots blocked on secret screens where the platform allows it, public counters when someone re-checks their role. Every new feature that shows a secret must keep these properties (`docs/concepts/05-deal-flow-v2.md`).
4. **Modules**: built-in sets of usually 24 locations (no hard limit), at least 10 built-in modules across varied themes (places, animals, countries, food and more), and a convenient built-in editor to create modules or edit imported ones. Import and export must keep working across app versions.
5. **Works offline.** One-phone play never needs the network. The network is used for app updates (GitHub Releases on Android) and for online play, which players choose themselves (`docs/concepts/07-online.md`); the web version loads only its own static files, and a room link keeps the code in the URL fragment: no own game server, game data travels end-to-end encrypted between the players' devices. No accounts, no ads, no analytics; nothing else leaves the device.
6. **No press-and-hold.** Every control in the app works with a plain tap (the owner's decision in 1.4). Guard destructive or secret actions with a confirmation dialog, arming delays or an undo, never with a hold.

## Design

- Visual direction «Звіринець» (the menagerie, `docs/concepts/12-redesign.md`): every game is a saying about somebody who is not what they seem, told as a paper cut (a white crow, a wolf in sheep's clothing, a hamster in its burrow, a parrot with a pegged beak). Each game owns **one colour that fills the whole screen**: bright on screens for everybody, deep once cards are dealt (only in a room of Codenames the phone wears the colour of its team). There is one appearance, no light and dark themes.
- **Yolk yellow always means "act here"** and is used for nothing else. Coral appears once in a drawing and on destructive choices. Quiet buttons are a step of tone.
- Drawings are flat silhouettes in three inks, written as code. On game screens they show the state of the game (one crow per player, one lit window per living player), never decoration. Mafia's painted portraits stay as they are.
- Type: Alegreya Sans, and Alegreya for Mafia's headings. Sentence case, no capitals for style, no small label above a heading. The setup is said in short clauses, not filled in as a form.
- Secrecy is shown calmly, through the game's own world, never through official papers: no «Цілком таємно», folders or operation codes («досьє» is only what «Бункер» calls a player's cards). **No redaction bars** (marker-like strips over text): the owner found them distracting. Also no fedoras, Matrix green, grunge stamps or other clichés.
- It must **not look AI-generated or template-like**: no gradients, shadows, hairlines, outlined boxes (the keyboard focus ring stays), glassmorphism, emoji icons, stock card grids or default component-library looks, and no near-black ground with a single bright accent. Prefer decisions a human designer would make for this product: real typographic hierarchy, deliberate asymmetry, tactile details. See `docs/concepts/12-redesign.md` §1 and `docs/research/design-human.md`.
- **Remove what doesn't help play.** No decorative subtitles, marketing copy or explanatory text that a player doesn't need at that moment. Every element on a screen must earn its place.
- **Every screen size**: 320 px phones to 13" tablets, portrait and landscape. No overlapping elements, no clipped text, no horizontal scrolling, and no vertical scrolling on screens that should fit (the deal and the role card must fit without scrolling on short phones).
- **Functional before pretty.** Nothing readable or tappable under a camera island/notch, the status bar, the home indicator or a landscape cutout: use the `--safe-t/b/l/r` tokens, never `env()` directly (on Android the app is laid out inside the safe area natively). Actions people need during play sit in the thumb zone at the bottom; the top band is for status and rarely used menus.
- **Motion is fast but smooth**: short durations (≈120–250 ms), eased, driven by transforms/opacity, never stepwise or janky. Respect `prefers-reduced-motion`.

## Engineering

- Stack: Vite + Preact + `@preact/signals` + TypeScript (strict), Capacitor 8 for Android and iOS, Vitest, Playwright. Keep the bundle small and the app fast on old phones: the first script holds the menu only, a game's state and screens are chunks (`docs/ARCHITECTURE.md`, «What loads when»); add a dependency only when it clearly pays for itself.
- Architecture (`docs/ARCHITECTURE.md`): shared code in `src/core`, each game in `src/games/<id>`, registered in `src/games/registry.ts`. Game routes are namespaced `<id>/<screen>`; new games store data under `<id>:` keys.
- **All user-visible text goes through i18n** (`t()`, `tn()`; `docs/I18N.md`). Ukrainian, German since 1.12 and English (`docs/concepts/26-english.md`); Russian is only begun (menu and settings; `STUBS` in `src/i18n/languages.ts`, `docs/concepts/18-languages.md`): the interface will be translated, the content (words, sets, cards, voices) made anew for each language. Never hard-code UI strings in components, and keep content in per-language files.
- Platform-specific code lives in `src/core/platform` and the native plugins (`android/.../DevicePlugin.java`, `UpdaterPlugin.java`, `ios/App/App/DevicePlugin.swift`). Keep the Android and iOS plugin APIs identical.
- Defensive data handling: every stored value is parsed and validated on boot; corrupt data is kept aside and reported, never silently lost; input sizes are capped; regular expressions must be linear (no ReDoS).
- Security: strict CSP in production, no `innerHTML` with data, no network except the update check, downloads only from this repository's releases and only installed if signed with the same key, the signing key never in git.

## Quality process

- **Concept before code** for anything non-trivial: write the concept, have it critiqued, improve it, then build.
- **Use agents in parallel** for independent work (separate files or areas), plus **independent critics** that review and give feedback (logic, security, UI, copy). Never let two agents edit the same file at the same time.
- **Test repeatedly** until the result is right the first time for the user: unit tests (`npm test`), content validation (`npm run check:content`), web e2e (`npx playwright test`), the Android device suite on the emulator (`node scripts/android-e2e.mjs`, release smoke test, update test) and visual checks on multiple screen sizes (`node scripts/layout-sweep.mjs`, `node scripts/fit-check.mjs`). Look at screenshots; do not assume.
- **Check the text**: Ukrainian spelling and punctuation (apostrophe ’ U+2019, «» quotes, em dash —), consistent terms, no truncation at 320 px.
- Fix the bugs you find, including ones outside the immediate task, or report them clearly.
- Report results honestly: what was verified, what was not (for example, "not tested on a real iPhone").

## Repository conventions

- **Everything on GitHub is in English**: code, comments, commit messages, pull requests, issues, release notes and documentation. Only the product's UI text and content are Ukrainian.
- Commit messages: imperative summary line, a blank line, then what and why.
- Versions: one source of truth, `version` in `package.json` (Android and iOS read it). Release with `scripts/android-release.sh` (`docs/RELEASING.md`).
- Never commit `android/keystore/`, `*.jks`, `keystore.properties`, APKs or local paths. Back up the signing key outside the repository.
- Keep `README.md` and `docs/` current when behaviour, commands or structure change.
