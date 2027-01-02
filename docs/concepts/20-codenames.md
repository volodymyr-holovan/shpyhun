# «Codenames»: one word for several

Status: v2, 29 December 2026. The game id, folder and storage prefix are `codenames`. The name is Latin and never declined, like Alias.

## 0. What it is

Twenty-five words lie on the table. Two captains know which of them are red, which are blue, which are nobody's, and which one ends the game. A captain says one word and a number; the team opens words. The team whose words are all open first wins.

«Codenames» is a board game by Vlaada Chvátil (Czech Games Edition, 2015). The name is theirs; words, texts, drawings and flow are ours.

## 1. Rules

- Two teams of at least two. One phone asks for no number of players at all: whoever is there sits down on two sides. A room takes **4–16**.
- The key: 9 words for the team that begins, 8 for the other, 7 nobody's, 1 black.
- **A clue** is one word and a number: how many words it is about. «0» stands for «none of ours is like this», and then the team may open as many as it likes.
- The team opens words one by one: its own, and it may go on, up to the number plus one. Nobody's or the other team's ends the turn; the other team's counts for them. The black one loses the game at once.
- At least one word has to be opened in a turn.
- **Time** is off; 1, 2 or 3 minutes per turn may be set. The app only signals.

## 2. One phone

| Screen | What is there |
|---|---|
| Setup | two clauses: who begins (as it falls), the time; «Почати» works at once |
| Cover | «Капітан синіх» |
| The key | the 25 words in their colours, how many each team has left; the number; «Передати команді» |
| The board | the 25 words for everybody, «Синім лишилося 7», how many tries; a tap points at a word, the button opens it |
| The end | who won and why, the whole key, «Ще раз» |

- **Two taps open a word**: one points («Відкрити «Замок»» stands on the button then), one opens. A word opened by mistake cannot be closed: everybody has seen its colour.
- **The clue is said aloud**, only the number is entered. Typing on a board of 25 words, with a queue waiting, costs more than remembering one word.
- The captain of the other team waits for the phone; that is the price of one device. Two phones in a room give both captains the key all the time, and the setup says so in one line of the rules.
- The key is a secret like a role: cover, tap, blocked screenshots, blur closes it. The board and the end are for everybody; screenshots stay blocked until the end, because the key can be looked at again from the board.
- «Ще раз»: new words, and the other team begins.
- ⋯: «Показати ключ ще раз» (cover first; the board then says for the rest of the turn how many times the key was opened again), «Нові слова», «Вийти з гри».

## 3. The board

A grid of 5 × 5 with words of nine letters does not fit a 320 px phone. On a phone upright the board has **4 columns and 7 rows with three double places**: the three longest words lie there. So everything is set in one size that can be read from across a table, and the board looks laid by hand. From 560 px, and on a phone on its side, it is 5 × 5. A deal has at most three words of more than seven letters, and no word more than ten.

The places never move: opening a word changes only its colour, on the key as on the board.

**Colour is not the only sign.** Every opened word has a mark in the corner: long ears for the blue hare, lop ears for the red one, nothing for nobody's, a fox's head for the black one.

## 4. A room

- The lobby: everybody stands in one of two columns, sorted by themselves in the order they come. A tap on the own name moves to the other side, or makes one a captain. The host can move anybody and shuffle. Each side needs a captain and one more.
- Each captain has the key on their own phone, under a cover, all the time. The clue is typed and carries its number: in a call nobody hears everything, and in one room it reminds.
- **The whole phone is of its team's colour** (1.13): pale blue or pale red over the board, deep blue or deep red over the key, from the first second to the last. At a table with six phones nobody knew whose they were until a word would not open. Under the board stands «Ти за синіх» with what the others are doing; whose turn it is is said as «Ваш хід» and «Хід суперників».
- Anybody of the team points at a word, everybody sees who points where; anybody of the team who has not been the captain opens it. As at a table: whoever touches it first.
- The clues so far stand in a sheet behind the present one.
- A captain who leaves: the next of the team becomes one, with a cover first. If a team has no people left, the room says so and the host ends the round.
- Next round: other captains, the other team begins.

## 5. The look

- **The saying: «за двома зайцями поженешся, жодного не впіймаєш»**, whoever runs after two hares catches neither. A captain runs after two, three, four words with one clue.
- **The colour: snow**, a cool light grey-blue; at dusk for the key. The only game whose ground is quiet, because its two teams bring the colours: a blue hare and a brick-red one. The red is not the coral of the app, which stays for what cannot be undone.
- **The picture**: two hares running apart over the snow, a fox behind a drift.
- **State, not decoration**: how many words a team has left is the number beside its hare.

## 6. Words

About 500 short nouns with more than one side: «ключ», «коса», «лист», «корона». Many meanings are what a captain needs, so these are not the lists of the other games. At most ten letters.

## 7. State

`codenames:setup`, `codenames:game`, `codenames:seen`. The game holds words, key, what is open, whose turn, the number and the tries. A game older than twelve hours is dropped.

## 8. What the reading of v1 changed

| Problem | Answer |
|---|---|
| v1 asked for the number of players | the app does nothing with it |
| v1 opened a word at the first tap | one slip shows a colour to everybody |
| v1 laid words in lines of any length | every deal looked different, and a line of one word looked broken |
| v1 gave both teams the captain's cover at once | on one phone a key for two captains means two people behind one screen; it goes to each in turn |
| v1 let the clue be typed on one phone as well | nobody typed it at the table |
| v1 marked teams by colour only | one man in twelve cannot tell them; ears |
