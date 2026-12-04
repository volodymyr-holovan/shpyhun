# Review 06: «Мафія» (uncommitted work)

Reviewer: independent critic. Scope: `src/games/mafia/**`, `src/core/screens/Menu.tsx`,
`src/core/state/roster.ts`, `src/core/ui/deal.tsx`, the `Screen game` prop, the registry, and the
Spy changes. Measured against CLAUDE.md, `06-mafia.md` (§11 overrides) and `mafia-rules.md`.

**Verified:** `npx tsc --noEmit` is clean. `npx vitest run` passes (10 files, 461 tests). The
engine findings marked *(probe)* were reproduced by a scratch script that bundles
`logic/engine.ts` and `state/store.ts` with esbuild and calls them directly.
**Not run:** Playwright, the Android suites, layout-sweep or fit-check, real iOS or Android audio.

Line numbers refer to the files as read during this review.

---

## Blockers

### B1. «Телефон» mode is silent: there are no voice recordings
- **Where:** `src/games/mafia/assets/voice/` is empty. In `voice.ts:59`, `import.meta.glob` finds
  nothing, so `say()` (`voice.ts:129–130`) always falls back to `wait(estimateMs)`.
- **Scenario:** choose «Телефон» and start the night. All players close their eyes. The phone
  only shows subtitles, so nobody hears «Прокидається мафія…» and nobody knows when to open
  their eyes. The mode is unplayable. With «Ведучий» and the voice on, the toggle does nothing.
- **Fix:** ship the 71 lines (concept §7) before release. Until they exist, use
  `hasRecording()` (it exists but nothing calls it) to disable «Телефон» and the voice toggle,
  with the reason shown. Add a unit test that every `VoiceId` has a file.

## Major

### M1. A phone lying on the table buzzes only when a living role confirms (secrecy)
- **Where:** `Picker.tsx:464` uses `HoldButton`, and `components.tsx` fires `haptic(30)` when the
  hold completes. The night start `HoldButton` (`Night.tsx:~396`) buzzes too.
- **Scenario:** in «Телефон», the doctor is alive: during his window the phone vibrates on the
  table, and the whole table hears it. The doctor is dead: his window stays silent. This gives
  away who is alive and, in «Закрита гра», which roles are still in play. With «Ведучий» the
  hand-held buzz is milder but the same.
- **Fix:** add a `silent` prop to `HoldButton` (no haptic) and use it for every night and secret
  pick. Better still, do no haptics anywhere on `mafia/game` night screens.

### M2. A running game takes its voice and timed mode from the *current setup*
- **Where:** `Night.tsx:43` (`timed = g.host === 'phone' || voiceOn()`) and `Night.tsx:79`.
  `Day.tsx` `useLines` and `Timer` do the same. `voiceOn()` reads `setup.value`, not the game.
  `Game.tsx:201` takes the seats hint from `setup.value.useNames`.
- **Scenario:**
  1. Start a «Телефон» game with the voice on.
  2. Tap ⋯ → «Вийти, гра залишиться».
  3. Open «Нова гра», switch «Хто веде» to «Ведучий» or turn «Голос ведучого» off, then go back.
  4. Tap «Продовжити»: the phone game's nights are now silent.

  In a host game, the same steps switch the night between the timed and the manual runner in
  the middle of the game.
- **Fix:** store `voice: boolean` (and `seats: boolean`) in `MafiaGame` at `createGame`, parse it
  in `parseGame`, and read `g.voice` everywhere in the game.

### M3. «Телефон» can be started with the voice off
- **Where:** `Setup.tsx:364` (the toggle in phone mode) and `store.ts:43`.
- **Scenario:** turn the voice off with «Телефон» and start. As in B1, nobody hears the night
  commands. §11 B1 defines this mode as eyes-closed and narrated.
- **Fix:** in «Телефон» the voice is always on: hide the toggle or lock it with a one-line reason.

### M4. The mafia card never says «Стріляєш ти», but the role text says it does
- **Where:** `MafiaCard.tsx:8–23` (`knownTo` lists only the family) and the text in
  `roles.ts:11`: «на картці написано, хто саме». §11 B1 requires the line.
- **Scenario:** in «Телефон», the family wakes and nobody knows who should tap the phone. Two
  hands reach for it, or nobody taps and the mafia miss.
- **Fix:** in `knownTo`, when `shooter(g) === seat`, add «Стріляєш ти». The card cannot follow the
  Don's death later, so the mafia text should also say: «якщо дона не стане — перший з мафії за
  місцем». Optionally, say it on the night screen when the shooter changes.

### M5. The host's table opens with a 0.5 s hold from the hand-off and the public screens
- **Where:** `Game.tsx:59, 70` show the bar (with `TableButton`) in every phase except the deal,
  `handoff` included. `HoldButton ms={500}` is at `Game.tsx:131`.
- **Scenario:** the last player hides their card and the hand-off screen opens, still in their
  hands. A visible «Стіл» button is in the bar: holding it for 0.5 s lists every role. The same
  button is on the morning, day and vote screens, which are public (B3).
- **Fix:** hide `TableButton` in `handoff` and on the vote and morning screens, or show it only
  while the phase is `night`. Require a longer hold (≥ 1 s). Reset the 15 s timer on interaction,
  so «untouched» in B3 means untouched.

### M6. The Putana's client is announced to everyone each morning
- **Where:** `Day.tsx:158` (`alibiHint`); `Day.tsx:243, 248` disable the client by name and tag
  him «алібі» in the nomination list.
- **Scenario:** the Putana visits a mafioso. Next morning the screen says «Хтось має алібі», and
  the nomination list marks that player by name for the whole table. The town learns who the
  Putana visited, and so whether she is alive, with no nomination needed. Research §4.3 says:
  «The alibi is revealed only if the client is nominated, so no info is volunteered».
- **Fix:** let everyone be nominated. Show «алібі» only on the vote card of a nominated client,
  and skip him there (or drop him in `startVote` with a public line, `vote_alibi`). Remove
  `alibiHint`.

### M7. A Kamikaze pick with nobody left alive gets stuck *(probe)*
- **Where:** `engine.ts:502–504` and `611–612` set `kamikaze` without checking that anyone is
  alive. `finishIfWon` (`engine.ts:639`) then never ends the game.
- **Repro:** alive are a mafioso (0), the Maniac (1) and the Kamikaze (2), and 1 and 2 are
  lovers. The mafia shoot 2 and the Maniac shoots 0. Result: `phase: 'morning'`,
  `kamikaze: 2`, `alive: []`, `winner: null`. `KamikazePick` lists nobody and «Забрати» stays
  disabled. The only way out is «Назад» or quitting.
- **Fix:** set `kamikaze` only when `alive(next).length > 0`, and otherwise run `finishIfWon`
  (draw). Add a test.

### M8. The host's night notebook is not protected as B3 requires
- **Where:** `Night.tsx` `HostStep` (it shows «Комісар — Олег», the live/dead state and the check
  answer) and `ManualNight`.
- **Scenario:** B3 says the notebook «sits behind a hold, is dark, and blanks on blur or after
  15 s untouched». The night script shows names and roles with no blanking on blur or when
  idle: a host who puts the phone down mid-night leaves the step and its answer face-up.
- **Fix:** reuse the table's blur, visibility and idle handling on the host night screen, with a
  hold to show it again.

### M9. An unfinished game is silently overwritten from the setup
- **Where:** `Setup.tsx:39–46` (`deal` calls `startGame()` without asking) and `Home.tsx:91–97`.
  «Як минулого разу» is hidden while a game is unfinished, so its confirm dialog
  (`Home.tsx:119–136`) can never open.
- **Scenario:** with a game paused on Night 3, tap «Нова гра» → «Роздати ролі». The old game is
  gone with no question. The undo stack of the old game also survives until the first «Передати».
- **Fix:** ask before `startGame` in the setup when `hasUnfinished()` is true. Call `clearUndo()`
  in `startGame`. Delete the dead quick-confirm dialog, or show «Як минулого разу» with it.

### M10. The public re-check counter is missing (CLAUDE.md rule 3, concept §5)
- **Where:** `Game.tsx:166` records `opens`, but nothing shows them. Spy shows them in its audit
  (`spy/.../Game.tsx:380`).
- **Scenario:** a player taps «Глянути ще раз» on someone else's turn, or peeks again. The table
  never sees it.
- **Fix:** show an audit line («Ролі переглядали ще раз: №3 ×1») on the hand-off and on Day 1,
  as Spy does.

### M11. Voice playback will likely fail on iOS: a separate unlock element and a new `Audio` per line
- **Where:** `voice.ts:90–106` (unlocks a throwaway *muted* element) and `voice.ts:132`
  (`new Audio(url)` for each line, created after `await`s and timers). §7 and M9 ask for one
  element unlocked by the tap, preloaded per night.
- **Scenario:** on iOS Safari or PWA, a new element played outside a user gesture rejects with
  `NotAllowedError`. Playing a muted element unlocks nothing. Every line then falls back to the
  silent wait. This is not tested on a device; Android Capacitor probably allows autoplay.
- **Fix:** create one `HTMLAudioElement` and play it *unmuted* (a short silent clip) inside the
  «Почати ніч», «Я ведучий — почати» and day-timer taps, then reuse it by swapping `src`.
  Preload the night's lines as M9 says.

## Minor

1. **Night 0 shows as «Ніч 0».** `Game.tsx:66` (the bar) and the `HostStep` kicker in `Night.tsx`
   use `night.title {n: g.night}` on the acquaintance night. Use `night.acquaintance` when
   `g.night === 0`.
2. **The resume label shows the wrong day.** `Home.tsx:46` shows «День {night}», so after Night 1
   (no first-night kill) Day 2 reads «День 1». Use `dayNumber(g)`. `resumeNight` turns night 0
   into «Ніч 1».
3. **The journalist can compare himself or a dead player** *(probe)*. `Picker.tsx:435` offers
   every living player for two-player picks, and `choose()` (`engine.ts:346–352`) does not check
   pairs: `[1,0]` with the journalist at 1 is stored, and so is `[4,0]` with 4 dead. The text
   says «двох інших». Fix: build `ok` from `targets()` for `compare`, and check both seats in
   `choose`.
4. **The Maniac may target himself.** `targets()` `kill` returns every living player
   (`engine.ts:325`) *(probe)*. Exclude the actor for `role: 'maniac'`. The mafia may still hit
   their own (research).
5. **Hand counts can exceed the number of living players** *(probe)*. `Day.tsx:329` caps a count
   only by the *earlier* candidates; with «Попередній» you can enter 5 + 5 with 5 alive, and the
   result is a tie. Cap at `living − Σ(all other candidates)`.
6. **A blocked doctor still uses up his self-heal** and sets `doctorLast` *(probe;
   `engine.ts:496–497`)*. The Putana's block should cancel the action entirely. Use
   `live('doctor')`.
7. **`out.day` is wrong after a vote.** `kamikazePick` (`engine.ts:528`) decides `day` from
   `g.phase`, which is always `'morning'` there, so the pick after a vote is recorded as a night
   death. Nothing reads `out.day` yet: fix it or remove it.
8. **The cascade order and its text disagree.** Grief deaths are resolved and shown before the
   Kamikaze picks (`engine.ts:452`). `rules.ts:74` says the Kamikaze picks first and the lovers
   die after. Change the text, or follow M4's order.
9. **Voice lines cut each other.** `Morning` and `KamikazePick` both call `useLines` on mount.
   `stopVoice()` sets `src=''`, which fires `error`, and that resolves the cut line after its
   estimate, so `sayAll` goes on and cuts the Kamikaze line in turn. «Без кандидатів» says
   `vote_none_nominees`, then `Morning` says `vote_out_none`. Fix: one queue, and ignore errors
   from a stopped element.
10. **`parseGame` accepts states that cannot happen.** `phase: 'vote'` with `vote: null` renders
    an empty screen after a reload (the undo stack is empty) *(probe)*. A `kamikaze` seat can
    point at a living civilian *(probe)*. `end` can have no winner. A `vote` can name dead
    nominees. Reject these (return null), or repair them to `morning`.
11. **A stale timer survives on the phone night screen.** `Night.tsx:427`: the 3 s
    `setTimeout` is not cleared on unmount or step change. Keep it in a ref and clear it.
12. **The phone night screen can speak in a screen reader.** `aria-live="polite"` on it
    (`Night.tsx:415`) reads the picker question aloud only when the role is alive. Use
    `aria-live="off"` on night screens. §11 also asks for a *drawn glyph* for check results,
    not the words «Мафія» or «Не мафія».
13. **Copy issues** (punctuation passes: ’, «», — and no `...`):
    - `game.ts:103–104`: «Ваша сім’я» (ви) next to «Ти в мафії сам.» (ти). Role texts use
      «ти», so write «Твоя сім’я».
    - `game.ts:162`: the Maniac also gets the plural «Кого вбиваєте?». Use a separate line.
    - `setup.ts:45` and `Setup.tsx:255`: with the Maniac, 9 players show «1 мафіозі · 7 мирних»,
      and the Maniac is missing from the count.
    - `rules.ts:10` «Гра починається з дня» and `roles.ts:46` «Лише в ніч знайомства» are not
      true with «Вбивство в першу ніч». Cupid then acts on Night 1.
    - `rules.ts:87` «Без останнього слова» contradicts the setup toggle «Останнє слово» (on).
      Use one name.
14. **The host-timed window can be missed.** If the host does not tap in 12 s plus jitter, the
    action is lost with no way to add it. Consider letting the host record it until the next
    step starts.

## Checked and fine

- **Dawn resolution** follows research §4.3 and §11 B5. The tests cover the §4.4 table: the
  Putana's block, not-at-home and death with her client, the bodyguard redirecting before the
  heal, the Don's decision, and a miss on disagreement.
- **Win order** follows §1.9. The Suicide's win comes only from a vote.
- **Sergeant promotion** happens at dawn, after a vote and after a Kamikaze pick. The Don looks
  for the sergeant once he has taken over.
- **Day and night numbering** is correct in the engine (`dayNumber`) for every variant.
- **Vote:** «Нікого» and M5; the repeated tie leads to nobody leaving or the «Підйом усіх»
  question.
- **Deal** uses the shared `core/ui/deal.tsx`: the hold, «Передати», the guards, blur and idle
  hiding. The game route is `isSecret`.
- **Spy's roster move:** the storage key `roster` is unchanged, `NAME_MAX` is still 24, and
  `presentNames` is the same logic. The Spy tests pass.
- **Security:** no `innerHTML`. Names are cleaned and length-capped. The `Roles` focus id is
  validated with `isRoleId`.
