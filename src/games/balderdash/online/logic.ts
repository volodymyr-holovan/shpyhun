/**
 * «Balderdash» in a room: the pure room state and its transitions (docs/concepts/21-balderdash.md §3).
 * Everybody writes at once and votes at once; the admin opens the meanings and leads on.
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
  closeIf,
  createRound,
  finish,
  gains,
  LENGTHS,
  MAX_PLAYERS,
  MEANING_MAX,
  MIN_PLAYERS,
  next,
  reveal,
  seat as seatThem,
  swapWord,
  toOpen,
  totals,
  toVote,
  vote,
  wordNow,
  write,
  type Line,
  type Phase,
  type Round,
} from '../logic/game';
import { DEFAULT_SETUP, readMix, readPack, readRound } from '../logic/persist';

export const ONLINE_MIN = MIN_PLAYERS;
export const ONLINE_MAX = MAX_PLAYERS;

/** The rules' version is in the tag: change it when a room of the last release could not be played on. */
export const ROOM_TAG = 'balderdash-1';
/** A room of ours; one of another version of the app; a room of another game. */
export function roomKind(raw: unknown): 'ours' | 'other-version' | 'other-game' {
  const g = isObj(raw) ? own(raw, 'g') : undefined;
  if (g === ROOM_TAG) return 'ours';
  return typeof g === 'string' && /^balderdash(-|$)/.test(g) ? 'other-version' : 'other-game';
}

export interface RoomGame extends Round {
  id: string;
  /** Indexes in the member list. */
  players: number[];
}
export interface BalderdashSettings {
  total: number;
}
export interface BalderdashRoom {
  g: typeof ROOM_TAG;
  v: 1;
  /** Games in this room so far. */
  no: number;
  step: number;
  settings: BalderdashSettings | null;
  /** By index in the room's member list; '' = none typed. */
  names: string[];
  game: RoomGame | null;
}
export const EMPTY_ROOM: BalderdashRoom = { g: ROOM_TAG, v: 1, no: 0, step: 0, settings: null, names: [], game: null };

/** The name shown for a member: the typed one, or «Гравець N» by join order. */
export function nameOf(r: BalderdashRoom, pid: Pid, roster: readonly Pid[]): string {
  const i = roster.indexOf(pid);
  return r.names[i] || t('balderdash.online.player', { n: Math.max(0, i) + 1 });
}
/** The seat of a device in the round, or −1. */
export const seatOf = (r: BalderdashRoom, pid: Pid, roster: readonly Pid[]): number => r.game?.players.indexOf(roster.indexOf(pid)) ?? -1;

/* ─────────────────────────── Host side: the rules ─────────────────────────── */

export const parseSettings = (raw: unknown): BalderdashSettings | null => (isObj(raw) ? { total: oneOf<number>(own(raw, 'total'), LENGTHS, DEFAULT_SETUP.total) } : null);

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

function applyDeal(r: BalderdashRoom, d: Record<string, unknown>, c: GameCtx): BalderdashRoom {
  if (r.game && r.game.phase !== 'end') return r;
  const raw = own(d, 'game');
  if (!isObj(raw)) return r;
  const table = readTable(raw);
  const total = own(raw, 'total');
  const pack = (LENGTHS as readonly unknown[]).includes(total) ? readPack(own(raw, 'pack'), total as number) : null;
  const mix = readMix(own(raw, 'mix'));
  if (!table || !pack || mix === null) return r;
  const game: RoomGame = { ...table, ...createRound({ n: table.players.length, first: r.no, total: total as number, pack, mix, phase: 'write' }) };
  if (!game.players.every((_, s) => isHere(game, s, c))) return r;
  return { ...r, no: r.no + 1, names: keptNames(r.names, c), game };
}

/** Whoever came in the middle of a word plays from the next one. */
function letIn(g: RoomGame, c: GameCtx): RoomGame {
  if (g.phase !== 'write') return g;
  const roster = rosterOf(c);
  const more = c.members.map((m) => roster.indexOf(m)).filter((i) => i >= 0 && !g.players.includes(i));
  const players = [...g.players, ...more].slice(0, MAX_PLAYERS);
  return players.length > g.players.length ? { ...seatThem(g, players.length), players } : g;
}

const answered = (g: RoomGame): number => (g.phase === 'write' ? g.given.length : g.votes.filter((v) => v !== -1).length);
/** With the last vote the opening begins; whoever is not waited for has voted for nothing. */
const closeVote = (g: RoomGame, done: (seat: number) => boolean): RoomGame => (g.phase === 'vote' && g.votes.every((v, s) => v !== -1 || done(s)) ? toOpen(g) : g);

/** What goes on by itself: everybody has written, everybody has voted. */
function follow(g: RoomGame, c: Omit<GameCtx, 'admin'>): RoomGame {
  // In a room there is nobody who reads aloud: the meanings are there to be voted for at once.
  if (g.phase === 'read') return toVote(g);
  if (g.phase !== 'write' && g.phase !== 'vote') return g;
  const roster = rosterOf(c);
  const most = answered(g) * 2 >= g.n && answered(g) > 0;
  // Nobody waits for a phone that has been silent for a minute, unless most of them are.
  const gone = (s: number) => !isHere(g, s, c) || (most && !!c.online && !c.online.includes(roster[g.players[s]!]!));
  return g.phase === 'write' ? toVote(closeIf(g, gone)) : closeVote(g, gone);
}

/** More than half are ready: the admin need not wait for the rest. */
export const mayGoOn = (g: RoomGame): boolean => (g.phase === 'write' || g.phase === 'vote') && answered(g) * 2 > g.n;

function applyIntent(r: BalderdashRoom, i: Intent, c: GameCtx): BalderdashRoom {
  const d = isObj(i.data) ? i.data : {};
  const roster = rosterOf(c);
  const g = r.game;
  if (i.kind === 'balderdash:name') {
    const names = renamed(r.names, i.pid, own(d, 'name'), c, (p) => nameOf(r, p, roster));
    return names === r.names ? r : { ...r, names };
  }
  if (i.kind === 'balderdash:settings') {
    const settings = c.admin ? parseSettings(own(d, 'settings')) : null;
    return settings && settings.total !== r.settings?.total ? { ...r, settings } : r;
  }
  if (own(d, 'step') !== r.step) return r;
  if (i.kind === 'balderdash:deal') return c.admin ? applyDeal(r, d, c) : r;
  if (!g) return r;

  const to = (game: RoomGame): BalderdashRoom => (game === g ? r : { ...r, game });
  const mine = seatOf(r, i.pid, roster);
  switch (i.kind) {
    case 'balderdash:give': {
      const text = cleanLine(own(d, 'text'), MEANING_MAX);
      return mine >= 0 && text ? to(write(g, mine, text)) : r;
    }
    case 'balderdash:vote': {
      const line = own(d, 'line');
      // One's own is marked on one's own phone; the truth may be one's own too.
      return mine >= 0 && isInt(line, 0, g.lines.length - 1) && !(g.lines[line]!.by.includes(mine) && !g.lines[line]!.of) ? to(vote(g, mine, line)) : r;
    }
    case 'balderdash:swap':
      // Whoever knows the word says so while it costs nobody anything; after that it is the admin's to decide.
      return canSwap(g) && (c.admin || (mine >= 0 && !g.given.length)) ? to(letIn(swapWord(g), c)) : r;
    default:
      break;
  }
  if (!c.admin) return r;
  switch (i.kind) {
    case 'balderdash:go':
      return !mayGoOn(g) ? r : to(g.phase === 'write' ? toVote(closeIf(g, () => true)) : closeVote(g, () => true));
    case 'balderdash:open':
      return to(reveal(g));
    case 'balderdash:next':
      return to(letIn(next(g, 'write'), c));
    case 'balderdash:finish':
      return to(finish(g));
    case 'balderdash:lobby':
      return { ...r, game: null };
    default:
      return r;
  }
}

/** What the room is looking at; a change of it is a new step. */
const scene = (r: BalderdashRoom): string => (r.game ? [r.no, r.game.phase, r.game.at, r.game.shown].join('|') : `${r.no}`);
const stepped = (prev: BalderdashRoom, now: BalderdashRoom): BalderdashRoom => (now === prev || scene(prev) === scene(now) ? now : { ...now, step: prev.step + 1 });
const followed = (r: BalderdashRoom, c: Omit<GameCtx, 'admin'>): BalderdashRoom => {
  const game = r.game && follow(r.game, c);
  return game === r.game ? r : { ...r, game };
};

export const balderdashRules: GameRules<BalderdashRoom> = {
  lastWins: ['balderdash:name', 'balderdash:settings', 'balderdash:vote'],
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

export function parseBalderdashRoom(raw: unknown): BalderdashRoom | null {
  if (!isObj(raw) || own(raw, 'g') !== ROOM_TAG || own(raw, 'v') !== 1) return null;
  const gameRaw = own(raw, 'game');
  const game = gameRaw ? readGame(gameRaw) : null;
  if (gameRaw && !game) return null;
  return { g: ROOM_TAG, v: 1, no: int(own(raw, 'no'), 0, 1_000_000, 0), step: int(own(raw, 'step'), 0, 1e9, 0), settings: parseSettings(own(raw, 'settings')), names: parseNames(own(raw, 'names')), game };
}

/* ─────────────────────────── One phone's view ─────────────────────────── */

export interface BalderdashView {
  phase: 'lobby' | Phase;
  /** Names the game, for what belongs to it. */
  id: string;
  /** Words that are over in this game. */
  no: number;
  step: number;
  settings: BalderdashSettings | null;
  /** By seat. `pid` null: removed from the room. */
  seats: { pid: Pid | null; name: string; ready: boolean }[];
  /** −1: they came in the middle of a word. */
  mySeat: number;
  total: number;
  word: string;
  /** What lies on the table; before the opening nothing says whose it is or which is real. */
  lines: Line[];
  /** This phone's own meaning among them, or −1. */
  own: number;
  /** Its vote, or −1. */
  picked: number;
  /** The whole round, once it is open to all. */
  round: Round | null;
  points: number[];
  plus: number[];
  mayGoOn: boolean;
  /** Another word may still be had: for everybody, and for the admin. */
  maySwap: boolean;
  adminMaySwap: boolean;
}

export function viewFor(r: BalderdashRoom, me: Pid, members: readonly Pid[], roster: readonly Pid[]): BalderdashView {
  const g = r.game;
  const mySeat = seatOf(r, me, roster);
  const base = { step: r.step, settings: r.settings, mySeat };
  if (!g) return { ...base, phase: 'lobby', id: '', no: 0, seats: [], total: 0, word: '', lines: [], own: -1, picked: -1, round: null, points: [], plus: [], mayGoOn: false, maySwap: false, adminMaySwap: false };
  const open = g.phase === 'open' || g.phase === 'score' || g.phase === 'end';
  return {
    ...base,
    phase: g.phase,
    id: g.id,
    no: g.no,
    seats: g.players.map((p, s) => ({ pid: members.find((m) => m === roster[p]) ?? null, name: nameOf(r, roster[p] ?? '', roster), ready: g.phase === 'write' ? g.given.includes(s) : g.votes[s] !== -1 })),
    total: g.total,
    word: wordNow(g).text,
    lines: g.lines.map((l) => (open ? l : { text: l.text, by: [], of: '' })),
    own: mySeat < 0 ? -1 : g.lines.findIndex((l) => l.by.includes(mySeat) && !l.of),
    picked: mySeat < 0 ? -1 : Math.max(-1, g.votes[mySeat]!),
    round: open ? g : null,
    points: totals(g),
    plus: gains(g),
    mayGoOn: mayGoOn(g),
    maySwap: canSwap(g) && !g.given.length,
    adminMaySwap: canSwap(g) && g.given.length > 0,
  };
}
