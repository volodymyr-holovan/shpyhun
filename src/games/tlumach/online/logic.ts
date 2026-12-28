/**
 * Alias online: the pure room state and its transitions (docs/concepts/15-online-all.md §4). The host
 * applies intents with `aliasRules`; every phone shows what `viewFor` lets it.
 *
 * The game is the engine's own; its people are indexes into the room's append-only list of members,
 * written as strings. The running turn belongs to the phone of whoever explains: it sends the whole turn as
 * it stands (`tlumach:turn`), so any of its messages may be the only one that arrives.
 *
 * `step` grows with every change of scene, and a step of the table carries the one it was made at. A turn is
 * known by the step it began at (`from`): what belongs to it, also the corrections after it, carries that.
 */
import { int, isObj, own } from '../../../core/state/data';
import { cleanLine } from '../../../core/logic/text';
import { keptNames, parseNames, renamed, ROSTER_MAX, rosterOf } from '../../../core/net/people';
import type { GameCtx, GameRules, Intent, Pid } from '../../../core/net/types';
import { t } from '../../../core/i18n';
import {
  changePeople,
  commit,
  cut,
  explainer,
  finish,
  MAX_TEAMS,
  MIN_TEAMS,
  setMark,
  takeLast,
  teamNow,
  uncommit,
  type Game,
  type Mark,
  type Phase,
} from '../logic/engine';
import { parseGame, parseSetup, type TlumachSetup } from '../logic/persist';
import { TEAM_NAME_MAX } from '../logic/names';
import { MIN_SQUAD, reseat, seatAll } from '../logic/squads';

export const ONLINE_MIN = MIN_TEAMS * MIN_SQUAD;
export const ONLINE_MAX = 16;
/** Words a turn may have on the wire: twice as many as anybody can say in 90 seconds. */
export const TURN_MAX = 100;
/** After a turn longer than this the list before it cannot be reopened: two of them may not fit one message. */
const BACK_MAX = 50;

/** The rules' version is in the tag: change it when a room of the last release could not be played on. */
export const ROOM_TAG = 'tlumach-1';
/** A room of ours; one of another version of the app; a room of another game. */
export function roomKind(raw: unknown): 'ours' | 'other-version' | 'other-game' {
  const g = isObj(raw) ? own(raw, 'g') : undefined;
  if (g === ROOM_TAG) return 'ours';
  return typeof g === 'string' && g.startsWith('tlumach-') ? 'other-version' : 'other-game';
}

export type AliasSettings = Omit<TlumachSetup, 'teams' | 'squads'>;

export interface AliasRoom {
  g: typeof ROOM_TAG;
  v: 1;
  /** Games played in this room. */
  no: number;
  step: number;
  settings: AliasSettings | null;
  /** By index in the room's list of members; '' = has no name. */
  names: string[];
  /** The teams of the next game, while there is none. */
  teams: string[];
  /** Who is in which of them: indexes of members. */
  squads: number[][];
  game: Game | null;
  /** The step at which the last turn began. */
  from: number;
  /** Room time at which the running clock is out; 0 while it stands. */
  ends: number;
}

export const EMPTY_ROOM: AliasRoom = { g: ROOM_TAG, v: 1, no: 0, step: 0, settings: null, names: [], teams: [], squads: [], game: null, from: -1, ends: 0 };

export type RoomPhase = 'lobby' | Phase;

/* ─────────────────────────── The people ─────────────────────────── */

export function nameOf(r: AliasRoom, pid: Pid, roster: readonly Pid[]): string {
  const i = roster.indexOf(pid);
  return r.names[i] || t('tlumach.online.player', { n: i + 1 });
}

type Room = Pick<GameCtx, 'members' | 'roster'>;
const hereNow = (c: Room): number[] => c.members.map((p) => rosterOf(c).indexOf(p)).filter((i) => i >= 0 && i < ROSTER_MAX);

/** The member who explains this turn (or has just explained), or −1. */
export const speaker = (g: Game | null): number => (g && g.phase !== 'end' ? Number(explainer(g) ?? -1) : -1);

/** Teams and people between two turns: whoever is chosen to explain stays chosen when others come and go. */
function regroup(g: Game, names: readonly string[]): Game {
  const who = explainer(g);
  const next = changePeople(g, names);
  const at = next === g || who === null ? -1 : next.squads![teamNow(next)]!.findIndex((m) => m.name === who);
  return at < 0 ? next : { ...next, who: at };
}

/* ─────────────────────────── Host side: the rules ─────────────────────────── */

export function parseSettings(raw: unknown): AliasSettings | null {
  const s = parseSetup(raw);
  if (!s) return null;
  const { teams: _, squads: __, ...rest } = s;
  return rest;
}

/** Names of teams, all different; null when they are not. */
function readTeams(raw: unknown): string[] | null {
  if (!Array.isArray(raw) || raw.length < MIN_TEAMS || raw.length > MAX_TEAMS) return null;
  const teams = raw.map((x) => cleanLine(x, TEAM_NAME_MAX));
  return teams.every(Boolean) && new Set(teams.map((x) => x.toLocaleLowerCase('uk'))).size === teams.length ? teams : null;
}

const isInt = (x: unknown, min: number, max: number): x is number => typeof x === 'number' && Number.isInteger(x) && x >= min && x <= max;

function readSquads(raw: unknown, teams: number): number[][] | null {
  if (!Array.isArray(raw) || raw.length !== teams || !raw.every(Array.isArray)) return null;
  const all = (raw as unknown[][]).flat();
  return all.length <= ROSTER_MAX && all.every((x) => isInt(x, 0, ROSTER_MAX - 1)) && new Set(all).size === all.length ? (raw as number[][]).map((s) => s.slice()) : null;
}

const MEMBER = /^\d{1,2}$/;
/** A game whose people are members of a room, with turns that fit a message. */
function readGame(raw: unknown): Game | null {
  const g = parseGame(raw);
  if (!g?.squads || !g.squads.flat().every((m) => MEMBER.test(m.name))) return null;
  return (g.turn?.words.length ?? 0) <= TURN_MAX && (g.back?.turn?.words.length ?? 0) <= BACK_MAX ? g : null;
}

const RANK: Record<Phase, number> = { ready: 0, turn: 1, last: 2, review: 3, end: 4 };

/** The turn as the explainer's phone has it now. */
function applyTurn(r: AliasRoom, g: Game, d: Record<string, unknown>, by: number, c: GameCtx): AliasRoom {
  if (by !== speaker(g)) return r;
  const starts = g.phase === 'ready';
  if (own(d, 'from') !== (starts ? r.step : r.from)) return r;
  const next = readGame({ ...g, phase: own(d, 'phase'), turn: own(d, 'turn'), back: null });
  if (!next || next.phase === 'ready' || next.phase === 'end' || RANK[next.phase] < RANK[g.phase]) return r;
  if (next.turn!.words.length < (g.turn?.words.length ?? 0)) return r;
  const runs = next.phase !== 'review' && !next.turn!.hidden;
  // Never further than the clock can be: a phone with a wrong time must not keep the table waiting.
  const ends = runs ? int(own(d, 'ends'), 0, Number.MAX_SAFE_INTEGER, 0) : 0;
  return { ...r, game: next, from: starts ? r.step : r.from, ends: Math.min(ends, runs ? Math.round(c.now) + next.turn!.left : 0) };
}

const toLobby = (r: AliasRoom): AliasRoom =>
  r.game ? { ...r, game: null, ends: 0, teams: r.game.teams, squads: r.game.squads!.map((s) => s.map((m) => Number(m.name))) } : r;

/** The step to the next team. A very long list is not kept to be reopened. */
function advance(g: Game): Game {
  const next = commit(g);
  return next !== g && g.turn!.words.length > BACK_MAX ? { ...next, back: null } : next;
}

/** What goes on by itself when somebody has come or was removed. */
function follow(r: AliasRoom, c: Room): AliasRoom {
  const here = hereNow(c);
  const g = r.game;
  if (!g) {
    const squads = r.teams.length ? seatAll(r.squads, here) : r.squads;
    return JSON.stringify(squads) === JSON.stringify(r.squads) ? r : { ...r, squads };
  }
  if (g.phase === 'ready') {
    const next = regroup(g, here.map(String));
    return next === g ? r : { ...r, game: next };
  }
  if ((g.phase === 'turn' || g.phase === 'last') && !here.includes(speaker(g))) return { ...r, game: cut(g), ends: 0 };
  return r;
}

function applyIntent(r: AliasRoom, i: Intent, c: GameCtx): AliasRoom {
  const d = isObj(i.data) ? i.data : {};
  const roster = rosterOf(c);
  const by = roster.indexOf(i.pid);
  const g = r.game;
  const withGame = (game: Game): AliasRoom => (game === g ? r : { ...r, game, ends: 0 });

  switch (i.kind) {
    case 'tlumach:name': {
      const names = renamed(r.names, i.pid, own(d, 'name'), c, (p) => nameOf(r, p, roster));
      return names === r.names ? r : { ...r, names };
    }
    case 'tlumach:settings': {
      const settings = c.admin ? parseSettings(own(d, 'settings')) : null;
      return settings && JSON.stringify(settings) !== JSON.stringify(r.settings) ? { ...r, settings } : r;
    }
    case 'tlumach:turn':
      return g ? applyTurn(r, g, d, by, c) : r;
    default:
      break;
  }

  // The lobby.
  if (!g) {
    switch (i.kind) {
      case 'tlumach:teams': {
        const teams = c.admin ? readTeams(own(d, 'teams')) : null;
        if (!teams || JSON.stringify(teams) === JSON.stringify(r.teams)) return r;
        if (teams.length === r.teams.length) return { ...r, teams };
        // One team fewer: its people are seated anew; one more: it takes some from the largest.
        return { ...r, teams, squads: reseat(teams.map((_, k) => r.squads[k] ?? []), hereNow(c)) };
      }
      case 'tlumach:mix': {
        const squads = c.admin ? readSquads(own(d, 'squads'), r.teams.length) : null;
        return squads ? { ...r, squads } : r;
      }
      case 'tlumach:move': {
        const who = own(d, 'who');
        const to = own(d, 'team');
        if (!isInt(who, 0, ROSTER_MAX - 1) || !isInt(to, 0, r.teams.length - 1) || !(c.admin || who === by) || r.squads[to]!.includes(who)) return r;
        return { ...r, squads: r.squads.map((s, k) => (k === to ? [...s, who] : s.filter((x) => x !== who))) };
      }
      default:
        break;
    }
  }

  // The list after a turn: whoever explained and the admin correct it, said outright, so nothing is turned over twice.
  if (g?.phase === 'review' && own(d, 'from') === r.from && (c.admin || by === speaker(g))) {
    const at = own(d, 'i');
    const m = own(d, 'm');
    const to = own(d, 'to');
    switch (i.kind) {
      case 'tlumach:mark':
        return isInt(at, 0, TURN_MAX) && (m === 'ok' || m === 'skip' || m === 'none') ? withGame(setMark(g, at, m as Mark)) : r;
      case 'tlumach:last':
        return isInt(to, -1, MAX_TEAMS - 1) ? withGame(takeLast(g, to)) : r;
      case 'tlumach:next':
        return withGame(advance(g));
      default:
        break;
    }
  }

  if (own(d, 'step') !== r.step) return r;
  if (i.kind === 'tlumach:deal') {
    if (!c.admin || (g && g.phase !== 'end')) return r;
    const game = readGame(own(d, 'game'));
    if (!game || game.phase !== 'ready' || game.round !== 1 || game.pos !== 0 || game.back || game.extra || game.scores.some((x) => x > 0)) return r;
    return { ...r, no: r.no + 1, names: keptNames(r.names, c), teams: game.teams, squads: [], game, from: -1, ends: 0 };
  }
  if (!g) return r;
  if (i.kind === 'tlumach:who') {
    // «Пояснюватиму я», or the admin calls somebody.
    const who = own(d, 'who');
    const squad = g.squads![teamNow(g)]!;
    if (g.phase !== 'ready' || !isInt(who, 0, squad.length - 1) || !(c.admin || squad[who]!.name === String(by))) return r;
    return who === g.who ? r : withGame({ ...g, who });
  }
  if (!c.admin) return r;
  switch (i.kind) {
    case 'tlumach:cut':
      return withGame(cut(g));
    case 'tlumach:list':
      return withGame(uncommit(g));
    case 'tlumach:finish':
      return withGame(finish(g));
    case 'tlumach:lobby':
      return toLobby(r);
    default:
      return r;
  }
}

/** What the table is looking at; a change of it is a new step. */
const scene = (r: AliasRoom): string => (r.game ? [r.no, r.game.phase, r.game.round, r.game.pos, speaker(r.game)].join('|') : `${r.no}|lobby`);
const stepped = (prev: AliasRoom, next: AliasRoom): AliasRoom => (next === prev || scene(prev) === scene(next) ? next : { ...next, step: prev.step + 1 });

export const aliasRules: GameRules<AliasRoom> = {
  lastWins: ['tlumach:name', 'tlumach:settings', 'tlumach:teams', 'tlumach:mix', 'tlumach:turn'],
  apply(r, i, c) {
    const next = applyIntent(r, i, c);
    return next === r ? r : stepped(r, follow(next, c));
  },
  tick: (r, c) => stepped(r, follow(r, c)),
  // The words of a running turn come one after another: the phones see them gathered.
  quiet: (r) => r.game?.phase === 'turn',
  nameOf,
  plays: (r, pid, roster) => !!r.game?.squads?.some((s) => s.some((m) => Number(m.name) === roster.indexOf(pid))),
};

/* ─────────────────────────── Validation (snapshots, saved sessions) ─────────────────────────── */

export function parseAliasRoom(raw: unknown): AliasRoom | null {
  if (!isObj(raw) || own(raw, 'g') !== ROOM_TAG || own(raw, 'v') !== 1) return null;
  const gameRaw = own(raw, 'game');
  const game = gameRaw ? readGame(gameRaw) : null;
  if (gameRaw && !game) return null;
  const teams = readTeams(own(raw, 'teams')) ?? [];
  return {
    g: ROOM_TAG,
    v: 1,
    no: int(own(raw, 'no'), 0, 1_000_000, 0),
    step: int(own(raw, 'step'), 0, 1e9, 0),
    settings: own(raw, 'settings') ? parseSettings(own(raw, 'settings')) : null,
    names: parseNames(own(raw, 'names')),
    teams,
    squads: game ? [] : (readSquads(own(raw, 'squads'), teams.length) ?? teams.map(() => [])),
    game,
    from: int(own(raw, 'from'), -1, 1e9, -1),
    ends: int(own(raw, 'ends'), 0, Number.MAX_SAFE_INTEGER, 0),
  };
}

/* ─────────────────────────── One phone's view ─────────────────────────── */

export interface Person {
  /** Index in the room's list of members. */
  i: number;
  /** Null: removed from the room. */
  pid: Pid | null;
  name: string;
}

export interface AliasView {
  phase: RoomPhase;
  no: number;
  step: number;
  from: number;
  settings: AliasSettings | null;
  teams: string[];
  /** Everybody by team, in the lobby and in the game. */
  squads: Person[][];
  /** The team of this phone, or −1 (they came in the middle of a turn). */
  myTeam: number;
  /** The table's game with the people's names. The word on screen and the words of the hat are not in it. */
  table: Game | null;
  /** Whoever explains now or has just explained. */
  speaker: Person | null;
  /** This phone explains. */
  mine: boolean;
  /** Too few people for this many teams: no turn can start. */
  short: boolean;
  ends: number;
}

/** What nobody but the explainer may read: the word on screen, and what is in the hat. */
export function masked(g: Game): Game {
  const said = new Set((g.turn?.words ?? []).filter((w) => w.m === 'ok' || w.o === 'ok').map((w) => w.w));
  const hide = (w: string) => (said.has(w) ? w : `#${g.hat!.words.indexOf(w)}`);
  const open = g.phase === 'review';
  return {
    ...g,
    hat: g.hat && { ...g.hat, words: g.hat.words.map(hide), left: g.hat.left.map(hide) },
    turn: g.turn && {
      ...g.turn,
      cur: '',
      words: g.hat ? g.turn.words.map((w) => ({ ...w, w: hide(w.w) })) : g.turn.words,
      last: g.turn.last && { ...g.turn.last, w: open ? g.turn.last.w : '' },
    },
    // Only the scores of the last list are looked at, for the race.
    back: g.back && { ...g.back, hat: null, turn: null },
  };
}

export function viewFor(r: AliasRoom, me: Pid, members: readonly Pid[], roster: readonly Pid[]): AliasView {
  const g = r.game;
  const person = (i: number): Person => ({ i, pid: members.find((p) => p === roster[i]) ?? null, name: nameOf(r, roster[i] ?? '', roster) });
  const squads = (g ? g.squads!.map((s) => s.map((m) => Number(m.name))) : r.squads).map((s) => s.map(person));
  const by = speaker(g);
  const mine = roster.indexOf(me);
  const table = g && masked(g);
  return {
    phase: g?.phase ?? 'lobby',
    no: r.no,
    step: r.step,
    from: r.from,
    settings: r.settings,
    teams: g?.teams ?? r.teams,
    squads,
    myTeam: squads.findIndex((s) => s.some((p) => p.i === mine)),
    table: table && { ...table, squads: table.squads!.map((s, k) => s.map((m, j) => ({ ...m, name: squads[k]![j]!.name }))) },
    speaker: by >= 0 ? person(by) : null,
    mine: by >= 0 && by === mine,
    short: g ? squads.some((s) => s.filter((p) => p.pid).length < MIN_SQUAD) : squads.some((s) => s.length < MIN_SQUAD),
    ends: r.ends,
  };
}
