# German: the version and the page that lets a native speaker check it

Status: v1, 1 January 2027. The owner asked for a German version that a German friend can **play** and **correct** before anything of it reaches players. The same day the owner decided that German goes into the app at once, with the texts as they are, and that the friend's corrections follow in a later version: since 1.12.0 `READY` in `src/i18n/languages.ts` names German in every build, and `REVIEW=1` only adds the hooks of the reviewer's page. «Брехалище» stays out of the German version for now.

## 1. What the friend gets

A folder with one page, `Spion-auf-Deutsch.html`. It needs no server, no installation and no network (except for rooms with people). The friend does not read Ukrainian; the page speaks German. What the page writes lies next to it:

| File | What |
|---|---|
| `korrekturen.json` | only what the friend approved (as it was, in another variant, or reworded) and the remarks they wrote |
| `zwischenstand.json` | everything unfinished: drafts, the place where they stopped. With both files the work goes on at another computer |

Only Chrome and Edge let a page write into a folder, and only after the folder was pointed out once. Elsewhere the work is kept by the browser and the file is downloaded with a button. The browser keeps a copy in any case, so a closed page loses nothing.

## 2. The page

- **On the left** the areas: how it works, what all games share, every game, the search, words for later, my corrections. Each says how much of it is checked.
- **In the middle** a phone. It shows **where the text is used** as soon as a row is touched, with the text marked, in a place the app really has; every change is seen there at once, and a line below says when the text no longer fits. With «Spielen» the same phone is the whole game. «Text wählen» turns it round: the next tap on any text of the running game opens its row.
- **On the right** the area: the rules of the game as its players read them, then the table. A row has the Ukrainian original (a tap shows how it sounds and what each word means), the German text, its variants, «Passt» (approve), a field to rewrite it, and a remark («springt», «passt nicht rein»). Filters: open, changed, approved, with remarks; search; long word lists in pages with «Ganze Seite passt».

The owner asked for this order (navigation, game, translator's panel) after seeing the table in the middle.

### The places

A text is shown on a real screen, not on a mock-up. A recorder (`scripts/review-places.mjs`, `review/record.ts`) keeps the page's markup each time something appears, with the message's key at its text node. It looks in two ways: bots play every game on the built page and open every sheet there is, and the states of the layout sweep (`scripts/sweep`) are set up one after another in Ukrainian and switched to German. Names and words of those examples become German ones (`scripts/review-samples.json`). Of all that was seen, the fewest screens are kept that show every text up to three times. The page draws that markup with the app's own styles and the texts as they are now. Words of the content use the screen of their game with the word put in. A text that nobody could bring up (rare errors) is shown as a notice, and the page says so.

### Bots

Bots are whole phones: hidden copies of the app, each with its own storage, that read their screen and tap like a person (slowly enough to be watched). On one phone a bot takes the turns of all players but the first. In a room bots come in through the same door as people, over a small relay inside the page (`review/hub.ts`) that speaks the protocol of the public ones and passes everything on to them when the room is open for people. So a room may have people and bots at once. A tray shows the bots' screens: that is where one sees what a captain or a spy sees.

Other tools on the phone's frame: size (320, 360, 390, 430, tablet, on its side), «back», the menu, forget everything, and the clock of a game on one phone 30 seconds ahead.

## 3. Localised, not translated

- **Interface**: what a German would say there. Idioms and jokes are German ones.
- **Content** is made anew (`docs/I18N.md`): locations Germans know, rare German words, German characters in the bunker.
- **Address**: «ihr» for the table, «du» for whoever holds the phone. Never «Sie», no orders in the infinitive where a person is addressed; buttons are infinitives or nouns («Weitergeben», «Neue Runde»).
- **People**: «Spieler» is fine and short. About a named person neutral: «Mara ist raus», not «Der Spieler Mara wurde …».
- **Typography**: „…“ and ‚…‘, apostrophe ’, a dash is – with spaces (never —), … as one sign, `17 %` with a no-break space, z. B. with a no-break space. No «».
- **Length**: a German text may be a quarter longer than the Ukrainian at most; a button or a tab not at all. 320 px phones are real. Long compounds are broken up («Wörter pro Runde», not «Rundenwörteranzahl»).
- No war, nothing that needs news to be understood, no brands as jokes at their cost, nothing only one town knows.

### Glossary

| Ukrainian | German | Variants offered to the reviewer |
|---|---|---|
| Шпигун (the game, the role) | Spion | Undercover, Der Maulwurf |
| Мафія | Mafia | |
| Бункер | Bunker | |
| Alias | Alias | Sag’s anders, Umschreibung |
| Зайвий художник | Kunstfälscher | Der falsche Künstler, Falscher Pinsel |
| Зіпсований телефон | Stille Post | Flüsterpost |
| Just One, Codenames | the same | |
| 17% | 17 % | Nie gehört, Wörterschwindel |
| гравець, раунд, хід | Spieler, Runde, Zug | |
| ведучий | Spielleitung | |
| роздати (ролі) | austeilen | verteilen |
| Передати (телефон) | Weitergeben | |
| Відкрити (картку) | Aufdecken | |
| накривка, картка | Karte; «verdeckt» | |
| локація | Ort | |
| набір | Set | Paket |
| кімната, код кімнати | Raum, Raumcode | |
| адмін кімнати | Admin | |
| голосувати, голосування | abstimmen, Abstimmung | |
| підказка | Hinweis | Tipp |
| капітан, команда | Kapitän, Team | |
| полотно, аркуш, олівець | Blatt, Stift | |
| вибути | raus sein / ausscheiden | |
| Гравець 1 | Spieler 1 | |
| налаштування | Einstellungen | |
| Готово, Далі, Назад, Скасувати, Закрити | Fertig, Weiter, Zurück, Abbrechen, Schließen | |

## 4. Files

| Where | What |
|---|---|
| `src/core/i18n/de/`, `src/core/bluff/i18n/de/`, `src/games/<id>/i18n/de/` | the interface: the same files and exports as in `uk/` |
| `src/games/<id>/content/de/` | the content: the same files and shapes as in `uk/`, ids begin with `de-` |
| `review/variants/<area>.json` | other good wordings: `{ "spy.title": { "alt": ["Undercover"], "why": "…" } }`; `why` is German, at most twelve words, and may be missing. A plural message has alternatives of its own shape (`{ "one": …, "other": … }`) |
| `review/originals/<game>.json` | for content that was taken over and not made anew: `{ "Flughafen": "Аеропорт" }` |
| `review/dictionary.txt` | every Ukrainian word form of the interface and of the originals above, with its stress and its meanings (written by Claude, not taken from a printed dictionary) |
| `review/` | the page itself; `scripts/build-review.mjs` puts everything into one file |

Commands:

```
node scripts/build-review.mjs             the whole page → review-dist/Spion-auf-Deutsch/ (not in git)
node scripts/build-review.mjs page        only the page anew, with the app as it was built last
node scripts/review-places.mjs            record the places: bots play; `sweep`: the states of the layout sweep
node scripts/review-check.mjs room        bots play every game in a room (`phone`: on one phone); errors, Ukrainian left, too wide
node scripts/review-flow.mjs              the reviewer's way: change, approve, close, come back, another browser
npm run check:content                     the rules for the German content too (scripts/check-content-languages.mjs)
```

## 5. While the review goes on

The page the reviewer has is frozen; the app is not. What was given away, and from what:

| Page | Given | App | Commit | Tag |
|---|---|---|---|---|
| 1 | 1 January 2027 | 1.11.0 (`9345162`) and the German version | `63f8f6b` | `german-review-1` (local, not pushed) |

The commit builds that very page again, byte for byte, as long as `review/places.json` is the one of that day. It is not in git; a copy lies with the page's zip in `review-dist/given/2027-01-01-v1.11.0-63f8f6b/`, on the owner's computer only. `korrekturen.json` names the app's version (`1.11.0`), not the page: every new page gets a row here and a tag.

So that nothing breaks meanwhile:

- **New work on the app is done on `main`**; `german` was merged into it for 1.12.0. New Ukrainian messages get their German in the same commit: `tests/unit/languages.test.ts` lists the messages German lacks; it does not see a Ukrainian text that changed under the same key. For those: `git diff german-review-1 -- 'src/**/uk/**' 'src/**/uk.ts'`.
- **Keys of messages and words of the content are the reviewer's addresses.** Renaming a key or replacing a word is allowed, but the correction must then be carried over by hand; `git diff german-review-1` shows what became of it.
- **No second page without a plan for the first one's work.** The page keeps an approval as «this key is fine», without the wording it was given for. Opened with the old `zwischenstand.json`, a newer page would count changed texts as approved and drop approvals of words that are gone. Take in `korrekturen.json` first, or teach the page to compare with the texts of the tag.

## 6. After the review

Every correction is compared before it goes in: `vorher` is what the reviewer saw. Is it still the text of today, `jetzt` goes in. Is it not, somebody has changed the text since, and both are looked at. An approval («unverändert») holds only for the wording in `vorher`. An `id` that is gone is looked for with the tag. Texts that are newer than the tag nobody has checked: they go to the reviewer in the next round.

`korrekturen.json` names every text by the key of its message (`mafia.roles.don.name`) or by its game and the line (`justone#Leuchtturm`), what stood there (`vorher`) and what shall stand there (`jetzt`). Nothing else may be touched: what is not in the file has not been looked at. A role's name also stands in Mafia's rules, stories and voice lines: another name must be changed there too. A line of the narrator that changes has to be recorded anew (`docs/research/mafia-voice.md`, «German»); a voice for «Брехалище» comes with its German facts. The page of `german-review-1` was made before the recordings: there the browser's own German voice reads the narrator's lines, if the computer has one (`aloud` in `src/games/mafia/voice.ts`).
