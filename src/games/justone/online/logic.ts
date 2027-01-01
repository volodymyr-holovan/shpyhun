/**
 * «Just One» in a room: the pure room state and its transitions (docs/concepts/19-just-one.md §3). All
 * writers write at once and look at the hints together; the one who guesses sees what is left.
 *
 * Players are indexes into the room's append-only list of members, and the seats of the round (logic/game.ts)
 * are places in that list. `step` grows with every change of scene. What a player does carries the step it
 * was done at and is dropped when that has passed.
 */
import { int, isObj, own, oneOf } from '../../../core/state/data';
import { cleanLine } from '../../../core/logic/text';
import { keptNames, parseNames, renamed, ROSTER_MAX, rosterOf } from '../../../core/net/people';
import type { GameCtx, GameRules, Intent, Pid } from '../../../core/net/types';
import { t } from '../../../core/i18n';
import {
  canSwap,
  canTakeBack,
  closeIf,
  createRound,
  finish,
  guesserOf,
  HINT_MAX,
  hintsEach,
  LENGTHS,
  MAX_PLAYERS,
  MIN_PLAYERS,
  next,
  seat as seatThem,
  skipGuesser,
  swapWord,
  takeBack,
  toGuess,
  verdict,
  wordNow,
  write,
  writersOf,
  type Fate,
  type Hint,
  type Past,
  type Phase,
  type Round,
} from '../logic/game';
import { DEFAULT_SETUP, readPack, readRound } from '../logic/persist';

export const ONLINE_MIN = MIN_PLAYERS;
export const ONLINE_MAX = MAX_PLAYERS;

/** The rules' version is in the tag: change it when a room of the last release could not be played on. */
export const ROOM_TAG = 'justone-2';
/** A room of ours; one of another version of the app; a room of another game. */
export function roomKind(raw: unknown): 'ours' | 'other-version' | 'other-game' {
  const g = isObj(raw) ? own(raw, 'g') : undefined;
  if (g === ROOM_TAG) return 'ours';
  return typeof g === 'string' && /^justone(-|$)/.test(g) ? 'other-version' : 'other-game';
}

export interface RoomGame extends Round {
  id: string;
  /** Indexes in the member list. */
  players: number[];
}
export interface JustoneSettings {
  total: number;
}
export interface JustoneRoom {
  g: typeof ROOM_TAG;
  v: 1;
  /** Games in this room so far. */
  no: number;
  step: number;
  settings: JustoneSettings | null;
  /** By index in the room's member list; '' = none typed. */
  names: string[];
  game: RoomGame | null;
}
export const EMPTY_ROOM: JustoneRoom = { g: ROOM_TAG, v: 1, no: 0, step: 0, settings: null, names: [], game: null };

/** The name shown for a member: the typed one, or «Гравець N» by join order. */
export function nameOf(r: JustoneRoom, pid: Pid, roster: readonly Pid[]): string {
  const i = roster.indexOf(pid);
  return r.names[i] || t('justone.online.player', { n: Math.max(0, i) + 1 });
}
/** The seat of a device in the round, or −1. */
export const seatOf = (r: JustoneRoom, pid: Pid, roster: readonly Pid[]): number => r.game?.players.indexOf(roster.indexOf(pid)) ?? -1;

/* ─────────────────────────── Host side: the rules ─────────────────────────── */

export const parseSettings = (raw: unknown): JustoneSettings | null => (isObj(raw) ? { total: oneOf<number>(own(raw, 'total'), LENGTHS, DEFAULT_SETUP.total) } : null);

const isInt = (x: unknown, min: number, max: number): x is number => typeof x === 'number' && Number.isInteger(x) && x >= min && x <= max;
/** Whose game it is: its id and its players. */
function readTable(raw: Record<string, unknown>): Pick<RoomGame, 'id' | 'players'> | null {
  const id = own(raw, 'id');
  const players = own(raw, 'players');
  if (typeof id !== 'string' || !/^[\w-]{1,40}$/.test(id) || !Array.isArray(players)) return null;
  const n = players.length;
  return n >= MIN_PLAYERS && n <= MAX_PLAYERS && new Set(players).size === n && players.every((p) => isInt(p, 0, ROSTER_MAX - 1)) ? { id, players: players as number[] } : null;
}

type Room = Pick<GameCtx, 'members' | 'roster'>;
const isHere = (g: RoomGame, s: number, c: Room): boolean => c.members.includes(rosterOf(c)[g.players[s]!] ?? '');

function applyDeal(r: JustoneRoom, d: Record<string, unknown>, c: GameCtx): JustoneRoom {
  if (r.game && r.game.phase !== 'end') return r;
  const raw = own(d, 'game');
  if (!isObj(raw)) return r;
  const table = readTable(raw);
  const total = own(raw, 'total');
  const pack = (LENGTHS as readonly unknown[]).includes(total) ? readPack(own(raw, 'pack'), total as number) : null;
  if (!table || !pack) return r;
  const game: RoomGame = { ...table, ...createRound({ n: table.players.length, first: r.no, total: total as number, pack }) };
  if (!game.players.every((_, s) => isHere(game, s, c))) return r;
  return { ...r, no: r.no + 1, names: keptNames(r.names, c), game };
}

/** Whoever came in the middle of a word plays from the next one. */
function letIn(g: RoomGame, c: GameCtx): RoomGame {
  const roster = rosterOf(c);
  const more = c.members.map((m) => roster.indexOf(m)).filter((i) => i >= 0 && !g.players.includes(i));
  const players = [...g.players, ...more].slice(0, MAX_PLAYERS);
  return players.length > g.players.length ? { ...seatThem(g, players.length), players } : g;
}

/** What goes on by itself: the guesser has left, or everybody has written. */
function follow(g: RoomGame, c: Omit<GameCtx, 'admin'>): RoomGame {
  // With nobody left to guess there is nobody to skip to either.
  for (let k = 0; k < g.n && g.phase !== 'end' && g.phase !== 'answer' && !isHere(g, guesserOf(g), c); k++) g = skipGuesser(g);
  const roster = rosterOf(c);
  const most = g.given.length * 2 >= writersOf(g).length && g.given.length > 0;
  // Nobody waits for a phone that has been silent for a minute, unless most of them are.
  return closeIf(g, (s) => !isHere(g, s, c) || (most && !!c.online && !c.online.includes(roster[g.players[s]!]!)));
}

/** More than half have written: the admin need not wait for the rest. */
export const mayGoOn = (g: RoomGame): boolean => g.phase === 'write' && g.given.length * 2 > writersOf(g).length;

function applyIntent(r: JustoneRoom, i: Intent, c: GameCtx): JustoneRoom {
  const d = isObj(i.data) ? i.data : {};
  const roster = rosterOf(c);
  const g = r.game;
  if (i.kind === 'justone:name') {
    const names = renamed(r.names, i.pid, own(d, 'name'), c, (p) => nameOf(r, p, roster));
    return names === r.names ? r : { ...r, names };
  }
  if (i.kind === 'justone:settings') {
    const settings = c.admin ? parseSettings(own(d, 'settings')) : null;
    return settings && settings.total !== r.settings?.total ? { ...r, settings } : r;
  }
  if (own(d, 'step') !== r.step) return r;
  if (i.kind === 'justone:deal') return c.admin ? applyDeal(r, d, c) : r;
  if (!g) return r;

  const to = (game: RoomGame): JustoneRoom => (game === g ? r : { ...r, game });
  const mine = seatOf(r, i.pid, roster);
  const guesses = mine === guesserOf(g);
  const writes = mine >= 0 && !guesses;
  switch (i.kind) {
    case 'justone:give': {
      const lines = own(d, 'lines');
      return writes && Array.isArray(lines) ? to(write(g, mine, lines.slice(0, 2).map((l) => cleanLine(l, HINT_MAX)))) : r;
    }
    case 'justone:strike': {
      const k = own(d, 'i');
      const out = own(d, 'out');
      if (!writes || g.phase !== 'check' || !isInt(k, 0, g.hints.length - 1) || typeof out !== 'boolean' || g.hints[k]!.out === out) return r;
      return to({ ...g, hints: g.hints.map((h, n) => (n === k ? { ...h, out } : h)) });
    }
    case 'justone:show':
      return writes ? to(toGuess(g)) : r;
    case 'justone:pass':
      return guesses && g.phase === 'guess' ? to(verdict(g, 'passed')) : r;
    case 'justone:verdict': {
      const won = own(d, 'won');
      return writes && typeof won === 'boolean' ? to(verdict(g, won ? 'won' : 'wrong')) : r;
    }
    case 'justone:swap':
      // Until something is written it takes one writer; after that it costs everybody their hint.
      return canSwap(g) && (c.admin || (writes && !g.given.length)) ? to(swapWord(g)) : r;
    default:
      break;
  }
  if (!c.admin) return r;
  switch (i.kind) {
    case 'justone:go':
      return mayGoOn(g) ? to(closeIf(g, () => true)) : r;
    case 'justone:next':
      return to(letIn(next(g), c));
    case 'justone:skip':
      return g.phase === 'answer' ? r : to(letIn(skipGuesser(g), c));
    case 'justone:undo':
      return to(takeBack(g));
    case 'justone:finish':
      return to(finish(g));
    case 'justone:lobby':
      return { ...r, game: null };
    default:
      return r;
  }
}

/** What the room is looking at; a change of it is a new step. */
const scene = (r: JustoneRoom): string => (r.game ? [r.no, r.game.phase, r.game.at, r.game.turn, r.game.fate].join('|') : `${r.no}`);
const stepped = (prev: JustoneRoom, now: JustoneRoom): JustoneRoom => (now === prev || scene(prev) === scene(now) ? now : { ...now, step: prev.step + 1 });
const followed = (r: JustoneRoom, c: Omit<GameCtx, 'admin'>): JustoneRoom => {
  const game = r.game && follow(r.game, c);
  return game === r.game ? r : { ...r, game };
};

export const justoneRules: GameRules<JustoneRoom> = {
  lastWins: ['justone:name', 'justone:settings'],
  apply(r, i, c) {
    const now = applyIntent(r, i, c);
    return now === r ? r : stepped(r, followed(now, c));
  },
  tick: (r, c) => stepped(r, followed(r, c)),
  nameOf,
  plays: (r, pid, roster) => seatOf(r, pid, roster) >= 0,
};

/* ─────────────────────────── Validation (snapshots, saved sessions) ─────────────────────────── */

function readGame(raw: unknown): RoomGame | null {
  if (!isObj(raw)) return null;
  const table = readTable(raw);
  const round = table && readRound(raw, table.players.length);
  return round && { ...table, ...round };
}

export function parseJustoneRoom(raw: unknown): JustoneRoom | null {
  if (!isObj(raw) || own(raw, 'g') !== ROOM_TAG || own(raw, 'v') !== 1) return null;
  const gameRaw = own(raw, 'game');
  const game = gameRaw ? readGame(gameRaw) : null;
  if (gameRaw && !game) return null;
  return { g: ROOM_TAG, v: 1, no: int(own(raw, 'no'), 0, 1_000_000, 0), step: int(own(raw, 'step'), 0, 1e9, 0), settings: parseSettings(own(raw, 'settings')), names: parseNames(own(raw, 'names')), game };
}

/* ─────────────────────────── One phone's view ─────────────────────────── */

export interface JustoneView {
  phase: 'lobby' | Phase;
  /** Names the game, for what belongs to it. */
  id: string;
  no: number;
  step: number;
  settings: JustoneSettings | null;
  /** `guest`: they came in the middle of a word and see what the guesser sees. */
  role: 'writer' | 'guesser' | 'guest';
  /** By seat. `pid` null: removed from the room. */
  seats: { pid: Pid | null; name: string; given: boolean }[];
  mySeat: number;
  guesser: number;
  past: readonly Past[];
  total: number;
  /** How many hints one writes. */
  each: number;
  /** Null while it is a secret from this phone. */
  word: string | null;
  /** What this phone may see of them: a guesser only those that are left. */
  hints: Hint[];
  out: number;
  fate: Fate | null;
  mayGoOn: boolean;
  /** Another word may still be had: for everybody who writes, and for the admin. */
  maySwap: boolean;
  adminMaySwap: boolean;
  mayUndo: boolean;
}

export function viewFor(r: JustoneRoom, me: Pid, members: readonly Pid[], roster: readonly Pid[]): JustoneView {
  const g = r.game;
  const mySeat = seatOf(r, me, roster);
  const base = { no: r.no, step: r.step, settings: r.settings, mySeat };
  if (!g) return { ...base, phase: 'lobby', id: '', role: 'guest', seats: [], guesser: -1, past: [], total: 0, each: 1, word: null, hints: [], out: 0, fate: null, mayGoOn: false, maySwap: false, adminMaySwap: false, mayUndo: false };
  const guesser = guesserOf(g);
  const role = mySeat < 0 ? 'guest' : mySeat === guesser ? 'guesser' : 'writer';
  const open = role === 'writer' || g.phase === 'answer';
  return {
    ...base,
    phase: g.phase,
    id: g.id,
    role,
    seats: g.players.map((p, s) => ({ pid: members.find((m) => m === roster[p]) ?? null, name: nameOf(r, roster[p] ?? '', roster), given: g.phase !== 'write' || g.given.includes(s) })),
    guesser,
    past: g.past,
    total: g.total,
    each: hintsEach(g.n),
    word: open ? wordNow(g) : null,
    hints: g.phase === 'write' ? [] : open ? g.hints : g.phase === 'guess' ? g.hints.filter((h) => !h.out) : [],
    out: g.hints.filter((h) => h.out).length,
    fate: g.fate,
    mayGoOn: mayGoOn(g),
    maySwap: canSwap(g) && !g.given.length,
    adminMaySwap: canSwap(g) && g.given.length > 0,
    mayUndo: canTakeBack(g),
  };
}
