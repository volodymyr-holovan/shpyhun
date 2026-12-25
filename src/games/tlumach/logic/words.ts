/**
 * Which word comes next (docs/concepts/11-tlumach.md §4.3). Levels alternate in a fixed pattern that is the
 * same for every team of a circle; each level is a deck of its own (core/logic/deck.ts), and a word is
 * marked in it once it has been played, not when it is drawn.
 */
import { drawIndex, markUsed, newDeck, packDeck, unpackDeck, type Deck, type PackedDeck } from '../../../core/logic/deck';
import type { U32Source } from '../../../core/logic/random';
import { LEVELS, sameStart, type Level } from '../content/lint';

export type Words = Readonly<Record<Level, readonly string[]>>;
export type Seen = Record<Level, Deck>;
/** As it is stored; until 1.6 the played words themselves. */
export type StoredSeen = Partial<Record<Level, PackedDeck | readonly string[]>>;

const perLevel = <T>(fn: (l: Level) => T): Record<Level, T> => ({ easy: fn('easy'), normal: fn('normal'), hard: fn('hard') });

/** A list file: a word per line. */
export const parseWords = (text: string): string[] => text.trim().split(/\r?\n/);

/** The level of the k-th word of a turn in circle `round`: every team of the circle gets the same pattern. */
export function levelAt(levels: readonly Level[], round: number, k: number): Level {
  const on = LEVELS.filter((l) => levels.includes(l));
  const list = on.length ? on : (['normal'] as const);
  return list[(round - 1 + k) % list.length]!;
}

export function openSeen(stored: StoredSeen | null, words: Words): Seen {
  return perLevel((l) => {
    const raw = stored?.[l];
    if (!Array.isArray(raw)) return unpackDeck(raw, words[l].length);
    const deck = newDeck(words[l].length);
    const at = new Map(words[l].map((w, i) => [w, i]));
    for (const w of raw as readonly string[]) markUsed(deck, at.get(w) ?? -1);
    return deck;
  });
}
export const packSeen = (seen: Seen): StoredSeen => perLevel((l) => packDeck(seen[l]));

/**
 * A word of `level`. `taken` are the words of the running turn (or of the hat): neither they nor words that
 * begin like them come up, because one would give away the other.
 */
export function drawWord(words: Words, seen: Seen, level: Level, taken: readonly string[] = [], rng?: U32Source): string {
  const all = words[level];
  if (all.length === 0) throw new RangeError(`no words: ${level}`);
  const now = new Set(taken);
  return all[drawIndex(seen[level], (i) => !now.has(all[i]!) && !taken.some((w) => sameStart(w, all[i]!)), rng)]!;
}

/** The word was guessed, skipped or explained until the time ran out. */
export function playedWord(words: Words, seen: Seen, word: string): void {
  for (const l of LEVELS) markUsed(seen[l], words[l].indexOf(word));
}
