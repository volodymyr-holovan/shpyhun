import type { ComponentChildren } from 'preact';
import type { Route } from '../core/ui/nav';
import type { Reader } from '../core/state/data';
import type { TextKey } from '../core/i18n';
import type { Kind, Tag } from './kinds';
import type { Language } from '../i18n/languages';

/**
 * Everything the app shell needs to know about one game. A new game is a folder
 * under src/games/<id>/ exporting one of these from index.ts, added to
 * src/games/registry.ts and its routes to src/games/routes.ts.
 * See docs/ADDING-A-GAME.md.
 */
export interface GameDefinition {
  /** Stable id: route prefix (`<id>/…`) and storage-key prefix (`<id>:…`) for new games. */
  id: string;
  /** i18n key of the game's name. */
  titleKey: TextKey;
  /** i18n key of a one-line description (screen readers on the game menu). */
  descriptionKey: TextKey;
  /** The shelf it stands on, and what else it is (docs/concepts/17-many-games.md §4); its words for the search are in i18n/<lang>/find.ts. */
  kind: Kind;
  tags: readonly Tag[];
  /** In which languages it can be played: where it has words, cards and sets of its own (docs/I18N.md, «Content»). */
  languages: readonly Language[];
  /** Smallest and largest group the game supports (shown on the game menu). */
  players: readonly [min: number, max: number];
  /** The game's picture on its field of the game menu (an SVG that keeps to the right half). */
  tile(): ComponentChildren;
  /** The game's start screen. */
  home: Route;
  /** Online play: where a room link leads. Unset when this build does not offer it. */
  online?: Route;
  /** Fetch the chunk of the online screens ahead of the route that shows them (src/room-link.ts). */
  fetchOnline(): Promise<unknown>;

  /* The rest is made by lazyGame() (core/ui/lazy-game.tsx) from the game's state/index.ts and screens/index.tsx. */

  /** What storage held at the start: the raw key → JSON map (keys without the storage prefix) and a reader that reports corruption. */
  boot(raw: ReadonlyMap<string, string>, read: Reader): void;
  /** A game in progress is saved, so its state is worth fetching before the menu is drawn. */
  mayContinue(raw: ReadonlyMap<string, string>): boolean;
  /** Fetch the state and give it what storage held. Rejects without a network and a copy of the chunk. */
  wake(): Promise<void>;
  /** True while a started game waits to be continued (marked on the menu); false while the state is not here. */
  hasUnfinished(): boolean;
  /** Fetch the screens and the state. main.tsx calls it after the first paint. */
  load(): Promise<void>;
  /** Draw a route of this game (a waiting screen while it is being fetched). */
  render(route: Route): ComponentChildren | null;
  /** Routes that show secret information: screenshots and the recents preview are blocked there. */
  isSecret(route: Route): boolean;
  /** Back gesture guard (e.g. "leave the round?"). Return true to allow leaving. */
  backGuard(): boolean;
  /** The game's part of a backup, undefined when it has none. Only after `wake`. */
  backup(): unknown;
  restore(raw: unknown): void;
  /** "Reset everything". */
  reset(): void;
}
