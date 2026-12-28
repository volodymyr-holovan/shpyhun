/**
 * Which games this phone likes and has played lately (key `core:games`): the shelf «Ваші» on the page of
 * games. Ids only, the newest first; nothing is counted and nothing leaves the phone.
 */
import { effect, signal } from '@preact/signals';
import { route } from '../ui/nav';
import { NO_FILTER, type Filter } from '../logic/shelf';
import { isObj, own, type Reader } from './data';
import { schedule } from './storage';

const KEY = 'core:games';
const FAV_MAX = 99;
const LAST_MAX = 12;
const ID_RE = /^[a-z][a-z0-9-]{0,31}$/;

export const favourites = signal<readonly string[]>([]);
export const lastPlayed = signal<readonly string[]>([]);

/** What is being looked for: kept while the app is open, so «back» from a game finds the page as it was. */
export const wanted = signal<{ text: string; filter: Filter }>({ text: '', filter: NO_FILTER });
/** How far down the page of games was when a game was opened from it. */
export const place = { y: 0 };

/** A game removed from the app may stay in the lists: whoever shows them asks the registry. */
export function parseIds(raw: unknown, max = FAV_MAX): string[] {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.slice(0, FAV_MAX * 2).filter((x): x is string => typeof x === 'string' && ID_RE.test(x)))].slice(0, max);
}

interface Saved {
  fav: string[];
  last: string[];
}
const parse = (raw: unknown): Saved | null => (isObj(raw) ? { fav: parseIds(own(raw, 'fav')), last: parseIds(own(raw, 'last'), LAST_MAX) } : null);

let persisting = false;

export function bootGames(read: Reader): void {
  const saved = read(KEY, parse);
  favourites.value = saved?.fav ?? [];
  lastPlayed.value = saved?.last ?? [];
  if (persisting) return;
  persisting = true;
  effect(() => {
    const v = { fav: favourites.value, last: lastPlayed.value };
    schedule(KEY, () => (v.fav.length || v.last.length ? v : undefined));
  });
  effect(() => {
    const [id, screen] = route.value.name.split('/');
    if ((screen === 'game' || screen === 'online') && lastPlayed.peek()[0] !== id) lastPlayed.value = parseIds([id, ...lastPlayed.peek()], LAST_MAX);
  });
}

export function resetGames(): void {
  favourites.value = [];
  lastPlayed.value = [];
  wanted.value = { text: '', filter: NO_FILTER };
}

export function toggleFavourite(id: string): void {
  const now = favourites.value;
  favourites.value = now.includes(id) ? now.filter((x) => x !== id) : parseIds([id, ...now]);
}
