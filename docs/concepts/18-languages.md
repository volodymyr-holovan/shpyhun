# Languages: what is translated, what is written anew

Status: v2, 28 December 2026. The owner's words: other languages (German, English, Russian) get **entirely different word lists and categories**, while the interface is **translated, and translated well**. This is the ground for it; German is the first one built on it (`24-german.md`, in the app since 1.12.0). The working manual is [`../I18N.md`](../I18N.md).

## 1. Two kinds of text

| | Interface | Content |
|---|---|---|
| What | buttons, rules, roles, notices, names of games | locations, Alias words, subjects to draw, cards of «Бункер», tasks of «Зіпсований телефон», names of teams, the narrator's recordings |
| How another language gets it | translated key by key | made anew by somebody who lives in that language; nothing corresponds to the Ukrainian list |
| Where | `i18n/<lang>/` | `content/<lang>/` |
| Missing | falls back to Ukrainian message by message | never falls back: a German player must not be dealt a Ukrainian word |
| Checked by | `tests/unit/translations.test.ts` (keys, parameters, plural forms) | `npm run check:content` for every language folder it finds |

The line between them is one question: *would a good translator be allowed to replace it with something else?* A location may be replaced («Нова пошта» has no German twin), a button may not. That is why team names are content and role names are interface.

**One language, not two.** The content follows the interface. A second setting («words in…») would have to be explained to everybody for the sake of a few; it can be added to Alias alone if people who learn a language ask for it.

## 2. A language is a bundle of parts

A phone needs the shell's words at once, a game's words with its screens, a word list when the game is opened. So a language is not one file but parts, each with its own chunk:

```
src/i18n/languages.ts        the languages, their own names, whether they are ready
src/core/i18n/<lang>/        the shell
src/games/<id>/i18n/<lang>/  the game's words   (shell.ts: what the menu needs)
src/games/<id>/content/<lang>/  the game's content
```

`perLanguage(parts, take)` in `core/i18n` is the one mechanism: a table of loaders by language and what to do with the result. The core keeps every registered part and, when the language changes, fetches all of them first and switches after that, in one step: no screen is ever half German. Ukrainian parts may be plain values, because they are in the bundle; the others are `() => import(…)`.

A part that cannot be fetched (no network in the browser's first visit) leaves the old language in place and says so in Settings.

## 3. What a game says about its content

`GameDefinition.languages`: in which languages the game can be played. A game with no words of its own (none so far) says `'all'`. The menu of a phone set to German shows a game without German content in grey, with «Noch in Arbeit», and does not open it (the owner's wish for 1.12). A room link still opens the others: in a room the words come from the host.

## 4. Rooms with several languages

The state of a room carries **content as text** (the location, the word) and **interface as keys** (a role id, a phase). So each phone speaks its own language around the words the host's phone brought. Rules for every room:

- nothing composed by `t()` goes into a message; a missing name travels empty, and every phone writes its own «Гравець 3»;
- comparisons that must agree on all phones (`dedupeKey`, order of votes) never use the phone's locale;
- the entry of a room will say its language as soon as there are two: the snapshot has a place for it (`lang`), and a missing one means Ukrainian.

All five online games follow the first two already; the third comes with the second language.

## 5. Grammar the code must not assume

| Trap | Where it bit | Answer |
|---|---|---|
| Lower-casing a word inside a sentence: German nouns keep the capital | artist («Тема: тварини»), «Бункер» | `inSentence(word)`: the language decides |
| Sorting and case by `'uk'` | thirteen places | `sortKey`/`compareText` for people, plain code for agreement between phones |
| Plural forms: uk and ru need four, de and en two | `Translation` type | a plural message may have its own categories; the test asks `Intl.PluralRules` which ones |
| Gluing pieces | | forbidden as before; a sentence is one message with parameters |
| Quotes «» „“ “”, spaces before %, dates | | part of the message; dates and numbers through `formatNumber` |
| Length: German is a third longer | every screen at 320 px | the pseudo-language, §6 |
| Gender: «Вбито / Убита» | Mafia avoids it already | keep it so: messages about a named person are neutral |
| The sayings behind the pictures (a white crow, an elephant made of a fly) | drawings | the picture stays, the text never explains the saying, so nothing has to match |

## 6. The pseudo-language

`qps` exists only on the dev server and in tests: every message a third longer, with an accent on its vowels and brackets around it. It is made by code from the Ukrainian texts, so it is always complete. It shows two things without a translator: a string that is not in the catalog (no brackets) and a screen that breaks when words are longer. `node scripts/layout-sweep.mjs … lang=qps` runs every screen in it.

## 7. Type

The fonts carry Ukrainian and Russian Cyrillic already. German needs ä ö ü ß: they are added to the Latin subset now (names on a Ukrainian phone may have them too). Nothing else is needed for the four languages.

## 8. Voice

Recordings are content of Mafia: `assets/voice/<lang>/`. A language without recordings plays with the text on the screen and the estimated length of each line, which is what happens today with the sound off.

## 9. Outside the page

| Where | Now | With a second language |
|---|---|---|
| Android | `values/strings.xml` | `values-de/…` and `locale_config.xml` (per-app language in Android 13+) |
| iOS | `Info.plist` | `InfoPlist.strings` per language |
| Web page | one `index.html` in English since January 2027 (a link goes to people of any language), a manifest per language | `…/shpyhun/de/` with its own title, description, manifest and `hreflang` links, made at build time from the shell texts; the same script |
| Preview picture | `preview-en.jpg` | one per language, from the same script |
| Releases | English | English |

## 10. Order of work for a language

1. A glossary of twenty words first (game, round, spy, deal, pass…), read by a native speaker. The seeds are in `I18N.md`.
2. The interface, game by game; `npm test` says what is missing.
3. The pseudo-language has already shown the screens that need care; look at those in the real one.
4. The content: Spy's sets first, then the lists of the drawing games, then Alias (20,000 words are months of work; 3,000 are enough to start), «Бункер» last: its humour cannot be carried over.
5. The language is switched on in `languages.ts` when the shell and at least two games are complete. (Since 1.12 Russian, and until January 2027 English, are on without a game, as `STUBS`, by the owner's wish: [I18N.md](../I18N.md), «A language that is only begun».)

## 11. What the reading of v1 changed

| Problem | Answer |
|---|---|
| v1 had one chunk per language: with thirty games a German phone would fetch thirty games' words to draw the menu | parts, each with its game |
| v1 let content fall back to Ukrainian «for now» | a game without content is not offered: a half-working game is worse than none |
| v1 switched `locale` first and then loaded | everything is fetched first, then switched in one step |
| ids of built-in sets: v1 wanted the same ids in all languages | the sets are different, so are the ids: new languages prefix theirs (`de-…`), Ukrainian ones stay as they are, and the choice of sets is remembered per language |
| memory of played words is a list of places in a list | one memory per language: `<key>` for Ukrainian, `<key>:<lang>` for others |
