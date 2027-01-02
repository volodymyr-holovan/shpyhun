# English: the version for friends abroad

Status: v1, 2 January 2027. The owner sends the link to friends in other countries. Until now they saw grey games; English now gets everything German has, by the same rules (`24-german.md`, §3): localised, not translated, and the content made anew. «Брехалище» stays out of it, as out of the German version.

## 1. Whose English

The players are not one country: some are native speakers, many learned English at school. So:

- **International English with British spelling** (colour, favourite, centre), and only words that mean the same on both sides of the ocean. Not «pants», «football», «chips», «first floor», «biscuit». Where the two differ, take a third word or another thing (take-away → street food, lift → escalator).
- **Common words, short sentences.** A rule must be clear to somebody who learned English at school. Idioms only where the meaning can be guessed from them.
- **Content the whole world knows**: films, food, sights, animals, jobs. Nothing that only Britons or Americans know (Thanksgiving is fine, a county fair is not), nothing that only one town knows. «17%» is the exception: there nobody is supposed to know the words.
- No war, no politics, nothing that needs the news, no brands as jokes at their cost.

## 2. Voice

- A friend who explains the game at the table. Plain imperatives («Pass the phone on»), «you» for one and for all; contractions as in speech («don’t», «it’s»).
- People are «they»: «Mara is out», «they see the word». Never «he/she», never «his».
- A button is a verb or a thing, at most two or three words. Sentence case everywhere, also in titles; names of games and of roles at the head of a card have capitals, in the middle of a sentence roles are small («the doctor»).
- Typography: “…” and ‘…’, apostrophe ’, `17%` without a space. **No dash as a comma**: make two sentences or use a comma or a colon. A range has – without spaces (3–10). … is one sign. No exclamation marks the Ukrainian text does not have.
- **Length**: never longer than the German text; buttons and tabs not longer than the Ukrainian ones.

## 3. Glossary

| Ukrainian | English | Not |
|---|---|---|
| Шпигун (the game, the role, the app) | Spy | Spyfall, Undercover |
| Мафія, Бункер, Alias, Just One, Codenames, 17% | Mafia, Bunker, Alias, Just One, Codenames, 17% | |
| Зайвий художник | Odd Artist Out | Fake Artist |
| Зіпсований телефон | Broken Telephone | Chinese whispers |
| Брехалище | Fib House | |
| гравець, раунд, хід | player, round, turn | |
| ведучий (Mafia, a person) | host | moderator, narrator |
| роздати ролі, картки | deal | hand out |
| Передати (the phone) | Pass it on; «next: {name}» under it | |
| Відкрити | Reveal | Open |
| Сховати | Hide | Cover |
| накривка, картка | card, «face down» | |
| локація | location | place |
| набір | set | pack, module |
| кімната, код кімнати | room, room code | lobby |
| адмін кімнати | admin | host |
| голосувати, голосування | vote | poll |
| підказка | hint (Just One), clue (Codenames) | tip |
| капітан, команда | captain, team | spymaster |
| аркуш, олівець | sheet, pencil | canvas |
| вибути | be out | die, be eliminated |
| телефон | phone | device (only where a tablet is meant too) |
| Гравець 1 | Player 1 | |
| Готово, Далі, Назад, Скасувати, Закрити | Done, Next, Back, Cancel, Close | OK |
| Завершити | End; «End the game» | Finish |

Roles of Mafia: мирний → Citizen, мафія → Mafia, дон → Godfather, лікар → Doctor, комісар → Detective, путана → Femme fatale, маніяк → Serial killer, самогубець → Jester, купідон → Cupid, охоронець → Bodyguard, камікадзе → Daredevil, сержант → Sergeant, журналіст → Reporter.

## 4. What a language is made of

The same files as German: `src/core/i18n/en/`, `src/core/bluff/i18n/en.ts`, `src/games/<id>/i18n/en/`, `src/games/<id>/content/en/` (ids begin with `en-`), `src/i18n/en.ts` (the shell), `src/i18n/find/en.ts`, the patch notes `src/core/news/notes/en.ts`, the narrator `src/games/mafia/assets/voice/en/`. `tests/unit/languages.test.ts` holds both languages to the Ukrainian messages, `npm run check:content` has the rules for the content.

Nobody checks the English yet: there is no page for a reviewer and no variants. Both are made for a language on the day somebody offers to read it (`24-german.md`).
