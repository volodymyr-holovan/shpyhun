# Concepts: a menu for a large number of games

Status: December 2026, **proposals only**; nothing of this is in the app. The owner asked for at least five, better more, concepts of a menu for many games, after a look at how others do it and at what designers talk about, without the signs of AI design. They choose; then the chosen one gets a concept of its own and replaces the menu of `17-many-games.md` §3.

Prototypes that can be touched: `docs/mockups/menu/` (`node docs/mockups/menu/build.mjs <folder>` writes `index.html`, one page with all of them and the fonts inside). Each works with 10, 30 and 60 games and from 320 px to a tablet. Ten games are ours; the others are there to fill the menu: some are folk games everybody knows, some names, the lines and the lengths are made up, and sixteen animals were drawn for them.

---

## 1. What the menu has to do

Somebody opens the app at a table. They either know the game (then it has to be one or two taps away, always in the same place) or ask «у що пограємо?» (then the menu should help, without a quiz before the first game). Also there: joining a room by its code, search, settings. No sideways scrolling, no press-and-hold, yellow only on «Грати», the game's own colour and animal.

## 2. What others do

| Who | What | What we take |
|---|---|---|
| [Jackbox Megapicker](https://jackboxgames.com/blog/introducing-the-jackbox-megapicker) (all their games in one launcher) | games are sorted and filtered, by genre among other things ([Steam](https://store.steampowered.com/app/2828500/)); a history of what was played | the questions, but not the panel |
| [NYT Games, 2024](https://techcrunch.com/2024/03/07/nyt-games-redesigned-app-boost-discovery-simplify-navigation/) | a list of all the games in place of a row that scrolls sideways, «not hide them» | names read from top to bottom |
| [UFO 50](https://www.pcgamer.com/games/action/ufo-50-review/) | fifty games in a grid; finding out what they are is part of the experience | everything on one screen |
| [51 Worldwide Games](https://www.videogameschronicle.com/reviews/51-worldwide-games-clubhouse/) | figures from different countries recommend sets of games | recommending, but never in the way |
| [Playdate](https://podcast.play.date/episodes/s01e25/transcript) | a list where each game takes the whole screen | the poster of a game |
| [Cibby](https://apps.apple.com/app/id6790582307) (collections of video games) | boxes on a shelf, in 3D | the shelf, but flat |
| Party collections in the App Store (Social Gamebox, Pocket Party Games, PartySet, Party Boom) | dark or violet gradients, rounded cards, 3D icons, a carousel | what to stay away from |

[Nielsen Norman Group](https://www.nngroup.com/videos/card-view-vs-list-view/): a list saves room and is easier to compare, cards are better when the picture matters. What designers call the direction of [2026](https://www.creativebloq.com/design/graphic-design/texture-warmth-and-tactile-rebellion-the-big-graphic-design-trends-for-2026) and [2027](https://creativebloq.com/features/wonky-warm-and-borrowed-the-big-graphic-design-trends-for-2027) (things made by hand, wood type, borrowed old printing) is where our paper cuts already are, so none of it had to be put on. These are opinions of practitioners, not measurements.

Against the look of generated pages: the [list of supercharge.design](https://supercharge.design/blog/60-signs-of-ai-slop-in-ui-design). None of the prototypes has gradients, shadows, equal rounded cards, pills for filters, numbers for decoration, small labels over headings, emoji.

## 3. The eight, and today's page

| | The idea | Names seen at once of 30 | Screens for 30 / 60 games | Helps to choose |
|---|---|---|---|---|
| **«Жива ковдра»** (`live`) | every game on one screen, the sentence about the evening under the thumb: a word changed in it puts out the games that do not suit, where they lie | 30 | 1 / 1 | yes |
| **«Афіша»** (`bill`) | wood type: what is played most stands first and is printed largest, below it the lines grow closer | 12 | 1.6 / 2.1 | a little |
| «Розмова» (`talk`) | «Нас шестеро, хочемо пограти, часу досхочу»: the words of the sentence are the filters of a list | 5 | 4.3 / 8.3 | yes |
| «Абетка» (`abc`) | a primer: a letter, an animal at it, the names it begins | 7 | 4.4 / 7.3 | no |
| «Стос» (`pile`) | boxes on shelves from the side; the longer the game, the longer the box | 11 | 2.7 / 4.8 | shows the length |
| «Колода» (`deck`) | a poster at a time, the edges of the others under the thumb | 1 | 1 / 1 | no |
| «Програма вечора» (`evening`) | three games for tonight, as tall as they are long; any can be swapped | 3 | 4.9 / 9.3 | yes |
| «Від неба до нори» (`land`) | one tall picture, every animal where it lives | 6 | 4.3 / 5.8 | no |
| Today (`now`) | search, three buttons, favourites, shelves (`17-many-games.md` §3) | 4 | 5.1 / 9.1 | through the buttons |

Measured on the prototypes at 390 × 780.

Not drawn: a house with lit windows (Mafia has it, and it reminds of blackouts), a metro map (says nothing about games), a bento grid and a carousel (what everybody has). A quilt whose touched field grew in its place, and one whose fields folded into strips, were drawn and dropped after an independent critique: both moved the other games about, and a game took two taps instead of one.

## 4. The recommendation

«Жива ковдра». It is the only one that shows all the games and helps to choose; it grows out of the menu people know, a tap opens a game at once, and nothing moves. Its weak side is size: at 320 × 568 a field is 107 × 40 px with letters of 14 px, and sixty games take two screens there.

«Афіша» is the bold one: type alone makes it ours, and it needs no drawing for a new game; but the order follows what is played, so places change. «Програма вечора» could live inside either as a page of its own.

## 5. If one is chosen

- `core/logic/shelf.ts` already knows whom a game suits; it needs the length of a game (`minutes`), which `GameDefinition` has not.
- The order of the games never changes by itself where the place is what one remembers (the quilt, the landscape).
- The search stays as it is (`17-many-games.md` §5): the one in the prototypes only looks for the letters. Favourites and unfinished games have to find their place in the chosen one: they are not in the prototypes.
- The sentence is grammar, so every language writes its own (`18-languages.md`): the words go in whole phrases, never glued. It stands in inline text (`role="button"`), because real buttons do not break between their words.
- A game that is out is dim but opens: to be checked for contrast, and said by a screen reader.
