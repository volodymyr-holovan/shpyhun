# Research: «Бункер» (Bunker) for the party-games app

Researched 2026-12-08 as a candidate third game. Sources: the commercial card game's rulebook summary (Economicus, 2020, designer Oksana Soldatova) and its companion app listing, Russian-language rule guides, the iOS app «Shelter» (multi-device), two fan Android apps, a Discord bot, Steam games built on the same loop (RED FLAG, Doomsday Draft), and store/review pages. Every URL is in [§ 8](#8-sources).

**How to read this.** Like Mafia, Bunker has one boxed edition and many home and online variants. Where sources disagree, the variant is named and a pick for our app is marked **→ Pick**. Everything here is a summary in our own words; no card texts, catastrophe texts, card lists or branding from any edition are reproduced, and none should be copied into the app.

**Gaps.** Reddit and BoardGameGeek refused the crawler, and the store pages show very few written reviews (the boxed game's Yandex page: 10 ratings, sharply split between 5 and 1 stars, no text). The "what goes wrong" section (§ 3) therefore rests partly on rule texts, app review fragments, the variants players invent to fix things and design reasoning; claims that are reasoning rather than sourced are marked *(inference)*. Not verified: whether «Бункер» is a registered trademark in Ukraine (see § 7.5).

---

## 0. Summary

| Topic | Finding / recommendation |
|---|---|
| Genre | Discussion and persuasion game. No hidden team, no deduction: everyone argues that they (and their allies) are worth a place. Social voting decides. |
| Players | Boxed game 4–16 (best 8–12); fan guides 4–12; iOS «Shelter» 6+ (best 10–14). **→ Pick:** 4–16 offline and online. |
| Places | Half the players, rounded down (4→2, 5→2, … 16→8). |
| Rounds | 5 in the boxed game (4 in some apps). Round 1 has no vote. |
| Reveal | One trait per player per round; round 1 is always the profession. |
| Vote | After the reveal circle, from round 2. Up to two exclusions per round at large counts. Ties: short defence, re-vote among the tied, then a random lot. |
| End | The players still in when the places are filled enter the bunker. Optional "survival story" finale checks the group against threats. **→ Pick:** no verdict from the app; the finale is a story prompt. |
| Time | About 45–90 min (iOS app: "about an hour"; 30 s per speech + 1 min discussion per round). |
| One phone offline | **Viable with compromises** (§ 5). The reveal circle maps well onto passing the phone; the weak spots are re-checking traits mid-discussion, a board too small for a table to read, and secret ballots. |
| Online | A better fit than offline: each phone holds its own dossier. Fits our existing room model and the 16-player online cap. |

---

## 1. The core loop

### 1.1 Premise and setup

- A **catastrophe** has happened or is about to (natural disaster, pandemic, cosmic event, sci-fi threat). It is drawn at random and read aloud. It sets the context for arguing ("after a flood, a swimmer is useful").
- The **bunker** has room for only part of the group. In the boxed game the bunker is described gradually: five face-down bunker cards (rooms, supplies, equipment) are turned one per round, each paired with a hidden **threat** card (dangers inside or outside) that matters only in the optional finale.
- Each player gets a **character**: one random trait from each category, kept secret, plus a **special condition / action card** (§ 1.3).
- A **host** («ведучий») is optional. Guides say any player can host; their job is reading the catastrophe, keeping time and running the votes. The companion app and fan bots take over the timer and the reading.

### 1.2 Trait categories

Sources agree on a core and vary at the edges.

| Category | What it carries | Seen in |
|---|---|---|
| **Profession** | Job, sometimes with experience level | all |
| **Biology** | Sex and age; some versions add body build or fertility | all; the boxed game has a separate deck |
| **Health** | From fully healthy to chronic or serious conditions | all |
| **Hobby** | A skill from free time | all |
| **Baggage** | One item brought along | all |
| **Fact** | A biographical detail or secret skill ("served in the navy", "afraid of…" in some) | boxed game, most fan sets |
| **Phobia** | A fear, ideally one that collides with the bunker or catastrophe | iOS «Shelter», Discord bot, fan sets |
| **Personality / character trait** | Temperament ("hot-tempered", "leader") | iOS «Shelter», Android «Bunker» |
| **Special condition / action card** | A one-off power used at any time | all commercial versions |

Seen in some editions and fan sets and deliberately left out here: sexual orientation, "bad habits" as a category, childfree/infertility tied to a reproduction goal (see § 6.5).

Typical action-card effects (described generically): swap one of your traits with another player's; force a player to reveal a chosen category; reroll someone's trait; cancel one vote or double your own; protect yourself or another from one vote; reveal a new bunker feature early. Some can be played even after exclusion.

### 1.3 Reveal schedule

- Each round, players speak in turn. The speaker turns face up **one** trait of their choice and argues for themselves, about **30 s** each in the boxed rules.
- **Round 1: everyone reveals the profession.** iOS «Shelter» shows professions from the start; RED FLAG reveals the profession plus traits of the player's choice in round 1.
- With six character traits and five rounds, one trait stays hidden until a player is excluded (excluded players reveal everything) or until the end.
- Expansions with more traits reveal **two per round** in the first rounds. A fan app lets the group set "N traits per round depending on player count".
- The first speaker moves one seat each round.

### 1.4 Discussion and voting

- After the reveal circle: **1 minute** of open discussion, then a vote (boxed rules). Some versions vote without discussion (the fan app «Попади в бункер»); its reviewers asked for timed votes and more structure.
- **Who votes:** everyone still in, and in the boxed game also excluded players (they keep discussing and voting). Some apps silence excluded players. **→ Pick:** excluded players keep voting; it keeps them in the game.
- **How:** the boxed game uses secret written ballots (write the candidate's profession), revealed together; home groups point on a count of three. **→ Pick:** simultaneous pointing offline; secret ballot online.
- **Ties:** tied players get a 30–60 s defence, then a re-vote among them only. If still tied, a random lot (shuffle their profession cards and draw one). The Discord bot excludes both tied players ("double elimination"). **→ Pick:** defence → re-vote → the app draws a lot, shown openly.
- **No immunity** in the base rules; immunity exists only through action cards.
- **Skipping a vote:** RED FLAG lets the group skip the first vote, which doubles the next one. **→ Pick:** optional.

### 1.5 Places and exclusions per player count

Places = ⌊N/2⌋. Exclusions E = N − ⌊N/2⌋ = ⌈N/2⌉. The boxed table spreads E over the vote rounds 2–5 and loads the **later** rounds first:

| N | Votes in rounds 2/3/4/5 | Excluded | Places |
|---|---|---|---|
| 4 | –/–/1/1 | 2 | 2 |
| 5–6 | –/1/1/1 | 3 | 2–3 |
| 7–8 | 1/1/1/1 | 4 | 3–4 |
| 9–10 | 1/1/1/2 | 5 | 4–5 |
| 11–12 | 1/1/2/2 | 6 | 5–6 |
| 13–14 | 1/2/2/2 | 7 | 6–7 |
| 15–16 | 2/2/2/2 | 8 | 7–8 |

The pattern is a formula: deal E exclusions round-robin over rounds 5, 4, 3, 2, 5, 4, … This reproduces every row of the table and extends to any N. Loading late rounds gives everyone at least two reveals before anyone is out.

### 1.6 Endings

- **Basic:** after round 5, whoever is left enters the bunker. In the boxed game they "win"; there is no score.
- **Repopulation goal (boxed game, 8+ players):** the survivors also need a fertile mixed-sex couple. This is where most of the uncomfortable content lives (§ 6.5). **→ Pick:** not included.
- **Survival story (boxed game, "expert"):** a revealed threat is drawn; the group survives if it holds enough "useful" cards, otherwise a random lot kills one member or the whole group. Disputed usefulness goes to a thumbs vote. The excluded group gets its own threats. The official companion app now runs this finale interactively. Steam's RED FLAG and the browser «Bunker Online» also generate an epilogue ("how the year went").
- **→ Pick:** the app does **not** judge survival (product rule: the app never judges). The finale opens all dossiers, shows the bunker's features and hidden threats, and invites the group to tell the story and argue the outcome themselves. A random "how it went" text would be the app judging through dice; leave it out.

### 1.7 Play time

30 s × N speeches + ~1 min discussion + 1–3 min voting per round, × 5 rounds. N = 10: roughly 40–60 min, more with arguments. Sources: "about an hour" (iOS «Shelter»), boxed game 30 s/1 min limits. Long games are the main pacing risk (§ 3).

---

## 2. Variants and house rules

| Variant | Where | Reception / notes |
|---|---|---|
| Paper slips from a hat instead of cards | home guides | Works; shows the game survives with minimal kit. |
| Point on "three" instead of ballots | guides | Fast and loud; vulnerable to following the first finger. |
| Fewer or extra categories (phobia, personality) | online guides, apps | Groups like adding flavourful categories; more categories means more to remember. |
| Two reveals per round / shorter game | expansions, fan apps | Answers the "too long" problem. |
| Random event before each vote | fan guides, RED FLAG ("life support fails") | Keeps rounds from feeling the same. |
| Excluded players form their own group with their own threats | boxed finale, fan guides | Gives the excluded a reason to stay engaged. |
| Skip the first vote, double the next | RED FLAG | Lets a group that's still "getting to know" each other breathe. |
| Excluding both tied players | Discord bot | Simple but harsh; can end the game a round early. |
| Leader / roles inside the bunker, trading cards for tokens | fan guides | Adds rules; no evidence it's popular. |
| Repopulation goal | boxed 8+ | Generates crude debates; the review of «Бункер-Б» notes adult cards make it unplayable with children unless removed. |
| Themed packs (anime, cyberpunk, Halloween) | iOS «Shelter» | Monetised; suggests themes sell replayability. |
| Custom packs written by the group | Discord bot, Telegram bot, «Shelter» premium | Wanted; parallels our module editor. |

---

## 3. What makes it fun, and what goes wrong

**Fun:**
- Absurd combinations ("a 70-year-old florist with a crossbow and fear of the dark") create jokes on their own; the browser version's reviewer singles out how funny the combinations are.
- Everyone talks every round; persuasion and alliances matter more than the cards ("lone players go first"; form a coalition of 2–3 — guide advice).
- Tactical choice of which trait to show now and which to hide.
- It "starts arguments" — a reviewer of the board game says players may fall out and that's part of it. Ratings are polarised, which fits a game that is loved by groups that like arguing and disliked by others.

**What goes wrong** (sources and *(inference)*):
1. **Long games.** Five rounds × N speeches. Expansions add reveals per round to compress it; fan apps let the group set limits. *(inference)* Above ~12 players the reveal circle drags.
2. **Dull rounds.** Mid-game rounds where nothing new happens; fixes are random events, bunker reveals each round, and action cards.
3. **Unbalanced deals.** A character with a fatal illness or a useless profession is voted out in round 2 and has nothing left to do in games where the excluded are silenced. Reviewers of a fan app complained they "can't choose a character" and that it's "a text randomizer". Fix: no auto-lose cards, keep the excluded voting.
4. **Randomness over argument.** If the bunker/threat cards decide the ending by lot, the hour of persuasion feels pointless *(inference)*; that's why the survival story is labelled "for experts".
5. **Offensive or crude cards.** Adult cards prevent family play (Yandex review of «Бункер-Б»); repopulation and orientation cards invite mockery *(inference)*.
6. **Forgetting traits.** With 6–7 secret traits per player, people forget their own unrevealed cards and others' revealed ones. Apps answer with "My profile" private views (Discord bot), shared dashboards, and notes on others' characters (iOS «Shelter»).
7. **Excluded players bored.** Versions differ on whether the excluded may speak and vote; the silenced version is the one people complain about *(inference from the variants)*.
8. **Tech issues in online versions.** A fan developer built his own site because of bugs and desync on an existing one; iOS reviews complain about a broken Discord link.

---

## 4. How apps and websites implement it

| Product | Model | What it gets right | What it gets wrong |
|---|---|---|---|
| Official companion app (Android/iOS) | Side app for the boxed game: voiced catastrophes, music, discussion timer, interactive survival finale with card scanning; works mostly offline. | Atmosphere, timer, removes the host's reading load. | Needs the box; videos failing to load (one review). |
| «Bunker Online» (browser, same publisher) | Online rooms, also AI opponents; epilogue per match; card progression. | Convenient interface, big card pool, funny combinations. | Few reviews; 3.5/5. Progression/rare cards add grind. |
| iOS «Shelter» | Every player on their own device; join by bunker number or QR; voice via the group's own call; speech timer; notes on others; marking others' revealed traits; spectator; anti-cheat; offline room creation; paid themed sets, ads in free set. | Multi-device secrecy, notes, QR join, works without accounts. | Not one-phone; monetisation; Discord button bugs. |
| Discord bot (open source) | One live "dashboard" message; private (ephemeral) "My profile"; players pick which trait to show; host starts votes; dropdown vote; tie = double exclusion. | Private view + public board split is exactly right. | No timers; harsh tie rule. |
| Fan Android «Попади в бункер» | One device, no multiplayer, generates characters; vote without discussion. | Offline. | Rated 2.3: "a randomizer with ads", unclear how to play, no way to show revealed traits automatically. |
| Fan Android «Bunker» 4.0 | Characters with action and knowledge cards; excluded players silenced. | Action cards usable any time. | Silencing the excluded. |
| Steam RED FLAG / Doomsday Draft | Full video games: voice chat, events, readiness bar, skip vote, epilogue that can still kill the group, eliminated players spectate as cockroaches. | Readiness bars, events, keeping the excluded watching. | Requires PCs; not a party-room tool. |

Patterns worth copying: private dossier + public board; choosing which trait to reveal with a tap; automatic board of revealed traits; speech timer; notes or highlights on others; the excluded keep a role. Patterns to avoid: ads, paid card packs, random endings that override the discussion, vote without discussion.

---

## 5. One phone, offline: feasibility

### 5.1 Why it's harder than «Шпигун»

- In Spy each player has **one** secret, seen once. In Bunker each player has **six or seven** secrets, consulted all game long, and **chooses** which to reveal each round.
- The public information (everyone's revealed traits) grows to N × 5 items, which a table of 10 people can't read off one phone lying in the middle.
- The boxed vote is secret; on one phone a secret ballot costs a full pass round per vote, and late rounds have two votes.
- Action cards can be played "at any time", which on one phone means grabbing the device mid-discussion.

### 5.2 Why it's still workable

- **The reveal circle is already a pass chain.** Players speak one at a time in seat order. The phone can travel with the turn like a microphone: whoever holds it is the speaker. No extra passes are needed for reveals.
- **Every turn is a refresh.** When you hold the phone on your turn, you see your whole dossier, so you re-read your traits once per round without any extra leak.
- Everything revealed is also **spoken aloud**; the board is a reference, not the main channel.

### 5.3 Proposed flow

**Setup (only the player count).** Names optional (defaults «Гравець 1…»). Catastrophe and bunker drawn at random. Shown publicly: catastrophe, number of places, round plan ("vote in rounds 3, 4, 5").

**Deal (Spy-style chain, rule 3).** Player 1 taps their cover → their dossier (all traits + action card) → «Передати» hides it and hands over. Same guards as `05-deal-flow-v2`. Optional to skip: players can meet their dossier on their first turn instead. **→ Pick:** keep the deal; it lets people plan before round 1 and costs ~10 s per player.

**Round start (public).** One new bunker feature is shown big. In round 1, all professions are revealed publicly at once (round 1 always reveals the profession, so no private step is needed): the board shows every player's profession.

**Turn (rounds 2–5).**
1. Public screen: «Хід: Оля» with a cover. Oля takes the phone and taps the cover.
2. Private: her dossier, unrevealed traits as large tappable rows; revealed ones dimmed. She taps one → it is selected (no immediate commit).
3. «Розкрити» (fresh-press rule, arming delay as in the deal) commits it. A tap elsewhere or a second tap deselects; there is an «Скасувати».
4. The screen turns into a **public card**: «Оля · Здоров’я · …» in large type. She shows it to the table and argues (optional 30 s ring).
5. «Далі: Тарас» → the next public cover. The private dossier is never on screen when the phone leaves her hands.
6. Losing focus or 60 s idle on the private dossier hides it (existing rules).

**Board (public, any time between turns).** Grouped by player, one row per player with chips for revealed traits; a tap on a player opens their full public record. Excluded players are greyed out with everything revealed. At 320 px this is a scrolling list, which is acceptable because it's a reference screen, not a secret one (*the fit rule applies to deal and card screens*).

**Re-checking your own traits mid-discussion.** «Моє досьє» → pick your name → cover → tap → dossier → «Сховати». The public counter of re-checks (Spy rule) is **not** needed here: in Bunker re-checking is normal and reveals nothing about a team. It does reveal *that* you looked, which is harmless.

**Vote.**
- Default **open**: the app shows «Голосування · виганяємо 1», a 3-2-1 count, players point; the host (whoever holds the phone) taps the excluded name and confirms. The app records, never decides.
- Tie: tap the tied names → «Захист 30 с» each → re-vote among them → still tied: «Жереб» draws one at random, visibly.
- Option **secret ballot**: the phone goes round; each voter taps a cover, then a name, «Віддати голос»; the screen confirms with no name; the tally appears after the last voter. Costs about N × 5 s per vote.
- Excluded player: their whole dossier opens publicly («Досьє відкрито»).

**Action cards (optional, off in quick play).** A player says "I play my card", takes the phone, «Моє досьє» → «Зіграти картку», picks targets; the effect and its result are shown **publicly** (all action effects are public events). Effects that would need another player's private input are excluded from the offline set.

**End.** After the last exclusion: «У бункері: …» list, all dossiers open, the hidden threats shown one by one, and one prompt: «Розкажіть, як ви проживете цей рік». No verdict.

### 5.4 Weaknesses (be honest)

1. **The board is unreadable from across a table.** Players will mostly rely on hearing and memory; the phone is passed around to check. *Mitigation:* the speaker shows the public card while speaking; a "big view" of one player's record.
2. **Re-checking in discussion costs the phone.** Only one person can look at a time; arguments stall while someone digs. *Mitigation:* every turn re-shows the dossier; discussion is short.
3. **Shoulder surfing.** The private dossier shows 6–7 items for several seconds while the player decides; neighbours can glance. Same exposure as a physical hand of cards, but longer than Spy's card. *Mitigation:* dark, large type only within the player's grip; no hold; hide on blur.
4. **Secret ballots are slow.** Late rounds with two votes × N passes; open vote is the default and loses the boxed game's secrecy, which invites following the loudest voice.
5. **Action cards break the flow** and need app logic (swaps) that's easy to get wrong.
6. **Long games for large groups.** N = 16 means 16 speeches × 5 rounds on one device.
7. **Who taps the result** is socially awkward if a player excludes themselves on the phone; minor.

### 5.5 Verdict

**Viable with compromises.** The turn order of Bunker matches pass-and-play better than expected: the phone is the speaker's microphone, and each turn refreshes the player's memory. The compromises are an open vote by default, a board used as a reference rather than a table display, action cards limited to public effects (and off in the quick mode), and a recommended cap of about 12 players offline. Online play (each phone holds its own dossier) is the stronger mode and should be built alongside, not later.

---

## 6. Content guidance

### 6.1 Pool sizes

With 16 players a game draws up to 16 items per category without repetition, and groups replay the same evening. A player who recognises half the cards by game three is the replayability floor *(inference)*. For reference: the boxed game has 32–50 per category; the Discord bot claims 100 per trait.

| Category | Base (family) target | 16+ module adds | Notes |
|---|---|---|---|
| Profession | 120 | 30 | Ukrainian masculine **and** feminine forms (лікар/лікарка) |
| Biology | generated | — | sex × age (18–80, weighted) × one optional modifier (height, build, left-handed…) |
| Health | 60 | 20 | ~30 % fully healthy; graded severity |
| Hobby | 80 | 20 | |
| Baggage | 80 | 25 | |
| Fact | 80 | 30 | Skills, past experiences, small secrets |
| Phobia | 50 | 10 | Choose ones that interact with bunkers and catastrophes |
| Personality | 50 | 10 | Neither purely good nor purely bad |
| Action card | 30 | 10 | Public effects only offline |
| Catastrophe | 25 | 10 | Each with a duration ("2 years underground") and a short neutral description |
| Bunker feature | 40 | 10 | Rooms, supplies, equipment, defects |
| Threat | 30 | 10 | Shown only in the finale |

Total base ≈ 650 items, ≈ 1 000 with the 16+ module. That is a substantial writing task, and the Ukrainian text must agree with the character's grammatical gender (see 6.4).

### 6.2 Balance principles

- **No auto-win, no auto-lose.** No "has every medicine", no "dies in a week". The worst card should still let the player argue.
- **Most cards double-edged.** A nurse who faints at blood; a strong swimmer with asthma. Roughly a third clearly useful, a third neutral or situational, a third clearly weak, by category.
- **Situational value.** Many traits gain or lose value with the catastrophe and bunker ("knows boats" matters in a flood). Write catastrophes that make different traits matter.
- **Health severity graded**, and permanent serious conditions rare.
- **Age weighted** to 20–60 so extremes are memorable rather than common.
- **Action cards** small and reactive (protect one vote, swap one trait, reveal one trait), no "exclude any player now".
- **Even distribution:** a dealt character should not stack the worst card in every category; the deal can cap the number of "weak" tags per character *(design suggestion)*.

### 6.3 Base set vs 16+ module (owner decision: both, 16+ optional)

- **Base (family, 12+):** no alcohol or drug use, no sexual content, no crime glorification, no graphic injury; catastrophes natural, cosmic or fantastic.
- **16+ module (off by default, one toggle in settings, labelled):** bad habits, criminal past, darker humour, grimmer catastrophes and threats, adult relationships in facts (not sexual detail). Still within the taboos below. Stored as a separate module so it can be exported and imported like Spy modules.

### 6.4 Language

- Every trait must read correctly for any gender. Store both forms or phrase neutrally ("Працює лікарем" is no simpler; prefer paired forms). Validate in `check:content`.
- Avoid hyper-local or regional words and Russian-culture references (player feedback 1.1).
- Typography: ’ apostrophe, «» quotes, — dashes; length cap so a trait fits on one or two lines at 320 px.

### 6.5 Taboo areas

- No mockery of groups: nationality, ethnicity, religion, sexual orientation, gender identity, disability, body weight, mental illness, age groups.
- No slurs, no "joke" diagnoses. Health and disability are neutral facts with practical consequences, never punchlines.
- No sexual orientation category and no repopulation goal (it reduces people to fertility and invites crude debate).
- No real persons, brands, politicians or parties.
- **War-related catastrophes:** for a Ukrainian audience, avoid war, missile strikes, occupation and nuclear war as catastrophes; prefer natural, cosmic and fantastic ones *(owner to confirm; the boxed game does use war scenarios)*. For the same reason, think twice about «Укриття» as a name (it is the everyday word for air-raid shelters).
- No sexual violence, self-harm or suicide, even in 16+.

---

## 7. Recommended rule set for our app

### 7.1 Start

Required: **number of players (4–16)**. Everything else defaults. Optional: names; settings below. Offline above 12: a one-line hint «Для 12+ гравців гра довга — є швидкий режим» (no block).

### 7.2 Defaults

| Setting | Default | Options |
|---|---|---|
| Places | ⌊N/2⌋ | — |
| Rounds | 5 (round 1 professions, no vote) | Quick: 3 rounds, 2 reveals per round in rounds 2–3 |
| Exclusion plan | Round-robin from the last round (§ 1.5) | — |
| Traits | Profession, Biology, Health, Hobby, Baggage, Fact | + Phobia, + Personality (on = 8 traits, 2 reveals in some rounds) |
| Action cards | Off | On (public effects only offline) |
| Speech timer | Off | 30 / 45 / 60 s visible ring, vibration at the end |
| Discussion timer | Off | 1 / 2 / 3 min |
| Vote | Open (point on 3) | Secret ballot (pass the phone) |
| Tie | Defence → re-vote → lot | — |
| Excluded players | Keep voting; dossier opens | — |
| Catastrophe | Random | Pick one |
| Content | Base module | + 16+ module |
| Finale | Open dossiers + threats + story prompt | — |

### 7.3 Online

Same rules; each phone has «Моє досьє» and the shared board; the reveal is a tap on your own phone; secret ballot by default; the admin can pause, add time and advance. Player cap: 16 (matches the online limit in `07-online.md` § 4.3).

### 7.4 Not adopted

- Repopulation goal; automatic survival verdict; random epilogue text; double exclusion on ties; silencing the excluded; any hold gesture.

### 7.5 Open questions for the owner

1. Name: «Бункер» is the boxed game's title; trademark status in Ukraine not checked.
2. War catastrophes: excluded entirely?
3. Offline cap 12 or 16?
4. Ship action cards in the first version or later?

---

## 8. Sources

- Rulebook summary of the boxed game: https://rulespal.com/bunker/rulebook
- Rule guide (Halva Media): https://media.halvacard.ru/entertainment/kak-igrat-v-bunker
- Online play guide (Teletype): https://teletype.in/@spravkins/ZV0kukccW-f
- Rule guide with variant ideas (fb.ru): https://fb.ru/article/512430/2023-kak-igrat-v-bunker-pravila-nastolnoy-igryi-dlya-vzroslyih/amp/
- Official companion app listing: https://www.rustore.ru/catalog/app/com.economicusgame.bunker
- Browser «Bunker Online» reviews: https://stopgame.ru/game/bunker_online/reviews and https://stopgame.ru/game/bunker_online
- iOS «Shelter»: https://apps.apple.com/ru/app/shelter/id1530665345?l=en-GB
- Fan Android «Попади в бункер»: https://www.rustore.ru/catalog/app/com.Blogproger.Get_into_the_bunker
- Fan Android «Bunker» 4.0: https://trashbox.ru/link/shelter-game-android
- Discord bot (open source): https://github.com/theloomik/Bunker
- Discord bot listing (not readable, 403): https://top.gg/bot/1181330911082586133
- Steam RED FLAG: https://store.steampowered.com/app/4601770/RED_FLAG/
- Steam Doomsday Draft: https://store.steampowered.com/app/4869370/Doomsday_Draft/
- Board game listing (designer, year): https://boardgameguys.com/bunker
- Yandex ratings (boxed 3.2, no text): https://reviews.yandex.ru/product/nastolnaia-igra-bunker-versiia-3-2--1334368168
- Yandex review of «Бункер-Б» (adult cards): https://reviews.yandex.ru/product/nastolnaia-igra-bunker-b-novinka-2024-goda--826732044
- Fan developer's post about bugs/desync in existing sites: https://dtf.ru/games/4947910-onlajn-igra-bunker-36 (seen in search results; the page returned 404 when fetched)
