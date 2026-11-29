# Logic review 1: game flow, nav, store

> Historical review record (written before the code moved to src/core and src/games/spy).

Scope: `src/game/*`, `src/state/*`, `src/ui/{nav,components,device}.ts(x)`, `src/screens/**`, `src/app.tsx`, `src/main.tsx`, checked against `docs/concepts/03-product-tech-v2.md`.
How: I read the code, ran `npx vitest run` (389/389 pass) and `npx tsc --noEmit` (clean), and drove the dev app (http://localhost:5173) with Playwright and system Chrome (`channel: 'chrome'`, 400×860, localStorage cleared). Scratch scripts: `probe.mjs`, `probe2.mjs` and `probe3.mjs` in the session scratchpad.
**Verified** means I reproduced it in the running app. **Code-read** means I found it by reading the code and did not reproduce it.

Setup now shows the Players block first, and styling is still being added, so nothing here depends on CSS.

---

## Blocker

### B1. "Моя роль" cannot be opened while the round timer is running. Verified.
`src/screens/game/Game.tsx:399` (`RecheckView`), together with `Game.tsx:201-226` (`useNow`) and `RoleCard.tsx:108`.

- **Repro:** use the «Питання» (Questions) mode with the auto timer, deal 4 players, then press «Почати раунд». Tap «Моя роль», pick «Гравець 1», and hold the pad for 900 ms.
- **Expected:** the card shows and `checks[0]` becomes 1.
- **Actual:** the card never shows and `checks` stays `[0,0,0,0]`. After «Пауза», the same steps show the card.
- **Cause:** `disabledUntil: performance.now() + 300` is evaluated on every render. While the timer runs, `Round` re-renders every 250 ms. That re-renders `RecheckSheet`/`RecheckView`, which builds a fresh `opts`. So `blocked()` (`disabledUntil > now`) is always true and every `pointerdown` and `keydown` is ignored. The feature is dead in exactly the situation it exists for. It works in rounds without a timer or while paused.
- **Fix:** freeze the guard once per mount, the same way `Deal` already does:
  ```ts
  const [guardUntil] = useState(() => performance.now() + 300);
  const r = useReveal({ forceHold: true, onShow, disabledUntil: guardUntil });
  ```
  Optionally, wrap `RecheckSheet` and `LocationsSheet` in `memo`, or move the clock into a child `<Clock>` component, so the 4 Hz tick does not re-render the whole round. Add an e2e test: "re-check while the timer runs".

---

## Major

### M1. The public location list can shrink to the answer alone after a module is hidden or deleted mid-game. Verified.
`Game.tsx:329-340` (`useRoundList`) and `engine.ts:186-191`.

- **Repro:** play with only «Класика» (24 locations), deal 3, start the round. «Локації» shows 24. Reload the page. On Home go to «Модулі», open «Класика», and tap «Сховати модуль» (or edit/delete a user module that is in the game). Then go back to Home, tap «Продовжити», and open «Локації».
- **Actual:** the sheet title is «Локації · 1» and the only item is `Лікарня`, which is the answer. The spy reads the location off the list.
- **Cause:** when `listSize = 0`, `game.list` is `null` and the list is rebuilt live from `library.value`. The code adds the answer back when it is missing, which turns the leak into a certainty.
- **Fix:** always snapshot the public list in `createGame`. Set `list = sortUk(pool.map(p => p.text))` when no subset is drawn, and keep it in the saved game. `parseGame` already accepts `list`, but raise its cap from 100 to the real pool cap (for example 2000). Then drop the live rebuild in `useRoundList`, or keep it only as a fallback for old saved games. Disabling built-in locations mid-game has the same root cause.

### M2. System back (Android or browser) never closes an open sheet or dialog. Verified.
`src/ui/nav.ts:86-95` and `Game.tsx:36-45`.

- **Repro (round):** open «Локації», then press system back. Result: the sheet stays open and the «Перервати раунд?» dialog opens on top of it, so there are two layers.
- **Repro (Setup):** open the «Модулі»/«Таймер»/«Правила» sheet, then press back. The whole Setup screen pops to Home instead of closing the sheet.
- **Repro (dialog):** with the leave dialog open, press back. The guard runs again and the dialog stays open, so back cannot dismiss it.
- **Expected:** back closes the top layer first, as Escape already does in `app.tsx:19`.
- **Fix:** keep a small layer stack in `nav.ts`. `useEscape` (or a new `useLayer`) pushes that layer's `onClose`. In the `popstate` handler, if a layer is open, call its `onClose()`, re-arm the trap and return. `goBack()` should do the same. Then `GameScreen`'s guard only runs when no layer is open.

### M3. Tap mode: a double tap on the start button reveals Player 1's card. Verified for the logic; layout overlap not verified.
`Game.tsx:110` (`i === 0 ? 150 : HANDOVER_GUARD_MS`).

- **Repro:** set «Налаштування» → «Дотиком». On Home, tap «Як минулого разу», then 200 ms later tap the reveal pad.
- **Actual:** Player 1's role card is shown.
- The same applies to «Роздати ролі» (bottom bar) and «Ще раунд» (Reveal). Both are big buttons near the bottom, and the pad is at the bottom too. The person who taps is usually the host, not Player 1.
- **Fix:** use the same 450 ms `HANDOVER_GUARD_MS` for `i === 0`. Better, in tap mode require a fresh `pointerdown` that starts after mount: ignore a `click` whose `pointerdown` happened before `guardUntil`.

---

## Minor

### m1. A reload mid-deal makes a player look like a cheater («×2»). Verified.
`Game.tsx:112-123`, `RoleCard.tsx:45-46`.

- **Repro:** start a deal, hold the pad for Player 1 for 800 ms, then reload. On Home the resume card reads «Роздача: 1 з 4». After «Продовжити», «Готово — передати далі» is disabled because `viewedEnough` is local state and was lost. Player 1 must open the card again.
- **Actual:** the round screen shows «Під час роздачі відкривали кілька разів: Гравець 1 ×2».
- **Fix:** on mount, if `g.opens[i] > 0`, start with `viewedEnough = true`, which the engine already allows. Alternatively, keep a separate `resumedOpen` flag so the first open after a resume is not counted.

### m2. «Як минулого разу» silently discards an unfinished game. Verified.
`Home.tsx:28-36`, `Home.tsx:103`. The resume card and the quick-start button are both active. One tap on quick start replaces the saved game (the id changes) with no confirmation. «Нова гра» → «Роздати ролі» behaves the same way.

- **Fix:** if `unfinished`, show the same confirm dialog as «Скинути» first: «Почати нову? Поточна гра зникне».

### m3. An unreadable `mod:*` key is copied again on every boot, and the banner reappears every time. Verified.
`store.ts:312-317`, `storage.ts:137`.

- **Repro:** `localStorage['shpyhun.v1.mod:u-bad'] = '{oops'`, then reload 3 times. Result: 3 `corrupt:*` copies, and the "Частину збережених даних…" banner on every start.
- **Cause:** the orphan scan finds the key each boot. The key is never removed because it is not in `lastWrittenMods`.
- **Fix:** after `keepCorrupt('mod:'+id, …)`, also remove `mod:<id>`. For example, call `schedule('mod:'+id, () => undefined)` after `startPersisting`, or add a `backend.remove`. The same applies to a `mod:x` key whose stored `id` differs.

### m4. After a reload on a deep screen, the first back press at Home does nothing. Verified.
`nav.ts:82-85`. The trap entry from before the reload is still in history (`history.length` 3 → 3). `initNav([home])` does not know about it. The first back press lands on the old entry of the same document, so the app stays visible, and only a second press leaves.

- **Fix:** in `initNav`, if `history.state?.shpyhun === 'trap'` and the stack is home-only, set `ignoreNextPop = true; history.back()`. Or `replaceState(null, '')` and treat the entry as the trap when deep.

### m5. Stepper overshoots by one after a press-and-hold. Verified.
`components.tsx:104-147`. Holding «+» for 520 ms goes 5 → 6 (one repeat tick) and then 7 after release, because the `click` after `pointerup` adds another step.

- **Fix:** set a `repeated` flag in `tick`, and in `onClick` skip `set()` (and reset the flag) when it is set.

### m6. Back or the menu while a card is shown hides it only through blur, not explicitly. Code-read; partly verified.
`Game.tsx:40` removes the `role-open` class, but `Deal`'s `shown` state stays true. On desktop Chrome the card disappeared, because focus moved to the dialog and the pad's `onBlur` → `hide`. iOS Safari does not focus buttons on tap, so there the `RoleCard` will likely stay mounted under the leave dialog until the finger lifts. Not verified on WebKit. The menu button (`deal__menu`, second finger) has the same issue.

- **Fix:** export a module-level `hideAllCards()` event from `RoleCard.tsx`, for example a `signal` counter that `useReveal` watches and answers with `hide()`. Call it from the back guard and from `onMenu`.

### m7. The spy card's small line is visibly longer than a civilian's. Code-read; UX leak.
`engine.ts:240-246`. Civilian: «Класика» or «Місто зблизька» (7–15 chars). Spy without rules: «Слухай уважно й вгадай локацію» (30 chars). The big line also differs: a fixed short «Ти шпигун» against location names that `FitText` shrinks or wraps. From across the table, "short big word plus long small line" becomes a recognisable silhouette after a few deals.

- **Fix:** keep the small line about the same length for both roles. For example, civilian «Локація · Класика» and spy «Локацію не знаєш». Render the big line at a fixed size per game: compute the smallest `FitText` size across all cards of the game and apply it to every card.

### m8. "Перероздати" and "Ще раунд" use the current Setup, not the game's config, and pollute history. Code-read.
`store.ts:700-726`, `Game.tsx:60-68`.

- (a) After a reload, a user can change Setup and then resume. «Перероздати» then deals with different players, modules or spies.
- (b) Every redeal calls `createGame`, which pushes the aborted game's location to `recent` and its spies to `spyRounds[0]`. This shifts the real last round to `[1]`, so a peeked redeal distorts the spy weights (0.5/0.25).
- **Fix:** for (a), store the `GameConfig` inputs (players, spyCount, moduleIds, rules, timerMs) in the game, and have redeal reuse them. For (b), have `startGame({ redeal: true })` start from the history taken before the aborted game. Keep the aborted location in `recent` if you want it avoided.

### m9. A double tap on the last «Усі побачили — до гри» starts the round and the timer at once. Code-read.
`Game.tsx:175-197`. `Ready` has no input guard, so the second tap lands on «Почати раунд». It is harmless apart from starting the timer early, but it skips the "put the phone in the centre" beat.

- **Fix:** add the same 450 ms mount guard to `Ready`.

### m10. Duplicate-name suffixes can collide with real names. Code-read.
`store.ts:634-653`. The roster `[Олена, Олена, Олена 2]` yields `Олена`, `Олена 2`, `Олена 2 2`. This is confusing on the hand-over screen.

- **Fix:** run a first pass that reserves every real name, then suffix the duplicates against that full set. Alternatively, warn in the roster editor when names are identical.

### m11. The timer uses wall-clock time. Code-read.
`engine.ts:266-296`, `Game.tsx:201-214`. A system clock change (manual change or NTP jump) mid-round shifts the remaining time. That is acceptable because it is needed to survive a reload. Optionally, track `performance.now()` while the page lives and fall back to `Date.now()` only after a reload.

---

## Checked and OK
- **Deal:** nobody can skip a card (`dealNext` needs `opens > 0`). «Далі» is disabled while the card is shown. A double tap on «Далі» lands on the next screen's disabled button, and the pad is guarded for 450 ms. The last player moves to `ready`. `pointercancel`, lost capture, `blur`, `visibilitychange`, `pagehide` and `freeze` all hide the card. `keydown.repeat` is ignored. Tap mode Space/Enter toggles correctly (verified). The 8 s auto-hide is in place.
- **Re-check:** counted once per opening, by player. Closing the sheet unmounts the view.
- **Timer:** pause, resume, «+1 хв» after the time is up (restarts it), the chime fires once, reload mid-round resumes from `timerEndsAt`, and background tabs catch up on `visibilitychange`.
- **Reveal → «Ще раунд»:** creates a new game and updates history. «Змінити гру» and «На головну» end the game. Back from the reveal is allowed.
- **Nav:** in-app back to Home followed by an immediate navigation (0–100 ms) keeps the trap consistent (verified). Back at Home leaves the app. Escape is ignored while a layer is open.
- **Setup:** manual spies are clamped at use, not destroyed, when the player count drops. Auto spies, auto timer per mode, stale module ids are dropped at deal time, and pool-health messages match the spec.
- **Library and editor:** debounced autosave flushes on blur, unmount, pagehide and hidden. A fresh empty module is dropped on leave. Deleting or hiding a selected module removes it from Setup, and undo re-adds it. Import with replace and undo restores the snapshots. Duplicating a built-in skips disabled locations.
- **Settings:** reset wipes all keys, including `corrupt:*`. Restore replaces modules, roster, prefs, settings and setup.
