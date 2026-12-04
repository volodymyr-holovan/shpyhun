# Research: Mafia («Мафія») rules for a one-phone party app

Researched 2026-12-03 for the second game in the collection. The sources are Wikipedia (English, Ukrainian, Russian), the 2026 edition of the official sport-mafia rules (FIIM style), two Ukrainian boxed card sets (Strateg), Russian and Ukrainian rule guides, club rule posts, Werewolf rulebooks and wikis, and listings for existing narrator apps. Every URL is in [§ 9](#9-sources).

**How to read this.** Mafia has no single rulebook. The sport version (FIIM) is fixed: 10 players, Don + 2 mafia + Sheriff + 6 civilians, hidden roles. "City" or home mafia is a family of house rules. Where sources disagree, this document says so and picks the variant most likely to be familiar to casual Ukrainian players. Those players mostly learned the game from friends, camps, the Ukrainian Strateg card sets and Russian-language guides such as Lifehacker. The picks are marked **→ Pick**.

**Gaps.** No official Ukrainian federation rulebook could be found online. Ukrainian sport clubs play by FIIM-style rules. Rules for «Безсмертний», «Священик» and «Підривник» are thinly sourced: they appear in role lists and app listings, but no source defines them consistently. They are described here as "seen, but undefined" and are not recommended.

---

## 0. Summary of recommendations

| Topic | Recommendation |
|---|---|
| Players | 5–30 (warn below 6 and above 20; host mode recommended at 16+) |
| Mafia count | 1 at 5–6, 2 at 7–9, 3 at 10–12, then ⌈N/4⌉ (table in § 2). The Don is one of the mafia. The Maniac takes one mafia slot. |
| First night | **Acquaintance night** («ніч знайомства», «тиха ніч»): no kills and no checks. Option: kill on the first night. |
| Role on death | **Revealed** by default. Option: «Закрита гра» (roles stay secret until the end). |
| Last word | 30 s for every eliminated player, night or day (option to turn off) |
| Vote | Nominate during discussion, then one open hand vote per nominee. One vote per living player. The most votes leaves. |
| Tie | 30 s defence each, then a re-vote among the tied. A second identical tie means **nobody leaves**. Option: the club "raise all" question. |
| Win | Town: no mafia and no Maniac left. Mafia: mafia ≥ all other living players, with the Maniac dead. Maniac: he and at most one other player left. Checked after every elimination. |
| Roles | Mandatory: Мафія, Мирний житель. Default on: Лікар, Комісар. Optional: Дон мафії, Путана, Маніяк, Самогубець, Купідон, Охоронець, Сержант, Камікадзе, Журналіст. Catalogue only: Адвокат, Перевертень, Безсмертний, Детектив, Злодій. |
| Phone as host | Default **"phone around the table"**: every player takes the phone each night and makes a choice, so nobody can tell who acted. Role audio is off in this mode. Alternative **"Host" mode**: a non-playing person holds the phone, which speaks every role call with fixed, jittered timing. Recommended at 16+ players. |

---

## 1. Core rules as commonly played

### 1.1 Teams and setup

- Two teams. The **informed minority** is the mafia («мафія», «чорні»): its members know each other. The **uninformed majority** is the town («мирні жителі», «місто», «червоні»): each player knows only their own role. Optional neutral roles play for themselves: Маніяк, Самогубець. [EN wiki, RU wiki, Strateg]
- Roles are dealt secretly by cards, or here by the phone. A **host** («ведучий», in sport «суддя») runs the phases and does not play. [all sources]
- **Open setup** is the casual norm: everybody knows which roles and how many mafia are in the game, but not who holds them. Wikipedia's terms are "open, closed and semi-open setups". **→ Pick:** open setup. The role list is shown to all before the deal.

### 1.2 The cycle

The game alternates **night** («ніч») and **day** («день») until one side wins.

**Night.** The host says «Місто засинає». Everyone closes their eyes. In sport play everyone wears a mask and keeps their hands above the table, and singing, tapping or touching anyone is forbidden [FIIM 4.5.10]. The host calls each night role in a fixed order. The called player or team "wakes", silently points at a target (or shows the target's number with their fingers), sees the host's gesture answer if any, and "falls asleep". Mafia agree by gestures and eye contact only. [Strateg, Lifehacker, FIIM]

**Host answers.** The commissar gets **thumb up = not mafia, thumb down = mafia** [Lifehacker, Questoria, Strateg]. The Don gets a **nod or a head shake** (is or isn't the Sheriff/Commissar) [FIIM 4.5.6]. The Ukrainian Strateg set adds a horizontal thumb for "Maniac", but most rules treat the Maniac as "not mafia" (§ 3).

**Day.** The host says «Місто прокидається» and announces the night's dead, without saying who killed them [Magnum club]. The dead give their last word (§ 1.6). Then comes discussion, nominations and the vote.

### 1.3 The first night: acquaintance vs. kill

| Variant | Where | What happens |
|---|---|---|
| **Acquaintance night** («ніч знайомства», «тиха ніч», sport «договірка») | Ukrainian Strateg set ("У цю ніч не діють можливості всіх ролей"), Lifehacker, Questoria, FIIM 4.2, Davidoff original | Mafia open their eyes together, recognise each other and (in sport) the Don sets the shooting order for later nights. No kills. In FIIM the Sheriff only shows himself to the judge and does not check. Day 1 follows. |
| **Kill on the first night** | Plotkin's Werewolf, many English-language groups; the Magnum club lets the host choose by group size | Mafia meet *and* kill. Seer/doctor act at once. |

**Why acquaintance night is more common among friends:**

1. With cards, the mafia would otherwise not know each other. The first night exists so they can meet.
2. A first-night kill removes a player before they have said a word. It is random and a social cost: someone sits out the whole evening after two minutes.
3. Day 1 after a quiet night still has play. People get a "free" round to talk, probe and bluff, and newcomers learn the rhythm.

**→ Pick:** acquaintance night by default. In the app the mafia's role card already lists their teammates, so the night is short (see § 6). Settings option: «Вбивство в першу ніч» for large groups who want speed.

### 1.4 Day discussion

- **Casual:** free discussion with a total time limit. The Ukrainian Strateg set recommends **3 or 5 minutes depending on player count**; kokl.ua suggests 5–7 minutes.
- **Sport/club:** each player gets **1 minute** in seat order, ending with «Пас» / «Дякую». The first speaker moves one seat each day. Interrupting earns fouls. [FIIM 4.3, Magnum]
- Anyone may lie about their role. Commissar claims, counter-claims and "checks" are the core of day play. [RU wiki, Magnum: "closed mafia"]

**→ Pick:** free discussion with an optional timer. Auto length: 5–7 players 3 min, 8–12 players 5 min, 13–20 players 7 min, 21+ players 10 min. Manual override is available, matching Spy's timer model.

### 1.5 Nomination and voting

| Element | Common variants | Pick |
|---|---|---|
| Nomination | During discussion a player says "I nominate №…" and the host accepts it. Sport: one nominee per player per day [FIIM 4.4.2–4.4.3]. Questoria: the 3 most-nominated go to the vote. Strateg: the host simply calls every player's name. | Anyone may nominate during discussion. The host (or phone holder) adds nominees on screen in the order named. |
| Ballot | One open vote per living player, cast for one nominee. Hands raised as the host names each nominee (Strateg, KP home rules). Fist on the table (FIIM, KP tournament). Fingers (Magnum). | Raised hands, nominee by nominee. The phone shows the current nominee and the holder enters the count. |
| Abstaining | FIIM: a non-vote counts against the **last** nominee [4.4.8]. Magnum: abstaining is not allowed. Casual: usually allowed. | Allowed. An abstention counts for nobody. |
| Majority | Relative majority (most votes) in club and casual play. Absolute majority (> half) in Davidoff/Werewolf. | Most votes, with at least 1 vote. |
| Day 1 | FIIM: with only one nominee on day 1 there is no vote [4.4.10]. kokl.ua: day 1 has no vote. Most casual play votes on day 1. | Vote normally. "Nobody" is always possible. |
| One elimination per day | Strateg: "На голосуванні може бути вилучений лише один гравець". Davidoff allowed several votes per day. | One per day, except the optional "raise all" tie rule. |

### 1.6 Ties («нічия», club slang «попил» / «поділ голосів»)

| Source | Procedure |
|---|---|
| FIIM 4.4.12 | Tied players get **30 s** each, then a re-vote among them. If the tie repeats **with fewer candidates**, repeat. If it repeats **between the same candidates**, the judge asks "Who is in favour of all of them leaving?" (club «підйом» / «підняти всіх»). With a majority, all leave, each with a last word. Otherwise nobody leaves. Not asked when it would remove 3 of 9 players or everyone at the table. |
| Magnum club | Same as FIIM. |
| Strateg (UA) | 1 minute of extra discussion, then a re-vote between the tied players only. No rule for a second tie. |
| Lifehacker / Questoria | Each tied player gets a defence speech (30 s), then a re-vote. A second tie is not covered. |
| kokl.ua | A tie means nobody leaves. |
| Werewolf / Wikipedia | Lot or a "scapegoat" role. Plotkin recommends an odd number of players to avoid ties. |

**→ Pick:** 30 s defence for each tied player, then a re-vote among the tied. If the re-vote ties again, nobody leaves and night falls. This is the casual reading of "re-vote, then stop". Option «Підйом усіх» (off by default) adds the FIIM question "Хто за те, щоб гру залишили всі ці кандидати?": a strict majority removes them all, otherwise nobody leaves.

### 1.7 Last words («останнє слово», «остання хвилина»)

- FIIM: **every** eliminated player, killed or voted out, gets **1 minute** [4.4.13, 4.5.4].
- Strateg (UA): by default night victims leave **without** a last word. The optional rule «При доброму розумі» grants one to everyone.
- Lifehacker / Magnum: the night victim gets a last word.
- Questoria: only tied candidates speak (their defence).

**→ Pick:** a last word for everyone, **30 s**, on by default; a settings toggle turns it off. Among friends the last word is half the fun, and it gives the dead commissar a way to pass on checks. After that the dead are silent: no talking, hinting or gesturing (all sources).

### 1.8 What is revealed on death

| Variant | Sources | Effect |
|---|---|---|
| **Role revealed** | Strateg (default: "показати свої ролі"), Werewolf (Plotkin, Miller's Hollow), Lifehacker, Questoria | More information, faster learning, fewer arguments ("was he really the doctor?") |
| **Role hidden** («закрита мафія», Strateg optional rule «Заберу таємниці з собою») | FIIM (roles hidden until the end), Davidoff, Magnum | More bluffing and harder deduction. Better for experienced groups. |
| Team only | Seen in some online variants | Middle ground |

**→ Pick:** reveal the **full role** by default. Casual players need feedback to learn the game, and it keeps the dead commissar's claims honest. Option «Закрита гра»: roles stay hidden until the end screen, where all roles are always shown.

### 1.9 Win conditions and "equal numbers"

- **Town** wins when all mafia (and the Maniac, if in play) are gone. [all sources]
- **Mafia** wins when the mafia are **at least as many as everyone else alive**. FIIM 1.4 says the moment of elimination is the moment the vote result or the night kill is determined. Strateg checks "на початку дня". Wikipedia notes that 1 mafioso vs. 1 innocent is a standard mafia win in live play. Reason: once mafia ≥ the rest, the mafia can block or win every vote and keep killing at night, so the town cannot win.
- Some home groups play "until one side is completely dead" (Wikipedia, Lifehacker). It is easier to explain but drags. → Not picked.
- **Maniac** wins when he and **one** other survivor remain [Strateg]. The Magnum club disagrees: with only a mafioso and the Maniac left, the mafia wins because "mafia shoots first". **→ Pick:** the Ukrainian set's rule; the Maniac wins that 1-vs-1.
- **Draw:** if everyone dies the same night, nobody wins. Possible with a Maniac.

**→ Pick (precise, checked after every morning and every vote, in this order):**

Let *M* be the living mafia (including the Don and the Lawyer), *K* = 1 if the Maniac is alive (else 0), and *O* the other living players (town and neutrals except the Maniac).

1. *M* = 0 and *K* = 0 and *O* > 0 → **town wins**.
2. *K* = 1 and *M* + *O* ≤ 1 → **Maniac wins**.
3. *K* = 0 and *M* ≥ *O* and *M* > 0 → **mafia wins**. Note: with the Maniac alive the mafia must still deal with him, e.g. 2 mafia + Maniac + 1 civilian plays on.
4. *M* + *K* + *O* = 0 → **draw**.
5. Otherwise play on.

The Самогубець's win is personal and does not end the game (§ 3).

---

## 2. Number of mafia per player count

### 2.1 What the sources say

| Source | Rule |
|---|---|
| Davidoff (original, via UK/EN Wikipedia) | ~⅓ of players. Black cards: 6 players → 2, 8 → 3, 11 → 4, 16 → 5. Minimum 6. |
| FIIM (sport) | Exactly 10 players: 3 black (Don + 2 mafia) and 7 red (Sheriff + 6). |
| RU Wikipedia | M = ⌊N/k⌋: k ≈ 3–4 live, ≥ 4 online. Minimum 6. |
| Lifehacker (RU) | 3–6 → 1, 7–9 → 2, 10–11 → 3, 12+ → ⌈N/4⌉. Best at 8–11. |
| Questoria (UA) | "Мафія = загальна кількість / 4". Best at 8–11. |
| kokl.ua (UA) | 25–30 %. 10 → 3 mafia, 15 → 4 mafia. Best at 8–12. |
| Strateg 30525 (UA set) | 6–7 players: up to 3 criminals; 8–12: up to 4; 13–15: up to 5; 16–17: up to 7 (the criminal count includes the «Коханка»). "If you add the Maniac, he takes one of the villains' slots." More than one checking role only above 12 players. |
| Strateg 30974 (UA set) | 1–3 mafia, always 1 commissar and 1 doctor. 8–16 players (best at 10–16). |
| KP (RU) | Classic 10 = 2 mafia + Don + Sheriff + 6. Minimum 6, works for 7–25. |
| Plotkin (Werewolf) | 2 werewolves at 7–9, 3 at 17+. |
| Habr (maths) | With no special roles, equal chances come from mafia ∝ √N. The parity of N matters: with one mafioso, an odd total helps the mafia. |

### 2.2 Recommended table

The town here has a Doctor and a Commissar by default, so the casual ¼–⅓ band fits. The values follow Lifehacker's steps up to 11 and ⌈N/4⌉ from 12, which matches Questoria, kokl.ua and the Strateg upper limits.

| Players | Mafia (incl. Don) | Town + neutrals | Notes |
|---:|---:|---:|---|
| 5 | 1 | 4 | Minimum recommended. 1 mafia + Doctor + Commissar + 2 civilians. |
| 6 | 1 | 5 | Davidoff used 2, but with doctor + commissar 2 mafia at 6 snowball (2 v 2 after one wrong vote and one kill). |
| 7 | 2 | 5 | From here the Don makes sense. |
| 8 | 2 | 6 | |
| 9 | 2 | 7 | |
| 10 | 3 | 7 | The FIIM classic. For first-time groups 2 is fine (setting). |
| 11 | 3 | 8 | |
| 12 | 3 | 9 | |
| 13 | 4 | 9 | |
| 14 | 4 | 10 | |
| 15 | 4 | 11 | |
| 16 | 4 | 12 | |
| 17 | 5 | 12 | |
| 18 | 5 | 13 | |
| 19 | 5 | 14 | |
| 20 | 5 | 15 | |
| 21 | 6 | 15 | |
| 22 | 6 | 16 | |
| 23 | 6 | 17 | |
| 24 | 6 | 18 | |
| 25 | 7 | 18 | |
| 26 | 7 | 19 | |
| 27 | 7 | 20 | |
| 28 | 7 | 21 | |
| 29 | 8 | 21 | |
| 30 | 8 | 22 | |

Formula: `mafia(N) = N ≤ 6 ? 1 : N ≤ 9 ? 2 : N ≤ 11 ? 3 : ceil(N / 4)`. Allow manual ±1, clamped to 1 ≤ mafia ≤ ⌊(N−1)/2⌋.

**Rules for special roles:**

- **The Don is always one of the mafia**, never in addition [FIIM: "3 black cards, one of which is the Don"]. With only 1 mafioso the Don is pointless: allow the Don only when mafia ≥ 2, i.e. from 7 players.
- **The Maniac takes one mafia slot** [Strateg]: mafia = table − 1, minimum 1. So the Maniac needs ≥ 9 players (2 → 1 mafia + Maniac).
- **The Lawyer** (if ever offered) is one of the mafia. Needs ≥ 3 mafia.
- **Town specials:** keep at least half of the town as plain civilians. Strateg limits specials to 2 at 6–7 players and 3 at 8–15. With too many power roles, every night is "nobody died" and every claim is checkable.
- **Minimum players:** 5 in the app; sources say 6, Lifehacker 3. Below 6, show a hint («Краще від 6 гравців»). **Maximum:** 30. Above ~16, recommend host mode (§ 6), because the pass round gets long.

---

## 3. Roles

### 3.1 Role catalogue (what the sources say)

Names: the Ukrainian app name comes first, then common synonyms. **T** = town (мирні), **M** = mafia, **N** = neutral (plays alone).

| Role | Team | Ability (common form) | Common constraints and variants | Sources |
|---|---|---|---|---|
| **Мирний житель** (цивільний, червоний) | T | None. Discusses and votes. | | all |
| **Мафія** (мафіозі, чорний) | M | Each night the mafia jointly kill one player. | All must point at the same player, or it is a miss (FIIM 4.5.5, Strateg). They may shoot "into the air" (Strateg) or at a teammate (Strateg, FIIM). With the Don, the Don decides if they disagree (Lifehacker, Magnum). | FIIM, Strateg, Lifehacker |
| **Дон мафії** (дон, бос) | M | Mafia member. After the kill, wakes alone and checks one player: "Is this the Commissar/Sheriff?" Host nods or shakes. | One check per night (FIIM 4.5.8). Leads the mafia and breaks ties. To the commissar he shows as **mafia** (FIIM). kokl.ua has an odd "immune to the first check" variant. | FIIM, Lifehacker, Magnum, KP, kokl.ua |
| **Комісар** (шериф, детектив, комісар Каттані) | T | Each night checks one player and learns mafia / not mafia (thumb down / up). | One check per night (FIIM 10 s). Lifehacker: from night 2. Variant «стріляючий комісар» may kill instead (UK/RU wiki, KP home, mafiainc). | all |
| **Лікар** (доктор) | T | Each night heals one player. If that player was attacked, they survive. | **Not the same player two nights in a row** (Lifehacker, KP, Strateg ×2, mafiainc, Magnum, Wolfy). **Self-heal once per game** (Lifehacker, Strateg 30974, mafiainc, KP "at the players' discretion", catsmafia). Magnum allows unlimited self-heal. One heal stops any number of shots on that player (Strateg). Lifehacker says the Maniac's victim cannot be healed; most do not. | |
| **Путана** (коханка, любовниця, повія, красуня, краля, жінка-кішка) | **Disputed:** T (Lifehacker, Magnum, catsmafia), M (KP, you-event, Strateg «Коханка»), N (Strateg 30974 «Жінка-кішка») | Visits one player each night. Common effects in different mixes: (a) the client's night action is **blocked**; (b) the client is "**not at home**", so shots at them fail; (c) the client has an **alibi**: cannot be voted out the next day; (d) checks on the client fail or give a false answer. | Not the same client two nights in a row (Lifehacker, Strateg 30974, KP). Not herself (Magnum). **If the Putana is killed, her client dies too** (Lifehacker, Magnum). Lifehacker: acts from night 2. If she visits the Don, no kill that night (catsmafia). | Lifehacker, Magnum, KP, Strateg, mafiasyndicate |
| **Маніяк** (відступник, серійний вбивця) | N | Each night kills one player alone, anyone including mafia. | Wins alone. Commissar sees "not mafia" (Lifehacker; Magnum: while mafia live). Strateg: third gesture "maniac". Lifehacker: cannot be healed; Strateg: can be. Some home rules: kills required or optional (RU wiki). Strateg 30974 caps the Maniac's kills at the number of mafia roles (unusual). | Strateg, Lifehacker, Magnum, mafiasyndicate |
| **Самогубець** (самовбивця, дурень, джокер; EN Jester) | N | No night action. **Wins if voted out by the town.** | Loses if killed at night or alive at the end (casm1reo9, catsmafia). Werewolf/Town of Salem: the Jester's win is personal and the game goes on (EN wiki). | catsmafia, casm1reo9, EN wiki |
| **Купідон** (Амур) | T (then a civilian) | First night only: picks two lovers (may include himself). The lovers wake and see each other. **If one dies, the other dies at once** ("of grief"). | A lover may not vote against their partner (Miller's Hollow). Mixed-team lovers win together only as the last two (Miller's Hollow, Wolfy). | Werewolf rulebooks, Wolfy, EN wiki |
| **Охоронець** (тілоохоронець, самурай) | T | Each night guards one player. If that player is attacked, **the bodyguard dies instead**. | Variant: also kills the attacker (EN wiki, mymafia «Телохранитель»). Werewolf «Guard» only blocks the attack: not the same player twice in a row, may guard self (Wolfy). | catsmafia, mymafia, EN wiki |
| **Сержант** | T | Knows the commissar and sees his checks. **Becomes commissar when the commissar dies.** | Strateg's «Патрульний» copies the detective's power after his death but knows nothing before. | UK wiki, catsmafia, casm1reo9, Strateg |
| **Камікадзе** (мисливець; EN Hunter) | T | When eliminated (night or day), immediately takes one player of his choice with him. | casm1reo9: at night he takes the attacker, by day he chooses. Werewolf Hunter: "may choose not to". | RU wiki, mafiainc, casm1reo9, Werewolf |
| **Журналіст** | **Disputed:** T (catsmafia, KP neutral wording), M (casm1reo9) | Picks two players. The host says whether they are on the same side or opposite sides, without naming teams. | Not himself (catsmafia). | KP, catsmafia, mymafia |
| **Адвокат** | M | Picks a client each night. **If the commissar checks the client, the result is "not mafia".** KP variant: the client cannot be voted out (alibi). | catsmafia variant: picks without knowing who is mafia. casm1reo9: may protect himself from a vote once. | catsmafia, casm1reo9, KP |
| **Перевертень** (оборотень, двоокий) | N → M | KP: town until all mafia are exposed, then takes over. casm1reo9: becomes mafia if the mafia shoot him; becomes sergeant if the commissar shoots him. | Rules contradict each other. | KP, casm1reo9, you-event |
| **Безсмертний** | T | Listed in apps ("Мафия Ведущий", Mafia Moderator). Usual meaning: cannot die at night, only by vote. | No source defines it consistently. Nights with "nobody died" leak information. | App listings |
| **Детектив** | T | Strateg 30525: = commissar (thumbs). Strateg 30974: checks, and **kills** the target if it is a killer. | Duplicates the commissar. | Strateg |
| **Злодій** (вор) | M | Blocks a town player's ability for one night. | Mafia-side Putana. | UK wiki, mymafia |
| **Священик**, **Підривник** (бомба), **Мер**, **Лунатик**, **Дзеркало** | various | Bomb: mines 3–6 players, who die with it (mafiainc). Mayor: vote counts double (catsmafia). Sleepwalker: civilian who wakes with the mafia (KP). Mirror: immune to shots (KP). Priest: no reliable definition found. | Niche. | mafiainc, catsmafia, KP |

### 3.2 Recommended set for the app

| Tier | Roles | Min players | Why |
|---|---|---:|---|
| Mandatory | Мафія, Мирний житель | 5 | |
| **Default on** | **Лікар**, **Комісар** | 5 | The universal casual core in UA/RU home play. Together they keep the town alive in small games. |
| Optional | **Дон мафії** | 7 (mafia ≥ 2) | Most-known "extra". Gives the mafia a leader and a night role. |
| Optional | **Путана** | 8 | Very widely known; makes nights unpredictable. |
| Optional | **Маніяк** | 9 (takes a mafia slot) | Third side; well known. |
| Optional | **Самогубець** | 8 | Simple, funny, no night action. |
| Optional | **Купідон** | 7 | Drama among friends; acts only once. |
| Optional | **Охоронець** | 10 | Simple protector. |
| Optional | **Камікадзе** | 8 | No night action; dramatic. |
| Optional | **Сержант** | 12 | Strateg: second checker only above 12. |
| Optional | **Журналіст** | 12 | Second information role. |
| Catalogue only (not in v1) | Адвокат, Перевертень, Безсмертний, Детектив, Злодій | | Contradictory definitions or redundant. The Lawyer breaks the pass-round timing (§ 6.4). |

### 3.3 Picked mechanics (one consistent ruleset)

- **Мафія:** jointly choose one target per night, from night 2 (night 1 with the first-night-kill option). They may target anyone, including a teammate. If the choices differ and the **Don is alive, the Don's choice counts**. With no Don, a disagreement is a **miss** [FIIM, Strateg]. In the pass round, each mafioso sees what earlier teammates picked, so agreeing is easy.
- **Дон:** a mafia member who wakes with the mafia; his choice decides. Then he checks one player: "commissar or not". The Sergeant answers "not commissar" while the commissar lives and "commissar" after he takes over. To the commissar the Don shows as **mafia**.
- **Комісар:** from night 2, one check per night: **mafia / not mafia**. The Don and the Lawyer show as mafia. The Maniac and the Самогубець show as **not mafia** (the commissar looks for *the mafia*). The Putana does not block checks (see below).
- **Лікар:** from night 2, one heal per night. Not the same player on two consecutive nights. Self at most once per game. A heal stops every attack on that player that night: mafia, Maniac, and the bodyguard's redirect. It does **not** stop grief deaths (Cupid), the Kamikaze's pull or "died with the Putana's client".
- **Путана (town):** from night 2, visits one player (not herself, not the same one two nights in a row). The client:
  - is **not at home**: attacks aimed at the client fail;
  - is **blocked**: a doctor client heals nobody, a bodyguard client guards nobody, a Maniac client kills nobody. If the client is a mafioso, **the mafia miss this night**. If the client is the Don, the Don's check also fails;
  - gets an **alibi** for the next day's vote: cannot be voted out. The alibi is revealed only if the client is nominated, so no info is volunteered;
  - **dies if the Putana is killed** that night (he was at her place), unless the doctor healed the Putana (both live).
  - Checks are **not** blocked. Information roles get their answer at once, which keeps the pass round simple; see § 6.4.
- **Маніяк:** from night 2, kills one player per night. Doctor and Putana rules apply as for any attack. Wins as in § 1.9.
- **Самогубець:** no night action. If voted out, the app announces his **personal win** and the game continues (Town of Salem style). Option «Перемога самогубця завершує гру» ends the game, with a warning that it can end a game on day 1. If killed at night, he simply loses.
- **Купідон:** night 1 only. Picks two different players (he may include himself). Lovers keep their own teams and goals. If one dies by any cause, the other dies immediately; the doctor cannot prevent this. A lover may not vote against the partner. Voting is by raised hands, so this is a **rule on the rules screen**, not something the app enforces. Mixed-team lovers get no special win in v1 (simpler); the rules screen says "each keeps their own goal".
- **Охоронець:** from night 2, guards one player (not himself, not the same player two nights in a row). If the guarded player is attacked, the attack hits the bodyguard instead. If the doctor healed the bodyguard, both survive.
- **Сержант:** night 1 wakes with the commissar (they meet). Each later night wakes with him and sees the check. When the commissar dies, the sergeant becomes commissar from the next night.
- **Камікадзе:** when eliminated at night or by vote, chooses one living player, who is eliminated too. This is not preventable. In "closed" games this reveals the Kamikaze (accepted).
- **Журналіст:** from night 2, picks two other players. Result: «одна команда» (both mafia or both not mafia) or «різні команди». Neutrals count as "not mafia".

### 3.4 Role texts in Ukrainian

*Short* is the one line on the role card; *full* is for the rules screen and the role info sheet.

**Мирний житель**
- Short: «Знайди мафію і вижени її голосуванням.»
- Full: «Ти граєш за місто. Уночі спиш, удень обговорюєш і голосуєш. Нічних дій не маєш, але саме голоси мирних вирішують, хто залишить гру. Ти перемагаєш, коли в місті не залишиться жодного мафіозі (і маніяка, якщо він є) — навіть якщо сам до цього не доживеш.»

**Мафія**
- Short: «Уночі разом зі спільниками обираєте жертву. Удень удаєте мирних.»
- Full: «Ти граєш за мафію. Своїх спільників ти знаєш — їхні імена на твоїй картці. Щоночі, починаючи з другої, мафія разом обирає одного гравця, якого вбиває. Якщо ви обрали різних, вирішує дон; без дона постріл іде мимо. Удень бреши, захищай своїх і відводь підозру. Мафія перемагає, щойно її стає не менше, ніж усіх інших живих гравців (і маніяка вже немає).»

**Дон мафії**
- Short: «Голова мафії. Твоє слово в мафії останнє, а вночі ти шукаєш комісара.»
- Full: «Ти — мафіозі і прокидаєшся разом з мафією. Якщо спільники не дійшли згоди, жертву обираєш ти. Потім прокидаєшся сам і перевіряєш одного гравця: ведучий кивне, якщо це комісар, і похитає головою, якщо ні. Для перевірки комісара ти — мафія. Перемагаєш разом з мафією.»

**Комісар**
- Short: «Щоночі перевіряєш одного гравця: мафія він чи ні.»
- Full: «Ти граєш за місто. Щоночі, починаючи з другої, обираєш одного гравця й дізнаєшся, чи він мафія: великий палець угору — не мафія, донизу — мафія. Дон теж мафія. Маніяк і самогубець — «не мафія». Удень можеш розповісти про перевірки або мовчати: мафія полює саме на тебе, а хтось із мафії може назватися комісаром.»

**Лікар**
- Short: «Щоночі рятуєш одного гравця від смерті.»
- Full: «Ти граєш за місто. Щоночі, починаючи з другої, обираєш, кого лікувати. Якщо цього гравця цієї ночі намагалися вбити — мафія чи маніяк, — він виживе. Кого обрала мафія, ти не знаєш — лише здогадуєшся. Одного й того самого гравця не можна лікувати дві ночі поспіль. Себе — лише раз за гру.»

**Путана**
- Short: «Щоночі йдеш до когось у гості: він не вдома, його дія зірвана, а вдень у нього алібі.»
- Full: «Ти граєш за місто. Щоночі, починаючи з другої, обираєш одного гравця — не себе й не того самого дві ночі поспіль. Цієї ночі твій гість не вдома: напад на нього не вдасться. Його нічна дія зривається; якщо це мафіозі — мафія цієї ночі не стріляє. Наступного дня в нього алібі: його не можна вигнати голосуванням. Але якщо цієї ночі вб’ють тебе, загине й твій гість.»

**Маніяк**
- Short: «Граєш сам за себе. Щоночі вбиваєш одного гравця.»
- Full: «Ти не з мафією і не з містом. Щоночі, починаючи з другої, обираєш жертву — будь-кого, зокрема мафіозі. Лікар може її врятувати. Для комісара ти — «не мафія». Ти перемагаєш, коли в живих залишаєшся ти й щонайбільше ще один гравець.»

**Самогубець**
- Short: «Твоя мета — щоб місто вигнало тебе голосуванням.»
- Full: «Ти граєш сам за себе й уночі спиш. Удень поводься так, щоб тебе запідозрили, але не надто явно. Якщо місто вижене тебе голосуванням — це твоя особиста перемога, а гра для решти триває. Якщо тебе вб’ють уночі або ти доживеш до кінця — ти програв. Для комісара ти — «не мафія».»

**Купідон**
- Short: «У першу ніч закохуєш двох гравців: гине один — гине й другий.»
- Full: «Ти граєш за місто. Лише в першу ніч обираєш двох гравців — можна й себе. Закохані дізнаються одне про одного. Якщо один із них вибуває — уночі чи на голосуванні, — другий одразу йде слідом, і лікар цього не скасує. Закохані залишаються у своїх командах і з тими самими цілями, але голосувати проти коханої людини не можна. Далі ти граєш як мирний житель.»

**Охоронець**
- Short: «Щоночі охороняєш одного гравця й гинеш замість нього, якщо треба.»
- Full: «Ти граєш за місто. Щоночі, починаючи з другої, обираєш одного гравця — не себе й не того самого дві ночі поспіль. Якщо на нього нападуть, удар дістанеться тобі: ти загинеш, а він виживе. Якщо цієї ночі лікар лікує тебе, виживете обидва.»

**Сержант**
- Short: «Помічник комісара: бачиш його перевірки, а після його смерті стаєш комісаром.»
- Full: «Ти граєш за місто. У першу ніч ти знайомишся з комісаром, а далі прокидаєшся разом з ним і бачиш, кого він перевірив і що дізнався. Якщо комісар вибуває, з наступної ночі ти перевіряєш сам. Не видавай комісара — разом ви сильніші.»

**Камікадзе**
- Short: «Коли вибуваєш, забираєш когось із собою.»
- Full: «Ти граєш за місто й уночі спиш. Щойно ти вибуваєш — уночі чи на голосуванні, — одразу обираєш будь-кого з живих, і він вибуває разом з тобою. Лікар його не врятує. Цілься в мафію.»

**Журналіст**
- Short: «Щоночі порівнюєш двох гравців: одна в них команда чи різні.»
- Full: «Ти граєш за місто. Щоночі, починаючи з другої, обираєш двох інших гравців. Ведучий покаже, чи вони в одній команді (обидва мафія або обидва не мафія), чи в різних. Маніяк і самогубець — «не мафія». Хто саме з них хто, ти не дізнаєшся.»

*Catalogue only (if ever needed):*

**Адвокат**
- Short: «Мафіозі. Щоночі обираєш клієнта — комісар побачить його чистим.»
- Full: «Ти граєш за мафію, знаєш спільників і стріляєш разом з ними. Окремо щоночі обираєш клієнта — не того самого дві ночі поспіль. Якщо цієї ночі комісар перевірить клієнта, побачить «не мафія».»

### 3.5 Terminology notes

- **Комісар vs. Шериф.** Sport uses «Шериф»; casual UA/RU play mostly says «Комісар» (also «комісар Каттані», from the TV series «Спрут»). → Use «Комісар», mention «шериф» on the rules screen.
- **Лікар vs. Доктор.** Ukrainian sources say «Лікар» (Strateg ×2, pidval). → «Лікар».
- **Путана.** The most recognised name. The Ukrainian Strateg set says «Коханка», another set says «Жінка-кішка», pidval says «Повія». If a softer card name is ever wanted (family or teen groups), «Коханка» or «Красуня» are the accepted synonyms. Do not use «Повія» (cruder).
- **"Killed" vs. "leaves".** Use «вбито / загинув» for night deaths (genre convention) and «залишає гру» for votes. Avoid «страчено», «повішено» and «на шибеницю» (gore, and Questoria-style slang).

---

## 4. Night order and conflict resolution

### 4.1 Wake order in the sources

- Strateg 30525 (UA): **Лікар → Мафія → Маніяк → Коханка → Детектив → Патрульний** (Патрульний only after the detective dies).
- Lifehacker: **Путана → Мафія → Дон → Комісар & Доктор → (Шериф) → Маніяк** (the Putana first so her block applies).
- FIIM: **Мафія → Дон → Шериф**.
- pidval: **мафія, дон, шериф, лікар, маніяк, повія**.
- Werewolf (Miller's Hollow): first night **Thief → Cupid → Lovers**, then every night **Seer → Werewolves → Witch**.

### 4.2 Recommended wake order (host mode; also the resolution order in pass mode)

**Night 1 (acquaintance):**
1. Купідон (chooses), then the lovers wake and recognise each other.
2. Мафія (meet; the Don is marked on their cards).
3. Комісар + Сержант (meet), only if the Sergeant is in play.
4. Morning.

With the first-night-kill option, night 1 is a normal night plus steps 1–3 first.

**Night 2 onward:**
1. **Путана**: her block must exist before anything else resolves.
2. **Мафія**, with the Don's decision.
3. **Дон** (check).
4. **Маніяк**.
5. **Лікар**.
6. **Охоронець**.
7. **Комісар**, with the Sergeant awake too.
8. **Журналіст**.

All roles dealt at the start are **called every night, even when dead or blocked**, with the same timing (§ 6.3). The Ukrainian set says not to call eliminated roles. That is fine with a human host who knows who is dead, but with revealed roles a skipped call tells nothing new, and with hidden roles it leaks. → Always call (setting off by default: «Не викликати вибулі ролі»).

### 4.3 Resolution (computed at dawn, in this order)

```
input: choices made this night; state (alive, doctor's last target, self-heal used, etc.)

1. Blocks
   client := putana.target (if Putana alive and acted)
   if client is mafia (incl. Don):   mafia.target := none          # mafia miss
   if client is Don:                 don.check := void
   if client is Maniac:              maniac.target := none
   if client is Doctor:              doctor.target := none
   if client is Bodyguard:           bodyguard.target := none
   (Commissar, Sergeant, Journalist checks are NOT blocked; they were answered live)

2. Attacks
   attacks := [ (mafia.target, "mafia"), (maniac.target, "maniac") ]  minus nones

3. Not at home
   remove every attack whose target == client

4. Bodyguard redirect
   for each attack on bodyguard.target: retarget it to the Bodyguard

5. Doctor
   remove every attack whose target == doctor.target

6. Primary deaths := distinct targets of remaining attacks

7. Cascades (repeat until stable; none of these can be healed)
   - Putana in deaths and client alive and client != doctor.target  → client dies
   - a Lover dies                                                   → the other Lover dies
   - Kamikaze dies → in the morning he picks one living player      → that player dies
     (Kamikaze chain may trigger Lovers etc.; at most one pick per Kamikaze)

8. Morning announcement: all deaths together (names on screen), reveals, last words
9. Win check (§ 1.9)
```

Day-side rules: **alibi.** The Putana's client cannot be eliminated the next day. If nominated, the app shows «алібі» and skips the vote on him. **Day cascades:** if a voted-out player is a Lover, the partner leaves too; if a Kamikaze, he picks one; if the Самогубець, announce his personal win. Then the win check.

### 4.4 Edge cases explained

| Situation | Result |
|---|---|
| Doctor heals the mafia's target | Nobody dies. Morning: «Цієї ночі ніхто не загинув» (it does not say why). |
| Mafia and Maniac shoot the same player, doctor heals him | He survives: one heal stops all attacks (Strateg). |
| Mafia and Maniac shoot different players, doctor heals one | The other dies. |
| Putana visits the doctor | No heal tonight. The doctor is not told. |
| Putana visits the mafia's target | Target not at home and survives. He also has an alibi tomorrow. |
| Mafia shoot the Putana | The Putana dies and so does her client, unless the doctor healed the Putana (both live). A heal on the client saves only the client. |
| Putana visits a mafioso | The mafia miss tonight, and that mafioso has an alibi tomorrow. That is the price of the block. |
| Putana visits the Maniac | No Maniac kill tonight. |
| Bodyguard guards the mafia's target | The Bodyguard dies, the target lives. If the doctor healed the Bodyguard, both live. If the doctor healed the target, the attack was redirected anyway, so the Bodyguard dies. Order: redirect first, then heal. |
| Commissar checks the Don | Mafia. |
| Commissar checks the Maniac or Самогубець | Not mafia. |
| Doctor's target same as last night | Not allowed. The app does not offer that player. |
| Doctor already self-healed | Self not offered. |
| A lover is killed | The partner dies too, at once, and it cannot be healed. |
| Mafia shoot their own member | Allowed (Strateg, FIIM). He dies. |
| Mafia disagree, no Don | Miss. |
| Everyone dies (e.g. last civilian and last mafioso in the same night with a Maniac kill) | Draw, or Maniac wins if he is alive (§ 1.9). |

---

## 5. The host's script (voice lines)

### 5.1 Traditional phrases found in the sources

- «Настає ніч. Місто засинає.» / «Настає тиха (перша) ніч. Місто засинає. Прокидаються злочинці.» / «Настає день. Місто прокидається.» [Strateg, UA]
- «Мафія прокидається» [Questoria, UA]; «Город засыпает, просыпается мафия» [Lifehacker]; «Мафия выходит на охоту», «Мафия удаляется», «Просыпается Дон и ищет Шерифа», «Дон засыпает», «Просыпается Шериф» [FIIM]; «Прошлой ночью был убит игрок…» [KP]; «Принято», «Стоп», «Спасибо» [FIIM].

### 5.2 Principles for the phone narrator

- **No player names in audio.** Names appear on screen; audio says "подивіться на екран". This works for any names and needs no TTS.
- **Role calls are spoken only in host mode.** In the pass round they would reveal who holds the phone (§ 6). The pass round uses only the phase, day, vote and win lines.
- **Every role line has a fixed length,** and every phase runs a fixed time plus jitter, whether the role is alive or not (§ 6.3).
- **Vocatives:** Лікарю, Комісаре, Доне, Путано, Маніяче, Купідоне, Охоронцю, Сержанте, Журналісте, Камікадзе (indeclinable).
- **Tone:** dry and calm, like a noir narrator. No jokes and no music.

### 5.3 Complete line list

IDs are stable (`area.event`). Lines marked **H** are used only in host mode, **P** only in the pass round, **B** in both.

**Night: framing**

| ID | Mode | Text |
|---|---|---|
| `night.first.start` | B | «Настає перша ніч — ніч знайомства. Місто засинає.» |
| `night.start` | B | «Настає ніч. Місто засинає.» |
| `night.closeEyes` | H | «Усі заплющують очі.» |
| `night.pass.start` | P | «Передавайте телефон по колу. Кожен робить свій хід — таємно.» |
| `night.pass.done` | P | «Усі зробили свій хід.» |
| `day.start` | B | «Настає ранок. Місто прокидається.» |

**Night: roles (host mode)**

| ID | Text |
|---|---|
| `mafia.meet` | «Прокидається мафія. Познайомтеся — мовчки.» |
| `mafia.wake` | «Прокидається мафія.» |
| `mafia.choose` | «Мафія обирає жертву.» |
| `mafia.sleep` | «Мафія засинає.» |
| `don.wake` | «Прокидається дон мафії.» |
| `don.choose` | «Доне, шукай комісара. Кого перевіряєш?» |
| `don.sleep` | «Дон засинає.» |
| `commissar.wake` | «Прокидається комісар.» |
| `commissar.choose` | «Комісаре, кого перевіряєш?» |
| `commissar.sleep` | «Комісар засинає.» |
| `sergeant.meet` | «Прокидаються комісар і сержант. Познайомтеся.» |
| `commissarSergeant.wake` | «Прокидаються комісар і сержант.» |
| `commissarSergeant.sleep` | «Комісар і сержант засинають.» |
| `doctor.wake` | «Прокидається лікар.» |
| `doctor.choose` | «Лікарю, кого лікуєш?» |
| `doctor.sleep` | «Лікар засинає.» |
| `putana.wake` | «Прокидається путана.» |
| `putana.choose` | «Путано, до кого йдеш цієї ночі?» |
| `putana.sleep` | «Путана засинає.» |
| `maniac.wake` | «Прокидається маніяк.» |
| `maniac.choose` | «Маніяче, хто твоя жертва?» |
| `maniac.sleep` | «Маніяк засинає.» |
| `bodyguard.wake` | «Прокидається охоронець.» |
| `bodyguard.choose` | «Охоронцю, кого охороняєш?» |
| `bodyguard.sleep` | «Охоронець засинає.» |
| `journalist.wake` | «Прокидається журналіст.» |
| `journalist.choose` | «Журналісте, яких двох гравців порівнюєш?» |
| `journalist.sleep` | «Журналіст засинає.» |
| `cupid.wake` | «Прокидається Купідон.» |
| `cupid.choose` | «Купідоне, обери двох закоханих.» |
| `cupid.sleep` | «Купідон засинає.» |
| `lovers.wake` | «Ведучий торкнеться закоханих. Закохані, розплющте очі й подивіться одне на одного.» |
| `lovers.sleep` | «Закохані засинають.» |

**Morning**

| ID | Mode | Text |
|---|---|---|
| `morning.dead.one` | B | «Цієї ночі місто втратило одного з жителів. Подивіться на екран.» |
| `morning.dead.many` | B | «Цієї ночі загинуло кілька жителів. Подивіться на екран.» |
| `morning.dead.none` | B | «Цієї ночі ніхто не загинув.» |
| `morning.lovers` | B | «Закохані не можуть одне без одного — друга половинка теж залишає гру.» |
| `kamikaze.trigger` | B | «Камікадзе не йде сам. Камікадзе, обери, кого забираєш із собою.» |
| `reveal.role` | B | «Роль гравця — на екрані.» |
| `reveal.hidden` | B | «Роль гравця залишається таємницею.» |
| `lastWord.start` | B | «Останнє слово.» |
| `lastWord.end` | B | «Дякуємо. Гравець залишає гру.» |

**Day and timer**

| ID | Mode | Text |
|---|---|---|
| `discussion.start` | B | «Починаємо обговорення.» |
| `timer.oneMinute` | B | «Залишилася одна хвилина.» |
| `timer.tenSeconds` | B | «Десять секунд.» |
| `timer.end` | B | «Час вийшов.» |

**Vote**

| ID | Mode | Text |
|---|---|---|
| `vote.nominate` | B | «Висувайте кандидатів на голосування.» |
| `vote.none.nominees` | B | «Кандидатів немає. Сьогодні ніхто не залишає гру.» |
| `vote.start` | B | «Голосуємо. У кожного один голос. Піднімайте руку, коли на екрані ваш кандидат.» |
| `vote.candidate` | B | «Хто за цього кандидата?» |
| `vote.alibi` | B | «У цього гравця алібі. Сьогодні його не можна вигнати.» |
| `vote.tie` | B | «Голоси розділилися порівну.» |
| `vote.defense` | B | «Кожен із цих кандидатів має тридцять секунд на виправдання.» |
| `vote.revote` | B | «Переголосовуємо.» |
| `vote.allOut` | B | «Хто за те, щоб гру залишили всі ці кандидати?» |
| `vote.out.one` | B | «Місто ухвалило рішення. Гравець залишає гру.» |
| `vote.out.many` | B | «Місто ухвалило рішення. Ці гравці залишають гру.» |
| `vote.out.none` | B | «Сьогодні ніхто не залишає гру.» |
| `night.soon` | B | «Наближається ніч.» |

**End**

| ID | Mode | Text |
|---|---|---|
| `win.suicide` | B | «Самогубець домігся свого — це його особиста перемога. Гра триває.» |
| `win.town` | B | «Мафію знешкоджено. Перемогли мирні жителі!» |
| `win.mafia` | B | «Мафія захопила місто. Перемогла мафія!» |
| `win.maniac` | B | «Місто спорожніло. Переміг маніяк!» |
| `win.draw` | B | «У місті не залишилося нікого. Нічия.» |
| `end.roles` | B | «Гру завершено. Усі ролі — на екрані.» |

That is **71 lines**. Catalogue-only roles would add `lawyer.wake` «Прокидається адвокат.», `lawyer.choose` «Адвокате, кого береш під захист?» and `lawyer.sleep` «Адвокат засинає.». Record each line twice if possible (two takes) to avoid an identical-sounding loop, and keep the wake/choose/sleep lines of all roles close in length (±0.3 s) so that the audio length itself does not identify a role.

---

## 6. Adapting for friends at home (no host, masks or music)

### 6.1 The problem

Classic Mafia needs a **non-playing host** who sees every night action, and **cover** (masks, music, a strict "night pose") so nobody can hear who woke. At home among friends there is no spare person and no masks. People peek, giggle, and chairs creak. The phone has to replace both the host's eyes and the cover.

### 6.2 Options compared

| Option | How it works | Secrecy | Practicality | Verdict |
|---|---|---|---|---|
| **A. Narrator only** | The phone only paces the night with voice and timers. Woken roles point at each other; nobody records anything. | Low: no one sees the mafia's choice, so somebody still has to be the host. | Only works *with* a human host. | Becomes mode C. |
| **B. Phone in the middle** | Eyes closed; the called role opens their eyes, reaches to the phone in the middle and taps. | Poor: arm movement, reaching across, screen glow, taps and haptics are heard. Several mafiosi reach at once. Cannot work on a sofa or in a big circle. | Poor beyond ~8 players. | **Rejected.** |
| **C. Host mode** («Ведучий») | A non-playing person holds the phone. The phone speaks every call (§ 5) with fixed timing; the host sees who wakes and taps their choices; results show on screen for the host to gesture (thumb up/down, nod). The phone tracks state, timers, votes, win checks. | **High**, the same as classic play. Equal-length calls hide dead roles. | Needs one person to sit out; fast (≈2–3 min per night regardless of N). The best for 16–30 players. | **Offer** («Є ведучий»). |
| **D. Phone around the table** («Телефон по колу», "everyone taps") | Night: the phone travels around the circle. Each living player takes it in turn, opens their screen with a hold (deal-flow v2), makes their role's choice, or a **cover choice** if they have no action, and passes it on. Nobody closes their eyes; the others just don't watch the screen. No role audio. | **High against tells:** everyone touches the phone every night for a similar time, with an identical-looking list-of-names screen, so "who acted" is invisible. Risks: shoulder-surfing (mitigated by the hold-to-open and the dark screen), and a face reacting to a result. | No spare person; works anywhere (sofa, kitchen). Slower as N grows: ≈ 10 s per player → 10 players ≈ 1.7 min, 20 ≈ 3.5 min, 30 ≈ 5 min per night. | **Default.** |
| **E. Hybrid** | Pass round for roles, plus a human who just reads the tally. | Adds nothing over D. | | Rejected. |

**→ Recommendation:** default **D, phone around the table**, because it fits the app's promise (one phone, no extra person, fastest start) and the deal-flow secrecy model the app already has. Offer **C, host mode** as a toggle at the setup screen («Є ведучий, який не грає»). Suggest it when N ≥ 16, or for groups who want the classic eyes-closed atmosphere with the voice. **Mode B is not offered.**

### 6.3 Timing so silence does not reveal roles

**Host mode (C):**

- Each role phase = wake line → **action window** → sleep line. Windows: mafia **20 s** (first-night meeting 30 s; FIIM gives 60 s, but with names already on the cards 30 s is plenty). Don, commissar(+sergeant), doctor, Putana, Maniac, bodyguard and journalist **12 s** each (FIIM gives checks 10 s); Cupid 15 s; lovers 8 s.
- **The host's tap does not shorten the window.** The next call starts only when the window ends. A "+5 s" button exists for slow players, and its extra time is then also added to the next phase, so a single long phase does not stand out.
- **Jitter:** +0–3 s random per phase, so identical lengths are not a "metronome" that people count against.
- **Dead or absent-this-night roles are still called,** with the same window and the same jitter. FIIM likewise counts eliminated seat numbers during the mafia's shot.
- A soft, constant room tone or low "tick" during windows is optional. It masks rustling, like the music clubs use, while keeping "no music".
- Night total with 6 roles ≈ 6 × (2 + 12 + 1.5 + 1.5) ≈ **1.7 min**, independent of N.

**Phone around the table (D):**

- **Every turn has the same minimum length:** the pass button unlocks no earlier than **6 s** after the screen opens, for every living player and every role, civilians included. Eliminated players are skipped; everyone already knows they are out.
- **The cover choice for players with no action:** a list of names with the prompt «Кого ти підозрюєш?» (pick one) is the same layout and the same tap as the mafia's or doctor's list. The answer is **never shown** to anyone. It would leak mafia votes. Tells come from layouts that differ, so every night screen is "pick one name, then pass".
- **Results** (commissar, Don, journalist) appear on the same screen after the pick, with the same delay for everyone. Civilians see a neutral line like «Прийнято». Everyone's screen goes "pick → short pause → line of text → pass".
- **Start of each round rotates** one seat each night (like FIIM speaking order), so the same mafioso isn't always first to choose.
- **Mafia consensus in D:** each mafioso sees teammates' picks made earlier this night («Спільники обрали: …»). The final target follows § 3.3: the Don decides if he picked, else a disagreement is a miss. Mafiosi coordinate during the day by glances, as in real play.
- **Screen safety:** reuse deal-flow v2: hold to open, the role card stays until «Передати», a fresh press is needed for pass, there is a 450 ms hand-over guard, the screen hides on blur, FLAG_SECURE is set, and the night screen is dark with no colour coding by role (no red for mafia!). The night screen of every role uses the same colours and the same orange accent.
- **No vibration or sound** on choices in D. Silence is the cover.

### 6.4 Details specific to pass mode

- **First night.** The mafia card lists teammates and marks the Don; the sergeant's card names the commissar. So without Cupid or the first-night-kill option, there is **no first-night pass at all**: after the deal, Day 1 starts. This keeps the fastest possible start. With Cupid, a night-1 pass runs: Cupid picks; lovers learn it on their **next** private screen, which is still night 1 if they come later in the order, otherwise night 2. They are linked from the moment of choice.
- **Order-dependent roles.** Checks are answered live during the pass, so anything that should change a check (the Lawyer's disguise, the Putana blocking a check) would depend on seat order. That is why § 3.3 lets the Putana block only dawn-resolved actions, and why the Lawyer is catalogue-only.
- **Kamikaze in the morning:** the phone goes to the Kamikaze (already revealed as dead) to pick on screen.
- **Votes** are by raised hands; the phone holder enters the result. The app never decides who the town "should" vote for.

### 6.5 What the app does and does not decide

In keeping with the product rule "the app never judges the game": the app **resolves night actions** (it is the host) and **applies the rules** (alibi, lovers, win checks). It does **not** judge discussion, count fouls, police peeking or decide votes. Humans raise hands and the holder enters what the room decided.

---

## 7. Common rule confusions and how the rules screen should explain them

| Confusion | Rules-screen answer (concise) |
|---|---|
| "The mafia have to kill everyone to win" | «Мафія перемагає, щойно її стає стільки ж, скільки всіх інших. Далі місто вже не може перемогти голосуванням.» |
| "The doctor knows who was attacked" | «Лікар не знає, кого обрала мафія, — він здогадується.» |
| "The doctor can save himself every night" / "the same person every night" | «Себе — один раз за гру. Ту саму людину — не дві ночі поспіль.» |
| "The commissar learns the exact role" | «Комісар дізнається лише одне: мафія чи ні. Дон — мафія. Маніяк і самогубець — ні.» |
| "The Don is an extra player on top of the mafia" | «Дон — один із мафії, а не додатковий гравець.» |
| "Dead players can still help" | «Після останнього слова вибулий мовчить: жодних підказок, жестів і реакцій.» |
| "I can show my screen to prove I'm the commissar" | «Показувати свій екран не можна. Говорити можна що завгодно — і брехати теж.» |
| "Nobody died, so the doctor saved someone" | «"Ніхто не загинув" може мати кілька причин — лікар, охоронець, путана або промах мафії.» |
| "A tie means both leave" / "we vote forever" | «Нічия: кожен кандидат виправдовується 30 секунд, потім переголосування. Знову нічия — сьогодні ніхто не йде.» |
| "On the first night the mafia kill someone" | «Перша ніч — ніч знайомства: ніхто не гине.» |
| "The Putana is on the mafia's side" | «У цій грі путана грає за місто.» (Sources differ; say it once, plainly.) |
| "If the Putana visits me, I'm safe from everything" | «Гість путани не вдома: напад на нього не вдасться. Але якщо вб’ють саму путану — гине і її гість.» |
| "Lovers must be on the same team" | «Закохані можуть бути з різних команд. Кожен грає за свою, але голосувати проти коханої людини не можна.» |
| "The Maniac is mafia" | «Маніяк — сам за себе: він ворог і мафії, і міста.» |
| "The Suicide ends the game when voted out" | «Самогубець, якого вигнали, перемагає сам — гра для решти триває.» |
| "When does the game end?" | Show the § 1.9 rules in three short lines (town / mafia / maniac). |
| "Can we vote nobody?" | «Так: якщо кандидатів немає або ніхто не набрав голосів.» |
| "Can the mafia shoot one of their own?" | «Так. Іноді це найкращий блеф.» |

**Rules-screen structure:** (1) «Як грати» in 6 short steps (deal, night, morning, discussion, vote, win); (2) «Ролі» as a list of the short lines, each expandable to the full text; (3) «Спірні моменти», the table above; (4) «Варіанти», the settings explained: first-night kill, closed game, raise-all, no last word, Suicide ends the game. No marketing copy, and everything goes through `t()`.

---

## 8. Open questions for the concept

1. Mixed-team lovers: special shared win (Werewolf) or not (picked: not)?
2. Should the cover question «Кого ти підозрюєш?» ever produce a public "town suspicion" summary? Picked: no, because it leaks mafia votes. Maybe an end-of-game stat, since roles are revealed then anyway.
3. Host mode: allow the host to be a *dead player* who takes over? Classic clubs don't. This could be a later option.
4. Voice: one narrator voice (male or female) or two? Record per line at the same loudness, ≤ 3 s each, 44.1 kHz mono Opus.

---

## 9. Sources

**Encyclopedic**
- Mafia (party game), English Wikipedia: https://en.wikipedia.org/wiki/Mafia_(party_game)
- Мафія (гра), Ukrainian Wikipedia: https://uk.wikipedia.org/wiki/Мафія_(гра)
- Мафия (игра), Russian Wikipedia: https://ru.wikipedia.org/wiki/Мафия_(игра)
- The Werewolves of Millers Hollow, English Wikipedia: https://en.wikipedia.org/wiki/The_Werewolves_of_Millers_Hollow

**Sport mafia (FIIM style)**
- «Официальные правила игры «Мафия»», edition of 1 February 2026 (Google Docs, links to the FIIM rules committee): https://docs.google.com/document/d/1D1GgNHUNLCoMUeNki_cgNYIphCErAi6dlYjGSV8D_eA
- FIIM, Federation of International Intellectual Mafia: https://fiim.world/news/220?lang=en
- FIIM rules committee comments: https://teletype.in/@skfiim/game-over

**Ukrainian rule booklets and guides**
- Strateg, «Мафія» rules (UA set with Лікар, Коханка, Маніяк, Детектив, Патрульний): https://strateg.ua/image/instructions/30525-ua.pdf
- Strateg, «Мафія» instruction (UA set with Комісар, Лікар, Жінка-кішка, Маніяк, Детектив): https://strateg.ua/image/instructions/30974-ua.pdf
- Questoria Kharkiv, «Гра «Мафія» — як грати»: https://kharkiv.questoria.com.ua/game-mafia
- Kokl.ua, «Як грати в мафію: детальний гайд»: https://kokl.ua/yak-graty-v-mafiyu-detalnyj-gajd-z-pravylamy-rolyamy-ta-hytroshhamy/
- Pidval Games, «Мафія» (online, UA): https://pidval-bgames.com.ua/mafia

**Russian-language guides and club rules**
- Lifehacker, «Как играть в «Мафию»»: https://lifehacker.ru/kak-igrat-v-mafiyu/
- Komsomolskaya Pravda, «Как играть в Мафию»: https://www.kp.ru/family/hobbi/kak-igrat-v-mafiju/
- Magnum club rules (Teletype): https://teletype.in/@radik_business/-L6CaHa361o
- cat's mafia, roles guide: https://teletype.in/@catsmafia/guide
- cat's mafia, tournament modes (Самоубийца, Камикадзе): https://teletype.in/@catsmafia/tournaments
- Roles list (Teletype, Самоубийца, Камикадзе, Сержант, Адвокат, Оборотень): https://teletype.in/@casm1reo9/CTcXQW_o_89
- MyMafia, «Игровые роли»: https://www.mymafia.net/texts/roles.html
- Mafia Inc., «Все роли в мафии»: https://mafiainc.ru/blog/roli-v-mafii
- Mafia Syndicate, «Роли в игре мафия»: https://www.mafiasyndicate.ru/pravila-igry-v-mafiyu/roli-v-igre-mafiya
- You-Event, «Роли в игре Мафия и их значение»: https://www.you-event.ru/blog/roli-v-igre-mafiya-i-ikh-znachenie/
- Habr, a mathematical model of Mafia balance: https://habr.com/en/companies/first/articles/764340

**Werewolf**
- Ultra Board Games, The Werewolves of Miller's Hollow rules (night order, Cupid, narrator phrases): https://ultraboardgames.com/the-werewolves-of-millers-hollow/game-rules.php
- Wolfy, detailed overview of roles (Cupid, Guard, Witch, Hunter): https://help.wolfy.net/en/article/detailed-overview-of-roles-x8rylu

**Existing narrator apps (for the comparison of one-phone approaches)**
- Werewolf: Party Game Narrator (pass one phone, voice narration): https://apps.apple.com/app/id6810249445
- Mafia: Secret Roles (pass-and-play): https://apps.apple.com/us/app/-/id6762232337
- «Мафия Ведущий» / Mafia Moderator (roles include Путана, Бессмертный, Двуликий): https://apps.apple.com/ru/app/id1139338408

**Not verified:** the Mind Sports Olympiad "How to Play Mafia" PDF (HTTP 403) and the mafiasyndicate per-player-count pages (not found). The texts of the existing apps were read only from their store listings, not from the apps themselves.
