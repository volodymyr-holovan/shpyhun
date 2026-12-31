/**
 * Every game in the app, in menu order. The app opens on the game menu (core/screens/Menu.tsx).
 */
import { signal } from '@preact/signals';
import { locale } from '../core/i18n';
import { PSEUDO } from '../i18n/languages';
import type { Route } from '../core/ui/nav';
import type { GameDefinition } from './types';
import { spyGame } from './spy';
import { mafiaGame } from './mafia';
import { bunkerGame } from './bunker';
import { tlumachGame } from './tlumach';
import { artistGame } from './artist';
import { telephoneGame } from './telephone';
import { justoneGame } from './justone';
import { codenamesGame } from './codenames';
import { balderdashGame } from './balderdash';
import { fibsGame } from './fibs';

export const GAMES: readonly GameDefinition[] = [spyGame, mafiaGame, bunkerGame, tlumachGame, artistGame, telephoneGame, justoneGame, codenamesGame, balderdashGame, fibsGame];

/** Stand-ins, to see the menu with thirty games (scripts/sweep/menu-states.mjs). Only the dev server knows them. */
export const standIns = signal<readonly GameDefinition[]>([]);

/** The games of the language in use. The others are not in the menu; a room link still opens them, for the host's phone brings the words. */
export const gamesHere = (): readonly GameDefinition[] => {
  const lang = locale.value;
  const here = lang === PSEUDO ? GAMES : GAMES.filter((g) => (g.languages as readonly string[]).includes(lang));
  return import.meta.env.DEV && standIns.value.length ? [...here, ...standIns.value] : here;
};

/** The saved state of every game, for what asks all of them: a backup, «reset everything». */
export const wakeAll = (): Promise<unknown> => Promise.all(GAMES.map((g) => g.wake()));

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
  return g && (() => g.backGuard());
}
