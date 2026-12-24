/**
 * Every game in the app, in menu order. The app opens on the game menu (core/screens/Menu.tsx).
 */
import type { Route } from '../core/ui/nav';
import type { GameDefinition } from './types';
import { spyGame } from './spy';
import { mafiaGame } from './mafia';
import { bunkerGame } from './bunker';
import { tlumachGame } from './tlumach';
import { artistGame } from './artist';

export const GAMES: readonly GameDefinition[] = [spyGame, mafiaGame, bunkerGame, tlumachGame, artistGame];

/** Where the app starts and where "home" leads. */
export const START_ROUTE: Route = { name: 'menu' };

/** The game a route belongs to (by its `<id>/` prefix). */
export function gameOf(route: Route): GameDefinition | undefined {
  const id = route.name.split('/')[0];
  return GAMES.find((g) => g.id === id);
}

/** True on screens that show secret information (no screenshots, no recents preview). */
export function isSecretRoute(route: Route): boolean {
  return gameOf(route)?.isSecret(route) ?? false;
}

/** Back guard of the game the current screen belongs to. */
export function backGuardFor(route: Route): (() => boolean) | undefined {
  const g = gameOf(route);
  return g?.backGuard ? () => g.backGuard!() : undefined;
}
