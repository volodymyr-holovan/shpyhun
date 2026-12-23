# Adding a game

The app holds several party games behind one menu. This is how to add the next one; «Тлумач» (`src/games/tlumach`) is the smallest complete example: offline only, one screen per phase. Read [ARCHITECTURE.md](ARCHITECTURE.md) first.

## 1. Folder

Create `src/games/<id>/` (short lowercase id, e.g. `alias`):

```
src/games/<id>/
  index.tsx        GameDefinition
  routes.ts        route types, all named '<id>/…'
  logic/           pure rules, unit-tested, no DOM
  state/           signals, parsers, persistence of '<id>:' keys
  screens/         Preact screens
  styles/          the game's CSS (built on core tokens/components)
  i18n/uk/         messages (namespace '<id>')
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
- Shared device preferences (theme, haptics, sound, keep-awake, reveal style, language) live in `core/state/settings.ts`; don't duplicate them.

## 4. GameDefinition

```tsx
// src/games/<id>/index.tsx
export const aliasGame: GameDefinition = {
  id: 'alias',
  titleKey: 'alias.title',
  descriptionKey: 'alias.description',
  home: { name: 'alias/home' },
  online: { name: 'alias/online' },            // optional: online play, where room links lead
  render(r) { /* switch on r.name, return a screen or null */ },
  isSecret: (r) => r.name === 'alias/round', // screens that show secret information
  boot: bootAlias,
  reset: resetAlias,
  backGuard: aliasBackGuard,                   // optional
};
```

Register it in `src/games/registry.ts` (`GAMES`) and import its CSS from its `index.tsx`.

## 5. Messages

Add `src/games/<id>/i18n/uk/index.ts` exporting the namespace object (with `title` and `description`) and merge it in `src/i18n/catalog.ts`: `export const uk = { core, spy, alias };`. Use `t()` / `tn()` everywhere ([I18N.md](I18N.md)).

## 6. The game menu

The app opens on the game menu (`core/screens/Menu.tsx`, core route `menu`). Each game draws its own
poster there:

- `players: [min, max]` is shown under the poster;
- `tile()` returns the poster content, inside the menu's button, in the game's own look. The posters share the height of the screen, so each needs container queries (`@container game-tile`) for low tiles: under 150 px without its small label, under 100 px one line with the name only (the player count then stands beside it);
- `hasUnfinished()` marks the poster «Незавершена гра».

The web version names the games in `index.html`, `public/manifest.webmanifest`, `core.menu.shareText` and the
preview picture (`scripts/render-web-assets.mjs`): add the new game there.

Shared pieces a game should reuse rather than copy:

- `core/state/roster.ts`: the people list (names typed once serve every game);
- `core/ui/deal.tsx`: the secret deal (`useReveal`, `PassButton`, `RevealPad`, the guards);
- `<Screen game="<id>">`: scopes the game's tokens under `:root.game-<id>` (see `games/mafia/styles/theme.css`).

Backups still hold Spy's data only; give each game a section when it needs one.

## 7. Checklist

- [ ] Unit tests for the rules (`tests/unit/<id>-*.test.ts`) and the state parsers.
- [ ] e2e scenario in `tests/e2e/` for the fastest path through the game.
- [ ] Secrecy: secret screens declared in `isSecret`, roles hidden on blur/pause, hand-over guard where the phone is passed.
- [ ] Every screen checked from 320 px phones to tablets, portrait and landscape, both themes; no overlaps, no stray scrolling.
- [ ] Android device suite still passes; iOS CI build still passes.
- [ ] Docs: this game's rules screen, README feature list.
