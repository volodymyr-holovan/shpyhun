# Concept 14: «Схоже слово», a third way to play «Шпигун»

Status: built, December 2026. One phone only.

## 1. Rules

Everybody gets a word. The spy's is a little different: the table has «Кава», the spy has «Чай». **Nobody knows who the spy is, the spy included.** Round the table, everybody says one word about their own; then the table votes. The spy who was found may still name the word of the others and win. Whoever works out earlier that the odd word is theirs may stop the round and name it, as in the other two modes.

The mechanic is a common party genre (`docs/research/growth.md`, candidate 2). The pairs, the texts and the flow are ours.

## 2. Why a mode and not a game

The deal, the round, the clock, the vote and the two closed answers are the same. What differs is one line on the card. A sixth field in the menu would promise more than there is.

## 3. What changes

| Screen | Change |
|---|---|
| Setup | A third choice in «Як граємо». The clause reads «У шпигуна схоже слово». Sets and the two agreements about what a spy knows do not apply, so their lines are not there |
| Card | The word; «У когось слово трохи інше.»; «Може, саме в тебе. Говори натяками.» The same for everybody |
| Round | No «Локації»: a list with both words in it would tell the spy everything. «Моє слово» instead of «Моя роль» |
| End | «Шпигун» with «зі словом «Чай»», and «Слово решти» |

## 4. Secrecy

- The card says nothing about the role, because the app may not hint: no other colour, no other line, no other screen reader text.
- **The size of the letters may not tell either.** The deal fits all cards of a round to the longest text. With only two words, a short word in small letters would say «the other one is longer». So the size is fitted to the whole bank of words, and it is the same in every round.
- **Nor may the number of lines.** The card puts a word to a line, so both sides of a pair have the same number of words: with one line against two, a glance at the odd card across the table names the spy.
- A spy starts the round as often as anybody. In associations the spy starts half as often, because the first word leans on nothing; here everybody has a word to lean on.
- Several spies share one word and do not know one another.

## 5. Words

`src/games/spy/content/near-uk.ts`: pairs of common things. A good pair shares most of its associations and differs in some, so that two honest rounds of words are needed. Either side may go to the spy. No word with a second meaning («Бабка», «Батарея»): its owner would talk about another thing altogether. Every word stands in one pair only. `npm run check:content` checks spelling marks, length, repeats, the number of words and words with the same beginning inside a pair.

The history keeps the last pairs together with the last locations, and a recent pair is seven times less likely.

## 6. Not now

- **Online.** An older app in the room would read the mode as associations and show «Ти шпигун» to the one person who must not know. It needs a version gate first. The room keeps playing associations when this mode is chosen on the admin's phone.
- **Own pairs.** Sets hold single words; a pair needs its own editor and its own export format.
