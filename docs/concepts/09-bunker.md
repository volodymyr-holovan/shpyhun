# Concept 09: «Бункер»

Status: v2, revised after two independent critiques (December 2026), and built. The screens and texts of §2, §3 and §9 were replaced by the redesign (`12-redesign.md`, §7.4 for the mechanics; an exclusion is now taken back at any time until the dossier is opened, and the finale is shorter): where they differ, that document and the code are right. This concept follows `docs/research/bunker.md` (cited as **R §n**); § 15 lists where it departs and why, and § 16 lists what the review changed.

«Бункер» is the third game in the collection: a discussion and persuasion game. A catastrophe has happened, and the bunker has room for half the group. Every player holds a secret **dossier**: profession, age and body, health, hobby, baggage and a fact. Each round, people reveal traits and argue that they are worth a place. Then the group votes someone out. The app deals the dossiers, keeps the public record, helps run the votes and opens everything at the end. **It never decides who survives.**

**Owner and lead decisions.**

- The name is «Бункер».
- There is a base content module for everyone and an optional 16+ module.
- Two ways to play: offline on one phone, and online by room code.
- All texts are original Ukrainian.
- 4–16 players, both offline and online.
- Excluded players keep voting.
- The character's sex is random.
- War content is excluded by default (the owner still has to confirm, § 14).
- **Cut from v1:** action cards, extra trait categories (phobia, temperament) and the offline secret ballot. They may come later (§ 13).

---

## 1. Rules

### 1.1 Setup

- **Players N:** 4–16. This is the only required input.
- **Places:** `P = ⌊N/2⌋`. **Exclusions:** `E = N − P = ⌈N/2⌉`.
- **Drawn at random:**
  - one **catastrophe**: a title, a short description and «Під землею: 3 роки»;
  - **bunker features**: rooms, supplies, equipment and defects, shown over the rounds;
  - 2 **threats**, kept hidden until the finale;
  - one dossier per player.
- **Dossier: six categories, in a fixed order.** Професія, Вік і тіло, Здоров’я, Хобі, Багаж, Факт.
  - «Вік і тіло» states the character's sex once, with the age and one body detail: «Жінка · 34 роки · лівша».
  - Sex is random and independent of the player. The profession uses the form that matches it («Лікарка»), so a gendered profession shows the sex from round 1. This is accepted, because Ukrainian grammar cannot hide it (§ 15).
- **How players are named.** Every player has a seat number, **№ 01…№ 16**. From round 1 on, every public screen refers to a player as **«№ 07 · Лікарка»**: the seat number plus the public profession. Typed names are optional. When a player has one, it is added in smaller type («№ 07 · Лікарка · Оля»). Before round 1, covers use the typed name or «№ 07».

### 1.2 Round schedule

| Plan | Rounds R | Default for | Option |
|---|---|---|---|
| **Швидка гра** | 3 | N ≤ 6 | always |
| **Повна гра** | 5 | N ≥ 7 | always |

With N ≤ 6, the full plan would have no vote before round 3 or 4. The quick plan starts voting in round 2. When N ≥ 12 and the full plan is chosen, the setup shows «Гравців багато — є швидка гра.».

Each round goes like this:

1. **Round start.** New bunker features are shown: one per round in the full game, and 2/2/1 in the quick game.
2. **Reveal circle.** Every player still in speaks once, in seat order. The first speaker moves one seat each round and skips players who are out.
   - In round 1, everyone shows their **profession**.
   - In later rounds, each speaker chooses which trait(s) to reveal.
3. **Discussion.** It is untimed unless the group sets a timer.
4. **«Слово тим, хто поза бункером».** This step only happens when someone is already out. Each of them gets one short line, out loud.
5. **Vote(s).** These only happen in rounds that have exclusions planned (§ 1.3). Each vote excludes exactly one player.

**Reveals per round.** Each player reveals 5 of their 6 traits over the game. One trait stays hidden until they are excluded or until the finale. Round 1 reveals the profession, and the other 4 reveals are spread over rounds 2…R:

| Plan | Reveals in rounds 1/2/3/4/5 |
|---|---|
| Повна (5) | 1/1/1/1/1 |
| Швидка (3) | 1/2/2 |

`revealsIn(round, R)` = 1 in round 1; otherwise `⌊4/(R−1)⌋`, plus 1 in the first `4 mod (R−1)` rounds after round 1.

### 1.3 Exclusion plan (R §1.5)

The E exclusions are dealt round-robin over the vote rounds, **starting from the last round**: R, R−1, …, 2, R, …

For R = 5, this reproduces the boxed table for every N:

| N | 4 | 5–6 | 7–8 | 9–10 | 11–12 | 13–14 | 15–16 |
|---|---|---|---|---|---|---|---|
| Rounds 2/3/4/5 | –/–/1/1 | –/1/1/1 | 1/1/1/1 | 1/1/1/2 | 1/1/2/2 | 1/2/2/2 | 2/2/2/2 |

For R = 3, the order is 3, 2, 3, 2, … So N = 4 gives 1/1, N = 6 gives 1/2, and N = 16 gives 4/4.

The plan is public. The briefing shows «Голосування: раунди 2, 3». Each round start shows «У цьому раунді вибуває 1» or «Без голосування».

**When a player leaves the game** (§ 2.13, § 3.4), the plan is recomputed. The remaining exclusions become `inCount − P`, trimmed from the last vote backwards. When `inCount ≤ P`, the game goes straight to the finale.

### 1.4 Votes

- **Who votes:** every player, **including those already out**.
- **Who can be voted out:** players still in. Nobody votes for themselves.
- **Offline: an open vote.** The app counts down, the table points, and the phone holder records the result (§ 2.10). The app never counts fingers unless the holder types the counts in.
- **Online: a secret ballot by default**, with an open option (§ 3.2).
- **A tie** is when two or more candidates share the top count and that count is at least 1. Missing ballots (offline people online, abstentions) count for nobody.
  1. Each tied player gets a short defence, with the speech timer if one is set.
  2. The vote is held again, among the tied players only.
  3. If they are still tied, a **lot** is drawn: a uniform random pick among the tied players, shown openly.
- **Zero ballots** (everyone abstained or nobody was online): the vote is not resolved. The holder or the online admin either re-opens the vote or picks the excluded player directly, with a confirmation.
- **Exclusion.** The excluded player's whole dossier opens publicly. They stay at the table and keep voting.

### 1.5 End

The game ends after the last planned exclusion, or when `inCount ≤ P`. The finale is a short staged sequence (§ 2.12). It opens the survivors' hidden traits and the threats, and hands the story to the table. There is **no verdict, no score and no epilogue text** (R §1.6). The «Завершити зараз» option in ⋯, after a confirmation, goes to the finale early.

---

## 2. Offline flow (one phone), screen by screen

The game runs on the route `bunker/game`, which is secret: screenshots are blocked there. Sheets are layers, so back closes them first. The labels below are the planned Ukrainian copy. **UI copy never uses gendered words** about a player: no «вибув(ла)», no «закінчив(ла)».

### 2.1 Home (`bunker/home`)

- **Band:** ‹ «Ігри» · settings.
- **Body:** the record-card wordmark and one functional line, hidden on first launch: «Минулого разу: 8 гравців, швидка гра». Below it, two quiet rows: «Модулі — Базовий ›» and «Правила ›».
- **Dock:** secondary «Грати онлайн», primary **«Нова гра»**.
- **When a game is unfinished:** the primary becomes «Продовжити · раунд 3», and the secondary becomes «Скинути», with a confirmation.

### 2.2 Setup (`bunker/setup`)

- **Body:** the «Гравців» stepper (4–16), prefilled with the last count. Below it, four value rows, each opening one sheet:
  - «Імена — необов’язково ›» opens the shared roster.
  - «Гра — швидка · 3 раунди ›» offers Швидка and Повна; the default followed N until 1.12 and is now always Швидка.
  - «Таймери — без таймерів ›» sets the speech timer (off/30/45/60 s) and the discussion timer (off/1/2/3 min).
  - «Модулі — Базовий + 16+ ›». The value always names every active module, so 16+ is never hidden. The sheet holds the built-ins, the **16+ toggle** and imported modules (§ 5.3).
- **Hint:** «Гравців багато — є швидка гра.» when it applies.
- **Dock:** **«Далі»**.
- **Fit:** 320 × 568 without scrolling.

### 2.3 Briefing (public)

- **The places counter is the hero motif:** «Місць: 4 · у грі: 8».
- **The catastrophe card:** the title, the description (≤ 280 characters, read aloud), and «Під землею: 3 роки».
- **The vote plan:** «Голосування: раунди 2, 3».
- **The modules line:** «Базовий + 16+».
- **One guidance line:** «Місць — половина. Переконайте решту, що ви потрібні.»
- **Dock:** **«Роздати досьє»**.

### 2.4 Deal (pass-and-play, as in `05-deal-flow-v2`)

The deal uses `useReveal({ persist: true })`, `PassButton`, `HANDOVER_GUARD_MS` and the three states A, B and A′.

- **A (cover).**
  - Band: «1 з 8» · ⋯.
  - The record card's tab reads «Тільки для № 03», with the **seat number or the name as the hero**.
  - Lead: «Почнімо з тебе» or «Тепер черга». Note: «Решта — не дивіться.».
  - Dock: **«Відкрити досьє»**.
- **B (dossier).**
  - The tab reads «Облікова картка № 03». The six rows follow (§ 9).
  - Dock: **«Передати · далі: № 04»**. The last player gets «Сховати · усі досьє роздано».
  - The pass button arms as in `05`. The dossier hides on blur, pagehide or screen capture, and after 60 s untouched.
- **A′ (seen, hidden).**
  - «Досьє сховано» / «Ще один погляд побачать усі.».
  - «Глянути ще раз» sits above the pass button and is counted publicly.
- **Every dossier has the same shape:** the same rows, the same order, and the same fixed height per row (§ 9).

### 2.5 Round start (public)

- **Band:** «Раунд 2 з 3» · ⋯.
- **Body:**
  - The places motif: «Місць: 4 · у грі: 7».
  - The new feature(s): «У бункері знайшлося:» → «Майстерня з верстатом».
  - «У цьому раунді вибуває 1» or «Без голосування».
  - «Починає: № 03 · Лікарка».
  - The **audit line**, when there is something to show (§ 2.9).
- **Dock:** text buttons «Дошка» and «Моє досьє», primary **«Почати коло»**.

### 2.6 Turns: the phone travels with the speaker

**Round 1: professions.** No private step is needed: everyone saw their dossier at the deal, and the profession is fixed.

- «Почати коло» opens the **public profession card** of the first speaker («№ 01» → «ЛІКАРКА»).
- The card reads «Переконай усіх, що тебе варто взяти.». This line appears on the first public card of the game only.
- **«Далі: № 02»** goes straight to the next public card.
- After the last speaker comes «До обговорення».

**Rounds 2…R.** Each turn moves through `cover → private → public`, and the sub-state is persisted (§ 2.14).

1. **Cover.**
   - Tab «Тільки для № 03», hero «№ 03» (plus the name, if one was typed).
   - Lead: «Раунд 2 · твій хід». Note: «Решта — не дивіться.».
   - Dock: **«Відкрити досьє»**. It ignores input for 450 ms after the cover appears.
   - ⋯ holds «Пропустити хід», with a confirmation. When the turn is skipped, nothing is revealed this round for that player.
2. **Private picker.**
   - Revealed traits are folded into **one dimmed line**: «Уже розкрито: Професія, Здоров’я».
   - Hidden traits are selectable rows, at least 48 px tall. The player selects exactly `revealsIn(round)` of them. A second tap deselects.
   - The note reads «Обери: 1» or «Обери: 2».
   - Dock: the primary **«Розкрити · Здоров’я»** is a `GuardedButton`. It arms once the opening tap has lifted, 600 ms have passed and the selection is complete. Next to it is the text button «Сховати».
   - «Сховати», blur, or 60 s idle hide the dossier into A′ («Досьє сховано» → «Відкрити знову», counted publicly). Nothing is committed.
3. **Commit.**
   - The dossier leaves the DOM **synchronously**: `role-open` is removed before any re-render.
   - The engine marks the traits as revealed and writes `bunker:game` **immediately** (flush, not the debounce).
   - From then on, this turn can only resume on its public card, never in the picker.
4. **Public card.**
   - The label is «№ 03 · Лікарка · Здоров’я», and the **value is the hero**.
   - With two reveals, the card shows two stacked label and value pairs at title size, with no hero.
   - If a speech timer is set, a 3 px progress line runs and a vibration marks its end. The app never cuts anyone off.
   - Dock: primary **«Далі: № 04»**, which leads to that player's cover. The last speaker gets «До обговорення». A text button opens «Дошка».

**The private dossier is never on screen while the phone moves between people.** A cover always comes before it, and a public card always comes after it.

### 2.7 Discussion (public, readable from the middle of the table)

The phone lies in the middle of the table. The screen is a **pager** with one player per screen, in poster type:

- the seat number «№ 03» as the hero;
- the profession;
- the revealed traits, each as a label above its value at 22–28 px;
- «приховано» for each hidden trait;
- for players already out, «поза бункером · раунд 3» and everything open.

**Paging.** Tapping the left half of the screen goes to the previous player, and the right half goes to the next. Arrow keys also work. There are no chips and no swipes. A thin counter shows «3 / 8».

**Around the pager:**

- the optional discussion timer, small, in the band;
- the audit line;
- text buttons «Дошка» and «Моє досьє».

**Dock:** **«Голосування»** (or «Наступний раунд» in a round without a vote). When someone is already out, it reads «Слово тим, хто поза бункером» first.

### 2.8 Board (a reference sheet, at any public moment)

- One row per player in seat order: «№ 03 · Лікарка», then the revealed traits as plain «label: value» lines. Players who are out appear in `--paper-3`, with every trait.
- The head of the board shows the catastrophe, the bunker features so far and «Місць: 4 · у грі: 6».
- **The board scrolls.** It is a reference screen, not one that must fit the screen without scrolling.

### 2.9 Re-checking your own dossier

The path is «Моє досьє» → the sheet «Чиє досьє?» (seat numbers and professions) → that dossier's cover → **«Відкрити досьє»** → a read-only dossier → **«Сховати»**.

- The cover is titled «Перевірка досьє», shows **«№ 03» as the hero**, and notes «Ще один погляд побачать усі.».
- Each opening adds 1 to **that dossier's** public counter.
- **The audit line** reads «Досьє № 03 відкривали ще раз: 1». With several dossiers, it lists the two highest counts and «ще 2». It appears on the round start, the discussion and the vote screens.
- The counter is not there to shame re-reading. It exposes **someone opening another player's dossier**, which is the one leak a shared phone cannot prevent physically (rule 3).

### 2.10 «Слово тим, хто поза бункером» and the open vote

**Before each vote**, when someone is out: a public screen lists the players who are out. The title is «Слово тим, хто поза бункером», with the note «По одному реченню.». The dock offers **«Голосування»**.

**The vote:**

1. The title is «Кого не беремо?», with «У цьому раунді вибуває 1» (or «ще 1») and the audit line.
2. **«Рахую»** shows a big 3 → 2 → 1 count (one number per second; a single tick under reduced motion). On «1», the table points.
3. The candidates appear as large rows, in two columns when there are more than 8. Each row has an optional **+/− hands counter**. When the holder enters counts, the app marks the top count and detects a tie. Otherwise, the holder simply selects one row.
4. **«Вибуває · № 05»** is a `GuardedButton`. It opens the sheet «№ 05 · Лікар вибуває?», with «Ще ні» or **«Так»**. The sheet's buttons ignore input for 300 ms.
5. **Ties.** The «Нічия» button (or the detected tie) asks for the tied seats. Then:
   1. «Захист», each in turn, with the timer if one is set;
   2. «Ще раз» repeats the vote among them;
   3. «Знову нічия» leads to **«Тягнути жереб»**. The lot is **written to the game before it is shown**, so a reload shows the same result. It fades in: «Жереб: № 05».
6. **Zero hands** (every counter is at 0 and the holder confirms «Ніхто не голосував»): the screen offers «Рахую ще раз», or the holder picks a player directly with the confirmation above.

**Undo.** After «Так», the exclusion screen first shows «№ 05 вибуває» with **«Скасувати · 5»** for 5 seconds, before the dossier opens. A reload inside that window commits the exclusion: the deadline is stored with the pending state.

### 2.11 Exclusion (public)

- The title is «№ 05 · ЛІКАР» with «поза бункером». The whole dossier is shown open, followed by «Голосує й далі.».
- **Dock:** «Голосування · ще 1» or «Наступний раунд».

### 2.12 Finale (a staged sequence)

1. **«У бункері»:** the survivors' seats and professions in poster type, in two columns when there are more than 8.
2. **«Останнє, чого ви не знали»:** one survivor at a time. A tap opens their last hidden trait: «№ 03 · Лікарка — Факт: …».
3. **The threats**, one at a time. A tap opens «Загроза» and its text, with the prompt **«Хто в бункері з цим упорається?»**. The table talks; the app waits for «Далі».
4. **«Поза бункером»:** the seats of the players who are out, with the prompt **«Вижили? Розкажіть.»**.
5. **The close:** «Розкажіть, як вам жилося під землею.» A text button opens «Усі досьє» (the board, fully open). The dock offers **«Ще гра»** with the same players and settings.

There is no verdict at any step.

### 2.13 Skipping and leaving

- **«Пропустити хід»** is in ⋯ on the turn cover (§ 2.6).
- **«Гравець пішов»** is in ⋯ on any public screen. It asks for a seat and a confirmation. Then:
  - the dossier opens publicly as «пішов із гри», with the reason recorded as `left`, not as a vote;
  - the player stops voting;
  - the plan is recomputed (§ 1.3).
- **Effects of «Гравець пішов» on a game in progress:**
  - It is that player's turn: the turn passes to the next speaker.
  - A vote is open: it is cancelled and restarts with fresh counts if this round still has an exclusion.
  - The player was in a tie: the tie is re-evaluated without them. If one tied player remains, the vote restarts. The app never excludes by default.
  - `inCount ≤ P` → the finale.
- **⋯ also holds** «Завершити зараз» and «Вийти в меню». Back asks «Вийти з гри? Її можна продовжити.».

### 2.14 Persistence and reload

The offline state is persisted with an immediate flush after every step that matters: the deal index and opens, the turn sub-state, commits, exclusions, the lot and «Гравець пішов».

| Saved while | Resumes on |
|---|---|
| Deal, card open | A′ of that player: «Досьє сховано» → pass, or re-open (counted) |
| Turn `cover` | The same cover |
| Turn `private` | A′ for the same turn (re-open counted); nothing committed |
| Turn `public` (committed) | The public card; **never** the picker |
| Vote, with counts | The same vote and counts |
| Lot drawn | The same lot result |
| Undo window | Committed if the deadline has passed, otherwise the remaining seconds |

---

## 3. Online flow

### 3.1 Trust model: the same as online Spy

The whole `BunkerRoom`, with every dossier and both threats, is replicated to every member, so any phone can take over as host (`07-online.md` §6.1).

**What each phone shows** comes from `viewFor(room, me)` and a per-phase allowlist (§ 10.1):

- its own dossier in full;
- other players' **revealed** traits only, with their age and body hidden until that trait is revealed;
- bunker features only once they are shown;
- threats only during the finale;
- ballots only as counts after the vote closes. In open mode, live names.

Anyone with developer tools can cheat; the owner accepts this for friendly games, as in Spy. We considered encrypting each dossier to its owner and rejected it: it breaks host takeover and would need a new key ceremony.

### 3.2 Phases and intents

| Phase | Every phone | Your own phone | Admin |
|---|---|---|---|
| `lobby` | The shared lobby: code, players. Settings summary: «Швидка гра · таємне · Базовий + 16+» | — | «Далі» (4–16 players), settings sheets, kick, transfer |
| `briefing` | Briefing (§ 2.3) | — | «Роздати досьє» |
| `deal` | — | Cover «Тільки для № 03» → **«Показати»** → dossier → **«Сховати»**, then `ready`. All phones show «Досьє подивилися: 5/7» | «Почати гру» without waiting |
| `round` | Round start | — | «Почати коло» |
| `turn` | The pager, on the speaker; after the reveal, the public card; the speech timer synced | When speaking: picker → «Розкрити» → `reveal`, then **«Готово»** → `done`. Round 1: «Готово» only | «Далі» (ends the speech); «Пропустити хід» for an offline speaker (confirm) |
| `discussion` | The pager, «Дошка», «Моє досьє» (no counter: own phone) | — | pause, +1 хв, then «Слово тим, хто поза бункером» or «Голосування» |
| `vote` | «Кого не беремо?» grid; «Проголосували 6/8» | `vote` (may change until closed) | «Закрити», with a confirmation if ballots are missing |
| `tally` | Counts (names only in open mode); a tie leads to «Захист» | — | «Вибуває · № 05» (confirm); tie: «Ще раз», «Тягнути жереб»; zero ballots: «Ще раз» or pick |
| `excluded` | The dossier, open | — | «Далі» (after the 5 s undo, admin only) |
| `finale` | The staged sequence; each phone steps through it on its own | — | «Ще гра» |

**Vote modes** (a lobby setting):

- **«Таємне»** (default): only totals are shown.
- **«Відкрите»**: ballots show live, by name.

**After the vote closes**, the host reduces the ballots to counts in `game.vote.tally` and clears `room.ballots`, in both modes.

**The lot is drawn on the admin's device.** The admin's crypto RNG picks a seat, and the pick travels in the intent: `bunker:lot { seat }`. The host only checks that the seat is in the tie and records it. So `apply` stays pure (no RNG), and an intent re-applied after a takeover gives the same result.

### 3.3 Intents

| Intent | Purpose |
|---|---|
| `bunker:name` | Set a player's name |
| `bunker:settings` | Change the settings |
| `bunker:deal` | Deal: the frozen game, seats and history |
| `bunker:ready` | A player has looked at their dossier |
| `bunker:start` | Start the game without waiting |
| `bunker:round` | Start the round |
| `bunker:reveal` | Reveal traits (category indexes) |
| `bunker:done` | The speaker has finished |
| `bunker:next` | Admin ends the speech |
| `bunker:skip` | Skip a turn |
| `bunker:word` | Step to «Слово тим, хто поза бункером» |
| `bunker:vote-open` | Open the vote |
| `bunker:vote` | Cast a ballot (`seat`) |
| `bunker:vote-close` | Close the vote |
| `bunker:revote` | Re-vote among the tied players |
| `bunker:lot` | Record the lot (`seat`) |
| `bunker:exclude` | Exclude a player (`seat`) |
| `bunker:undo` | Undo an exclusion inside the 5 s window |
| `bunker:finale` | Go to the finale |

Every intent is checked against the phase, the sender's seat and the engine. Out-of-phase intents leave the state unchanged.

**The deal** runs on the admin's device with the admin's active modules and the room's `history`, as in Spy. All texts are **frozen into the game**, because other phones may not have the admin's imported modules or the 16+ module.

### 3.4 Removal online

- Removal uses the core **kick** (`net.kick`, with a confirmation): it rekeys the room, as in `07-online.md` §4.1.
- The game reacts in `tick` and `apply` through `ctx.members`. A seated pid that is no longer a member becomes `out` with reason `left`.
- The effects are the same as offline (§ 2.13):
  - the turn passes;
  - an open vote restarts with fresh ballots;
  - their ballot is discarded;
  - a tie is re-evaluated without them;
  - the plan is recomputed;
  - `inCount ≤ P` → the finale.
- A player who is only offline keeps their seat. The admin may skip their turn, and their vote counts for nobody.
- A new device cannot join a running game; it can take an offline seat (07 §3).

### 3.5 Room state (`games/bunker/online/logic.ts`, pure)

```ts
interface BunkerRoom {
  v: 1;
  settings: BunkerSettings | null;
  names: Record<Pid, string>;
  seats: Pid[];                       // index = seat in game
  game: BunkerGame | null;            // the shared engine state (§ 4.2), no offline-only fields
  ready: Pid[];
  ballots: Record<Pid, number> | null;  // open vote only; reduced to game.vote.tally on close
  speaking: { done: boolean } | null;   // the current speaker is game.turn
  history: BunkerHistory;             // room fairness; the offline key is never written
}
```

Nothing is stored twice:

- the lot and the tally live in `game.vote`, and ballots only in the room;
- offline-only fields (the turn sub-state, deal index, re-check counters, the undo deadline) live in the offline wrapper (§ 4.2), never in the room.

### 3.6 Snapshot size

The cap is **`MAX_BODY_BYTES` = 21,000 UTF-8 bytes** for the whole encoded message (`encodeMsg` in `src/core/net/protocol.ts`). That includes the core `RoomState` fields (members, acks, the admin chain with signatures, kicked) and the `View` (succ, ages), not just the game. Cyrillic text is 2 bytes per character.

**Worst-case estimate, 16 players:**

| Part | Bytes |
|---|---|
| Traits (16 × 6 × 32 chars × 2) | ≈ 6.1 KB |
| Catastrophe, 5 features, 2 threats | ≈ 1.9 KB |
| Names (16 × 24 chars × 2) | ≈ 0.8 KB |
| Core and view fields with 16 pids (64-hex keys in members, seats, acks, ages, names) | ≈ 6–7 KB |
| **Total** | **≈ 15–16 KB** |

**Keeping it small:**

- Dossiers are stored as compact string arrays, one per seat, indexed by category, with no `c`/`v`/`sev`. Balance metadata stays on the admin's device.
- There is no event log in the game. The board and the finale derive everything from `shown`/`out`.
- A unit test builds the largest possible room (16 players, every text at its cap, every key filled, two-byte characters) through the real `encodeMsg`, and asserts **≤ 19,000 bytes**.

**Fallback if the test fails:** first compact the numeric fields; if that is not enough, the body detail is dropped from «Вік і тіло» online for N > 12. The player count stays at 16.

### 3.7 Write budget

A turn is 2 intents (`reveal`, `done`) and 2 snapshots. Turns are about 40 s apart, which is far below a vote burst. `NET_TIMING` and the 16-player cap from 07 are unchanged. The simulator's "≤ 80 events/min per relay" property gets a Bunker scenario.

---

## 4. Engine and data model (`src/games/bunker/logic/`)

### 4.1 Files

- **`rules.ts`** (pure): `places`, `defaultPlan(n)`, `exclusionsIn`, `revealsIn`, `voteRounds`, `replan(inCount, places, round)`, `nextSpeaker`.
- **`deal.ts`** (pure, RNG injected): builds the pool, applies the content policy, runs the constructive balance (§ 6.2), resolves forms by sex, draws the age and body detail, and freezes the texts.
- **`engine.ts`** (pure, clock and RNG injected). Its phases run `briefing → deal → roundStart → turn → discussion → word → vote → tie → excluded → … → finale`.
- **`content.ts`**: the module types, the sanitiser, and import/export.
- **`src/games/bunker/content/policy.ts`**: `EXCLUDED_TAGS` and the war-adjacent stem list (§ 5.5). This is its only location.

### 4.2 State

```ts
type Cat = 'profession' | 'body' | 'health' | 'hobby' | 'baggage' | 'fact';   // fixed order = index 0…5
interface BunkerGame {                       // shared by offline and online
  v: 1; n: number; places: number; plan: number[];            // plan[round] = exclusions
  cat: { title: string; text: string; years: number };         // the catastrophe
  feat: string[]; featShown: number; threat: string[];
  sex: ('m' | 'f')[];                        // per seat
  d: string[][];                             // per seat: 6 frozen texts, index = Cat order
  shown: number[][];                         // per seat: round each trait was revealed, 0 = hidden
  out: ({ r: number; why: 'vote' | 'left' } | null)[];         // per seat; null = still in
  round: number; starter: number; turn: number; phase: Phase;
  vote: { k: number; cand: number[]; tally: number[] | null; tie: number[] | null;
          lot: number | null; pending: { seat: number; until: number } | null } | null;
  finale: { step: number } | null;
}
interface OfflineState {                     // bunker:game (offline only)
  game: BunkerGame; names: string[];
  dealIdx: number; opens: number[];          // deal progress and re-open counts
  turnView: 'cover' | 'private' | 'public';
  checks: number[];                          // public re-check counter per dossier
}
```

- **«Вік і тіло»** is frozen as one string at the deal («Жінка · 34 роки · лівша»), with ages formatted by `tn`. About 70 % of ages fall in 22–60; the full range is 18–80.
- **A corrupt or partial `bunker:game`** is kept aside under `corrupt:*`, and the app offers a new game. It is never half-loaded.

---

## 5. Content

### 5.1 Module format (`src/games/bunker/content/uk/*.json` and export files)

```json
{
  "format": "shpyhun-bunker", "version": 1,
  "id": "base", "name": "Базовий", "description": "…", "rating": "base",
  "profession":  [{ "m": "Лікар", "f": "Лікарка", "v": 1 }, { "t": "Бариста", "common": true, "v": 0 }],
  "body":        [{ "t": "Лівша" }],
  "health":      [{ "t": "Зламаний мізинець", "v": -1, "sev": 1 }],
  "hobby":       [{ "t": "Риболовля" }],
  "baggage":     [{ "t": "…" }],
  "fact":        [{ "t": "Три роки на маяку", "v": 1 }],
  "catastrophe": [{ "title": "…", "text": "…", "years": 3, "tags": ["космос"] }],
  "feature":     [{ "t": "…" }],
  "threat":      [{ "t": "…" }]
}
```

**Fields:**

- **`t`** is a neutral text. **`m` + `f`** are paired forms.
  - A profession must have either `m` + `f`, or `t` with **`common: true`**. The second form is for common-gender nouns («Бариста», «Суддя»).
- **`v`** is −1 (weak), 0 (situational) or 1 (useful). It is used only by the deal and is **never shown**.
- **`sev`** (health only) is 0–3.
- **`tags`** (catastrophes only) come from the set `природа`, `космос`, `епідемія`, `техногенна`, `фантастика`, `інше`, `війна`.

**Defaults when a field is missing:** `v` = 0, health `sev` = 1, catastrophe `tags` = `["інше"]`, `years` = 1.

**Dossier style.** Traits are nominal phrases, so only professions need two forms: «Три роки на маяку», not «Три роки жив на маяку». Other categories may use `m`/`f` when a nominal phrase is impossible.

**Caps (parser and validator):**

| Text | Max characters |
|---|---|
| Trait | **32**, hard |
| Body detail | 20 |
| Catastrophe title | 40 |
| Catastrophe text | 280 |
| Feature | 60 |
| Threat | 120 |
| Module name | 40 |
| Description | 120 |

Counts are capped at 500 items per category per module. The trait cap is frozen only after the worst-case fit check (§ 10.3, stage 1).

### 5.2 Style guide

`docs/content/bunker-style.md` is written in stage 0 and reviewed by the owner with 20 sample items per category. It holds:

- dossier style;
- the tone of catastrophes: **fantastic or comic**, never realistic disaster reporting;
- the balance shares;
- the taboos (§ 6.1);
- a reviewed **blocklist of awkward feminine forms** («Пілотка», «Капітанка»…). For those, the profession is rephrased or marked `common`, and the validator reads the list.

### 5.3 Modules and the 16+ module

- **Built-ins:** `base.json` («Базовий», family, 12+) and `adult.json` («16+», `rating: "16"`, off by default).
- **The 16+ toggle** is in the setup's «Модулі» sheet, labelled «16+ — шкідливі звички, кримінальне минуле, темніший гумор». It is stored in `bunker:builtinPrefs`. It **adds to** the base module and does not replace it. Whenever it is on, the setup row and the briefing say «Базовий + 16+».
- **Imported modules** are enabled one by one. A `rating: "16"` module shows a «16+» mark and needs a confirmation to enable.
- **Deal requirement.** Per category, the active pool must hold at least N items after the policy filter, plus 1 catastrophe, enough features for the plan, and 2 threats. If not, the briefing's «Роздати досьє» is disabled and the sheet names the shortfall: «Замало «Багажу»: 9 з 12». The base module always meets this.

### 5.4 Import, export, storage

- **Export** writes the format above as `*.shpyhun-bunker.json`.
- **Import** accepts the same format.
  - **Forward-compatible:** unknown fields and categories are ignored, and a higher `version` with the same token is read best-effort, with a note.
  - **Defensive:** every text goes through `cleanLine`, the caps, the duplicate key (`dedupeKey` over every form) and the **policy lint** (§ 5.5). Invalid or excluded items are dropped and counted in the report; the rest of the file is kept.
  - All regexes are linear.
- **Module ids are reassigned on import.** An imported id that collides with a built-in (`base`, `adult`) or an existing module becomes a fresh id. Ids are never trusted from the file.
- **Total limits across user modules:** 50 modules, 20,000 items and 2 MB of stored JSON. An import that would exceed them is refused with a message.
- **Backups** get a `bunker` section with the user modules and prefs (`ADDING-A-GAME.md` §6).
- **The editor** (a per-category list editor reusing Spy's paste parser) comes in stage 6. Until then, modules are import and export only.

### 5.5 War-adjacent content policy

`src/games/bunker/content/policy.ts` exports:

- `EXCLUDED_TAGS = ['війна']`, the one decision point;
- `WAR_STEMS` with its `WAR_EXCEPTIONS`.

**What the tags cover.** Tags only classify **catastrophes**. A war-tagged catastrophe is filtered out of the pool while the tag is excluded. Removing `'війна'` from `EXCLUDED_TAGS` brings war catastrophes back, and changes nothing else.

**What the lint covers: everything else.** That means every text in every built-in module (traits, features, threats, untagged catastrophes), the `bunker` i18n namespace (UI copy), and every imported item.

- **Stems** (a starting list, reviewed in stage 0): укритт, тривог, сирен, приліт, блекаут, евакуац, АЕС, радіац, дамб, ГЕС, хімзавод, окупант, окупац, шахед, обстріл, ракетн…удар, війн, мобілізац, фронт, полон, бомб.
- **Matching:** each stem matches at a Cyrillic-safe word start, `(?<!\p{L})stem`, with the `u` and `i` flags. The patterns are linear.
- **Exceptions** are an explicit list with a comment for each: ракетка, фронтенд, полонина, тривога in «тривожність»…

**How a hit is handled:**

- In the built-ins and the UI copy, a hit is a **validator error**.
- In imports, while the policy excludes war, the item is **dropped and reported**.

**This is honest, not complete.** The tag switch governs catastrophes. The lint and human review govern the rest. A war allusion without any listed stem can still slip through, so the copy critic reads every batch.

### 5.6 Size targets

| Category | Base target | 16+ adds | Hard minimum (stage 2) |
|---|---|---|---|
| Професія | 120 | 30 | 40 |
| Вік і тіло: body details | 40 | 10 | 20 |
| Здоров’я | 60 | 20 | 30 |
| Хобі | 80 | 20 | 30 |
| Багаж | 80 | 25 | 30 |
| Факт | 80 | 30 | 30 |
| Катастрофа | 25 | 10 | 10 |
| Особливість бункера | 40 | 10 | 15 |
| Загроза | 30 | 10 | 10 |

That is about 555 base items and 165 in 16+. The minimums cover two 16-player games without repeats.

---

## 6. Balance and taboos

### 6.1 Writing rules

- **No auto-win and no auto-lose card.** About a third of each category is useful, a third situational and a third weak. Most cards cut both ways.
- **Health in the base module** covers only injuries, allergies, temporary or physical conditions, and fitness.
  - It contains **no psychiatric or neurodevelopmental diagnoses and no visible disabilities**.
  - At least 30 % of items are `sev 0`, at most 10 % are `sev 3`, and nothing is terminal.
- **Neither module** contains pregnancy, fertility, an orientation category or a repopulation goal.
- **Taboos (R §6.5):** no mockery of any group, no slurs, no sexual content, no real people, brands or parties, no sexual violence, no self-harm or suicide (even in 16+), no Russian-culture references and no hyper-local words.
- **Base (12+):** no alcohol, drugs or crime glorification. **16+** may hold habits, a criminal past and darker humour, within the taboos.

### 6.2 The deal (`deal.ts`): constructive, bounded

**Targets for each dossier:**

- at least one `v = 1` trait and at least one `v = −1` trait;
- at most 3 traits with `v = 1` and at most 2 with `v = −1`;
- across the deal, at most `max(1, ⌊N/4⌋)` health items with `sev ≥ 2`;
- professions are unique.

**Algorithm:**

1. Bucket each category's pool by `v`.
2. For each dossier, draw a target pattern that meets the targets.
3. Fill each category from its bucket, without repetition across the deal.
4. If a bucket runs dry, try another pattern. Stop after **200 attempts per dossier**.
5. If that fails, **relax** in fixed steps: drop the "at least one +1/−1" rule, then the +1 cap, then the health cap. Uniqueness is never dropped.
6. The deal always returns. The relaxation level is logged for tests only.

Catastrophes and features used in the last 3 games are weighted down but never impossible.

**Property test:** over 10,000 seeds and every N, using pools at the hard minimums and lopsided pools, the deal terminates, every dossier is complete, and the targets hold whenever the pool can satisfy them.

---

## 7. Content validator (`scripts/check-content.mjs`)

The Spy section is unchanged. A Bunker section checks `src/games/bunker/content/uk/*.json`, the `bunker` i18n messages (for the policy lint) and the style blocklist. It exits non-zero on any error.

**Errors:**

- **Structure:**
  - a BOM or invalid JSON;
  - unknown top-level fields;
  - a wrong `format`, `version` or `id` (the id must equal the file name);
  - a `rating` other than `base` or `16`.
- **Items:**
  - missing text;
  - a profession without `m` + `f` and without `common: true`;
  - `m === f` (use `common`);
  - a feminine form on the blocklist;
  - over the caps (§ 5.1);
  - extra spaces;
  - a wrong apostrophe (`'` `` ` `` ʼ ´ ‘ instead of ’);
  - straight quotes (use «»);
  - ` - ` where — is meant;
  - invisible characters;
  - trailing `. ! ? , ; :`;
  - a lowercase start;
  - a bad `v`, `sev` or `years`;
  - an unknown tag.
- **Duplicates** within a module, and across the base and 16+ modules, by every form.
- **Policy:** a war-stem hit outside a `війна`-tagged catastrophe, including in the UI copy.
- **Base-only rules:**
  - an alcohol, drug or crime stem in `rating: "base"`;
  - psychiatric, neurodevelopmental or disability stems in base health;
  - pregnancy or fertility stems anywhere.
- **Taboo stop-list:** a hit anywhere.
- **Counts** below the hard minimums.

**Warnings:**

- counts below target;
- traits over 28 characters (within 4 of the cap);
- `v` shares outside 20–45 % per category;
- health `sev` shares not met;
- a neutral `t` in profession or fact that looks gendered (past-tense `-в`/`-ла` endings or `-ий`/`-ій` adjectives without an `f` form, checked with a small linear suffix list).

All regexes use `(?<!\p{L})` boundaries and the `u` flag, and every one is linear. `npm run check:content` covers both games and ends with «N modules checked, E error(s), W warning(s)».

---

## 8. Code map, storage, routes, i18n

### 8.1 Folders

```
src/games/bunker/
  index.tsx        GameDefinition (players [4, 16], tile, isSecret, boot, reset, backGuard)
  routes.ts
  logic/           rules, deal, engine, content
  state/store.ts   signals, parsers, persistence (immediate flush for bunker:game)
  screens/         Home, Setup, Rules, game/ (briefing, deal, round, turn, pager, board, word, vote, excluded, finale),
                   library/ (modules, import/export; the editor in stage 6)
  online/          logic.ts (BunkerRoom, bunkerRules, viewFor, parse), store.ts, screens/  — lazy chunk
  styles/          theme.css (:root.game-bunker), screens, game, board
  i18n/uk/         namespace `bunker`
  content/         policy.ts; uk/base.json, uk/adult.json
```

- **The built-in modules** (about 45 KB raw, about 14 KB gzipped) load with a dynamic import when the Bunker home opens.
- **The online code** is its own chunk. Nothing offline imports `core/net` or `bunker/online` statically (`07-online-ui-contract.md`).

### 8.2 Routes

- `bunker/home`
- `bunker/setup`
- `bunker/game` (**secret**, as a whole, like `spy/game`)
- `bunker/library`
- `bunker/module` (`id`)
- `bunker/rules`
- `bunker/online` (secret while an online secret screen is up)

The board, «Чиє досьє?» and the confirmations are sheets inside `bunker/game`.

### 8.3 Storage keys

| Key | Content |
|---|---|
| `bunker:setup` | Last count, plan, timers, active modules |
| `bunker:game` | `OfflineState` (§ 4.2), flushed immediately |
| `bunker:history` | Catastrophe and feature keys of the last 3 offline games |
| `bunker:builtinPrefs` | `{ adult: boolean }`, plus which built-ins are enabled |
| `bunker:modules` | Index of the user modules |
| `bunker:mod:<id>` | One user module |

Online games never write `bunker:game` or `bunker:history`.

### 8.4 i18n (namespace `bunker`)

- **Areas:** `title`, `description`, `home`, `setup`, `plan`, `timers`, `modules`, `cats`, `briefing`, `deal`, `round`, `turn`, `pager`, `board`, `recheck`, `word`, `vote`, `tie`, `excluded`, `finale`, `leave`, `online`, `rules`, `logic`.
- **Category labels:** Професія, Вік і тіло, Здоров’я, Хобі, Багаж, Факт.
- **Plurals** use `tn`: роки/рік/років, місця/місце/місць, гравців, «відкривали ще раз: N».
- **No gendered UI copy and no `.m`/`.f` key pairs.** The only gendered texts are content forms, which are resolved at the deal.

**Fixed copy:**

| Where | Text |
|---|---|
| Round start | «У цьому раунді вибуває 1» / «Без голосування» |
| After exclusion | «Голосує й далі.» |
| Board, pager | «поза бункером · раунд 3» |
| Online speaker | «Готово» |
| Finale close | «Розкажіть, як вам жилося під землею.» |
| Setup hint | «Гравців багато — є швидка гра.» |
| Briefing | «Місць — половина. Переконайте решту, що ви потрібні.» |
| First public card | «Переконай усіх, що тебе варто взяти.» |

---

## 9. Screens, the fit contract and the look

### 9.1 Fit at 320 × 568 (portrait)

| Screen | Fits without scrolling? | Notes |
|---|---|---|
| Home, Setup | yes | Stepper, 4 rows, dock |
| Briefing | yes | Text ≤ 280 characters |
| Deal and turn cover, A′ | yes (also 320 × 515) | |
| Dossier: deal and re-check | **yes, also 320 × 515** | Six rows. Label column 72 px (11 px caps), value 16 px. **Every row is exactly 2 lines tall in every dossier**, so a dossier's height never leaks anything. With the 32-character cap, a value always fits in 2 lines at 320 px |
| Turn picker | yes | One dimmed «Уже розкрито: …» line plus the hidden rows (at most 5) |
| Public card | yes | 1 reveal: the value as a hero fitted from 88 to 28 px, at most 2 lines. 2 reveals: two label and value pairs at title size (36–48 px). A 3-reveal layout is not needed in v1 |
| Round start, discussion pager, word, vote, tally, exclusion | yes | Vote rows in two columns above 8 candidates; the exclusion shows the dossier in the same fixed rows |
| Finale steps | yes | Names in two columns above 8 |
| Board, library, rules | may scroll | Reference screens |

- **Landscape phones:** the dossier rows go into two columns and the dock moves to the right (Spy 08 §8).
- **Tablets:** `scale.ts`.
- **Safe areas:** `--safe-*` tokens only.

### 9.2 Look: the record card (облікова картка)

Bunker gets its own skin within «Нічний плакат», distinct from Spy's folders and from Mafia.

- **There are no Spy elements:** no «Цілком таємно» and no folder tab.
- **The secret surface is an index or record card:**
  - cream ink on a dark card stock, with ruled fields;
  - a **punched hole** at the top left;
  - a header line «Облікова картка № 03»;
  - the cover's marking «Тільки для № 03».
- **The hero motif is the places counter**, «Місць: 4 · у грі: 6», in condensed poster numerals. It appears on the briefing, round start, board and finale, and it is functional.
- **Hidden traits:**
  - in the private dossier, the label sits above an empty **1 px hairline with no fill**, like a blank field on a form;
  - on public views there is no line at all, only the word «приховано»;
  - never a bar over text.
- **Avoid:** hazard stripes, radiation trefoils, gas masks, military stencil type, Geiger counters, green screens and any war imagery.
- **Type and colour:**
  - Sofia Sans Extra Condensed and Geologica; no new font;
  - one orange accent, for "act here";
  - game screens are always dark; the library may follow the light theme.
- **Motion:**
  - most transitions follow Spy 08 §3.5;
  - the commit is instant (the dossier is removed), then the public card fades in over 140 ms;
  - the countdown steps once a second, with a 120 ms scale and fade per number;
  - with reduced motion, every change is instant.

---

## 10. Tests

### 10.1 Unit (Vitest)

**Rules**

- `places` and `exclusionsIn` match the boxed table for N = 4…16.
- The quick plan for N ≤ 6.
- `revealsIn` sums to 5.
- `replan` after removals, including down to `inCount ≤ P`.

**Deal**

- No repeats; unique professions.
- **The balance property test** (§ 6.2), with termination and fallback levels.
- The health cap `max(1, ⌊N/4⌋)`.
- The policy filter.
- 16+ items only when the module is on.
- Forms follow the sex, and `common` professions are neutral.

**Engine**

- Every transition.
- The count of reveals per round.
- Round 1 needs no picker.
- Players who are out skip turns and still vote.
- Self-votes are rejected.
- Ties with missing ballots and zero-ballot handling.
- tie → re-vote → lot, with the lot persisted before it is shown.
- The undo window.
- «Гравець пішов» during a turn, an open vote and a tie.
- Every row of the reload table in § 2.14, including "never the picker after a commit".
- The parser rejects corrupt state (fuzzed).

**Content**

- Sanitise, import and export round trips.
- Defaults for missing `v`, `sev` and `tags`.
- Id reassignment on collision.
- The total caps.
- The policy lint on imports.
- Cyrillic word boundaries and the exceptions.
- Linear time on hostile strings.

**Online**

- `apply` for every intent and phase; stale intents are no-ops.
- **A per-phase allowlist test for `viewFor`.** For random games, seats and phases, the view contains only allowlisted fields. Other players' hidden traits, including «Вік і тіло», unshown features, threats before the finale, and individual ballots in secret mode never appear.
- Ballots are reduced to counts on close.
- A lot intent re-applied after a takeover gives the same state.
- A kick through `ctx.members` sets `out.why = 'left'` and replans.
- **The worst-case byte test** through `encodeMsg` (≤ 19,000 bytes).
- The simulator's write budget with 16 players.

### 10.2 Web e2e (Playwright)

**`bunker-game.spec.ts`**

- **The fastest path.** Menu → «Нова гра» → 4 players → «Далі» → «Роздати досьє» → deal → quick plan → finale steps. Only the count is touched.
- **Secrecy in the DOM.** No dossier text appears after «Передати», after a commit, after blur, on the pager or on the board. The reveal and pass buttons ignore the opening tap.
- **Votes and audit.** The open vote with the +/− counts, a tie, the lot, the undo, and the re-check audit line.
- **Leaving and reloading.**
  - «Гравець пішов» during a vote.
  - A reload in each turn sub-state.
  - A reload right after the lot.
- **16+ modules.** The 16+ line on the setup and the briefing, and the confirmation for an imported 16+ module.

**`bunker-online.spec.ts`**: multi-context, using `tests/e2e/relay.ts`.

- **A full game with 4 contexts.** Create, join, deal, ready, turns (each phone reveals its own), a secret vote, a tie with the lot drawn by the admin, exclusion and finale.
- **DOM check of every context** against the other players' hidden traits.
- **Offline and removed players.**
  - A speaker muted with `relay.mute` and skipped by the admin.
  - A kick during a vote.
- **Host loss and reload.**
  - A muted host forcing a takeover during a tie: the same lot result.
  - A reload mid-turn.

### 10.3 Visual

- **`scripts/fit-check.mjs`** runs a Bunker pass at 320 × 515, 320 × 568 and 360 × 640.
  - **In stage 1, before the caps are frozen,** it checks a synthetic worst-case dossier: 32-character texts of the widest letters in all six rows. It does this in the deal, re-check, picker and exclusion views, and on the public card with 1 and 2 reveals.
  - **Later stages** run every built-in item on the public card, every catastrophe on the briefing and every threat in the finale.
  - A failure lowers the cap or fixes the layout. The screenshots are looked at, not assumed.
- **`scripts/layout-sweep.mjs`** gets every Bunker state and sheet, at every viewport, in `insets` mode, plus both themes for the library.

### 10.4 Android device suite

`node scripts/android-e2e.mjs` gains a Bunker scenario:

- `FLAG_SECURE` on `bunker/game`;
- a native pause hides an open dossier and the picker;
- the hardware back button closes sheets first, then shows the leave dialog;
- a restart in the middle of a turn resumes per § 2.14.

**Also covered:**

- The release smoke test deals a Bunker game.
- Online is tested on the emulator plus Chromium (`scripts/dev-phones.mjs`): create, join, deal.

iOS is untested on hardware, and the release notes say so.

---

## 11. Staged build plan

0. **Critique and content start.**
   - Write this concept (done) and run the critiques (done; § 16).
   - Write the style guide with the blocklist and the war stems.
   - The owner reviews 20 sample items per category.
1. **Core.**
   - `rules`, `deal` (with the property test), `engine`, `content`, `policy`.
   - The validator and seed content at the minimums.
   - The worst-case fit check, which freezes the caps.
2. **Offline play.**
   - Every screen in § 2, the record-card look, persistence and reload.
   - The e2e tests, the layout sweep and the fit check.
   - Ships behind the menu once content meets the minimums.
3. **Content to target.** Base first, then 16+. The copy critic checks spelling, typography, taboos, balance and war allusions, with a fit check after each batch.
4. **Online.** `BunkerRoom`, the rules, `viewFor`, the lazy store and screens, the byte test, the online e2e, and the emulator plus Chromium run.
5. **Polish from playtests.** The pager, the countdown and the finale pacing, tuned on a real phone at a real table.
6. **Library.** Modules, import and export, the backup section, then the category editor.
7. **Release.** README, ARCHITECTURE, the rules screen, the Android device suite, the update test.

Agents work in parallel by area (logic, screens, content, online). No two agents edit the same file.

---

## 12. Risks

| Risk | Mitigation |
|---|---|
| Content volume and quality (≈ 720 original texts) | Ship at the minimums; the validator, the copy critic and the owner's sample review. Dossier style keeps two forms rare. |
| Long games with 16 players on one phone | The quick plan, the hint and optional timers. |
| Shoulder surfing at the picker | A dark stage; hide on blur and after 60 s; a cover before and a public card after; fixed row heights. |
| Opening someone else's dossier via «Моє досьє» | A public per-dossier counter on three screens. |
| The table can't read the phone | The discussion pager in poster type; every reveal is spoken aloud. |
| Excluded players outvote those still in | The boxed rule, chosen by the owner, and it keeps them in the game; it is stated in the rules. |
| War allusions | One tag switch for catastrophes; the stem lint for everything else; human review. The lint is not complete (§ 5.5). |
| The snapshot exceeds 21,000 bytes | Compact dossiers, no log, the byte test and a stated fallback. |
| The online lot or removal diverges after a takeover | The lot travels in the intent; removal is derived from `ctx.members`; both are tested in the simulator. |
| The name «Бункер» is the boxed game's title | The owner decided. Nothing is copied from any edition. |
| Bundle growth | Content loads lazily; online is its own chunk. |

---

## 13. Not in v1 (may come later)

- **Action cards.** With them go their reserve and every effect: swap, reroll, shield, force-reveal, the early feature and the double vote.
- **«Більше ознак»** (фобія, вдача).
- **The offline secret ballot.** Online already has one.
- **Never planned:**
  - the repopulation goal;
  - any survival verdict or epilogue;
  - double exclusion on ties;
  - silencing the excluded.
- **Later, if playtests ask for them:**
  - skip-the-vote;
  - choosing or setting a character's sex;
  - notes on other players;
  - joining a running online game;
  - a text import format;
  - voice narration;
  - a 4-round plan.

---

## 14. Open question for the owner

1. **War catastrophes.** They are excluded by default through the single `EXCLUDED_TAGS` switch (§ 5.5). Please confirm, or say if they should be included.

---

## 15. Where this departs from the research, and why

1. **The sex is not a separate secret** (R treats biology as one hidden card). Ukrainian agreement shows it in gendered professions anyway, so «Вік і тіло» states it once and nothing pretends otherwise.
2. **A public re-check counter offline** (R: not needed). It is kept per dossier, to expose someone opening another player's dossier.
3. **Offline cap 16, not 12** (the lead's decision). The quick plan and the hint carry the pacing risk.
4. **A quick plan by default for N ≤ 6.** With 5 rounds, small groups would wait until round 3 or 4 for the first vote.
5. **Players are named by seat and profession** («№ 07 · Лікарка»). This keeps names optional (rule 1) and makes everyone identifiable across the table.
6. **The finale is staged with prompts** (R: open dossiers and threats only). It gives the hour of argument a payoff without the app judging.
7. **Catastrophe tags and the war policy are a data switch plus a lint,** so the owner's decision costs one line either way.

---

## 16. Changes after review

- **Cut:** action cards with the reserve and all effects, «Більше ознак», the offline secret ballot (§ 13).
- **Rules:**
  - the quick plan by default for N ≤ 6;
  - seat and profession naming («№ 07 · Лікарка»);
  - neutral UI copy with no gendered words and no `.m`/`.f` keys;
  - round 1 runs as public profession cards only;
  - the open vote with «Рахую», the 3-2-1 countdown and optional hand counts;
  - tie and zero-ballot rules, including ballots that are missing.
- **Table play:**
  - the discussion pager;
  - the staged finale;
  - «Слово тим, хто поза бункером»;
  - the first-timer lines;
  - the audit line «Досьє № 03 відкривали ще раз: 1» on three screens.
- **Robustness:**
  - «Пропустити хід», «Гравець пішов» with replanning, and a 5 s undo on exclusions;
  - the persisted turn sub-state, with an immediate flush;
  - the lot persisted before it is shown;
  - ballots reduced to counts.
- **Online:**
  - the lot travels in the admin's intent, so `apply` stays pure;
  - removal goes through the core kick and `ctx.members`, with the same effects as offline;
  - the size check measures UTF-8 bytes against `MAX_BODY_BYTES` through `encodeMsg`;
  - compact dossiers and no log;
  - the per-phase `viewFor` allowlist test;
  - the room model has no duplicate fields and no offline-only ones.
- **Deal:** a bounded constructive balance with a relaxing fallback and a property test; +1 capped at 3, at least one +1 and one −1 per dossier; health cap `max(1, ⌊N/4⌋)`.
- **Fit:** a hard 32-character trait cap; revealed traits fold into one line in the picker; fixed 2-line rows in every dossier; worst-case fit check before the caps are frozen.
- **Content:**
  - base health limited to physical and temporary conditions;
  - no pregnancy or fertility in either module;
  - «Біологія» becomes «Вік і тіло»;
  - common-gender professions (`common`) and a blocklist of awkward feminine forms;
  - the war-adjacent stem lint over all texts, UI copy and imports, with honest limits;
  - a fantastic or comic tone.
- **Storage:** total caps across user modules, id reassignment on import, defaults for missing fields.
- **Identity and copy:**
  - the record-card look, distinct from Spy (punched hole, «Облікова картка № 03», «Тільки для № 03», the places counter as the motif, hairlines and «приховано»);
  - «Модулі», not «Набори»;
  - the setup's primary is «Далі», and «Роздати досьє» moves to the briefing;
  - «Базовий + 16+» is always visible.
- **Consistency:** `policy.ts` has one location; field names are consistent; the open questions are reduced to one.
