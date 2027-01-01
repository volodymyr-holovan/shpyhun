/**
 * «Codenames» in a room: the pure room state and its transitions (docs/concepts/20-codenames.md §4). Both
 * captains have the key on their own phones, everybody of a team opens words.
 *
 * Players are indexes into the room's append-only list of members. `step` grows with every change of scene:
 * a clue, a word, another turn. What a player does carries the step it was done at and is dropped when that
 * has passed, so of two words opened at once only the first is.
 */
import { int, isObj, own } from '../../../core/state/data';
import { cleanLine, dedupeKey } from '../../../core/logic/text';
import { keptNames, parseNames, renamed, ROSTER_MAX, rosterOf } from '../../../core/net/people';
import type { GameCtx, GameRules, Intent, Pid } from '../../../core/net/types';
import { t } from '../../../core/i18n';
import { BOARD, clue, COUNT_MAX, createRound, finish, left, mayStop, open, passOn, skip, type Card, type Clue, type Round, type Side } from '../logic/game';
import { CLUE_MAX, parseTime, readCards, readRound } from '../logic/persist';

export const ONLINE_MIN = 4;
export const ONLINE_MAX = 16;
/** A captain and somebody who opens. */
export const SIDE_MIN = 2;

/** The rules' version is in the tag: change it when a room of the last release could not be played on. */
export const ROOM_TAG = 'codenames-1';
/** A room of ours; one of another version of the app; a room of another game. */
export function roomKind(raw: unknown): 'ours' | 'other-version' | 'other-game' {
  const g = isObj(raw) ? own(raw, 'g') : undefined;
  if (g === ROOM_TAG) return 'ours';
  return typeof g === 'string' && /^codenames(-|$)/.test(g) ? 'other-version' : 'other-game';
}

export interface RoomGame extends Round {
  id: string;
  /** Who has seen the key: they open nothing, whatever becomes of them. */
  knew: number[];
  /** Who points at which word. */
  points: [number, number][];
}
export interface CodenamesSettings {
  time: number;
}
type Two<T> = [T, T];
export interface CodenamesRoom {
  g: typeof ROOM_TAG;
  v: 1;
  /** Games in this room so far. */
  no: number;
  step: number;
  settings: CodenamesSettings | null;
  /** By index in the room's member list; '' = none typed. */
  names: string[];
  squads: Two<number[]>;
  /** The captain of each side, or −1 while it is empty. */
  caps: Two<number>;
  /** Who began the last game; −1 before the first. */
  first: Side | -1;
  game: RoomGame | null;
  /** Room time at which this half of the turn is up; 0 = without a clock. */
  ends: number;
}
export const EMPTY_ROOM: CodenamesRoom = { g: ROOM_TAG, v: 1, no: 0, step: 0, settings: null, names: [], squads: [[], []], caps: [-1, -1], first: -1, game: null, ends: 0 };

/** The name shown for a member: the typed one, or «Гравець N» by join order. */
export function nameOf(r: CodenamesRoom, pid: Pid, roster: readonly Pid[]): string {
  const i = roster.indexOf(pid);
  return r.names[i] || t('codenames.online.player', { n: Math.max(0, i) + 1 });
}
export const sideOf = (r: Pick<CodenamesRoom, 'squads'>, who: number): Side | -1 => (r.squads[0].includes(who) ? 0 : r.squads[1].includes(who) ? 1 : -1);
const isCaptain = (r: CodenamesRoom, who: number): boolean => who >= 0 && r.caps.includes(who);
/** Who may open words: anybody of a team who has not seen the key. */
export const opensWords = (r: CodenamesRoom, who: number): boolean => sideOf(r, who) >= 0 && !isCaptain(r, who) && !r.game?.knew.includes(who);

/* ─────────────────────────── Host side: the rules ─────────────────────────── */

export const parseSettings = (raw: unknown): CodenamesSettings | null => (isObj(raw) ? { time: parseTime(own(raw, 'time')) } : null);

const isInt = (x: unknown, min: number, max: number): x is number => typeof x === 'number' && Number.isInteger(x) && x >= min && x <= max;
const isMember = (x: unknown): x is number => isInt(x, 0, ROSTER_MAX - 1);

type Ctx = Omit<GameCtx, 'admin'>;
const hereNow = (c: Pick<GameCtx, 'members' | 'roster'>): number[] => c.members.map((m) => rosterOf(c).indexOf(m)).filter((i) => i >= 0);

/** Those who left are gone, a newcomer joins the smaller team, and a team without a captain gets its next one. */
export function seated(r: CodenamesRoom, here: readonly number[]): CodenamesRoom {
  const squads = r.squads.map((s) => s.filter((p) => here.includes(p))) as Two<number[]>;
  for (const p of here) if (!squads[0].includes(p) && !squads[1].includes(p)) squads[squads[1].length < squads[0].length ? 1 : 0].push(p);
  const caps = r.caps.map((cap, s) => {
    const people = squads[s]!;
    if (people.includes(cap)) return cap;
    // In a game rather somebody who knows the key already.
    return people.find((p) => r.game?.knew.includes(p)) ?? people[0] ?? -1;
  }) as Two<number>;
  const knew = r.game && [...new Set([...r.game.knew, ...caps.filter((p) => p >= 0)])];
  const same = JSON.stringify([squads, caps, knew]) === JSON.stringify([r.squads, r.caps, r.game && r.game.knew]);
  return same ? r : { ...r, squads, caps, game: r.game && { ...r.game, knew: knew! } };
}

/** The captain's place goes round. */
const nextCaps = (r: CodenamesRoom): Two<number> =>
  r.caps.map((cap, s) => {
    const people = r.squads[s]!;
    return people.length ? people[(people.indexOf(cap) + 1) % people.length]! : -1;
  }) as Two<number>;

export const enough = (squads: readonly (readonly number[])[]): boolean => squads.every((s) => s.length >= SIDE_MIN) && squads.flat().length <= ONLINE_MAX;

function applyDeal(r: CodenamesRoom, d: Record<string, unknown>, c: GameCtx): CodenamesRoom {
  if (r.game && r.game.phase !== 'end') return r;
  const raw = own(d, 'game');
  if (!isObj(raw)) return r;
  const id = own(raw, 'id');
  const first = own(raw, 'first');
  if (typeof id !== 'string' || !/^[\w-]{1,40}$/.test(id) || (first !== 0 && first !== 1)) return r;
  const cards = readCards(own(raw, 'cards'), first);
  if (!cards || cards.some((c) => c.open) || !enough(r.squads)) return r;
  const caps = r.game ? nextCaps(r) : r.caps;
  return { ...r, no: r.no + 1, names: keptNames(r.names, c), first, caps, game: { id, ...createRound({ cards, first }), knew: [...caps], points: [] } };
}

const without = (list: readonly number[], x: number) => list.filter((p) => p !== x);
/** A person goes to the other team, with their place given up. */
function moved(r: CodenamesRoom, who: number, to: Side): CodenamesRoom {
  const from = sideOf(r, who);
  if (from < 0 || from === to) return r;
  const squads = [...r.squads] as Two<number[]>;
  squads[from as Side] = without(squads[from as Side], who);
  squads[to] = [...squads[to], who];
  const caps = [...r.caps] as Two<number>;
  if (caps[from as Side] === who) caps[from as Side] = -1;
  return { ...r, squads, caps, game: r.game && { ...r.game, points: r.game.points.filter(([p]) => p !== who) } };
}

function applyIntent(r: CodenamesRoom, i: Intent, c: GameCtx): CodenamesRoom {
  const d = isObj(i.data) ? i.data : {};
  const roster = rosterOf(c);
  const by = roster.indexOf(i.pid);
  const g = r.game;
  const plays = !!g && g.phase !== 'end';
  switch (i.kind) {
    case 'codenames:name': {
      const names = renamed(r.names, i.pid, own(d, 'name'), c, (p) => nameOf(r, p, roster));
      return names === r.names ? r : { ...r, names };
    }
    case 'codenames:settings': {
      const settings = c.admin ? parseSettings(own(d, 'settings')) : null;
      return settings && settings.time !== r.settings?.time ? { ...r, settings } : r;
    }
    case 'codenames:move': {
      const who = own(d, 'who');
      const to = own(d, 'to');
      if (!isMember(who) || (to !== 0 && to !== 1) || !(c.admin || who === by)) return r;
      // In the middle of a game the admin seats people, and nobody who knows a key changes sides.
      return plays && (!c.admin || !opensWords(r, who)) ? r : moved(r, who, to);
    }
    case 'codenames:lead': {
      const who = own(d, 'who');
      if (!isMember(who) || sideOf(r, who) < 0 || !(c.admin || (who === by && !plays)) || isCaptain(r, who)) return r;
      const caps = [...r.caps] as Two<number>;
      caps[sideOf(r, who) as Side] = who;
      return { ...r, caps, game: g && { ...g, points: g.points.filter(([p]) => p !== who) } };
    }
    case 'codenames:mix': {
      const raw = own(d, 'squads');
      if (!c.admin || plays || !Array.isArray(raw) || raw.length !== 2 || !raw.every((s) => Array.isArray(s) && s.every(isMember))) return r;
      const squads = raw as Two<number[]>;
      return new Set(squads.flat()).size === squads.flat().length ? { ...r, squads: [[...squads[0]], [...squads[1]]], caps: [squads[0][0] ?? -1, squads[1][0] ?? -1] } : r;
    }
    default:
      break;
  }
  if (own(d, 'step') !== r.step) return r;
  if (i.kind === 'codenames:deal') return c.admin ? applyDeal(r, d, c) : r;
  if (!g) return r;

  const to = (game: RoomGame): CodenamesRoom => (game === g ? r : { ...r, game });
  const opens = opensWords(r, by) && sideOf(r, by) === g.turn;
  switch (i.kind) {
    case 'codenames:clue': {
      const count = own(d, 'count');
      const text = cleanLine(own(d, 'text'), CLUE_MAX);
      if (r.caps[g.turn] !== by || !isInt(count, 0, COUNT_MAX) || !text || liesOnBoard(g.cards, text)) return r;
      return to({ ...clue(g, count, text), points: [] });
    }
    case 'codenames:point': {
      const k = own(d, 'i');
      if (!opens || g.phase !== 'board' || !isInt(k, -1, BOARD - 1) || (k >= 0 && g.cards[k]!.open)) return r;
      const rest = g.points.filter(([p]) => p !== by);
      return to({ ...g, points: k < 0 ? rest : [...rest, [by, k]] });
    }
    case 'codenames:open': {
      const k = own(d, 'i');
      if (!opens || !isInt(k, 0, BOARD - 1)) return r;
      const now = open(g, k);
      if (now === g) return r;
      // Nobody passes a phone here: the next captain may think at once.
      const next = now.phase === 'done' ? passOn(now) : now;
      return to({ ...next, points: next.phase === 'board' ? g.points.filter(([, at]) => at !== k) : [] });
    }
    case 'codenames:stop':
      return opens && mayStop(g) ? to({ ...passOn(g), points: [] }) : r;
    default:
      break;
  }
  if (!c.admin) return r;
  switch (i.kind) {
    case 'codenames:skip':
      return to({ ...skip(g), points: [], last: -1 });
    case 'codenames:finish':
      return to({ ...finish(g), points: [] });
    case 'codenames:lobby':
      // After a game the lobby shows who leads the next one.
      return { ...r, caps: g.phase === 'end' ? nextCaps(r) : r.caps, game: null };
    default:
      return r;
  }
}

/** A clue may not be a word that still lies there. */
export const liesOnBoard = (cards: readonly Card[], text: string): boolean => cards.some((c) => !c.open && dedupeKey(c.text) === dedupeKey(text));

/** What the room is looking at; a change of it is a new step. */
const scene = (r: CodenamesRoom): string => (r.game ? [r.no, r.game.phase, r.game.turn, r.game.clues.length, r.game.opened].join('|') : `${r.no}`);
/** One captain's or one team's time. */
const half = (r: CodenamesRoom): string => (r.game && r.game.phase !== 'end' ? [r.no, r.game.phase, r.game.turn, r.game.clues.length].join('|') : '');
function settled(prev: CodenamesRoom, now: CodenamesRoom, c: Ctx): CodenamesRoom {
  if (now === prev) return now;
  const step = scene(prev) === scene(now) ? now.step : prev.step + 1;
  const time = (now.settings?.time ?? 0) * 1000;
  const ends = half(now) === half(prev) ? now.ends : half(now) && time ? Math.round(c.now + time) : 0;
  return { ...now, step, ends };
}

export const codenamesRules: GameRules<CodenamesRoom> = {
  lastWins: ['codenames:name', 'codenames:settings', 'codenames:mix', 'codenames:point'],
  apply: (r, i, c) => settled(r, seated(applyIntent(r, i, c), hereNow(c)), c),
  tick: (r, c) => settled(r, seated(r, hereNow(c)), c),
  nameOf,
  plays: (r, pid, roster) => !!r.game && sideOf(r, roster.indexOf(pid)) >= 0,
};

/* ─────────────────────────── Validation (snapshots, saved sessions) ─────────────────────────── */

function readGame(raw: unknown): RoomGame | null {
  if (!isObj(raw)) return null;
  const id = own(raw, 'id');
  const knew = own(raw, 'knew');
  const points = own(raw, 'points');
  const round = readRound(raw);
  if (!round || round.phase === 'done' || typeof id !== 'string' || !/^[\w-]{1,40}$/.test(id)) return null;
  if (!Array.isArray(knew) || knew.length > ROSTER_MAX || !knew.every(isMember) || !Array.isArray(points) || points.length > ROSTER_MAX) return null;
  const clean = points.filter((p): p is [number, number] => Array.isArray(p) && p.length === 2 && isMember(p[0]) && isInt(p[1], 0, BOARD - 1)).map(([a, b]): [number, number] => [a, b]);
  return clean.length === points.length ? { id, ...round, knew: knew as number[], points: clean } : null;
}

export function parseCodenamesRoom(raw: unknown): CodenamesRoom | null {
  if (!isObj(raw) || own(raw, 'g') !== ROOM_TAG || own(raw, 'v') !== 1) return null;
  const gameRaw = own(raw, 'game');
  const game = gameRaw ? readGame(gameRaw) : null;
  if (gameRaw && !game) return null;
  const s = own(raw, 'squads');
  const k = own(raw, 'caps');
  const squads = Array.isArray(s) && s.length === 2 && s.every((x) => Array.isArray(x) && x.length <= ROSTER_MAX && x.every(isMember)) ? (s.map((x: number[]) => [...x]) as Two<number[]>) : null;
  if (!squads || new Set(squads.flat()).size !== squads.flat().length) return null;
  const caps = squads.map((people, x) => {
    const p = Array.isArray(k) ? k[x] : -1;
    return isMember(p) && people.includes(p) ? p : -1;
  }) as Two<number>;
  const first = own(raw, 'first');
  return {
    g: ROOM_TAG,
    v: 1,
    no: int(own(raw, 'no'), 0, 1_000_000, 0),
    step: int(own(raw, 'step'), 0, 1e9, 0),
    settings: parseSettings(own(raw, 'settings')),
    names: parseNames(own(raw, 'names')),
    squads,
    caps,
    first: first === 0 || first === 1 ? first : -1,
    game,
    ends: int(own(raw, 'ends'), 0, 1e15, 0),
  };
}

/* ─────────────────────────── One phone's view ─────────────────────────── */

export interface Person {
  /** The index in the member list. */
  i: number;
  /** Null: removed from the room. */
  pid: Pid | null;
  name: string;
  captain: boolean;
}
export interface CodenamesView {
  phase: 'lobby' | 'key' | 'board' | 'end';
  id: string;
  no: number;
  step: number;
  settings: CodenamesSettings | null;
  squads: Two<Person[]>;
  me: number;
  mySide: Side | -1;
  /** `captain`: theirs is the clue. `knows`: they were one in this game. */
  role: 'captain' | 'knows' | 'team' | 'guest';
  /** On a phone that may not know it the key of a closed word is nobody's. */
  round: Round | null;
  /** How many words each side has left: everybody knows that. */
  left: Two<number>;
  clues: readonly Clue[];
  /** By the place on the board: who points at it. */
  points: Record<number, string[]>;
  ends: number;
  /** Each side has a captain and somebody to open words. */
  whole: boolean;
}

export function viewFor(r: CodenamesRoom, me: Pid, members: readonly Pid[], roster: readonly Pid[]): CodenamesView {
  const g = r.game;
  const mine = roster.indexOf(me);
  const person = (i: number): Person => ({ i, pid: members.find((m) => m === roster[i]) ?? null, name: nameOf(r, roster[i] ?? '', roster), captain: r.caps.includes(i) });
  const mySide = sideOf(r, mine);
  const role = mySide < 0 ? 'guest' : !g ? 'team' : isCaptain(r, mine) ? 'captain' : g.knew.includes(mine) ? 'knows' : 'team';
  const knows = role === 'captain' || role === 'knows' || g?.phase === 'end';
  const points: Record<number, string[]> = {};
  for (const [p, at] of g?.points ?? []) if (p !== mine) (points[at] ??= []).push(person(p).name);
  return {
    phase: !g ? 'lobby' : g.phase === 'done' ? 'board' : g.phase,
    id: g?.id ?? '',
    no: r.no,
    step: r.step,
    settings: r.settings,
    squads: r.squads.map((s) => s.map(person)) as Two<Person[]>,
    me: mine,
    mySide,
    role,
    round: g && { cards: knows ? g.cards : g.cards.map((c) => (c.open ? c : { ...c, owner: 2 })), first: g.first, turn: g.turn, phase: g.phase, clues: g.clues, opened: g.opened, last: g.last, won: g.won },
    left: g ? [left(g, 0), left(g, 1)] : [0, 0],
    clues: g?.clues ?? [],
    points,
    ends: r.ends,
    whole: ([0, 1] as const).every((s) => r.squads[s].includes(r.caps[s]) && r.squads[s].some((p) => opensWords(r, p))),
  };
}
