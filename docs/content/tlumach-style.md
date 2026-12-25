# «Alias» word style guide

For everyone who writes or reviews the words of «Alias» (`src/games/tlumach/content/uk/words-*.txt`, a list per level, a word a line). The rules come from `docs/concepts/11-tlumach.md` §4; `npm run check:content` enforces what a machine can check, and `node scripts/check-content.mjs starts` lists words that begin alike. Every word is chosen by us: never copy a list from another game or app.

## What makes a good word

- **Everybody at the table knows it.** A word nobody can explain because nobody knows it is a wasted turn. «Складні» are hard to *explain*, not hard to *know*.
- **There is something to say about it.** You can describe it, act out a situation, give an opposite, tell where you meet it. «Річ», «якість», «процес» have nothing to hold on to.
- **One clear answer.** If the team will say three synonyms before the right one, choose the most common of them: «лікарня», not «шпиталь»; «диван», not «канапа».
- **Fun beats correct.** «Перекотиполе», «підлабузник», «недосип» start better explanations than «рослина», «службовець», «втома».

## Changing the lists

A phone remembers the words it has played by their line numbers. So:

- **new words go to the end of the file**, never in between, never sorted;
- a word that has to go is **replaced by another one on the same line**, never deleted;
- a word that belongs to another level is replaced here and added at the end there.

Check the spelling of new words with a Ukrainian dictionary: what it does not know is usually a mistake or a russism.

## Levels

| Level | Who | What |
|---|---|---|
| `easy` | from about 8 years, mixed ages | things you can see, touch or do: animals, food, home, school, clothes, body, toys, weather, transport, simple actions |
| `normal` | adults, no special knowledge | places, jobs, situations, technology, habits, travel, work, feelings with a clear situation, everyday verbs and a few adjectives |
| `hard` | adults who play often | abstract nouns, character traits, two-sided notions, words with several meanings, set phrases («ведмежа послуга», «чорна кішка») |

## Form

- Lowercase. Nominative singular; plural only when it is the normal form («ножиці», «двері»). Verbs in the infinitive. Adjectives masculine.
- Mostly nouns. Set phrases and small scenes («шукати окуляри», «застрягти в ліфті») are welcome where they give more to explain than the bare noun; they are a third of `easy` and `normal` and half of `hard`, and should not become more.
- A token has at most 14 letters, a phrase at most 24 characters. Apostrophe ’ (U+2019).
- No proper names, brands, abbreviations, regional or hyper-local words, no slang only one city or one generation uses.
- Current Ukrainian, no russisms or calques: «крапля», not «капля»; «потяг», not «поїзд» if both would do; «вподобання», not «лайк» where a Ukrainian word is as common.

## Words of one root

Guessing one word must not give the next. The lists may hold «гойдалка» and «гойдатися», because the draw never puts two words that begin alike into one turn or one hat. Still, do not pad a list with forms of a word that is already there: a diminutive or a second aspect of a verb earns its line only if it is explained in another way.

## Taboos

Nothing war-related (weapons, army, alerts, shelters, explosions, rockets, drones, occupation, refugees), no death and grief, no serious illness, no violence, no sex, no drugs or drunkenness, no slurs, no insults of any group, no politics, no Russia-related words, no real people. Beer or wine are fine in `normal` and `hard`, not in `easy`. If a word can hurt someone at a Ukrainian table today, leave it out.
