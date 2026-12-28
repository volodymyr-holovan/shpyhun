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
  /** True while a started game waits to be continued (marked on the menu). */
  hasUnfinished(): boolean;
  /** The game's start screen. */
  home: Route;
  /** Online play: where a room link leads. Unset when this build does not offer it. */
  online?: Route;
  /**
   * Render a route that belongs to this game, or null when it isn't one of its routes. The screens are a
   * chunk of their own (core/ui/lazy-game.tsx); `load` fetches it, main.tsx calls it after the first paint.
   */
  render(route: Route): ComponentChildren | null;
  load(): Promise<void>;
  /** Fetch the chunk of the online screens ahead of the route that shows them (src/room-link.ts). */
  fetchOnline(): Promise<unknown>;
  /** Routes that show secret information: screenshots and the recents preview are blocked there. */
  isSecret(route: Route): boolean;
  /**
   * Read this game's saved data and start persisting it. Called once at boot with
   * the raw key → JSON map (keys without the storage prefix) and a corruption-aware reader.
   */
  boot(raw: ReadonlyMap<string, string>, read: Reader): void;
  /** Back gesture guard (e.g. "leave the round?"). Return true to allow leaving. */
  backGuard?(): boolean;
  /**
   * What a backup keeps of this game: its setup and the player's own sets, never a game in progress.
   * Spy has none here: its part stands at the top level of the file, where versions before 1.6 read it.
   */
  backup?(): unknown;
  /** Take a backup's part back. The value comes from a file: parse it as defensively as at boot. */
  restore?(raw: unknown): void;
  /** "Reset everything": put this game's in-memory state back to defaults (storage is wiped by the core). */
  reset(): void;
}
