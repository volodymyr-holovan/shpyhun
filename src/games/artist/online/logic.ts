/**
 * «Зайвий художник» online: the pure room state and its transitions (docs/concepts/15-online-all.md §3).
 * The host applies intents with `artistRules`; every phone shows what `viewFor` lets it.
 *
 * The game is the engine's own. Its players are indexes into the room's append-only list of members, and a
 * line is a string (`packLine`), so the largest drawing fits one message. The state goes to every phone, so
 * that any of them can take the room over: the word and who the odd one is are hidden by the view.
 *
 * `step` grows with every change of scene. What a player does carries the step it was done at and is
 * dropped when that has passed, so a double tap or a late resend never acts on the next scene.
 */
import { int, isObj, own } from '../../../core/state/data';
import { cleanLine } from '../../../core/logic/text';
import { keptNames, parseNames, renamed, ROSTER_MAX, rosterOf } from '../../../core/net/people';
import type { GameCtx, GameRules, Intent, Pid } from '../../../core/net/types';
import { t } from '../../../core/i18n';
import {
  addLine,
  backToTalk,
  callVote,
  drawerNow,
  EMPTY_HISTORY,
  LAPS,
  linesInAll,
  MAX_PLAYERS,
  maxOdd,
  MIN_PLAYERS,
  openAnswer,
  recordCheck,
  startDrawing,
  takeBack,
  type Game,
  type History,
  type Line,
  finish,
  mayFinish,
} from '../logic/engine';
import { MAX_POINTS, SIDE, type Points } from '../../../core/logic/line';
import { parseGameOf, parseHistory } from '../logic/persist';

export const ONLINE_MIN = MIN_PLAYERS;
export const ONLINE_MAX = MAX_PLAYERS;

/** The rules' version is in the tag: change it when a room of the last release could not be played on. */
export const ROOM_TAG = 'artist-2';
/** A room of ours; one of another version of the app; a room of another game. */
export function roomKind(raw: unknown): 'ours' | 'other-version' | 'other-game' {
  const g = isObj(raw) ? own(raw, 'g') : undefined;
  if (g === ROOM_TAG) return 'ours';
  return typeof g === 'string' && /^artist(-|$)/.test(g) ? 'other-version' : 'other-game';
}

/* ─────────────────────────── A line on the wire ─────────────────────────── */

const DIGITS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const PACKED = /^[A-Za-z0-9_-]*$/;
/** Two characters a coordinate. */
const POINT = 4;
/** Characters the whole drawing may take, so that the room fits one message (`MAX_BODY_BYTES`). */
const DRAWING_MAX = 12_000;

/** Points a line of this game may keep: 83 in the longest one, which is still finer than a finger. */
export const pointsIn = (g: Game<Line>): number => Math.min(MAX_POINTS, Math.floor(DRAWING_MAX / linesInAll(g) / POINT));

export const packLine = (p: Points): string => p.map((v) => DIGITS[v >> 6]! + DIGITS[v & 63]!).join('');

const unpacked = new Map<string, Points | null>();
/** The points of a packed line, the same array every time, or null when it is damaged. */
export function unpackLine(s: string): Points | null {
  let p = unpacked.get(s);
  if (p !== undefined) return p;
  p = null;
  if (s.length % POINT === 0 && s.length <= MAX_POINTS * POINT && PACKED.test(s)) {
    const out: number[] = [];
    for (let i = 0; i < s.length; i += 2) out.push(DIGITS.indexOf(s[i]!) * 64 + DIGITS.indexOf(s[i + 1]!));
    if (out.every((v) => v <= SIDE)) p = out;
  }
  if (unpacked.size > 200) unpacked.clear();
  unpacked.set(s, p);
  return p;
}

const lineFrom = (raw: unknown): string | null => (typeof raw === 'string' && unpackLine(raw) ? raw : null);

/* ─────────────────────────── The room ─────────────────────────── */

export interface ArtistSettings {
  /** 0 = by the number of players. */
  odd: number;
  laps: number;
  /** Two of the chosen themes and how many more there are; none = any. */
  themes: string[];
  more: number;
}

export interface Vote {
  /** 1: among those who tied. */
  k: 0 | 1;
  /** The seats that can be named. */
  cand: number[];
  /** While it is open: the seat each seat has named (−1 = none yet). */
  b: number[] | null;
  /** Counted: votes for each of `cand`. */
  n: number[] | null;
}

type PackedGame = Game<string>;

export interface ArtistRoom {
  g: typeof ROOM_TAG;
  v: 1;
  /** Deals in this room so far. */
  no: number;
  step: number;
  settings: ArtistSettings | null;
  /** By index in the room's member list; '' = none typed. */
  names: string[];
  /** `players` are indexes in the member list; `opens` says who has looked at their card. */
  game: PackedGame | null;
  /** In the engine's phase «vote»: the ballot, then its count; null once the answers are being opened. */
  vote: Vote | null;
  history: History;
}

export const EMPTY_ROOM: ArtistRoom = { g: ROOM_TAG, v: 1, no: 0, step: 0, settings: null, names: [], game: null, vote: null, history: EMPTY_HISTORY };

export type RoomPhase = 'lobby' | 'deal' | 'draw' | 'talk' | 'ballot' | 'tally' | 'answers' | 'end';

export function phaseOf(r: ArtistRoom): RoomPhase {
  if (!r.game) return 'lobby';
  if (r.game.phase !== 'vote') return r.game.phase;
  return r.vote ? (r.vote.b ? 'ballot' : 'tally') : 'answers';
}

/** The name shown for a member: the typed one, or «Гравець N» by join order. */
export function nameOf(r: ArtistRoom, pid: Pid, roster: readonly Pid[]): string {
  const i = roster.indexOf(pid);
  return r.names[i] || t('artist.online.player', { n: Math.max(0, i) + 1 });
}

/** The seat of a device in the round, or −1. */
export const seatOf = (r: ArtistRoom, pid: Pid, roster: readonly Pid[]): number => r.game?.players.indexOf(String(roster.indexOf(pid))) ?? -1;

const pidAt = (g: PackedGame, seat: number, roster: readonly Pid[]): Pid | undefined => roster[Number(g.players[seat])];

type Room = Pick<GameCtx, 'members' | 'roster'>;
/** The player of a seat has not been removed from the room. */
const isHere = (g: PackedGame, seat: number, c: Room): boolean => c.members.includes(pidAt(g, seat, rosterOf(c)) ?? '');

/** The seats with the most votes; none when nobody voted. */
export function leaders(v: Vote): number[] {
  const most = Math.max(0, ...(v.n ?? []));
  return most > 0 ? v.cand.filter((_, i) => v.n![i] === most) : [];
}

/* ─────────────────────────── Host side: the rules ─────────────────────────── */

export function parseSettings(raw: unknown): ArtistSettings | null {
  if (!isObj(raw)) return null;
  const themes = own(raw, 'themes');
  return {
    odd: int(own(raw, 'odd'), 0, maxOdd(MAX_PLAYERS), 0),
    laps: int(own(raw, 'laps'), 0, LAPS.length, 0),
    themes: Array.isArray(themes) ? themes.slice(0, 2).map((x) => cleanLine(x, 40)).filter(Boolean) : [],
    more: int(own(raw, 'more'), 0, 99, 0),
  };
}

function applyDeal(r: ArtistRoom, d: Record<string, unknown>, c: GameCtx): ArtistRoom {
  if (r.game && r.game.phase !== 'end') return r;
  const game = readGame(own(d, 'game'));
  const history = parseHistory(own(d, 'history'));
  if (!game || !history || game.phase !== 'deal' || game.lines.length || game.opens.some((n) => n > 0) || game.checks.some((n) => n > 0)) return r;
  if (!game.players.every((_, seat) => isHere(game, seat, c))) return r;
  return { ...r, no: r.no + 1, names: keptNames(r.names, c), game, vote: null, history };
}

const toLobby = (r: ArtistRoom): ArtistRoom => (r.game ? { ...r, game: null, vote: null } : r);
const withGame = (r: ArtistRoom, game: PackedGame): ArtistRoom => (game === r.game ? r : { ...r, game });

function count(r: ArtistRoom, c: Room): ArtistRoom {
  const { game: g, vote: v } = r;
  if (!g || !v?.b) return r;
  const named = v.b.filter((_, seat) => isHere(g, seat, c));
  return { ...r, vote: { ...v, b: null, n: v.cand.map((seat) => named.filter((x) => x === seat).length) } };
}

const openBallot = (r: ArtistRoom, k: 0 | 1, cand: number[]): ArtistRoom => ({ ...r, vote: { k, cand, b: r.game!.players.map(() => -1), n: null } });

/** What goes on by itself: everybody has looked, everybody has voted, or somebody was removed from the room. */
function follow(r: ArtistRoom, c: Room): ArtistRoom {
  let g = r.game;
  if (!g || g.phase === 'end') return r;
  const here = (seat: number) => isHere(g!, seat, c);
  if (!g.odd.some(here)) {
    // Nobody is left to be found. The drawing is shown with its answers; before the first line there is none.
    if (g.phase === 'deal') return toLobby(r);
    const blank = new Array<string>(linesInAll(g) - g.lines.length).fill('');
    return { ...r, vote: null, game: { ...g, lines: [...g.lines, ...blank], phase: 'end', shownOdd: true, shownWord: true } };
  }
  if (g.phase === 'deal' && g.players.every((_, seat) => g!.opens[seat]! > 0 || !here(seat))) g = startDrawing(g);
  for (let seat = drawerNow(g); seat !== null && !here(seat); seat = drawerNow(g)) g = addLine(g, '');
  const next = withGame(r, g);
  return next.vote?.b?.every((x, seat) => x >= 0 || !here(seat)) ? count(next, c) : next;
}

function applyIntent(r: ArtistRoom, i: Intent, c: GameCtx): ArtistRoom {
  const d = isObj(i.data) ? i.data : {};
  const roster = rosterOf(c);
  const g = r.game;
  const seat = seatOf(r, i.pid, roster);
  switch (i.kind) {
    case 'artist:name': {
      const names = renamed(r.names, i.pid, own(d, 'name'), c, (p) => nameOf(r, p, roster));
      return names === r.names ? r : { ...r, names };
    }
    case 'artist:settings': {
      const settings = c.admin ? parseSettings(own(d, 'settings')) : null;
      return settings && JSON.stringify(settings) !== JSON.stringify(r.settings) ? { ...r, settings } : r;
    }
    case 'artist:check':
      // Another look at the own card counts whatever scene it is by now.
      if (!g || seat < 0) return r;
      if (g.phase === 'deal') return g.opens[seat]! > 0 ? withGame(r, { ...g, opens: g.opens.map((n, x) => (x === seat ? n + 1 : n)) }) : r;
      return withGame(r, recordCheck(g, seat));
    default:
      break;
  }
  if (own(d, 'step') !== r.step) return r;
  if (i.kind === 'artist:deal') return c.admin ? applyDeal(r, d, c) : r;
  if (!g) return r;

  // The players' own actions.
  switch (i.kind) {
    case 'artist:ready':
      return g.phase === 'deal' && seat >= 0 && !g.opens[seat] ? withGame(r, { ...g, opens: g.opens.map((n, x) => (x === seat ? 1 : n)) }) : r;
    case 'artist:line': {
      const line = lineFrom(own(d, 'line'));
      return line && line.length <= pointsIn(g) * POINT && seat >= 0 && seat === drawerNow(g) ? withGame(r, addLine(g, line)) : r;
    }
    case 'artist:vote': {
      const v = r.vote;
      const who = own(d, 'seat');
      if (!v?.b || seat < 0 || typeof who !== 'number' || who === seat || !v.cand.includes(who) || v.b[seat] === who) return r;
      return { ...r, vote: { ...v, b: v.b.map((x, s) => (s === seat ? who : x)) } };
    }
    default:
      break;
  }

  if (!c.admin) return r;
  switch (i.kind) {
    case 'artist:start':
      return withGame(r, startDrawing(g));
    case 'artist:skip':
      return withGame(r, addLine(g, ''));
    case 'artist:finish':
      return mayFinish(g) ? withGame(r, finish(g)) : r;
    case 'artist:back':
      return withGame(r, takeBack(g));
    case 'artist:ballot': {
      // From the talk everybody can be named, after a tie only those who tied.
      if (g.phase === 'talk') return openBallot({ ...r, game: callVote(g) }, 0, g.players.flatMap((_, s) => (isHere(g, s, c) ? [s] : [])));
      const tied = r.vote?.n ? leaders(r.vote) : [];
      return r.vote?.n && r.vote.k === 0 && tied.length !== 1 ? openBallot(r, tied.length ? 1 : 0, tied.length ? tied : r.vote.cand) : r;
    }
    case 'artist:count':
      return count(r, c);
    case 'artist:talk':
      return r.vote ? withGame({ ...r, vote: null }, backToTalk(g)) : r;
    case 'artist:odd':
      return r.vote?.n ? withGame({ ...r, vote: null }, openAnswer(g, 'odd')) : r;
    case 'artist:word':
      return g.phase === 'vote' && !r.vote ? withGame(r, openAnswer(g, 'word')) : r;
    case 'artist:lobby':
      return toLobby(r);
    default:
      return r;
  }
}

/** What the table is looking at; a change of it is a new step. */
const scene = (r: ArtistRoom): string => [r.no, phaseOf(r), r.game?.lines.length ?? '', r.vote?.k ?? ''].join('|');
const stepped = (prev: ArtistRoom, next: ArtistRoom): ArtistRoom => (next === prev || scene(prev) === scene(next) ? next : { ...next, step: prev.step + 1 });

export const artistRules: GameRules<ArtistRoom> = {
  lastWins: ['artist:name', 'artist:settings', 'artist:ready', 'artist:vote'],
  apply(r, i, c) {
    const next = applyIntent(r, i, c);
    return next === r ? r : stepped(r, follow(next, c));
  },
  tick: (r, c) => stepped(r, follow(r, c)),
  nameOf,
  plays: (r, pid, roster) => seatOf(r, pid, roster) >= 0,
};

/* ─────────────────────────── Validation (snapshots, saved sessions) ─────────────────────────── */

const SEAT = /^\d{1,2}$/;

/** The age of a drawing says nothing here: the room has a clock of its own. */
function readGame(raw: unknown): PackedGame | null {
  const g = isObj(raw) ? parseGameOf(raw, Number(own(raw, 'createdAt')), lineFrom) : null;
  return g && g.players.every((p) => SEAT.test(p) && Number(p) < ROSTER_MAX) ? g : null;
}

const isInt = (x: unknown, min: number, max: number): x is number => typeof x === 'number' && Number.isInteger(x) && x >= min && x <= max;
const isList = (raw: unknown, length: number, min: number, max: number): raw is number[] => Array.isArray(raw) && raw.length === length && raw.every((x) => isInt(x, min, max));

function readVote(raw: unknown, n: number): Vote | null {
  if (!isObj(raw)) return null;
  const cand = own(raw, 'cand');
  const b = own(raw, 'b');
  const counts = own(raw, 'n');
  if (!Array.isArray(cand) || !cand.length || !isList(cand, cand.length, 0, n - 1) || new Set(cand).size !== cand.length) return null;
  const k = own(raw, 'k') === 1 ? 1 : 0;
  if (isList(b, n, -1, n - 1)) return { k, cand: cand.slice(), b: b.slice(), n: null };
  return isList(counts, cand.length, 0, MAX_PLAYERS) ? { k, cand: cand.slice(), b: null, n: counts.slice() } : null;
}

export function parseArtistRoom(raw: unknown): ArtistRoom | null {
  if (!isObj(raw) || own(raw, 'g') !== ROOM_TAG || own(raw, 'v') !== 1) return null;
  const gameRaw = own(raw, 'game');
  const game = gameRaw ? readGame(gameRaw) : null;
  if (gameRaw && !game) return null;
  const voteRaw = own(raw, 'vote');
  const vote = game?.phase === 'vote' && voteRaw ? readVote(voteRaw, game.players.length) : null;
  if (game?.phase === 'vote' && voteRaw && !vote) return null;
  return {
    g: ROOM_TAG,
    v: 1,
    no: int(own(raw, 'no'), 0, 1_000_000, 0),
    step: int(own(raw, 'step'), 0, 1e9, 0),
    settings: parseSettings(own(raw, 'settings')),
    names: parseNames(own(raw, 'names')),
    game,
    vote,
    history: parseHistory(own(raw, 'history')) ?? EMPTY_HISTORY,
  };
}

/* ─────────────────────────── One phone's view ─────────────────────────── */

export interface ArtistView {
  phase: RoomPhase;
  no: number;
  step: number;
  settings: ArtistSettings | null;
  /** −1: not in this round (it began before they came). */
  mySeat: number;
  /** The table's game with the players' names; the odd ones and the word are in it only once they are open. */
  table: Game | null;
  /** How many odd ones there are: everybody knows that. */
  odds: number;
  /** This phone's own card. */
  card: { odd: boolean; word: string } | null;
  /** By seat: the device, or null when it was removed from the room; whether it has seen its card. */
  seats: { pid: Pid | null; ready: boolean }[];
  /** Whose turn it is, or null. */
  drawer: number | null;
  ballot: { k: 0 | 1; cand: number[]; /** By seat. */ voted: boolean[]; /** The seat this phone has named, or −1. */ mine: number } | null;
  tally: { k: 0 | 1; cand: number[]; n: number[]; leaders: number[] } | null;
}

export function viewFor(r: ArtistRoom, me: Pid, members: readonly Pid[], roster: readonly Pid[]): ArtistView {
  const g = r.game;
  const v = r.vote;
  const mySeat = seatOf(r, me, roster);
  const phase = phaseOf(r);
  const odd = !!g && (g.shownOdd || phase === 'end');
  const word = !!g && (g.shownWord || phase === 'end');
  return {
    phase,
    no: r.no,
    step: r.step,
    settings: r.settings,
    mySeat,
    table: g && {
      ...g,
      players: g.players.map((_, seat) => nameOf(r, pidAt(g, seat, roster) ?? '', roster)),
      lines: g.lines.map((l) => unpackLine(l) ?? []),
      odd: odd ? g.odd : [],
      word: word ? g.word : '',
      at: 0,
    },
    odds: g?.odd.length ?? 0,
    card: g && mySeat >= 0 ? { odd: g.odd.includes(mySeat), word: g.odd.includes(mySeat) ? '' : g.word } : null,
    seats: g?.players.map((_, seat) => ({ pid: members.find((p) => p === pidAt(g, seat, roster)) ?? null, ready: g.opens[seat]! > 0 })) ?? [],
    drawer: g ? drawerNow(g) : null,
    ballot: v?.b ? { k: v.k, cand: v.cand, voted: v.b.map((x) => x >= 0), mine: mySeat >= 0 ? v.b[mySeat]! : -1 } : null,
    tally: v?.n ? { k: v.k, cand: v.cand, n: v.n, leaders: leaders(v) } : null,
  };
}

/** The view with this phone's own line already on the sheet: nobody waits for the network to see what they drew. */
export function withLine(v: ArtistView, line: Points): ArtistView {
  if (!v.table || v.drawer === null) return v;
  const table = addLine(v.table, line);
  return { ...v, table, drawer: drawerNow(table) ?? null, phase: table.phase === 'talk' ? 'talk' : 'draw' };
}
