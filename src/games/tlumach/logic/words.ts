/**
 * Which word comes next (docs/concepts/11-tlumach.md §4.3). Levels alternate in a fixed pattern
 * that is the same for every team of a circle; shown words are remembered across games and return
 * only when their level has nothing new left.
 */
import { randInt, type U32Source } from '../../../core/logic/random';
import { LEVELS, type Level } from '../content/lint';

export type Words = Readonly<Record<Level, readonly string[]>>;
/** Shown words per level, oldest first. */
export type Seen = Record<Level, string[]>;

export const emptySeen = (): Seen => ({ easy: [], normal: [], hard: [] });

/** The level of the k-th word of a turn in circle `round`: every team of the circle gets the same pattern. */
export function levelAt(levels: readonly Level[], round: number, k: number): Level {
  const on = LEVELS.filter((l) => levels.includes(l));
  const list = on.length ? on : (['normal'] as const);
  return list[(round - 1 + k) % list.length]!;
}

/** Forget words that are no longer in the lists, and duplicates (the newest place wins). */
export function pruneSeen(seen: Seen, words: Words): Seen {
  const out = emptySeen();
  for (const l of LEVELS) {
    const known = new Set(words[l]);
    out[l] = [...new Set(seen[l].slice().reverse())].filter((w) => known.has(w)).reverse();
  }
  return out;
}

/**
 * Draw a word of `level`. `taken` are the words of the running turn: they never come back within it.
 * Returns the word and the updated list. When nothing new is left, the older half becomes new again.
 */
export function drawWord(words: Words, seen: Seen, level: Level, taken: readonly string[] = [], rng?: U32Source): { word: string; seen: Seen } {
  const all = words[level];
  if (all.length === 0) throw new RangeError(`no words: ${level}`);
  let past = seen[level];
  const inTurn = new Set(taken);
  const fresh = (old: readonly string[]) => {
    const s = new Set(old);
    return all.filter((w) => !s.has(w) && !inTurn.has(w));
  };
  let pool = fresh(past);
  if (pool.length === 0) {
    past = past.slice(Math.ceil(past.length / 2));
    pool = fresh(past);
  }
  // Still nothing: everything but this turn's own words. And a list used up within one turn: better a
  // repeat than nothing to explain.
  if (pool.length === 0) pool = fresh((past = []));
  if (pool.length === 0) pool = all.slice();
  const word = pool[randInt(pool.length, rng)]!;
  return { word, seen: { ...seen, [level]: [...past.filter((w) => w !== word), word] } };
}

/** A word that flashed up just before the signal goes back to the pool. */
export function returnWord(seen: Seen, word: string): Seen {
  const out = { ...seen };
  for (const l of LEVELS) if (out[l].includes(word)) out[l] = out[l].filter((w) => w !== word);
  return out;
}

/** Mark words as shown (the running turn of a loaded game). */
export function markSeen(seen: Seen, words: Words, shown: readonly string[]): Seen {
  const out = { ...seen };
  for (const w of shown) {
    const l = LEVELS.find((x) => words[x].includes(w));
    if (l && !out[l].includes(w)) out[l] = [...out[l], w];
  }
  return out;
}
