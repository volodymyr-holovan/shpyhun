/** Parsers for every stored value of «Брехалище»: a clean value built only from own, known fields, or null. */
import { isObj, own } from '../../../core/state/data';
import { startedAt } from '../../../core/state/kit';
import { parseParty, parsePlayers, type PartySetup } from '../../../core/state/party';
import { cleanLine } from '../../../core/logic/text';
import { BLANK, type Fact } from './facts';
import { APP, CIRCLES, LIE_MAX, LINES_MIN, MAX_PLAYERS, MIN_PLAYERS, TRUTH, type Line, type Phase, type Round } from './game';

const FACT_MAX = 200;
const LIST_MAX = 100_000;
const CAT = /^[a-z]{2,16}$/;

export interface FibsSetup extends PartySetup {
  /** How many times everybody chooses; 0: as suits the table. */
  circles: number;
}
export const DEFAULT_SETUP: FibsSetup = { useNames: false, count: 5, first: 0, circles: 0 };

export const readCircles = (raw: unknown): number => ((CIRCLES as readonly unknown[]).includes(raw) ? (raw as number) : 0);
export const parseSetup = (raw: unknown): FibsSetup | null => (isObj(raw) ? { ...parseParty(raw, DEFAULT_SETUP, MIN_PLAYERS, MAX_PLAYERS), circles: readCircles(own(raw, 'circles')) } : null);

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
const answers = (raw: unknown, least: number, most: number) => listOf(raw, least, most, (v) => cleanLine(v, LIE_MAX) || null);

/** A fact as another phone hands it over, or as it was stored. */
export function readFact(raw: unknown): Fact | null {
  if (!isObj(raw)) return null;
  const [cat, at, of] = [own(raw, 'cat'), own(raw, 'at'), own(raw, 'of')];
  const text = cleanLine(own(raw, 'text'), FACT_MAX);
  const answer = cleanLine(own(raw, 'answer'), LIE_MAX);
  const also = answers(own(raw, 'also'), 0, 30);
  const lies = answers(own(raw, 'lies'), LINES_MIN - 1, 8);
  if (typeof cat !== 'string' || !CAT.test(cat) || !isInt(of, 1, LIST_MAX) || !isInt(at, 0, of - 1)) return null;
  return text.split(BLANK).length === 2 && answer && also && lies ? { cat, at, of, text, answer, also, lies } : null;
}
export const readMix = (raw: unknown): number | null => (isInt(raw, 0, 0xffffffff) ? raw : null);

const PHASES: readonly Phase[] = ['pick', 'fact', 'write', 'read', 'vote', 'open', 'score', 'end'];
const LAID: readonly Phase[] = ['read', 'vote', 'open', 'score'];

/** The rules' part of a game, of one phone or of a room. */
export function readRound(raw: Record<string, unknown>, n: number): Round | null {
  const phase = PHASES.find((p) => p === own(raw, 'phase'));
  const mix = readMix(own(raw, 'mix'));
  const [total, first, no, swaps, shown] = [own(raw, 'total'), own(raw, 'first'), own(raw, 'no'), own(raw, 'swaps'), own(raw, 'shown')];
  const factRaw = own(raw, 'fact');
  const fact = readFact(factRaw);
  const given = seats(own(raw, 'given'), n);
  const texts = listOf(own(raw, 'texts'), n, n, (v) => cleanLine(v, LIE_MAX));
  const points = ints(own(raw, 'points'), n, 0, 10_000);
  const cats = listOf(own(raw, 'cats'), 0, MAX_PLAYERS * CIRCLES.length, (v) => (typeof v === 'string' && CAT.test(v) ? v : null));
  const lines = listOf(own(raw, 'lines'), 0, Math.max(LINES_MIN, n + 1), (v): Line | null => {
    if (!isObj(v)) return null;
    const text = cleanLine(own(v, 'text'), LIE_MAX);
    const by = seats(own(v, 'by'), n);
    const of = own(v, 'of');
    return text && by && (of === '' || of === TRUTH || of === APP) ? { text, by, of } : null;
  });
  if (!phase || mix === null || !given || !texts || !points || !cats || !lines || (factRaw && !fact)) return null;
  const votes = ints(own(raw, 'votes'), n, -2, Math.max(-1, lines.length - 1));
  if (!votes || !isInt(total, 1, MAX_PLAYERS * CIRCLES.length) || !isInt(first, 0, n - 1) || !isInt(no, 0, total - 1) || !isInt(swaps, 0, 100_000) || !isInt(shown, 0, 40)) return null;
  // Before a category is chosen there is no fact, and after that there is none without one.
  if (phase === 'pick' ? fact : !fact && phase !== 'end') return null;
  // From the reading on there is a table, and the truth lies on it.
  const truths = lines.filter((l) => l.of === TRUTH).length;
  if (LAID.includes(phase) ? truths !== 1 : phase === 'end' ? lines.length > 0 && truths !== 1 : lines.length > 0) return null;
  return { n, first, total, mix, no, swaps, phase, fact, cats, given, texts, lines, votes, shown, points };
}

/** Null also for a game that is too old: it is dropped quietly (core/state/kit.ts). */
export function parseGame(raw: unknown, now = Date.now()): Game | null {
  if (!isObj(raw) || own(raw, 'v') !== 1) return null;
  const players = parsePlayers(own(raw, 'players'), MIN_PLAYERS, MAX_PLAYERS);
  const createdAt = startedAt(own(raw, 'createdAt'), now);
  const round = players && readRound(raw, players.length);
  const id = own(raw, 'id');
  return round && createdAt !== null ? { v: 1, id: typeof id === 'string' && id ? id.slice(0, 40) : 'f', createdAt, players, ...round } : null;
}
