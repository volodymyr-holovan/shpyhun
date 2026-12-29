# «Just One»: everybody helps one, and the same hint twice helps nobody

Status: v2, 29 December 2026. The game id, folder and storage prefix are `justone`. Asked for by the owner («Одна підказка»), who wants the games under their original names.

## 0. What it is

Everybody but one knows a word. Each writes a hint of one word. Hints that are alike knock one another out, and the one who guesses sees only what is left. So a hint has to be near enough to help and odd enough to be alone.

«Just One» is a board game by Ludovic Roudy and Bruno Sautter (Repos Production, 2018). The name is theirs and is used the way «Alias» is; the words, the texts, the drawings and the flow here are ours. The owner thought one phone would not do. It does: the phone goes round, as in «Зіпсований телефон».

## 1. Rules

- **Players: 3–12**, on one phone and in a room. All against the pack, nobody against anybody.
- A game is **13 words** (7 or 21 if one likes). Each word has another guesser, in the order of the table.
- Everybody else writes a hint: one word, no translation, no part of the word itself.
- **Hints that are alike go out**, before the guesser sees anything.
- The guesser says one answer, or passes. Right: a word won. A pass: this word is lost. Wrong: this word and the next one.
- With three players everybody writes **two** hints, or there is hardly anything to look at.

## 2. One phone

| Screen | What is there |
|---|---|
| Setup | the number of players; clauses: how many words, the names |
| Cover | the name of the writer; «Вгадує Оля»; the bridge with its planks |
| Writing | the word, a line (two with three players), «Передати» |
| Check, on a cover first | «Усі, крім Олі»: the word and all hints with their authors; those alike are out already |
| Guessing | for everybody: the hints that are left, how many went out; «Пасую», «Показати слово» |
| The answer | the word, all hints; «Не вгадано», «Вгадано» |
| The end | «Вгадано 9 із 13», the words one by one |

- **The first writer** may take another word until something is written; for later ones it is in ⋯, and the writing starts again.
- **The app strikes, people decide.** Alike are the same letters without case, apostrophe, hyphen and doubled spaces, and forms of one word by their stem (the search's stemmer, `core/logic/find.ts`): «зірка» and «зірки». A hint that contains the word itself goes out as well. Everything else is the table's: a tap puts a hint out or back.
- **No page that says «дай телефон Олі».** The button is called «Показати Олі», and what follows is no secret from anybody.
- **The verdict takes one tap** and leads straight to the next cover, where the bridge has grown. A slip of the finger: ⋯ «Виправити попереднє слово», until the first hint is written.
- Secrecy is Spy's: cover, a tap to open, «Передати» hides and hands over, blur and a minute untouched close it, screenshots are blocked while the word is a secret.

## 3. A room

- Writers write at the same time, the guesser sees who is ready. The host has «Не чекати решти» once more than half are.
- The writers see all hints together; anybody of them may strike or restore one, and anybody may press «Показати Олі». It is one list, and the last tap counts, as at a table.
- The guesser says the answer aloud or in the call. The writers have «Вгадано» and «Не вгадано», the guesser has «Пасую».
- Then all see the word and everything that was written, and the host leads on.
- If the guesser leaves, the word goes back to the pack and the next one guesses. Who comes later joins with the next word.

## 4. The look

- **The tale: two stubborn goats on a narrow bridge.** Neither gives way, both fall in. That is exactly what two equal hints do.
- **The colour: lilac**, a dry one, and aubergine when the words are dealt. No other game has it.
- **The picture**: a plank bridge over water, two white goats head to head, a coral bell on the collar of one.
- **State, not decoration**: the bridge has a plank for every word of the game. A guessed one lies there, a lost one is a gap, those to come are a tone. A hint that is out loses its paper: it stays as text on the ground, its line drawn through.

## 5. Words

About 600 nouns everybody knows and everybody can say something different about: «маяк», «пиріг», «тінь». None that has one obvious partner only, no names of brands, no war, nothing local. A list of its own with the memory of `core/logic/deck.ts`; new words go to the end.

## 6. State

`justone:setup`, `justone:game` (written at every step), `justone:draft` (what the holder of the phone has typed), `justone:room` (the same in a room), `justone:seen` (installed app only).

## 7. What the reading of v1 changed

| Problem | Answer |
|---|---|
| v1 had a page after every verdict with the score | thirteen extra taps; the bridge on the cover says it |
| v1 only struck equal letters | «зірка» and «зірки» are the commonest pair of all; stems |
| v1 let the app refuse a hint with a space | «Гаррі Поттер» and «Нью-Йорк» are one word at every table |
| v1 let the host alone check the hints in a room | the host may be the one who guesses |
| v1 took one more word back when the last answer was wrong | it needs a paragraph to explain and changes nothing one feels |
| v1 showed authors only after the answer | the writers check together, and a name settles an argument; the guesser sees no names |
