/**
 * Drawing from a long list without repeats, the way people deal from a pack: everything comes round once
 * before anything comes round again.
 *
 * - A line of the list is known by its number. **New lines go to the end of the list and one that has to
 *   go is replaced where it stands**, so an update keeps what the phone remembers.
 * - Drawing and marking are two steps: `drawIndex` only looks, and the game calls `markUsed` once the line
 *   has really been played. What was dealt and never played stays new.
 * - When nine tenths are used, the next circle begins. Waiting for the very last ones would make the end
 *   of a circle predictable. The lines played last stay out until others have been played in between.
 * - Once in a while (1 in 25) an old acquaintance comes back early.
 *
 * A bit per line and a short tail of numbers: 10 000 lines take under 4 KB of storage. A draw looks at a
 * handful of lines, however long the list is.
 */
import { cryptoU32, randInt, type U32Source } from './random';

export interface Deck {
  readonly size: number;
  /** One bit per line: played in this circle. */
  readonly bits: Uint8Array;
  used: number;
  /** The lines played last, the newest at the end. They never come back early. */
  recent: number[];
}
/** As it is stored. */
export interface PackedDeck {
  b: string;
  r: number[];
}

const CIRCLE = 0.9;
const ECHO = 25;
const RECENT_MAX = 400;
/** Blind tries before the list is walked: with a tenth of it new, all of them miss once in 68 draws. */
const TRIES = 40;

export const newDeck = (size: number): Deck => ({ size, bits: new Uint8Array((size + 7) >> 3), used: 0, recent: [] });
export const isUsed = (d: Deck, i: number): boolean => (d.bits[i >> 3]! & (1 << (i & 7))) !== 0;
export const freshLeft = (d: Deck): number => d.size - d.used;
const recentCap = (size: number): number => Math.min(RECENT_MAX, Math.max(size > 1 ? 1 : 0, size >> 2));

function put(d: Deck, i: number): void {
  if (isUsed(d, i)) return;
  d.bits[i >> 3]! |= 1 << (i & 7);
  d.used++;
}

/** The number of a line to play next. `ok` refuses lines that do not suit right now (already on the table). */
export function drawIndex(d: Deck, ok: (i: number) => boolean = () => true, rng: U32Source = cryptoU32): number {
  const n = d.size;
  const old = d.used - d.recent.length;
  if (old * 10 >= n && randInt(ECHO, rng) === 0) {
    for (let k = 0; k < TRIES; k++) {
      const i = randInt(n, rng);
      if (isUsed(d, i) && !d.recent.includes(i) && ok(i)) return i;
    }
  }
  const fresh = (i: number) => !isUsed(d, i) && !d.recent.includes(i) && ok(i);
  for (let k = 0; k < TRIES; k++) {
    const i = randInt(n, rng);
    if (fresh(i)) return i;
  }
  // A short list, or most of it refused: walk it from a random place, new lines first, the last played last.
  const from = randInt(n, rng);
  const walk = (fits: (i: number) => boolean): number => {
    for (let k = 0; k < n; k++) if (fits((from + k) % n)) return (from + k) % n;
    return -1;
  };
  for (const fits of [fresh, (i: number) => !d.recent.includes(i) && ok(i), ok]) {
    const i = walk(fits);
    if (i >= 0) return i;
  }
  return from;
}

/** The line has been played. */
export function markUsed(d: Deck, i: number): void {
  if (!(i >= 0 && i < d.size)) return;
  const at = d.recent.indexOf(i);
  if (at >= 0) d.recent.splice(at, 1);
  d.recent.push(i);
  if (d.recent.length > recentCap(d.size)) d.recent.shift();
  put(d, i);
  if (d.used < Math.ceil(d.size * CIRCLE)) return;
  d.bits.fill(0);
  d.used = 0;
}

export const packDeck = (d: Deck): PackedDeck => ({ b: btoa(String.fromCharCode(...d.bits)), r: d.recent });

/** The deck of a list that has `size` lines now; whatever cannot be read counts as new. */
export function unpackDeck(raw: unknown, size: number): Deck {
  const d = newDeck(size);
  if (typeof raw !== 'object' || raw === null) return d;
  const { b, r } = raw as { b?: unknown; r?: unknown };
  let bits = '';
  try {
    if (typeof b === 'string' && b.length < 100_000) bits = atob(b);
  } catch {
    /* damaged: a new deck */
  }
  for (let i = 0; i < size && i >> 3 < bits.length; i++) if (bits.charCodeAt(i >> 3) & (1 << (i & 7))) put(d, i);
  if (Array.isArray(r)) {
    const last = r.slice(-recentCap(size)).filter((i): i is number => Number.isInteger(i) && i >= 0 && i < size);
    d.recent = [...new Set(last)];
  }
  return d;
}
