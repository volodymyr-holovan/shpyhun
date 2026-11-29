# Critique of concept v1 (product, UX flow, tech)

> Historical design record (written before the code moved to src/core and src/games/spy).

Reviewed: `docs/concepts/01-product-tech-v1.md`.
Stance: deliberately hostile. The aim is that v2 survives a real party, a cheap Android, an old iPhone and a later Capacitor build without rework.

Severity:
- **blocker**: breaks one of the stated top priorities (secrecy, works on all devices, any group size from one device), or bakes a decision into the storage format that is expensive to undo later;
- **major**: real groups will notice it, or it will cost real time later;
- **minor**: polish or cheap hardening.

Tally: 4 blockers, 40 majors, 17 minors.

## Verdict

The concept is small and mostly sane. It runs on one device with no server, uses Preact, a crypto RNG, persists the session, avoids `innerHTML`, works offline and has a size budget. Three weaknesses run through it:

1. **Secrecy is treated as a few UI details.** A 600 ms guard and a hold-to-reveal option are mentioned, but the secret is the product. Several paths leak a role silently: the look of the card, the in-round role re-check, the anti-repeat rule, app-switcher snapshots and fade-out animations.
2. **"Works on all devices" is stated but not specified.** There is no browser baseline and no build target. There is no plan for the places where a PWA and Capacitor really differ: storage, back button, share, files, service worker.
3. **The built-in module "overlay" is undefined** in exactly the place that will hurt on the first content update.

Keep: one device, no network, crypto RNG with unbiased index selection, session restore that never auto-shows a role, «Грати як минулого разу» (Play like last time), no `innerHTML`, field whitelisting on import, schema version with migrations, a size budget, `prefers-reduced-motion`.

---

## A. Pass-and-play privacy and the deal

### 1. [blocker] The spy card can be told apart from across the table
**Problem.** The civilian card is described as "location in large type (plus module name)" and the spy card as «Ти шпигун» (You're the spy). That is two lines against one and a different text length. If the designer follows instinct, it will also get a different colour or icon. In a circle, everyone sees the shape and colour of a lit screen from two metres away. In a dark room the screen colour lights up the holder's face. Different vibration patterns are audible on a table.
**Fix.** Use one card template for every role: the same background, the same layout (big line, small line, same icon slot), the same vibration and no sound.
- Civilian: big «Аеропорт» (Airport), small «Транспорт» (Transport).
- Spy: big «Шпигун» (Spy), small «Тема: Транспорт» (Theme: Transport) or «Локацію ти не знаєш» (You don't know the location).

No role gets its own colour anywhere before the reveal. Add an automated check: blur screenshots of a spy card and a civilian card heavily, then assert the diff is below a threshold.

### 2. [blocker] The in-round «Перевірити свою роль» (Check my role) is a silent cheat for the spy
**Problem.** The flow «вибрати себе → утримати» (pick yourself → hold) lets anyone pick *any* player. The spy picks a civilian, holds, reads the location and wins. Nothing records it. Even honest misuse leaks: a civilian who opens someone else's card learns whether that person is the spy. Note that only civilians ever need a re-check, because a spy never forgets being the spy. So the feature exists to reveal the location, and that is exactly what the spy wants.
**Fix.**
- Every re-check is public. Show a toast, plus a persistent line on the round screen: «Перевіряли роль: Олена ×1, №5 ×2» (Role checked: Olena ×1, No. 5 ×2). If the real Olena did not check, she will say so. That is the social control pass-and-play relies on.
- A re-check always uses the hold gesture, whatever the reveal setting, so it is a visible, sustained action.
- Add a setup rule «Дозволити перевірку ролі» (Allow role re-check; default on, off for competitive groups).

### 3. [major] The previous player can open the next player's card; the 600 ms guard only stops accidents
**Problem.** After «Сховати і передати далі» (Hide and pass on) the phone is still in the previous player's hand, showing «Я Іван — показати» (I'm Ivan — show). A curious civilian learns whether Ivan is the spy; a spy learns the location. Pass-and-play cannot prevent this, and the concept does not even make it *detectable*.
**Fix.** Make it tamper-evident. Count card opens per player during the deal (`opens[i]`). On the round screen show neutral statistics, not accusations: «Ролі відкрито: 8 гравців, 9 переглядів (№3 ×2)» (Roles opened: 8 players, 9 views (No. 3 ×2)). Use the same counters as finding 2. Make the pass screen loud (huge name, «Передай телефон: Іван» — Pass the phone to: Ivan) so that someone lingering on it is visible.

### 4. [major] The number of actions and the button positions are unspecified, and that is where double-taps happen
**Problem.** The deal has two states, a reveal-style setting and a guard only after «Сховати» (Hide). Hold mode might take tap + hold + tap (three actions). Several dangerous sequences are open:
- **Double tap.** A double tap on «Показати» (Show) lands on «Сховати» if both sit in the same spot. That player is skipped without ever seeing the role.
- **Ghost click.** If an action fires on `pointerdown`, the browser's following `click` lands on whatever button the new screen has at the same coordinates.
- **Keyboard auto-repeat (PC).** Holding Enter or Space fires repeated activations and advances several players.

**Fix.** Exactly two actions per player in both modes:
- *Hold mode (make it the default):* pass screen «Олена — утримуй, щоб побачити» (Olena — hold to see). Hold shows the card; release hides it instantly. Re-holding is allowed and counted. «Передати далі →» (Pass on →, bottom bar) becomes enabled only after the card has been visible for at least 600 ms in total. One tap moves to Ivan's pass screen.
- *Tap mode:* «Показати» → card → «Сховати й передати» (Hide and pass; enabled after 700 ms) → next pass screen.

General rules:
- Guards apply in both directions.
- The "show" and "pass" controls sit in different screen regions with different sizes.
- Actions fire on `click` or `pointerup`, never on `pointerdown` (the hold area is the only exception).
- Ignore `keydown` events with `event.repeat`, and require a `keyup` between steps.
- A hold must last at least 120–150 ms before it reveals, so brushing the screen does nothing.

### 5. [major] Hold-to-reveal will fight the operating system
**Problem.** The OS gets in the way of a long press:
- A long press triggers text selection, the iOS callout or "Look Up", the Android context menu and image drag.
- Dragging down triggers Chrome's pull-to-refresh in a browser tab, which reloads the page mid-deal.
- A swipe from the screen edge triggers the back gesture.
- The OS can take the pointer away (`pointercancel`). If that is not handled, the card stays visible.
- If the hold area sits under the text, the finger covers the location.

**Fix.**
- On game screens: `user-select: none; -webkit-user-select: none; -webkit-touch-callout: none`, `touch-action: none` on the hold area, `contextmenu` → `preventDefault`, and `overscroll-behavior: none` on `html` and `body`.
- Use pointer capture. Hide the card on `pointerup`, `pointercancel`, `lostpointercapture` and `blur`, and ignore a second pointer.
- Put the hold area in the lower third (thumb zone), away from the screen edges. Put the role text in the upper half.
- Desktop: hold the mouse button or hold Space.

### 6. [major] The card can leak through the app switcher, the tab switcher, a screen lock or a fade-out
**Problem.**
- Tap mode leaves the card on screen until someone taps.
- iOS and Android snapshot the app for the recent-apps switcher, and Chrome makes tab-switcher thumbnails. Either picture can show the role.
- A 200 ms fade-out shows the text to the next person.
- Hiding through signal state happens on the next render, which can be too late for a snapshot.

**Fix.**
- Hide *synchronously* by toggling a class on the root element directly, without waiting for a render. Do it on `visibilitychange`, `pagehide`, `blur` and `freeze`.
- Hide instantly with no fade-out (a fade-in is fine).
- In tap mode, auto-hide after about 8 s.
- In Capacitor, use a privacy-screen plugin (Android `FLAG_SECURE`, a cover over the iOS switcher snapshot).
- Admit in the docs that a PWA cannot fully control OS snapshots, and that hold mode is the safe one. Another reason to make hold the default.

### 7. [major] Game screens follow the system theme, so a white screen becomes a beacon in a dark room
**Problem.** Theme «системна» (system) means many phones deal on a white screen. Passing a white screen around a dark room lights up faces and makes every glance obvious. Add the white flash before CSS loads and the white launch screen of an iOS home-screen app.
**Fix.**
- Deal, round and reveal screens are always dark: near-black background, text at about 80% white. The theme setting affects menus and the editor only.
- In `index.html`, inline the critical background colour (hashed in the CSP, see finding 53).
- Set `<meta name="color-scheme" content="dark light">`, `theme-color`, the manifest `background_color` and the Capacitor splash colour to the same dark value.

### 8. [minor] Screen readers will read the role aloud
**Problem.** With TalkBack or VoiceOver on, the revealed role is spoken through the loudspeaker.
**Fix.** No `aria-live` on the card; it is announced only when it gets focus. Add one line in «Правила» (Rules): with a screen reader, use headphones.

---

## B. Large groups, setup, names

### 9. [major] The concept does not model how a group of 20–60 people actually uses one phone
**Problem.**
- 60 hand-offs at 8–10 s each is 8–10 minutes of dealing.
- Sixty people do not sit in an arm's-reach circle.
- `Session.order` (a shuffled turn order) means 60 people must keep consulting a phone lying somewhere to know who is next.
- Typing 60 names is a non-starter.
- The cap "3–60" contradicts "any size".

**Fix.**
- Turn order = deal order = seating order, clockwise from the starter. Drop the shuffled `order` from the Session.
- No names is the default above about 10 players. The pass screen shows the number large and the card says «Ти — №17» (You are No. 17), so a number maps to a person.
- Document the "host carries the phone" pattern in the rules: the host holds the phone and each player holds the reveal area. The flow from finding 4 already supports it.
- Raise the cap to 99 (warnings instead of a hard limit).
- Usability target: no more than 5 s per player hand-off, measured with a real group.

### 10. [major] The spy limit ⌊(n−1)/2⌋ is wrong at both ends, and there is no default
**Problem.** With n = 5 it allows 2 spies against 3 civilians, which is almost unwinnable for the civilians. With n = 60 it allows 29 spies. No default is stated. The concept also does not say whether players are told how many spies there are.
**Fix.**
- Default «Авто» (Auto) = `1 + ⌊(n − 3) / 7⌋`: 1 spy for 3–9 players, 2 for 10–16, 3 for 17–23, 9 for 60.
- Maximum = `max(1, ⌊(n − 1) / 3⌋)`, so there are always at least twice as many civilians as spies plus one (the 3-player game, with its single spy, is the only exception): 1 for n ≤ 6, 2 for 7–9, 19 for 60.
- The round screen shows «Шпигунів: 2» (Spies: 2) publicly.

### 11. [major] With several spies: do they know each other? Unspecified
**Fix.** Add a setup rule «Шпигуни знають одне одного» (Spies know each other; default off). When it is on, the spy card's small line reads «Інші шпигуни: Олена, №7» (Other spies: Olena, No. 7), using the same template as finding 1. Without names, use numbers.

### 12. [major] The names toggle creates two sources of truth for the player count
**Problem.** There is a counter (3–60) and also a names list. Which one wins? If seven of the usual nine friends come tonight, do you delete two names and type them in again next week? Duplicate names make «Я Олена» (I'm Olena) ambiguous.
**Fix.**
- A saved roster where each name has a «грає сьогодні» (playing tonight) toggle.
- With names on, the count is derived from the present names and the counter is hidden. With names off, only the counter exists.
- Names are unique (auto-suffix «Олена 2») and at most 20 graphemes.
- Names are listed in seating order. Reorder them with up/down buttons, because drag-and-drop is painful on phones.

### 13. [major] Setup is a long scroll with a +/− stepper up to 60
**Problem.** Five sections on one phone screen come to 2–3 screens of scrolling. Getting to 40 players takes 37 taps. With many modules the chips become a wall. «Роздати ролі» (Deal roles) sits off-screen.
**Fix.**
- Compact summary rows that open their editor: «Гравці · 8 ›» (Players), «Модулі · 3 · 74 локації ›» (Modules · 3 · 74 locations), «Таймер · 8 хв ›» (Timer · 8 min).
- A sticky bottom «Роздати ролі» that, when disabled, shows the reason inline.
- Player count: a stepper plus a tappable number field (`inputmode="numeric"`) plus quick presets (4, 6, 8, 10, 15, 20).
- Module picker as a sheet with search.
- «Грати як минулого разу» shows its summary under the button («8 гравців · Питання · 8 хв · 3 модулі» — 8 players · Questions · 8 min · 3 modules).

### 14. [major] Two places select modules for the game
**Problem.** The Modules screen has «у грі» (in play) toggles, and Setup has multi-select chips. Is it the same state or not? Either way, users will toggle in one place and be surprised in the other.
**Fix.** Keep one source of truth, `setup.moduleIds`. The library becomes management only: create, edit, import, export, and «сховати» (hide) for built-ins. Remove the «у грі» toggle from the library.

### 15. [minor] Game rules live in Settings
**Problem.** «Шпигун знає тему» (Spy knows the theme) and «не повторювати локації» (don't repeat locations) are *rules* the group wants to see and agree on before dealing. Settings are device preferences.
**Fix.** Move rule toggles into a collapsed «Додатково» (Advanced) section of Setup, saved with the Setup: spy knows theme, spies know each other, allow re-check, round list size. Settings keeps theme, reveal style, vibration and sound.

---

## C. Round, timer, reveal

### 16. [major] «Завершити раунд» (End round) is one tap away from revealing everything
**Fix.** Ending the round needs confirmation: a 1 s hold, or a second step with «Показати шпигуна» (Show the spy). The control is never next to «Перевірити роль» (Check role). The reveal screen is never reachable through back or forward history.

### 17. [major] The timer is under-specified: pause, background, lock, alarm
**Problem.**
- `setInterval` is throttled in the background, and JS is frozen while the phone is locked.
- An alarm cannot fire while the screen is locked.
- On iOS, Web Audio has to be unlocked by a user gesture and is muted by the ring/silent switch.
- There is no pause (the pizza arrives) and no «+1 хв» (+1 min).
- The timer starts when the last player hides the card, while the phone is still on its way to the table.

**Fix.**
- Persist `endsAt` (epoch ms) while running and `remainingMs` while paused, and render from the clock, not from tick counting.
- The round opens in a «Почати раунд» (Start round) state (or a 3-2-1 countdown), so the timer starts when the group is ready.
- Pause, resume and «+1 хв».
- The alarm is a full-screen dark-room-friendly colour pulse plus a haptic plus a sound. Unlock the `AudioContext` on the start tap and generate the beep with an oscillator (no audio file).
- Optional in Capacitor: a local notification for the end of the timer when the app is in the background.
- Consider scaling the default with the group (8 min for ≤ 8 players, longer for big groups).

### 18. [minor] The Associations helpers are mostly noise
**Problem.** The shuffled turn order is harmful in person (see finding 9). The «лічильник кола» (round-the-circle counter) needs somebody to tap after every turn, and nobody will.
**Fix.** The Associations round screen shows the starter, the direction («за годинниковою стрілкою» — clockwise) and a static «Кіл до голосування: 2» (Circles before the vote: 2). At most one big manual «Коло +1» (Circle +1) button. Drop the generated order.

### 19. [minor] Announcing the starter is meaningless without names
**Fix.** Show «Починає №5 (п'ятий, хто отримав телефон)» (No. 5 starts — the fifth person to get the phone). Optionally avoid the same starter twice in a row; the starter is independent of roles, so this leaks nothing.

### 20. [major] There is no re-deal after a leak
**Problem.** Someone saw a card, or the phone landed face-up. The only path is «Перервати гру?» (Abort the game?) → Home → Setup → deal.
**Fix.** Add «Перероздати» (Re-deal) to the round menu and to the abort dialog. It deals a new location (excluding the leaked one) and new spies with the same setup, in one tap.

### 21. [major] The public location list must be designed for the spy, and it must not leak
**Problem.** Thirty or more locations in a plain list are hard to scan on a phone lying on the table. If the list puts the active module's group first, marks recently played locations, or highlights anything, it tells the spy something.
**Fix.**
- Sort А–Я (Ukrainian A–Z) with Ukrainian collation (finding 42). Group by module only when there are at least 2 modules, with the groups in a fixed order.
- Search, large type.
- The list equals the round's candidate list (finding 27): no marks, no "played" badges, nothing that depends on the chosen location.

---

## D. Lifecycle and environment

### 22. [major] Reload and resume only cover the deal phase
**Problem.** The concept restores the pass screen mid-deal. It says nothing about reloading during the round (timer), during the reveal, or opening a session from yesterday.
**Fix.**
- Persist the phase and the timer state after *every* transition (one small key).
- Restore to the same phase, but never straight to a visible card.
- Home shows «Продовжити гру (роздача 5/8)» (Continue game (deal 5/8)) or «Продовжити раунд (3:12)» (Continue round (3:12)), with «Скинути» (Reset).
- Expire sessions after about 12 h.

### 23. [major] The back button will not behave as described in Capacitor, and it can leak on iOS
**Problem.**
- `popstate` fires after the navigation, so intercepting it needs sentinel history entries.
- Capacitor Android: the hardware back button goes through the App plugin. Registering a `backButton` listener disables the default behaviour, and without a listener the WebView just goes back in history or exits the app.
- Capacitor iOS: there is no hardware back, and WKWebView swipe-back gestures are off by default, so every screen needs a visible back control.
- iOS Safari's edge-swipe back may preview a snapshot of the previous history entry. If the card had its own entry, the swipe shows it.
- A native `confirm()` in a WebView shows an ugly dialog headed with the origin.

**Fix.**
- One `nav` module. App state holds a screen stack.
- Push one history entry per top-level screen, *never* one per deal step or card.
- `popstate` → `nav.back()`; in Capacitor, `App.addListener('backButton', nav.back)`.
- During the deal, back first hides the card, then opens an in-app dialog «Продовжити / Перероздати / Вийти» (Continue / Re-deal / Exit).
- Every screen except Home has a visible back button.

### 24. [major] Layout robustness for "all devices" is not specified
**Problem.**
- `100vh` jumps on iOS with its dynamic toolbars.
- Notches and the home indicator; Android 15 edge-to-edge in Capacitor (older WebViews may report 0 safe-area insets).
- A phone in landscape: the card must fit 640×360 as well as 360×640.
- Tablets and desktops: full-width 48 px buttons stretched across 1366 px look broken.
- System font scale up to 200% (an Android WebView may follow the system font size).
- A 40-character location in 64 px type overflows.

**Fix.**
- `height: 100vh; height: 100dvh;`, `viewport-fit=cover` with `env(safe-area-inset-*)` padding.
- Content column at most about 480 px wide, centred on tablets and desktops.
- Card text auto-fits: measure and shrink down to a 24 px minimum, with `overflow-wrap: anywhere`.
- Do not lock orientation in the PWA.
- Test widths and settings: 320×568, 360×640 in both orientations, 768×1024, 1366×768, 200% text.

### 25. [minor] Mobile form ergonomics
**Problem.**
- iOS zooms into inputs with a font size below 16 px.
- Chrome autofill pops up on inputs whose name looks like "name".
- In "add location", Enter should add the item and keep the keyboard open.
- The on-screen keyboard covers sticky bottom bars.
- `type="number"` changes its value on mouse-wheel scroll on PC.

**Fix.**
- Input font size of at least 16 px.
- `autocomplete="off"` with non-semantic `name` attributes.
- `enterkeyhint="next"`: Enter adds the row and focuses a new empty row.
- Hide sticky bars while an input has focus (or track `visualViewport`).
- Use a text input with `inputmode="numeric"` instead of `type="number"`.

---

## E. Game logic

### 26. [major] The anti-repeat rule leaks information to the spy
**Problem.** "The last N played are skipped" is a known rule. A spy who remembers previous rounds can cross them off. In a 30-location pool with N = 10, a blind guess goes from 1/30 to 1/20. In a 20-location pool, N = 10 means 1/10. A shuffle-bag would be worse: near the end of the bag everyone knows the few that remain.
**Fix.** Use soft weighting, never exclusion. Recently played locations get a weight of about 0.15 instead of 1, so no location is ever impossible. With one recent location in a 30-pool, an immediate repeat has a probability of about 0.5%: invisible to players, but no deduction possible. Store a `lastPlayed: Record<normKey, epochMs>` (capped at about 500 entries) keyed by normalized name (finding 28). That makes it work across module changes and duplicates.

### 27. [major] Pool size is not validated in either direction
**Problem.**
- An empty selection.
- A module with 1 location: the spy reads the list and wins instantly.
- «Усі» (All) with 10 modules gives 300+ locations, and the spy cannot realistically guess from the public list. The classic balance assumes about 20–30 locations.

**Fix.**
- Hard block when the pool has fewer than 2 locations: the deal button is disabled and shows the reason.
- Warn below 8 («шпигуну занадто легко» — too easy for the spy) and above 40 («шпигуну дуже важко» — very hard for the spy).
- Add a rule «Локацій у раунді: усі / 20 / 30» (Locations per round: all / 20 / 30). It draws a random subset that contains the real location, and that subset becomes the round's public list. Store it in the Session. This fixes the balance for big modules at almost no UI cost.

### 28. [major] Duplicates across modules, and Ukrainian-specific normalization
**Problem.**
- «Лікарня» (Hospital) in two selected modules doubles its probability and appears twice in the public list. Which module name goes on the card and into the spy's theme hint?
- «Кав’ярня» (U+2019), «Кав'ярня» (U+0027) and «Кавʼярня» (U+02BC) (all "Café") are the same word but different strings.
- Also: case, double spaces, NFC versus NFD, zero-width characters, Latin look-alikes («Бaнк» (Bank) written with a Latin `a`).

**Fix.** One function, `normKey(s)`:
1. NFC.
2. Remove zero-width characters (finding 57).
3. Trim and collapse whitespace.
4. `toLocaleLowerCase('uk')`.
5. Map `’ ʼ ' \` ´ ‘` to a single apostrophe.

The pool is unique by key. The module for the card and the theme hint is picked at random among the selected modules that contain the location. Editor duplicate highlighting, history and built-in exclusions all use the same key. Optional: warn on mixed Latin and Cyrillic inside one word.

### 29. [major] Saved setups go stale
**Problem.** «Грати як минулого разу» can point at a deleted module, or a module that now has 0 locations. The result is an empty pool, then a crash or nonsense.
**Fix.** Sanitize the Setup on load and again before every deal: drop unknown ids and recompute the pool. If the pool is invalid, open Setup with a one-line explanation instead of dealing.

### 30. [minor] The theme hint is redundant or misleading in common setups
**Problem.** With one module selected, «тема» (theme) tells the spy nothing new; the public list already says it. With duplicates it is ambiguous. Module names like «Мої» (Mine) are useless as hints.
**Fix.** Show «Тема: …» (Theme: …) only when the pool spans at least 2 modules, and say so in the toggle description.

### 31. [minor] Choosing uniformly over locations drowns small modules
**Problem.** Base (120 locations) plus «Наша компанія» (Our crowd, 8 locations): a custom location comes up in about 6% of rounds. People who made a custom module expect to see it.
**Fix.** Keep "uniformly over locations" as the default, and consider a rule «спершу випадковий модуль, потім локація» (first a random module, then a location). At minimum, document the behaviour.

### 32. [minor] The randomness is correct; testability and perceived fairness are not covered
**Problem.** `crypto.getRandomValues` with rejection sampling is right. But it is not injectable for tests. Players also read normal streaks ("I was the spy three times in a row") as a rigged app.
**Fix.**
- Inject an `rng` interface into game logic: crypto in production, a seeded PRNG in tests.
- Chi-square tests over 100k deals for the spy and location distributions.
- One sentence in the rules: «серії трапляються» (streaks happen).
- Do **not** add anti-streak weighting for spies. It leaks information ("last round's spy is probably safe now").

---

## F. Module library and editor

### 33. [blocker] The built-in "overlay" semantics are undefined, and they will bite on the first content update
**Problem.** If the overlay is a full copy of the location list, every built-in a user touched is frozen forever: typo fixes and new locations in later versions never arrive, and nobody is told. If the overlay is a diff, it needs stable location ids, which `locations: string[]` does not have. «Повернути стандартний» (Restore default) throws away all of the user's changes in one tap. Overlays are a storage-format decision: once shipped, migrating them is painful.
**Fix.** Built-ins are read-only content with an `id` and a `contentVersion`. For each built-in, the user side stores only `{ hidden?: true, disabled?: normKey[] }`. That lets people switch off locations their group dislikes without forking, and it survives content updates; a renamed location simply becomes enabled again, which is acceptable. Anything more (rename, add, reword) is «Дублювати й редагувати» (Duplicate and edit), which creates a normal user module. Never store `builtin: true` on user data.

### 34. [major] Gaps in the data model
**Problem.**
- `Module.tag` is undefined.
- `builtin` is a stored flag, so an import can claim to be built-in.
- There is no `contentVersion`.
- `Setup.players: string[]` mixes up the count and the names.
- The Session has no timer state, no open or check counters, no round list and no module-name snapshot (the module can be deleted mid-session).
- There is no history model.
- Imports have no `createdAt` and no `sourceId`.

**Fix.** A sketch for v2:
```ts
type Key = string; // normKey(name)
UserModule   { id, name, description?, locations: string[], createdAt, updatedAt, sourceId? }
BuiltinPrefs { [builtinId: string]: { hidden?: true; disabled?: Key[] } }
Roster       { people: { id, name, present: boolean }[] }        // seating order
Setup        { mode, useNames, count, spies: number | 'auto', moduleIds, timerSec,
               rules: { spyKnowsTheme, spiesKnowEachOther, allowRecheck, roundListSize } }
Session      { v, id, startedAt, setupSnapshot, labels: string[],
               location, moduleName, roundList: string[], spyIdx: number[], starter,
               phase: 'deal' | 'ready' | 'round' | 'reveal',
               deal: { idx: number, opens: number[] }, checks: { p: number, at: number }[],
               timer: { running: boolean, endsAt?: number, remainingMs?: number } }
History      { lastPlayed: Record<Key, number> }                 // capped ~500
```
Drop `tag` and `order`. Store `Session` under its own small key and rewrite it after every transition.

### 35. [major] Import and export formats are not defined
**Problem.** «Файл / скопіювати» (File / copy): in what format? JSON pasted into Telegram is unreadable for humans. There is no multi-module export and no versioned envelope.
**Fix.** Two formats, both accepted by the same import entry point (detected automatically):
- JSON: `{ "format": "spy-modules", "v": 1, "modules": [ { "name", "description", "locations": [] } ] }`. Also accept a bare module object or a bare array.
- Plain text for messengers (`# Назва модуля` is the module name, `> необов'язковий опис` an optional description, then one location per line):
  ```
  # Назва модуля
  > необов'язковий опис
  Аеропорт
  Банк
  ```
  Several modules are separated by `#` headers. A text with no header becomes a new module (its name is asked for) or is appended in the editor.

Export one module, a multi-selection, or «Усі мої модулі» (All my modules). Use the share sheet where it exists, otherwise copy or download.

### 36. [major] Import conflicts are not defined
**Problem.** The cases to cover: the same id, the same name, identical content, importing a shared built-in, and re-importing a friend's updated version.
**Fix.**
- Never trust imported ids. Generate new ids and keep `sourceId` (the imported id, or a content hash).
- Show a preview before committing: «3 модулі, 87 локацій · 1 вже є (такий самий зміст), пропущено · 1 з такою назвою: [Замінити] [Зберегти обидва] [Пропустити]» (3 modules, 87 locations · 1 already present (same content), skipped · 1 with the same name: [Replace] [Keep both] [Skip]).
- Same `sourceId` with different content → «Оновити» (Update).
- Content identical to a built-in → «Вже є вбудований» (Already built in).
- The whole import is atomic and can be undone with one action.

### 37. [major] The rules for bulk paste are missing
**Problem.** Real lists arrive as `1. Лікарня`, `1)Банк`, `- Школа`, `• Пляж`, one line with commas, spreadsheet columns separated by tabs, CRLF line endings, trailing dots or semicolons, «quotes», blank lines and stray headers.
**Fix.** A parser spec with tests:
- Split on `\r?\n`. If there is exactly one non-empty line and it contains `,` or `;`, offer to split on that character.
- Strip leading markers with a regex such as `^\s*(?:\d{1,3}[.)](?!\d)\s*|[•·▪●◦*]\s*|[-–—]\s+)`.
- Strip surrounding quotes (`«» “” "" ''`) and trailing `[.,;:]`, then collapse whitespace.
- If most lines contain a tab, take the first column.
- Drop empty lines. Remove duplicates by `normKey`, both inside the paste and against the existing list. Keep emoji.
- Show a preview before applying: «Додати 27 · дублікатів 3 · порожніх 2 · задовгих 1» (Add 27 · duplicates 3 · empty 2 · too long 1). Include a separator switch («рядок / кома / крапка з комою» — line / comma / semicolon) and a choice between «Додати до наявних» (Add to existing) and «Замінити все» (Replace all).
- Required test cases (inputs are literal Ukrainian list items): `1. Лікарня` → `Лікарня`; `1)Банк` → `Банк`; `1-й поверх` unchanged; `7 чудес світу` unchanged; `1.5 км від міста` unchanged; `— Пляж` → `Пляж`; `-20 градусів` unchanged; `Аеропорт, Банк, Пляж` → 3 items; `«Кав’ярня»;` → `Кав’ярня`; `🏥 Лікарня` kept as is.

### 38. [major] There is no undo for destructive actions
**Problem.** None of these can be undone: deleting a location, deleting a module, the «Замінити все» paste, sorting А–Я (it destroys the user's order), «Повернути стандартний», «Скинути все» (Reset everything), an import that replaces modules.
**Fix.**
- One level of undo: snapshot the affected entity before every destructive operation, then show a toast such as `Видалено модуль «X» · Скасувати` (Module "X" deleted · Undo) for 8 s.
- «Скинути все» sits behind a hold-to-confirm and automatically keeps a backup snapshot until the next successful launch.

### 39. [major] Editor save behaviour and performance are unspecified
**Problem.** Is it autosave or an explicit "Save"? What happens on back with unsaved changes? Writing the whole modules blob to localStorage on every keystroke is a synchronous `JSON.stringify` of up to megabytes on the main thread, which janks cheap phones. Five hundred live `<input>` elements are heavy on a low-end Android.
**Fix.**
- Autosave with a 400 ms debounce, plus a flush on `pagehide` and `visibilitychange`.
- One storage key per module, so a write touches one module.
- Rows render as text with one active input at a time (tap to edit). Add `content-visibility: auto` on rows.
- Detect duplicates with a `Map` of counts (O(n)), not pairwise comparison.

### 40. [major] Limits: silent truncation is wrong, and the numbers do not fit in storage
**Problem.**
- Cutting names to 40 characters on import changes data without saying so.
- 200 modules × 500 locations × 40 characters is up to 4 million characters, about 8 MB as UTF-16. That is beyond localStorage quotas (about 5 MB per origin, depending on the browser).
- `.length` counts UTF-16 units: an emoji counts as 2 to 11, and `slice` can cut a surrogate pair in half and produce "�".

**Fix.**
- A global cap (for example, 20,000 locations and about 1.5 MB serialized), checked before committing.
- Per-field limits counted in graphemes (`Intl.Segmenter`, falling back to `Array.from` code points).
- In the editor, a "38/40" counter that blocks further input.
- On import, report «N назв обрізано» (N names truncated) in the preview.

### 41. [major] There is no full backup or restore
**Problem.** Local data dies more easily than people think:
- Safari deletes script-written storage of sites that are not installed after 7 days without a visit.
- A Safari tab and the home-screen app have separate storage.
- An OS may purge WebView storage inside Capacitor.
- Users clear their browser data.
- Moving from the PWA to the Capacitor app means a different origin, so the app starts empty.

**Fix.** «Резервна копія» (Backup) in Settings: export everything (user modules, built-in preferences, roster, settings, history) as one JSON file or share, and restore it with a preview. Call `navigator.storage.persist()` where it is supported. Add a gentle reminder after editing: «3 власні модулі без резервної копії» (3 custom modules without a backup).

### 42. [minor] Ukrainian sorting and search
**Problem.** The default `sort()` compares UTF-16 code units, so Є, І and Ї land before А and Ґ lands after Я. A search for «кавярня» misses «Кав’ярня». Library search covers module names only.
**Fix.**
- Sort with `new Intl.Collator('uk', { sensitivity: 'base' })`.
- Search against `normKey` with apostrophes removed.
- The library search also matches location names (`де є «Аеропорт»?` — which module has "Airport"?).

### 43. [minor] Sharing between phones without a server: be realistic
**Problem.** Users will ask for it. A QR code tops out at about 2.9 KB, and Cyrillic in UTF-8 takes 2 bytes per character, so a code holds roughly 60–100 locations, or 2–3 times more compressed. Scanning inside the app means a camera permission and a decoder. `BarcodeDetector` is missing on iOS Safari and Firefox, and a decoder library costs 30–50 KB, which blows the size budget.
**Fix.**
- v2: share text or JSON through the share sheet into a messenger and paste it on the other phone. That covers almost every real case.
- Later, and only if the PWA is hosted: a link that carries the payload in the URL fragment (`#import=<deflate + base64url>`, using `CompressionStream` where available). The fragment is never sent to the server. Show it as a QR code that the other phone scans with its native camera. The import still goes through preview and confirmation.
- No in-app scanner. Capacitor deep links are a separate, later task.

---

## G. Tech stack and platform

### 44. [blocker] "All devices" has no baseline and no build target
**Problem.** Since Vite 7 the default `build.target` is `'baseline-widely-available'` (Chrome/Edge 107, Firefox 104, Safari 16). iPhones stuck on iOS 15 (6s, 7, SE first generation) may get a blank screen on syntax they do not support. Vite never polyfills APIs. A single use of any of these breaks old devices:
- `structuredClone`, `Array.prototype.at`, `Object.hasOwn`, `crypto.randomUUID` (all Safari 15.4);
- CSS `dvh` and `:has` (15.4), container queries (16), `color-mix` (16.2), native CSS nesting (16.5).

**Fix.**
- Write the baseline down. A proposal: iOS Safari 15+, Chrome and Android WebView 90+, Firefox ESR, current Samsung Internet.
- Set `build.target` explicitly (for example `['es2020', 'safari15', 'chrome90', 'firefox102']`) and add a matching `browserslist`.
- Lint with `eslint-plugin-compat`, and give CSS fallbacks.
- A tiny classic (non-module) boot check that shows a readable «Ваш браузер застарий» (Your browser is too old) page instead of a blank one.
- Pin exact versions of Vite, TS and Preact, and do not chase new majors mid-project. A Rolldown-based Vite has shifted plugin compatibility between releases.

### 45. [major] Half the features need a secure context, so testing on a phone over LAN http will mislead
**Problem.** The service worker, Wake Lock, the Clipboard API, Web Share, `crypto.randomUUID` and `navigator.storage.persist()` need HTTPS. `localhost` is exempt; a phone opening `http://192.168.x.x` is not. The prototype "works" on the PC and falls apart on the phone.
**Fix.** For phone testing, serve Vite over HTTPS (`@vitejs/plugin-basic-ssl` or mkcert), or deploy preview builds to an HTTPS static host. Generate ids from `getRandomValues` instead of `randomUUID`. Feature-detect everything.

### 46. [major] Make the game an explicit, pure state machine
**Problem.** Back, reload, visibility changes, the timer, SW updates and re-checks all interact with the deal. Spread across components, these interactions are where the leaks in section A come from, and they cannot be tested.
**Fix.** A framework-free `game/` module with phases and allowed transitions:

`setup → deal.pass(i) ⇄ deal.card(i) → … → ready → round(running | paused) → reveal`

Back, `visibilitychange`, timer ticks and «Перероздати» are events. Inject `rng` and `clock`. Persist after every transition. The UI only renders state and sends events. Then "back while a card is visible" and "reload while a card is visible" become unit tests.

### 47. [major] Storage: synchronous now and asynchronous later is a refactoring trap, and the Capacitor target is wrong
**Problem.**
- localStorage is synchronous. Capacitor Preferences returns Promises, so every call site would have to change.
- Preferences is UserDefaults on iOS and SharedPreferences on Android, meant for small values, not megabytes of modules.
- Capacitor's documentation warns that WebView localStorage and IndexedDB can be cleared by the OS.
- Changing Capacitor's origin (`androidScheme`, `hostname`) after release orphans all stored data. Capacitor 6's switch of the Android default scheme from `http` to `https` did exactly that to many apps.

**Fix.**
- `storage.ts` is asynchronous from day one: `get`, `set`, `remove`, `keys` all return Promises. Load everything once at boot into memory (signals) and write through with a debounce.
- Key layout: `meta` (schema version), `settings`, `setup`, `roster`, `session`, `history`, `builtinPrefs`, `modIndex` (names and counts, enough for the Setup screen), and `mod:<id>` per user module.
- Web implementation: localStorage, plus `storage.persist()` where available.
- Native implementation: Preferences for the small keys, Filesystem JSON files for modules. On first native launch, a one-time migration from the WebView's localStorage.
- Pin `androidScheme` and `hostname` in `capacitor.config` from the first release.

### 48. [major] There is no handling for corrupted or unavailable storage
**Problem.**
- A `JSON.parse` error at boot gives a white screen.
- Accessing localStorage itself can throw (storage blocked, some privacy modes).
- `setItem` throws `QuotaExceededError`.
- A migration that crashes halfway leaves the data half-migrated.

**Fix.**
- For each key: try, parse, validate. On failure, move the raw value to `corrupt:<key>:<ts>` (keep a few at most), continue with defaults, and show a banner «Частину даних пошкоджено · Експортувати сирі дані» (Some data is corrupted · Export raw data).
- Migrations run in memory: read everything → migrate → validate → write. Keep `backup:pre-v<N>` until the next successful boot.
- When storage is unavailable, fall back to memory with the banner «Дані не зберігатимуться» (Data will not be saved).
- Catch quota errors and say what to delete.
- An error boundary at the root with «Перезапустити» (Restart) and «Скопіювати звіт про помилку» (Copy error report). The report stays local; this replaces crash reporting in an app that makes no network requests.

### 49. [major] The service worker: right idea, risky to hand-write, must never update mid-game, must not run inside Capacitor
**Problem.**
- A hand-written precache needs the hashed file list from the build. A hand-maintained list breaks on the next build.
- `skipWaiting` plus `clients.claim` can swap the assets under a running game. Lazy chunks then 404 after an update and the screen goes blank.
- A service worker in dev caches dev modules and confuses everyone.
- In Capacitor Android, a registered service worker can keep serving the *old* bundle after a store update. In Capacitor iOS (`capacitor://` scheme) service workers are not available anyway.

**Fix.**
- Generate the precache list with a 20-line Vite plugin (`generateBundle`), or use `vite-plugin-pwa` in `injectManifest` mode. It is a build-time dependency with zero runtime bytes, which removes the reason to hand-write it.
- Name the cache after the build hash and delete old caches in `activate`.
- No automatic `skipWaiting`. The new worker waits, and Home (never a game screen) shows «Доступне оновлення · Оновити» (Update available · Update); it applies on tap or on the next cold start.
- Register only in production builds and only when not running natively. In native builds, actively unregister any existing worker.
- Ship one JS chunk. The app is tiny, and code-splitting the editor saves a few KB while adding the whole "chunk 404 after update" class of bugs.
- Tests: launch offline, update during an active session, update with two tabs open.

### 50. [major] Platform differences need one adapter layer, designed now
**Problem.** The concept assumes web APIs and a later "swap". The reality, feature by feature:
- **File export.** `<a download>` with a blob URL works in desktop browsers and Android Chrome, is clumsy on iOS Safari, and does nothing in Android WebView (Capacitor).
- **File import.** `accept=".json"` makes many Android pickers grey out JSON files saved from messengers, because they are stored as `application/octet-stream`.
- **Web Share.** Missing in Android WebView. It needs transient user activation, so an `await` (compression, building a file) before `share()` can lose it; Safari is strict about this. A user cancel throws `AbortError`, which is not an error to show.
- **Clipboard read.** Permission prompts, the iOS "Paste" bubble, limited Firefox support.
- **Vibration.** Not supported in iOS Safari at all. Chrome needs an earlier user tap.
- **Wake Lock.** Released automatically when the page is hidden, so it must be re-acquired on `visible`. Reportedly broken in iOS home-screen apps before iOS 18.4.
- **Back.** See finding 23.

**Fix.**
- `platform.ts` exposes `share(text | file)`, `saveFile(name, data)`, `pickFile()`, `copy(text)`, `haptic('reveal')`, `keepAwake(on)`, `onBack(cb)` and `privacyScreen(on)`.
- Web implementation, feature-detected with fallbacks:
  - share falls back to copy, then to download;
  - file input with a permissive `accept` (`.json,.txt,application/json,text/plain,application/octet-stream`), validated by content;
  - an always-present paste textarea, with «Вставити з буфера» (Paste from clipboard) only as an enhancement;
  - share payloads built *before* the tap.
- Native implementation: `@capacitor/share`, `@capacitor/filesystem`, `@capacitor/haptics`, a keep-awake plugin, a privacy-screen plugin and the App `backButton` listener.

### 51. [major] Fonts: drop them
**Problem.** A custom Cyrillic+Latin woff2 weighs about 20–40 KB per weight. Two weights cost more than the whole JS+CSS budget, and the budget conveniently leaves fonts out. There is a flash of unstyled text on first load. Naive subsets (Cyrillic block plus Basic Latin) miss characters Ukrainian text uses everywhere: ʼ (U+02BC), ’ (U+2019), «» (U+00AB/00BB), — (U+2014), … (U+2026), № (U+2116). Those then render from a fallback font in the middle of a word.
**Fix.** `font-family: system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", sans-serif`. It renders Cyrillic very well on Android (Roboto/Noto), iOS (SF) and Windows (Segoe UI) for 0 bytes. If a display face is wanted for the card, use one variable font, subset with an explicit glyph list that includes the characters above, with `font-display: swap`, preloaded and counted in the budget.

### 52. [minor] The budget is loose and unmeasured
**Problem.** 60 KB gzip is roughly twice what this app needs. "Under 1 s on an average phone" has no measurement method.
**Fix.**
- Budget 30 KB gzip for JS+CSS including built-in content: Preact with hooks and signals is about 8–9 KB, the app about 15 KB, the content about 4 KB.
- CI fails when the budget is exceeded (a short script over `dist/`, or `size-limit`).
- Lighthouse in mobile mode against `vite preview`: LCP under 1.5 s on a throttled first visit, and an instant repeat visit through the service worker.

### 53. [minor] CSP specifics
**Problem.** `default-src 'self'` in a meta tag has gaps:
- `frame-ancestors` and reporting are ignored in meta.
- An inline boot script (dark background, the feature check from finding 44) would be blocked.
- Vite dev needs inline scripts and the HMR websocket, so the CSP must only apply to production.
- Exports and images need `blob:` and `data:`.
- Capacitor live reload in development needs its own relaxed policy.

**Fix.**
- Inject the meta CSP through a Vite plugin, in the build only: `default-src 'self'; script-src 'self' 'sha256-<boot>'; style-src 'self'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; worker-src 'self'; manifest-src 'self'`.
- Send `frame-ancestors 'none'` as an HTTP header where the host allows headers.
- Optionally add `require-trusted-types-for 'script'` (Chromium). It is free hardening, since the app has no `innerHTML`.

### 54. [major] The testing strategy covers the wrong browser
**Problem.** Playwright with the system Chrome on Windows tests the browser least likely to break. iOS, where every browser is WebKit, is where the bugs live. There is no touch, no lifecycle, no storage-corruption and no update testing.
**Fix.**
- **Vitest on the pure `game/` module and the utilities:** deal distributions, pool rules, `normKey`, the paste parser cases from finding 37, and migrations from fixture files of every schema version. Property-based tests (fast-check) for the import sanitizer: random Unicode, huge strings, `__proto__` keys, wrong types.
- **Playwright** projects for Chromium, **WebKit** (it runs on Windows) and Firefox. Device emulation with `hasTouch`: iPhone SE, Pixel, iPad in landscape.
- **Scenarios:**
  - full deals for 3 and 30 players;
  - double-tap and keyboard auto-repeat attacks;
  - a hold interrupted by `pointercancel`;
  - reload during the deal and during the round;
  - back in every phase;
  - offline launch, and a service worker update during a session;
  - boot with corrupted storage, and a quota error;
  - 200% text size;
  - axe-core accessibility checks;
  - screenshot diffs in both themes, plus the spy/civilian silhouette check from finding 1.
- **Real devices before every release:** a cheap Android (2–3 GB RAM), an iPhone on the oldest supported iOS, and a tablet. Keep the checklist in the repository.

### 55. [major] An iOS build needs a Mac (or cloud macOS) and an Apple account, and the App Store has a "minimum functionality" rule
**Problem.** Development is on Windows. Capacitor iOS needs Xcode on macOS and a paid Apple Developer membership. App Store guideline 4.2 rejects apps that feel like a repackaged website. Separately, "Spyfall" is the trademark of a published board game.
**Fix.**
- Plan for cloud macOS builds (GitHub Actions macOS runners, Codemagic) or a borrowed Mac. Until then, the iOS answer is the installed PWA, which is enough for this app.
- Native touches (haptics, keep-awake, privacy screen, native share) help with guideline 4.2.
- Do not use "Spyfall" in the store name, icon or listing. «Шпигун» (Spy) is fine. Write your own location lists rather than copying the game's cards.

---

## H. Security and robustness

### 56. [major] Import sanitizing: a good list, with gaps
**Problem and fix.**
- **Untrusted ids and flags.** Never use an imported `id` as an object key, and never trust a `builtin` field. A plain-object id map plus a key like `__proto__` or `constructor`, or `Object.assign` with parsed objects, invites prototype tampering. Generate new ids, use `Map` or `Object.create(null)` for maps, and keep whitelisting fields as planned.
- **Size first.** Check `file.size` before reading, and cap pasted text at 512 KB before parsing.
- **Decoding.** Decode files as UTF-8 with `fatal: true`. For `.txt`, fall back to `windows-1251`, which is common for Cyrillic files from older Windows tools, and show the preview so mojibake is visible. Strip U+FEFF before `JSON.parse` (pasted text, manually decoded buffers).
- **Types.** Check the type of every field (`typeof x === 'string'`), and drop non-string array entries instead of coercing them.
- **Caps.** Apply the global caps from finding 40 before writing. The import is all-or-nothing.
- **Future link import.** It goes through the same pipeline and always asks for explicit confirmation. A link is untrusted input.

### 57. [minor] Unicode hygiene: say exactly what is removed
**Problem.** «Прибираємо керівні символи» ("We strip control characters") is too vague. A blanket removal of format characters breaks emoji (ZWJ U+200D, VS16 U+FE0F) and some scripts (ZWNJ U+200C). Removing too little lets invisible duplicates through.
**Fix.**
- Remove: C0 and C1 controls; bidi embeddings, overrides and isolates (U+202A–202E, U+2066–2069); U+200B, U+2060, U+FEFF and U+00AD.
- Keep: U+200C, U+200D and U+FE0F.
- Turn every Unicode space (NBSP, thin space, and so on) into a single ASCII space, then apply NFC.
- Run the same function when an edit is committed in the editor and on import, so both behave the same.

### 58. [minor] Bidirectional text and very long words
**Problem.** An Arabic or Hebrew module name inside «Модуль: X (27)» (Module: X (27)) reorders the parentheses. A 40-character single word, or 40 emoji, breaks the layout.
**Fix.** Put `dir="auto"` on every element that shows user text. Wrap user text inside composite strings in `<bdi>`. Use `overflow-wrap: anywhere` and `lang="uk"` on `<html>`, so hyphenation works where the browser supports it.

### 59. [minor] Two tabs at once
**Problem.** With two tabs open on a desktop, the last write wins and data is lost without notice.
**Fix.** Listen for the `storage` event: reload the state and show «Змінено в іншій вкладці» (Changed in another tab). Alternatively, keep a single-instance lock through `BroadcastChannel`.

### 60. [minor] Plural forms and strings
**Problem.** Without plural rules you get «1 локацій» and «2 локацій» (wrong plural forms of "location"). Ukrainian needs one/few/many forms.
**Fix.** A helper built on `Intl.PluralRules('uk')`, and all UI strings in one `strings.uk.ts`. That also makes a later English UI almost free.

---

## I. Scope

### 61. [minor] What to add, and what to refuse in writing
**Cheap features a group will expect.** They are already covered above and belong in v2:
- re-deal (20);
- resume a game from Home (22);
- a roster with "present" toggles (12);
- automatic spy count (10);
- "spies know each other" (11);
- timer pause and +1 minute (17);
- switching off single built-in locations (33);
- full backup (41);
- a well-designed public location list (21).

**Optional, later.** «Невідома кількість шпигунів» (Unknown number of spies: 0..k spies at random, including none). It is one toggle plus a «Шпигунів не було» (There were no spies) reveal. Add it only if users ask.

**Cut from v1:**
- `Module.tag`;
- the shuffled `Session.order`;
- the automatic circle counter;
- custom woff2 fonts;
- the «у грі» toggle in the library.

**Refuse explicitly, so v2 says "no" in writing:**
- scoring, points, voting and accusation flows;
- per-location roles (Spyfall-style professions; keep the export format versioned so they can come later);
- multi-device or online play, accounts, cloud sync, analytics;
- an in-app QR scanner;
- sound packs, theme packs, decorative animations;
- rules longer than one screen.

---

## Top 10 changes for v2

1. **One role-card template nobody can tell apart from a distance.** Same colour, layout, vibration and size for spy and civilian. Hide instantly (no fade-out) and synchronously on `visibilitychange`, `blur` and `pagehide`. Auto-hide in tap mode, and make hold the default. Deal, round and reveal screens are always dark. (1, 6, 7)
2. **Specify the deal interaction exactly.** Two actions per player, guards in both directions, "show" and "pass" in different places, actions on `click` and never on `pointerdown`, keyboard auto-repeat ignored. Harden the hold gesture: no selection, callout or pull-to-refresh, and `pointercancel` hides the card. (4, 5)
3. **Tamper evidence and recovery.** Per-card open counters and a public log of in-round re-checks (re-check can be switched off), confirmation before «Завершити раунд», and a one-tap «Перероздати». (2, 3, 16, 20)
4. **Rules for the location pool.** `normKey` (NFC, case, Ukrainian apostrophes, zero-width characters) for duplicates, history and exclusions. Soft-weighted anti-repeat, so no location is ever impossible. A hard minimum of 2 locations, warnings under 8 and over 40, and an optional round list size. Sanitize stale setups. Select modules in one place only. A public list that leaks nothing. (14, 21, 26–29)
5. **A player model that works for any group size.** The count has one source of truth. A roster with "present" toggles. Numbers on cards when there are no names. Turn order follows the seating. Spies default to automatic, with a maximum of max(1, ⌊(n−1)/3⌋) and a "spies know each other" rule. A cap of 99. A compact setup screen with a sticky deal button. (9–13)
6. **Modules done properly.** Built-ins are read-only, with hide and disable-location preferences plus "duplicate to edit". A versioned JSON format and a plain-text format. Import preview with conflict choices and freshly generated ids. A specified, tested paste parser. Undo for every destructive action. Full backup and restore. (33, 35–38, 41)
7. **Storage that survives real devices.** An asynchronous interface now, one key per module, debounced writes, everything loaded once into memory. Handling for quota, corruption and unavailable storage, transactional migrations, `persist()`. A native plan (Preferences for small keys, Filesystem for modules) and a Capacitor origin pinned from the first release. (39, 40, 47, 48)
8. **Define "all devices" and build for it.** A written browser baseline, an explicit `build.target`, compatibility linting and an "old browser" fallback page. Layout robustness: `dvh` fallback, safe areas, 200% text, landscape, auto-fit card text, a maximum content width. System fonts instead of woff2. HTTPS for testing on phones. (24, 44, 45, 51)
9. **A platform adapter and a safe update path.** `platform.ts` for back, share, saving and picking files, copy, haptics, keep-awake and the privacy screen, with web and Capacitor implementations. One history entry per top-level screen, never per card. A service worker with a generated precache, versioned caches and updates offered only on Home, never registered in native builds. (23, 49, 50)
10. **A pure game state machine and tests that hit the real risks.** Inject the RNG and the clock. A timer based on absolute time (start when ready, pause, +1 minute, visual alarm). Playwright on WebKit, Firefox and Chromium with touch emulation; lifecycle, offline, update and corruption scenarios; property-based import tests; a real-device checklist. Plan the Mac or cloud build for iOS. (17, 46, 54, 55)
