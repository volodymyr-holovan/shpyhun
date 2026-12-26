/**
 * «Бункер» online: the pure room state and its transitions (docs/concepts/09-bunker.md §3). The host
 * applies intents with `bunkerRules`; every phone derives what it may show with `viewFor`.
 *
 * Trust, as in online Spy (§3.1): the whole room, every dossier and both threats included, goes to
 * every member's device, so any phone can take over as host. Secrecy on screen comes from
 * `viewFor`: the view holds a masked copy of the game (hidden traits, unshown features and threats
 * are blank) plus this phone's own dossier. Secret ballots appear only as counts after the close.
 *
 * Compact on the wire (§3.6): players are indexes into the room's append-only member list
 * (`GameCtx.roster`), ballots and readiness are by seat, history is a string of short keys per game.
 *
 * `step` grows with every change of scene. Game intents carry the step they were made at and are
 * dropped when it has passed, so a double tap or a late resend never acts on the next screen.
 */
import { cleanLine, dedupeKey } from '../../../core/logic/text';
import { int, isObj, oneOf, own } from '../../../core/state/data';
import type { GameCtx, GameRules, Intent, Pid } from '../../../core/net/types';
import { NAME_MAX } from '../../../core/state/roster';
import { t } from '../../../core/i18n';
import type { U32Source } from '../../../core/logic/random';
import {
  afterExclusion,
  backToTalk,
  committed,
  countBallots,
  drawLot,
  endTurn,
  exclude,
  exclusionsLeft,
  finaleNext,
  finaleScene,
  finaleSteps,
  finishNow,
  inSeats,
  isPublic,
  leader,
  leave,
  nextRound,
  openVote,
  recordTally,
  recount,
  reveal,
  revealedThisRound,
  revealsDue,
  revote,
  settle,
  startCircle,
  startDeal,
  startGame,
  takeThreat,
  undoExclude,
  voters,
  zeroBallots,
  type BunkerGame,
  type Phase,
} from '../logic/engine';
import { deal, type BodyFormat, type Pool } from '../logic/deal';
import { DISCUSSION_OPTIONS, parseGame, parseHistory, pushHistory, SPEECH_OPTIONS, type BunkerHistory, type PlanSetting } from '../logic/persist';
import { defaultPlan, MAX_PLAYERS, MIN_PLAYERS } from '../logic/rules';

export const ONLINE_MIN = MIN_PLAYERS;
export const ONLINE_MAX = MAX_PLAYERS;
/** Cap of the members list in the protocol: no player index is larger. */
const ROSTER_MAX = 100;
/** The modules line in the lobby and the briefing; the built-ins come first, so 16+ is never cut. */
export const MODULES_MAX = 120;
const MINUTE = 60_000;
const TIMER_MAX = 60 * MINUTE;

export interface BunkerOnlineSettings {
  plan: PlanSetting;
  /** «Таємне» (the default): only counts are ever shown. «Відкрите»: live, with who voted for whom. */
  vote: 'secret' | 'open';
  /** Seconds, 0 = off. */
  speech: number;
  discussion: number;
  /** «Базовий, 16+». */
  modules: string;
}

/** A shared timer in room time: running until `ends`, or paused with `left`. */
export interface RoomTimer {
  total: number;
  left: number;
  ends: number | null;
}

/**
 * The game tag of a room: a Bunker code typed into another game ends with 'wrong-game'. It names the
 * rules too, because every phone runs them: version 1.5.0 knows only 'bunker' (another vote, another
 * finale), so its phones and these never sit in one room. Change it whenever a room of the last
 * release could not be played on.
 */
export const ROOM_TAG = 'bunker-2';
/** A room of ours; one of another version of the app; a room of another game. */
export function roomKind(raw: unknown): 'ours' | 'other-version' | 'other-game' {
  const g = isObj(raw) ? own(raw, 'g') : undefined;
  if (g === ROOM_TAG) return 'ours';
  return typeof g === 'string' && /^bunker(-|$)/.test(g) ? 'other-version' : 'other-game';
}

export interface BunkerRoom {
  g: typeof ROOM_TAG;
  v: 1;
  /** Deals in this room so far. */
  no: number;
  step: number;
  settings: BunkerOnlineSettings | null;
  /** By index in the room's member list; '' = none typed. */
  names: string[];
  /** Seat → index in the room's member list. */
  seats: number[];
  game: BunkerGame | null;
  /** Seats that have looked at their dossier. */
  ready: number[];
  /** While a vote is open: the target seat per voter seat (−1 = none). Reduced to `game.vote.tally` on close. */
  ballots: number[] | null;
  timer: RoomTimer | null;
  /** The defence in a tie: −1 = the tied list, then the index of the tied player who speaks. */
  def: number;
  /** What was left of the discussion when the vote opened, for the way back to it (−1: no clock). */
  talk: number;
  history: BunkerHistory;
}

export const EMPTY_ROOM: BunkerRoom = {
  g: ROOM_TAG,
  v: 1,
  no: 0,
  step: 0,
  settings: null,
  names: [],
  seats: [],
  game: null,
  ready: [],
  ballots: null,
  timer: null,
  def: -1,
  talk: -1,
  history: { games: [] },
};

export type RoomPhase = 'lobby' | Phase;

export const phaseOf = (r: BunkerRoom): RoomPhase => r.game?.phase ?? 'lobby';

const rosterOf = (c: { roster?: Pid[]; members: Pid[] }): readonly Pid[] => c.roster ?? c.members;

/** The name shown for a member: the typed one, or «Гравець N» by join order. */
export function nameOf(r: BunkerRoom, pid: Pid, roster: readonly Pid[]): string {
  const i = roster.indexOf(pid);
  return r.names[i] || t('bunker.online.player', { n: Math.max(0, i) + 1 });
}

/** The seat of a device in the game in progress, or −1. */
export const seatOf = (r: BunkerRoom, pid: Pid, roster: readonly Pid[]): number => (r.game ? r.seats.indexOf(roster.indexOf(pid)) : -1);

/* ─────────────────────────── Admin side: the deal and the lot ─────────────────────────── */

export interface DealData {
  seats: Pid[];
  game: BunkerGame;
  history: BunkerHistory;
}

/** Runs on the admin's phone with its own modules and the room's history; all texts are frozen. Throws DealError. */
export function createDeal(i: { settings: BunkerOnlineSettings; seats: Pid[]; room: BunkerRoom; pool: Pool; body: BodyFormat; rng?: U32Source }): DealData {
  const n = i.seats.length;
  const kind = i.settings.plan === 'auto' ? defaultPlan(n) : i.settings.plan;
  const res = deal({ n, kind, pool: i.pool, body: i.body, recent: i.room.history.games, rng: i.rng });
  return { seats: i.seats, game: res.game, history: pushHistory(i.room.history, res.keys) };
}

/* ─────────────────────────── Host side: the rules ─────────────────────────── */

export function parseSettings(raw: unknown): BunkerOnlineSettings | null {
  if (!isObj(raw)) return null;
  return {
    plan: oneOf(own(raw, 'plan'), ['auto', 'quick', 'full'] as const, 'auto'),
    vote: oneOf(own(raw, 'vote'), ['secret', 'open'] as const, 'secret'),
    speech: oneOf(own(raw, 'speech'), SPEECH_OPTIONS, 0),
    discussion: oneOf(own(raw, 'discussion'), DISCUSSION_OPTIONS, 0),
    modules: cleanLine(own(raw, 'modules'), MODULES_MAX),
  };
}

const voteOpen = (g: BunkerGame | null): boolean => !!g && g.phase === 'vote' && !!g.vote && g.vote.tally === null;

/** The speaker has shown their card: round 1 opens it by itself, later rounds with the reveal. */
const spoken = (g: BunkerGame): boolean => g.round === 1 || revealedThisRound(g, g.turn) || revealsDue(g, g.turn) === 0;

const startTimer = (seconds: number, now: number): RoomTimer | null => (seconds > 0 ? { total: seconds * 1000, left: seconds * 1000, ends: now + seconds * 1000 } : null);

export const timerLeft = (tm: RoomTimer, now: number): number => Math.max(0, Math.min(tm.ends === null ? tm.left : tm.ends - now, TIMER_MAX));

/** What scene the table is at; a change of it starts a new step (and its timer). */
function scene(r: BunkerRoom): string {
  const g = r.game;
  if (!g) return 'lobby';
  const v = g.vote;
  return [r.no, g.phase, g.round, g.phase === 'turn' ? g.turn : '', v ? `${v.k}/${v.cand.join('.')}/${v.tally ? 1 : 0}/${v.tie?.join('.') ?? ''}/${committed(g)}` : '', r.def, g.finale?.step ?? ''].join('|');
}

/** Follow-ups of a change of game: ballots fit the vote, the step grows, the scene's timer starts. */
function settleRoom(prev: BunkerRoom, next: BunkerRoom, now: number): BunkerRoom {
  if (next === prev) return prev;
  let r = next;
  const g = r.game;
  if (voteOpen(g)) {
    if (!r.ballots || r.ballots.length !== g!.n) r = { ...r, ballots: new Array<number>(g!.n).fill(-1) };
  } else if (r.ballots) r = { ...r, ballots: null };
  if (g?.phase !== 'tie' && r.def !== -1) r = { ...r, def: -1 };
  if (scene(r) === scene(prev)) return r;
  const speech = r.settings?.speech ?? 0;
  const was = prev.game?.phase;
  let timer: RoomTimer | null = null;
  let talk = -1;
  if (g?.phase === 'turn' && g.round === 1) timer = startTimer(speech, now);
  else if (g?.phase === 'discussion') {
    timer = startTimer(r.settings?.discussion ?? 0, now);
    // Back from a vote: the clock goes on from where the vote stopped it.
    if (timer && prev.talk >= 0 && (was === 'vote' || was === 'tie')) timer = { ...timer, left: prev.talk, ends: now + prev.talk };
  } else if (g?.phase === 'vote' || g?.phase === 'tie' || (g?.phase === 'excluded' && !committed(g))) {
    talk = was === 'discussion' ? (prev.timer ? timerLeft(prev.timer, now) : -1) : prev.talk;
  }
  if (g?.phase === 'tie' && r.def >= 0 && r.def < (g.vote?.tie?.length ?? 0)) timer = startTimer(speech, now);
  return { ...r, step: r.step + 1, timer, talk };
}

const withGame = (r: BunkerRoom, game: BunkerGame): BunkerRoom => (game === r.game ? r : { ...r, game });

/** Seated players who are no longer members (kicked): out as `left`, with the offline effects (§2.13, §3.4). */
function dropGone(r: BunkerRoom, c: Pick<GameCtx, 'members' | 'roster'>): BunkerRoom {
  // Before round 1 nobody can go out yet: they drop out as soon as it starts.
  if (!r.game || r.game.phase === 'briefing' || r.game.phase === 'deal' || r.game.phase === 'finale') return r;
  const roster = rosterOf(c);
  let next = r;
  r.seats.forEach((at, seat) => {
    const g = next.game!;
    const pid = roster[at];
    if (g.out[seat]?.why === 'left' || (pid !== undefined && c.members.includes(pid))) return;
    const wasOut = g.out[seat] !== null;
    const game = leave(g, seat);
    if (game === g) return;
    // Someone already out only stops voting: their ballot goes. Anyone else leaving restarts an open vote.
    const ballots = !next.ballots ? null : wasOut ? next.ballots.map((b, i) => (i === seat ? -1 : b)) : new Array<number>(g.n).fill(-1);
    next = { ...next, game, ballots };
  });
  return next;
}

const isHere = (r: BunkerRoom, seat: number, c: Pick<GameCtx, 'members' | 'roster'>): boolean => c.members.includes(rosterOf(c)[r.seats[seat]!] ?? '');

/** Everyone here has looked: round 1 starts by itself (a removed player does not hold it up). */
function startIfReady(r: BunkerRoom, c: Pick<GameCtx, 'members' | 'roster'>): BunkerRoom {
  if (r.game?.phase !== 'deal') return r;
  return r.seats.every((_, seat) => r.ready.includes(seat) || !isHere(r, seat, c)) ? withGame(r, startGame(r.game)) : r;
}

/** The admin's «Далі» in each phase. */
function advance(r: BunkerRoom): BunkerRoom {
  const g = r.game!;
  switch (g.phase) {
    case 'briefing':
      return withGame(r, startDeal(g));
    case 'deal':
      return withGame(r, startGame(g));
    case 'roundStart':
      return withGame(r, startCircle(g));
    case 'turn':
      return spoken(g) ? withGame(r, endTurn(g)) : r;
    case 'discussion':
      return withGame(r, exclusionsLeft(g) === 0 ? nextRound(g) : openVote(g));
    case 'tie':
      if (g.vote!.k !== 0) return r;
      // «Захист», each tied player in turn, then the re-vote among them.
      return r.def + 1 < (g.vote!.tie?.length ?? 0) ? { ...r, def: r.def + 1 } : withGame({ ...r, def: -1 }, revote(g));
    case 'excluded':
      return withGame(r, afterExclusion(g));
    case 'finale':
      return withGame(r, finaleNext(g));
    case 'vote':
      return r;
  }
}

function setName(r: BunkerRoom, pid: Pid, raw: unknown, c: GameCtx): BunkerRoom {
  const roster = rosterOf(c);
  const at = roster.indexOf(pid);
  if (at < 0 || at >= ROSTER_MAX) return r;
  const name = cleanLine(raw, NAME_MAX);
  let unique = name;
  if (name) {
    // Unique among members: «Олег», «Олег 2».
    const taken = new Set(c.members.filter((p) => p !== pid).map((p) => dedupeKey(nameOf(r, p, roster))));
    for (let k = 2; taken.has(dedupeKey(unique)); k++) unique = `${name.slice(0, NAME_MAX - 3)} ${k}`;
  }
  if ((r.names[at] ?? '') === unique) return r;
  const names = Array.from({ length: Math.max(r.names.length, at + 1) }, (_, i) => (i === at ? unique : (r.names[i] ?? '')));
  return { ...r, names };
}

function applyDeal(r: BunkerRoom, d: Record<string, unknown>, c: GameCtx): BunkerRoom {
  const seats = own(d, 'seats');
  const roster = rosterOf(c);
  if (!Array.isArray(seats) || seats.length < ONLINE_MIN || seats.length > ONLINE_MAX || new Set(seats).size !== seats.length) return r;
  if (!seats.every((p) => typeof p === 'string' && c.members.includes(p))) return r;
  const game = parseGame(own(d, 'game'));
  const history = parseHistory(own(d, 'history'));
  if (!game || !history || game.n !== seats.length || game.phase !== 'briefing') return r;
  if (game.featShown !== 0 || game.out.some((o) => o !== null) || game.shown.some((row) => row.some((x) => x > 0))) return r;
  return {
    ...r,
    no: r.no + 1,
    // Names of people who left the room are dropped here, so they never pile up.
    names: r.names.map((x, i) => (c.members.includes(roster[i] ?? '') ? x : '')),
    seats: seats.map((p) => roster.indexOf(p as Pid)),
    game,
    ready: [],
    ballots: null,
    def: -1,
    talk: -1,
    history,
  };
}

function applyIntent(r: BunkerRoom, i: Intent, c: GameCtx): BunkerRoom {
  const d = isObj(i.data) ? i.data : {};
  const g = r.game;
  const idle = !g || g.phase === 'finale';
  switch (i.kind) {
    case 'bunker:name':
      return setName(r, i.pid, own(d, 'name'), c);
    case 'bunker:settings': {
      const s = c.admin && idle ? parseSettings(own(d, 'settings')) : null;
      return s ? { ...r, settings: s } : r;
    }
    case 'bunker:deal':
      return c.admin && idle && own(d, 'step') === r.step ? applyDeal(r, d, c) : r;
    default:
      break;
  }
  if (!g || own(d, 'step') !== r.step) return r;
  const seat = seatOf(r, i.pid, rosterOf(c));

  // The players' own actions.
  switch (i.kind) {
    case 'bunker:ready':
      return g.phase === 'deal' && seat >= 0 && !r.ready.includes(seat) ? { ...r, ready: [...r.ready, seat] } : r;
    case 'bunker:reveal': {
      const cats = own(d, 'cats');
      const game = seat >= 0 && Array.isArray(cats) ? reveal(g, seat, cats as number[]) : g;
      // The speech starts when the card opens.
      return game === g ? r : { ...r, game, timer: startTimer(r.settings?.speech ?? 0, c.now) };
    }
    case 'bunker:done':
      return g.phase === 'turn' && seat === g.turn && spoken(g) ? withGame(r, endTurn(g)) : r;
    case 'bunker:vote': {
      const target = own(d, 'seat');
      if (!voteOpen(g) || !r.ballots || seat < 0 || target === seat || !voters(g).includes(seat)) return r;
      if (typeof target !== 'number' || !g.vote!.cand.includes(target) || r.ballots[seat] === target) return r;
      return { ...r, ballots: r.ballots.map((b, x) => (x === seat ? target : b)) };
    }
    case 'bunker:took': {
      // A survivor speaks for themselves, on a threat nobody has taken yet; the admin writes down any answer.
      const at = finaleScene(g);
      const who = own(d, 'seat');
      if (at.k !== 'threat' || (typeof who !== 'number' && who !== null)) return r;
      const now = g.finale!.took[at.i]!;
      const mine = seat >= 0 && (who === seat ? now === null || now < 0 : who === null && now === seat);
      return c.admin || mine ? withGame(r, takeThreat(g, who)) : r;
    }
    default:
      break;
  }

  if (!c.admin) return r;
  switch (i.kind) {
    case 'bunker:next':
      return advance(r);
    case 'bunker:skip':
      return g.phase === 'turn' ? withGame(r, endTurn(g)) : r;
    case 'bunker:pause':
      return r.timer && r.timer.ends !== null ? { ...r, timer: { ...r.timer, left: timerLeft(r.timer, c.now), ends: null } } : r;
    case 'bunker:resume':
      return r.timer && r.timer.ends === null ? { ...r, timer: { ...r.timer, ends: c.now + r.timer.left } } : r;
    case 'bunker:minute': {
      if (!r.timer || g.phase !== 'discussion') return r;
      const left = Math.min(TIMER_MAX, timerLeft(r.timer, c.now) + MINUTE);
      return { ...r, timer: { total: Math.max(r.timer.total, left), left, ends: r.timer.ends === null ? null : c.now + left } };
    }
    case 'bunker:vote-close': {
      if (!voteOpen(g) || !r.ballots) return r;
      return withGame(r, recordTally(g, countBallots(g, r.ballots.flatMap((target, voter) => (target >= 0 ? [[voter, target] as const] : [])))));
    }
    case 'bunker:recount':
      return zeroBallots(g.vote) ? withGame(r, recount(g)) : r;
    case 'bunker:lot': {
      // Drawn on the admin's phone; the host only checks it and records it (no randomness here).
      // Nothing is asked after it: the lot has decided, as in the game on one phone.
      const pick = own(d, 'seat');
      return typeof pick === 'number' ? withGame(r, exclude(drawLot(g, pick), pick)) : r;
    }
    case 'bunker:exclude': {
      const pick = own(d, 'seat');
      if (typeof pick !== 'number') return r;
      // The counted leader, the lot, or (nobody voted) the admin's own pick.
      const ok = g.phase === 'tie' || (g.phase === 'vote' && (leader(g.vote) === pick || zeroBallots(g.vote)));
      return ok ? withGame(r, exclude(g, pick)) : r;
    }
    case 'bunker:undo':
      return withGame(r, undoExclude(g));
    case 'bunker:open':
      return withGame(r, settle(g));
    case 'bunker:back':
      return withGame(r, backToTalk(g));
    case 'bunker:finale':
      return withGame(r, finishNow(g));
    case 'bunker:lobby':
      // «До кімнати»: before the first round, or once the finale is reached.
      return g.phase === 'briefing' || g.phase === 'deal' || g.phase === 'finale' ? { ...r, game: null, seats: [], ready: [], ballots: null, timer: null, def: -1, talk: -1 } : r;
    default:
      return r;
  }
}

export const bunkerRules: GameRules<BunkerRoom> = {
  apply(r, i, c) {
    const next = applyIntent(r, i, c);
    return next === r ? r : settleRoom(r, startIfReady(next, c), c.now);
  },
  tick: (r, c) => settleRoom(r, dropGone(startIfReady(r, c), c), c.now),
  nameOf,
};

/* ─────────────────────────── Validation (snapshots, saved sessions) ─────────────────────────── */

const isInt = (x: unknown, min: number, max: number): x is number => typeof x === 'number' && Number.isInteger(x) && x >= min && x <= max;

export function parseBunkerRoom(raw: unknown): BunkerRoom | null {
  if (!isObj(raw) || own(raw, 'g') !== ROOM_TAG || own(raw, 'v') !== 1) return null;
  const gameRaw = own(raw, 'game');
  const game = gameRaw === null || gameRaw === undefined ? null : parseGame(gameRaw);
  if (gameRaw && !game) return null;
  const n = game?.n ?? 0;
  const seats = own(raw, 'seats');
  if (!Array.isArray(seats) || seats.length !== n || !seats.every((x) => isInt(x, 0, ROSTER_MAX - 1)) || new Set(seats).size !== n) return null;
  const names = own(raw, 'names');
  const ready = own(raw, 'ready');
  const b = own(raw, 'ballots');
  const open = voteOpen(game);
  if (open && !(Array.isArray(b) && b.length === n && b.every((x) => isInt(x, -1, n - 1)))) return null;
  const tm = own(raw, 'timer');
  let timer: RoomTimer | null = null;
  if (isObj(tm) && isInt(own(tm, 'total'), 1, TIMER_MAX)) {
    const ends = own(tm, 'ends');
    timer = { total: own(tm, 'total') as number, left: int(own(tm, 'left'), 0, TIMER_MAX, 0), ends: typeof ends === 'number' && Number.isFinite(ends) ? ends : null };
  }
  return {
    g: ROOM_TAG,
    v: 1,
    no: int(own(raw, 'no'), 0, 1_000_000, 0),
    step: int(own(raw, 'step'), 0, 1e9, 0),
    settings: parseSettings(own(raw, 'settings')),
    names: Array.isArray(names) ? names.slice(0, ROSTER_MAX).map((x) => cleanLine(x, NAME_MAX)) : [],
    seats: seats as number[],
    game,
    ready: Array.isArray(ready) ? [...new Set(ready.filter((x): x is number => isInt(x, 0, n - 1)))] : [],
    ballots: open ? (b as number[]).slice() : null,
    timer,
    def: game?.phase === 'tie' ? int(own(raw, 'def'), -1, n, -1) : -1,
    talk: game?.vote ? int(own(raw, 'talk'), -1, TIMER_MAX, -1) : -1,
    history: parseHistory(own(raw, 'history')) ?? EMPTY_ROOM.history,
  };
}

/* ─────────────────────────── One phone's view ─────────────────────────── */

export interface SeatView {
  seat: number;
  pid: Pid | null;
  ready: boolean;
  voted: boolean;
}

export interface BunkerView {
  phase: RoomPhase;
  no: number;
  step: number;
  settings: BunkerOnlineSettings | null;
  /** −1: not in this game (a late joiner). */
  mySeat: number;
  /** The table's public record: hidden traits, unshown features and threats are ''; `sex` is empty. */
  game: BunkerGame | null;
  /** Typed names by seat ('' = none). */
  names: string[];
  seats: SeatView[];
  /** This phone's own dossier (from the deal on). Never another seat's. */
  mine: string[] | null;
  /** The speaker's card is open. */
  spoken: boolean;
  timer: { total: number; left: number; running: boolean } | null;
  def: number;
  vote: {
    open: boolean;
    /** This phone's own ballot. */
    mine: number | null;
    voted: number;
    total: number;
    /** Open ballot only, while the vote runs: voter seats per candidate (aligned with `game.vote.cand`). */
    by: number[][] | null;
  } | null;
  /** The player who goes out: named, or with the dossier already open. */
  excluded: { seat: number; open: boolean } | null;
}

/** One masked copy per game value: the view is rebuilt four times a second, the screens compare by identity. */
const masked = new WeakMap<BunkerGame, BunkerGame>();
const maskedOf = (g: BunkerGame): BunkerGame => {
  let m = masked.get(g);
  if (!m) masked.set(g, (m = maskGame(g)));
  return m;
};

/** The game with everything blanked that the table has not seen. */
export function maskGame(g: BunkerGame): BunkerGame {
  const step = g.finale?.step ?? -1;
  const ins = inSeats(g);
  const over = g.finale !== null && step >= finaleSteps(g) - 1;
  // The finale opens one survivor per step (steps 1…), then the threats, then everything.
  const opened = (seat: number) => over || g.out[seat] !== null || (step > 0 && ins.indexOf(seat) < step);
  return {
    ...g,
    sex: [],
    feat: g.feat.map((x, i) => (i < g.featShown ? x : '')),
    threat: g.threat.map((x, j) => (step > ins.length + j ? x : '')),
    d: g.d.map((row, seat) => row.map((x, c) => (opened(seat) || isPublic(g, seat, c) ? x : ''))),
  };
}

export function viewFor(r: BunkerRoom, me: Pid, roster: readonly Pid[], now: number): BunkerView {
  const g = r.game;
  const mySeat = seatOf(r, me, roster);
  const open = voteOpen(g) && r.ballots !== null;
  const pending = g?.phase === 'excluded' ? (g.vote?.pending ?? null) : null;
  const canVote = g ? voters(g) : [];
  return {
    phase: phaseOf(r),
    no: r.no,
    step: r.step,
    settings: r.settings,
    mySeat,
    game: g ? maskedOf(g) : null,
    names: r.seats.map((i) => r.names[i] ?? ''),
    seats: r.seats.map((i, seat) => ({ seat, pid: roster[i] ?? null, ready: r.ready.includes(seat), voted: open && r.ballots![seat]! >= 0 })),
    mine: g && mySeat >= 0 && g.phase !== 'briefing' ? g.d[mySeat]!.slice() : null,
    spoken: g?.phase === 'turn' && spoken(g),
    timer: r.timer ? { total: r.timer.total, left: timerLeft(r.timer, now), running: r.timer.ends !== null } : null,
    def: r.def,
    vote: open
      ? {
          open: true,
          mine: mySeat >= 0 && r.ballots![mySeat]! >= 0 ? r.ballots![mySeat]! : null,
          voted: canVote.filter((s) => r.ballots![s]! >= 0).length,
          total: canVote.length,
          by: r.settings?.vote === 'open' ? g!.vote!.cand.map((c) => canVote.filter((s) => r.ballots![s] === c)) : null,
        }
      : g?.vote
        ? { open: false, mine: null, voted: 0, total: canVote.length, by: null }
        : null,
    excluded: pending ? { seat: pending.seat, open: committed(g!) } : null,
  };
}
