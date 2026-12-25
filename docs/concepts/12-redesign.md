# Concept: the redesign — «Звіринець» (the menagerie)

Status: v2, December 2026: v1 went to an independent critic (16 findings) and this version answers them; what changed is listed in §9. Asked for by the owner: improve the whole interface, the design and every game mechanic; use modern technology; make the design as human as possible; find out what gives AI design away and avoid it.

Prototype of v1: `docs/mockups/12-redesign-prototype.png` (its drawings and yolk-coloured links were rejected, its colours, type and layout kept).

This replaces the visual direction «Нічний плакат» / «Нічний архів» (`02-visual-v1.md`, `08-spy-redesign.md` §3) and the per-game looks in `09-bunker.md` §9.2 and `11-tlumach.md` §5. Everything about secrecy (`05-deal-flow-v2.md`) stays in force.

---

## 1. What the research says about us

Read for this concept: Anthropic's own frontend-design skill (its list of looks that generated pages cluster around), Adrian Krebs, «Design slop» (adriankrebs.ch/blog/design-slop), the tell lists of impeccable.style/slop and of the unslop-ui skill, falia.co, developersdigest.tech, 925studios.co, utsubo.com, scalr.sg. They are opinions of practitioners, not measurements, but they agree with one another.

The 2025 tells (indigo gradients, Inter, three cards) never applied to us. The 2026 ones do. Our present look is close to a complete list of them:

| Tell | In the app today |
|---|---|
| Near-black ground with one bright warm accent | `#101113` + `#f2641f` on every screen of every game |
| Off-white «paper» text, tinted near-blacks standing in for a palette | four games differ by a few points of a near-black |
| Condensed all-capitals display type | every Spy and Bunker heading |
| Small, widely spaced capitals above a heading | «ЦІЛКОМ ТАЄМНО», «ЛОКАЦІЯ», «ДО КІНЦЯ РАУНДУ», «ГРАВЦІВ» |
| Numbered sections 01, 02, 03 | the rules |
| Hairlines between everything, thin outlined buttons | setup, home, library |
| Fake documents and official details | folders, record cards |
| Middle-dot meta lines | «Асоціації · Один шпигун» |
| Small text in a large empty field | round, day, ready |

So the fix is not another accent colour. It is a different idea.

What the same sources say makes work look human: choices that could only belong to this product; the vocabulary taken from the subject's own world; one bold thing and the rest quiet; devices that carry information instead of decorating; hierarchy by size and space; motion that answers a person.

## 2. The idea

Every game is a Ukrainian saying about somebody who is not what they seem, and it is told as a **витинанка**, a picture cut from paper: a silhouette in profile with slits for feathers, wool and fur.

| Game | The saying | The picture |
|---|---|---|
| Шпигун | **біла ворона** | crows on a wire, all black, all looking one way; one is white and looks the other |
| Мафія | **вовк в овечій шкурі** | sheep on a ridge; under one fleece there is a brush of a tail and a long jaw |
| Бункер | **хом’як** and its burrow | a cut through the ground: three holes, three asleep, and one outside by the shut hatch |
| Alias | **папуга** | a parrot with a clothes-peg on its beak: it knows the word and must not say it |

One grammar for all: profile only; three inks (paper, the dark ink of the game, coral once); slits that are pointed at both ends, never outlines; no eyebrows, glints, smiles, gradients or shadows. The picture shows the situation, it is not a mascot. The slits are written as code (`slit(x1, y1, x2, y2, width, bend)`), so the drawings weigh a few kilobytes and stay editable.

**The drawing counts.** On the game screens the picture shows the state of the game, so it is never decoration there:

- Spy: one crow on the wire for every player; it turns its head up when that player has seen the card. At the end one of them is white.
- Mafia: one lit window in the town for every living player. At night they go dark.
- Bunker: one hole in the ground for every place.
- Alias: the teams run a race; a bar is the distance to the goal.

If the count is too large to draw (more than 12 crows, 30 windows), the number alone is shown.

## 3. Colour

Each game owns a colour, and it fills the whole screen. There is no neutral ground and no near-black.

| | Bright: the menu, the game's home, the reveal | Deep: everything else | Ink |
|---|---|---|---|
| Шпигун, bottle green | `#1d6b5a` | `#0f4037` | `#fbf5e6` |
| Мафія, wine | `#7d1d3b` | `#4c1226` | `#fbf5e6` |
| Бункер, sand / earth | `#e6a321` | `#46270b` | dark `#2b1704` on sand, `#fbf5e6` on earth |
| Alias, blue | `#2350bc` | `#1b3f9c` | `#fbf5e6` |
| The app's own screens (settings) | — | slate `#33404a` | `#fbf5e6` |

- **Bright and deep mean something**: bright screens are for everybody, and the light goes down when the cards are dealt. Deep grounds are dark enough (relative luminance ≤ 0.065) not to light up a face in a dark room. Sand is a lamp at a night table, so it is only a stripe of the menu and the strip of sky on the Bunker's home; everything under it is earth.
- **Act here** is the yolk `#f6b92c` with dark text (10:1), in all four games, and it is used for nothing else: not for links, moons, windows or the leading score bar. On sand it is the dark ink with yolk text.
- Coral `#ee5b3d` appears once in a drawing and as the destructive choice in a dialog, with dark text.
- Quiet buttons are a block of tone: 18 % ink on a deep ground, a darker step on a bright one, so the words on them gain contrast.
- Contrast is checked by a unit test for every palette: text ≥ 4.5:1 on every surface it is printed on.
- **One appearance.** The light/dark setting goes: with a colour for every game it no longer describes anything, and it doubled every screen. A stored value is accepted and ignored.
- Mafia's portraits stay exactly as they are. They sit on the wine ground as framed cards.

## 4. Type

- **Alegreya Sans** (Juan Pablo del Peral, OFL, full Ukrainian) for everything: Black 900 for names, words and numbers; ExtraBold 800 for controls; Medium 500 for text. It is drawn with the rhythm of a broad pen, so the heavy weight looks cut by hand and not extruded. Its serif sibling **Alegreya** Black speaks in Mafia's headings.
- Sofia Sans Extra Condensed, Geologica and Playfair Display go.
- **Sentence case everywhere.** No capitals for style, no letter-spacing, no small label above a heading. A label is a normal sentence: «Шпигун — Олена», «Починає Тарас».
- Five sizes: 17 (notes), 20 (text and controls), 28 (screen titles, the setup sentence), 44–64 (the one big thing), 120+ (the count, the clock). Numbers are lining, tabular where they tick.

## 5. Shape, layout, motion

- Flat areas of colour; no hairlines, outlines, shadows, gradients, grain, glass. Groups are made by space and by one step of tone (13 % ink on the ground).
- Corners look cut: 9–14 px and never four equal ones on large pieces. A role card is a real card: 20 px corners, it turns over.
- **The setup is said, not filled in.** Under the only required thing, the number of players at 148 px, stand short clauses, one to a line: «Серед нас один шпигун», «Кажемо асоціації», «Граємо без таймера», «Набори: «Класика» та ще 2». A whole line is the button that opens its sheet; the value in it is underlined. Names of sets stay in the nominative, because players name their own. A changed rule gets its own line, so nothing is on silently.
- The main action sits at the bottom, 62 px high, full width; quiet actions above it are tonal blocks. Left-aligned text; only the count, the word being explained and the cover are centred.
- Motion answers a tap. A field of the menu grows into its game: one flat field of the game's colour, 150 ms, a transform and nothing else. A card turns in when it opens (its face alone, 200 ms; the cover is already gone from the page). A pressed button gives by 2 %. Nothing loops.
- **No view transitions.** The browser keeps a picture of the old page while one runs, which no secret screen may allow, and without a graphics card the one we had (menu to home, until 1.6.1) lost ten frames in a row and the taps meanwhile. A card is always hidden at once, never animated away.
- `prefers-reduced-motion` turns all of it into cuts.

## 6. Words

The app talks like the friend who knows the rules: short, plain, a little sly, never official. No «операція», «справа», «розсекречено», «облікова картка». No sentence that would fit another app. Player names are never declined and never given a gender («Шпигун — Олена», not «Шпигунка Олену»).

Two words settled while building: a «модуль» is now a «набір» everywhere on screen (the export format keeps its old header, so files go both ways), and a «локація» stays a «локація»: the players say it that way, and «місце» also means a seat.

## 7. Mechanics

From two independent audits of the code against real evenings. The app still never judges.

### 7.1 Every game
1. The number of people is remembered for the table, not per game (`core:table`). What is stored is people in the room: Mafia with a human host subtracts one. A game clamps it to its own range without writing it back.
2. The composition can be changed between rounds: «Склад» on the last screen and in the interrupt dialog opens the same count (or the roster when names are on), without going through setup.
3. Signals: a tick at the last minute and a long loud signal at the end, on every timer. On an iPhone the sound category that plays through the silent switch is asked for only at the end signal, so that a party's music is not stopped for a whole round.
4. The backup contains every game's setups and sets, not only Spy's. Old backups still open.

### 7.2 Шпигун
1. **A real ending.** «Голосуємо» opens «На рахунок три покажіть, хто шпигун», and then a screen with two closed cards, «Шпигун» and «Локація». Each has its own guarded button and they open in any order, so the same screen serves a caught spy with a last guess, an innocent voted out, two spies, and a spy who names the place in the middle of a round. Neither answer is on the page before its card is opened. «Ще поговоримо» leads back to the round, so the confirm dialog goes.
2. «Покладіть телефон посеред столу» goes; the last «Сховати» opens the round, with the starter's name. With a timer it waits for «Пустити час».
3. The list on the table is always 24 places when the pool is larger; the setting and the warning about our own defaults go. It is called «Локації раунду», because that is what it is. Online keeps reading the values other versions send.
4. A player without a name may write it before opening the first card: a quiet «Вписати ім’я» on the cover opens a sheet; the cover is locked for 450 ms after it closes; names stay unique.
5. A call or another app does not eat the round: after 20 s away the round stops at the moment it was left and offers «Продовжити» or «Час минув». The alarm does not sound for time nobody was there for.
6. The rules say what happens on a tie, when an innocent is voted out, with two spies and in a large group.
7. Online: «До кімнати» after a round (today the room cannot change anything after round one), players who are offline are not dealt in, the phone stays awake, a tie can be voted again.

### 7.3 Мафія
1. **Bug:** with a host and the recorded voice, the night hides itself after 15 s and starts the step over. The timeline moves outside the guard and keeps running under the cover; the limit becomes 60 s at night and stays 15 s on the table of roles.
2. **The vote is one screen**: «Кого виганяє місто?», the living, one tap, «Вибуває № 5». «Ніхто» beside it. Counting hands stays available. 3 taps instead of 13–21.
3. In the host's notebook a tap selects and «Далі» commits; the answer to a check appears after the tap and stays until «Далі».
4. A role is not called at night when everybody who has it or could inherit it is publicly out, except in «Закрита гра».
5. A phone-hosted night can be paused (back, a call) and resumes from «усі сплять» with no earlier choice shown. After a pick the screen goes black; «Змінити» opens an unmarked list until the window closes. Checks are final.
6. The end announces the last death or verdict, then the winner, then «Як усе було», night by night. The log is hidden until the end.
7. The day's clock runs by default (auto length), keeps its remainder, has +1 хв.
8. ⋯ has «Гравець пішов» and «Моя роль», the second with the full cover and the public counter.
9. A player who is out may take over from the phone: full cover first («Тільки для № 5, далі ви бачите всі ролі»), the undo history is cleared, there is no way back.

### 7.4 Бункер
1. An exclusion loses its dialog and its five-second wait: «№ 5 вибуває», «Відкрити досьє» commits, «Скасувати» has no time limit, except after a drawn lot: the lot is the last word, and drawing it again until it suits somebody would be no lot. The vote can go back to the discussion.
2. The automatic plan is the quick one from 10 players.
3. The finale shows the evidence under the threat (the survivors' professions, what the bunker has) and records who takes it on, or nobody. The last screen gives it back as material for the story.
4. Timers keep their remainder when somebody opens a dossier.
5. Cards of the last three games are avoided, not only catastrophes.
6. In the discussion of round 1 everybody has one open card, so all of them stand on one page; the pager comes with the second card. It says «Ще приховано: 4» instead of five rows of «приховано», and skips excluded players.

### 7.5 Alias
1. Teams are a race: a bar per team, the goal at the end of it.
2. Optional «Поділити гравців»: names from the table, dealt at random into teams, and each turn says who explains, with a tap for the next person.
3. The end has a sound and a vibration.

### Not doing
Scores across Spy rounds, accounts of any kind, extra roles, any verdict by the app.

## 8. Building it

1. Core: fonts, tokens, base, components, menu, art, transitions, settings. The names of the tokens stay, so every screen moves to the new colours at once.
2. Spy as the reference, end to end.
3. Мафія, Бункер, Alias, each by its own author in its own files.
4. Critics, then the full checks: units, content, e2e in three browsers, layout sweep in both insets modes, fit check, the emulator.

Checks that must hold: nothing secret in the DOM or on screen while covered; Spy and civilian cards identical in layout and brightness; every screen that must fit fits at 320×515; contrast as in §3 (checked by a script).

## 9. What the critic changed

| Finding | Answer |
|---|---|
| Mascots built from circles are a tell of their own | redrawn as paper cuts of a situation (§2) |
| Yolk meant links, moons and score bars as well as «act here» | the main action only (§3) |
| The sentence needed cases our set names cannot have, and 48 px targets overlapped | one clause to a line, the line is the button (§5) |
| Taglines under every name, one template for four homes | no taglines; each home is laid out around its own picture |
| Turning a card needs both faces in the page | only the face turns in (§5) |
| The new ending had three actions in one spot and served one outcome | two closed cards, any order (§7.2) |
| Taking over as the host exposed every role at once | a cover first, one way only (§7.3) |
| Names were declined and gendered in the mock-ups | names in the nominative, no gendered verbs (§6) |
| View transitions cost more than they give | menu to home only, added last; measured and dropped in 1.7 (§5) |
| `slab.ts` measured another typeface | re-measured against all built-in places before the switch |

Not taken: a stop for review between games. The owner asked for the whole app; the prototype picture was sent before the work began, and everything is on its own branch.
