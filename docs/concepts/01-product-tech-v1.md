# Concept v1: product, UX flow, technology

> A draft for critique. After the critique it will become v2.

## 1. The product in a nutshell

An app for playing «Шпигун» ("Spy") on **a single device** that is passed around the circle. Its job:
1. deal the roles in secret: everyone gets the same location, the spies get «Ти шпигун» ("You are the spy");
2. offer game settings (players, spies, modules, mode, timer);
3. offer a library of modules (sets of locations) and a convenient editor.

The app does not referee the game and does not count votes: people play it live. It only replaces the slips of paper and keeps the secret.

## 2. Modes

| | Associations | Questions |
|---|---|---|
| How it is played | Each player in turn names one word associated with the location | Players ask each other questions |
| What the app shows during the round | Who starts, the turn order, a lap counter | Who asks the first question, the timer |
| Default timer | off | 8 min |

## 3. Screens and flow

```
Головна ─┬─ Нова гра (підготовка) ─ Роздача ─ Раунд ─ Розкриття ─┬─ Ще раунд (ті самі налаштування)
         │                                                       └─ Головна
         ├─ Модулі ─ Редактор модуля
         ├─ Налаштування
         └─ Правила
```

(Home ─ New game (setup) ─ Deal ─ Round ─ Reveal ─ Another round (same settings) / Home; Home ─ Modules ─ Module editor; Settings; Rules.)

1. **Home**: a big «Нова гра» ("New game") button, with «Грати як минулого разу» ("Play like last time") below it (one tap: the same players, modules and mode). Links: Modules, Settings, Rules.
2. **Setup**: one screen with sections:
   - Mode (an Associations / Questions toggle with a one-line explanation);
   - Players: a counter from 3 to 60; a «Імена» ("Names") toggle opens a list of names that can be added and removed, and is saved;
   - Spies: 1…⌊(n−1)/2⌋;
   - Modules: multi-select chips showing the number of locations; «Усі» ("All");
   - Timer: off / 3 / 5 / 8 / 10 min / custom;
   - a «Роздати ролі» ("Deal roles") button.
3. **Deal**: two states for each player:
   - «Передайте телефон: **Олена** (3 з 8)» ("Pass the phone to: **Olena** (3 of 8)"). Button «Я Олена — показати» ("I am Olena, show me");
   - the role card: the location in large type (plus the module name) or «Ти шпигун». Button «Сховати і передати далі» ("Hide and pass on").
   - Reveal style (a setting): **hold** (the role is visible while the finger is on the screen) or **tap**.
   - Protection against an accidental double tap: after «Сховати» ("Hide"), the next player's button becomes active after 600 ms.
4. **Round**: a hint for the mode, who starts, the turn order (Associations) or the timer (Questions). Buttons: «Перевірити свою роль» ("Check my role": pick yourself, then hold), «Список локацій» ("Location list": a public reference from which the spy guesses), «Завершити раунд» ("End round").
5. **Reveal**: the location plus who was the spy. «Ще раунд» ("Another round"), «Змінити налаштування» ("Change settings"), «Головна» ("Home").
6. **Modules**: a list with "in play" toggles, counts and search. «Створити» ("Create"), «Імпорт» ("Import"). Tapping a module opens the editor.
7. **Editor**: name, description, the list of locations with in-place editing; add a row; a "paste as a list" mode (one location per line); deletion; highlighting of duplicates; A–Z sorting; a counter; export (file / copy); delete the module; for built-in modules, «Повернути стандартний» ("Restore default").
8. **Settings**: theme (system / light / dark), role reveal style, vibration, timer sound, "the spy knows the module's theme", "don't repeat recent locations", reset everything.
9. **Rules**: a short description of both modes.

## 4. Game logic

- Randomness: `crypto.getRandomValues`, unbiased index selection, Fisher–Yates shuffle.
- Location: random, from the union of the selected modules; the last N played (N = min(10, ⌊pool/2⌋)) are skipped.
- Spies: k distinct random players.
- Who starts: a random player (the spy can be picked too).
- The game session is saved: if the phone locks or the page reloads in the middle of the deal, we open the pass screen for the current player and do not show the role automatically.

## 5. Technology

| What | Choice | Why |
|---|---|---|
| Form | PWA (offline, installable on a phone) | one codebase for all devices; later a Capacitor wrapper for Android/iOS |
| Build | Vite 8.3 | fast, small output |
| UI | Preact 10 + @preact/signals | ~5 KB instead of ~45 KB for React, a familiar API |
| Language | TypeScript 5.9 (strict) | catches errors before runtime |
| Storage | localStorage with a schema version and migrations, wrapped in `storage.ts` | the data is tens of KB; the wrapper will later be swapped for Capacitor Preferences |
| Offline | our own service worker (precache) + manifest | no extra dependencies |
| Fonts | local woff2, Cyrillic + Latin only | no network requests at all |
| Tests | Vitest (logic), Playwright with the system Chrome (scenarios, various widths) | |

Budget: JS+CSS ≤ 60 KB gzip excluding fonts; first paint < 1 s on an average phone; no heavy animations (transform/opacity only), `prefers-reduced-motion`.

## 6. Data

```ts
Module   { id, name, description, tag, locations: string[], builtin: boolean, updatedAt }
Settings { theme, revealStyle, vibration, sound, spyKnowsTheme, avoidRepeats, ... }
Setup    { mode, players: string[], spies, moduleIds: string[], timerSec }
Session  { setup, location, moduleId, spyIdx: number[], starter, order, dealIdx, phase, startedAt }
```
Built-in modules are bundled into the build; editing a built-in module saves an "overlay" on top of the original, and «Повернути стандартний» removes it.

## 7. Security

- No external requests at all, CSP `default-src 'self'`.
- Import: a 512 KB file limit, `JSON.parse` inside try, schema validation, only known fields are taken, lengths are truncated (name 40, location 40, ≤500 locations, ≤200 modules), control characters and bidi overrides are stripped.
- No `innerHTML` / `dangerouslySetInnerHTML` anywhere; Preact escapes text.
- Minimal dependencies, `npm audit`.

## 8. Accessibility and ease of use

- Buttons ≥ 48 px, primary actions at the bottom (within reach of the thumb).
- AA contrast in both themes, visible focus, keyboard support on desktop.
- The Android/browser "Back" button works as "back" within the app; in the middle of the deal it asks «Перервати гру?» ("Abort the game?").
- Screen Wake Lock during the game so the phone screen does not turn off.
- Vibration when a role is shown (where supported).
