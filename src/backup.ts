/**
 * The backup file: every game's setups and own sets, the people, the favourites and the settings, in one JSON file.
 * Spy's part stays at the top level, exactly as versions before 1.6 wrote it, so an old backup opens
 * here and a new one still gives an old version what it knows; the other games are under `games`.
 * Asks every game, so they all have to be awake (wakeAll in games/registry.ts).
 */
import { batch } from '@preact/signals';
import { isObj, own } from './core/state/data';
import { favourites, parseIds } from './core/state/games';
import { flush } from './core/state/storage';
import { applyBackup as applySpy, makeBackup as makeSpy, readBackup as readSpy, type BackupPreview as SpyPreview } from './games/spy/state/store';
import { GAMES } from './games/registry';

/** Larger files are not ours (the picker has its own, higher limit). */
const MAX_PART = 4_000_000;

export interface Backup extends SpyPreview {
  games: Record<string, unknown>;
  /** Null in a file from before there were any: the ones on this phone stay. */
  favourites: string[] | null;
}

export function makeBackup(): string {
  const games: Record<string, unknown> = {};
  for (const g of GAMES) {
    const part = g.backup();
    if (part !== undefined) games[g.id] = part;
  }
  return JSON.stringify({ ...(JSON.parse(makeSpy()) as object), games, favourites: favourites.value }, null, 1);
}

export function readBackup(text: string): Backup | null {
  const spy = readSpy(text);
  if (!spy) return null;
  const parts: Record<string, unknown> = {};
  const raw = JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text) as unknown;
  const games = isObj(raw) ? own(raw, 'games') : undefined;
  const fav = isObj(raw) ? own(raw, 'favourites') : undefined;
  if (isObj(games)) for (const g of GAMES) {
    const part = own(games, g.id);
    if (isObj(part) && JSON.stringify(part).length <= MAX_PART) parts[g.id] = part;
  }
  return { ...spy, games: parts, favourites: Array.isArray(fav) ? parseIds(fav) : null };
}

export function applyBackup(b: Backup): void {
  batch(() => {
    applySpy(b);
    if (b.favourites) favourites.value = b.favourites;
    for (const g of GAMES) if (g.id in b.games) g.restore(b.games[g.id]);
  });
  flush();
}
