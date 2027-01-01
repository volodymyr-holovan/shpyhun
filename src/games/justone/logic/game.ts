/**
 * «Just One»: the rules, the same on one phone and in a room (docs/concepts/19-just-one.md §1). Players
 * are seats 0…n−1; who sits there is the caller's. A step that does not suit the phase changes nothing
 * and returns the same object.
 */
import { alike, holds } from './alike';

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 12;
/** How many words a game may have. */
export const LENGTHS = [5, 7, 13] as const;
/** The lengths a saved game may have: 21 was there before 1.12. */
export const KNOWN_LENGTHS: readonly number[] = [...LENGTHS, 21];
/** Words over what is needed: for «Інше слово». */
export const SPARE = 12;
export const HINT_MAX = 24;

export interface Word {
  text: string;
  /** Its line in the list. */
  at: number;
}
export interface Hint {
  /** The seat. */
  by: number;
  text: string;
  /** It is like another one, or somebody struck it. */
  out: boolean;
}
/** `gone`: lost together with the wrong answer before it. */
export type Fate = 'won' | 'wrong' | 'passed' | 'gone';
/**
 * `write`: everybody but one; `check`: they look at all hints; `guess`: the one sees what is left;
 * `answer`: the word is open for everybody.
 */
export type Phase = 'write' | 'check' | 'guess' | 'answer' | 'end';

export interface Past {
  fate: Fate;
  /** '' for `gone`. */
  word: string;
  /** Who guessed. */
  who: number;
}

export interface Round {
  n: number;
  /** Who guesses the first word. */
  first: number;
  /** How many words the game has. */
  total: number;
  pack: Word[];
  /** The word now, a place in the pack. */
  at: number;
  /** Words dealt so far: the guesser moves on with it. */
  turn: number;
  phase: Phase;
  /** Seats that have written, or were passed over. */
  given: number[];
  hints: Hint[];
  /** In `answer`: how it ended; null while the table has not said. */
  fate: Fate | null;
  past: Past[];
  /** The word before, for a verdict tapped by mistake. */
  last: { at: number; turn: number; hints: Hint[]; past: number } | null;
}

export const wordNow = (g: Round): string => g.pack[g.at]!.text;
export const guesserOf = (g: Round): number => (g.first + g.turn) % g.n;
/** Everybody else, from the seat after the guesser. */
export const writersOf = (g: Round): number[] => Array.from({ length: g.n - 1 }, (_, k) => (guesserOf(g) + 1 + k) % g.n);
/** The one who holds the phone. */
export const writerNow = (g: Round): number => writersOf(g).find((s) => !g.given.includes(s)) ?? -1;
/** With three players there would be two hints for a word, so everybody writes two. */
export const hintsEach = (n: number): number => (n === 3 ? 2 : 1);
export const wonOf = (g: Round): number => g.past.filter((p) => p.fate === 'won').length;
export const canSwap = (g: Round): boolean => g.phase === 'write' && g.at + 1 + (g.total - g.past.length - 1) < g.pack.length;
/** It grows with every turn of the phone and every new word. */
export const turnOf = (g: Round): number => (g.at * 32 + g.turn) * 16 + g.given.length;

const FRESH = { phase: 'write', given: [], hints: [], fate: null } as const;
const fresh = () => ({ ...FRESH, given: [], hints: [] });

export function createRound({ n, first, total, pack }: Pick<Round, 'n' | 'first' | 'total' | 'pack'>): Round {
  return { n, first: first % n, total, pack, at: 0, turn: 0, ...fresh(), past: [], last: null };
}

/** Alike ones go out, and so does whatever holds the word itself. */
export function strike(hints: readonly Hint[], word: string): Hint[] {
  return hints.map((h, i) => ({ ...h, out: holds(h.text, word) || hints.some((o, k) => k !== i && alike(h.text, o.text)) }));
}

/** Seats that nobody waits for any more; with the last writer the hints lie on the table. */
export function closeIf<G extends Round>(g: G, done: (seat: number) => boolean = () => false): G {
  return g.phase === 'write' && writersOf(g).every((s) => g.given.includes(s) || done(s)) ? { ...g, phase: 'check', hints: strike(g.hints, wordNow(g)) } : g;
}

/** What a seat has written; nothing at all is a turn passed over. */
export function write<G extends Round>(g: G, seat: number, lines: readonly string[]): G {
  if (g.phase !== 'write' || seat === guesserOf(g) || seat < 0 || seat >= g.n || g.given.includes(seat)) return g;
  const mine = lines.filter(Boolean).slice(0, hintsEach(g.n)).map((text) => ({ by: seat, text, out: false }));
  return closeIf({ ...g, given: [...g.given, seat], hints: [...g.hints, ...mine] });
}

/** Another word: what is written so far goes with it. */
export const swapWord = <G extends Round>(g: G): G => (canSwap(g) ? { ...g, at: g.at + 1, ...fresh() } : g);

export const toggle = <G extends Round>(g: G, i: number): G => (g.phase === 'check' && g.hints[i] ? { ...g, hints: g.hints.map((h, k) => (k === i ? { ...h, out: !h.out } : h)) } : g);
export const toGuess = <G extends Round>(g: G): G => (g.phase === 'check' ? { ...g, phase: 'guess' } : g);
/** The word is shown, and the table says whether it was that. */
export const openWord = <G extends Round>(g: G): G => (g.phase === 'guess' ? { ...g, phase: 'answer' } : g);
export const verdict = <G extends Round>(g: G, fate: 'won' | 'wrong' | 'passed'): G => ((g.phase === 'guess' || g.phase === 'answer') && !g.fate ? { ...g, phase: 'answer', fate } : g);

/** On to the next word. A wrong answer takes the next one with it. */
export function next<G extends Round>(g: G): G {
  if (g.phase !== 'answer' || !g.fate) return g;
  const who = guesserOf(g);
  const past: Past[] = [...g.past, { fate: g.fate, word: wordNow(g), who }];
  if (g.fate === 'wrong' && past.length < g.total) past.push({ fate: 'gone', word: '', who });
  const last = { at: g.at, turn: g.turn, hints: g.hints, past: g.past.length };
  return past.length >= g.total || g.at + 1 >= g.pack.length ? { ...g, phase: 'end', fate: null, past, last } : { ...g, ...fresh(), at: g.at + 1, turn: g.turn + 1, past, last };
}

export const canUndo = (g: Round): boolean => !!g.last && (g.phase === 'end' || (g.phase === 'write' && !g.given.length));
/** Back to the word before: its verdict was a slip of the finger. */
export function undo<G extends Round>(g: G): G {
  const l = g.last;
  if (!l || !canUndo(g)) return g;
  return { ...g, at: l.at, turn: l.turn, hints: l.hints, given: [], phase: 'answer', fate: null, past: g.past.slice(0, l.past), last: null };
}

/** The guesser is gone: the word goes back, and the next one guesses another. */
export const skipGuesser = <G extends Round>(g: G): G => (g.phase === 'end' ? g : g.at + 1 < g.pack.length ? { ...g, ...fresh(), at: g.at + 1, turn: g.turn + 1 } : finish(g));
export const finish = <G extends Round>(g: G): G => (g.phase === 'end' ? g : { ...g, phase: 'end', fate: null });

/* ─────────────────────────── A room only ─────────────────────────── */

/** `n` people sit there from now on: whoever is next to guess stays next. */
export function seat<G extends Round>(g: G, n: number): G {
  if (n <= g.n) return g;
  const now = guesserOf(g);
  return { ...g, n, first: (((now - g.turn) % n) + n) % n };
}
/** The verdict was a slip of the finger, and nobody has gone on yet. */
export const takeBack = <G extends Round>(g: G): G => (g.phase === 'answer' && g.fate ? { ...g, fate: null } : undo(g));
export const canTakeBack = (g: Round): boolean => (g.phase === 'answer' && !!g.fate) || canUndo(g);
