# Concept 06: the game menu and «Мафія»

Status: built; the rules follow `docs/research/mafia-rules.md` (cited as R§). The screens, the wording and the look were replaced by the redesign (`12-redesign.md`, §7.3 for the mechanics): where they differ, that document and the code are right.

## 1. Goals (from the owner)

- The app opens on a **game menu**: «Шпигун» first, «Мафія» second.
- Mafia: choose the number of players, a **recommended number of mafia** (adjustable), and
  optional **extra roles**. Mafia and civilians are always in. Doctor and Commissar are on by
  default and can be switched off. Others: Don, «Путана», Suicide, Cupid, Maniac, Bodyguard…
- Every role has a **short** and a **full** description. The full rules are in the app.
- Built for friends at home: no masks, no music, maybe no one who wants to host.
- A distinct **noir city** style, serious, very different from Spy's «Нічний плакат».
- **Detailed illustrated role cards**, one unique image per role, drawn in VectorCraft
  (requirements: `docs/research/mafia-art.md`).
- Optional **phone instead of the host**: it speaks the commands in Ukrainian
  (recorded lines, offline).

CLAUDE.md still holds: fastest start (the player count is the only required input), secrecy
first, offline, every screen size, everything through i18n, and the app never judges the game.

## 2. The game menu (built)

- Core route `menu` is `START_ROUTE`. Back on the menu leaves the app.
- One poster per game, drawn by the game (`GameDefinition.tile()`), each in its own look.
  The poster shows the name, the player range, and «Незавершена гра» when a game is
  unfinished. There are no taglines.
- Top band: settings. The update and storage notices moved here from Spy's home.
- Spy's home: «Налаштування» became «Усі ігри».
- The people list (`roster`) moved to the core, so the names typed for Spy are offered to Mafia.
- The deal controls (`useReveal`, `PassButton`, guards) moved to `core/ui/deal.tsx` and are shared.

## 3. Mafia: screens

| route | screen |
|---|---|
| `mafia/home` | Wordmark and poster art. «Нова гра». «Як минулого разу» runs the last setup in one tap. «Продовжити» appears when a game is unfinished. Links: «Ролі», «Правила», «Усі ігри». |
| `mafia/setup` | One scroll with a fixed bottom bar «Роздати ролі». It holds the player count, the names (optional, collapsed), the mafia count, the roles, «Хто веде» and the day timer. |
| `mafia/roles` | The role gallery: the card art, the short and the full description. |
| `mafia/rules` | The full rules: «Як грати», «Ролі», «Спірні моменти», «Варіанти». |
| `mafia/game` | The deal, then the game flow for the chosen host mode. Secret screen. |

Setup details:

- **Players:** 5–30. Below 6 there is a hint «Краще від 6 гравців». The count comes from the
  roster when names are on, as in Spy.
- **Mafia:** «Авто: N» by default. N follows R§2.2:
  `N ≤ 6 → 1, ≤ 9 → 2, ≤ 11 → 3, else ⌈N/4⌉`. A stepper can override it, clamped to
  1 … ⌊(N−1)/2⌋. The Don counts as one of the mafia. The Maniac takes one mafia slot.
- **Roles:** a list of toggles, each with its small card art, name and short line. A tap on the
  row text opens a sheet with the full description. When a role is unavailable at this count,
  its toggle is disabled with a one-line reason («від 7 гравців»). Guard: at least half of the
  town must stay plain civilians (R§2.2). A blocked toggle says why; nothing is silently
  dropped.
- **Who hosts («Хто веде»):** «Ведучий» (a person who does not play, default) or
  «Телефон» (nobody sits out).
- **Voice:** «Голос ведучого», on by default with «Телефон», off by default with «Ведучий».
- **Day timer:** off / auto (R§1.4: 3, 5, 7 or 10 min by group size) / manual.
- **Variants:** collapsed «Варіанти правил», each off by default:
  - «Вбивство в першу ніч»
  - «Закрита гра», which hides roles until the end
  - «Без останнього слова»
  - «Підйом усіх» при нічиїй
  - «Самогубець завершує гру»

Remembered between games (`mafia:setup`); «Як минулого разу» starts with it.

## 4. Roles (v1)

All 13 from R§3.2: the mandatory pair, the default pair, and nine optional roles. Each one
gets its own card art. Exact mechanics, wording and wake order follow R§3.3, R§3.4 and R§4.

| id | role | team | default | min players | night |
|---|---|---|---|---:|---|
| civilian | Мирний житель | town | always | 5 | — |
| mafia | Мафія | mafia | always | 5 | kill (from night 2) |
| doctor | Лікар | town | on | 5 | heal |
| commissar | Комісар | town | on | 5 | check mafia / not |
| don | Дон мафії | mafia | off | 7 | decides the kill, checks for the commissar |
| courtesan | Путана | town | off | 8 | visit: not at home, block, alibi |
| maniac | Маніяк | alone | off | 9 | kill |
| suicide | Самогубець | alone | off | 8 | — (wins if voted out) |
| cupid | Купідон | town | off | 7 | night 1: links two lovers |
| bodyguard | Охоронець | town | off | 10 | guard (dies instead) |
| kamikaze | Камікадзе | town | off | 8 | — (takes one with him) |
| sergeant | Сержант | town | off | 12 | sees the checks, inherits them |
| journalist | Журналіст | town | off | 12 | compare two: same team or not |

Logic: `src/games/mafia/logic/` holds pure, unit-tested data and functions:

- `roles.ts`: ids, teams, limits, wake order;
- `setup.ts`: recommended mafia, availability, building the role list;
- `deal.ts`: the shuffled assignment;
- `night.ts`: the choices allowed per role, and the resolution at dawn (R§4.3);
- `day.ts`: the vote with alibi and ties, plus the cascades (lovers, kamikaze, suicide);
- `win.ts`: the win check (R§1.9).

The state is one serialisable `MafiaGame` value. Every transition is a pure function, so a
reload resumes at the same step (as in Spy).

## 5. The deal (secret)

It uses Spy's deal v2 mechanics from `core/ui/deal.tsx`:

- cover → hold 200 ms;
- the card stays until «Передати»;
- the hand-over guard, idle hide, hide on blur, screenshots blocked;
- the public re-check counter.

The Mafia card is a full-bleed illustration with the role name in Playfair and the short line.
It also shows:

- for the mafia: the family by name, with the Don marked («Ваша сім’я: Олег (дон), Іра»);
- for the sergeant: the commissar's name;
- for the others: nothing extra.

With «Ведучий», the host does not play and is not dealt a card. After the last card the phone
shows «Передайте телефон ведучому» (with a hold, so a player can't glance at the table), and
the host screen opens.

## 6. Host modes

### 6.1 «Ведучий» (a person hosts; default)

The phone is the host's notebook (a secret screen):

- **The table:** the players, their roles (small art and name), alive/dead and statuses
  (alibi, lover).
- **The night:** the script for the roles in play, in wake order (R§4.2). It shows one step at
  a time, with the words to say in large type: «Прокидається мафія…».
  - The host taps the chosen player, or «Пропустити», and the step moves on.
  - Invalid targets are not offered, for example the doctor's last target.
  - Check results are shown to the host as a gesture to make: 👍/👎 drawn as a thumb, or
    nod/shake.
  - Dead roles are still called, with the line «(роль вибула — витримайте паузу)».
- **Voice on:** each line plays when its step opens. The next step does not open before the
  line ends plus a minimum window (R§6.3: mafia 20 s, others 12 s, plus 0–3 s of jitter).
  This keeps a dead role's call as long as a live one's.
- **The morning:** the result is computed (R§4.3) and the deaths are shown with roles (or
  hidden in «Закрита гра»). Then a last-word timer runs (30 s, unless disabled).
- **The day:** the discussion timer, then voting (§6.3).
- **The end:** the winner and every role.

### 6.2 «Телефон» (phone around the table)

This follows R§6.2 D. Nobody sits out and nobody closes their eyes.

- **Night:** the voice says «Настає ніч. Місто засинає. Передавайте телефон по колу…». The
  phone goes around the living players, starting one seat later each night. Each player:
  1. sees the cover «Телефон у: Олег» and holds to open;
  2. gets their private screen: one list of names with one question. The question depends on
     the role («Кого вбиваємо?», «Кого лікуєш?», «Кого перевіряєш?», or for a civilian the
     cover question «Кого ти підозрюєш?»). All screens look the same: same colours, same
     layout, no red for mafia;
  3. picks a name. After the same short pause for everyone, a result line appears: a check
     result, or «Прийнято». Mafia also see the teammates' picks so far;
  4. presses «Передати» (armed no earlier than 6 s after opening, the same for every role).
- After the last player: «Усі зробили свій хід» → the morning, computed as in R§4.3.
- **Morning:** the voice gives the result line; the names are on screen («Подивіться на
  екран»). Last words, then the day.
- **The first night:** with no Cupid and no first-night kill there is no night pass at all.
  The mafia already know each other from their cards, so Day 1 starts right after the deal
  (R§6.4). With Cupid, a night-1 pass runs.
- No sound or vibration on any choice. The cover answers are never shown.
- Kamikaze: in the morning the phone goes to him to pick.

### 6.3 Day and vote (both modes)

The phone holder runs the day:

1. **Discussion:** the timer, if enabled, with «Залишилася одна хвилина» and «Час вийшов».
2. **Nominations:** tap players to add them as nominees, in order; «Без кандидатів» is
   allowed.
3. **Vote:** one nominee at a time on screen («Хто за цього кандидата?»). The holder enters
   the number of raised hands with a stepper. A total over the living count is blocked.
   - An alibi shows when the nominee is the Putana's client, and he is skipped.
4. **Result:** the most votes leaves, with at least one vote.
   - On a tie: 30 s of defence each, then a re-vote among the tied.
   - A second identical tie means nobody leaves («Підйом усіх» is optional).
5. **Cascades:** lovers, the Kamikaze's pick, the Suicide's personal win. Then the win check.

The app never decides who should be voted out; it only records what the room decided.

## 7. Voice

- 71 lines from R§5.3, stable ids, no names in audio.
- Generated with VoiceStudio (local, OmniVoice) from a public-domain or permissively
  licensed reference. The voice is a deep, calm, dry narrator. Source, licence and commands go
  in `docs/research/mafia-voice.md`.
- Files: `src/games/mafia/assets/voice/<id>.m4a` (AAC-LC mono, about 36 kb/s, −16 LUFS,
  trimmed). Budget: ≤ 2 MB for all lines.
- Playback: one `HTMLAudioElement`, unlocked by the first tap of the game (iOS). If a line
  fails to play, the same text stays on screen and the flow continues; it never blocks.
- Every line also has its text in i18n (`mafia.voice.<id>`). The screen shows it and screen
  readers read it.

## 8. Look: «Місто після опівночі»

It is very different from Spy: no condensed poster type and no fluoro.

- **Night colours:**
  - stock: wet asphalt `#0b0f14`;
  - light: sodium lamps `#e39a3a`;
  - **one act colour: blood red `#b01423`**;
  - type: cream `#e9dfca`;
  - lines: a brass hairline `#8a6a3a`.
- **Night secrecy:** on secret night screens the act colour is the same red for every role;
  red never marks the mafia.
- **Type:** Playfair Display 600–900 (OFL, Cyrillic) for names and titles; Geologica for small
  UI text.
- **Day theme «Ранкова газета»:** ink on newsprint `#ebe6da`, for home, setup, rules and
  roles. The game itself is always night.
- **Motifs:**
  - the role cards with a thin brass frame;
  - city windows going dark on «Місто засинає» (a 250 ms fade);
  - the morning as a newspaper headline («Ранковий випуск»), set in Playfair over a
    thin double rule;
  - no stamps or grunge.
- Tokens are scoped by `<Screen game="mafia">` (`:root.game-mafia`), so the core components
  take the Mafia voice without touching Spy.

## 9. Testing

- Unit tests for every logic module. The resolution's edge-case table (R§4.4) becomes the test
  table.
- e2e: the fastest path in both host modes, the deal secrecy, a reload mid-night, a full game
  to a win.
- The layout sweep and fit-check get Mafia states. The role card must fit without scrolling
  at 320 × 568.
- The Android device suite and the iOS CI build still pass.

## 10. Decisions taken (for the critic to challenge)

1. «Ведучий» is the default; «Телефон» is the owner's optional phone-as-host.
2. In «Телефон» mode role calls are never spoken: speaking them would reveal who is holding
   the phone. The voice speaks the phases, the morning, the vote and the end.
3. The mafia see each other's names on the card, so there is no acquaintance night.
4. Players 5–30. The mafia table follows R§2.2.
5. All nine optional roles are in v1, each limited by player count.

## 11. Resolutions after the critique (`06-mafia-critique.md`)

These override the sections above where they differ.

- **B1, the owner's wish.** «Телефон» becomes the **eyes-closed narrated mode**. The phone lies in
  the middle and speaks every command on a fixed timeline (wake line → window + 0–3 s jitter →
  sleep line). Dead roles are called with the same timing.
  - The woken role opens their eyes and taps a seat number on the phone; a short hold confirms.
    Check results show for 3 s as a drawn glyph, then the screen goes black.
  - Of the family, the Don taps, or if there is no Don the first mafioso by seat; the mafia card
    says «Стріляєш ти».
  - Suggested up to about 12 players. Its secrecy matches a human host at home (rustles are
    audible); this is said plainly in the rules.
  - «Ведучий» shares the same script engine. Without voice the host advances by hand; with
    voice the timeline runs by itself and the host only taps choices (M7).
  - **The pass-around round is deferred to a later version.** It keeps its research (R§6) for
    then.
- **B2, seats.** Default labels are «№1…№N», clockwise from whoever holds the phone at the
  deal. The first cover says so. Typed names replace the numbers when given.
- **B3, secret vs public screens.**
  - Host mode: the notebook (table, script, results) is host-only. It sits behind a hold, is
    dark, and blanks on blur or after 15 s untouched.
  - The morning, the timer and the vote are public screens and never show a living player's
    role.
  - The voice lines that say «подивіться на екран» are used only in «Телефон».
- **B4.** The pass round is gone, so its uniformity problem goes with it.
- **B5, the Putana.** She blocks only what resolves at dawn: kills (mafia, Maniac), heal and
  guard. Checks are never blocked. Her text says so.
- **M1, counts.** Mafia is clamped to max(1, ⌊(N−1)/3⌋). Availability comes from the resolved
  composition: the Maniac needs ≥ 2 mafia seats; the Don needs ≥ 2 family after the Maniac.
- **M2, numbering.** The acquaintance happens on the cards and the game starts with **Day 1**.
  - A «Ніч знайомства» runs only for Cupid: he and the lovers wake by voice or host.
  - With «Вбивство в першу ніч», Night 1 comes before Day 1.
  - Role texts say «щоночі», without ordinals.
  - The commissar's card names the sergeant, and the sergeant's card names the commissar.
  - Texts are mode-neutral: no thumbs or nods in the role texts.
- **M3, Cupid.** He and the lovers wake on the acquaintance night in both modes, so both lovers
  learn at once.
- **M4, cascade order.**
  1. Primary deaths, announced together, with the reveal.
  2. The Kamikaze's pick, in seat order if several.
  3. Grief deaths, repeated until stable.
  4. The win check.
  5. Last words, in order of death.

  Grief and the Kamikaze override «не вдома», the alibi and every heal. The one exception: a
  heal on the Putana (or on her client) prevents the client's death at her place. Only a vote
  counts as "voted out" for the Suicide.
- **M5, «Нікого».** Abstentions are living − Σ votes. The nominee leaves only with strictly
  more votes than the abstentions and than every other nominee. A tie at the top runs the
  tie procedure; otherwise nobody leaves.
- **M6, undo.** «Назад» undoes the last confirmed step (up to 10 steps, in memory) in the
  notebook, the vote and the morning.
- **M9, audio.**
  - Lines are preloaded per night as `HTMLAudioElement`s.
  - On iOS, `navigator.audioSession.type = 'playback'` where available, so the silent switch
    does not mute the narrator; iOS is untested on hardware.
  - A line that fails never blocks: its text is on screen.
- **M10, art.** Accepted: the deal card is seen only by its holder, as in Spy. The art is dark
  and low-contrast by design (one small red accent), and it is unreadable at two metres. The
  night screens in «Телефон» show no art.
- **Contrast.** The act red becomes `#c8202f` (3.4:1 on the stock; cream on it 4.5:1).

## 12. After the code review (`06-mafia-review.md`)

- The game keeps its own `voice` and `seats` (taken at the deal), so changing the setup never
  changes a paused game. «Телефон» always speaks: the setup shows the voice switch only for
  «Ведучий».
- No vibration on night confirmations (`HoldButton quiet`): a phone on the table must not
  buzz only for living roles.
- The mafia card says who shows the target («Ціль показуєш ти» / «Ціль показує Олег»).
- The host's «Стіл» exists only at night, needs a 1 s hold and closes after 15 s untouched or on
  blur. The host's night screen hides the same way and comes back with a hold.
- The Putana's client can be nominated; his alibi shows only on his vote card, and he cannot
  leave. Nobody else learns whom she visited.
- A Kamikaze with nobody left alive ends the game (draw) instead of waiting for a pick.
- The setup asks before a new deal replaces an unfinished game; a new deal clears «Назад».
- The re-check counter is public on the hand-off and on Day 1.
- One audio element plays every line; the taps that start a night unlock it with a silent clip
  (iOS). Day lines queue instead of cutting each other.
- Smaller fixes: the Maniac never targets himself; the journalist compares two other living
  players; a blocked doctor keeps his limits; hand counts are capped by the living; bad saves are
  repaired or dropped; texts follow the engine's order (grief, then the Kamikaze).
