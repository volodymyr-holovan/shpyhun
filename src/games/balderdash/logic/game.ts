/**
 * «17%»: the rules, the same on one phone and in a room (docs/concepts/21-balderdash.md §1). Players
 * are seats 0…n−1; who sits there is the caller's. A step that does not suit the phase changes nothing
 * and returns the same object.
 */
import { blank, createBluff, LINES_MIN, mixed, written, type Bluff, type Line } from '../../../core/bluff/logic';

export { FOOLED, FOUND, LINES_MIN, neat, orderOf, seat, table, voterNow, writerNow, type Line, type Opening } from '../../../core/bluff/logic';

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 10;
/** How many words a game may have. */
export const LENGTHS = [3, 5, 8] as const;
/** Words over what is needed: for «Інше слово» from the front, and for meanings of other words from the back. */
export const SPARE = 10;
export const MEANING_MAX = 90;

export interface Word {
  text: string;
  means: string;
  /** Its line in the list. */
  at: number;
}
/**
 * `word`: everybody looks at it; `write`: one after another, or all at once in a room; `read`: aloud;
 * `vote`; `open`: whose each was; `score`: after a word; `end`: after the last one.
 */
export type Phase = 'word' | 'write' | 'read' | 'vote' | 'open' | 'score' | 'end';

export interface Round extends Bluff {
  phase: Phase;
  pack: Word[];
  /** How the meanings are mixed; one number for the whole game. */
  mix: number;
  /** The word now, a place in the pack. */
  at: number;
  /** Meanings of other words that have been on the table; they are taken from the end of the pack. */
  used: number;
}

export const wordNow = (g: Round): Word => g.pack[g.at]!;
export const canSwap = (g: Round): boolean => (g.phase === 'word' || g.phase === 'write') && g.at + 1 + (g.total - g.no - 1) < g.pack.length - g.used;
/** It grows with every turn of the phone and every new word. */
export const turnOf = (g: Round): number => g.at * 16 + g.given.length;

export function createRound({ n, first, total, pack, mix, phase = 'word' }: Pick<Round, 'n' | 'first' | 'total' | 'pack' | 'mix'> & { phase?: 'word' | 'write' }): Round {
  return { n, first: first % n, total, pack, mix, at: 0, no: 0, used: 0, phase, ...blank(n), points: Array<number>(n).fill(0) };
}

/** All meanings on the table: what was written, the real one, and others' up to five. `of` is the word a meaning belongs to. */
function lay(g: Round): Pick<Round, 'lines' | 'used'> {
  const { text, means } = wordNow(g);
  const lines: Line[] = written({ text: means, by: [], of: text }, g.texts);
  let used = g.used;
  // Words that are still to be played, and the one on the table, keep their meanings to themselves.
  while (lines.length < LINES_MIN && g.pack.length - 1 - used > g.at + (g.total - g.no - 1)) {
    const w = g.pack[g.pack.length - 1 - used]!;
    used++;
    lines.push({ text: w.means, by: [], of: w.text });
  }
  return { used, lines: mixed(lines, g.mix + g.at * 7919) };
}
export const { isReal, believers, closeIf, write, toVote, vote, takeBack, toOpen, openings, openingNow, reveal, gains, totals, finish } = createBluff<Round>({ real: (g) => wordNow(g).text, lay });

export const toWrite = <G extends Round>(g: G): G => (g.phase === 'word' ? { ...g, phase: 'write' } : g);
export const swapWord = <G extends Round>(g: G): G => (canSwap(g) ? { ...g, at: g.at + 1, ...blank(g.n) } : g);

/** On to the next word. In a room everybody writes at once. */
export function next<G extends Round>(g: G, phase: 'word' | 'write' = 'word'): G {
  if (g.phase !== 'score') return g;
  return { ...g, points: totals(g), at: g.at + 1, no: g.no + 1, phase, ...blank(g.n) };
}
