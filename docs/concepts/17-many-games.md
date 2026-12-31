# The menu when there are thirty games

Status: v4, 28 December 2026, built. Six games fit one screen. This says what happens after that; the code is ready and takes over by itself (§6). v3 added the search that understands a description (§5) and gave it a place already today; v4 is what building it changed (§8).

Concepts of another menu, for the owner to choose from: `23-menu-concepts.md`.

## 1. What people ask at that moment

Somebody holds the phone and the table waits. The questions, in the order they come up:

1. **How many are we?** Nine people cannot play a game for six. This one rules out half of a long list, and the app usually knows the answer: the number was said in the last game.
2. **The one we always play.** Most evenings start with a known game.
3. **What are we in the mood for?** To argue, to draw, to explain words, to be quiet.
4. **That one, what was it called?** Search.

A shop window (new, popular, recommended) answers none of them. There are no accounts and no statistics here, so there is nothing to recommend from either.

## 2. Up to twelve games: the picture of all of them

Fields of colour that fill the screen, always in the same order: a hand learns where a game is. Above them one line on slate: a search field «Знайти гру» and the app's own buttons. The field opens the page of §3, where the same field stands in the same place with the cursor in it. Two fields to a row on a phone, three from 560 px; what does not fill a row stands first and wider. Each is a poster: the words in the upper left corner, the whole picture in the lower right one. A wire or a hill may run on past the edge, an animal is never cut (the owner's remark on 1.9, where it was). Type and picture follow the height of a row (`--row` in `menu.css`), so six games or twelve look right on a short phone and on a tall one.

## 3. The page of games

Behind that field today; the menu itself from the thirteenth game on (`core/screens/Games.tsx`). One page that scrolls, from the top:

- **The line for finding**, always in view.
- **One row of chips**, in view with it: «Скільки нас?» (opens the number, then reads «Нас 7»), a star for favourites (once there is one), and «Які ігри», a sheet with the kinds (one at a time) and the tags (any number together). What is chosen is named on the chip, «Малюнки, тихі», in the paper colour: yellow stays «act here». The sheet offers only what would change something and says how many games are left before it closes.
- **The shelves**, when nothing is chosen: «Ваші» (an unfinished game first, then favourites, then the last ones played; six at most and never more than a third of all), then one shelf per kind.
- **One flat list** as soon as a chip or a word is chosen: the names of shelves would only cut it up.

The number of people said here is the number in every game (`core/state/table.ts`), and the other way round: the sheet opens on the number that the last game had.

A game is the same field of colour as on the menu, only of one height (104 px): name, «3–12 гравців», picture. One column on a phone, two from 560 px, three from 1100 px. Fields touch one another; a shelf's name stands on the slate between them. A star at the right marks a favourite: a button of its own beside the big one, never on top of it.

«Back» from a game finds the page as it was: the words, the chips, the place. Favourites and the last twelve games played are kept on the phone (`core:games`) and go nowhere.

## 4. Kinds and tags

Every game has **one kind**, the shelf it stands on:

| Kind | Now |
|---|---|
| `roles`: ролі й блеф | «Шпигун», «Мафія» |
| `talk`: суперечки | «Бункер» |
| `words`: слова | «Alias» |
| `draw`: малюнки | «Зайвий художник», «Зіпсований телефон» |
| `quiz`: знання · `moves`: рухи · `cards`: карти й кубики | later |

A kind appears when a game has it. **Tags** are finer and only for search and the line under a name: `teams`, `quiet`, `loud`, `kids`, `short`, `long`, `adult`, `hidden` (somebody has a secret), `host` (somebody leads). Tags are ids in the code; their words come with the search, so «командні», «в командах» and «команда» all find Alias.

`GameDefinition` says `kind` and `tags`; the words by which a game is found are in its `find.ts` (§5).

## 5. Search

One field for everything: a name, a name with mistakes, «гра де треба малювати», «та де біла ворона», «нас восьмеро, хочемо щось спокійне без малювання». `core/logic/find.ts` is pure code without a network or a model: everything it knows is a small index made of the games' own texts, so it works offline and answers between two letters.

**What it reads.** Every game has fields, each with a weight: its name (10), other names people use (8; the words of a longer one 4.5 each), its kind and tags with their synonyms (5), what it is about (3), how it looks: the colour, the animal, what is in the picture (3), and what one does in it (3). They are written by hand in `src/games/<id>/i18n/<lang>/find.ts`, the way people would say it; `src/i18n/find/<lang>.ts` puts them together into one chunk, which comes with the page of games.

**What it does with the words typed.**

1. Folds letters: case, apostrophes, ґ/г, й/и, ї/і, ё/е.
2. Takes out what is about people and time: «нас 7», «вдвох», «на п’ятьох», «для великої компанії», «хвилин на десять». A game that cannot seat that many is not an answer. A number with a percent sign is a name («17%»); «17» alone is both, so that game stands before those for seventeen.
3. Notes what is not wanted: «без малювання», «не карти». «Не» alone rules a game out only when it names a kind of game: «один не знає слова» describes one.
4. Drops the words that say nothing («гра», «хочу», «щось», «та де»), and cuts endings: «малювати», «малюнок», «малюємо» are one stem.
5. Looks up each stem in the index: exact, the beginning of a word (from four letters on: three begin too many), one or two wrong, missing or swapped letters (more in a longer word). A stem of three letters is too short for a mistake, so when nothing is near, the whole words are compared: «мофія» is «мафія». And when still little came of it, the same text typed on the other keyboard layout («igbuey») or in Latin letters («shpyhun»).
6. Adds up: how rare the word is × how near it is × the weight of the field. A word that fits every game says little, a word of one game says nearly all.
7. Turns the sums into **probabilities**. «None of them» is one of the candidates and has a share of its own, so a text about something else ends with nothing found instead of a wrong guess.

**What one sees.** The games in the order of probability, the unlikely ones (twenty times less likely than the first) not at all, and under a name the words that led there. A number in the text fills the chip «Нас 8». No percentages: they would be a decoration. Nothing found: «Такої гри ще немає», and if the text named a number or something unwanted, under it the games that at least suit that.

**Speed.** The index is built once, a moment after the page opens; what a word matches is remembered between letters. With 36 games a letter takes about a millisecond on this computer, so some ten on an old phone; text over 400 characters is cut. `tests/unit/find.test.ts` holds the examples, every single slip of the finger in every name (3,300 of them) and the time.

**Languages.** Folding, stems, number words and words that say nothing are a small table per language next to the texts; the arithmetic is the same for all.

## 6. When it takes over

`FIELDS_MAX = 12` in `core/logic/shelf.ts` (8 until the fields stood two to a row). Up to twelve games the menu is the picture we have and the page of games is behind its search field; from the thirteenth on it is the menu, and the start waits for its chunk. Until then the chunk (6 KB, and 4.5 KB of words) comes in an idle moment after the first paint. The layout sweep shows it already with thirty-six games, thirty of them stand-ins (`menu-many*`, `scripts/sweep/menu-states.mjs`), on every screen size with everything else.

## 7. What else thirty games need

| | Now | Rule |
|---|---|---|
| First script | done ahead of time: a game's state is a chunk of its own, the start has only names, pictures and colours (6 games: 106 → 48 KB) | about 1.5 KB for every further game; a game left unfinished, known by its storage key, is woken before the menu is drawn |
| Background loading | all games are fetched after the first paint | at twelve: favourites and the last three; the rest at the tap. The service worker still stores all for offline use |
| Colours | one per game | a family of twelve grounds; a colour may come twice, never side by side, and the palette test knows the family |
| Pictures | in the first script, the parts only a game's own screens draw come with them | a field off the screen is not painted (`content-visibility`, done) |
| Android | one APK | fine up to about 20 MB; recordings are what weighs, and they are per game and language |
| Several people working | a game touches the registry, routes, catalog type | the registry is the only list; everything else asks it |

## 8. What reading and building it changed

| Problem | Answer |
|---|---|
| v1 turned the menu into categories to open one by one | two taps and a blind choice; shelves on one page show everything |
| v1 put stars and search on today's menu | six games are all in view; one icon leads there, the pictures keep the room |
| v2 searched by names only, one wrong letter at most | people remember a picture or what they did, not a name; §5 reads descriptions and long texts |
| v1 had chips in a line that scrolls sideways | the app has no sideways scrolling anywhere; two rows hold what is needed |
| v1 sorted by «popular» | nobody counts anything here; the phone's own last games say more |
| v1 allowed several kinds per game | then a shelf repeats games and «one of thirty» becomes «one of fifty»; tags carry the rest |
| v3 put a magnifier among the buttons in the first field | it lay on the crow, white on white, and the web version has three buttons there; a line of its own holds them all and shows that there is a search |
| v3 had a chip for every kind, two rows of them | with tags that would be four; a sheet has room for both and says how many games are left |
| v3 had no word for «nothing like it, but these suit eight people» | the page shows them under that sentence |
