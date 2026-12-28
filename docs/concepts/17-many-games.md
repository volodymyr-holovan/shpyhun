# The menu when there are thirty games

Status: v2, 28 December 2026. Six games fit one screen. This says what happens after that; the code is ready and takes over by itself (§6).

## 1. What people ask at that moment

Somebody holds the phone and the table waits. The questions, in the order they come up:

1. **How many are we?** Nine people cannot play a game for six. This one rules out half of a long list, and the app usually knows the answer: the number was said in the last game.
2. **The one we always play.** Most evenings start with a known game.
3. **What are we in the mood for?** To argue, to draw, to explain words, to be quiet.
4. **That one, what was it called?** Search.

A shop window (new, popular, recommended) answers none of them. There are no accounts and no statistics here, so there is nothing to recommend from either.

## 2. Up to eight games: as now

Fields of colour that fill the screen. No search, no stars: everything is in view, and each of those things would only take room from the pictures.

## 3. More than eight: the long menu

One page that scrolls, from the top:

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

A kind appears when a game has it. **Tags** are finer and only for search and the line under a name: `teams`, `quiet`, `loud`, `kids`, `short`, `long`, `adult`, `hidden` (somebody has a secret), `host` (somebody leads). Tags are ids in the code; their words are in the catalog with synonyms, so «командні», «в командах» and «команда» all find Alias.

`GameDefinition` says it: `kind`, `tags`, and `searchKey`, a message with other names people use («еліас, аліас, скажи інакше»). They are translated like everything else.

## 5. Search

- Over the name, the other names, the kind and the tags; a word's beginning is enough, several words must all match.
- Letters are folded: case, apostrophes, ґ/г, й/и, ї/і, ё/е. One wrong letter is forgiven in words of four and more. A word typed on the other keyboard layout («ifgbh») is not worth its code.
- Order: name, other names, kind, tags; inside, the order of the shelves.
- Numbers mean people: «7» finds games for seven.
- Nothing found: «Такої гри ще немає» and the chips stay where they were.

It is all in memory, so the list changes with every letter.

## 6. When it takes over

`FIELDS_MAX = 8` in `core/logic/shelf.ts`. Up to eight games the menu is the picture we have; from the ninth on, the long one. Its screen is a chunk of its own that nobody downloads until then. The dev server shows it today with thirty-six games (`menu-many` in the layout sweep), so it is checked on every screen size with everything else.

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
| v1 put stars and search on today's menu | six games are all in view; they would only be clutter |
| v1 had chips in a line that scrolls sideways | the app has no sideways scrolling anywhere; two rows hold what is needed |
| v1 sorted by «popular» | nobody counts anything here; the phone's own last games say more |
| v1 allowed several kinds per game | then a shelf repeats games and «one of thirty» becomes «one of fifty»; tags carry the rest |
