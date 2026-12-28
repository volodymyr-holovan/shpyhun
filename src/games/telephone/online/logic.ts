/**
 * «Зіпсований телефон» in a room: the pure room state and its transitions
 * (docs/concepts/16-broken-telephone.md §6). Every seat begins a chain of its own; at every step everybody
 * works on another one, all at once; then the admin leads everybody through them.
 *
 * Players are indexes into the room's append-only list of members. A drawing is on the shelf
 * (core/net/shelf.ts) and only its fingerprint is here, so the largest table fits one message.
 *
 * `step` grows with every change of scene. What a player does carries the step it was done at and is
 * dropped when that has passed, so a double tap or a late resend never acts on the next scene.
 */
import { int, isObj, own } from '../../../core/state/data';
import { cleanLine } from '../../../core/logic/text';
import { keptNames, parseNames, renamed, ROSTER_MAX, rosterOf } from '../../../core/net/people';
import { isFingerprint } from '../../../core/net/shelf';
import type { GameCtx, GameRules, Intent, Pid } from '../../../core/net/types';
import { t } from '../../../core/i18n';
import { chainFor, MAX_PLAYERS, MIN_PLAYERS, nextKind, SAY_MAX, stepsFor, TIMES, type Kind, type Link, type Task } from '../logic/chain';
import { TASK_MAX } from '../logic/persist';
import { readSketch } from '../logic/sketch';

export const ONLINE_MIN = MIN_PLAYERS;
export const ONLINE_MAX = MAX_PLAYERS;

/** The rules' version is in the tag: change it when a room of the last release could not be played on. */
export const ROOM_TAG = 'telephone-1';
/** A room of ours; one of another version of the app; a room of another game. */
export function roomKind(raw: unknown): 'ours' | 'other-version' | 'other-game' {
  const g = isObj(raw) ? own(raw, 'g') : undefined;
  if (g === ROOM_TAG) return 'ours';
  return typeof g === 'string' && /^telephone(-|$)/.test(g) ? 'other-version' : 'other-game';
}

/** Room time a step gets beyond what was chosen: the work has to arrive and its cover to be opened. */
const LEAD_MS = 2000;
/** The time is up on every phone; what they had is on its way for this long. */
const GRACE_MS = 5000;

/** What a chain has got at every step so far: a drawing's fingerprint or the words; null = that turn was skipped. */
export type Entries = (string | null)[];

export interface RoomGame {
  id: string;
  /** Indexes in the member list. */
  players: number[];
  /** By chain; chain c begins with seat c. */
  tasks: Task[];
  sec: number;
  steps: number;
  /** The step everybody works at. */
  k: number;
  /** Room time at which it ends; 0 = without a clock. */
  until: number;
  chains: Entries[];
  /** Everybody works; the admin leads through the chains; everybody leafs on their own. */
  phase: 'work' | 'show' | 'free';
  /** The chain that is shown, and how many of its links are open; one more than there are: all of it together. */
  c: number;
  shown: number;
}

export interface TelephoneSettings {
  sec: number;
}

export interface TelephoneRoom {
  g: typeof ROOM_TAG;
  v: 1;
  /** Rounds in this room so far. */
  no: number;
  step: number;
  settings: TelephoneSettings | null;
  /** By index in the room's member list; '' = none typed. */
  names: string[];
  game: RoomGame | null;
}

export const EMPTY_ROOM: TelephoneRoom = { g: ROOM_TAG, v: 1, no: 0, step: 0, settings: null, names: [], game: null };

/** The name shown for a member: the typed one, or «Гравець N» by join order. */
export function nameOf(r: TelephoneRoom, pid: Pid, roster: readonly Pid[]): string {
  const i = roster.indexOf(pid);
  return r.names[i] || t('telephone.online.player', { n: Math.max(0, i) + 1 });
}

/** The seat of a device in the round, or −1. */
export const seatOf = (r: TelephoneRoom, pid: Pid, roster: readonly Pid[]): number => r.game?.players.indexOf(roster.indexOf(pid)) ?? -1;

/** The links of chain `c` without the skipped turns, up to step `before`. */
export function linksOf(g: RoomGame, c: number, before = Infinity): Link[] {
  const out: Link[] = [];
  g.chains[c]!.forEach((text, j) => {
    if (text !== null && j < before) out.push({ by: (c + j) % g.players.length, kind: nextKind(out), text });
  });
  return out;
}

/** The seat has given its work of this step, or it was taken as skipped. */
export const hasGiven = (g: RoomGame, seat: number): boolean => g.chains[chainFor(seat, g.k, g.players.length)]!.length > g.k;

/** Chains with something in them, in the order of their beginners. */
export const chainsToShow = (g: RoomGame): number[] => g.chains.flatMap((x, c) => (x.some((e) => e !== null) ? [c] : []));

/* ─────────────────────────── Host side: the rules ─────────────────────────── */

export const parseSettings = (raw: unknown): TelephoneSettings | null => (isObj(raw) ? { sec: secFrom(raw) } : null);
const secFrom = (raw: Record<string, unknown>): number => {
  const sec = own(raw, 'sec');
  return (TIMES as readonly unknown[]).includes(sec) ? (sec as number) : 0;
};

function readTask(raw: unknown): Task | null {
  if (!isObj(raw)) return null;
  const text = cleanLine(own(raw, 'text'), TASK_MAX);
  const at = own(raw, 'at');
  return text && Array.isArray(at) && at.length === 2 && at.every((v) => isInt(v, 0, 5000)) ? { text, at: [at[0] as number, at[1] as number] } : null;
}

/** The people and the tasks of a round: what the admin deals, and what a stored one is made of. */
function readRound(raw: unknown): Pick<RoomGame, 'id' | 'players' | 'tasks' | 'sec'> | null {
  if (!isObj(raw)) return null;
  const id = own(raw, 'id');
  const players = own(raw, 'players');
  const list = own(raw, 'tasks');
  if (typeof id !== 'string' || !/^[\w-]{1,40}$/.test(id) || !Array.isArray(players) || !Array.isArray(list)) return null;
  const n = players.length;
  if (n < MIN_PLAYERS || n > MAX_PLAYERS || new Set(players).size !== n || !players.every((p) => isInt(p, 0, ROSTER_MAX - 1)) || list.length !== n) return null;
  const tasks = list.map(readTask);
  return tasks.every((x): x is Task => !!x) ? { id, players: players as number[], tasks, sec: secFrom(raw) } : null;
}

type Room = Pick<GameCtx, 'members' | 'roster'>;
const isHere = (g: RoomGame, seat: number, c: Room): boolean => c.members.includes(rosterOf(c)[g.players[seat]!] ?? '');
const until = (sec: number, now: number): number => (sec ? now + sec * 1000 + LEAD_MS : 0);

function applyDeal(r: TelephoneRoom, d: Record<string, unknown>, c: GameCtx): TelephoneRoom {
  if (r.game && r.game.phase !== 'free') return r;
  const round = readRound(own(d, 'game'));
  if (!round) return r;
  const game: RoomGame = { ...round, steps: stepsFor(round.players.length), k: 0, until: until(round.sec, c.now), chains: round.players.map(() => []), phase: 'work', c: 0, shown: 0 };
  if (!game.players.every((_, seat) => isHere(game, seat, c))) return r;
  return { ...r, no: r.no + 1, names: keptNames(r.names, c), game };
}

const withGame = (r: TelephoneRoom, game: RoomGame): TelephoneRoom => (game === r.game ? r : { ...r, game });

/** Whoever has given nothing at this step is skipped in the chain that lay before them. */
const closed = (g: RoomGame): RoomGame => ({ ...g, until: 0, chains: g.chains.map((x) => (x.length > g.k ? x : [...x, null])) });

function startShow(g: RoomGame): RoomGame {
  const done = closed(g);
  const [first] = chainsToShow(done);
  return first === undefined ? { ...done, phase: 'free' } : { ...done, phase: 'show', c: first, shown: 0 };
}

const nextStep = (g: RoomGame, now: number): RoomGame => (g.k + 1 < g.steps ? { ...closed(g), k: g.k + 1, until: until(g.sec, now) } : startShow(g));

/** The next link; after the last one the whole chain, then the next chain; after the last chain everybody leafs. */
function turnPage(g: RoomGame): RoomGame {
  if (g.phase !== 'show') return g;
  if (g.shown <= linksOf(g, g.c).length) return { ...g, shown: g.shown + 1 };
  const next = chainsToShow(g).find((c) => c > g.c);
  return next === undefined ? leaf(g) : { ...g, c: next, shown: 1 };
}
const leaf = (g: RoomGame): RoomGame => ({ ...g, phase: 'free', c: chainsToShow(g)[0] ?? 0, shown: 0 });

/** What goes on by itself: everybody has given their work, or the time is up. */
function follow(r: TelephoneRoom, c: Omit<GameCtx, 'admin'>): TelephoneRoom {
  const g = r.game;
  if (!g || g.phase !== 'work') return r;
  const seats = g.players.map((_, seat) => seat);
  const given = seats.filter((s) => hasGiven(g, s)).length;
  const roster = rosterOf(c);
  // Nobody waits for a phone that has been silent for a minute, unless most of them are.
  const away = (s: number) => !isHere(g, s, c) || (given * 2 >= seats.length && !!c.online && !c.online.includes(roster[g.players[s]!]!));
  // A new host has not heard yet what went to the old one.
  const late = g.until > 0 && c.now >= Math.max(g.until, c.hostSince ?? 0) + GRACE_MS;
  return late || seats.every((s) => hasGiven(g, s) || away(s)) ? withGame(r, nextStep(g, c.now)) : r;
}

/** More than half have given their work: the admin need not wait for the rest. */
export const mayGoOn = (g: RoomGame): boolean => g.phase === 'work' && g.players.filter((_, s) => hasGiven(g, s)).length * 2 > g.players.length;
/** There is something to look at already. */
export const mayStop = (g: RoomGame): boolean => g.phase === 'work' && (g.k > 0 || chainsToShow(g).length > 0);

/** A seat's work of this step; `text` null: nothing. */
function give(g: RoomGame, seat: number, d: Record<string, unknown>, file: string | undefined): RoomGame {
  if (g.phase !== 'work' || seat < 0 || hasGiven(g, seat)) return g;
  const at = chainFor(seat, g.k, g.players.length);
  const kind = nextKind(linksOf(g, at));
  // A drawing that is none is no turn: the phone still has it and will say it again.
  if (kind === 'draw' && !file && own(d, 'none') !== true) return g;
  const entry = kind === 'draw' ? (file ?? null) : cleanLine(own(d, 'text'), SAY_MAX) || null;
  return { ...g, chains: g.chains.map((x, i) => (i === at ? [...x, entry] : x)) };
}

function applyIntent(r: TelephoneRoom, i: Intent, c: GameCtx): TelephoneRoom {
  const d = isObj(i.data) ? i.data : {};
  const roster = rosterOf(c);
  const g = r.game;
  const seat = seatOf(r, i.pid, roster);
  if (i.kind === 'telephone:name') {
    const names = renamed(r.names, i.pid, own(d, 'name'), c, (p) => nameOf(r, p, roster));
    return names === r.names ? r : { ...r, names };
  }
  if (i.kind === 'telephone:settings') {
    const settings = c.admin ? parseSettings(own(d, 'settings')) : null;
    return settings && settings.sec !== r.settings?.sec ? { ...r, settings } : r;
  }
  if (own(d, 'step') !== r.step) return r;
  if (i.kind === 'telephone:deal') return c.admin ? applyDeal(r, d, c) : r;
  if (!g) return r;

  // The players' own actions.
  switch (i.kind) {
    case 'telephone:give':
      return withGame(r, give(g, seat, d, c.file));
    case 'telephone:task': {
      // Something else to draw: before the first drawing of the own chain is given, and nobody else's task.
      const task = readTask(own(d, 'task'));
      if (!task || g.phase !== 'work' || g.k > 0 || seat < 0 || hasGiven(g, seat) || g.tasks.some((x) => x.text === task.text)) return r;
      return withGame(r, { ...g, tasks: g.tasks.map((x, s) => (s === seat ? task : x)) });
    }
    default:
      break;
  }

  if (!c.admin) return r;
  switch (i.kind) {
    case 'telephone:go':
      return mayGoOn(g) ? withGame(r, nextStep(g, c.now)) : r;
    case 'telephone:stop':
      return mayStop(g) ? withGame(r, startShow(g)) : r;
    case 'telephone:next':
      return withGame(r, turnPage(g));
    case 'telephone:all':
      return g.phase === 'show' ? withGame(r, leaf(g)) : r;
    case 'telephone:lobby':
      return { ...r, game: null };
    default:
      return r;
  }
}

/** What the room is looking at; a change of it is a new step. */
const scene = (r: TelephoneRoom): string => (r.game ? [r.no, r.game.phase, r.game.k, r.game.c, r.game.shown].join('|') : `${r.no}`);
const stepped = (prev: TelephoneRoom, next: TelephoneRoom): TelephoneRoom => (next === prev || scene(prev) === scene(next) ? next : { ...next, step: prev.step + 1 });

/** The drawings of a chain. */
const drawingsIn = (g: RoomGame, c: number): string[] => linksOf(g, c).flatMap((l) => (l.kind === 'draw' ? [l.text] : []));

export const telephoneRules: GameRules<TelephoneRoom> = {
  lastWins: ['telephone:name', 'telephone:settings', 'telephone:task'],
  apply(r, i, c) {
    const next = applyIntent(r, i, c);
    return next === r ? r : stepped(r, follow(next, c));
  },
  tick: (r, c) => stepped(r, follow(r, c)),
  nameOf,
  plays: (r, pid, roster) => seatOf(r, pid, roster) >= 0,
  files: {
    accept: (text) => readSketch(text) !== null,
    named: ({ game: g }) => (g ? g.chains.flatMap((_, c) => drawingsIn(g, c)) : []),
    due({ game: g }) {
      if (!g) return [];
      if (g.phase !== 'work') return g.phase === 'show' ? drawingsIn(g, g.c) : g.chains.flatMap((_, c) => drawingsIn(g, c));
      return g.chains.flatMap((_, c) => linksOf(g, c, g.k).slice(-1).flatMap((l) => (l.kind === 'draw' ? [l.text] : [])));
    },
  },
};

/* ─────────────────────────── Validation (snapshots, saved sessions) ─────────────────────────── */

const isInt = (x: unknown, min: number, max: number): x is number => typeof x === 'number' && Number.isInteger(x) && x >= min && x <= max;
const PHASES = ['work', 'show', 'free'] as const;

function readGame(raw: unknown): RoomGame | null {
  const round = readRound(raw);
  if (!round || !isObj(raw)) return null;
  const n = round.players.length;
  const steps = stepsFor(n);
  const [k, c, shown, end, list] = [own(raw, 'k'), own(raw, 'c'), own(raw, 'shown'), own(raw, 'until'), own(raw, 'chains')];
  const phase = PHASES.find((p) => p === own(raw, 'phase'));
  if (!phase || !isInt(k, 0, steps - 1) || !isInt(c, 0, n - 1) || !isInt(shown, 0, steps + 1) || typeof end !== 'number' || !Number.isFinite(end)) return null;
  if (!Array.isArray(list) || list.length !== n) return null;
  const chains: Entries[] = [];
  for (const x of list) {
    if (!Array.isArray(x) || x.length > k + 1 || x.length < (phase === 'work' ? k : k + 1)) return null;
    const entries: Entries = [];
    let kind: Kind = 'draw';
    for (const e of x) {
      const entry = e === null ? null : kind === 'draw' ? (isFingerprint(e) ? e : '') : cleanLine(e, SAY_MAX);
      if (entry === '') return null;
      if (entry !== null) kind = kind === 'draw' ? 'say' : 'draw';
      entries.push(entry);
    }
    chains.push(entries);
  }
  const g: RoomGame = { ...round, steps, k, until: end, chains, phase, c, shown };
  if (phase === 'show' && (shown > linksOf(g, c).length + 1 || !linksOf(g, c).length)) return null;
  return g;
}

export function parseTelephoneRoom(raw: unknown): TelephoneRoom | null {
  if (!isObj(raw) || own(raw, 'g') !== ROOM_TAG || own(raw, 'v') !== 1) return null;
  const gameRaw = own(raw, 'game');
  const game = gameRaw ? readGame(gameRaw) : null;
  if (gameRaw && !game) return null;
  return {
    g: ROOM_TAG,
    v: 1,
    no: int(own(raw, 'no'), 0, 1_000_000, 0),
    step: int(own(raw, 'step'), 0, 1e9, 0),
    settings: parseSettings(own(raw, 'settings')),
    names: parseNames(own(raw, 'names')),
    game,
  };
}

/* ─────────────────────────── One phone's view ─────────────────────────── */

export interface TelephoneView {
  phase: 'lobby' | RoomGame['phase'];
  /** Names the round, for what belongs to it. */
  id: string;
  no: number;
  step: number;
  settings: TelephoneSettings | null;
  /** −1: not in this round (it began before they came). */
  mySeat: number;
  /** By seat. `pid` null: removed from the room. */
  seats: { pid: Pid | null; name: string; given: boolean }[];
  k: number;
  steps: number;
  sec: number;
  until: number;
  /** This phone's work: the words or the drawing (its fingerprint) before it. Null when there is none or it is given. */
  work: { kind: Kind; seen: string } | null;
  mayGoOn: boolean;
  mayStop: boolean;
  /** Only once they are shown: until then a chain is a secret. */
  chains: { task: string; links: Link[] }[];
  /** Which of `chains` is shown, and how far. */
  c: number;
  shown: number;
}

export function viewFor(r: TelephoneRoom, me: Pid, members: readonly Pid[], roster: readonly Pid[]): TelephoneView {
  const g = r.game;
  const mySeat = seatOf(r, me, roster);
  const base = { no: r.no, step: r.step, settings: r.settings, mySeat };
  if (!g) return { ...base, phase: 'lobby', id: '', seats: [], k: 0, steps: 0, sec: 0, until: 0, work: null, mayGoOn: false, mayStop: false, chains: [], c: 0, shown: 0 };
  const working = g.phase === 'work' && mySeat >= 0 && !hasGiven(g, mySeat);
  const at = working ? chainFor(mySeat, g.k, g.players.length) : 0;
  const before = working ? linksOf(g, at) : [];
  const list = g.phase === 'work' ? [] : chainsToShow(g);
  return {
    ...base,
    phase: g.phase,
    id: g.id,
    seats: g.players.map((p, s) => ({ pid: members.find((m) => m === roster[p]) ?? null, name: nameOf(r, roster[p] ?? '', roster), given: g.phase !== 'work' || hasGiven(g, s) })),
    k: g.k,
    steps: g.steps,
    sec: g.sec,
    until: g.until,
    work: working ? { kind: nextKind(before), seen: before.length ? before[before.length - 1]!.text : g.tasks[at]!.text } : null,
    mayGoOn: mayGoOn(g),
    mayStop: mayStop(g),
    chains: list.map((c) => ({ task: g.tasks[c]!.text, links: linksOf(g, c) })),
    c: Math.max(0, list.indexOf(g.c)),
    shown: g.shown,
  };
}
