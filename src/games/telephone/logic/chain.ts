/**
 * A chain: a task, then links that take turns, a drawing and what somebody saw in it
 * (docs/concepts/16-broken-telephone.md §1). The same on one phone and in a room. Pure functions.
 */
export type Kind = 'draw' | 'say';

export interface Link {
  /** The seat it is from. */
  by: number;
  kind: Kind;
  /** A drawing (logic/sketch.ts; in a room its fingerprint) or the words. */
  text: string;
}

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 12;
/** A description: one line, also on a 320 px phone in two rows. */
export const SAY_MAX = 60;
/** Seconds for a turn; 0 = as long as it takes. */
export const TIMES = [0, 60, 90, 120] as const;

/** Whoever gets words draws them, whoever gets a drawing says what it is. A turn that was skipped changes nothing. */
export const nextKind = (links: readonly Link[]): Kind => (links.length && links[links.length - 1]!.kind === 'draw' ? 'say' : 'draw');

/** What the next one sees: the last link, or null for the task itself. */
export const lastLink = (links: readonly Link[]): Link | null => links[links.length - 1] ?? null;

/** One page of the show: what was asked, the drawing, and what the next one saw in it. */
export interface Page {
  /** `by` null: the task. */
  asked: { by: number | null; text: string };
  drawing: Link;
  said: Link | null;
}

/** The page after `shown` links have been opened (1…links.length); its last line only once it is open. */
export function pageAt(task: string, links: readonly Link[], shown: number): Page {
  const k = (Math.min(Math.max(1, shown), links.length) - 1) >> 1;
  const before = k > 0 ? links[2 * k - 1]! : null;
  const said = links[2 * k + 1];
  return { asked: before ? { by: before.by, text: before.text } : { by: null, text: task }, drawing: links[2 * k]!, said: said && shown > 2 * k + 1 ? said : null };
}

export const drawingsOf = (links: readonly Link[]): Link[] => links.filter((l) => l.kind === 'draw');

/** What became of the task: the last words of the chain, or null when nobody said any. */
export function lastWords(links: readonly Link[]): Link | null {
  for (let i = links.length - 1; i >= 0; i--) if (links[i]!.kind === 'say') return links[i]!;
  return null;
}

/** Links whose kinds take turns, beginning with a drawing. */
export const inTurn = (links: readonly Link[]): boolean => links.every((l, i) => l.kind === (i % 2 ? 'say' : 'draw'));

/* ─────────────────────────── One phone: one chain round the table ─────────────────────────── */

export type Phase =
  /** The phone goes round: a cover, the work under it, on to the next. */
  | 'turn'
  /** Everybody has had their turn; the phone goes on the table. */
  | 'table'
  | 'show'
  | 'end';

export interface Game {
  v: 1;
  id: string;
  createdAt: number;
  players: string[];
  /** Who began. */
  first: number;
  task: string;
  /** Its places in the two lists (logic/tasks.ts), to mark it as played. */
  at: [who: number, what: number];
  sec: number;
  /** Turns that are over, skipped ones too. */
  step: number;
  links: Link[];
  phase: Phase;
  /** Links opened in the show. */
  shown: number;
}

export interface Task {
  text: string;
  at: [who: number, what: number];
}

export function createGame(o: { players: readonly string[]; first: number; sec: number; task: Task }, now: number, id: string): Game {
  const n = o.players.length;
  return { v: 1, id, createdAt: now, players: [...o.players], first: ((o.first % n) + n) % n, task: o.task.text, at: o.task.at, sec: o.sec, step: 0, links: [], phase: 'turn', shown: 0 };
}

export const seatAt = (g: Pick<Game, 'first' | 'players'>, step: number): number => (g.first + step) % g.players.length;
export const seatNow = (g: Game): number => seatAt(g, g.step);
export const isLastTurn = (g: Game): boolean => g.step === g.players.length - 1;

/** The first player wants something else to draw; only before anything has been handed over. */
export const swapTask = (g: Game, task: Task): Game => (g.phase === 'turn' && g.step === 0 ? { ...g, task: task.text, at: task.at } : g);

/** The turn is over. `text`: the drawing or the words; null when there are none. */
export function passOn(g: Game, text: string | null): Game {
  if (g.phase !== 'turn') return g;
  const links = text ? [...g.links, { by: seatNow(g), kind: nextKind(g.links), text }] : g.links;
  const step = g.step + 1;
  if (step < g.players.length) return { ...g, links, step };
  return { ...g, links, step, phase: links.length ? 'table' : 'end' };
}

/** The table does not wait for the rest: what there is will be shown. */
export const mayFinish = (g: Game): boolean => g.phase === 'turn' && g.links.length > 1;
export const finish = (g: Game): Game => (mayFinish(g) ? { ...g, phase: 'table' } : g);

/** Opens the next link; after the last one the whole chain is seen together. */
export function showNext(g: Game): Game {
  if (g.phase === 'table') return { ...g, phase: 'show', shown: 1 };
  if (g.phase !== 'show') return g;
  return g.shown < g.links.length ? { ...g, shown: g.shown + 1 } : { ...g, phase: 'end' };
}

export const showAgain = (g: Game): Game => (g.phase === 'end' && g.links.length ? { ...g, phase: 'show', shown: 1 } : g);

export function renameSeat(g: Game, seat: number, name: string): Game {
  if (!name || g.players[seat] === undefined || g.players[seat] === name) return g;
  const key = (s: string) => s.toLowerCase();
  const others = new Set(g.players.filter((_, i) => i !== seat).map(key));
  let unique = name;
  for (let k = 2; others.has(key(unique)); k++) unique = `${name} ${k}`;
  return { ...g, players: g.players.map((p, i) => (i === seat ? unique : p)) };
}

/* ─────────────────────────── A room: a chain for every seat ─────────────────────────── */

/**
 * How many times the chains move on: as many as there are players, eight at the most, and an even number
 * from four players on, so that a chain ends in words. Nobody gets the same chain twice.
 */
export const stepsFor = (n: number): number => (n < 4 ? n : Math.min(8, n - (n % 2)));

/** Which chain lies before a seat at this step. Chain c begins with seat c. */
export const chainFor = (seat: number, step: number, n: number): number => (((seat - step) % n) + n) % n;
