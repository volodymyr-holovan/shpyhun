/**
 * «Balderdash»: the rules, the same on one phone and in a room (docs/concepts/21-balderdash.md §1). Players
 * are seats 0…n−1; who sits there is the caller's. A step that does not suit the phase changes nothing
 * and returns the same object.
 */
import { shuffle, type U32Source } from '../../../core/logic/random';
import { dedupeKey } from '../../../core/logic/text';

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 10;
/** How many words a game may have. */
export const LENGTHS = [3, 5, 8] as const;
/** Words over what is needed: for «Інше слово» from the front, and for meanings of other words from the back. */
export const SPARE = 10;
export const MEANING_MAX = 90;
/** So many meanings lie on the table at least. */
export const LINES_MIN = 5;
/** Points for the real meaning, and for everybody who believed one's own. */
export const FOUND = 2;
export const FOOLED = 1;

export interface Word {
  text: string;
  means: string;
  /** Its line in the list. */
  at: number;
}
/** A meaning on the table. */
export interface Line {
  text: string;
  /** Who wrote it; nobody: it is the app's. */
  by: number[];
  /** The word it belongs to; '' for what somebody made up. */
  of: string;
}
/**
 * `word`: everybody looks at it; `write`: one after another, or all at once in a room; `read`: aloud;
 * `vote`; `open`: whose each was; `score`: after a word; `end`: after the last one.
 */
export type Phase = 'word' | 'write' | 'read' | 'vote' | 'open' | 'score' | 'end';

export interface Round {
  n: number;
  /** Who writes and answers first for the first word. */
  first: number;
  /** How many words the game has. */
  total: number;
  pack: Word[];
  /** How the meanings are mixed; one number for the whole game. */
  mix: number;
  /** The word now, a place in the pack. */
  at: number;
  /** Words that are over. */
  no: number;
  /** Meanings of other words that have been on the table; they are taken from the end of the pack. */
  used: number;
  phase: Phase;
  /** Seats that have written, or were passed over. */
  given: number[];
  /** By seat; '' for whoever wrote nothing. */
  texts: string[];
  lines: Line[];
  /** By seat: a place in `lines`; −1 not yet, −2 nobody waits for them. */
  votes: number[];
  /** Steps of the opening so far. */
  shown: number;
  /** By seat, without the word on the table. */
  points: number[];
}

export const wordNow = (g: Round): Word => g.pack[g.at]!;
/** Seats in the order of this word: another one begins each time. */
export const orderOf = (g: Round): number[] => Array.from({ length: g.n }, (_, k) => (g.first + g.no + k) % g.n);
/** The one who holds the phone and writes; −1: all have. */
export const writerNow = (g: Round): number => orderOf(g).find((s) => !g.given.includes(s)) ?? -1;
/** The one who is asked now; −1: all have answered. */
export const voterNow = (g: Round): number => orderOf(g).find((s) => g.votes[s] === -1) ?? -1;
export const canSwap = (g: Round): boolean => (g.phase === 'word' || g.phase === 'write') && g.at + 1 + (g.total - g.no - 1) < g.pack.length - g.used;
/** It grows with every turn of the phone and every new word. */
export const turnOf = (g: Round): number => g.at * 16 + g.given.length;

const blank = (n: number) => ({ given: [], texts: Array<string>(n).fill(''), lines: [], votes: Array<number>(n).fill(-1), shown: 0 });

export function createRound({ n, first, total, pack, mix, phase = 'word' }: Pick<Round, 'n' | 'first' | 'total' | 'pack' | 'mix'> & { phase?: 'word' | 'write' }): Round {
  return { n, first: first % n, total, pack, mix, at: 0, no: 0, used: 0, phase, ...blank(n), points: Array<number>(n).fill(0) };
}

/** What a hand betrays is taken away: a capital first, no full stop, «» for straight quotes. */
export function neat(raw: string): string {
  const text = raw
    .replace(/^[\s—–-]+/, '')
    .replace(/[\s.;,]+$/, '')
    .replace(/["“”„]([^"“”„]*)["“”„]/g, '«$1»');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** A mix that comes out the same on every phone. */
function mixer(seed: number): U32Source {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (t ^ (t >>> 14)) >>> 0;
  };
}

/** All meanings on the table: what was written (two alike are one), the real one, and others' up to five. */
function lay<G extends Round>(g: G): G {
  const { text, means } = wordNow(g);
  const lines: Line[] = [{ text: means, by: [], of: text }];
  g.texts.forEach((t, seat) => {
    if (!t) return;
    const same = lines.find((l) => dedupeKey(l.text) === dedupeKey(t));
    if (same) same.by.push(seat);
    else lines.push({ text: t, by: [seat], of: '' });
  });
  let used = g.used;
  // Words that are still to be played, and the one on the table, keep their meanings to themselves.
  while (lines.length < LINES_MIN && g.pack.length - 1 - used > g.at + (g.total - g.no - 1)) {
    const w = g.pack[g.pack.length - 1 - used]!;
    used++;
    lines.push({ text: w.means, by: [], of: w.text });
  }
  return { ...g, phase: 'read', used, lines: shuffle(lines, mixer(g.mix + g.at * 7919)) };
}

export const toWrite = <G extends Round>(g: G): G => (g.phase === 'word' ? { ...g, phase: 'write' } : g);
export const swapWord = <G extends Round>(g: G): G => (canSwap(g) ? { ...g, at: g.at + 1, ...blank(g.n) } : g);

/** Nobody waits for the seats of which `done` is true; with the last writer all lies on the table. */
export function closeIf<G extends Round>(g: G, done: (seat: number) => boolean = () => false): G {
  return g.phase === 'write' && orderOf(g).every((s) => g.given.includes(s) || done(s)) ? lay(g) : g;
}
/** What a seat has made up; '' is a turn passed over. */
export function write<G extends Round>(g: G, seat: number, text: string): G {
  if (g.phase !== 'write' || seat < 0 || seat >= g.n || g.given.includes(seat)) return g;
  return closeIf({ ...g, given: [...g.given, seat], texts: g.texts.map((t, s) => (s === seat ? neat(text) : t)) });
}

export const toVote = <G extends Round>(g: G): G => (g.phase === 'read' ? { ...g, phase: 'vote' } : g);
export function vote<G extends Round>(g: G, seat: number, line: number): G {
  if (g.phase !== 'vote' || g.votes[seat] === undefined || !g.lines[line] || g.votes[seat] === line) return g;
  return { ...g, votes: g.votes.map((v, s) => (s === seat ? line : v)) };
}
/** The last answer was a slip of the finger. */
export function takeBack<G extends Round>(g: G): G {
  const last = orderOf(g).filter((s) => g.votes[s]! >= 0).pop();
  return g.phase === 'vote' && last !== undefined ? { ...g, votes: g.votes.map((v, s) => (s === last ? -1 : v)) } : g;
}
export const toOpen = <G extends Round>(g: G): G => (g.phase === 'vote' && g.votes.some((v) => v >= 0) ? { ...g, phase: 'open', shown: 0 } : g);

export const isReal = (g: Round, i: number): boolean => g.lines[i]!.of === wordNow(g).text;
/** Who believed it. */
export const believers = (g: Round, i: number): number[] => orderOf(g).filter((s) => g.votes[s] === i && !(g.lines[i]!.by.includes(s) && !isReal(g, i)));

/** A page of the opening: a meaning with those who believed it, the same with its author, the truth, and what nobody believed. */
export type Opening = { at: 'line'; line: number; told: boolean } | { at: 'real'; line: number } | { at: 'rest'; lines: number[] };
export function openings(g: Round): Opening[] {
  const all = g.lines.map((_, i) => i).filter((i) => !isReal(g, i));
  const count = (i: number) => believers(g, i).length;
  const some = all.filter(count).sort((a, b) => count(a) - count(b));
  const rest = all.filter((i) => !count(i));
  return [
    ...some.flatMap((line): Opening[] => [{ at: 'line', line, told: false }, { at: 'line', line, told: true }]),
    { at: 'real', line: g.lines.findIndex((_, i) => isReal(g, i)) },
    ...(rest.length ? [{ at: 'rest', lines: rest } as const] : []),
  ];
}
export const openingNow = (g: Round): Opening => {
  const all = openings(g);
  return all[Math.min(g.shown, all.length - 1)]!;
};

/** What the word on the table has brought, by seat. */
export function gains(g: Round): number[] {
  const out = Array<number>(g.n).fill(0);
  if (g.phase !== 'open' && g.phase !== 'score' && g.phase !== 'end') return out;
  g.lines.forEach((l, i) => {
    const who = believers(g, i);
    if (isReal(g, i)) for (const s of who) out[s]! += FOUND;
    for (const s of l.by) out[s]! += FOOLED * who.filter((w) => w !== s).length;
  });
  return out;
}
export const totals = (g: Round): number[] => gains(g).map((x, s) => x + g.points[s]!);

/** One step of the opening; after the last one the points. */
export function reveal<G extends Round>(g: G): G {
  if (g.phase !== 'open') return g;
  if (g.shown + 1 < openings(g).length) return { ...g, shown: g.shown + 1 };
  return { ...g, phase: g.no + 1 >= g.total ? 'end' : 'score' };
}
/** On to the next word. In a room everybody writes at once. */
export function next<G extends Round>(g: G, phase: 'word' | 'write' = 'word'): G {
  if (g.phase !== 'score') return g;
  return { ...g, points: totals(g), at: g.at + 1, no: g.no + 1, phase, ...blank(g.n) };
}
/** The points as they are; a word that has not been opened counts nothing. */
export const finish = <G extends Round>(g: G): G => (g.phase === 'end' ? g : { ...g, ...(g.phase === 'score' ? {} : blank(g.n)), phase: 'end' });

/** Seats from the most points down, those with the same number together: [place, seat][]. */
export function table(points: readonly number[]): [number, number][] {
  return points
    .map((p, s) => [points.filter((x) => x > p).length + 1, s] as [number, number])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}

/* ─────────────────────────── A room only ─────────────────────────── */

/** `n` people sit there from now on, the new ones with nothing. */
export function seat<G extends Round>(g: G, n: number): G {
  if (n <= g.n) return g;
  const now = (g.first + g.no) % g.n;
  const more = <T>(xs: readonly T[], x: T): T[] => [...xs, ...Array<T>(n - g.n).fill(x)];
  return { ...g, n, first: (((now - g.no) % n) + n) % n, points: more(g.points, 0), texts: more(g.texts, ''), votes: more(g.votes, -1) };
}
