/**
 * The people of a room in the state of a game: they are kept by their index in the room's append-only
 * list of members (`GameCtx.roster`), which is short on the wire and never changes, also when a seat goes
 * on with another device.
 */
import { cleanLine, dedupeKey } from '../logic/text';
import { NAME_MAX } from '../state/roster';
import type { GameCtx, Pid } from './types';

/** Cap of the members list in the protocol: no index is larger. */
export const ROSTER_MAX = 100;

export const rosterOf = (c: Pick<GameCtx, 'roster' | 'members'>): readonly Pid[] => c.roster ?? c.members;

/**
 * The names after `pid` has called themselves `raw`; the same list when nothing changes. Unique among the
 * members («Олег», «Олег 2»). `shown` is the name a member goes by, typed or not.
 */
export function renamed(names: string[], pid: Pid, raw: unknown, c: GameCtx, shown: (pid: Pid) => string): string[] {
  const at = rosterOf(c).indexOf(pid);
  if (at < 0 || at >= ROSTER_MAX) return names;
  const name = cleanLine(raw, NAME_MAX);
  let unique = name;
  if (name) {
    const taken = new Set(c.members.filter((p) => p !== pid).map((p) => dedupeKey(shown(p))));
    for (let k = 2; taken.has(dedupeKey(unique)); k++) unique = `${name.slice(0, NAME_MAX - 3)} ${k}`;
  }
  if ((names[at] ?? '') === unique) return names;
  return Array.from({ length: Math.max(names.length, at + 1) }, (_, i) => (i === at ? unique : (names[i] ?? '')));
}

/** The names of people who are no longer members are dropped at a deal, so they never pile up. */
export const keptNames = (names: readonly string[], c: Pick<GameCtx, 'roster' | 'members'>): string[] => {
  const roster = rosterOf(c);
  return names.map((x, i) => (c.members.includes(roster[i] ?? '') ? x : ''));
};

export const parseNames = (raw: unknown): string[] => (Array.isArray(raw) ? raw.slice(0, ROSTER_MAX).map((x) => cleanLine(x, NAME_MAX)) : []);
