# «17%»: a word nobody knows, and what it might mean

Status: v2, 29 December 2026. The game id, folder and storage prefix are `balderdash`. **The game is called «17%»**: the owner's own name for it (1.10.0 still said «Balderdash»). The parlour game is known as Fictionary, the board game made of it as Balderdash (Laura Robinson and Paul Toyne, 1984); the search in the menu knows all three.

## 0. What it is

Everybody sees an old or rare word: «кобеняк». Everybody writes what it might mean. The real meaning is mixed in, all are read aloud, and everybody votes for the one they believe.

Words, meanings, texts, drawings and flow are ours.

## 1. Rules

- **Players: 3–10**, on one phone and in a room. The app holds the dictionary, so everybody plays.
- **Points**: 2 for finding the real meaning, 1 for everybody who believed yours.
- **3 words** in a game (5 or 8 if one likes), and a table of points after each.
- If somebody knows the word, the table takes another one.
- **At least five meanings lie on the table.** With three or four players the app adds real meanings of other words. Nobody gets points for those, and at the end one learns which word they belong to.
- Two players who write the same share it: both get the points. Whoever writes nothing has nothing on the table and still votes.

## 2. One phone

| Screen | What is there |
|---|---|
| Setup | the number of players; clauses: how many words, the names |
| The word | large, for everybody; «Інше слово», «Вигадуємо» |
| Cover, writing | the word, a field for up to 90 letters, «Передати» |
| Reading | the meanings under numbers; «Голосуємо» |
| The vote | the same list, «За що Оля?»; a tap answers and the next name comes; «Назад» takes one back |
| Opening | one meaning after another: who believed it, then who wrote it; then the real one, then what nobody believed |
| The points | a line for each player; «Наступне слово» or the end |

- **What a hand betrays is taken away**: every meaning begins with a capital letter and has no full stop, straight quotes become «», and nothing else is touched. The mix is random, the numbers stay the same until the end.
- **The vote is open**, as at a table: all point at a number on three, one enters. A vote for one's own meaning is taken and counts nothing; refusing it would tell whose it is.
- **The opening goes from the least believed to the real one**, and meanings nobody believed come together at the end: ten players would mean eleven taps otherwise.
- ⋯: «Інше слово» (while it is written), «Пропустити чергу», «Змінити гравців», «Вийти з гри».
- Secrecy: cover and hand-over as everywhere; the list is a secret only from outsiders.

## 3. A room

- All write at the same time, all vote at the same time. Who is ready is seen, not what.
- «Знаю це слово» on every phone, until the first meaning is given: the room gets another word at once.
- The word itself stands on the cover, so everybody has it before anybody writes.
- One's own meaning is marked on one's own phone and cannot be voted for: here nobody looks over a shoulder.
- The host opens and leads on; «Не чекати решти» once more than half are ready.
- Who comes later votes from the next word on.

## 4. The look

- **The decoy duck** («підсадна качка»): among the wooden ones on the pond there is one that lives, and it looks like the others. The real meaning is that duck.
- **The colour: turquoise**, a pond in the morning; dark teal for writing.
- **The picture**: wooden ducks on the water, all alike, straight cuts for feathers; one has gone head down after its dinner, and only its rings move the water. The coral is its feet. On the opening pages a decoy stands over a made-up meaning and the living one over the truth.
- **State, not decoration**: a duck for every meaning that has been written. On the points page nothing swims.

## 5. The words

About 315 Ukrainian words that are in the dictionaries and hardly in anybody's head: things of the old household, clothes, crafts, weather, people. Every one is checked against a dictionary, and the meaning is told in our own words in the length a player would write (up to 90 letters), so the real one is not known by its manner. No insults, nothing of the body, no war, no word whose sound gives it away. A list with the memory of `core/logic/deck.ts`.

`npm run check:content` holds the form: a capital letter, no full stop, 12–90 letters, the word itself does not stand in its meaning, no two alike.

## 6. State

The round of making up, voting and opening, its pages and its room are `src/core/bluff/`, shared with «Брехалище» (`22-fibs.md`).

`balderdash:setup`, `balderdash:game`, `balderdash:draft`, `balderdash:room`, `balderdash:seen`.

## 7. What the reading of v1 changed

| Problem | Answer |
|---|---|
| v1 gave the phone round a second time for a secret vote | half of the fun is seeing who points where; one screen |
| v1 let three players choose among three fakes and the truth | one of them is their own, one in three is no puzzle; five at least |
| v1 opened everything one by one | only what somebody believed, and the truth |
| v1 gave the app's meanings dictionary style («Те саме, що …») | known at once; all are written like a player's |
| v1 said «не можна голосувати за себе» on the shared list | it would show whose line it is |
