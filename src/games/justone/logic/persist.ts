/** Parsers for every stored value of «Just One»: a clean value built only from own, known fields, or null. */
import { isObj, own, oneOf } from '../../../core/state/data';
import { startedAt } from '../../../core/state/kit';
import { parseParty, parsePlayers, type PartySetup } from '../../../core/state/party';
import { cleanLine } from '../../../core/logic/text';
import { guesserOf, HINT_MAX, hintsEach, KNOWN_LENGTHS, LENGTHS, MAX_PLAYERS, MIN_PLAYERS, SPARE, toGuess, type Fate, type Hint, type Past, type Phase, type Round, type Word } from './game';

export const WORD_MAX = 30;
const LIST_MAX = 100_000;

export interface JustoneSetup extends PartySetup {
  /** How many words. */
  total: number;
}
export const DEFAULT_SETUP: JustoneSetup = { useNames: false, count: 5, first: 0, total: 7 };

export const parseSetup = (raw: unknown): JustoneSetup | null =>
  isObj(raw) ? { ...parseParty(raw, DEFAULT_SETUP, MIN_PLAYERS, MAX_PLAYERS), total: oneOf<number>(own(raw, 'total'), LENGTHS, DEFAULT_SETUP.total) } : null;

/** A game on one phone. */
export interface Game extends Round {
  v: 1;
  id: string;
  createdAt: number;
  players: string[];
}

const isInt = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
function listOf<T>(raw: unknown, most: number, read: (v: Record<string, unknown>) => T | null): T[] | null {
  if (!Array.isArray(raw) || raw.length > most) return null;
  const out = raw.map((v) => (isObj(v) ? read(v) : null));
  return out.every((v) => v !== null) ? (out as T[]) : null;
}

export function readPack(raw: unknown, total: number): Word[] | null {
  const pack = listOf(raw, total + SPARE, (v): Word | null => {
    const text = cleanLine(own(v, 'text'), WORD_MAX);
    const at = own(v, 'at');
    return text && isInt(at, 0, LIST_MAX) ? { text, at } : null;
  });
  return pack && pack.length >= total ? pack : null;
}
const readHints = (raw: unknown, n: number): Hint[] | null =>
  listOf(raw, (n - 1) * hintsEach(n), (v): Hint | null => {
    const by = own(v, 'by');
    const text = cleanLine(own(v, 'text'), HINT_MAX);
    return isInt(by, 0, n - 1) && text ? { by, text, out: own(v, 'out') === true } : null;
  });

const PHASES: readonly Phase[] = ['write', 'check', 'guess', 'answer', 'end'];
const FATES: readonly Fate[] = ['won', 'wrong', 'passed', 'gone'];
const readFate = (raw: unknown): Fate | null => FATES.find((f) => f === raw) ?? null;

/** The rules' part of a game, of one phone or of a room. */
export function readRound(raw: Record<string, unknown>, n: number): Round | null {
  const total = own(raw, 'total');
  if (!KNOWN_LENGTHS.includes(total as number)) return null;
  const most = total as number;
  const pack = readPack(own(raw, 'pack'), most);
  const [first, at, turn, given] = [own(raw, 'first'), own(raw, 'at'), own(raw, 'turn'), own(raw, 'given')];
  const phase = PHASES.find((p) => p === own(raw, 'phase'));
  const hints = readHints(own(raw, 'hints'), n);
  const past = listOf(own(raw, 'past'), most, (v): Past | null => {
    const fate = readFate(own(v, 'fate'));
    const word = cleanLine(own(v, 'word'), WORD_MAX);
    const who = own(v, 'who');
    return fate && isInt(who, 0, n - 1) && (word || fate === 'gone') ? { fate, word, who } : null;
  });
  if (!pack || !phase || !hints || !past || !isInt(first, 0, n - 1) || !isInt(at, 0, pack.length - 1) || !isInt(turn, 0, at)) return null;
  if (!Array.isArray(given) || new Set(given).size !== given.length || !given.every((s) => isInt(s, 0, n - 1))) return null;
  if (phase !== 'end' && past.length >= most) return null;

  const lastRaw = own(raw, 'last');
  let last: Round['last'] = null;
  if (isObj(lastRaw)) {
    const [a, tn, p, h] = [own(lastRaw, 'at'), own(lastRaw, 'turn'), own(lastRaw, 'past'), readHints(own(lastRaw, 'hints'), n)];
    if (isInt(a, 0, at) && isInt(tn, 0, turn) && isInt(p, 0, past.length) && h) last = { at: a, turn: tn, past: p, hints: h };
  }
  const g: Round = { n, first, total: most, pack, at, turn, phase, given: given as number[], hints, fate: phase === 'answer' ? readFate(own(raw, 'fate')) : null, past, last };
  return g.given.includes(guesserOf(g)) || g.hints.some((x) => x.by === guesserOf(g)) ? null : g;
}


/** Null also for a game that is too old: it is dropped quietly (core/state/kit.ts). */
export function parseGame(raw: unknown, now = Date.now()): Game | null {
  if (!isObj(raw) || own(raw, 'v') !== 1) return null;
  const players = parsePlayers(own(raw, 'players'), MIN_PLAYERS, MAX_PLAYERS);
  const createdAt = startedAt(own(raw, 'createdAt'), now);
  const read = players && readRound(raw, players.length);
  const id = own(raw, 'id');
  // Until 1.12 the hints were looked through before the guessing on one phone too.
  const round = read?.phase === 'check' ? toGuess(read) : read;
  return players && round && createdAt !== null ? { v: 1, id: typeof id === 'string' && id ? id.slice(0, 40) : 'j', createdAt, players, ...round } : null;
}
