# Adding a game

The app holds several party games behind one menu. This is how to add the next one; «Зайвий художник» (`src/games/artist`) is the smallest complete example of a game with a secret deal, «Alias» (`src/games/tlumach`) of one without, «Зіпсований телефон» (`src/games/telephone`) of one that sends files through a room, and «Just One» (`src/games/justone`) of one where everybody writes in turn, built almost wholly on shared pieces; all have one screen per phase, and an `online/` folder for rooms. Read [ARCHITECTURE.md](ARCHITECTURE.md) first.

## 1. Folder

Create `src/games/<id>/` (short lowercase id, e.g. `alias`):

```
src/games/<id>/
  index.tsx        GameDefinition: what the menu needs, loaded at once
  drawings.tsx     the picture on the menu and the start screen (what only the game's screens draw stands in a file of its own)
  routes.ts        route types, all named '<id>/…'
  logic/           pure rules, unit-tested, no DOM
  state/           signals, parsers, persistence of '<id>:' keys; state/index.ts is the chunk the shell wakes
  screens/         Preact screens; screens/index.tsx is the chunk with all of them
  styles/          the game's CSS (built on core tokens/components)
  i18n/uk/         messages (namespace '<id>'), and find.ts, the words the search knows it by
  content/uk/      built-in content, if any
```

## 2. Routes

```ts
// src/games/<id>/routes.ts
export type AliasRoute = { name: 'alias/home' } | { name: 'alias/round' };
```

Add it to the union in `src/games/routes.ts`:

```ts
export type GameRoute = SpyRoute | AliasRoute;
```

## 3. State

- Store every key as `<id>:<name>` (e.g. `alias:setup`). Spy's unprefixed keys are a legacy exception.
- Parse every stored value defensively with the helpers in `core/state/data.ts`; return `null` for unusable data so the reader keeps a copy and reports it.
- Export `boot<Game>(raw, read)` that reads the keys and starts persisting them with `schedule()` from `core/state/storage.ts`, and `reset<Game>()` that restores in-memory defaults.
- A game around a table (a setup, a game in progress, unfinished writing, a list with a memory of what was played) starts from `createKit` (`core/state/kit.ts`): it boots, stores, backs up and resets all of that through the game's own parsers. `core/state/party.ts` adds the people: how many, their names, a name changed later, two who swap seats.
- Shared device preferences (haptics, sound, keep-awake, language) live in `core/state/settings.ts`; don't duplicate them.

## 4. GameDefinition

```tsx
// src/games/<id>/index.tsx
export const aliasGame: GameDefinition = {
  id: 'alias',
  languages: ['uk'],                           // where it has words and cards of its own (I18N.md, «Content»)
  titleKey: 'alias.title',
  descriptionKey: 'alias.description',
  kind: 'words',                               // its shelf on the page of games (src/games/kinds.ts)
  tags: ['teams', 'loud'],
  home: { name: 'alias/home' },
  online: { name: 'alias/online' },            // optional: online play, where room links lead
  players: [4, 20],
  tile: () => <AliasTile />,
  ...lazyGame('alias', {                       // core/ui/lazy-game.tsx
    saved: 'alias:game',                       // the storage key of a game in progress
    state: () => import('./state'),
    screens: () => import('./screens'),
  }),
  fetchOnline: () => import('./online/screens/Online'), // a room link fetches it together with the screens
};
```

```ts
// src/games/<id>/state/index.ts
export const state: GameState = {
  boot: bootAlias,
  hasUnfinished,
  isSecret: (r) => r.name === 'alias/round',   // screens that show secret information (the online one is the core's)
  backup: () => setup.value,                   // optional, with restore
  restore: restoreSetup,
  reset: resetAlias,
};
```

```tsx
// src/games/<id>/screens/index.tsx
import '../i18n';                              // first: the game's messages (section 5)
import '../styles/game.css';                   // the game's CSS, except theme.css

export const screens: GameScreens = {
  render(r) { /* switch on r.name, return a screen or null */ },
  backGuard: aliasBackGuard,                   // optional
};
```

Register it in `src/games/registry.ts` (`GAMES`). `index.tsx` imports `styles/theme.css` (the menu shows the game's
colours) and must not import from `state/`, `logic/` or `screens/`: the menu has to open without reading the games
(ARCHITECTURE.md, «What loads when»). Numbers it repeats from the rules, like `players`, are compared with them in
`tests/unit/asleep.test.ts`.

## 5. Messages

The start of the app brings only what the menu and the game's state say; the rest comes with the screens:

- `src/games/<id>/i18n/uk/shell.ts` exports `shell`: `title`, `description` and whatever `state/` and `logic/` ask for. Add it to `uk` in `src/i18n/catalog.ts`.
- `src/games/<id>/i18n/uk/index.ts` exports the whole namespace object, `{ ...shell, home, … }`. Add its type to `Catalog` in `catalog.ts`.
- `src/games/<id>/i18n/index.ts` calls `addTexts({ alias })`; `screens/index.tsx` imports it first, and so does `tests/unit/setup.ts`.

`tests/unit/texts.test.ts` fails when the first script asks for a message that comes later. Use `t()` / `tn()` everywhere ([I18N.md](I18N.md)).

## 6. The game menu

The app opens on the game menu (`core/screens/Menu.tsx`, core route `menu`): one field of colour per
game, edge to edge. The menu writes the name itself; the game gives:

- `players: [min, max]`, shown under the name;
- `tile()`: the drawing, one `<svg viewBox="0 0 230 160" preserveAspectRatio="xMaxYMax meet">` in the paper-cut manner of `docs/concepts/12-redesign.md` §2 (`core/ui/papercut.ts`). Everything that lives is whole inside the 230 × 160, a ground line may run on past them. The menu puts it under the words, the page of games to the right of them, so check it at 320 px and on a phone on its side;
- `hasUnfinished()` in its state: the field then says «Незавершена гра»;
- `styles/theme.css`: the game's palette, bright for the menu and the start screen, deep for the rest (`tests/unit/palette.test.ts` checks the contrast).

From the thirteenth game on the menu is the page of games (`core/screens/Games.tsx`): shelves by `kind`, filters by
`tags`, and a search. For the search the game brings `i18n/uk/find.ts`: its other names (`other`), what it is
(`about`), what its picture shows (`look`) and what one does in it (`does`), in the words people would type
(`FindTexts` in `core/logic/find.ts`, which also weighs them). Then write five
descriptions a person might type, with a mistake or two, into `tests/unit/find.test.ts`.

The web version tells search engines and chats what is in it: the description in `index.html`, in English, names every game
(`tests/unit/web-version.test.ts` checks it), the lists for `<noscript>` and schema.org are written by `vite.config.ts`
from the English messages (`src/i18n/en.ts`), and the preview picture is rendered again with `scripts/render-web-assets.mjs`.

Shared pieces a game should reuse rather than copy:

- `core/state/roster.ts`: the people list (names typed once serve every game);
- `core/state/seats.ts`: the names written on a cover when the game was started without names;
- `core/ui/pass-round.tsx`: the whole secret deal, from the first cover to the last hand-over, and `RecheckSheet`, a second look that is counted in public. The game gives the words of the card. `core/ui/role-card.tsx` is the card alone;
- `core/ui/deal.tsx`: what both are made of (`useReveal`, `PassButton`, `RevealPad`, the guards), for a deal that looks different;
- `core/ui/turn.tsx` with `core/styles/turn.css`: a turn of one person at the table: the cover with the name (`CoverTurn`), a page to write on (`WritePage`), the band above (`TableBand`), the last page (`EndedPage`) and the names in the setup;
- `core/logic/lines.ts` and `core/logic/word-lint.ts`: content as a word a line, and the rules every list of words keeps;
- `core/ui/answer.tsx`: the closed cards of the last screen that open into the answers;
- `core/ui/pen.tsx` with `core/logic/line.ts`: drawing with a finger, as points and never as a picture;
- `<Screen game="<id>">`: scopes the game's tokens under `:root.game-<id>` (see `games/mafia/styles/theme.css`).
- The styles of all games end up on the page together: give the game's classes their own prefix. A rule for a shared class (`.play`, `.role-card`, …) belongs in the core or needs `[data-game='<id>']` (`tests/unit/styles.test.ts` checks it).

A backup (`src/backup.ts`) holds what `backup()` returns and hands it to `restore()`: the setup and the player's own sets, never a game in progress. Parse it as defensively as stored data.

## 7. Checklist

- [ ] Unit tests for the rules (`tests/unit/<id>-*.test.ts`) and the state parsers.
- [ ] e2e scenario in `tests/e2e/` for the fastest path through the game.
- [ ] Secrecy: secret screens declared in `isSecret`, roles hidden on blur/pause, hand-over guard where the phone is passed.
- [ ] The checks know the game: its colours in `tests/unit/palette.test.ts`, its words in `scripts/check-content.mjs` and `scripts/fit-check.mjs`, its screens in `scripts/sweep/<id>-states.mjs` (listed in `scripts/sweep/states.mjs`; the stress test starts from the same states) and `scripts/jump-check.mjs`, real touches in `scripts/android-e2e.mjs`.
- [ ] Every screen checked from 320 px phones to tablets, portrait and landscape; no overlaps, no stray scrolling.
- [ ] Android device suite still passes; iOS CI build still passes.
- [ ] Docs: this game's rules screen, its row in I18N.md («Content»), README feature list, the list of games in CLAUDE.md, the page for search engines (section 6).

## Online

A game can be played in rooms (`docs/concepts/07-online.md`, what each game does with them in `15-online-all.md`). What it brings itself:

- `online/logic.ts`: the room's state with a version tag (`<id>-1`), `GameRules` (pure `apply` and `tick`; an intent that does not fit returns the same object), a parser for snapshots and saved rooms, and `viewFor`, the only thing the screens read: nothing in it that this phone may not show. People are indexes into the append-only list of members (`core/net/people.ts`). Every step carries the scene it was made at (`step`). `lastWins` names the kinds of intent where only the last one matters (a setting, a name, a vote that can be changed): tapped in a hurry, they replace one another instead of queueing up. `nameOf` and `plays` let somebody who comes back with another device find their seat (`07-online.md` §18.2).
- `online/store.ts`: `createNetStore`, `shellFor` and `stepped` (`core/net/shell.ts`), the actions.
- `online/screens/Online.tsx`: `RoomScreen`, `DealRoom`, `OwnCard`, `AdminMenu`, `StepButton`, `Band` (`core/screens/online`); the game's own screens take their data and actions as props, so that both ways to play share them.
- `screens/OnlineLazy.tsx` with `lazyOnline`, a route `<id>/online` and the field `online` in `index.tsx`. The screen sets `onlineSecret` and `onlineBack` (`core/ui/online-flag.ts`); `lazyGame` asks them.
- What does not fit into a message (a drawing, a recording) goes through the shelf (`core/net/shelf.ts`): the state holds its name, the phones pass the thing itself once.
- `online/screens/preview.ts`: a still room for the layout sweep (`core/net/still.ts`).

Tests: the rules with every action passed through JSON, noise against the parser, the size of the largest room (one message holds 21 000 bytes), a simulator run with the host lost in the middle, and three or four browser pages with a reload (`tests/e2e/rooms.ts`), and the storm (`scripts/monkey-online.mjs`). Add the tag to `RELEASING.md`, «Online rooms and older versions».
