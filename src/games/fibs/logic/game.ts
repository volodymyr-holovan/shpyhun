/**
 * «Брехалище»: the rules, the same on one phone and in a room (docs/concepts/22-fibs.md §1). Players are
 * seats 0…n−1; who sits there is the caller's. A step that does not suit the phase changes nothing and
 * returns the same object. Facts are drawn outside and handed in.
 */
import { blank, createBluff, LINES_MIN, mixed, mixer, neat, orderOf, written, type Bluff } from '../../../core/bluff/logic';
import { shuffle } from '../../../core/logic/random';
import { dedupeKey } from '../../../core/logic/text';
import { CATEGORIES, type Fact } from './facts';

export { LINES_MIN, neat, orderOf, seat, voterNow, writerNow, type Line } from '../../../core/bluff/logic';

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 10;
/** How many facts a game has; each is chosen by the next one at the table. */
export const LENGTHS = [3, 5, 8] as const;
/** The longest saved game: before 1.12 everybody chose up to three times. */
export const TOTAL_MAX = MAX_PLAYERS * 3;
/** So many categories are offered at once. */
export const OFFER = 6;
export const LIE_MAX = 40;

/** `of` of a line: the true one, and what the app has slipped in. */
export const TRUTH = 'truth';
export const APP = 'app';

/**
 * `pick`: somebody chooses a category; `fact`: everybody looks at it; `write`: one after another, or all
 * at once in a room; `read`: aloud; `vote`; `open`: whose each was; `score`: after a fact; `end`.
 */
export type Phase = 'pick' | 'fact' | 'write' | 'read' | 'vote' | 'open' | 'score' | 'end';

export interface Round extends Bluff {
  phase: Phase;
  /** How the offers and the lines are mixed; one number for the whole game. */
  mix: number;
  fact: Fact | null;
  /** Categories of this game so far, the one on the table among them. */
  cats: string[];
  /** Facts that somebody knew. */
  swaps: number;
}

/** The one whose turn it is to choose. */
export const pickerNow = (g: Round): number => orderOf(g)[0]!;
/** It grows with every turn of the phone and every new fact. */
export const turnOf = (g: Round): number => (g.no * 64 + Math.min(63, g.swaps)) * 16 + g.given.length;
export const canSwap = (g: Round): boolean => g.phase === 'fact' || g.phase === 'write';

/** What may be chosen now, in the order it is offered; what this game has already had comes last. */
export function offers(g: Pick<Round, 'mix' | 'no' | 'cats'>, all: readonly string[] = CATEGORIES): string[] {
  const order = shuffle(all, mixer(g.mix + g.no * 7919));
  return [...order.filter((c) => !g.cats.includes(c)), ...order.filter((c) => g.cats.includes(c))];
}

export function createRound({ n, first, total, mix }: Pick<Round, 'n' | 'first' | 'total' | 'mix'>): Round {
  return { n, first: first % n, total, mix, no: 0, phase: 'pick', fact: null, cats: [], swaps: 0, ...blank(n), points: Array<number>(n).fill(0) };
}

/** The truth, what was written, and prepared lies up to five lines. */
function lay(g: Round): Pick<Round, 'lines'> {
  const { answer, lies } = g.fact!;
  const lines = written({ text: neat(answer), by: [], of: TRUTH }, g.texts);
  const mix = g.mix + (g.no * 64 + g.swaps) * 7919;
  for (const lie of shuffle(lies, mixer(mix + 1))) {
    if (lines.length >= LINES_MIN) break;
    if (!lines.some((l) => dedupeKey(l.text) === dedupeKey(lie))) lines.push({ text: neat(lie), by: [], of: APP });
  }
  return { lines: mixed(lines, mix) };
}
export const { isReal, believers, closeIf, write, toVote, vote, takeBack, toOpen, openings, openingNow, reveal, gains, totals, finish } = createBluff<Round>({ real: () => TRUTH, lay });

/** The category is chosen and its fact is on the table. In a room everybody writes at once. */
export const pick = <G extends Round>(g: G, fact: Fact, phase: 'fact' | 'write' = 'fact'): G => (g.phase === 'pick' ? { ...g, fact, cats: [...g.cats, fact.cat], phase, ...blank(g.n) } : g);
/** Somebody knows it: another one, and what was written is gone. */
export const swapFact = <G extends Round>(g: G, fact: Fact): G => (canSwap(g) && fact.text !== g.fact?.text ? { ...g, fact, swaps: g.swaps + 1, ...blank(g.n) } : g);
export const toWrite = <G extends Round>(g: G): G => (g.phase === 'fact' ? { ...g, phase: 'write' } : g);
/** On to the next one who chooses. */
export const next = <G extends Round>(g: G): G => (g.phase === 'score' ? { ...g, points: totals(g), no: g.no + 1, swaps: 0, fact: null, phase: 'pick', ...blank(g.n) } : g);
