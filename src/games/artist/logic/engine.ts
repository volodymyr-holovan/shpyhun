/**
 * «Зайвий художник» as a pure state machine (docs/concepts/13-artist.md §1, §2): no DOM, no storage,
 * no clock; randomness and time are passed in.
 */
import { drawIndex, freshLeft, newDeck, type Deck } from '../../../core/logic/deck';
import { cryptoU32, randomId, weightedIndex, weightedSample, type U32Source } from '../../../core/logic/random';
import type { Points } from '../../../core/logic/line';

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

/** A line on the sheet: its points, or online the same points in a short string (online/logic.ts). */
export type Line = { readonly length: number };

export interface Game<L extends Line = Points> {
  v: 1;
  id: string;
  createdAt: number;
  players: string[];
  /** Seats that see the theme only. */
  odd: number[];
  theme: string;
  word: string;
  /** The place of the subject: line `at` of the `of` lines of theme `themeId`. It is marked there once the drawing begins. */
  themeId: string;
  at: number;
  of: number;
  /** The widest subjects of the theme: the size of its cards is worked out from them, whatever is dealt. */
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
  lines: L[];
  /** The two answers of the last screen. */
  shownOdd: boolean;
  shownWord: boolean;
}

export interface History {
  /** The odd ones of the last two rounds, by name. */
  oddRounds: string[][];
  lastFirst: string | null;
}

export const EMPTY_HISTORY: History = { oddRounds: [], lastFirst: null };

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
const W_ODD_LAST = 50;
const W_ODD_TWICE = 25;
const W_FIRST_LAST = 30;
/** The first line leans on nothing, so an odd one starts half as often. Not never: that would clear the starter. */
const FIRST_ODD = 0.5;

/* ─────────────────────────── A new round ─────────────────────────── */

const NARROW = /[іїІЇ’'-]/g;
const WIDE = /[жмшщюфМЖШЩЮФДО]/g;
const width = (s: string): number => s.length - 0.5 * (s.match(NARROW)?.length ?? 0) + 0.4 * (s.match(WIDE)?.length ?? 0);

/** The subjects that can decide the size of a theme's cards: the widest words and the longest texts. */
export function widest(words: readonly string[]): string[] {
  const top = (n: number, by: (s: string) => number) => words.map((w) => [by(w), w] as const).sort((a, b) => b[0] - a[0]).slice(0, n);
  return [...new Set([...top(16, (s) => Math.max(...s.split(' ').map(width))), ...top(8, width)].map(([, w]) => w))];
}

/** `deckOf` remembers what has been drawn of a theme (core/logic/deck.ts); without it everything is new. */
export function createGame(cfg: GameConfig, history: History, now: number, rng: U32Source = cryptoU32, deckOf: (t: Theme) => Deck = (t) => newDeck(t.words.length)): { game: Game; history: History } {
  const n = cfg.players.length;
  if (n < MIN_PLAYERS || n > MAX_PLAYERS) throw new RangeError(`players: ${n}`);
  if (!cfg.themes.some((x) => x.words.length)) throw new RangeError('no subjects');

  // Every subject that is still new has the same chance, whatever its theme.
  const decks = cfg.themes.map(deckOf);
  const which = weightedIndex(decks.map(freshLeft), rng);
  const theme = cfg.themes[which]!;
  const at = drawIndex(decks[which]!, undefined, rng);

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
      word: theme.words[at]!,
      themeId: theme.id,
      at,
      of: theme.words.length,
      texts: widest(theme.words),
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
      oddRounds: [odd.map((i) => cfg.players[i]!), ...history.oddRounds].slice(0, 2),
      lastFirst: cfg.players[first]!,
    },
  };
}

/* ─────────────────────────── Whose turn ─────────────────────────── */

export const isOdd = (g: Game<Line>, seat: number): boolean => g.odd.includes(seat);
export const linesInAll = (g: Game<Line>): number => g.players.length * g.laps;
/** The seat that draws line `k`. */
export const drawerOf = (g: Game<Line>, k: number): number => (g.first + k) % g.players.length;
/** The seat whose turn it is, or null when the drawing is done. */
export const drawerNow = (g: Game<Line>): number | null => (g.phase === 'draw' && g.lines.length < linesInAll(g) ? drawerOf(g, g.lines.length) : null);
/** The seats in the order they draw. */
export const turnOrder = (g: Game<Line>): number[] => g.players.map((_, k) => drawerOf(g, k));

/* ─────────────────────────── The deal ─────────────────────────── */

const bump = (list: readonly number[], i: number): number[] => list.map((v, k) => (k === i ? v + 1 : v));

export function recordOpen(g: Game, i: number): Game {
  return g.phase === 'deal' && i === g.dealIdx ? { ...g, opens: bump(g.opens, i) } : g;
}

/** Next player; after the last one the drawing begins. Nobody skips their card. */
export function dealNext(g: Game): Game {
  if (g.phase !== 'deal' || !g.opens[g.dealIdx]) return g;
  return g.dealIdx >= g.players.length - 1 ? startDrawing(g) : { ...g, dealIdx: g.dealIdx + 1 };
}

export const startDrawing = <L extends Line>(g: Game<L>): Game<L> => (g.phase === 'deal' ? { ...g, phase: 'draw' } : g);

/** A player without a name writes it on the cover, before the card is opened. Names stay unique. */
export function renameSeat(g: Game, i: number, name: string): Game {
  if (g.phase !== 'deal' || i !== g.dealIdx || g.opens[i] || !name) return g;
  const key = (s: string) => s.toLowerCase();
  const taken = new Set(g.players.filter((_, k) => k !== i).map(key));
  let unique = name;
  for (let k = 2; taken.has(key(unique)); k++) unique = `${name} ${k}`;
  return { ...g, players: g.players.map((p, k) => (k === i ? unique : p)) };
}

/** Somebody forgot their card: counted, and shown to everybody. */
export function recordCheck<L extends Line>(g: Game<L>, i: number): Game<L> {
  return (g.phase === 'draw' || g.phase === 'talk') && i >= 0 && i < g.players.length ? { ...g, checks: bump(g.checks, i) } : g;
}

export const looksAgain = (g: Game<Line>): { name: string; count: number }[] =>
  g.players.map((name, i) => ({ name, count: Math.max(0, g.opens[i]! - 1) + g.checks[i]! })).filter((x) => x.count > 0);

/* ─────────────────────────── The drawing ─────────────────────────── */

/** The line is on the sheet for good and the phone goes on; after the last one the table talks. */
export function addLine<L extends Line>(g: Game<L>, line: L): Game<L> {
  if (drawerNow(g) === null) return g;
  const lines = [...g.lines, line];
  return { ...g, lines, phase: lines.length >= linesInAll(g) ? 'talk' : 'draw' };
}
export const skipTurn = (g: Game): Game => addLine(g, []);

/** Everybody has drawn a line, and the table has seen enough. */
export const mayFinish = (g: Game<Line>): boolean => g.phase === 'draw' && g.lines.length >= g.players.length;
export const finish = <L extends Line>(g: Game<L>): Game<L> => (mayFinish(g) ? { ...g, phase: 'talk' } : g);

/** «Стерти попередню лінію»: the phone was passed too soon. Also from the talk, before anybody votes. */
export function takeBack<L extends Line>(g: Game<L>): Game<L> {
  return (g.phase === 'draw' || g.phase === 'talk') && g.lines.length > 0 ? { ...g, phase: 'draw', lines: g.lines.slice(0, -1) } : g;
}

/* ─────────────────────────── The end ─────────────────────────── */

export const callVote = <L extends Line>(g: Game<L>): Game<L> => (g.phase === 'talk' ? { ...g, phase: 'vote', shownOdd: false, shownWord: false } : g);
/** «Ще поговоримо»: possible only while both answers are closed. */
export const backToTalk = <L extends Line>(g: Game<L>): Game<L> => (g.phase === 'vote' && !g.shownOdd && !g.shownWord ? { ...g, phase: 'talk' } : g);

export function openAnswer<L extends Line>(g: Game<L>, which: 'odd' | 'word'): Game<L> {
  if (g.phase !== 'vote') return g;
  const next = which === 'odd' ? { ...g, shownOdd: true } : { ...g, shownWord: true };
  return next.shownOdd && next.shownWord ? { ...next, phase: 'end' } : next;
}

