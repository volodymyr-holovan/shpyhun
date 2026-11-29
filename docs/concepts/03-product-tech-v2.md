# Concept v2: product, UX, logic, technology

> Historical design record (written before the code moved to src/core and src/games/spy).

Basis: v1 + the critique (`critique-product-tech-v1.md`, 61 remarks) + research (`research/game-ux.md`, `research/design-human.md`). This document holds the decisions we build by. The visual part is separate, after the mockups are compared.

## 0. What changed after the critique

| In v1 | In v2 | Why |
|---|---|---|
| The spy's and the civilian's cards differ | **One template**: a large line + a small line, the same colour, size and vibration | a neighbour 2 m away must not be able to tell the screens apart |
| Game screens follow the system theme | Deal, round and reveal are **always dark** | a white card in a dark room shines in your face |
| "Check role" leaves no trace | Checking only by holding, with a **public counter** «Перевіряли: Олена ×1» ("Checked: Olena ×1"); can be turned off | otherwise the spy can quietly peek at someone else's card |
| Skip the last N locations | A **soft weight** of 0.15 for recent ones; no location ever becomes impossible | a hard skip lets the spy cross options off |
| Spies up to ⌊(n−1)/2⌋ | **Auto** by group size, maximum ⌊(n−1)/3⌋ | 2 spies among 5 players is a game with no chance |
| 3–60 players | **3–99**, numbers instead of names when there are no names | "a group of any size" |
| Editing built-ins "as an overlay" | Built-ins are **read-only** + individual locations can be turned off + «Дублювати й редагувати» ("Duplicate and edit") | content updates are not lost |
| Modules are selected in two places | **Only in game setup**; the library is for management | a single source of truth |
| Synchronous storage | **Asynchronous interface**, one key per module | Capacitor Preferences is asynchronous |
| No "redeal" | **«Перероздати»** ("Redeal") with one tap | someone peeked, so there is no need to start everything over |
| The timer starts immediately | A «Усі отримали ролі» ("Everyone has their role") screen → **«Почати раунд»** ("Start round"), pause, +1 min | the phone is not on the table yet |
| System fonts (the critic's proposal) | **We keep custom fonts**, but ≤ 3 families, Cyrillic+Latin only, ≤ 160 KB, cached offline | without distinctive typography there will be no "cool, unusual" design |

## 1. Product scope

Does: deals roles in secret; game setup; a timer and hints for the mode; a public list of locations; a module library, editor, import/export, backup.

Does not (deliberately): scoring and voting in the app, profession roles, online play and accounts, analytics, a QR scanner, rules longer than one screen.

Support: iOS Safari 15+, Chrome / Android WebView 90+, Firefox 102+, Samsung Internet; desktop browsers. Widths 320–1920 px, portrait and landscape, enlarged system font up to 200 %.

## 2. Players and spies

- **Without names** (the default): a counter from 3 to 99 + quick presets 4 · 6 · 8 · 10 · 15 · 20; screens show «Гравець 7» ("Player 7").
- **With names**: a saved list of the group with a «грає сьогодні» ("playing today") toggle; the count = the number present (the counter is hidden). The list order = the seating order at the table, changed with the ↑↓ buttons. Names are unique (a duplicate gets « 2» appended), up to 20 characters.
- **Spies**: «Авто» ("Auto"): 3–8 players: 1; 9–14: 2; 15–22: 3; 23–32: 4; then +1 for every 10. Or manually 1…max(1, ⌊(n−1)/3⌋). The number of spies is shown to everyone on the round screen.
- **Rules** (a collapsed «Додатково» ("More") block in setup, saved with the game setup):
  - the spy sees the theme (only applies when ≥ 2 modules are selected);
  - the spies know each other (when there are ≥ 2 of them);
  - allow checking your role during the round (yes);
  - locations in the round list: all / 20 / 30 (a random sample that contains the real location; it is what is shown as the public list).

## 3. Game flow (a pure state machine in `src/game/`)

```
setup → deal(i: pass ⇄ card) → … → ready → round(running | paused | over) → reveal
                ↘ перероздати / вийти (діалог)
```

(перероздати / вийти (діалог) = redeal / exit (dialog).)

### Deal: exactly two actions per player
1. Pass screen: «Передай телефон» ("Pass the phone") · a huge name · «3 з 8» ("3 of 8") · «Решта — не підглядайте» ("Everyone else, no peeking").
2. At the bottom is a large **hold panel**. Holding for ≥ 150 ms shows the card; let go and the card disappears instantly (no fade). In "tap" mode a tap shows/hides it, with auto-hide after 8 s.
3. Once the card has been seen for ≥ 600 ms in total, a «Далі →» ("Next →") button appears, **in a different place and at a different size** from the panel.
- Actions fire on `click`, not on `pointerdown` (except the panel); `keydown` with `repeat` is ignored; on desktop, hold the mouse button or the space bar.
- Panel: `touch-action:none`, no text selection, no context menu; `pointercancel`/`lostpointercapture`/`blur` hide the card.
- The card is hidden synchronously (a class on `<html>`) on `visibilitychange`, `pagehide`, `blur`.
- A per-player counter of reveals; if someone opened it more than once, a neutral line appears on the round screen.
- "Back" during the deal: first hides the card, then a dialog «Продовжити / Перероздати / Вийти з гри» ("Continue / Redeal / Exit the game").

### Role card (one template)
- Civilian: large: «Підводний човен» ("Submarine"), small: «Пригоди» ("Adventures", the module name) or «Локація» ("Location").
- Spy: large: «Ти шпигун» ("You are the spy"), small: «Тема: Пригоди» ("Theme: Adventures") / «Слухай і вгадуй локацію» ("Listen and guess the location") / «Інші шпигуни: Олена, Гравець 7» ("Other spies: Olena, Player 7").
- The text sizes itself automatically (minimum 24 px), wrapping with `overflow-wrap:anywhere`.

### Ready
«Усі отримали ролі. Покладіть телефон у центр.» ("Everyone has their role. Put the phone in the middle.") → «Почати раунд» ("Start round"; enables sound on iOS, starts the timer).

### Round
- Associations: «Починає Олена, далі — за годинниковою стрілкою» ("Olena starts, then clockwise"), «Кожен — одне слово. Після 1–2 кіл — обговорення і голосування» ("One word each. After 1–2 laps, discussion and a vote"). No lap counter.
- Questions: «Перше питання ставить Олена» ("Olena asks the first question"), «Не можна питати того, хто щойно питав тебе» ("You can't ask the person who just asked you").
- The timer (if enabled) takes up half the screen; pause, +1 min; when it ends, a full-screen «Час вийшов» ("Time's up") + sound + vibration.
- Buttons: «Локації» ("Locations": a public list, A–Z by the Ukrainian alphabet, search, with no markings at all), «Моя роль» ("My role": pick yourself, then hold; the counter is public), a «Перероздати» ("Redeal") menu item, **«Завершити раунд» ("End round"), by holding for 1 s**.
- «Шпигунів: 2» ("Spies: 2") is always visible.

### Reveal
The location + module, the spy (or spies). «Ще раунд» ("Another round": the same settings, straight to the deal), «Змінити гру» ("Change game"), «На головну» ("To home").

### Fairness of randomness
- Location: uniform across the pool; recent ones (half of the pool, by history) have a weight of 0.15.
- Spies: a soft weight of 0.5 if the player was the spy in the previous round, 0.25 if two rounds in a row (complaints of "I'm always the spy" are the most common after ads). This is mentioned in the rules.
- The starting player: a weight of 0.3 for last year's… that is, the previous round's starter (does not affect roles).
- The random generator and the clock are passed into the state machine, so they are deterministic in tests.

### Recovery
The session is written after every transition. After a reload: the same stage, but never with an open card. Home shows «Продовжити гру (роздача 5 з 8)» ("Continue game (deal 5 of 8)") / «Продовжити раунд (3:12)» ("Continue round (3:12)"). If the session is older than 12 h, we offer to start a new one.

## 4. Location pool

- A normalisation key (NFC, no invisible characters, case, apostrophe variants, punctuation): one and the same for duplicates, history, disabled locations and search.
- Pool = the union of the selected modules without duplicates; the module for the card/hint is random among those that contain the location.
- < 2 locations: the «Роздати ролі» ("Deal roles") button is disabled with an explanation; < 8: «шпигуну занадто легко» ("too easy for the spy"); > 40: «шпигуну дуже важко, увімкніть “20 у списку”» ("very hard for the spy, turn on “20 in the list”").
- Stale module ids are removed before every deal.

## 5. Modules

- **Built-in** (20 of them, 24 locations each): view; turn off individual locations; hide the module; «Дублювати й редагувати» ("Duplicate and edit").
- **Custom**: name (≤ 40), description (≤ 120), locations (≤ 40 characters, ≤ 1000 per module, ≤ 20 000 in total).
- **Editor**: rows as text, one row edited at a time; an «Додати» ("Add") field where Enter adds and keeps the keyboard open; duplicates highlighted; a counter; A–Z sorting (with «Скасувати», "Undo"); deleting a row/module with an 8 s «Скасувати»; autosave.
- **Paste as a list**: a preview «Додати 27 · дублікатів 3 · порожніх 2» ("Add 27 · duplicates 3 · empty 2"); separator: line / comma / semicolon; «Додати до наявних» ("Add to existing") or «Замінити все» ("Replace all"). Parsing rules come with test cases (see critique no. 37).
- **Import** (a file or pasted text) → a preview of the modules; identical names → «Зберегти обидва / Замінити / Пропустити» ("Keep both / Replace / Skip"); always new ids; atomic, with «Скасувати» ("Undo").
- **Formats**: JSON `{"format":"shpyhun-modules","v":1,"modules":[{name,description,locations}]}`; text for messengers:
  ```
  # Космос
  > Для тих, хто дивиться вгору
  Марс
  Орбітальна станція
  ```
  (Space / "For those who look up" / Mars / Orbital station.)
- **Backup** (Settings): everything in one JSON file, restore with a preview.

## 6. Device settings

Menu theme (system / light / dark), role reveal style (hold / tap), vibration, sound, keep the screen on, backup, reset everything (by holding).

## 7. Technology

- Vite 7.3 + Preact 10.29 + @preact/signals 2.11 + TypeScript 5.9 strict; `build.target` = es2020 / safari15 / chrome90 / firefox102; a single JS chunk.
- CSS without `:has`, container queries, `color-mix` or nesting; `100vh` → `100dvh` as a progressive enhancement; `env(safe-area-inset-*)`.
- `src/game/`: a pure state machine; `src/platform.ts`: share / saveFile / pickFile / copy / haptic / keepAwake / onBack (web now, Capacitor later).
- Storage: an asynchronous adapter, everything is read once at startup; keys `settings`, `setup`, `roster`, `session`, `history`, `builtinPrefs`, `modules` (index) + `mod:<id>`; a corrupted value → a `corrupt:*` copy, defaults, a banner.
- Service worker: a generated file list, a cache keyed by the build hash, updates are offered only on the home screen, not registered in the native build.
- CSP only in the build; no `innerHTML` anywhere; `dir="auto"` on user text.
- Budget: JS+CSS ≤ 40 KB gzip, fonts ≤ 160 KB; an old browser → a clear «Оновіть браузер» ("Update your browser") page.
- Tests: Vitest (state machine, distributions, normalisation, list parsing, import with malicious data); Playwright: Chromium, WebKit, Firefox with touch emulation: a full deal for 3 and 30 players, double taps, key auto-repeat, `pointercancel`, a reload at every stage, "Back" at every stage, offline, corrupted storage.

## 8. For the mobile version (next stage)

Capacitor 7: Preferences + Filesystem, the Android "Back" button, a privacy screen (`FLAG_SECURE`), haptics, keep-awake, native share. `androidScheme`/`hostname` are fixed from the first release. iOS requires macOS (a cloud build). To test on a phone before then, an HTTPS build.
