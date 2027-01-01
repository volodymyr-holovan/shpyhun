/**
 * Parsers for every stored value of «Зіпсований телефон» (docs/concepts/16-broken-telephone.md §9). Each
 * returns a clean value built only from own, known fields, or null. A game is never half-loaded.
 */
import { bool, int, isObj, oneOf, own } from '../../../core/state/data';
import { cleanLine } from '../../../core/logic/text';
import { NAME_MAX } from '../../../core/state/roster';
import type { PackedDeck } from '../../../core/logic/deck';
import { inTurn, MAX_PLAYERS, MIN_PLAYERS, SAY_MAX, TIMES, type Game, type Link, type Phase } from './chain';
import { readSketch } from './sketch';

export const KEYS = { setup: 'telephone:setup', game: 'telephone:game', draft: 'telephone:draft', room: 'telephone:room', seen: 'telephone:seen' } as const;

/** A chain from this morning is not offered in the evening. */
const GAME_MAX_AGE_MS = 12 * 60 * 60 * 1000;
export const TASK_MAX = 80;
const LIST_MAX = 5000;
/** «Оля 2»: a repeated name gets a number. */
const PERSON_MAX = NAME_MAX + 4;

export interface TelephoneSetup {
  useNames: boolean;
  count: number;
  /** Seconds for a turn; 0 = as long as it takes. */
  sec: number;
  /** Whose turn it is to begin: it moves on by one with every round. */
  first: number;
}

export const DEFAULT_SETUP: TelephoneSetup = { useNames: false, count: 5, sec: 0, first: 0 };

export function parseSetup(raw: unknown): TelephoneSetup | null {
  if (!isObj(raw)) return null;
  const d = DEFAULT_SETUP;
  return {
    useNames: bool(own(raw, 'useNames'), d.useNames),
    count: int(own(raw, 'count'), MIN_PLAYERS, MAX_PLAYERS, d.count),
    sec: oneOf<number>(own(raw, 'sec') as number, TIMES, d.sec),
    first: int(own(raw, 'first'), 0, 99, d.first),
  };
}

/** What has been played of the two lists; the decks themselves are checked when they are opened (`unpackDeck`). */
export interface Seen {
  who?: PackedDeck;
  what?: PackedDeck;
}
export function parseSeen(raw: unknown): Seen | null {
  if (!isObj(raw)) return null;
  const out: Seen = {};
  for (const k of ['who', 'what'] as const) if (isObj(own(raw, k))) out[k] = own(raw, k) as never;
  return out;
}

const isInt = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;

/** `drawing`: checks what stands for a drawing (the string itself, or in a room its fingerprint). */
export function parseLinks(raw: unknown, seats: number, most: number, drawing: (v: unknown) => string | null): Link[] | null {
  if (!Array.isArray(raw) || raw.length > most) return null;
  const out: Link[] = [];
  for (const l of raw) {
    if (!isObj(l)) return null;
    const by = own(l, 'by');
    const kind = own(l, 'kind');
    const text = kind === 'draw' ? drawing(own(l, 'text')) : cleanLine(own(l, 'text'), SAY_MAX);
    if (!isInt(by, 0, seats - 1) || (kind !== 'draw' && kind !== 'say') || !text) return null;
    out.push({ by, kind, text });
  }
  return inTurn(out) && new Set(out.map((l) => l.by)).size === out.length ? out : null;
}

const PHASES: readonly Phase[] = ['turn', 'table', 'show', 'end'];

/** Null also for a game that is too old: it is dropped quietly (state/store.ts). */
export function parseGame(raw: unknown, now = Date.now()): Game | null {
  if (!isObj(raw) || own(raw, 'v') !== 1) return null;
  const list = own(raw, 'players');
  if (!Array.isArray(list)) return null;
  const players = list.map((p) => cleanLine(p, PERSON_MAX));
  const n = players.length;
  if (n < MIN_PLAYERS || n > MAX_PLAYERS || players.some((p) => !p) || new Set(players).size !== n) return null;

  const createdAt = own(raw, 'createdAt');
  if (!isInt(createdAt, 0, Number.MAX_SAFE_INTEGER) || now - createdAt > GAME_MAX_AGE_MS || createdAt - now > 5 * 60_000) return null;

  const first = own(raw, 'first');
  const step = own(raw, 'step');
  const shown = own(raw, 'shown');
  const task = cleanLine(own(raw, 'task'), TASK_MAX);
  const at = own(raw, 'at');
  const links = parseLinks(own(raw, 'links'), n, n, (v) => (readSketch(v) ? (v as string) : null));
  const phase = oneOf<Phase | ''>(own(raw, 'phase'), PHASES, '');
  if (!isInt(first, 0, n - 1) || !isInt(step, 0, n) || !task || !links || !phase) return null;
  if (!Array.isArray(at) || at.length !== 2 || !at.every((v) => isInt(v, 0, LIST_MAX))) return null;
  // The phase has to agree with the chain; the show may have begun before everybody's turn.
  if (links.length > step || (phase === 'turn' ? step >= n : step !== n && links.length < 2)) return null;
  if (phase !== 'turn' && phase !== 'end' && !links.length) return null;
  if (!isInt(shown, 0, links.length) || (phase === 'show' && shown < 1)) return null;
  const id = own(raw, 'id');
  return { v: 1, id: typeof id === 'string' && id ? id.slice(0, 40) : 'a', createdAt, players, first, task, at: [at[0] as number, at[1] as number], sec: oneOf<number>(own(raw, 'sec') as number, TIMES, 0), step, links, phase, shown };
}

/** The unfinished work of whoever holds the phone; it waits under the cover (§2). */
export interface Draft {
  /** The game and the turn it belongs to. */
  id: string;
  step: number;
  /** The drawing so far, or the words. */
  text: string;
  /** Milliseconds of the turn that are used up. */
  used: number;
  /** The cover has been opened. */
  opened: boolean;
}
export const EMPTY_DRAFT: Draft = { id: '', step: -1, text: '', used: 0, opened: false };

export function parseDraft(raw: unknown): Draft | null {
  if (!isObj(raw)) return null;
  const id = own(raw, 'id');
  const step = own(raw, 'step');
  const text = own(raw, 'text');
  if (typeof id !== 'string' || !isInt(step, 0, MAX_PLAYERS) || typeof text !== 'string') return null;
  return { id: id.slice(0, 40), step, text: readSketch(text) ? text : cleanLine(text, SAY_MAX), used: int(own(raw, 'used'), 0, 3_600_000, 0), opened: bool(own(raw, 'opened'), false) };
}
