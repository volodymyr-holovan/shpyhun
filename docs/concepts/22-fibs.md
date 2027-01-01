# «Брехалище»: a true fact nobody believes, with a gap in it

Status: v2, 31 December 2026. The game id, folder and storage prefix are `fibs`. **The game is called «Брехалище»**, the owner's own name for it: a request goes before the rule that games of others keep their Latin names. The idea is known from Fibbage (Jackbox Games, 2014) and from the parlour game behind it; the search in the menu knows both. Every fact, lie, text and drawing is ours.

## 0. What it is

Somebody chooses a category. Everybody reads a true fact that is hard to believe, with a gap: «2014 року кандидатом у президенти України висунули чоловіка на ім’я ___». Everybody fills the gap with a lie. The truth is mixed in, all is read aloud, and everybody votes for what they believe.

It is the sister of «17%» (`21-balderdash.md`): there one invents what a word means, here one invents what happened. Both stand on `src/core/bluff/`: the round of making up, reading, voting and opening, its pages and its room.

## 1. Rules

- **Players: 3–10**, on one phone and in a room. The app holds the facts, so everybody plays.
- **One after another chooses the category**: six are offered, six others at a tap, 26 in all. A category that has been played does not come again in this game.
- **Points**: 2 for finding the truth, 1 for everybody who believed your lie.
- **Everybody chooses once** (twice at a table of three or four; one, two or three times if one likes), so nobody has more turns than another. A table of points after each fact.
- If somebody knows the answer, the table takes another fact of the same category.
- **At least five answers lie on the table.** With three or four players, or when somebody gives nothing, the app adds lies prepared for this very fact. Nobody gets points for those.
- **Whoever writes the truth, or nearly, is asked for something else** (§4).
- Two players with the same lie share it: both get the points. Whoever writes nothing still votes.

## 2. One phone

| Screen | What is there |
|---|---|
| Setup | the number of players; clauses: how many facts (3, 5 or 8; until 1.12 how often everybody chooses, which made long games of many people), the names |
| The category | «Обирає Оля», six slips, «Інші категорії» |
| The fact | large, for everybody; «Інший факт», «Брешемо» |
| Cover, writing | the fact, a field for up to 40 letters, «Передати» |
| Reading, the vote, opening, the points | as in «17%» (`21-balderdash.md` §2); on the last page of an opening the truth stands in its gap |

- Every answer begins with a capital letter and has no full stop, so a hand does not betray itself.
- ⋯: «Інший факт» (while lies are written; asks first, for it throws away what has been written), «Пропустити чергу», «Змінити гравців», «Закінчити гру», «Вийти з гри».
- Secrecy: cover and hand-over as everywhere. The fact, the reading and the vote are for all.

## 3. The look

- **«Собака бреше — вітер носить»**: in Ukrainian a dog that barks and a man who lies do the same thing. The pack sits and barks; one of them is a cat with dog's ears tied on. It tells the truth.
- **The colour: a fox's red-brown** (`#a94726`), deep (`#55200f`) once lies are written.
- **State, not decoration**: a head barks for everybody who has given their lie. On the opening pages a dog sits over a lie, the cat over the truth, its ears off.

## 4. Too near the truth

`src/games/fibs/logic/close.ts`, on the player's own phone, while «Передати» is pressed: «Це майже правда. Вигадай інше.» The lie stays in the field.

- Compared with the answer and with every other way to say it that the fact carries (synonyms, other cases, the original spelling).
- Forgiven: case, apostrophes, other endings, a slip of the finger (one in a short word, three in a long one), one word for two, Latin letters for Ukrainian ones («darth vader»).
- **Never for a word that is in the fact or in a prepared lie**: «синдром Гомера» is a good lie about «синдром Антона».
- **In doubt it is close**: a wrong alarm costs one more idea, a missed one puts the truth on the table twice. If it does happen, both lines are the truth and nobody is robbed: the second is not laid out, and its writer votes for the first like the rest.
- The warning tells the writer something, and that is fair: who hits the truth by themselves has earned the two points.

## 5. The facts

`docs/facts/README.md` is the brief: what makes a good fact, what does not go in, the form of a line. In short: true, hard to believe, hard to guess, four lies as good as the truth, told as one tells a friend; no war, no cruelty, nobody mocked.

- **Every line carries its source and the words that prove it.** `node scripts/facts-check.mjs <category>` opens the source and prints the passage; somebody has read it against the line, and a second reader once more.
- `npm run facts` writes the game's files (`src/games/fibs/content/uk/<category>.txt`): fact, answer, other ways to say it, lies. The sources stay in the repository.
- `npm run check:content` holds the form, that no prepared lie is itself too near the truth, that the files are in step, at least 70 facts in a category and 2000 in all.
- Each category is a chunk of its own: the first screen loads nothing, the six offered are fetched while one chooses, and the service worker keeps all of them for the game without a network.
- Facts already played do not come back until the category is through (`core/logic/deck.ts`, one memory for a category).

## 6. A room

- The one whose turn it is chooses on their own phone, which draws the fact and sends it with its answer and lies; the others see who is choosing. **If they are gone, the admin has «Оберу я».**
- All write at the same time. The fact stands on the cover, so everybody has it before anybody writes. Who is ready is seen, not what.
- «Знаю відповідь» on every phone until the first lie is given: the room gets another fact at once.
- Vote, opening, waiting and coming later as in «17%» (`21-balderdash.md` §3).
- The state of a room travels whole, encrypted, to every phone of the room; `viewFor` keeps the answer, the authors and the votes from the screen until it is time.

## 7. State

`fibs:setup`, `fibs:game`, `fibs:draft`, `fibs:room`, `fibs:seen` (which facts have been played). Room tag `fibs-1`.

## 8. What the reading of v1 changed

| Problem | Answer |
|---|---|
| v1 let everybody choose among all 26 categories | a list to scroll at the start of every round; six slips, and six others |
| v1 gave a game a number of rounds | ten players and five rounds: half the table never chooses; the clause then said how often everybody does, and since 1.12 the number of facts again, for games had grown too long |
| v1 let the app only compare with the answer | «Vader» for «Дарт Вейдер» came through; every fact carries the other ways to say it |
| v1 warned while one was typing | whoever types slowly could feel for the truth letter by letter; the warning comes only with «Передати» |
| v1 had a year or a number for an answer now and then | nobody can lie well about a number; at most six in a category, and only where its size is the wonder |
