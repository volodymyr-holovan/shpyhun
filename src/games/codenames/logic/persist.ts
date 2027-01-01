/** Parsers for every stored value of «Codenames»: a clean value built only from own, known fields, or null. */
import { isObj, own, oneOf } from '../../../core/state/data';
import { startedAt } from '../../../core/state/kit';
import { cleanLine } from '../../../core/logic/text';
import { ahead, BLACK, BOARD, CLUES_MAX, COUNT_MAX, FIRST_WORDS, left, SECOND_WORDS, other, type Card, type Clue, type Phase, type Round, type Side } from './game';

export const WORD_MAX = 20;
export const CLUE_MAX = 24;
const LIST_MAX = 100_000;

/** Seconds for a captain and as many for the team; 0 = as long as it takes. */
export const TIMES = [0, 60, 120, 180] as const;
/** Who begins: a side, or −1 for whoever it falls to. */
export const BEGIN = [-1, 0, 1] as const;

export interface CodenamesSetup {
  first: (typeof BEGIN)[number];
  time: number;
}
export const DEFAULT_SETUP: CodenamesSetup = { first: -1, time: 0 };
export const parseTime = (raw: unknown): number => oneOf<number>(raw, TIMES, DEFAULT_SETUP.time);
export const parseSetup = (raw: unknown): CodenamesSetup | null => (isObj(raw) ? { first: oneOf<CodenamesSetup['first']>(own(raw, 'first'), BEGIN, DEFAULT_SETUP.first), time: parseTime(own(raw, 'time')) } : null);

/** A game on one phone. */
export interface Game extends Round {
  v: 1;
  id: string;
  createdAt: number;
  time: number;
  /** When the clock of this half of the turn was started; 0 = not yet. */
  since: number;
  /** How many times the key was looked at again in this turn: the whole table sees the number. */
  looks?: number;
}

const isInt = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
const isSide = (v: unknown): v is Side => v === 0 || v === 1;

/** A board as it lies: 25 different words and a whole key. */
export function readCards(raw: unknown, first: Side): Card[] | null {
  if (!Array.isArray(raw) || raw.length !== BOARD) return null;
  const cards: Card[] = [];
  for (const c of raw) {
    if (!isObj(c)) return null;
    const text = cleanLine(own(c, 'text'), WORD_MAX);
    const at = own(c, 'at');
    const owner = own(c, 'owner');
    if (!text || !isInt(at, 0, LIST_MAX) || !isInt(owner, 0, BLACK)) return null;
    cards.push({ text, at, owner: owner as Card['owner'], open: own(c, 'open') === true });
  }
  const of = (o: number) => cards.filter((c) => c.owner === o).length;
  return new Set(cards.map((c) => c.text)).size === BOARD && of(first) === FIRST_WORDS && of(other(first)) === SECOND_WORDS && of(BLACK) === 1 ? cards : null;
}

const PHASES: readonly Phase[] = ['key', 'board', 'done', 'end'];

/** The rules' part of a game, of one phone or of a room. */
export function readRound(raw: Record<string, unknown>): Round | null {
  const first = own(raw, 'first');
  const turn = own(raw, 'turn');
  const phase = PHASES.find((p) => p === own(raw, 'phase'));
  if (!isSide(first) || !isSide(turn) || !phase) return null;
  const cards = readCards(own(raw, 'cards'), first);
  const said = own(raw, 'clues');
  const [opened, last, won] = [own(raw, 'opened'), own(raw, 'last'), own(raw, 'won')];
  if (!cards || !Array.isArray(said) || said.length > CLUES_MAX || !isInt(opened, 0, BOARD) || !isInt(last, -1, BOARD - 1)) return null;
  const clues: Clue[] = [];
  for (const c of said) {
    const side = isObj(c) ? own(c, 'side') : null;
    const count = isObj(c) ? own(c, 'count') : null;
    if (!isSide(side) || !isInt(count, 0, COUNT_MAX)) return null;
    clues.push({ side, count, text: cleanLine(own(c as Record<string, unknown>, 'text'), CLUE_MAX) });
  }
  if ((last >= 0 && !cards[last]!.open) || (phase !== 'key' && !clues.length)) return null;
  const g: Round = { cards, first, turn, phase, clues, opened, last, won: phase === 'end' && isSide(won) ? won : null };
  // The end is what the board says, not what the file says.
  const over = left(g, 0) === 0 || left(g, 1) === 0 || cards.some((c) => c.owner === BLACK && c.open);
  if (phase !== 'end') return over || g.won !== null ? null : g;
  return over ? (g.won !== null ? g : null) : g.won === ahead(g) ? g : null;
}

/** Null also for a game that is too old: it is dropped quietly (core/state/kit.ts). */
export function parseGame(raw: unknown, now = Date.now()): Game | null {
  if (!isObj(raw) || own(raw, 'v') !== 1) return null;
  const createdAt = startedAt(own(raw, 'createdAt'), now);
  const round = readRound(raw);
  const id = own(raw, 'id');
  const since = own(raw, 'since');
  const looks = own(raw, 'looks');
  return round && createdAt !== null ? { v: 1, id: typeof id === 'string' && id ? id.slice(0, 40) : 'c', createdAt, time: parseTime(own(raw, 'time')), since: isInt(since, createdAt, now) ? since : 0, ...(isInt(looks, 1, 99) ? { looks } : {}), ...round } : null;
}
