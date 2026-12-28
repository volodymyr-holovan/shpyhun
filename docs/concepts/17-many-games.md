# The menu when there are thirty games

Status: v3, 28 December 2026. Six games fit one screen. This says what happens after that; the code is ready and takes over by itself (§6). v3 adds the search that understands a description (§5) and gives it a place already today.

## 1. What people ask at that moment

Somebody holds the phone and the table waits. The questions, in the order they come up:

1. **How many are we?** Nine people cannot play a game for six. This one rules out half of a long list, and the app usually knows the answer: the number was said in the last game.
2. **The one we always play.** Most evenings start with a known game.
3. **What are we in the mood for?** To argue, to draw, to explain words, to be quiet.
4. **That one, what was it called?** Search.

A shop window (new, popular, recommended) answers none of them. There are no accounts and no statistics here, so there is nothing to recommend from either.

## 2. Up to eight games: as now

Fields of colour that fill the screen, always in the same order: a hand learns where a game is. The one addition is a magnifier among the app's own buttons. It opens the page of §3, where people can say what they feel like, ask for games for seven, or mark a favourite. Whoever does not need it never sees more than an icon.

## 3. The page of games

Behind the magnifier today; the menu itself from the ninth game on. One page that scrolls, from the top:

- **A line for finding**: a field «Знайти гру» and the app's own two buttons.
- **Chips**, two rows at most: «Нас 7» (only games for that many; a tap opens the number), «Улюблені» (once there is one), then the kinds of game. One kind at a time; «Нас» and «Улюблені» combine with it. Chips that would show nothing are not there.
- **The shelves**, when nothing is chosen: «Ваші» (an unfinished game first, then favourites, then the last ones played, six at most), then one shelf per kind.
- **One flat list** as soon as a chip or a word is chosen: the names of shelves would only cut it up.

A game is the same field of colour as today, only of one height (104 px): picture on the right, name, «3–12 гравців». One column on a phone, two from 560 px, three from 900 px. Fields touch one another; a shelf's name stands on the slate between them.

A star in the corner of a field marks a favourite. It is a button of its own, 48 px, away from where a thumb scrolls.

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

**What it reads.** Every game has fields, each with a weight: its name (10), other names people use (8), its kind and tags with their synonyms (5), what it is about (3), how it looks: the colour, the animal, what is in the picture (3), and what one does in it (2). They are written by hand in `src/games/<id>/i18n/<lang>/find.ts`, the way people would say it, and come as one chunk when the page of games opens.

**What it does with the words typed.**

1. Folds letters: case, apostrophes, ґ/г, й/и, ї/і, ё/е.
2. Takes out what is about people and time: «нас 7», «вдвох», «на п’ятьох», «для великої компанії», «хвилин на десять». A game that cannot seat that many is not an answer.
3. Notes what is not wanted: «без малювання», «не карти».
4. Drops the words that say nothing («гра», «хочу», «щось», «та де»), and cuts endings: «малювати», «малюнок», «малюємо» are one stem.
5. Looks up each stem in the index: exact, the beginning of a word, one or two wrong, missing or swapped letters (more in a longer word), and, when nothing is near, the same word typed on the other keyboard layout («ifgbh») or in Latin letters («shpyhun»).
6. Adds up: how rare the word is × how near it is × the weight of the field. A word that fits every game says little, a word of one game says nearly all.
7. Turns the sums into **probabilities**. «None of them» is one of the candidates and has a share of its own, so a text about something else ends with nothing found instead of a wrong guess.

**What one sees.** The games in the order of probability, the unlikely ones not at all, and under a name the words that led there. No percentages: they would be a decoration. Nothing found: «Такої гри ще немає» and the chips stay where they were.

**Speed.** The index is built once, in the first idle moment after the page opens; what a word matches is remembered between letters. Target: under 5 ms per letter with 36 games on this computer, about 30 ms on an old phone, and text over 400 characters is cut. `tests/unit/find.test.ts` holds the examples and the time.

**Languages.** Folding, stems, number words and words that say nothing are a small table per language next to the texts; the arithmetic is the same for all.

## 6. When it takes over

`FIELDS_MAX = 8` in `core/logic/shelf.ts`. Up to eight games the menu is the picture we have and the page of games is behind the magnifier; from the ninth on it is the menu. It is a chunk of its own that comes with the first tap, or in an idle moment. The dev server shows it today with thirty-six games (`menu-many` in the layout sweep), so it is checked on every screen size with everything else.

## 7. What else thirty games need

| | Now | Rule |
|---|---|---|
| First script | each game's state is read at the start (6 games: 97 KB) | at twelve games `boot` moves into the game's chunk; what the menu needs, «is something unfinished», becomes one small key `core:open` that games write |
| Background loading | all games are fetched after the first paint | at twelve: favourites and the last three; the rest at the tap. The service worker still stores all for offline use |
| Colours | one per game | a family of twelve grounds; a colour may come twice, never side by side, and the palette test knows the family |
| Pictures | in the first script | from the ninth game a picture off the screen is not drawn (`content-visibility`) |
| Android | one APK | fine up to about 20 MB; recordings are what weighs, and they are per game and language |
| Several people working | a game touches the registry, routes, catalog type | the registry is the only list; everything else asks it |

## 8. What the reading of v1 changed

| Problem | Answer |
|---|---|
| v1 turned the menu into categories to open one by one | two taps and a blind choice; shelves on one page show everything |
| v1 put stars and search on today's menu | six games are all in view; one icon leads there, the pictures keep the room |
| v2 searched by names only, one wrong letter at most | people remember a picture or what they did, not a name; §5 reads descriptions and long texts |
| v1 had chips in a line that scrolls sideways | the app has no sideways scrolling anywhere; two rows hold what is needed |
| v1 sorted by «popular» | nobody counts anything here; the phone's own last games say more |
| v1 allowed several kinds per game | then a shelf repeats games and «one of thirty» becomes «one of fifty»; tags carry the rest |
