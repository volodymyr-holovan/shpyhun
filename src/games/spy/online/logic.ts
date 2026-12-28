/**
 * «Шпигун» online: the pure room state and its transitions (docs/concepts/07-online.md §8.2).
 * The host applies intents with `spyRules`; every phone derives what it may show with `viewFor`.
 *
 * What is replicated, and why: the whole `SpyRoom`, including the location and who the spies are,
 * goes to every member's device. The owner's trust model (§1 rule 4) accepts this so that any device
 * can take over as host without a server. Secrecy on screen comes from `viewFor`: a phone's view
 * holds only its own card; the location and the spies appear in the view only at the reveal; votes
 * stay hidden in the view until the vote closes. Nothing else of another player is ever shown.
 */
import { cleanLine, dedupeKey } from '../../../core/logic/text';
import type { GameCtx, GameRules, Intent, Pid } from '../../../core/net/types';
import {
  addMinute,
  autoSpies,
  autoTimerMinutes,
  cardFor,
  clampSpies,
  createGame,
  isSpy,
  pauseTimer,
  recordCheck,
  resumeTimer,
  reveal,
  startRound,
  TABLE_LIST,
  timeLeft,
  type Card,
  type Game,
  type History,
  type Mode,
  type Rules,
} from '../logic/engine';
import { sortWords, type PoolItem } from '../logic/pool';
import { parseGame, parseHistory } from '../state/store';
import { bool, int, isObj, oneOf, own, strArr } from '../../../core/state/data';
import { compareText, t } from '../../../core/i18n';
import type { U32Source } from '../../../core/logic/random';

/** Online limits (§4.3): the write budget per relay and a vote grid that fits 320 px. */
export const ONLINE_MIN = 3;
export const ONLINE_MAX = 16;
const NAME_MAX = 24;
const PID_RE = /^[0-9a-f]{64}$/;
/**
 * What this app can play in a room, said together with the name. 2: «Схоже слово» (docs/concepts/15-online-all.md
 * §2). Apps up to 1.7.0 say nothing, and they would tell the spy who they are.
 */
export const SPY_ONLINE_V = 2;

export interface SpySettings {
  mode: Mode;
  /** 0 = automatic by group size. */
  spies: number;
  /** Seconds; −1 = automatic by group size; 0 = no timer. */
  timer: number;
  /** Module names, for the lobby. */
  modules: string[];
  rules: Rules;
  /** The spy may name the location once (ends the round). */
  allowGuess: boolean;
}

export interface Vote {
  open: boolean;
  /** Voter → suspect. Replicated to everyone; shown only after closing. */
  ballots: Record<Pid, Pid>;
}

export interface Guess {
  by: Pid;
  text: string;
  ok: boolean;
}

export interface SpyRoom {
  v: 1;
  settings: SpySettings | null;
  /** Display names chosen by the players (optional). */
  names: Record<Pid, string>;
  /** `SPY_ONLINE_V` of every phone that has said it. Optional: a host up to 1.7.0 drops it. */
  apps?: Record<Pid, number>;
  round: number;
  /** Who is dealt in this round, in seating order (index = seat in `game.players`). */
  seats: Pid[];
  game: Game | null;
  /** Seated players who have looked at their card. */
  ready: Pid[];
  vote: Vote | null;
  guess: Guess | null;
  /** Fairness across rounds of this room (offline history is never touched). */
  history: History;
}

export type SpyPhase = 'lobby' | 'deal' | 'round' | 'vote' | 'results' | 'reveal';

export const EMPTY_ROOM: SpyRoom = {
  v: 1,
  settings: null,
  names: {},
  round: 0,
  seats: [],
  game: null,
  ready: [],
  vote: null,
  guess: null,
  history: { recent: [], spyRounds: [], lastStarter: null },
};

export function phaseOf(r: SpyRoom): SpyPhase {
  const g = r.game;
  if (!g) return 'lobby';
  if (g.phase === 'reveal') return 'reveal';
  if (g.phase === 'deal' || g.phase === 'ready') return 'deal';
  if (r.vote) return r.vote.open ? 'vote' : 'results';
  return 'round';
}

/** The name shown for a member: chosen, or «Гравець N» by join order. */
export function nameOf(r: SpyRoom, pid: Pid, members: readonly Pid[]): string {
  return r.names[pid] ?? t('core.people.seat', { n: Math.max(0, members.indexOf(pid)) + 1 });
}

/* ───────────────────────────── Admin side: the deal ───────────────────────────── */

export interface DealInput {
  settings: SpySettings;
  seats: Pid[];
  room: SpyRoom;
  members: readonly Pid[];
  /** The admin's active location pool (from the offline library). */
  pool: readonly PoolItem[];
  /** The pairs of «Схоже слово». */
  pairs?: readonly (readonly [string, string])[];
  moduleName: (id: string) => string;
  /** Room time. */
  now: number;
  rng?: U32Source;
}

/**
 * Runs on the admin's device, exactly as offline: the offline engine deals with the admin's own
 * library and the room's history. The list is always frozen into the game (other devices do not
 * have the admin's library); «Схоже слово» has none.
 */
export function createDeal(i: DealInput): { game: Game; history: History } {
  const names = i.seats.map((p) => nameOf(i.room, p, i.members));
  const n = names.length;
  const timerSec = i.settings.timer === -1 ? autoTimerMinutes(i.settings.mode, n) * 60 : i.settings.timer;
  const { game, history } = createGame(
    {
      mode: i.settings.mode,
      players: names,
      spyCount: i.settings.spies === 0 ? autoSpies(n) : clampSpies(i.settings.spies, n),
      pool: i.pool,
      pairs: i.pairs,
      moduleName: i.moduleName,
      // The same table list as offline: enough to hide in, and small in a snapshot.
      rules: { ...i.settings.rules, listSize: TABLE_LIST },
      timerMs: timerSec * 1000,
    },
    i.room.history,
    i.now,
    i.rng,
  );
  return { game: { ...game, list: game.near === null ? (game.list ?? sortWords(i.pool.map((p) => p.text))) : null }, history };
}

/* ───────────────────────────── Host side: the rules ───────────────────────────── */

const isPid = (x: unknown): x is Pid => typeof x === 'string' && PID_RE.test(x);

function parseSettings(raw: unknown): SpySettings | null {
  if (!isObj(raw)) return null;
  const rules = own(raw, 'rules');
  const r = isObj(rules) ? rules : {};
  const timer = own(raw, 'timer');
  return {
    mode: oneOf(own(raw, 'mode'), ['words', 'questions', 'near'] as const, 'words'),
    spies: int(own(raw, 'spies'), 0, ONLINE_MAX, 0),
    timer: timer === -1 ? -1 : int(timer, 0, 3600, 0),
    modules: strArr(own(raw, 'modules'), 50).map((m) => cleanLine(m, 60)).filter(Boolean),
    rules: {
      spyKnowsTheme: bool(own(r, 'spyKnowsTheme'), false),
      spiesKnowEachOther: bool(own(r, 'spiesKnowEachOther'), false),
      allowRecheck: bool(own(r, 'allowRecheck'), true),
      listSize: oneOf(own(r, 'listSize'), [0, 20, 30] as const, 0),
    },
    allowGuess: bool(own(raw, 'allowGuess'), true),
  };
}

/** Phones whose app has not said that it can play «Схоже слово». */
export const cannotNear = (r: SpyRoom, pids: readonly Pid[]): Pid[] => pids.filter((p) => (r.apps?.[p] ?? 0) < SPY_ONLINE_V);

function seatOf(r: SpyRoom, pid: Pid): number {
  return r.seats.indexOf(pid);
}

/** Seated players who are still members (kicked ones drop out of "everyone"). */
function activeSeats(r: SpyRoom, members: readonly Pid[]): Pid[] {
  return r.seats.filter((p) => members.includes(p));
}

function closeIfAllVoted(r: SpyRoom, members: readonly Pid[]): SpyRoom {
  if (!r.vote?.open) return r;
  const voters = activeSeats(r, members);
  return voters.every((p) => r.vote!.ballots[p] !== undefined) ? { ...r, vote: { ...r.vote, open: false } } : r;
}

function startIfAllReady(r: SpyRoom, members: readonly Pid[], now: number): SpyRoom {
  if (phaseOf(r) !== 'deal') return r;
  const need = activeSeats(r, members);
  return need.every((p) => r.ready.includes(p)) ? start(r, now) : r;
}

function start(r: SpyRoom, now: number): SpyRoom {
  const g = r.game!;
  return { ...r, game: startRound({ ...g, phase: 'ready' }, now) };
}

function endRound(r: SpyRoom, now: number): SpyRoom {
  const g = r.game!;
  const next = g.phase === 'round' || g.phase === 'ready' ? reveal(g, now) : { ...g, phase: 'reveal' as const, timerEndsAt: null };
  return { ...r, game: next, vote: r.vote ? { ...r.vote, open: false } : null };
}

function applyIntent(r: SpyRoom, i: Intent, c: GameCtx): SpyRoom {
  const d = isObj(i.data) ? i.data : {};
  const phase = phaseOf(r);
  const seat = seatOf(r, i.pid);
  const g = r.game;
  switch (i.kind) {
    case 'spy:name': {
      const name = cleanLine(own(d, 'name'), NAME_MAX);
      const apps = { ...r.apps, [i.pid]: int(own(d, 'v'), 0, 1000, 0) };
      if (!name) {
        const { [i.pid]: _, ...rest } = r.names;
        return { ...r, apps, names: rest };
      }
      // Unique among members: «Олег», «Олег 2».
      const taken = new Set(c.members.filter((p) => p !== i.pid).map((p) => dedupeKey(nameOf(r, p, c.members))));
      let unique = name;
      for (let k = 2; taken.has(dedupeKey(unique)); k++) unique = `${name.slice(0, NAME_MAX - 3)} ${k}`;
      return { ...r, apps, names: { ...r.names, [i.pid]: unique } };
    }
    case 'spy:settings': {
      if (!c.admin || (phase !== 'lobby' && phase !== 'reveal')) return r;
      const s = parseSettings(own(d, 'settings'));
      return s ? { ...r, settings: s } : r;
    }
    case 'spy:deal': {
      if (!c.admin || (phase !== 'lobby' && phase !== 'reveal')) return r;
      const seats = own(d, 'seats');
      if (!Array.isArray(seats) || !seats.every(isPid) || new Set(seats).size !== seats.length) return r;
      if (seats.length < ONLINE_MIN || seats.length > ONLINE_MAX || !seats.every((p) => c.members.includes(p))) return r;
      const game = parseGame(own(d, 'game'), c.now);
      const history = parseHistory(own(d, 'history'));
      if (!game || !history || game.players.length !== seats.length || game.phase !== 'deal') return r;
      if (game.near === null ? !game.list : cannotNear(r, seats as Pid[]).length > 0) return r;
      return { ...r, seats: seats as Pid[], game, history, ready: [], vote: null, guess: null, round: r.round + 1 };
    }
    case 'spy:ready': {
      // Said in the last round by a phone that was cut off: this card has not been looked at.
      if (int(own(d, 'round'), 0, Number.MAX_SAFE_INTEGER, r.round) !== r.round) return r;
      if (phase !== 'deal' || seat < 0 || r.ready.includes(i.pid)) return r;
      return startIfAllReady({ ...r, ready: [...r.ready, i.pid] }, c.members, c.now);
    }
    case 'spy:start':
      return c.admin && phase === 'deal' ? start(r, c.now) : r;
    case 'spy:check':
      if (seat < 0 || !g) return r;
      // In the deal a look counts once «Сховати» has said that this player is ready.
      if (phase === 'deal' && r.ready.includes(i.pid)) return { ...r, game: { ...recordCheck({ ...g, phase: 'round' }, seat), phase: g.phase } };
      return phase === 'round' || phase === 'vote' || phase === 'results' ? { ...r, game: recordCheck(g, seat) } : r;
    case 'spy:pause':
      return c.admin && phase === 'round' ? { ...r, game: pauseTimer(g!, c.now) } : r;
    case 'spy:resume':
      return c.admin && phase === 'round' ? { ...r, game: resumeTimer(g!, c.now) } : r;
    case 'spy:minute':
      return c.admin && phase === 'round' ? { ...r, game: addMinute(g!, c.now) } : r;
    case 'spy:vote-open':
      // Also from the tally: after a tie the table votes again.
      return c.admin && (phase === 'round' || phase === 'results') ? { ...r, game: pauseTimer(g!, c.now), vote: { open: true, ballots: {} } } : r;
    case 'spy:vote': {
      const target = own(d, 'target');
      if (phase !== 'vote' || seat < 0 || !isPid(target) || target === i.pid || seatOf(r, target) < 0) return r;
      return closeIfAllVoted({ ...r, vote: { ...r.vote!, ballots: { ...r.vote!.ballots, [i.pid]: target } } }, c.members);
    }
    case 'spy:vote-close':
      return c.admin && phase === 'vote' ? { ...r, vote: { ...r.vote!, open: false } } : r;
    case 'spy:continue':
      // After the tally the table plays on: the timer resumes.
      return c.admin && phase === 'results' ? { ...r, vote: null, game: resumeTimer(g!, c.now) } : r;
    case 'spy:guess': {
      if ((phase !== 'round' && phase !== 'vote' && phase !== 'results') || seat < 0 || !isSpy(g!, seat)) return r;
      if (!r.settings?.allowGuess || r.guess || g!.near !== null) return r;
      const text = cleanLine(own(d, 'text'), 200);
      const key = dedupeKey(text);
      const listed = (g!.list ?? []).find((x) => dedupeKey(x) === key);
      if (!listed) return r;
      return endRound({ ...r, guess: { by: i.pid, text: listed, ok: key === dedupeKey(g!.location) } }, c.now);
    }
    case 'spy:reveal':
      return c.admin && phase !== 'lobby' && phase !== 'reveal' ? endRound(r, c.now) : r;
    case 'spy:word':
      // «Схоже слово»: the names are open, the spy has said what the others had, now the word.
      return c.admin && phase === 'reveal' && g!.near !== null && !g!.shownPlace ? { ...r, game: { ...g!, shownPlace: true } } : r;
    case 'spy:lobby':
      // «До кімнати»: the finished round is put away, so the admin can change the game and the people.
      return c.admin && phase === 'reveal' ? { ...r, game: null, seats: [], ready: [], vote: null, guess: null } : r;
    default:
      return r;
  }
}

/** The player of `from` goes on as `to`: every place of the state that holds the key (concept 07 §18.2). */
function moveSeat(r: SpyRoom, from: Pid, to: Pid): SpyRoom {
  const sw = (p: Pid): Pid => (p === from ? to : p);
  // A name the new device had as a newcomer gives way to the seat's.
  const names = Object.fromEntries(Object.entries(r.names).filter(([p]) => p !== to || !(from in r.names)).map(([p, n]) => [sw(p), n]));
  // What the old device could do says nothing about the new one.
  const { [from]: _, ...apps } = r.apps ?? {};
  return {
    ...r,
    names,
    ...(r.apps ? { apps } : {}),
    seats: r.seats.map(sw),
    ready: r.ready.map(sw),
    vote: r.vote && { ...r.vote, ballots: Object.fromEntries(Object.entries(r.vote.ballots).map(([p, v]) => [sw(p), sw(v)])) },
    guess: r.guess && { ...r.guess, by: sw(r.guess.by) },
  };
}

export const spyRules: GameRules<SpyRoom> = {
  lastWins: ['spy:name', 'spy:settings', 'spy:ready', 'spy:vote', ['spy:pause', 'spy:resume']],
  apply: (r, i, c) => applyIntent(r, i, c),
  tick(r, c) {
    // The timer ran out: the vote opens by itself (the table may still decide otherwise).
    const g = r.game;
    if (phaseOf(r) === 'round' && g && g.timerTotal > 0 && g.timerEndsAt !== null && timeLeft(g, c.now) === 0) {
      return { ...r, game: pauseTimer(g, c.now), vote: { open: true, ballots: {} } };
    }
    // A kicked or removed player no longer holds up the deal or the vote.
    return closeIfAllVoted(startIfAllReady(r, c.members, c.now), c.members);
  },
  nameOf: (r, pid, _roster, members) => nameOf(r, pid, members),
  moveSeat,
  plays: (r, pid) => !!r.game && r.seats.includes(pid),
};

/* ───────────────────────────── Validation (snapshots, saved sessions) ───────────────────────────── */

export function parseSpyRoom(raw: unknown, now: number): SpyRoom | null {
  if (!isObj(raw) || own(raw, 'v') !== 1) return null;
  const namesRaw = own(raw, 'names');
  const names: Record<Pid, string> = {};
  if (isObj(namesRaw)) for (const [k, v] of Object.entries(namesRaw).slice(0, 100)) if (isPid(k)) names[k] = cleanLine(v, NAME_MAX);
  const appsRaw = own(raw, 'apps');
  const apps: Record<Pid, number> = {};
  if (isObj(appsRaw)) for (const [k, v] of Object.entries(appsRaw).slice(0, 100)) if (isPid(k)) apps[k] = int(v, 0, 1000, 0);
  const seats = strArr(own(raw, 'seats'), ONLINE_MAX).filter(isPid);
  const gameRaw = own(raw, 'game');
  const game = gameRaw === null || gameRaw === undefined ? null : parseGame(gameRaw, now);
  if (gameRaw && !game) return null;
  if (game && game.players.length !== seats.length) return null;
  const voteRaw = own(raw, 'vote');
  let vote: Vote | null = null;
  if (isObj(voteRaw)) {
    const b = own(voteRaw, 'ballots');
    const ballots: Record<Pid, Pid> = {};
    if (isObj(b)) for (const [k, v] of Object.entries(b)) if (seats.includes(k) && isPid(v) && seats.includes(v)) ballots[k] = v;
    vote = { open: bool(own(voteRaw, 'open'), false), ballots };
  }
  const guessRaw = own(raw, 'guess');
  const guess =
    isObj(guessRaw) && isPid(own(guessRaw, 'by'))
      ? { by: own(guessRaw, 'by') as Pid, text: cleanLine(own(guessRaw, 'text'), 200), ok: bool(own(guessRaw, 'ok'), false) }
      : null;
  return {
    v: 1,
    settings: parseSettings(own(raw, 'settings')),
    names,
    ...(isObj(appsRaw) ? { apps } : {}),
    round: int(own(raw, 'round'), 0, 1_000_000, 0),
    seats,
    game,
    ready: strArr(own(raw, 'ready'), ONLINE_MAX).filter((p) => seats.includes(p)),
    vote,
    guess,
    history: parseHistory(own(raw, 'history')) ?? EMPTY_ROOM.history,
  };
}

/* ───────────────────────────── One phone's view ───────────────────────────── */

export interface PlayerView {
  pid: Pid;
  name: string;
  seated: boolean;
  ready: boolean;
  /** Public re-check counter (§8.2). */
  checks: number;
  /** Has voted (who for stays hidden until the vote closes). */
  voted: boolean;
  me: boolean;
}

export interface SpyView {
  phase: SpyPhase;
  round: number;
  settings: SpySettings | null;
  /** The game on the table is «Схоже слово». */
  near: boolean;
  /** This phone is dealt in this round. */
  seated: boolean;
  /** This phone's own card, never another's. */
  card: Card | null;
  /** The spy may name the location now (only ever true on a spy's own phone). */
  canGuess: boolean;
  players: PlayerView[];
  starter: string | null;
  /** Room-time ms; null without a timer. */
  timer: { total: number; left: number; running: boolean } | null;
  locations: string[];
  vote: {
    open: boolean;
    mine: Pid | null;
    voted: number;
    total: number;
    /** Only after the vote closed: votes per player, most first. */
    tally: { pid: Pid; name: string; votes: number }[] | null;
    /** Seated players without a ballot (offline, or did not vote). */
    missing: number;
  } | null;
  guess: { by: string; text: string; ok: boolean } | null;
  /** Only in the reveal phase. In «Схоже слово» the names come first: `location` is null until the admin opens the word. */
  reveal: { location: string | null; spies: string[]; spyPids: Pid[]; theme: string; near: string | null } | null;
}

export function viewFor(r: SpyRoom, me: Pid, members: readonly Pid[], now: number): SpyView {
  const phase = phaseOf(r);
  const g = r.game;
  const seat = seatOf(r, me);
  const seated = !!g && seat >= 0;
  const inRound = phase === 'round' || phase === 'vote' || phase === 'results';
  const card = seated && phase !== 'lobby' ? cardFor(g!, seat) : null;
  const visible = [...new Set([...members, ...r.seats])];
  const players: PlayerView[] = visible.map((p) => ({
    pid: p,
    name: nameOf(r, p, members),
    seated: seatOf(r, p) >= 0 && !!g,
    ready: r.ready.includes(p),
    checks: g && seatOf(r, p) >= 0 ? g.checks[seatOf(r, p)] ?? 0 : 0,
    voted: !!r.vote && r.vote.ballots[p] !== undefined,
    me: p === me,
  }));
  let vote: SpyView['vote'] = null;
  if (r.vote) {
    const voters = activeSeats(r, members);
    const ballots = Object.entries(r.vote.ballots);
    let tally: { pid: Pid; name: string; votes: number }[] | null = null;
    if (!r.vote.open) {
      const counts = new Map<Pid, number>();
      for (const [, target] of ballots) counts.set(target, (counts.get(target) ?? 0) + 1);
      tally = [...counts].map(([pid, votes]) => ({ pid, name: nameOf(r, pid, members), votes })).sort((a, b) => b.votes - a.votes || compareText(a.name, b.name));
    }
    vote = {
      open: r.vote.open,
      mine: r.vote.ballots[me] ?? null,
      voted: voters.filter((p) => r.vote!.ballots[p] !== undefined).length,
      total: voters.length,
      tally,
      missing: voters.filter((p) => r.vote!.ballots[p] === undefined).length,
    };
  }
  return {
    phase,
    round: r.round,
    settings: r.settings,
    near: !!g && g.near !== null,
    seated,
    card,
    canGuess: seated && inRound && !!r.settings?.allowGuess && !r.guess && g!.near === null && isSpy(g!, seat),
    players,
    starter: g && phase !== 'lobby' && phase !== 'deal' ? g.players[g.starter] ?? null : null,
    timer: g && g.timerTotal > 0 ? { total: g.timerTotal, left: timeLeft(g, now), running: g.timerEndsAt !== null && g.phase === 'round' } : null,
    locations: g?.list ?? [],
    vote,
    guess: r.guess ? { by: nameOf(r, r.guess.by, members), text: r.guess.text, ok: r.guess.ok } : null,
    reveal:
      g && phase === 'reveal'
        ? {
            location: g.near === null || g.shownPlace ? g.location : null,
            spies: g.spies.map((s) => g.players[s]!),
            spyPids: g.spies.map((s) => r.seats[s]!),
            theme: g.moduleName,
            near: g.shownPlace ? g.near : null,
          }
        : null,
  };
}
