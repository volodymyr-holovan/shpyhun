import type { ComponentChildren } from 'preact';
import type { Route } from '../core/ui/nav';
import type { Reader } from '../core/state/data';

/**
 * Everything the app shell needs to know about one game. A new game is a folder
 * under src/games/<id>/ exporting one of these from index.ts, added to
 * src/games/registry.ts and its routes to src/games/routes.ts.
 * See docs/ADDING-A-GAME.md.
 */
export interface GameDefinition {
  /** Stable id: route prefix (`<id>/…`) and storage-key prefix (`<id>:…`) for new games. */
  id: string;
  /** i18n key of the game's name (for the future game menu). */
  titleKey: string;
  /** i18n key of a one-line description (for the future game menu). */
  descriptionKey: string;
  /** The game's start screen. */
  home: Route;
  /** Render a route that belongs to this game, or null when it isn't one of its routes. */
  render(route: Route): ComponentChildren | null;
  /** Routes that show secret information: screenshots and the recents preview are blocked there. */
  isSecret(route: Route): boolean;
  /**
   * Read this game's saved data and start persisting it. Called once at boot with
   * the raw key → JSON map (keys without the storage prefix) and a corruption-aware reader.
   */
  boot(raw: ReadonlyMap<string, string>, read: Reader): void;
  /** Back gesture guard (e.g. "leave the round?"). Return true to allow leaving. */
  backGuard?(): boolean;
  /** "Reset everything": put this game's in-memory state back to defaults (storage is wiped by the core). */
  reset(): void;
}
