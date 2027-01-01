# 1.12: play that explains itself, rooms from the menu, German

Status: v1, 1 January 2027, before any code. The owner's request after 1.11.0, built on what real groups ran into. Work is on `main`; the German version (`24-german.md`) is merged in.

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
- it never tells a secret: only what the whole table knows already. On a page with an open secret it stays, without tapping.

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

## 7. Feedback

«Відгук» in the settings and at the end of a game: two ways, «Розповісти про гру» and «Повідомити про помилку». They open two Google forms in the browser; the version and the kind of device are filled in beforehand and can be read there. Nothing is sent by the app itself. The form for bugs takes screenshots and videos, for which Google wants a sign-in; the sheet says so. No other data: rule 5 of CLAUDE.md stays true, and the privacy notes name the forms.

## 8. Patch notes

- After an update the menu shows one quiet strip: what is new in this version, with «Подивитися» and ×. It never opens by itself over anything and is gone after one of the two.
- **1.12**: pages to swipe, each novelty shown moving and told in a sentence or two. Its hero is the language: words in two languages changing places, cut of paper like everything else; no animals. Under `prefers-reduced-motion` the pages stand still.
- All versions are in the settings, «Що нового»; the older ones as plain lists.
- From now on a release without its notes does not build (`scripts/check-content.mjs`).

## 9. Play Market

Made ready, not sent: an `.aab` of its own flavour **without the updater** (Google forbids apps that install themselves: no `REQUEST_INSTALL_PACKAGES`, no download), the target API Google asks for, a privacy page in Ukrainian, German and English, the answers for data safety and the content rating, texts and pictures of the store page. What only the owner can do: the account and its fee, the test with enough testers, the decision about **names of others' games** (Alias, Just One, Codenames are registered names; a store page with them can be taken down).

## 10. Order of work

1. German on, grey games. 2. §1. 3. §2. 4. §4 and §5. 5. §3. 6. §7. 7. §8. 8. §9. 9. Critics, sweeps in both languages, device tests, release 1.12.0.
