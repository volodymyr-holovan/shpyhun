# Shpyhun («Шпигун»)

Ten party games in Ukrainian for a table with one phone, or for everybody on their own phone by a room code: a Spyfall-like spy game, Mafia (Werewolf), Bunker, two drawing games, four word games and one about facts nobody believes. Free and offline, no ads, no accounts.

**[Play in the browser](https://volodymyr-holovan.github.io/shpyhun/)** · **[Download for Android](https://github.com/volodymyr-holovan/shpyhun/releases/latest)** · [iPhone and iPad](#install)

![The game menu, a Mafia role card, a chain of «Зіпсований телефон», the board of «Codenames» and the truth in «Брехалище»](docs/images/games.webp)

- **«Шпигун»** (Spy): everyone sees the same secret location except the spy, who has to blend in.
- **«Мафія»** (Mafia): the town against the family. The phone deals the roles secretly (13 roles, each with its own illustrated card) and then either serves as the host's notebook, or hosts the game itself: it lies in the middle of the table and speaks every command in Ukrainian. Rules, roles and variants are in the app ([concept](docs/concepts/06-mafia.md), [rules research](docs/research/mafia-rules.md)).
- **«Бункер»** (Bunker): a catastrophe, a shelter with room for half the group and a secret dossier each. The players argue about who gets in; the phone deals, keeps the public record and helps to vote ([concept](docs/concepts/09-bunker.md)).
- **«Alias»**: teams explain words against the clock. The explainer holds the phone; more than 20,000 words in three levels, one of them for children, and none comes back before the others have had their turn; the last word is open to everyone. In the hat mode the same words go round three times: explained, mimed, then said in one word ([concept](docs/concepts/11-tlumach.md)).
- **«Зайвий художник»** (the odd artist): the table draws one picture on the phone, a line each, and one player does not know what it is. More than 3,300 subjects in 28 themes, a pencil of one's own colour, and at the end only the odd one's lines stay in colour ([concept](docs/concepts/13-artist.md)).
- **«Зіпсований телефон»** (broken telephone): the first player draws a task, the second writes what they see, the third draws what is written, and so on; then the whole chain is shown. On several phones there are as many chains as players, all at once ([concept](docs/concepts/16-broken-telephone.md)).
- **«Just One»**: everybody but one knows the word and writes a hint of one word; hints that are alike go out before the guesser sees them. All play against the pack ([concept](docs/concepts/19-just-one.md)).
- **«Codenames»**: 25 words on the table, two teams, and only the captains know whose words are whose. One word and a number have to point at several at once ([concept](docs/concepts/20-codenames.md)).
- **«17%»**: a rare word and what it might mean. Everybody makes a meaning up, one is real, and all vote for the one they believe ([concept](docs/concepts/21-balderdash.md)).
- **«Брехалище»** (the fibbing place): a true fact that is hard to believe, with a gap in it. Everybody fills the gap with a lie, the truth is mixed in, and all vote for what they believe. More than 2,400 facts in 26 categories, each with its source in [docs/facts](docs/facts/README.md) ([concept](docs/concepts/22-fibs.md)).

The menu finds a game by its name, by its picture or by a description, mistakes included: «нас восьмеро, один малює, інші вгадують» is enough ([how the search works](docs/concepts/17-many-games.md)).

## «Шпигун»

The app deals the roles secretly, runs an optional timer and keeps your location sets; the game itself happens out loud.

- **Fastest start**: the number of players and «Роздати ролі», nothing else. The whole setup is one sentence whose words can be tapped; names, the timer and several spies are optional.
- **Three modes**: associations (one word each), questions (players question each other) and a similar word: everybody has one, the spy's is a little different, and nobody knows whose it is, the spy included ([concept](docs/concepts/14-near-word.md)).
- **3 to 99 players** on one device.
- **20 built-in sets** (480 locations: places, Ukraine, animals, countries and cities, food, jobs, sport, transport, space, fairy tales, holidays) and an editor for your own sets, with import and export through files or plain text for messengers. (The code calls a set a "module".)
- **A whole round on the phone**: the clock, who asks first, a vote (everyone points at once; online, on each phone), the spy's last guess, and a finale that opens the answers one by one.
- **Secrecy**: a tap opens your role and it stays until you press «Передати», which hides it and hands the phone on in one move; a hand-over guard against double taps; roles hidden the moment the app loses focus; screenshots blocked during the game on Android; public counters when someone re-checks their role.
- **Difficulty per set** (easy / medium / hard), shown in the library and the picker; rate your own sets in the editor.
- **Online rooms** in every game: a short code (five characters, longer only when that one is taken), no accounts and no server of ours, end-to-end encrypted. Whoever drops out comes back to their seat under the same name, and the app reminds them of the room ([rooms](docs/concepts/07-online.md), [each game online](docs/concepts/15-online-all.md)).
- **Offline, private**: no accounts, no ads, no analytics. The network is used for the Android update check against this repository's releases and for online rooms, which players open themselves.
- **The course of the game** at the top of every page on one phone: who has played, whose turn it is, who comes; a tap shows all of it, and «Завершити й порахувати» ends the game there with winners ([concept](docs/concepts/25-clearer-play.md)).
- **Patch notes** in the app after every update and in the settings; Google forms in the player’s language for a story about a game or a fault, which the app only opens.
- **Ukrainian, German and English.** The words, sets and cards are chosen for each language, not translated; «Брехалище» is in Ukrainian only so far and stands grey in the other two. A native speaker is still checking the German ([concept](docs/concepts/24-german.md)); nobody has checked the English yet ([concept](docs/concepts/26-english.md)). The app opens in the language of the phone, in English when it does not speak that one, and then in whichever was chosen in the settings. **Russian is only begun**: the menu and the settings speak it, every game still stands there in grey ([docs/I18N.md](docs/I18N.md)). The code is ready for more games ([docs/ADDING-A-GAME.md](docs/ADDING-A-GAME.md)).

## Install

**Android 7.0+** (phones and tablets): download `Shpyhun-x.y.z.apk` from the [latest release](https://github.com/volodymyr-holovan/shpyhun/releases/latest) and open it on the phone. Android asks once to allow installs from that source.

The app then updates itself: on every start, when it is brought back after an hour, or from *Settings → Updates* it checks this repository's releases, downloads a newer APK, verifies that it is signed with the same key and hands it to the Android installer. No update is offered in the middle of a game. Testers enter a code in the settings and get the builds of the branch `test` instead ([docs/RELEASING.md](docs/RELEASING.md), «The test version»).

**iPhone and iPad**: open <https://volodymyr-holovan.github.io/shpyhun/> in Safari, then *Share → Add to Home Screen*. It opens full screen like an app, works offline and updates itself. A native iOS app is prepared but not released ([docs/IOS.md](docs/IOS.md)).

**Any phone or computer, in the browser**: <https://volodymyr-holovan.github.io/shpyhun/> ([how it is published](docs/RELEASING.md#the-web-version)). Nothing to install, works offline after the first visit, and can be added to the home screen. To run it locally: `npm run build && npm run preview`, then open http://localhost:4173.

**Room links**: «Поділитися» in an online lobby sends the room code and a link such as `…/shpyhun/#r=A7K3M&g=spy`. It opens the join screen with the code filled in, in the browser or in the installed Android app (allow it once in *Settings → «Посилання на кімнати»*); the player joins with one tap. The code sits after `#`, a part browsers never send to the web host, and the app removes it from the address bar at once.

## Develop

Requirements: Node 22. For Android: JDK 21 and the Android SDK (paths in `scripts/android-env.sh`). For iOS: a Mac with Xcode 16.

```bash
npm ci
npm run dev            # http://localhost:5173 with hot reload
npm test               # unit tests
npm run check:content  # validate built-in modules
npx playwright test --project=android-chrome --project=iphone-webkit --project=desktop-chrome
```

More in [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md): Android builds and the emulator device suite, the layout sweep across screen sizes, and the iOS workflow.

## Release

```bash
scripts/android-release.sh patch "What changed"
```

Runs the checks, builds the signed APK, tags `vX.Y.Z` and publishes the GitHub release that installed apps pick up. The tag also deploys the web version. See [docs/RELEASING.md](docs/RELEASING.md). The signing key lives in `android/keystore/` (never in git); keep a backup, or existing installs cannot be updated.

## Documentation

| | |
|---|---|
| [CLAUDE.md](CLAUDE.md) | Product, design and engineering rules for every change (for people and AI assistants) |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Code layout, navigation, state, secrecy model, platform layer |
| [docs/ADDING-A-GAME.md](docs/ADDING-A-GAME.md) | How to add another game |
| [docs/I18N.md](docs/I18N.md) | Message catalogs, plurals, adding a language |
| [docs/IOS.md](docs/IOS.md) | iOS project status and release checklist |
| [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) | Tooling, tests, device testing |
| [docs/RELEASING.md](docs/RELEASING.md) | Versions, releases, signing key |
| [SECURITY.md](SECURITY.md) | Security model and how to report a problem |
| `docs/concepts`, `docs/research`, `docs/reviews`, `docs/mockups` | Historical design records: concepts, critiques, research and review reports |

## Tech

Vite 7, Preact 10 with signals, TypeScript (strict), Capacitor 8 (Android, iOS), Vitest, Playwright. The release APK is about 3 MB, most of it the narrator's voice and the Mafia cards. The web version draws its menu from about 63 KB of code and styles (gzipped) plus 105 KB of subset fonts and fetches the games right after it.

## License

All rights reserved. The source is public for transparency and review; contact the owner for any other use.

## Credits

- **Mafia narrator**: generated locally with [VoiceStudio](https://github.com/debpalash/VoiceStudio) (k2-fsa OmniVoice, model weights **CC BY-NC**: the recordings may only be used non-commercially) from the voice «Mykyta» of the Ukrainian [OpenTTS-UK](https://huggingface.co/datasets/Yehor/opentts-uk) dataset (Apache-2.0). The German and the English narrator are designed voices, nobody's own. Details and the commands to re-make a line: [docs/research/mafia-voice.md](docs/research/mafia-voice.md).
- **Mafia role cards**: drawn for this app in VectorCraft from generated SVG scenes ([docs/research/mafia-art.md](docs/research/mafia-art.md)).
- **Fonts**: Alegreya Sans and Alegreya by Juan Pablo del Peral, Huerta Tipográfica (SIL Open Font License).
- The full texts of the licences ship with every copy of the app: [public/licenses.txt](public/licenses.txt), written by `npm run licenses` after a dependency changes.
