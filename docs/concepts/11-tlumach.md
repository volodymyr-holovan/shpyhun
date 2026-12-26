# «Alias»: explain the word, in teams, on one phone

Status: v3, December 2026: § 14 adds the hat, a second way to play with the same words. v2 was revised after two independent critiques (play and UX; logic and data); § 13 lists what changed. One phone; online play came after 1.7.0 and is described in `15-online-all.md` § 4.

## 0. What it is, and what it is not

A word-explaining team game: one player sees a word and makes their team say it without using the word or its root, against the clock. The mechanic is a common party genre. The owner named a well-known boxed game and its apps as the model. We take the **genre's rules only**: the words, the texts, the look and the flow are ours.

**Name:** «Alias», in Latin letters and never declined: the owner's decision of 23 December 2026, because this is the name players know. It replaced the working title «Тлумач». «Alias» is also the name of a boxed game by another publisher, so check the name before any store release. The game id, folder and storage prefix keep the working title: `tlumach`.

### What the existing apps taught us

Read: App Store pages of four Ukrainian and international apps, a printed-rules summary, Wikipedia (uk, en), a DOU article by the author of a Ukrainian app (sources in § 12).

| Finding | What we do |
|---|---|
| Every app shares the turn: take the phone → timer → guessed / skipped → list → pass on | Same skeleton, § 2 |
| A DOU author built Bluetooth rooms; players still mostly passed one phone around | One phone first is right |
| Mis-taps under time pressure are universal; good apps let you fix the list after the turn | The review after each turn is part of the flow, not an extra (§ 2.5) |
| "Was it before the signal?" is the classic quarrel | «Останнє слово вгадують усі» is the default: after the signal the word is open to everyone for 15 seconds (§ 1.3) |
| The other team cannot see the screen and suspects unfair play | A rule: one of the rivals sits beside the explainer and watches the screen. Distinct sounds for the two buttons; every word is listed after the turn, and corrected lines say so |
| Apps end the moment someone reaches the target, or are silent about it; ties are not covered anywhere | The circle is always finished, and ties get an extra circle (§ 1.4) |
| Ads, subscriptions, paid packs, repeated words | None; every word comes round once before the next circle begins (§ 4.3) |

## 1. Rules

### 1.1 Teams

- 2–6 teams, 2 by default, at least two people in each. The app never asks how many people play: uneven teams are fine. The menu says 4–30 players. This is narrower than CLAUDE.md rule 2 (3–99): the game needs two pairs, and past six teams a turn comes round too rarely. A mode without teams for three is in § 11.
- A team gets a random name from our own list. Names can be edited (14 characters); nobody has to. An emptied name becomes a random one again, a repeated one gets a number, because «Хто вгадав?» needs distinct names.
- A random team starts. «Ще раз» moves the start to the next team.

### 1.2 A turn

- 60 seconds (30 / 45 / 60 / 90). A new explainer from the same team each turn.
- «Вгадали» **+1**, «Пропуск» **−1** (or 0 with the penalty off), next word at once.
- **A turn never costs points:** its total is at least 0. So a score never falls, a child's bad turn is a zero, and the end of the game cannot run backwards.
- The explainer may not say the word, a word with its root, or a translation, and may not point at the thing. Gestures and sounds are fine. A slip loses the word: «Пропуск».
- The team must say this very word; number and case do not matter. In a phrase, all of it.
- **One of the rivals sits beside the explainer,** sees the screen and calls slips. They stay silent on the last word.

### 1.3 The last word

When time runs out with a word on screen:
- If it had been in play for less than 2 seconds (pauses do not count) it is dropped and returned to the pool: nobody has begun to explain it.
- **«Вгадують усі» (default):** the signal, then 15 seconds in which the whole table guesses. After that the word is covered and only the question stays. The first team heard gets +1; at the same moment, «Ніхто».
- **«Вгадує своя команда»:** the same 15 seconds for the team that is playing. The question is «Встигли вгадати?», and in the list a tap turns the word over: there is nobody to choose.
- **«Не розігруємо»:** the word goes to the list as «не встигли», 0 points, one tap from +1 if it was called before the signal.

### 1.4 The end

- The target is automatic until somebody changes it: 30 points for 2–3 teams, 20 for four and more (about 15 to 30 minutes). Options 20 / 30 / 50 / 100.
- The circle is always finished, so every team has had the same number of turns.
- When it ends and the target is reached, the single leader wins. If several share the lead, only they play an extra circle, and again with those still tied. In an extra circle the last word can go only to a team that is in it. Scores cannot fall (§ 1.2), so the winner is always on top of the table.
- The points come from the table's own taps. The app adds up; it does not judge explanations.

### 1.5 Settings

| Setting | Default | Options |
|---|---|---|
| Слова | легкі + звичайні | three toggles right on the setup screen, at least one on; «Легкі» says it suits children |
| Час на хід | 60 с | 30, 45, 60, 90 |
| Грати до | авто | авто, 20, 30, 50, 100 |
| Останнє слово | вгадують усі | вгадують усі, вгадує своя команда, не розігруємо |
| Пропуск | коштує бал | коштує бал, нічого не коштує |

Each is a clause of its own on the setup screen, said even when it is the usual one: until 1.7 the last two were toggles inside the sheet «До скількох граємо», and the owner did not find them there.

All remembered. Nothing has to be typed or chosen: «Нова гра» → «Далі» → «Почати хід».

## 2. The flow on one phone

The phone is always with the explainer. It changes hands once per turn, at a public screen. The only secret is the current word, and it is a secret from the player's own team.

### 2.1 Home

The headword with its definition (§ 5), «Правила», primary «Нова гра» or «Продовжити» (with «Кинути гру» beside it). The app always starts on the game menu, so a saved game is entered here.

### 2.2 Setup

Team stepper (the one big number), the names in two columns (a tap renames), «Інші назви», the three word levels as toggles, one row «Час і бали» that opens a sheet with the other settings. Primary «Далі».

### 2.3 Before a turn (`ready`, public)

Hand-over and scoreboard in one, so there is no separate score screen to tap through.

- «Хід команди» and the name in poster type. The label does not agree with the name, so any name reads right.
- One line. First circle: «Беріть телефон: це ваша команда.» and «Не кажіть саме слово, спільнокореневі й переклад. Суперник поруч стежить.» Later: «Пояснюйте по черзі.» Target reached: «Є {n}! Дограємо коло.» Extra circle: «Додаткове коло».
- All teams and scores, the current one marked. If the app's sound is off: «Звук вимкнено», a tap turns it on, because the signal decides points.
- Primary «Почати хід», guarded (`GuardedButton`). It starts a **3-second count**: «Поверніть екран до себе», 3, 2, 1, no word yet. A tap or losing focus cancels it. The clock starts when the word appears.
- ⋯: «Назад до списку слів» (reopens the previous turn's list until the next turn starts), «Завершити зараз», «До меню».

### 2.4 The turn (`turn`, secret)

Top band: pause and the seconds left in large figures. Middle: the word and nothing else, 60–88 px by screen, never "as large as fits": a short word must not be readable across the room. Thumb zone, full width and stacked, so either hand reaches both without looking: «Пропуск» (64 px, outline, with «−1»), a 16 px gap, «Вгадали» (96 px, the accent) at the bottom.

- Taps within 250 ms of a new word are ignored; within 450 ms after the start or after a pause.
- A tap that arrives when the time is already out ends the turn; it never scores or deals a new word.
- Sounds: rising for guessed, low for skipped, a tick for the last 5 seconds, a long signal at the end that is louder than the rest, a short one for pause (pausing to think should be heard). Haptics: one tick for guessed, two for skipped, a long pattern at the end. At zero the whole screen turns cream for a moment, so the end is seen with the sound off.
- Pause, losing focus, a call: the clock stops, the word is covered. The pause cover has «Продовжити», «Завершити зараз», «До меню». The same word comes back.
- `last`: «Час! Вгадують усі», 15 seconds, the word, and the team buttons in scoreboard order with the own team marked, «Ніхто» last. The buttons arm after 600 ms, and only a press that began after that counts. When the 15 seconds are over, or focus is lost, the word is covered for good and the buttons stay with «Хто вгадав?».

### 2.5 After a turn (`review`, public)

The team, the turn's total, and the list of words with marks. A tap on a line cycles +1 → −1 → 0 → +1 (0 is «не рахуємо»; with the penalty off +1 → 0); a «не встигли» word only toggles to +1 and back. A changed line says «змінено». The last word opens the team choice in a sheet. The total follows at once. Text large enough to read with the phone lying on the table.

The list scrolls; the total and the button do not. The lines ignore taps for the first 0.7 s too, because they appear under a tapping thumb. The primary is guarded and says where it leads: «Далі: Комети» or «Підсумок» (computed from the list as it is now). The points join the score on that tap, and it can be undone until the next turn starts.

### 2.6 The end

«Перемога» + the name, the table, «Ще раз» (guarded; same teams and settings, new words, the next team starts), «До меню», and «Назад до списку слів».

«Завершити зараз»: from the list the turn counts, from a paused turn it does not. The screen then says «Рахунок» and names no winner; if some teams had fewer turns, «Коло не дограно.»

### 2.7 Leaving and coming back

System back during the game asks first and covers a running turn. The game stays resumable from the game's home. A turn that was running comes back covered, with the seconds left at the last word or pause.

## 3. Engine and clock (`src/games/tlumach/logic/engine.ts`)

Pure functions over one JSON value. The engine never reads a clock: it is told the milliseconds left.

```ts
type Mark = 'ok' | 'skip' | 'none';
interface TurnWord { w: string; m: Mark; late?: true; o?: Mark }   // late: on screen at the signal; o: the mark before a correction
interface Turn { words: TurnWord[]; cur: string; left: number; hidden: boolean; last: { w: string; to: number | null; o?: number } | null }
interface Game {
  v: 1; teams: string[]; scores: number[];
  cfg: { sec: number; target: number; penalty: boolean; lastWord: 'all' | 'own' | 'off'; levels: Level[] };
  round: number; order: number[]; pos: number; extra: boolean; starter: number;
  phase: 'ready' | 'turn' | 'last' | 'review' | 'end';
  turn: Turn | null; early: boolean; back: Omit<Game, 'back'> | null;
}
```

- `start`, `answer(g, 'ok' | 'skip', left, draw)`, `cover(g, left)`, `uncover`, `timeUp(g, shownFor)`, `takeLast(g, team | null)` (also in `review`), `mark(g, i)`, `commit`, `uncommit`, `finish`, `rematch`. A step that does not apply returns the same object. `answer` with `left <= 0` is `timeUp`. `draw` is called only after the step is accepted.
- **The clock** lives in memory on `performance.now()`; only `left` is stored, rebased on every word. If two ticks are more than 1.5 s apart (a frozen page) the turn is covered at the last tick, so background time is never charged. Covering is idempotent.
- `end` always holds one leader unless `early`.

Storage: `tlumach:setup`, `tlumach:game` (written at once on every step), `tlumach:seen` (the memory of played words, written with every answer; installed app only). The parser cross-checks lengths, indices and phase against each other; a game that does not add up is dropped whole and kept aside.

## 4. Words

### 4.1 Sets

| Level | For | About | Examples of the bar |
|---|---|---|---|
| Легкі | children from about 8 and mixed ages: things you can see or do | 3,200 | кавун, парасолька, гойдалка |
| Звичайні | adults without special knowledge: things, places, jobs, everyday ideas, some verbs | 12,000 | дедлайн, сусід, пробка, вагатися |
| Складні | abstract, two-sided words and short set phrases everybody knows | 5,300 | компроміс, ностальгія |

More than 20,000 words (1,800 until 1.6; the owner asked for the rest on 25 December 2026). About 8 a turn: 80 for a two-team game, 160 for four teams, so a table that plays one game a week meets a word again after years.

### 4.2 Quality bar

- Written from scratch, not copied from any game's list.
- Dictionary form (nominative singular; plural only where it is the normal form: «ножиці»; verbs in the infinitive), lowercase, no proper names, brands or hyper-local words.
- One word up to 14 characters, a phrase up to 24 in total with no token over 14.
- Everybody at the table must know the word: «складні» means hard to explain, not hard to know.
- No word twice across the levels. Words of one root may both be in the lists (гойдалка, гойдатися); the draw keeps them out of the same turn (§ 4.3).
- No war, no weapons, no catastrophe words, no slurs, no sex, no illness that hurts at a table. The same policy list as «Бункер» plus this game's own.
- No russisms or calques; only words in current Ukrainian use.

Checked by `scripts/check-content.mjs` (form, length, duplicates, war lint) and against a Ukrainian spelling dictionary, which also catches most russisms.

### 4.3 Drawing

- A turn takes its words level by level in a fixed rotation (легке, звичайне, легке…), shifted by the circle number, the same for every team in the circle. So no team gets a harder turn by luck of the level.
- Two words of one turn never begin alike (`sameStart`), nor do two words of one hat: guessing one would give the other away.
- **Every word once, then again.** Each level is a deck (`core/logic/deck.ts`): a word that has been played stays out until nine tenths of its level have been played, then the next circle begins. The 400 played last stay out even then. Once in a while, one draw in 25, an old acquaintance comes back early, because a joke from last month is worth it.
- **Played means played.** A word is marked when it was guessed, skipped or cut off by the time, and the hat's words when somebody explains them. A word that only stood on the screen when the app was closed, or lay in a hat nobody finished, stays new.
- `tlumach:seen` holds this memory: a bit per word and the numbers of the last ones, under 10 KB for all three levels. A word is known by its line, so **new words go to the end of a list and a word that has to go is replaced where it stands**. The lists of strings that 1.6 kept are taken over.
- Only the installed app remembers (Android, iOS, the web version on the home screen). A browser tab draws at random and stores nothing; it avoids repeats only for as long as the page is open.
- A draw tries lines at random until one fits, so it costs the same with 20,000 words as with 200: a few microseconds, a handful of lines looked at.
- The words are a lazy chunk, loaded by the home and the game screens and cached for offline use by the service worker (the APK has them on disk). Until they are there «Далі» and «Почати хід» wait; a failed load says so and offers «Спробувати ще», which reloads the page if a second import fails too. The saved game survives it.

## 5. Look

Within «Нічний плакат», its own page: a **dictionary**. Near-black with a green cast on game screens, a visibly green cloth on the poster, cream ink, the one orange accent for «act here».

- The poster and the home screen carry a real entry: **ТЛУМА́Ч**, *ч.* Пояснює слово, не називаючи його. It is honest dictionary typography and it says what the game is, which the name alone does not.
- In play the headword is the whole design: the poster face on an empty page. No card, no frame, no empty rules.
- The score table is set like dictionary columns: name, dotted leader, figure.
- Motion: a new word rises into place in 120 ms; the old one is simply gone. With reduced motion it swaps.

Fit contract: `ready`, `turn`, `last` (6 teams) and `end` fit without scrolling at 320×515 with insets; `review` scrolls inside its list. Landscape: word left, controls right.

## 6. The game menu with four posters

Measured: with today's CSS four posters overflow a 320×515 phone by 95 px. The poster height now follows the number of games (`--n`), down to about 80 px. Up to 135 px a poster drops its small label; up to 100 px it is one line: the name, and the player count or «Незавершена гра» beside it. In landscape phones the posters stand 2 × 2. A `vh` fallback precedes every `dvh` (older WebViews drew the posters 0 px high).

The web version's title, manifest, share text and chat preview name the fourth game too.

## 7. Secrecy

CLAUDE.md rule 3 in its spirit: the word is shown to one person and hidden from the rest.

- It opens with a deliberate, guarded tap and a 3-second count, never by itself.
- It is covered at once on pause, blur, a call or back. The "minute untouched" rule is met by the clocks: a turn ends after at most 90 s, the last word after 15 s.
- The route is secret for the whole game until `end`: no screenshots, no recents preview, and the flag is already set when the first word is drawn. `isSecret` reads the game signal, so it follows the phase.
- While the screen is recorded or mirrored (iOS reports it) a turn does not start, and a running one is covered.
- No public re-check counter: nothing is dealt that could be looked at again.

## 8. Accessibility

- The word is never announced by itself: a screen reader would say it aloud to the team. It is focusable and labelled, so an explainer with headphones can read it.
- Seconds left are announced only at 10; the end is announced.
- The two answer buttons are the largest targets in the app. Marks in the review are words and signs, not colour alone.

## 9. Files

```
src/games/tlumach/
  index.tsx  routes.ts  dev.ts
  logic/   engine.ts  words.ts (draw, seen)  persist.ts  names.ts
  content/uk/  words-easy.txt  words-normal.txt  words-hard.txt (a word a line)   content/lint.ts
  state/store.ts
  screens/ Home.tsx Setup.tsx Rules.tsx Game.tsx Turn.tsx Review.tsx parts.tsx
  styles/  theme.css screens.css game.css
  i18n/uk/index.ts
```

`src/core/ui/device.ts` gains `blip(kind)` next to `chime()`: generated tones, no audio files. Audio is resumed whenever it is not running (iOS leaves it `interrupted` after a call) and, for this game, plays through the silent switch (`audioSession`), as Mafia's narrator does. The app switch is renamed «Звуки гри».

The screen stays on in every phase but `end` (`useWakeLock`).

## 10. Tests

- Unit: every transition and every no-op; a random walk from every phase (the end is reachable, scores are the sum of committed turns, equal turns at the end of a circle, the winner is on top); late and double taps; both last-word modes; a word up for under 2 s; three-way ties that shrink; `finish` from every phase; undo of a commit; rotation; the deck (`tests/unit/deck.test.ts`): a full circle without repeats, the next circle, early returns, packing, a list that grew; fuzzed parsers with cross-field damage; content.
- E2e: the fastest path; a whole short game; the count can be cancelled; pause, blur and reload cover the word; a frozen page does not lose time; a late tap with the last word off lands on nothing; double taps on every primary; corrections; tie and extra circle; back asks; the word chunk fails and is retried.
- Layout sweep of every state (6 teams, long names, «Незавершена гра» on the menu, insets, landscape); fit check of the widest words of all levels at 320×515.
- Android device suite: a turn with real taps, screenshots blocked, 90 s in the background does not cost a second.

## 11. Not now

Online rooms (owner's decision), playing without teams (3 players, points for both), own word sets, player names with a rotation inside the team, a 16+ set. On iOS (not released yet) `willResignActive` should tell the page to cover the word; today only the native cover hides it.

## 12. Sources

Mechanics only; no text or word was copied.

- App Store: [1501084512](https://apps.apple.com/us/app/id1501084512), [1185331521](https://apps.apple.com/app/id1185331521), [6745406565](https://apps.apple.com/ua/app/id6745406565), [1596642752](https://apps.apple.com/lc/app/id1596642752)
- [Printed rules summary](https://www.ultraboardgames.com/alias/game-rules.php), [uk.wikipedia](https://uk.wikipedia.org/wiki/Alias_(гра)), [en.wikipedia](https://en.wikipedia.org/wiki/Alias_(board_game))
- [DOU: a Ukrainian author on building one](https://dou.ua/goto/If0D), [dev.ua](https://dev.ua/news/alias-1785751821)

## 13. Changes after review

Two critics read v1. Taken over:

- a 3-second count before the first word, a capped word size, distinct button names («Далі», «Почати хід»);
- every primary button guarded; a commit can be undone until the next turn;
- a turn never goes below 0, which also settles the extra circle;
- 15 seconds for the shared last word, then it is covered; a word up for under 2 s is dropped; fixed button order;
- the rival who watches the screen; what counts as guessed;
- three marks in the review, «змінено», the last word edited in a sheet;
- stacked full-width buttons instead of left and right;
- a visual end signal, «Звук вимкнено» on the hand-over screen;
- levels on the setup screen; an automatic target for many teams; names assigned by taking the phone; labels that do not agree with the name;
- a monotonic clock that is not stored; a hidden state for the last word; a defined «Завершити зараз»; load failure of the words; secrecy for the whole route;
- the menu maths; the list of tests.

Not taken: moving the names to the first turn (they stay on setup, the first circle says who is who); a native iOS event (§ 11).

## 14. «Капелюх»: the same words three times

### 14.1 What it is

A party classic known here as «Капелюх» or «Шапка». Some words go into a hat. The teams play until it is empty, then all of them go back and are played again, by other means:

1. **with words**, as in the usual game;
2. **with gestures only**, not a sound;
3. **with a single word** for each.

By the third time everybody knows the words, so what counts is memory and the jokes that have grown out of the first two. It needs no new content, no new screen and no typing: the teams, the levels, the clock and the list are the ones we have. That is why it is a mode of «Alias» and not a sixth field in the menu.

### 14.2 Rules

- **The hat**: 10 words a team, 30 at least (auto); or 20, 40, 60. They are drawn when the game is dealt, from the chosen levels, and are remembered as shown.
- A guessed word leaves the hat until the next stage: **+1**. «Пропуск» puts it back: **−1**, or 0 with the penalty off. A word that was skipped and then guessed in the same turn counts as guessed. A skipped word does not come up again in that turn while there are others. The last word in the hat cannot be skipped.
- The time runs out: the word on screen goes back. There is no last word for everybody, because it will be played again.
- **The hat is empty**: the turn ends there, whatever is left on the clock, and the next team opens the next stage. Carrying the seconds over would need a second hand-over in the middle of a turn.
- After the third stage the most points win. A tie is a tie: there is nothing left to play with.
- **Nobody watches the screen.** In the usual game a rival sits beside the explainer; here they would learn words that are still to be played.

### 14.3 On the screen

| Where | What changes |
|---|---|
| Setup | a first clause, «Гра звичайна» or «Гра в капелюх», opens a sheet with both, a line about each. «Граємо до 30 балів» becomes «У капелюсі 30 слів»; the clause about the last word is gone |
| Hand-over | the band says how far the hat is: «1 із 3. У капелюсі 22 слова»; under the name stands the rule of the stage |
| Turn | nothing, except that the last word cannot be skipped |
| List | guessed words are slips of paper, as before. **A word that goes back is folded**: «у капелюх −1», without the word, because the other teams will still play it. A tap counts it as guessed and opens it (the thumb slipped, or it was called before the signal). When the hat is empty, the list says so |
| Score | no goal and no finish line, only bars against each other |
| End | the winner, or «Нічия» |

### 14.4 Engine

`Game` gets `hat: { words: string[]; left: string[]; stage: 0 | 1 | 2 } | null`. `left` is what was in the hat when the turn began; the turn's own marks decide what leaves it, and only `commit` takes it out. So a correction in the list puts a word back, and reopening the list needs nothing more. `Draw` gets the pool to draw from, or null in the usual game. A game stored before this has no `hat`: that is the usual one.

### 14.5 Not now

Words written by the players themselves (the original way): it is the best version of the game, and it costs five minutes of typing on one phone. Worth another look once rooms exist here.
