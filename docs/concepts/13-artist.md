# «Зайвий художник»: one line each, one player does not know the subject

Status: v2, December 2026: v1 was read against the product rules, a real evening and a finger on glass; § 9 lists what that changed. Offline only for now. The game id, folder and storage prefix are `artist`.

## 0. What it is

Everybody but one sees the same subject («Жирафа»); the odd one sees only its theme («Тварини»). The phone goes round and each player adds **one line** to one shared drawing, in a pencil of their own colour. Then the table decides who did not know what was being drawn.

The mechanic is a known party genre. The words, the texts, the look and the flow are ours, and so is the name, which the owner chose on 24 December 2026.

Why it fits: the secret deal, the hand-over and the ending are Spy's, but what happens between them is new. It is the first game here where the phone itself is the table.

## 1. Rules

- **Players: 3–12.** Narrower than CLAUDE.md rule 2 (3–99) for two reasons: everybody needs a pencil of their own colour, and twelve is about as many as people can tell apart on paper; and past 24 lines or so a drawing turns into a blot. The menu says 3–12.
- **The odd ones («зайві»)**: one up to 8 players, two from 9. It can be changed up to a third of the table. They do not know one another.
- **Lines**: two each, three with 3–4 players (six lines are too few to argue about). It can be set to 1, 2 or 3.
- **A line** is one touch: finger down to finger up. It can be erased and drawn again until the phone is passed.
- Who starts is random. An odd one starts half as often as the others, because the first line leans on nothing. It is not never: that would clear whoever starts. The same goes for Spy's associations.
- **The end** is Spy's: on three everybody points; whoever gets most is accused. Two closed cards, «Зайвий» and «Слово», are opened in any order. A caught odd one has one guess at the subject. The app does not judge.
- A tie: draw nothing more, talk, point again at those who tied. A second tie means the odd one got away.

## 2. Flow

| Screen | What is there |
|---|---|
| Home | the hen, «Нова гра», «Правила», an unfinished drawing to continue |
| Setup | the number of players; clauses: the odd ones, the lines, the themes, the names |
| Deal | Spy's, moved to the core: cover → card → «Передати» |
| Drawing | whose turn, the sheet, the pencils, «Стерти» and «Передати» |
| Talk | the sheet, the names, «Голосуємо» |
| Vote | the sheet, two closed cards, «Ще поговоримо» |
| End | the sheet with only the odd one's lines in colour, both cards open, «Ще раунд» |

### 2.1 The card

The same card for everybody: name, the big word, «Тема: тварини», one line of advice. The size of the word is worked out from all the words of that theme and the odd one's «Зайвий», so it says nothing. The theme is public from then on and stands in the top band during the drawing.

### 2.2 The drawing

- The sheet is a square of paper in every orientation, so a line stays where it was drawn when the phone is turned. It takes the full width of a phone.
- **The pencils count.** Along the lower edge of the sheet stand the pencils of all players, in the order of the turns; the one whose turn it is stands taller. They are on the paper, because half of the colours cannot be seen on the dark ground.
- Above the sheet: whose turn it is, as large as the room allows.
- The two buttons are always there and wait until there is a line, so nothing moves when it is drawn. «Стерти» gives the sheet back, «Передати» commits the line. No second tap to begin: the next player draws at once.
- After a hand-over the sheet ignores touches for half a second. A touch shorter than 3 % of the sheet is a brush, not a line.
- ⋯: «Моя картка» (for whoever forgot the word; the count of second looks is public, as in Spy), «Стерти попередню лінію», «Пропустити чергу», «Роздати ще раз», «Змінити гравців», «Вийти з гри».

Drawing is not press-and-hold (rule 6): nothing here waits for time, and every control is a tap.

### 2.3 Talk

The question everybody asks is «чия це лінія?». So a tap on a line, or on a name, leaves only that player's lines in full colour and fades the rest. Another tap brings the drawing back.

### 2.4 The end

When both cards are open the drawing is made again, line by line, in under three seconds, and then everything fades except the odd one's lines. A button in the top band plays it again: on the sheet it would cover the picture. The screen may be photographed: the secret is out, and people will want the picture.

### Not doing now

- Online. The drawing is small enough to travel (§ 3), but the offline game has to be played first.
- A timer. A line takes seconds, and the table hurries people better than a clock.
- A person who thinks up the subject and sits out: a good variant, but a second flow.
- Scores and a gallery.

## 3. The line

- Coordinates are whole numbers 0…1000 across the sheet, kept flat (`[x, y, x, y, …]`), clamped to the sheet.
- When the finger lifts, the line is simplified (Ramer–Douglas–Peucker, iterative) with a tolerance of 2; if more than 200 points are left, the tolerance doubles until they fit. 36 lines are then at most about 60 KB in storage, usually under 6.
- It is drawn as an SVG path through the midpoints of its points, so it is smooth at any size. While the finger moves, the path is written directly to the DOM once per frame, without a render.
- One finger draws. A second one is ignored, and so is a new touch once there is a line: a sleeve must not replace it.
- A system gesture (Android's back from the edge) cancels the touch: what was drawn stays as the line if it is long enough, and a back that arrives within half a second of drawing is ignored rather than opening the menu.

## 4. Colours of the pencils

Twelve, each at least 3:1 against the paper, given out in an order that keeps the first ones furthest apart: red, blue, green, orange, violet, black, turquoise, pink, brown, olive, grey, wine. A unit test checks the contrast, and the distance between any two (CIEDE2000), stricter among the first six. Colour is never the only sign: a tap on a name shows the lines.

## 5. The look

- **The saying: «як курка лапою»** (like a hen with her foot), what Ukrainians say of a hopeless hand. With a finger on a phone, everybody draws like that; one of them also does not know what. The picture: a white hen on one leg, the other stretched out, and the line it has just scratched runs across the whole screen. Coral: comb and wattle.
- **The colour**: pistachio `#a9bb3f` for everybody, moss `#323c10` once the cards are dealt. It is the second light field of the menu after Bunker's sand, so the five go dark, dark, light, dark, light. On pistachio the action is the dark ink with yolk text, as on sand.
- The sheet is paper, the one real thing on the screen. Names on the talk screen are slips of the same paper, each underlined with its player's own pencil. The two answers stand side by side under the drawing, or one under the other beside it on a phone lying on its side.
- The menu now has five fields: five rows on a phone, and in two columns the last one takes the whole width, which suits a picture whose line can run.

## 6. Words

`content/uk/themes.json`: more than 3,300 subjects in 28 themes, 74 to 157 each (336 in 12 themes at first; the owner asked for at least 3,000 on 25 December 2026). A subject is a thing one can draw in a dozen lines and tell from its neighbours in the theme: nothing abstract, no brands, no war, at most two words (a small one between them does not count: «Кіт на печі») and 18 characters. A theme is wide enough that knowing it does not give the subject away, and every subject belongs to one theme only. `npm run check:content` checks all that can be checked.

Themes can be switched off, at least one stays. A theme is drawn by chance, the ones with more new subjects a little more often. Inside a theme every subject comes round once before any comes again: the deck of `core/logic/deck.ts`, with the rules «Alias» has (`docs/concepts/11-tlumach.md` §4.3). A subject counts as played when the last card has been passed and the drawing begins, so a deal somebody broke off costs nothing. Only the installed app keeps this memory; a browser tab draws at random. A subject is known by its place, so new ones go to the end of their theme and one that has to go is replaced where it stands.

The size of a card is worked out from the 24 widest subjects of its theme, which gives the same size as all of them would.

## 7. State

| Key | What |
|---|---|
| `artist:setup` | names on or off, number of players, odd ones (0 = auto), lines (0 = auto), themes switched off |
| `artist:game` | the game in progress, written at once on every step |
| `artist:seen` | the subjects played, a deck per theme (installed app only) |
| `artist:history` | who was odd in the last two rounds, who started |

A game older than 12 hours is not offered again. A line on the sheet that has not been passed is not stored: whoever drew it still holds the phone.

## 8. What moves to the core

- `core/ui/role-card.tsx`: the card, its cover and the one size for all words (from Spy).
- `core/ui/pass-round.tsx`: the whole deal screen (cover, card, seen, writing one's name), and `RecheckSheet`. Spy keeps its wire and its words.
- `core/ui/answer.tsx`: the closed and open answer of the last screen.
- `core/state/seats.ts`: names written on the covers.
- `core/logic/random.ts`: the weighted draw.

Spy must look and behave exactly as before; its e2e tests are the proof.

## 9. What the reading of v1 changed

| Problem | Answer |
|---|---|
| A «Малювати» button before every line: 12 more taps in a game for six | the sheet is live at once, guarded for half a second; a stray line is erased with one tap |
| Pencils on the dark ground: navy, black and wine cannot be seen | they stand on the paper |
| A list of names under the sheet during the drawing took a third of a short phone | names come only for the talk; during the drawing the pencils count |
| The line replaced itself when the hand came down again | a finished line takes no touches until it is erased |
| The first line gives an odd starter away too easily | half the chance to start, as in Spy |
| Swiping back from the edge while drawing opened the menu | such a back is ignored |
| A gallery of drawings | cut: a screenshot does it, and it adds nothing to the play |
