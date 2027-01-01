/**
 * «Брехалище» in a room: the pure room state and its transitions (docs/concepts/22-fibs.md §6).
 * Somebody chooses a category on their own phone, which draws the fact; everybody writes at once and votes
 * at once; the admin opens the lines and leads on.
 *
 * Players are indexes into the room's append-only list of members, and the seats of the round (logic/game.ts)
 * are places in that list. `step` grows with every change of scene. What a player does carries the step it
 * was done at and is dropped when that has passed.
 */
import { int, isObj, own } from '../../../core/state/data';
import { cleanLine } from '../../../core/logic/text';
import { keptNames, parseNames, renamed, ROSTER_MAX, rosterOf } from '../../../core/net/people';
import type { GameCtx, GameRules, Intent, Pid } from '../../../core/net/types';
import { t } from '../../../core/i18n';
import type { Fact } from '../logic/facts';
import { canSwap, closeIf, createRound, finish, gains, LENGTHS, LIE_MAX, MAX_PLAYERS, MIN_PLAYERS, next, pick, pickerNow, reveal, seat as seatThem, swapFact, toOpen, totals, toVote, vote, write, type Line, type Phase, type Round } from '../logic/game';
import { readTotal, readFact, readMix, readRound } from '../logic/persist';

export const ONLINE_MIN = MIN_PLAYERS;
export const ONLINE_MAX = MAX_PLAYERS;

/** The rules' version is in the tag: change it when a room of the last release could not be played on. */
export const ROOM_TAG = 'fibs-1';
/** A room of ours; one of another version of the app; a room of another game. */
export function roomKind(raw: unknown): 'ours' | 'other-version' | 'other-game' {
  const g = isObj(raw) ? own(raw, 'g') : undefined;
  if (g === ROOM_TAG) return 'ours';
  return typeof g === 'string' && /^fibs(-|$)/.test(g) ? 'other-version' : 'other-game';
}

export interface RoomGame extends Round {
  id: string;
  /** Indexes in the member list. */
  players: number[];
}
export interface FibsSettings {
  /** How many times everybody chooses; 0: as suits the table. */
  total: number;
}
export interface FibsRoom {
  g: typeof ROOM_TAG;
  v: 1;
  /** Games in this room so far. */
  no: number;
  step: number;
  settings: FibsSettings | null;
  /** By index in the room's member list; '' = none typed. */
  names: string[];
  game: RoomGame | null;
}
export const EMPTY_ROOM: FibsRoom = { g: ROOM_TAG, v: 1, no: 0, step: 0, settings: null, names: [], game: null };

/** The name shown for a member: the typed one, or «Гравець N» by join order. */
export function nameOf(r: FibsRoom, pid: Pid, roster: readonly Pid[]): string {
  const i = roster.indexOf(pid);
  return r.names[i] || t('fibs.online.player', { n: Math.max(0, i) + 1 });
}
/** The seat of a device in the round, or −1. */
export const seatOf = (r: FibsRoom, pid: Pid, roster: readonly Pid[]): number => r.game?.players.indexOf(roster.indexOf(pid)) ?? -1;

/* ─────────────────────────── Host side: the rules ─────────────────────────── */

export const parseSettings = (raw: unknown): FibsSettings | null => (isObj(raw) ? { total: readTotal(own(raw, 'total')) } : null);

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

function applyDeal(r: FibsRoom, d: Record<string, unknown>, c: GameCtx): FibsRoom {
  if (r.game && r.game.phase !== 'end') return r;
  const raw = own(d, 'game');
  if (!isObj(raw)) return r;
  const table = readTable(raw);
  const total = own(raw, 'total');
  const mix = readMix(own(raw, 'mix'));
  if (!table || !(LENGTHS as readonly unknown[]).includes(total) || mix === null) return r;
  const game: RoomGame = { ...table, ...createRound({ n: table.players.length, first: r.no, total: total as number, mix }) };
  if (!game.players.every((_, s) => isHere(game, s, c))) return r;
  return { ...r, no: r.no + 1, names: keptNames(r.names, c), game };
}

/** Whoever came in the middle of a fact plays from the next one. */
function letIn(g: RoomGame, c: GameCtx): RoomGame {
  if (g.phase !== 'pick' && g.phase !== 'write') return g;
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
  // In a room there is nobody who reads aloud: the lines are there to be voted for at once.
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

function applyIntent(r: FibsRoom, i: Intent, c: GameCtx): FibsRoom {
  const d = isObj(i.data) ? i.data : {};
  const roster = rosterOf(c);
  const g = r.game;
  if (i.kind === 'fibs:name') {
    const names = renamed(r.names, i.pid, own(d, 'name'), c, (p) => nameOf(r, p, roster));
    return names === r.names ? r : { ...r, names };
  }
  if (i.kind === 'fibs:settings') {
    const settings = c.admin ? parseSettings(own(d, 'settings')) : null;
    return settings && settings.total !== r.settings?.total ? { ...r, settings } : r;
  }
  if (own(d, 'step') !== r.step) return r;
  if (i.kind === 'fibs:deal') return c.admin ? applyDeal(r, d, c) : r;
  if (!g) return r;

  const to = (game: RoomGame): FibsRoom => (game === g ? r : { ...r, game });
  const mine = seatOf(r, i.pid, roster);
  switch (i.kind) {
    case 'fibs:pick': {
      const fact = readFact(own(d, 'fact'));
      return fact && g.phase === 'pick' && (c.admin || mine === pickerNow(g)) ? to(pick(letIn(g, c), fact, 'write')) : r;
    }
    case 'fibs:swap': {
      const fact = readFact(own(d, 'fact'));
      // Whoever knows the answer says so while it costs nobody anything; after that it is the admin's to decide.
      return fact && canSwap(g) && (c.admin || (mine >= 0 && !g.given.length)) ? to(letIn(swapFact(g, fact), c)) : r;
    }
    case 'fibs:give': {
      const text = cleanLine(own(d, 'text'), LIE_MAX);
      return mine >= 0 && text ? to(write(g, mine, text)) : r;
    }
    case 'fibs:vote': {
      const line = own(d, 'line');
      // One's own is marked on one's own phone.
      return mine >= 0 && isInt(line, 0, g.lines.length - 1) && !(g.lines[line]!.by.includes(mine) && !g.lines[line]!.of) ? to(vote(g, mine, line)) : r;
    }
    default:
      break;
  }
  if (!c.admin) return r;
  switch (i.kind) {
    case 'fibs:go':
      return !mayGoOn(g) ? r : to(g.phase === 'write' ? toVote(closeIf(g, () => true)) : closeVote(g, () => true));
    case 'fibs:open':
      return to(reveal(g));
    case 'fibs:next':
      return to(letIn(next(g), c));
    case 'fibs:finish':
      return to(finish(g));
    case 'fibs:lobby':
      return { ...r, game: null };
    default:
      return r;
  }
}

/** What the room is looking at; a change of it is a new step. */
const scene = (r: FibsRoom): string => (r.game ? [r.no, r.game.phase, r.game.no, r.game.swaps, r.game.shown].join('|') : `${r.no}`);
const stepped = (prev: FibsRoom, now: FibsRoom): FibsRoom => (now === prev || scene(prev) === scene(now) ? now : { ...now, step: prev.step + 1 });
const followed = (r: FibsRoom, c: Omit<GameCtx, 'admin'>): FibsRoom => {
  const game = r.game && follow(r.game, c);
  return game === r.game ? r : { ...r, game };
};

export const fibsRules: GameRules<FibsRoom> = {
  lastWins: ['fibs:name', 'fibs:settings', 'fibs:vote'],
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

export function parseFibsRoom(raw: unknown): FibsRoom | null {
  if (!isObj(raw) || own(raw, 'g') !== ROOM_TAG || own(raw, 'v') !== 1) return null;
  const gameRaw = own(raw, 'game');
  const game = gameRaw ? readGame(gameRaw) : null;
  if (gameRaw && !game) return null;
  return { g: ROOM_TAG, v: 1, no: int(own(raw, 'no'), 0, 1_000_000, 0), step: int(own(raw, 'step'), 0, 1e9, 0), settings: parseSettings(own(raw, 'settings')), names: parseNames(own(raw, 'names')), game };
}

/* ─────────────────────────── One phone's view ─────────────────────────── */

export interface FibsView {
  phase: 'lobby' | Phase;
  /** Names the game, for what belongs to it. */
  id: string;
  /** Facts that are over in this game. */
  no: number;
  step: number;
  settings: FibsSettings | null;
  /** By seat. `pid` null: removed from the room. */
  seats: { pid: Pid | null; name: string; ready: boolean }[];
  /** −1: they came in the middle of a fact. */
  mySeat: number;
  total: number;
  /** What the categories are offered from. */
  offer: Pick<Round, 'mix' | 'no' | 'cats'>;
  /** Whose turn it is to choose. */
  picker: number;
  /** With the answer in it, for this phone tells its player when a lie is too near. No page shows that before the opening. */
  fact: Fact | null;
  /** What lies on the table; before the opening nothing says whose it is or which is true. */
  lines: Line[];
  /** This phone's own line, or −1. */
  own: number;
  /** Its vote, or −1. */
  picked: number;
  /** The whole round, once it is open to all. */
  round: Round | null;
  points: number[];
  plus: number[];
  mayGoOn: boolean;
  /** Another fact may still be had: for everybody, and for the admin. */
  maySwap: boolean;
  adminMaySwap: boolean;
}

const NONE = { phase: 'lobby', id: '', no: 0, seats: [], total: 0, offer: { mix: 0, no: 0, cats: [] }, picker: -1, fact: null, lines: [], own: -1, picked: -1, round: null, points: [], plus: [], mayGoOn: false, maySwap: false, adminMaySwap: false } satisfies Partial<FibsView>;

export function viewFor(r: FibsRoom, me: Pid, members: readonly Pid[], roster: readonly Pid[]): FibsView {
  const g = r.game;
  const mySeat = seatOf(r, me, roster);
  const base = { step: r.step, settings: r.settings, mySeat };
  if (!g) return { ...NONE, ...base };
  const open = g.phase === 'open' || g.phase === 'score' || g.phase === 'end';
  return {
    ...base,
    phase: g.phase,
    id: g.id,
    no: g.no,
    seats: g.players.map((p, s) => ({ pid: members.find((m) => m === roster[p]) ?? null, name: nameOf(r, roster[p] ?? '', roster), ready: g.phase === 'write' ? g.given.includes(s) : g.votes[s] !== -1 })),
    total: g.total,
    offer: { mix: g.mix, no: g.no, cats: g.cats },
    picker: g.phase === 'pick' ? pickerNow(g) : -1,
    fact: g.fact,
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
