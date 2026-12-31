/**
 * Games in which everybody makes something up and one line on the table is true: «17%» and «Брехалище».
 * What they share from the first written line to the last point: the list, the vote, the opening, the
 * points. Players are seats 0…n−1. A step that does not suit the phase changes nothing and returns the
 * same object.
 */
import { shuffle, type U32Source } from '../logic/random';
import { dedupeKey } from '../logic/text';

/** So many lines lie on the table at least. */
export const LINES_MIN = 5;
/** Points for the truth, and for everybody who believed one's own line. */
export const FOUND = 2;
export const FOOLED = 1;

/** A line on the table. */
export interface Line {
  text: string;
  /** Who wrote it; nobody: it is the app's. */
  by: number[];
  /** Where a line of the app's comes from, the true one included; '' for what somebody made up. */
  of: string;
}
/** The part of a round these games have in common. */
export interface Bluff {
  n: number;
  /** Who writes and answers first in the first turn. */
  first: number;
  /** How many turns the game has, and how many of them are over. */
  total: number;
  no: number;
  phase: string;
  /** Seats that have written, or were passed over. */
  given: number[];
  /** By seat; '' for whoever wrote nothing. */
  texts: string[];
  lines: Line[];
  /** By seat: a place in `lines`; −1 not yet, −2 nobody waits for them. */
  votes: number[];
  /** Steps of the opening so far. */
  shown: number;
  /** By seat, without what lies on the table. */
  points: number[];
}

/** Seats in the order of this turn: another one begins each time. */
export const orderOf = (g: Pick<Bluff, 'n' | 'first' | 'no'>): number[] => Array.from({ length: g.n }, (_, k) => (g.first + g.no + k) % g.n);
/** The one who holds the phone and writes; −1: all have. */
export const writerNow = (g: Bluff): number => orderOf(g).find((s) => !g.given.includes(s)) ?? -1;
/** The one who is asked now; −1: all have answered. */
export const voterNow = (g: Bluff): number => orderOf(g).find((s) => g.votes[s] === -1) ?? -1;
/** The table before anybody has written. */
export const blank = (n: number) => ({ given: [], texts: Array<string>(n).fill(''), lines: [], votes: Array<number>(n).fill(-1), shown: 0 });

/** What a hand betrays is taken away: a capital first, no shouting, no full stop, «» for straight quotes. */
export function neat(raw: string): string {
  let text = raw
    .replace(/^[\s—–-]+/, '')
    .replace(/[\s.;,]+$/, '')
    .replace(/["“”„]([^"“”„]*)["“”„]/g, '«$1»');
  if (text.length > 5 && text === text.toUpperCase()) text = text.toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** A mix that comes out the same on every phone. */
export function mixer(seed: number): U32Source {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (t ^ (t >>> 14)) >>> 0;
  };
}

/** The true line and what was written; two alike are one, and it belongs to both. */
export function written(truth: Line, texts: readonly string[]): Line[] {
  const lines: Line[] = [{ ...truth, by: [] }];
  texts.forEach((t, seat) => {
    if (!t) return;
    const same = lines.find((l) => dedupeKey(l.text) === dedupeKey(t));
    if (same) same.by.push(seat);
    else lines.push({ text: t, by: [seat], of: '' });
  });
  return lines;
}
export const mixed = (lines: readonly Line[], seed: number): Line[] => shuffle(lines, mixer(seed));

/** A page of the opening: a line with those who believed it, the same with its author, the truth, and what nobody believed. */
export type Opening = { at: 'line'; line: number; told: boolean } | { at: 'real'; line: number } | { at: 'rest'; lines: number[] };

/** The steps of a game. `real`: what `of` says on the true line; `lay`: everything written goes on the table. */
export function createBluff<R extends Bluff>({ real, lay }: { real: (g: R) => string; lay: (g: R) => Pick<R, 'lines'> & Partial<R> }) {
  const isReal = (g: R, i: number): boolean => g.lines[i]!.of === real(g);
  /** Who believed it. */
  const believers = (g: R, i: number): number[] => orderOf(g).filter((s) => g.votes[s] === i && !(g.lines[i]!.by.includes(s) && !isReal(g, i)));

  /** Nobody waits for the seats of which `done` is true; with the last writer all lies on the table. */
  const closeIf = <G extends R>(g: G, done: (seat: number) => boolean = () => false): G =>
    g.phase === 'write' && orderOf(g).every((s) => g.given.includes(s) || done(s)) ? { ...g, ...lay(g), phase: 'read' } : g;
  /** What a seat has made up; '' is a turn passed over. */
  const write = <G extends R>(g: G, seat: number, text: string): G => {
    if (g.phase !== 'write' || seat < 0 || seat >= g.n || g.given.includes(seat)) return g;
    return closeIf({ ...g, given: [...g.given, seat], texts: g.texts.map((t, s) => (s === seat ? neat(text) : t)) });
  };

  const toVote = <G extends R>(g: G): G => (g.phase === 'read' ? { ...g, phase: 'vote' } : g);
  const vote = <G extends R>(g: G, seat: number, line: number): G => {
    if (g.phase !== 'vote' || g.votes[seat] === undefined || !g.lines[line] || g.votes[seat] === line) return g;
    return { ...g, votes: g.votes.map((v, s) => (s === seat ? line : v)) };
  };
  /** The last answer was a slip of the finger. */
  const takeBack = <G extends R>(g: G): G => {
    const last = orderOf(g).filter((s) => g.votes[s]! >= 0).pop();
    return g.phase === 'vote' && last !== undefined ? { ...g, votes: g.votes.map((v, s) => (s === last ? -1 : v)) } : g;
  };
  const toOpen = <G extends R>(g: G): G => (g.phase === 'vote' && g.votes.some((v) => v >= 0) ? { ...g, phase: 'open', shown: 0 } : g);

  /** From the least believed to the truth; what nobody believed comes together at the end. */
  const openings = (g: R): Opening[] => {
    const all = g.lines.map((_, i) => i).filter((i) => !isReal(g, i));
    const count = (i: number) => believers(g, i).length;
    const some = all.filter(count).sort((a, b) => count(a) - count(b));
    const rest = all.filter((i) => !count(i));
    return [
      ...some.flatMap((line): Opening[] => [{ at: 'line', line, told: false }, { at: 'line', line, told: true }]),
      { at: 'real', line: g.lines.findIndex((_, i) => isReal(g, i)) },
      ...(rest.length ? [{ at: 'rest', lines: rest } as const] : []),
    ];
  };
  const openingNow = (g: R): Opening => {
    const all = openings(g);
    return all[Math.min(g.shown, all.length - 1)]!;
  };
  /** One step of the opening; after the last one the points. */
  const reveal = <G extends R>(g: G): G => {
    if (g.phase !== 'open') return g;
    if (g.shown + 1 < openings(g).length) return { ...g, shown: g.shown + 1 };
    return { ...g, phase: g.no + 1 >= g.total ? 'end' : 'score' };
  };

  /** What lies on the table has brought, by seat. */
  const gains = (g: R): number[] => {
    const out = Array<number>(g.n).fill(0);
    if (g.phase !== 'open' && g.phase !== 'score' && g.phase !== 'end') return out;
    g.lines.forEach((l, i) => {
      const who = believers(g, i);
      if (isReal(g, i)) for (const s of who) out[s]! += FOUND;
      for (const s of l.by) out[s]! += FOOLED * who.filter((w) => w !== s).length;
    });
    return out;
  };
  const totals = (g: R): number[] => gains(g).map((x, s) => x + g.points[s]!);
  /** The points as they are; what has not been opened counts nothing. */
  const finish = <G extends R>(g: G): G => (g.phase === 'end' ? g : { ...g, ...(g.phase === 'score' ? {} : blank(g.n)), phase: 'end' });

  return { isReal, believers, closeIf, write, toVote, vote, takeBack, toOpen, openings, openingNow, reveal, gains, totals, finish };
}

/** Seats from the most points down, those with the same number together: [place, seat][]. */
export function table(points: readonly number[]): [number, number][] {
  return points
    .map((p, s) => [points.filter((x) => x > p).length + 1, s] as [number, number])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}

/** A room only: `n` people sit there from now on, the new ones with nothing. */
export function seat<G extends Bluff>(g: G, n: number): G {
  if (n <= g.n) return g;
  const now = (g.first + g.no) % g.n;
  const more = <T>(xs: readonly T[], x: T): T[] => [...xs, ...Array<T>(n - g.n).fill(x)];
  return { ...g, n, first: (((now - g.no) % n) + n) % n, points: more(g.points, 0), texts: more(g.texts, ''), votes: more(g.votes, -1) };
}
