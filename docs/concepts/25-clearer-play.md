# 1.12: play that explains itself, rooms from the menu, German

Status: built as 1.12.0; where the building changed the plan, see §11. The owner's request after 1.11.0, built on what real groups ran into. Work is on `main`; the German version (`24-german.md`) is merged in.

## 1. The phone never shows what its taker must not see

What happened: in «Just One» the last writer hands the phone «to everybody», it is turned to the table, and the one who guesses reads the hints that were meant to be checked without them. The word is spoilt.

**Rule for every game on one phone.** After a secret screen comes a cover that names the next person, and behind the cover is only what *that person* may see. A screen «for everybody but one» does not exist on one phone: people do turn the phone to the table.

- **Just One**: no page of checking any more. The app strikes out alike hints itself; the phone goes from the last writer to the cover «*Name* вгадує» and straight to the guessing. What the app missed is settled when the word is open: there every hint can be tapped (a guess won by a doubled hint is the table's decision). Saved games that stand in `check` go on to `guess`.
- **All other games** are gone through step by step for the same fault (who holds the phone, who looks, what is on it): the deal, the turn, the page after the last person, the end, the way back into a game that was put away.

## 2. Shorter games, and an end at any time

- The usual length aims at **15 to 20 minutes**: fewer rounds by default in Just One, «17%», «Брехалище», Alias, Codenames (one board), «Зайвий художник», «Зіпсований телефон». The old lengths stay as a choice.
- **«Завершити й порахувати»** stands where the course of the game is shown (§3) and on every page between two rounds, not only in ⋯. It is a full end: places, winners, the same last page; with a round that is not finished, that round does not count. Before the first finished round it leads to the setup, as today.

## 3. The course of the game: a strip at the top

One component in `src/core/ui` for all games that go by rounds or turns:

- a row under the top band that can be swiped: a few past rounds (with what came out: word, points, who), the one being played, all that come (who will write, guess, explain);
- the present one is always in view and the largest; past ones are tones of the game's ground, coming ones are only names;
- a tap opens the sheet «Перебіг гри»: all rounds, the points, and «Завершити й порахувати»;
- it never tells a secret: only what the whole table knows already. On a page with an open secret it stays, without tapping (on one phone; in a room the secret is on the player's own).

**Everybody in the list**: on the cover and on the card of a player, a row with all players in their order: who has had the phone, who has it now, who is next. In a room the same row tells who is ready.

## 4. Rooms without choosing a game first

- On top of the menu, beside the search: **«Увійти в кімнату»**. A sheet with one field for the code; the room says which game it is, and the app opens it. Here also **«Повернутися до кімнати»** with the code, for as long as the saved room is alive, also after the player left with the button.
- **«Нова гра» leads to both ways of playing.** People look for the room there. So the setup begins with a choice in one row: «Один телефон» | «У кожного свій». One phone is chosen already, so nobody needs a tap more (rule 1 of CLAUDE.md); the other opens a new room with the same settings. The white button on a game's start screen stays.

## 5. The menu's top

Not slate any more: warm paper, dark letters, the yolk only where one acts. The strips of colour below then begin on a light ground, like the cuttings they are.

## 6. German

- The app speaks German where the phone does, or where it is chosen in the settings (Українська, Deutsch). Ukrainian stays what it is for everybody else.
- Texts are those of `german-review-1`; the corrections of the reviewer come in later by §6 of `24-german.md`. New messages are written in both languages at once and count as unchecked.
- A game without German («Брехалище») stands in the German menu in grey, cannot be opened and wears «Noch in Arbeit».
- **English and Russian are only begun** (the owner's wish of the same evening; English has its games since January 2027, `26-english.md`): the menu, the settings and the rooms speak them, every game stands in grey as not translated. Over the games the menu says so and offers, in one tap, the languages that can be played. Inside a game everything is still Ukrainian, which a guest in somebody's room sees.
- **The first start is in the language of the phone**, the web version's in that of the browser; a phone whose languages the app does not speak gets English. From the first choice in the settings on it is the chosen one. Whoever played before 1.12 goes on in Ukrainian.
- **The switch** is the first thing in the settings: four large buttons, every language by its own name, the one in use marked, «ігри ще не перекладено» under the two that are only begun.

## 7. Feedback

«Відгук» in the settings and at the end of a game: two ways, «Розповісти про гру» and «Повідомити про помилку». They open a Google form in the browser, in the language of the interface: two forms for each of the four languages, eight in all (`src/core/platform/forms.ts`; the forms of 1.12.0 were two for everybody and stay open for those who have that version). The version, the kind of device and the game are filled in beforehand and can be read there. The forms are copies of one, so the fields have the same numbers; the answers about games are the titles of the games letter for letter, so a renamed game has to be renamed in its form too. Nothing is sent by the app itself. The form for bugs takes screenshots and videos, for which Google wants a sign-in; the sheet says so. No other data: rule 5 of CLAUDE.md stays true, and the privacy notes name the forms.

## 8. Patch notes

- After an update the menu shows one quiet strip: what is new in this version, with «Подивитися» and ×. It never opens by itself over anything and is gone after one of the two.
- **1.12**: pages to swipe, each novelty shown moving and told in a sentence or two. Its hero is the language: words in two languages changing places, cut of paper like everything else; no animals. Under `prefers-reduced-motion` the pages stand still.
- All versions are in the settings, «Що нового»; the older ones as plain lists.
- From now on a version without its notes in every language does not pass the tests (`tests/unit/news.test.ts`), so it cannot be released.

## 9. Play Market

Made ready, not sent: an `.aab` of its own flavour **without the updater** (Google forbids apps that install themselves: no `REQUEST_INSTALL_PACKAGES`, no download), the target API Google asks for, a privacy page in Ukrainian, German and English, the answers for data safety and the content rating, texts and pictures of the store page. What only the owner can do: the account and its fee, the test with enough testers, the decision about **names of others' games** (Alias, Just One, Codenames are registered names; a store page with them can be taken down).

## 10. Order of work

1. German on, grey games. 2. §1. 3. §2. 4. §4 and §5. 5. §3. 6. §7. 7. §8. 8. §9. 9. Critics, sweeps in both languages, device tests, release 1.12.0.

## 11. As built

- **The strip** is on the pages of a game on one phone, save where a clock or a word needs the band (the turn in Alias, drawing in «Зіпсований телефон», the writing in «17%»: the row of people stands under the cover there); rooms have it in the band of the table, except Mafia, Bunker and Spy: there each player's own phone already says what to do, and the band has no room for more. On the cover and the card of a deal the strip is the list of people. In Alias the line under the team's name says where the game stands (the hat, an extra circle) when there is something to say.
- **The list behind it** says what the strip has no room for: the word that was guessed, «Раунд 2 із 3»; where nothing but a number is known («17%», «Брехалище») it is the line «Слово 2 із 3» and the points.
- **Early end.** Every game on one phone ends with winners from the strip, from ⋯ and, in «17%» and «Брехалище», beside «Далі» on the page of points. In rooms the admin may now also end Codenames and «Зайвий художник»; Mafia ended after the deal has a winner.
- **Lengths.** «17%» 3 words (5, 8), Just One 7 (5, 13), «Брехалище» 3 facts (5, 8) instead of circles, «Бункер» always three rounds unless five are chosen. Alias, «Зіпсований телефон», «Зайвий художник» and Codenames keep theirs: one game of them is already short.
- **Rooms.** «Кімната» beside the search. A code is asked through «Шпигун», which learns which game's room it is and leads there. × on the notice of the menu only hides it; «Кімната» still leads back.
- **The top of the menu** is the warm paper of the cuttings, and on light paper the action is a dark cut with yolk letters, as on the bright grounds of the games (`tests/unit/palette.test.ts`).
- **German for those who already play.** The app used to speak Ukrainian on every phone. An update does not change that: whoever had the app before 1.12.0 stays with Ukrainian, and the notes offer the switch. Only a new installation follows the phone.
- **Patch notes.** The hero of 1.12 are the two dots that jump from «Ї» to «Ü». The pictures are letters cut of paper, move three times and rest.
- **Feedback** is in the settings, in ⋯ of every game, on the last page of a game and in the sheet of a room's connection.
