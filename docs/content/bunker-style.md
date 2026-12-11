# «Бункер» content style guide

For everyone who writes or reviews Bunker content (`src/games/bunker/content/uk/*.json`). The rules come from `docs/concepts/09-bunker.md` §5–§7; `npm run check:content` enforces what a machine can check. Everything is original Ukrainian: never copy, paraphrase or translate the texts of any commercial edition.

## Dossier style

- **Traits are nominal phrases**, so they read right for any character: «Три роки на маяку», not «Три роки жив на маяку». Present-tense verbs are neutral too: «Розпалює вогонь без сірників».
- **Only professions need two forms** (`m` + `f`): «Лікар / Лікарка». A common-gender noun is one `t` with `"common": true`: «Бариста», «Суддя», «Листоноша».
- **Awkward feminine forms are rephrased**, never forced: «Пілот» becomes «Льотчик / Льотчиця», «Капітан» becomes «Моряк / Морячка». The blocklist (`FEMININE_BLOCKLIST` in `src/games/bunker/content/lint.ts`, read by the validator) holds forms that collide with another word or sound dismissive: Пілотка, Капітанка, Штурманка, Боцманка, Майорка, Сантехніка, Механіка, Фізика, Хіміка, Математика, Ботаніка, Технічка, Машиністка, Лікарша, Директриса, Кухарша, Столярка, Слюсарка, Двірничка.
- **Caps:** a trait 32 characters (hard), a body detail 20, a catastrophe title 40 and text 280, a feature 60, a threat 120.
- **Typography:** apostrophe ’ (U+2019), quotes «», dash —, a capital first letter, no final full stop in traits, features and threats. Catastrophe texts are sentences and end with a full stop.

## Tone

- **Catastrophes are fantastic or comic**: giant ants, a sun that dims, jelly rain, vacuum robots with opinions. Natural ones are told as a premise, not as disaster reporting. Never realistic, never news-like.
- **Cards cut both ways.** A useful card has a cost to argue about, a weak one still gives the player something to say. No auto-win, no auto-lose.
- **Words everyone knows.** No regional or hyper-local words, no slang that only one city uses, no Russian-culture references.

## Balance

- `v`: about a third each of 1 (useful), 0 (situational) and −1 (weak) per category; the validator warns outside 20–45 %.
- Health `sev`: at least 30 % `sev 0`, at most 10 % `sev 3`, nothing terminal.
- The deal targets per dossier: at least one +1 and one −1, at most three +1 and two −1; at most ⌊N/4⌋ (min 1) severe health cards per game.

## Taboos

- **No war, and nothing war-adjacent**, in any text: sirens, alerts, shelters («укриття»), blackouts, evacuation, NPPs, dams, missiles, drones of war, occupation, the front, captivity, bombs, soldiers. The stem list is `WAR_STEMS` in `src/games/bunker/content/policy.ts`; war catastrophes would carry the tag `війна`, which `EXCLUDED_TAGS` filters out until the owner decides (§14).
- **Base module (12+):** no alcohol, drugs, smoking, crime or gambling. Health is only injuries, allergies, temporary or physical conditions and fitness: no psychiatric or neurodevelopmental diagnoses, no visible disabilities.
- **Both modules:** no pregnancy or fertility, no orientation, no sexual content or violence, no self-harm, no slurs, no mockery of any group (nationality, religion, body, age, illness, disability), no real people, brands or parties.
- **16+** may hold habits, a criminal past and darker humour, inside the taboos above.

The lints catch the obvious only. Every batch is also read by a person before it ships.
