/**
 * Parsers for every stored Alias value (`tlumach:` keys, docs/concepts/11-tlumach.md §3). Each
 * returns a clean value built only from own, known fields, or null when it is unusable, so the reader
 * keeps a copy and reports it (core/state/data.ts). A game is never half-loaded: one inconsistency
 * rejects the whole `tlumach:game`.
 */
import { bool, isObj, oneOf, own } from '../../../core/state/data';
import { cleanLine } from '../../../core/logic/text';
import { NAME_MAX } from '../../../core/state/roster';
import { LEVELS, PHRASE_MAX, type Level } from '../content/lint';
import {
  HAT_SIZES,
  LAST_MS,
  LAST_WORDS,
  MAX_TEAMS,
  MIN_TEAMS,
  DONE_MAX,
  NOBODY,
  SECONDS,
  TARGETS,
  lastTakers,
  type Config,
  type Game,
  type Hat,
  type LastWord,
  type Mark,
  type Member,
  type Phase,
  type Stage,
  type Turn,
  type TurnWord,
} from './engine';
import { randomNames, renameTeam, TEAM_NAME_MAX } from './names';
import { MAX_PEOPLE, MIN_SQUAD, type Squads } from './squads';
import type { PackedDeck } from '../../../core/logic/deck';
import type { StoredSeen } from './words';

export const KEYS = { setup: 'tlumach:setup', game: 'tlumach:game', seen: 'tlumach:seen' } as const;

const isInt = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
const isWord = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= PHRASE_MAX * 2;

/** More turns than any evening; keeps a damaged file from growing the screen. */
const MAX_TURN_WORDS = 400;
const MAX_ROUND = 999;
const MAX_SCORE = 99_999;
/** Remembered words per level: far above the largest list. */
const MAX_SEEN = 5000;
/** Words in a stored hat: a little more than the largest one. */
const MAX_HAT = 100;
/** «Оля 2»: the list adds a number to a repeated name. */
const PERSON_MAX = NAME_MAX + 4;

/** Names dealt into `teams` teams: every one there, all different, at least `least` in a team. */
function parseSquads(raw: unknown, teams: number, least: number): Squads | null {
  if (!Array.isArray(raw) || raw.length !== teams) return null;
  const out: Squads = [];
  const seen = new Set<string>();
  for (const s of raw) {
    if (!Array.isArray(s) || s.length < least || s.length > MAX_PEOPLE) return null;
    const names = s.map((x) => cleanLine(x, PERSON_MAX));
    for (const n of names) {
      if (!n || seen.has(n)) return null;
      seen.add(n);
    }
    out.push(names);
  }
  return seen.size <= MAX_PEOPLE ? out : null;
}

/* ─────────────────────────── tlumach:setup ─────────────────────────── */

export interface TlumachSetup {
  teams: string[];
  /** The players split into those teams, or null: the table sits down as it likes. */
  squads: Squads | null;
  levels: Level[];
  sec: number;
  target: number | 'auto';
  penalty: boolean;
  lastWord: LastWord;
  /** «Капелюх»: the same words three times (§14), and how many of them. */
  hat: boolean;
  hatSize: number | 'auto';
}

export const defaultSetup = (): TlumachSetup => ({
  teams: randomNames(MIN_TEAMS),
  squads: null,
  levels: ['easy', 'normal'],
  sec: 60,
  target: 'auto',
  penalty: true,
  lastWord: 'all',
  hat: false,
  hatSize: 'auto',
});

/** Before 1.7 the last word was a yes or a no (`lastForAll`). Null: neither is there. */
function parseLastWord(raw: Record<string, unknown>): LastWord | null {
  const v = own(raw, 'lastWord');
  if (v !== undefined) return LAST_WORDS.find((x) => x === v) ?? null;
  const old = own(raw, 'lastForAll');
  return typeof old === 'boolean' ? (old ? 'all' : 'off') : null;
}

const parseLevels = (v: unknown): Level[] => (Array.isArray(v) ? LEVELS.filter((l) => v.includes(l)) : []);

/** Setup is preferences: anything unusable falls back to its default, field by field. */
export function parseSetup(raw: unknown): TlumachSetup | null {
  if (!isObj(raw)) return null;
  const d = defaultSetup();
  const list = own(raw, 'teams');
  let teams = d.teams;
  if (Array.isArray(list) && list.length >= MIN_TEAMS && list.length <= MAX_TEAMS) {
    // Renaming one by one also repairs empty and repeated names.
    teams = [];
    for (const x of list) teams = renameTeam([...teams, ''], teams.length, typeof x === 'string' ? x : '');
  }
  const levels = parseLevels(own(raw, 'levels'));
  return {
    teams,
    squads: parseSquads(own(raw, 'squads'), teams.length, 1),
    levels: levels.length ? levels : d.levels,
    sec: oneOf<number>(own(raw, 'sec'), SECONDS, d.sec),
    target: oneOf<number | 'auto'>(own(raw, 'target'), ['auto', ...TARGETS], d.target),
    penalty: bool(own(raw, 'penalty'), d.penalty),
    lastWord: parseLastWord(raw) ?? d.lastWord,
    hat: bool(own(raw, 'hat'), d.hat),
    hatSize: oneOf<number | 'auto'>(own(raw, 'hatSize'), ['auto', ...HAT_SIZES], d.hatSize),
  };
}

/* ─────────────────────────── tlumach:seen ─────────────────────────── */

/** The shape only: how much of a deck is usable is known when the words are here (`unpackDeck`). */
export function parseSeen(raw: unknown): StoredSeen | null {
  if (!isObj(raw)) return null;
  const out: StoredSeen = {};
  for (const l of LEVELS) {
    const v = own(raw, l);
    if (Array.isArray(v)) out[l] = [...new Set(v.filter(isWord))].slice(-MAX_SEEN);
    else if (isObj(v)) out[l] = v as unknown as PackedDeck;
  }
  return out;
}

/* ─────────────────────────── tlumach:game ─────────────────────────── */

const PHASES: readonly Phase[] = ['ready', 'turn', 'last', 'review', 'end'];
const MARKS: readonly Mark[] = ['ok', 'skip', 'none'];

function parseConfig(raw: unknown): Config | null {
  if (!isObj(raw)) return null;
  const sec = own(raw, 'sec');
  const target = own(raw, 'target');
  const penalty = own(raw, 'penalty');
  const lastWord = parseLastWord(raw);
  const levels = parseLevels(own(raw, 'levels'));
  if (!(SECONDS as readonly unknown[]).includes(sec) || !(TARGETS as readonly unknown[]).includes(target)) return null;
  if (typeof penalty !== 'boolean' || !lastWord || levels.length === 0) return null;
  return { sec: sec as number, target: target as number, penalty, lastWord, levels };
}

const words = (raw: unknown): string[] | null =>
  Array.isArray(raw) && raw.length > 0 && raw.length <= MAX_HAT && raw.every(isWord) && new Set(raw).size === raw.length ? raw.slice() : null;

function parseHat(raw: unknown): Hat | null {
  if (!isObj(raw)) return null;
  const all = words(own(raw, 'words'));
  const left = words(own(raw, 'left'));
  const stage = own(raw, 'stage');
  if (!all || !left || !isInt(stage, 0, 2) || !left.every((w) => all.includes(w))) return null;
  return { words: all, left, stage: stage as Stage };
}

/** With a hat every word of a turn came out of it, once; there is no last word for everybody. */
const fitsHat = (hat: Hat, turn: Turn): boolean => {
  const own = [...turn.words.map((w) => w.w), ...(turn.cur ? [turn.cur] : [])];
  const taken = new Set(turn.words.filter((w) => w.m === 'ok').map((w) => w.w));
  return !turn.last && own.every((w) => hat.left.includes(w)) && new Set(turn.words.map((w) => w.w)).size === turn.words.length && !taken.has(turn.cur);
};

function parseTurn(raw: unknown, phase: Phase, cfg: Config): Turn | null {
  if (!isObj(raw)) return null;
  const list = own(raw, 'words');
  if (!Array.isArray(list) || list.length > MAX_TURN_WORDS) return null;
  const words: TurnWord[] = [];
  for (const [i, x] of list.entries()) {
    if (!isObj(x)) return null;
    const w = own(x, 'w');
    const m = own(x, 'm');
    const late = own(x, 'late') === true;
    if (!isWord(w) || !MARKS.includes(m as Mark)) return null;
    if (late && (i !== list.length - 1 || phase !== 'review' || m === 'skip')) return null;
    const o = own(x, 'o');
    if (o !== undefined && (phase !== 'review' || o === m || !MARKS.includes(o as Mark))) return null;
    words.push({ w, m: m as Mark, ...(late ? { late: true as const } : {}), ...(o !== undefined ? { o: o as Mark } : {}) });
  }
  const cur = own(raw, 'cur');
  const left = own(raw, 'left');
  const hidden = own(raw, 'hidden');
  if (typeof cur !== 'string' || typeof hidden !== 'boolean') return null;
  if (!isInt(left, 0, phase === 'turn' ? cfg.sec * 1000 : LAST_MS)) return null;
  // A word on screen exactly while one is being explained.
  if (phase === 'review' ? cur !== '' : !isWord(cur)) return null;
  const l = own(raw, 'last');
  let last: Turn['last'] = null;
  if (l !== null && l !== undefined) {
    if (!isObj(l)) return null;
    const w = own(l, 'w');
    const to = own(l, 'to');
    if (!isWord(w) || (to !== null && !isInt(to, NOBODY, MAX_TEAMS - 1))) return null;
    const o = own(l, 'o');
    if (o !== undefined && (phase !== 'review' || o === to || !isInt(o, NOBODY, MAX_TEAMS - 1))) return null;
    last = { w, to: to as number | null, ...(o !== undefined ? { o: o as number } : {}) };
  }
  if (phase === 'turn' && last) return null;
  if (phase === 'last' && (!last || last.to !== null || last.w !== cur)) return null;
  if (phase === 'review' && last && last.to === null) return null;
  return { words, cur, left, hidden, last };
}

/** Newer than the first saved games, and only for the strip: what cannot be read is left out. */
const readDone = (raw: unknown, teams: number): Game['done'] =>
  Array.isArray(raw) ? raw.slice(-DONE_MAX).filter((x): x is [number, number] => Array.isArray(x) && x.length === 2 && isInt(x[0], 0, teams - 1) && isInt(x[1], 0, 999)) : [];

/** A stored game, or null. `nested`: the copy kept for «Назад до списку слів», always a review. */
export function parseGame(raw: unknown, nested = false): Game | null {
  if (!isObj(raw) || own(raw, 'v') !== 1) return null;
  const list = own(raw, 'teams');
  if (!Array.isArray(list) || list.length < MIN_TEAMS || list.length > MAX_TEAMS) return null;
  const teams = list.map((x) => cleanLine(x, TEAM_NAME_MAX));
  if (teams.some((x) => !x) || new Set(teams.map((x) => x!.toLowerCase())).size !== teams.length) return null;
  const n = teams.length;
  const scores = own(raw, 'scores');
  if (!Array.isArray(scores) || scores.length !== n || !scores.every((s) => isInt(s, 0, MAX_SCORE))) return null;
  const cfg = parseConfig(own(raw, 'cfg'));
  if (!cfg) return null;
  const order = own(raw, 'order');
  if (!Array.isArray(order) || order.length < 1 || order.length > n || !order.every((i) => isInt(i, 0, n - 1)) || new Set(order).size !== order.length) return null;
  const phase = own(raw, 'phase') as Phase;
  const round = own(raw, 'round');
  const pos = own(raw, 'pos');
  const starter = own(raw, 'starter');
  const extra = own(raw, 'extra');
  const early = own(raw, 'early');
  if (!PHASES.includes(phase) || (nested && phase !== 'review')) return null;
  if (!isInt(round, 1, MAX_ROUND) || !isInt(pos, 0, order.length - 1) || !isInt(starter, 0, n - 1)) return null;
  if (typeof extra !== 'boolean' || typeof early !== 'boolean' || (early && phase !== 'end')) return null;
  // Newer than the first saved games: absent means the usual game.
  const rawHat = own(raw, 'hat');
  let hat: Hat | null = null;
  if (rawHat !== null && rawHat !== undefined) {
    hat = parseHat(rawHat);
    if (!hat || extra || phase === 'last') return null;
  }
  // Everybody plays a normal circle; at least two teams play an extra one; one team is left at the end
  // (or several who share the lead, when the hat is empty).
  if (phase !== 'end' && (extra ? order.length < 2 : order.length !== n)) return null;
  if (phase === 'end' && !early && order.length !== 1 && !hat) return null;
  const playing = phase === 'turn' || phase === 'last' || phase === 'review';
  let turn: Turn | null = null;
  if (playing) {
    turn = parseTurn(own(raw, 'turn'), phase, cfg);
    if (!turn || (hat && !fitsHat(hat, turn))) return null;
  } else if (own(raw, 'turn') !== null) return null;
  // Both fields are newer than the first saved games: absent means nobody was split.
  const people = own(raw, 'squads');
  let squads: Member[][] | null = null;
  if (people !== null && people !== undefined) {
    if (!Array.isArray(people) || !people.every((s) => Array.isArray(s) && s.every(isObj))) return null;
    const list = people as Record<string, unknown>[][];
    const names = parseSquads(list.map((s) => s.map((m) => own(m, 'name'))), n, MIN_SQUAD);
    if (!names || !list.every((s) => s.every((m) => isInt(own(m, 'turns'), 0, MAX_ROUND)))) return null;
    squads = names.map((s, i) => s.map((name, k) => ({ name, turns: own(list[i]![k]!, 'turns') as number })));
  }
  const who = own(raw, 'who') ?? 0;
  const squad = squads?.[order[pos] as number];
  if (!isInt(who, 0, squad && phase !== 'end' ? squad.length - 1 : 0)) return null;
  const back = own(raw, 'back');
  let kept: Game['back'] = null;
  if (back !== null && back !== undefined) {
    if (nested || (phase !== 'ready' && phase !== 'end')) return null;
    const b = parseGame(back, true);
    if (!b) return null;
    const { back: _, ...rest } = b;
    kept = rest;
  }
  const g: Game = {
    v: 1,
    teams: teams as string[],
    scores: scores as number[],
    squads,
    who,
    cfg,
    hat,
    round,
    order: order as number[],
    pos,
    extra,
    starter,
    phase,
    turn,
    early,
    ...(own(raw, 'unequal') === true ? { unequal: true } : {}),
    done: readDone(own(raw, 'done'), n),
    back: kept,
  };
  const to = turn?.last?.to;
  if (typeof to === 'number' && to !== NOBODY && !lastTakers(g).includes(to)) return null;
  return g;
}
