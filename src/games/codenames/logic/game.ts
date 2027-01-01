/**
 * The rules of «Codenames» (docs/concepts/20-codenames.md §1), of one phone and of a room: 25 words, a key
 * that only the captains know, and turns of a clue and of opened words. Pure: nothing here knows the time,
 * the names or the screen.
 */

/** 0: the blue ones, 1: the red ones. */
export type Side = 0 | 1;
export const other = (s: Side): Side => (s === 0 ? 1 : 0);
/** Whose a word is: a side's, nobody's, or the one that ends the game. */
export type Owner = Side | 2 | 3;
export const NOBODY = 2;
export const BLACK = 3;

export const BOARD = 25;
/** Words of the side that begins and of the other one; the rest but for the black one are nobody's. */
export const FIRST_WORDS = 9;
export const SECOND_WORDS = 8;
export const COUNT_MAX = 9;
/** One clue a turn, and a turn may be passed over by hand: this many are kept. */
export const CLUES_MAX = 40;

export interface Card {
  text: string;
  /** The line of the list it came from. */
  at: number;
  owner: Owner;
  open: boolean;
}
export interface Clue {
  side: Side;
  /** For how many words; 0: for none, and there are tries without end. */
  count: number;
  /** Written in a room, said aloud on one phone. */
  text: string;
}
/** The captain thinks; the team opens words; on one phone the turn is over and the phone has not gone on yet; the end. */
export type Phase = 'key' | 'board' | 'done' | 'end';

export interface Round {
  cards: Card[];
  first: Side;
  turn: Side;
  phase: Phase;
  clues: Clue[];
  /** Words opened in this turn. */
  opened: number;
  /** The word opened last, until the next clue; −1 = none. */
  last: number;
  won: Side | null;
}

export const createRound = (o: { cards: Card[]; first: Side }): Round => ({ cards: o.cards, first: o.first, turn: o.first, phase: 'key', clues: [], opened: 0, last: -1, won: null });

/** How many of a side's words are still closed. */
export const left = (g: Pick<Round, 'cards'>, s: Side): number => g.cards.filter((c) => c.owner === s && !c.open).length;
export const clueNow = (g: Pick<Round, 'clues'>): Clue | null => g.clues[g.clues.length - 1] ?? null;
/** How many words the team may still open; Infinity after a zero. */
export function triesLeft(g: Round): number {
  const c = clueNow(g);
  return g.phase !== 'board' || !c ? 0 : c.count === 0 ? Infinity : c.count + 1 - g.opened;
}

/** The captain has given a clue. */
export function clue<G extends Round>(g: G, count: number, text = ''): G {
  if (g.phase !== 'key') return g;
  const c: Clue = { side: g.turn, count: Math.max(0, Math.min(COUNT_MAX, Math.trunc(count))), text };
  return { ...g, phase: 'board', clues: [...g.clues, c].slice(-CLUES_MAX), opened: 0, last: -1 };
}

/** The team opens a word. What it turns out to be decides who goes on. */
export function open<G extends Round>(g: G, i: number): G {
  const card = g.cards[i];
  if (g.phase !== 'board' || !card || card.open) return g;
  const cards = g.cards.map((c, k) => (k === i ? { ...c, open: true } : c));
  const next: G = { ...g, cards, opened: g.opened + 1, last: i };
  if (card.owner === BLACK) return { ...next, phase: 'end', won: other(g.turn) };
  for (const s of [0, 1] as const) if (left(next, s) === 0) return { ...next, phase: 'end', won: s };
  return card.owner === g.turn && triesLeft(next) > 0 ? next : { ...next, phase: 'done' };
}

/** A turn takes at least one word. */
export const mayStop = (g: Round): boolean => g.phase === 'board' && g.opened > 0;
/** The other side's turn begins. */
export const passOn = <G extends Round>(g: G): G => (g.phase === 'done' || mayStop(g) ? skip(g) : g);
/** The same whatever has been done: for a room whose captain is gone. */
export const skip = <G extends Round>(g: G): G => (g.phase === 'end' ? g : { ...g, turn: other(g.turn), phase: 'key', opened: 0 });

/** The side with fewer words to go. Level, it is the one that began, for it had one more. */
export const ahead = (g: Pick<Round, 'cards' | 'first'>): Side => (left(g, other(g.first)) < left(g, g.first) ? other(g.first) : g.first);
/** With no word open nobody is ahead: the side that began only has one more to find. */
export const mayFinish = (g: Pick<Round, 'cards'>): boolean => g.cards.some((c) => c.open);
/** The table stops here: the side that is ahead has won. */
export const finish = <G extends Round>(g: G): G => (g.phase === 'end' || !mayFinish(g) ? g : { ...g, phase: 'end', last: -1, opened: 0, won: ahead(g) });

/** Grows with every turn. */
export const turnOf = (g: Round): number => g.clues.length;
