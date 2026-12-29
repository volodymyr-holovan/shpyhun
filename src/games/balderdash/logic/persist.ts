/** Parsers for every stored value of «Balderdash»: a clean value built only from own, known fields, or null. */
import { isObj, own, oneOf } from '../../../core/state/data';
import { startedAt } from '../../../core/state/kit';
import { parseParty, parsePlayers, type PartySetup } from '../../../core/state/party';
import { cleanLine } from '../../../core/logic/text';
import { LENGTHS, LINES_MIN, MAX_PLAYERS, MEANING_MAX, MIN_PLAYERS, SPARE, type Line, type Phase, type Round, type Word } from './game';

export const WORD_MAX = 30;
const LIST_MAX = 100_000;

export interface BalderdashSetup extends PartySetup {
  /** How many words. */
  total: number;
}
export const DEFAULT_SETUP: BalderdashSetup = { useNames: false, count: 5, first: 0, total: 3 };

export const parseSetup = (raw: unknown): BalderdashSetup | null =>
  isObj(raw) ? { ...parseParty(raw, DEFAULT_SETUP, MIN_PLAYERS, MAX_PLAYERS), total: oneOf<number>(own(raw, 'total'), LENGTHS, DEFAULT_SETUP.total) } : null;

/** A game on one phone. */
export interface Game extends Round {
  v: 1;
  id: string;
  createdAt: number;
  players: string[];
}

const isInt = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
/** All of a list or nothing of it. */
function listOf<T>(raw: unknown, least: number, most: number, read: (v: unknown) => T | null): T[] | null {
  if (!Array.isArray(raw) || raw.length < least || raw.length > most) return null;
  const out = raw.map(read);
  return out.every((v) => v !== null) ? (out as T[]) : null;
}
const ints = (raw: unknown, n: number, min: number, max: number) => listOf(raw, n, n, (v) => (isInt(v, min, max) ? v : null));
const seats = (raw: unknown, n: number) => {
  const list = listOf(raw, 0, n, (v) => (isInt(v, 0, n - 1) ? v : null));
  return list && new Set(list).size === list.length ? list : null;
};

export const readPack = (raw: unknown, total: number): Word[] | null =>
  listOf(raw, total, total + SPARE, (v): Word | null => {
    if (!isObj(v)) return null;
    const text = cleanLine(own(v, 'text'), WORD_MAX);
    const means = cleanLine(own(v, 'means'), MEANING_MAX);
    const at = own(v, 'at');
    return text && means && isInt(at, 0, LIST_MAX) ? { text, means, at } : null;
  });
export const readMix = (raw: unknown): number | null => (isInt(raw, 0, 0xffffffff) ? raw : null);

const PHASES: readonly Phase[] = ['word', 'write', 'read', 'vote', 'open', 'score', 'end'];

/** The rules' part of a game, of one phone or of a room. */
export function readRound(raw: Record<string, unknown>, n: number): Round | null {
  const total = own(raw, 'total');
  if (!(LENGTHS as readonly unknown[]).includes(total)) return null;
  const most = total as number;
  const pack = readPack(own(raw, 'pack'), most);
  const mix = readMix(own(raw, 'mix'));
  const phase = PHASES.find((p) => p === own(raw, 'phase'));
  const [first, at, no, used, shown] = [own(raw, 'first'), own(raw, 'at'), own(raw, 'no'), own(raw, 'used'), own(raw, 'shown')];
  const given = seats(own(raw, 'given'), n);
  const texts = listOf(own(raw, 'texts'), n, n, (v) => cleanLine(v, MEANING_MAX));
  const points = ints(own(raw, 'points'), n, 0, 10_000);
  const lines = listOf(own(raw, 'lines'), 0, Math.max(LINES_MIN, n + 1), (v): Line | null => {
    if (!isObj(v)) return null;
    const text = cleanLine(own(v, 'text'), MEANING_MAX);
    const by = seats(own(v, 'by'), n);
    return text && by ? { text, by, of: cleanLine(own(v, 'of'), WORD_MAX) } : null;
  });
  if (!pack || mix === null || !phase || !given || !texts || !points || !lines) return null;
  const votes = ints(own(raw, 'votes'), n, -2, Math.max(-1, lines.length - 1));
  if (!votes || !isInt(first, 0, n - 1) || !isInt(at, 0, pack.length - 1) || !isInt(no, 0, Math.min(at, most - 1)) || !isInt(used, 0, pack.length - 1 - at) || !isInt(shown, 0, 40)) return null;
  // From the reading on there is a table, and the truth lies on it.
  const laid = lines.filter((l) => l.of === pack[at]!.text).length;
  if (phase === 'word' || phase === 'write' ? lines.length > 0 : lines.length > 0 ? laid !== 1 : phase !== 'end') return null;
  return { n, first, total: most, pack, mix, at, no, used, phase, given, texts, lines, votes, shown, points };
}

/** Null also for a game that is too old: it is dropped quietly (core/state/kit.ts). */
export function parseGame(raw: unknown, now = Date.now()): Game | null {
  if (!isObj(raw) || own(raw, 'v') !== 1) return null;
  const players = parsePlayers(own(raw, 'players'), MIN_PLAYERS, MAX_PLAYERS);
  const createdAt = startedAt(own(raw, 'createdAt'), now);
  const round = players && readRound(raw, players.length);
  const id = own(raw, 'id');
  return round && createdAt !== null ? { v: 1, id: typeof id === 'string' && id ? id.slice(0, 40) : 'b', createdAt, players, ...round } : null;
}
