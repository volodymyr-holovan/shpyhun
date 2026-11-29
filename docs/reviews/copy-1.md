# Proofreading of the «Шпигун» texts — copy-1

> Historical review record (written before the code moved to src/core and src/games/spy).

Editing and UX writing, against the 2019 Ukrainian orthography. Nothing in the project was changed; this is a report only.
Checked the **current** versions (after the designer's edits): `src/screens/**/*.tsx` (including `game/RoleCard.tsx` and `game/Game.tsx` with the captions «Цілком таємно» (Top secret), «Розсекречено» (Declassified), «Операція…» (Operation…), and the new `library/*.tsx`), `src/ui/components.tsx`, `src/game/engine.ts`, `src/state/store.ts`, `src/logic/modules.ts`, `src/logic/text.ts`, `src/data/builtin.ts`, `index.html`, `public/manifest.webmanifest`, and all 20 modules in `content/modules/*.json` (20 × 24 = 480 locations).

Checked automatically by script: apostrophes (Cyrillic text uses only ’ U+2019 everywhere, not a single `'`, `ʼ` or `‘`), a hyphen used instead of a spaced dash (none found), three dots instead of «…» (none found), double spaces (none), duplicate locations across modules (none). Quotation marks in user-facing text are «guillemets» everywhere.

Row format: **file:line — before → after — why.**

---

## 1. Errors (grammar, spelling, text logic)

| # | Place | Before → after | Why |
|---|---|---|---|
| E1 | `src/game/engine.ts:245` and `:248` | A civilian sees `Пригоди` on the bottom line; a spy with «Шпигун знає тему» (The spy knows the topic) turned on sees `Тема: Пригоди` → civilians also get `Тема: Пригоди`; without the hint the spy sees `Тема: невідома` | The lines differ in form and length: a glance across the table is enough to spot the spy. The comment at `:251` says precisely that the line must give nothing away, yet with the «Тема:» (Topic:) prefix it does. This is text, but the problem is a gameplay one, which is why it comes first |
| E2 | `src/screens/Setup.tsx:395` | «Авто: 6 хвилин на чотирьох, і ще хвилина на кожні два гравці, до 20.» → «Авто: 6 хвилин на чотирьох і ще хвилина на кожних двох гравців — до 20.» | After «на», nouns for living beings take the accusative, which coincides with the genitive: «на кожних двох гравців». The comma before «і» is superfluous here |
| E3 | `src/screens/game/Game.tsx:182` (+ the name from `:184`) | «Передай телефон» / **Олена** → «Тепер черга» / **Олена** (or «Телефон передають» / **Олена**) | The heading together with the name reads as one phrase, «Передай телефон Олена» (Pass the phone Olena), but the verb requires the dative («Олені»). The name has to stay in the nominative, so we change the verb |
| E4 | `src/screens/Setup.tsx:272` (aria-label) | `Видалити ${p.name}` («Видалити Олена») → `${p.name}: видалити` | The name sits where the accusative is required. A correct pattern already exists next to it: `${p.name}: вище`, `${p.name}: видалено зі списку` |
| E5 | `src/screens/game/Game.tsx:188` | «Запам’ятав? Тисни «До гри» вгорі.» / «Запам’ятав? Тисни «Далі» вгорі й передавай.» → «Готово? Тисни «До гри» вгорі.» / «Готово? Тисни «Далі» вгорі й передай телефон.» | «Запам’ятав» (Got it memorised?) is masculine only, but everyone plays. If «Готово» feels like a repeat of the `:182` heading, «Усе ясно?» works |
| E6 | `src/screens/game/Game.tsx:308` | «Питати того, хто щойно питав тебе, не можна. Підозрюєте когось — зупиняйте гру і голосуйте.» → «Не можна питати того, хто щойно питав вас. Підозрюєте когось — зупиняйте гру й голосуйте.» | One hint mixes informal «ти» and plural/formal «ви». The round screen lies in the middle of the table and addresses everyone, so «ви» is right here |
| E7 | `src/screens/Setup.tsx:277` | «Грає {2 гравці} — потрібно щонайменше 3.» → «У грі: {2 гравці} — потрібно щонайменше 3.» | With 2–4 and a noun for living beings the predicate is plural («грають 2 гравці»); with 1 it is singular. The colon wording works for any number |
| E8 | `src/screens/game/Game.tsx:103`, `:104` | «нова локація і нові шпигуни» → «нова локація й нові шпигуни» | Euphony: between vowels we write «й» |
| E9 | `src/screens/game/Game.tsx:307`; `src/screens/Rules.tsx:29` | «обговорення і голосування» → «обговорення й голосування» | Same: «й» between vowels |
| E10 | `src/screens/Rules.tsx:46` | «зізнатися і назвати локацію» → «зізнатися й назвати локацію» | Same |
| E11 | `src/screens/Home.tsx:18`; `src/screens/library/Library.tsx:175` | `і ще ${n}` («Класика, Місто зблизька і ще 3») → `та ще ${n}` | The word before the conjunction is most often a name ending in a vowel, and «і ще» creates a vowel clash. «та ще» sounds fine after any word |
| E12 | `src/screens/Settings.tsx:16` | «Копію збережено у завантаженнях.» → «Копію збережено в завантаженнях.» | у/в alternation: after a vowel and before a consonant we write «в» |
| E13 | `src/screens/Rules.tsx:49` | «Шпигун вгадує саме з нього» → «Шпигун угадує саме з нього» | у/в alternation: between consonants we write «у» |
| E14 | `src/screens/Rules.tsx:45` | «Але якщо шпигун тут же вгадає локацію, перемога все одно його.» → «Але якщо шпигун одразу вгадає локацію, перемога все одно за ним.» | «Тут же» (right then) is a calque from Russian. «Перемога його» (the victory is his) sounds colloquial and imprecise; «перемога за ним» is better |
| E15 | `src/logic/modules.ts:214` and `src/screens/library/ImportSheet.tsx:139` | «Максимум — приблизно 1 МБ тексту» and «Файл завеликий (понад 1,5 МБ)» → give one number in both places: «Файл завеликий: можна до 1 МБ тексту.» | Different limits for the same action are confusing. Technically there are two limits (characters and bytes), but the user should be shown one number |
| E16 | `src/logic/modules.ts:217` | «Порожньо — нема що імпортувати.» → «Порожньо — нема чого імпортувати.» | After a negation the genitive is the norm; «нема що» is colloquial |
| E17 | `src/screens/game/Game.tsx:331` | Timer resume button «Далі» → «Продовжити» | On the deal, «Далі» (Next) means "next player". A second meaning of the same word in the game is misleading |

## 2. Style, tone, UX wording

| # | Place | Before → after | Why |
|---|---|---|---|
| S1 | `src/screens/game/RoleCard.tsx:77` | «Говори натяками: свої мають упізнати, шпигун —&nbsp;ні.» → «Говори натяками: свої зрозуміють, шпигун —&nbsp;ні.» | «мають упізнати» (must recognise) has no object (recognise what?). The new version is shorter and warmer in tone |
| S2 | `src/screens/game/RoleCard.tsx:57` | «{who} — тільки тобі» → «{who} — лише тобі» | The other texts use «лише» (only) eight times and «тільки» not once |
| S3 | `src/screens/game/Game.tsx:307` | «Далі — за годинниковою стрілкою, як передавали телефон.» → «Далі — по колу, у тому ж порядку, що й телефон.» | The phone is passed in list order, and that order does not necessarily run clockwise. The rules say «по колу» (around the circle) |
| S4 | `src/screens/game/Game.tsx:335` | «Хвилина» → «+1 хв» | Out of context it is unclear that the button adds a minute. The new version is also shorter at 320 px |
| S5 | `src/screens/game/Game.tsx:219` | «Покладіть телефон у центр» → «Покладіть телефон посеред столу» | «У центр» (in the centre) sounds like a calque, and it is unclear the centre of what |
| S6 | `src/screens/game/Game.tsx:536` | «Змінити гру» → «Налаштувати гру» | The button leads to the settings, not to a different game |
| S7 | `src/screens/Home.tsx:87` | «Пам’ять для даних заповнена. Видаліть кілька власних модулів або збережіть резервну копію.» → «Пам’ять для даних заповнена. Збережіть резервну копію й видаліть кілька власних модулів.» | A backup does not free up space, so «або» (or) is misleading. Correct order: backup first, then delete |
| S8 | `src/screens/library/BuiltinView.tsx:103` | «…у грі цей модуль участі не братиме.» → «…у гру цей модуль не потрапить.» | Bureaucratese |
| S9 | `src/screens/library/BuiltinView.tsx:118` | «Дублювати й редагувати» → «Створити копію» | «Дублювати» (duplicate) is a calque from English. The new version is shorter, and `:121` already explains that the copy can be edited |
| S10 | `src/screens/library/BuiltinView.tsx:86`; `src/screens/library/Library.tsx:213` | «…в бібліотеці й підготовці гри» / «…ні в підготовці гри» → «…ні в бібліотеці, ні в «Новій грі»» | There is no «Підготовка гри» (Game setup) screen in the app; there is «Нова гра» (New game) |
| S11 | `src/screens/library/ImportSheet.tsx:311` | «Так само називається вбудований — збережемо як копію.» → «Так само називається вбудований модуль — цей збережемо під іншою назвою.» | An adjective with no noun. Besides, the module is not saved as a copy but with a number: «Назва (2)» |
| S12 | `src/screens/library/ImportSheet.tsx:166` | «…власних модулів, вільно ще 3.» → «…власних модулів — можна додати ще 3.» | «Вільно ще 3» (3 more free) sounds telegraphic |
| S13 | `src/screens/library/PasteSheet.tsx:89–91` | Segments «Рядок / Кома / Крапка з комою» → «Рядок / Кома / ;» (aria-label: «Крапка з комою») | Three segments at 320 px. «Крапка з комою» (semicolon, 14 characters) either wraps or gets clipped |
| S14 | `src/screens/library/PasteSheet.tsx:95` | «Додати до наявних» → «Додати» (next to «Замінити все») | Too long for half the width at 320 px. The context is clear anyway |
| S15 | `src/screens/library/PasteSheet.tsx:151–154` | «дублікатів 3 · порожніх 2 · задовгих 1 · понад межу 2» → «повторів: 3 · порожніх: 2 · задовгих: 1 · не вмістяться: 2» | «Понад межу» (over the limit) is unclear. A colon after the word reads more easily than a number at the end. «Повтор» (repeat) is a more native word than «дублікат» (duplicate) |
| S16 | `src/screens/Setup.tsx:389` | «Своє, хвилин» → «Свій час, хв» | «Своє, хвилин» sounds like a broken-off phrase |
| S17 | `src/screens/Setup.tsx:139` | Value of the «Додаткові правила» (Extra rules) row: a bare `2` → «увімкнено 2» (or the list from `rulesOn`, which is already built at `:64` but not shown) | A bare number is unclear: 2 of what? |
| S18 | `src/screens/Setup.tsx:327` | «Зняти всі» / «Усі» → «Зняти всі» / «Вибрати всі» | The pair of buttons should be symmetrical. «Усі» (All) without a verb does not look like an action |
| S19 | `src/screens/library/Editor.tsx:201` | Placeholder «Наприклад, Космос» → «Наприклад, Наша кухня» | «Космос» (Space) is already the name of a built-in module. Anyone who types this example immediately gets «Така назва вже є» (That name already exists) |
| S20 | `src/screens/Rules.tsx:19` | «Кожен утримує палець на екрані, бачить свою роль і віддає телефон далі.» → «Кожен по черзі дивиться свою роль і віддає телефон далі.» | The settings have a «Дотиком» (Tap) mode, and the rules do not account for it |
| S21 | `src/screens/Rules.tsx:36` | «Названий гравець ставить питання…» → «Гравець, якого назвав застосунок, ставить питання…» | «Названий» (the named one) is unclear without explanation. Same at `:27` («Починаючи з названого гравця») |
| S22 | `src/screens/Rules.tsx`, section «Суть» (The gist) (`:11`) | Add a sentence: «Локація — це загадане слово: місце, тварина, страва, професія — залежно від модуля.» | Half the modules are not places (animals, food, jobs, holidays), yet we say «локація» (location) everywhere: «Ти шпигун… вгадай локацію» for a cat. The example questions «Тут холодно?», «Що ти тут робиш?» (`:36`) also only fit places. It is worth adding an example for the other modules: «Ти б це з’їв?» / «Це живе вдома?» |
| S23 | `src/screens/Rules.tsx:67` | «…вдягніть навушники: роль читається вголос.» → «…вдягніть навушники: програма прочитає роль уголос.» | The passive «читається» is a calque. After a consonant («роль»), euphony calls for «уголос» |
| S24 | `src/screens/game/Game.tsx:164–167` | «Далі: {ім’я}» in the small top-right button | A name can be up to 24 characters (`LIMITS.playerName`), and at 320 px the button will run off the edge. It needs truncation with «…» (this is CSS, but it concerns the label) |
| S25 | `src/screens/game/Game.tsx:296` | «Один шпигун», but «2 шпигуни» → one consistent style: «Один шпигун» / «Два шпигуни» / «3 шпигуни»… or digits everywhere | Only "one" is spelled out as a word, which looks inconsistent. Minor |

## 3. Terminology consistency

| # | Places | Problem → decision |
|---|---|---|
| T1 | `src/screens/Setup.tsx:37`, `:146` («Роздати ролі · 8 карт»); `src/screens/Rules.tsx:58` («відкривав картку») | «Карта» (associated with a playing card or a map), «картка» (card) and «роль» (role) are three words for one concept. **Decision:** to the user we say only «роль»: «Роздати ролі · 8 гравців» or «Роздати 8 ролей»; in the rules, «хтось дивився роль кілька разів». Remove `CARD_FORMS` |
| T2 | `src/data/builtin.ts:55` «Ваші модулі»; `src/screens/library/Editor.tsx:648` «Ваш модуль»; `src/screens/library/ExportSheet.tsx:27` «Мої модулі»; `src/screens/library/Library.tsx:146` «Експорт усіх моїх» | «Мої» (my) and «ваші» (your) are mixed. **Decision:** «ваші» (the app addresses the user): «Ваші модулі», button «Експорт ваших модулів». The file name `мої-модулі` may stay |
| T3 | `src/screens/game/Game.tsx:415` «Знайти локацію»; `src/screens/Setup.tsx:316` «Пошук: модуль або локація»; `src/screens/library/Library.tsx:130` «Пошук модуля або локації» | Three different placeholder patterns. **Decision:** «Пошук локації» / «Пошук модуля або локації» |
| T4 | `src/screens/library/Library.tsx:135` «Нічого не знайшли» vs `Game.tsx:423`, `Setup.tsx:350` «Нічого не знайшлося» | Keep «Нічого не знайшлося» (Nothing found) |
| T5 | `src/screens/Home.tsx:97–98` «Незавершена гра», «Гра не завершена» vs `:174` «Незавершений раунд зникне», `:156` «Ролі цього раунду зникнуть» | **Decision:** «гра» (game) = a session with one set of settings (several rounds); «раунд» (round) = one deal with one location. The card on Home should then read «Раунд не завершено» |
| T6 | `src/screens/Setup.tsx:63` «Вимкнено» vs `:380` «Без таймера», `Game.tsx:341` «Без таймера.» | «Без таймера» (No timer) everywhere |
| T7 | `Game.tsx:164` «Далі: …» (next player) vs `Game.tsx:331` «Далі» (unpause) | See E17: «Продовжити» (Continue) for the timer |
| T8 | `Rules.tsx` «мирні» vs `RoleCard.tsx:77`, `Game.tsx:223` «свої» | Both words are acceptable. **Decision:** the term is «мирні» (civilians) (rules, settings); «свої» (our side) only in playful in-game hints. Add to the glossary |
| T9 | `BuiltinView.tsx:118` «Дублювати» vs `store.ts:540` «(копія)», `BuiltinView.tsx:63` «ваша копія» | «Копія» (copy) everywhere, see S9 |
| T10 | `RoleCard.tsx:57` «тільки» vs eight «лише» | «Лише» |
| T11 | Form of address | Currently mostly right; the rule is worth fixing: **«ти»** in everything only one player sees (role card, hand-over screen, the «Тримай / Відпусти» (Hold / Release) pad); **«ви»** in everything the group or the phone's owner reads (menus, round, rules, errors). Violation: E6 |
| T12 | `engine.ts:248` «Тема: …», `Setup.tsx:411` «Шпигун знає тему», `:412` «з якого модуля локація» | «Тема» (topic) = the module name the spy sees. Fine, but add to the glossary so that «категорія» (category) or «набір» (set) never appear |
| T13 | `Home.tsx:105` «Скинути» (the unfinished game), `Settings.tsx:105` «Скинути все» | Consistent. «Скинути» (Reset) only for things that disappear for good, and «Сховати / Повернути» (Hide / Restore) for modules. Good, keep |

---

## 4. Modules (`content/modules/*.json`)

**Spelling and typography in the modules are clean.** Apostrophes are ’ everywhere, hyphens in compound names are correct («Ріо-де-Жанейро», «Риба-клоун», «Кам’янець-Подільський», «по-київськи»), capitalisation follows the orthography («Чумацький Шлях», «Велика Ведмедиця», «Дикий Захід», «День святого Валентина», «Червона Шапочка», «Кіт у чоботях»). Loanwords are spelled acceptably: «Гелловін», «Лазанья», «Паелья», «Карі», «Банош» (variant: «бануш»). I found no unacceptable or sensitive content. Each module has exactly 24 locations, and there are no duplicates across modules.

The findings concern grouping, names and playability:

| # | Module | Problem → proposal |
|---|---|---|
| M1 | `cities-world.json` (`"tag": "місця"`) | The «Країни й міста» (Countries and cities) group (`TAG_LABELS.країни`) contains no cities at all: «Міста світу» (World cities) landed in «Місця» (Places) next to «Класика». → `"tag": "країни"` |
| M2 | `food-sweets.json` «Ласощі» (Sweets) | «Попкорн», «Чипси», «Сухарики» are not sweets. → name it «Ласощі й снеки» or replace them with «Медівник», «Безе», «Карамель» |
| M3 | `food-dishes.json` description | «…піца, суші й ще двадцять дві спокуси» is tied to the number of locations: the description will lie after the first edit. → «…піца, суші й ще купа спокус» |
| M4 | `holidays-events.json` | «Новий рік» / «Різдво» (New Year / Christmas): tree, presents, feast — in «Асоціації» they are almost indistinguishable. → replace «Різдво» with «Вечорниці» or «Обжинки», or keep it but move one of them to another module. «Перше вересня» / «Випускний» are also close, but acceptable |
| M5 | `places-ukraine.json` | Three clusters that are too similar for «Питання»: (a) «Софія Київська», «Золоті ворота», «Андріївський узвіз» — all Kyiv; (b) «Кам’янець-Подільський», «Хотинська фортеця», «Луцький замок» — fortresses; (c) «Полтава», «Опішня», «Сорочинський ярмарок» — all Poltava region. On top of that, cities (Львів, Одеса, Харків…) are mixed with landmarks. «Опішня», «Петриківка», «Тарасова гора» are little known. → replace one from each cluster, for example with «Асканія-Нова», «Софіївка», «Буковель» |
| M6 | `places-city.json` | «Ліфт», «Під’їзд», «Дах багатоповерхівки» are parts of one building. «Автомийка» / «Автозаправка», «Підземний перехід» / «Станція метро» are twin pairs. → replace «Дах багатоповерхівки» (the longest name, 20 characters) and one of the «авто-» pair, for example with «Хімчистка» or «Ломбард» |
| M7 | `animals-home.json` | «Хом’як», «Морська свинка», «Шиншила», «Кролик» are four similar fluffy rodents; «Півень», «Качка», «Гуска», «Індик», «Перепілка» are five farmyard birds. «Голуб» (pigeon) is not domestic. → «Шиншила» → «Поні», «Перепілка» → «Бджоли (вулик)» or «Ферма», «Голуб» → «Тхір» |
| M8 | `animals-sea.json` «Під водою» (Under water) | «Жаба» (frog) and «Видра» (otter) are not underwater creatures. The description «морські й річкові» (sea and river) only partly saves it. → «Жаба» → «Рак» |
| M9 | `countries-europe.json` | «Норвегія», «Швеція», «Фінляндія», «Данія», «Ісландія» are five Nordic countries in one module; for associations they are near-synonyms. → replace two with «Мальта», «Монако» (or «Україна», if its absence is not intentional) |
| M10 | `food-ukrainian.json` | The soups «Борщ», «Капусняк», «Юшка», «Куліш» and the pancakes «Деруни», «Гречаники», «Налисники», «Сирники» are four similar items each. → «Гречаники» → «Узвар», «Юшка» → «Пиріжки» |
| M11 | `fairy-tales.json` | The description «Герої казок на ніч» (Bedtime story heroes) does not cover «Геракл», «Мінотавр», «Фенікс» and «Король Артур». → «Герої казок, міфів і легенд. Хтось із вас явно читав не ту книжку.» «Котигорошко» / «Кирило Кожум’яка» (both defeat a dragon) are close, and «Дракон» next to them makes it worse |
| M12 | `space.json` | «Північне сяйво» (Northern lights) is an atmospheric phenomenon, not space (acceptable for the game). The pairs «Комета» / «Метеорит» and «Супутник» / «Орбітальна станція» are close but still playable |
| M13 | `jobs.json` | «Детектив» / «Поліцейський» are close. All names are masculine as generic forms — acceptable for the game, feminine forms are not needed |
| M14 | `transport.json`, `places-adventure.json`, `places-classic.json`, `animals-birds-insects.json` | There are close pairs («Трамвай» / «Тролейбус», «Джунглі» / «Савана», «Кінотеатр» / «Театр», «Комар» / «Муха»), but that is the classic Spyfall difficulty level; changing them is optional |
| M15 | All non-places (animals, food, jobs, sports, holidays, fairy tales, space, transport) | «Питання» mode works for them, but the examples in the rules («Тут холодно?») do not fit. See S22: the rules need a universal explanation. Also worth checking how long names look on the card: «Чернівецький університет» (24), «День святого Валентина» (22) |
| M16 | Module descriptions | The tone is the same everywhere: sly and warm. The best ones: «Космос», «Під водою», «Класика». No punctuation fixes |

---

## 5. Proposed glossary

| Term | Use | Do not use | Note |
|---|---|---|---|
| **роль** (role) | «Роздати ролі», «Моя роль», «перевірити роль» | карта, картка (for the user) | `role-card` in code is fine |
| **локація** (location) | in the rules and the game: the secret word of any module | слово, загадка, відповідь | Explain in the rules that a location can also be an animal (S22) |
| **модуль** (module) | «Модулі», «Ваші модулі», «Вбудований модуль» | набір, колекція, пак, категорія | |
| **тема** (topic) | only the module name the spy sees | категорія | |
| **гра** (game) | a session with one set of settings | — | «Нова гра», «Вийти з гри» |
| **раунд** (round) | one deal with one location | партія, кон | «Ще раунд», «Перервати раунд?» |
| **роздати / перероздати** (deal / redeal) | «Роздати ролі», «Перероздати ролі» | роздати знову, перемішати | |
| **мирні** (civilians) | rules and settings | цивільні, звичайні гравці | «свої» only in in-game hints |
| **шпигун / шпигуни** (spy / spies) | — | агент, зрадник | |
| **ваші** (your) | «Ваші модулі», «Ваш модуль», «Експорт ваших модулів» | мої | |
| **копія** (copy) | «Створити копію», «(копія)» | дублікат, дублювати | |
| **сховати / повернути** (hide / restore) | built-in modules | видалити (for built-ins) | |
| **скинути** (reset) | an unfinished round, all data | очистити, обнулити | |
| **лише** (only) | — | тільки | |
| **Без таймера** (No timer) | timer state | Вимкнено | |
| **Продовжити** (Continue) | unpause, resume the game | Далі (for the timer) | «Далі» only for moving to the next player |
| **Утримуйте / Тримай** (Hold, formal / informal) | «ви» in menus, «ти» on the role pad | — | See T11 |
| **Нічого не знайшлося** (Nothing found) | empty search | Нічого не знайшли | |

---

## 6. The ten most important fixes

1. **`engine.ts:245/248`**: the same bottom-line format for civilians and the spy («Тема: Пригоди» / «Тема: невідома»). Right now the «Тема:» prefix gives the spy away.
2. **`cities-world.json`**: `"tag": "країни"`. Otherwise the «Країни й міста» group stays without cities.
3. **`Setup.tsx:395`**: «на кожних двох гравців» instead of «на кожні два гравці».
4. **`Game.tsx:182` + `Setup.tsx:272`**: the player's name must not stand in an oblique case: «Тепер черга» / Олена, «Олена: видалити».
5. **`Game.tsx:188`**: drop the masculine form («Запам’ятав?» → «Готово? Тисни «Далі»…»).
6. **`Game.tsx:308`**: do not mix «ти» and «ви» in one hint (and fix rule T11).
7. **`Game.tsx:331`**: «Продовжити» instead of a second «Далі» for the timer.
8. **The term «роль»** instead of «карт»/«картка» (`Setup.tsx:37,146`, `Rules.tsx:58`) and **«ваші»** instead of «мої» (`ExportSheet.tsx:27`, `Library.tsx:146`).
9. **`Rules.tsx`**: explain that a «локація» can be an animal or a dish, and give an example question for modules that are not places (S22).
10. **`Game.tsx:307`**: «по колу, у тому ж порядку, що й телефон» instead of «за годинниковою стрілкою». Plus «й» between vowels (E8–E10).

**Total:** errors — 17, style and UX — 25, terminology consistency — 13, modules — 16 (11 of them with concrete replacements).
