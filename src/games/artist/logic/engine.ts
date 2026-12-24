/**
 * «Зайвий художник» as a pure state machine (docs/concepts/13-artist.md §1, §2): no DOM, no storage,
 * no clock; randomness and time are passed in.
 */
import { cryptoU32, randomId, weightedIndex, weightedSample, type U32Source } from '../../../core/logic/random';
import type { Points } from './line';

export const MIN_PLAYERS = 3;
/** As many pencils as people can tell apart on paper. */
export const MAX_PLAYERS = 12;
export const LAPS = [1, 2, 3] as const;

/**
 * `deal`: the cards go round. `draw`: one line each, `laps` times. `talk`: whose line is whose. `vote`:
 * two answers lie closed. `end`: both are open.
 */
export type Phase = 'deal' | 'draw' | 'talk' | 'vote' | 'end';

export interface Theme {
  id: string;
  name: string;
  words: readonly string[];
}

export interface Game {
  v: 1;
  id: string;
  createdAt: number;
  players: string[];
  /** Seats that see the theme only. */
  odd: number[];
  theme: string;
  word: string;
  /** Every subject of the theme: the size of the cards is worked out from them. */
  texts: string[];
  laps: number;
  /** Who draws first; the turn goes on in the order of the seats. */
  first: number;
  phase: Phase;
  dealIdx: number;
  /** How many times each card was opened in the deal, and looked at again later. */
  opens: number[];
  checks: number[];
  /** The drawing, a line per turn; an empty one is a turn that was skipped. */
  lines: Points[];
  /** The two answers of the last screen. */
  shownOdd: boolean;
  shownWord: boolean;
}

export interface History {
  /** Subjects, most recent first. */
  recent: string[];
  /** The odd ones of the last two rounds, by name. */
  oddRounds: string[][];
  lastFirst: string | null;
}

export const EMPTY_HISTORY: History = { recent: [], oddRounds: [], lastFirst: null };
export const RECENT_CAP = 400;

export interface GameConfig {
  players: string[];
  odd: number;
  laps: number;
  themes: readonly Theme[];
}

/* ─────────────────────────── Numbers ─────────────────────────── */

/** One up to 8 players, two from 9. */
export const autoOdd = (n: number): number => (n <= 8 ? 1 : 2);
/** Those who know outnumber those who don't at least two to one. */
export const maxOdd = (n: number): number => Math.max(1, Math.floor((n - 1) / 3));
export const clampOdd = (odd: number, n: number): number => Math.min(maxOdd(n), Math.max(1, Math.round(odd) || 1));
/** Six lines are too few to argue about, so the smallest tables draw three each. */
export const autoLaps = (n: number): number => (n <= 4 ? 3 : 2);

const W = 100;
const W_RECENT = 12;
const W_ODD_LAST = 50;
const W_ODD_TWICE = 25;
const W_FIRST_LAST = 30;
/** The first line leans on nothing, so an odd one starts half as often. Not never: that would clear the starter. */
const FIRST_ODD = 0.5;

/* ─────────────────────────── A new round ─────────────────────────── */

export function createGame(cfg: GameConfig, history: History, now: number, rng: U32Source = cryptoU32): { game: Game; history: History } {
  const n = cfg.players.length;
  if (n < MIN_PLAYERS || n > MAX_PLAYERS) throw new RangeError(`players: ${n}`);
  const pool = cfg.themes.flatMap((theme) => theme.words.map((word) => ({ theme, word })));
  if (pool.length < 2) throw new RangeError('no subjects');

  // The half of the subjects that were drawn last come up rarely.
  const soft = new Set(history.recent.filter((w) => pool.some((p) => p.word === w)).slice(0, Math.floor(pool.length / 2)));
  const { theme, word } = pool[weightedIndex(pool.map((p) => (soft.has(p.word) ? W_RECENT : W)), rng)]!;

  const [last, before] = history.oddRounds.map((r) => new Set(r));
  const odd = weightedSample(
    cfg.players.map((p) => (last?.has(p) ? (before?.has(p) ? W_ODD_TWICE : W_ODD_LAST) : W)),
    clampOdd(cfg.odd, n),
    rng,
  ).sort((a, b) => a - b);
  const first = weightedIndex(cfg.players.map((p, i) => (p === history.lastFirst ? W_FIRST_LAST : W) * (odd.includes(i) ? FIRST_ODD : 1)), rng);

  return {
    game: {
      v: 1,
      id: randomId('a'),
      createdAt: now,
      players: cfg.players.slice(),
      odd,
      theme: theme.name,
      word,
      texts: theme.words.slice(),
      laps: Math.min(LAPS.length, Math.max(1, Math.round(cfg.laps) || 1)),
      first,
      phase: 'deal',
      dealIdx: 0,
      opens: new Array<number>(n).fill(0),
      checks: new Array<number>(n).fill(0),
      lines: [],
      shownOdd: false,
      shownWord: false,
    },
    history: {
      recent: [word, ...history.recent.filter((w) => w !== word)].slice(0, RECENT_CAP),
      oddRounds: [odd.map((i) => cfg.players[i]!), ...history.oddRounds].slice(0, 2),
      lastFirst: cfg.players[first]!,
    },
  };
}

/* ─────────────────────────── Whose turn ─────────────────────────── */

export const isOdd = (g: Game, seat: number): boolean => g.odd.includes(seat);
export const linesInAll = (g: Game): number => g.players.length * g.laps;
/** The seat that draws line `k`. */
export const drawerOf = (g: Game, k: number): number => (g.first + k) % g.players.length;
/** The seat whose turn it is, or null when the drawing is done. */
export const drawerNow = (g: Game): number | null => (g.phase === 'draw' && g.lines.length < linesInAll(g) ? drawerOf(g, g.lines.length) : null);
/** The seats in the order they draw. */
export const turnOrder = (g: Game): number[] => g.players.map((_, k) => drawerOf(g, k));

/* ─────────────────────────── The deal ─────────────────────────── */

const bump = (list: readonly number[], i: number): number[] => list.map((v, k) => (k === i ? v + 1 : v));

export function recordOpen(g: Game, i: number): Game {
  return g.phase === 'deal' && i === g.dealIdx ? { ...g, opens: bump(g.opens, i) } : g;
}

/** Next player; after the last one the drawing begins. Nobody skips their card. */
export function dealNext(g: Game): Game {
  if (g.phase !== 'deal' || !g.opens[g.dealIdx]) return g;
  return g.dealIdx >= g.players.length - 1 ? { ...g, phase: 'draw' } : { ...g, dealIdx: g.dealIdx + 1 };
}

/** A player without a name writes it on the cover, before the card is opened. Names stay unique. */
export function renameSeat(g: Game, i: number, name: string): Game {
  if (g.phase !== 'deal' || i !== g.dealIdx || g.opens[i] || !name) return g;
  const key = (s: string) => s.toLocaleLowerCase('uk');
  const taken = new Set(g.players.filter((_, k) => k !== i).map(key));
  let unique = name;
  for (let k = 2; taken.has(key(unique)); k++) unique = `${name} ${k}`;
  return { ...g, players: g.players.map((p, k) => (k === i ? unique : p)) };
}

/** Somebody forgot their card: counted, and shown to everybody. */
export function recordCheck(g: Game, i: number): Game {
  return (g.phase === 'draw' || g.phase === 'talk') && i >= 0 && i < g.players.length ? { ...g, checks: bump(g.checks, i) } : g;
}

export const looksAgain = (g: Game): { name: string; count: number }[] =>
  g.players.map((name, i) => ({ name, count: Math.max(0, g.opens[i]! - 1) + g.checks[i]! })).filter((x) => x.count > 0);

/* ─────────────────────────── The drawing ─────────────────────────── */

/** The line is on the sheet for good and the phone goes on; after the last one the table talks. */
export function addLine(g: Game, line: Points): Game {
  if (drawerNow(g) === null) return g;
  const lines = [...g.lines, line];
  return { ...g, lines, phase: lines.length >= linesInAll(g) ? 'talk' : 'draw' };
}
export const skipTurn = (g: Game): Game => addLine(g, []);

/** «Повернути попередню лінію»: the phone was passed too soon. Also from the talk, before anybody votes. */
export function takeBack(g: Game): Game {
  return (g.phase === 'draw' || g.phase === 'talk') && g.lines.length > 0 ? { ...g, phase: 'draw', lines: g.lines.slice(0, -1) } : g;
}

/* ─────────────────────────── The end ─────────────────────────── */

export const callVote = (g: Game): Game => (g.phase === 'talk' ? { ...g, phase: 'vote', shownOdd: false, shownWord: false } : g);
/** «Ще поговоримо»: possible only while both answers are closed. */
export const backToTalk = (g: Game): Game => (g.phase === 'vote' && !g.shownOdd && !g.shownWord ? { ...g, phase: 'talk' } : g);

export function openAnswer(g: Game, which: 'odd' | 'word'): Game {
  if (g.phase !== 'vote') return g;
  const next = which === 'odd' ? { ...g, shownOdd: true } : { ...g, shownWord: true };
  return next.shownOdd && next.shownWord ? { ...next, phase: 'end' } : next;
}

