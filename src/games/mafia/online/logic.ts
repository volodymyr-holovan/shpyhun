/**
 * «Мафія» online: the pure room state, its transitions on the host, and what each phone may show
 * (concept docs/concepts/10-mafia-online.md, stages M0–M1).
 *
 * The truth is the offline engine's `MafiaGame` (logic/engine.ts), unchanged: the host applies every
 * step with the engine's functions and publishes a public projection (`MafiaPublic`) from it.
 *
 * Secrecy, stage M1 (the PLAIN SLICE ADAPTER, concept §15–§16): the private part (`MafiaSecret`)
 * still travels inside the replicated room as plain data, as in online Spy (friendly trust,
 * internal builds only). Screens never read it: they read the public view (`viewFor`) and their
 * own slice (`MafiaSlice`), which the plain adapter computes locally with `sliceFor`. Stage M3 (the
 * vault) strips `secret` from the wire and delivers the same slices sealed per seat
 * (`NetStore.slice`), so the screens do not change.
 */
import { cleanLine, dedupeKey } from '../../../core/logic/text';
import type { GameCtx, GameRules, Intent, Pid } from '../../../core/net/types';
import { bool, int, isObj, oneOf, own, strArr } from '../../../core/state/data';
import { cryptoU32, type U32Source } from '../../../core/logic/random';
import { t } from '../../../core/i18n';
import {
  advanceVote,
  alive,
  applyDawn,
  createGame,
  dayNumber,
  DEFAULT_RULES,
  eliminateByVote,
  finishIfWon,
  isAlive,
  kamikazePick,
  removePlayer,
  seatOf,
  setCount,
  shooter,
  startDay,
  startFirst,
  startNight,
  startVote,
  voteOutcome,
  type MafiaGame,
  type Rules,
  type Winner,
} from '../logic/engine';
import { isMafia, OPTIONAL_ROLES, ROLE_IDS, type RoleId } from '../logic/roles';
import { lineup, type Lineup } from '../logic/setup';
import { parseGame } from '../state/store';

/** The online game's own version (concept §2.4.10): every member must run the same rules. */
export const MAFIA_ONLINE_V = 1;
/** The table online (concept §3, `07` §4.3): the write budget per relay and a grid that fits 320 px. */
export const ONLINE_MIN = 5;
export const ONLINE_MAX = 16;
const NAME_MAX = 24;
/** Room members ever (kicked ones stay in `room.members`): a bound for the aligned arrays. */
const ROSTER_MAX = 100;

/** How long the automatic steps last (room time, ms). */
export const TIMES = {
  /** The morning paper (the night's dead) before last words or the day. */
  news: 8_000,
  /** The vote's result, then the night («Пауза» stops it). */
  verdict: 10_000,
  lastWord: 30_000,
  defence: 30_000,
  /** The Kamikaze's pick; then he takes nobody. */
  kamikaze: 60_000,
  /** Everyone online has voted: the vote closes after this. */
  voteGrace: 5_000,
  minute: 60_000,
} as const;

/* ───────────────────────────── Types ───────────────────────────── */

export type VoiceWhere = 'off' | 'all' | 'admin';
export const NIGHT_SECONDS = [45, 60, 90] as const;
export type NightSec = (typeof NIGHT_SECONDS)[number];

export interface MafiaOnlineSettings {
  /** 0 = recommended by table size. */
  mafia: number;
  /** Optional roles switched on (the lineup takes what fits the table). */
  roles: RoleId[];
  rules: Rules;
  nightSec: NightSec;
  /** The narrator (stage M4); «Вимкнено» until the device test decides the default (concept §8). */
  voice: VoiceWhere;
}

/** A phase of the online game. The engine's phases, with the morning split into its public steps. */
export type MPhase =
  | 'deal'
  /** Stage M1: a placeholder night with no forms; it ends at its deadline or on the admin's «Далі». */
  | 'night'
  /** The morning paper (report 'dawn') or the vote's result (report 'vote'). */
  | 'news'
  | 'kamikaze'
  | 'last'
  | 'day'
  | 'vote'
  | 'defence'
  | 'end';

export interface VotePublic {
  /** 1 = first vote, 2 = re-vote among the tied, 3 = «Чи залишають гру всі ці кандидати?» (yes/no). */
  round: 1 | 2 | 3;
  /** Who can be voted out (round 3: the candidates the question is about). */
  pool: number[];
  /** The Putana's client: shown, but cannot be voted out today. */
  alibi: number | null;
  /** Ballots cast so far (who and for whom stay secret until the vote closes). */
  cast: number;
}

/** Ballot codes in a closed vote. */
export const NOBODY = -1;
export const NO_BALLOT = -2;
export const OFFLINE = -3;
export const NOT_VOTING = -4;

/** A closed vote: every ballot is public, like raised hands (concept §4). */
export interface ClosedVote {
  round: 1 | 2 | 3;
  pool: number[];
  /**
   * Per seat: a target seat (round 3: 1 = yes, 0 = no), NOBODY (−1), NO_BALLOT (−2: online but did
   * not vote, counts as «Нікого»), OFFLINE (−3: left out of the base, «без голосу (офлайн)»),
   * NOT_VOTING (−4: out of the game).
   */
  ballots: number[];
}

export interface MafiaPublic {
  phase: MPhase;
  /** Phase counter: grows on every phase or speaker change. Game intents carry it; a stale one is a no-op. */
  step: number;
  /** The engine's night counter and the day number shown. */
  night: number;
  day: number;
  /** Room-time deadline of this step (null: none), and its full length (for the bar). */
  ends: number | null;
  dur: number;
  /** Paused: ms that were left (the deadline is frozen). */
  left: number | null;
  /** Living seats. */
  alive: number[];
  /** Per seat: the role code everyone may see (the dead's unless «Закрита гра»; everyone's at the end). */
  roles: (string | null)[];
  /** Seats out of the game, in the order they left. */
  out: number[];
  /** What 'news' reports: the night ('dawn') or the vote ('vote'). */
  report: 'dawn' | 'vote';
  /** That report's dead, in order (the Kamikaze's pick and cascades included). */
  dead: number[];
  /** Seats that have looked at their card (deal). */
  seen: number[];
  /** Nominees in nomination order (the nominator is never shown). */
  noms: number[];
  vote: VotePublic | null;
  /** The last closed vote of the game (shown with its result, the tie and at the end). */
  last: ClosedVote | null;
  /** Last word or defence: who speaks, in order, and the current index. */
  speakers: number[];
  speaker: number;
  /** A dead Kamikaze who is picking whom to take along (a public step, concept §5.7). */
  kamikaze: number | null;
  winner: Winner | null;
  /** The game was ended by the admin without a winner. */
  stopped: boolean;
  suicideWon: number | null;
}

/** HOLDERS ONLY in stage M3. In M1 (plain adapter) it travels with the room; screens never read it. */
export interface MafiaSecret {
  /** The engine's game; player names are stripped (seat numbers), the public part has the names. */
  game: MafiaGame;
  /** Night forms (stage M2): seat → [slot, a, b]. */
  forms: Record<number, [slot: number, a: number, b: number]>;
  /** Open ballots of the current vote: seat → target (round 3: 1 yes, 0 no). */
  ballots: Record<number, number>;
  /** Check history per seat (stage M2). */
  notes: Record<number, number[]>;
  /** Who nominated whom today: nominator seat → nominee seat (never public). */
  nomBy: Record<number, number>;
}

export interface MafiaRoom {
  v: 1;
  /** The game tag: a room of another game is refused (core/net/store `isGame`). */
  g: 'mafia';
  settings: MafiaOnlineSettings | null;
  /** Chosen names, aligned with `room.members` ('' = «Гравець N»). */
  names: string[];
  /** MAFIA_ONLINE_V per member, aligned likewise (0 = not reported yet). */
  vers: number[];
  /** Deals so far in this room. */
  round: number;
  /** Seat i ↔ room.members[seats[i]]. */
  seats: number[];
  /** This deal's id: a new one per deal. */
  gid: string | null;
  pub: MafiaPublic | null;
  secret?: MafiaSecret;
}

/**
 * One phone's private part (concept §11.2), the same shape the vault will seal per seat (M3).
 * Role codes: ROLE_CODE. Stage M1 fills `role`, `fam`, `shooter`, `partner`, `mine` and `notes`.
 */
export interface MafiaSlice {
  srev: number;
  seat: number;
  /** One-letter role code. */
  role: string;
  /** The family's other seats (mafia only); the Don's seat is written as −(seat + 1). */
  fam?: number[];
  /** Whose pick is the family's kill (mafia only; −1: nobody left). */
  shooter?: number;
  /** The commissar's sergeant, or the sergeant's commissar. */
  partner?: number;
  /** Night questions with the valid-seat masks (stage M2). */
  asks?: [kind: string, validMask: string][];
  /** The own choice echo: tonight's picks (M2); by day the own nomination; in a vote the own ballot. */
  mine?: number[];
  /** The family's suggestions (stage M2). */
  sugg?: number[];
  /** The night's result (stage M2). */
  res?: number;
  resSeat?: number;
  notes: number[];
}

/* ───────────────────────────── Role codes ───────────────────────────── */

export const ROLE_CODE: Readonly<Record<RoleId, string>> = {
  civilian: 'c',
  mafia: 'm',
  don: 'd',
  doctor: 'h',
  commissar: 'k',
  courtesan: 'p',
  maniac: 'x',
  suicide: 's',
  cupid: 'a',
  bodyguard: 'b',
  kamikaze: 'z',
  sergeant: 'g',
  journalist: 'j',
};
const CODE_ROLE = new Map(Object.entries(ROLE_CODE).map(([r, c]) => [c, r as RoleId]));
export function roleOfCode(c: string | null | undefined): RoleId | null {
  return c ? (CODE_ROLE.get(c) ?? null) : null;
}

/* ───────────────────────────── Defaults and helpers ───────────────────────────── */

export const EMPTY_ROOM: MafiaRoom = { v: 1, g: 'mafia', settings: null, names: [], vers: [], round: 0, seats: [], gid: null, pub: null };

export type MafiaRoomPhase = 'lobby' | MPhase;

export function phaseOf(r: MafiaRoom): MafiaRoomPhase {
  return r.pub ? r.pub.phase : 'lobby';
}

/** The name of a member by its index in `room.members`: chosen, or «Гравець N». */
export function nameAt(r: MafiaRoom, idx: number): string {
  return r.names[idx] || t('mafia.online.player', { n: idx + 1 });
}

/** The ids every transition needs: the roster (index ↔ pid) and the members not kicked. */
interface Ctx {
  admin: boolean;
  now: number;
  members: readonly Pid[];
  roster: readonly Pid[];
  online: readonly Pid[];
  random: U32Source;
}

function fill(c: GameCtx | Omit<GameCtx, 'admin'>): Ctx {
  return {
    admin: 'admin' in c ? c.admin : false,
    now: c.now,
    members: c.members,
    roster: c.roster ?? c.members,
    online: c.online ?? c.members,
    random: c.random ?? cryptoU32,
  };
}

const pidOfSeat = (r: MafiaRoom, c: { roster: readonly Pid[] }, seat: number): Pid | undefined => c.roster[r.seats[seat] ?? -1];

/** A short id from the host's randomness (seeded in the simulator). */
function newGid(random: U32Source): string {
  return (random().toString(36) + random().toString(36)).slice(0, 12);
}

/** The engine's randomness, from the host's. */
function rngFrom(random: U32Source): U32Source {
  return () => random() >>> 0;
}

/* ───────────────────────────── Settings ───────────────────────────── */

export function parseRules(raw: unknown): Rules {
  const d = DEFAULT_RULES;
  if (!isObj(raw)) return d;
  return {
    firstNightKill: bool(own(raw, 'firstNightKill'), d.firstNightKill),
    closed: bool(own(raw, 'closed'), d.closed),
    lastWord: bool(own(raw, 'lastWord'), d.lastWord),
    raiseAll: bool(own(raw, 'raiseAll'), d.raiseAll),
    suicideEnds: bool(own(raw, 'suicideEnds'), d.suicideEnds),
    daySeconds: int(own(raw, 'daySeconds'), 0, 30 * 60, 0),
  };
}

export function parseSettings(raw: unknown): MafiaOnlineSettings | null {
  if (!isObj(raw)) return null;
  const roles = strArr(own(raw, 'roles'), 32).filter((r): r is RoleId => (OPTIONAL_ROLES as readonly string[]).includes(r));
  return {
    mafia: int(own(raw, 'mafia'), 0, ONLINE_MAX, 0),
    roles: [...new Set(roles)],
    rules: parseRules(own(raw, 'rules')),
    nightSec: oneOf(own(raw, 'nightSec'), NIGHT_SECONDS, 60),
    voice: oneOf(own(raw, 'voice'), ['off', 'all', 'admin'] as const, 'off'),
  };
}

/** The lineup for n players with these settings (the lobby shows it for the current member count). */
export function lineupFor(s: MafiaOnlineSettings, n: number): Lineup {
  return lineup(Math.max(ONLINE_MIN, Math.min(ONLINE_MAX, n)), new Set(s.roles), s.mafia);
}

/* ───────────────────────────── Public projection ───────────────────────────── */

function emptyPublic(): MafiaPublic {
  return {
    phase: 'deal',
    step: 0,
    night: 0,
    day: 1,
    ends: null,
    dur: 0,
    left: null,
    alive: [],
    roles: [],
    out: [],
    report: 'dawn',
    dead: [],
    seen: [],
    noms: [],
    vote: null,
    last: null,
    speakers: [],
    speaker: 0,
    kamikaze: null,
    winner: null,
    stopped: false,
    suicideWon: null,
  };
}

/** Recompute everything the public part takes from the engine's game. */
function project(pub: MafiaPublic, g: MafiaGame, end: boolean): MafiaPublic {
  const out = pub.out.slice();
  for (const s of [...g.dead, ...g.players.map((_, i) => i)]) if (!g.players[s]!.alive && !out.includes(s)) out.push(s);
  const closed = g.rules.closed && !end;
  return {
    ...pub,
    night: g.night,
    day: dayNumber(g),
    alive: alive(g),
    roles: g.players.map((p) => (end || (!p.alive && !closed) ? ROLE_CODE[p.role] : null)),
    out,
    winner: g.winner,
    suicideWon: g.suicideWon,
    kamikaze: g.kamikaze,
  };
}

/** The room with a new game state and the public part recomputed. */
function withGame(r: MafiaRoom, g: MafiaGame, patch: Partial<MafiaPublic> = {}, secret: Partial<MafiaSecret> = {}): MafiaRoom {
  const s = r.secret!;
  const pub = project({ ...r.pub!, ...patch }, g, (patch.phase ?? r.pub!.phase) === 'end');
  return { ...r, pub, secret: { ...s, ...secret, game: g } };
}

/** Enter a phase: a new step counter, its deadline, no pause. */
function enter(r: MafiaRoom, g: MafiaGame, phase: MPhase, now: number, dur: number | null, patch: Partial<MafiaPublic> = {}, secret: Partial<MafiaSecret> = {}): MafiaRoom {
  return withGame(r, g, { ...patch, phase, step: r.pub!.step + 1, ends: dur === null ? null : now + dur, dur: dur ?? 0, left: null }, secret);
}

/* ───────────────────────────── The flow ───────────────────────────── */

/** From the engine's state after a step: the end, the night or the day. */
function after(r: MafiaRoom, g: MafiaGame, now: number): MafiaRoom {
  if (g.phase === 'end') return enter(r, g, 'end', now, null, { vote: null, speakers: [], speaker: 0 });
  if (g.phase === 'night') return enter(r, g, 'night', now, r.settings!.nightSec * 1000, { vote: null, noms: [], dead: [], speakers: [], speaker: 0 }, { ballots: {}, nomBy: {}, forms: {} });
  if (g.phase === 'day') return enterDay(r, g, now);
  return enter(r, g, 'news', now, g.report === 'vote' ? TIMES.verdict : TIMES.news, { report: g.report, dead: g.dead.slice(), vote: null, speakers: [], speaker: 0 });
}

function enterDay(r: MafiaRoom, g: MafiaGame, now: number): MafiaRoom {
  const sec = g.rules.daySeconds;
  return enter(r, g, 'day', now, sec > 0 ? sec * 1000 : null, { noms: [], vote: null, dead: [], speakers: [], speaker: 0 }, { nomBy: {}, ballots: {} });
}

/** After the paper: the Kamikaze, last words, then the day (after a night) or the night (after a vote). */
function afterNews(r: MafiaRoom, g: MafiaGame, now: number): MafiaRoom {
  if (g.phase === 'end') return enter(r, g, 'end', now, null);
  if (g.kamikaze !== null) return enter(r, g, 'kamikaze', now, TIMES.kamikaze);
  return lastWords(r, g, now);
}

function lastWords(r: MafiaRoom, g: MafiaGame, now: number): MafiaRoom {
  const speakers = g.rules.lastWord ? g.dead.slice() : [];
  if (speakers.length) return enter(r, g, 'last', now, TIMES.lastWord, { speakers, speaker: 0 });
  return afterLast(r, g, now);
}

function afterLast(r: MafiaRoom, g: MafiaGame, now: number): MafiaRoom {
  if (g.phase === 'end') return enter(r, g, 'end', now, null);
  return after(r, g.report === 'vote' ? startNight(g) : startDay(g), now);
}

/** The day is over: the vote among the nominees, or nobody leaves today. */
function closeDay(r: MafiaRoom, g: MafiaGame, now: number): MafiaRoom {
  const noms = r.pub!.noms.filter((s) => isAlive(g, s));
  if (!noms.length) return after(r, { ...g, phase: 'morning', report: 'vote', dead: [], vote: null }, now);
  const v = startVote(g, noms);
  return enterVote(r, v, now, 1, noms);
}

function enterVote(r: MafiaRoom, g: MafiaGame, now: number, round: 1 | 2 | 3, pool: number[]): MafiaRoom {
  return enter(r, g, 'vote', now, null, { vote: { round, pool, alibi: g.alibi !== null && pool.includes(g.alibi) && round !== 3 ? g.alibi : null, cast: 0 }, speakers: [], speaker: 0 }, { ballots: {} });
}

/**
 * Close the vote: ballots become public; living players offline at close are left out of the base
 * (`vote.voters`, «без голосу (офлайн)»); the engine's counts, outcome and next step follow.
 */
function closeVote(r: MafiaRoom, c: Ctx): MafiaRoom {
  const pub = r.pub!;
  const s = r.secret!;
  const v = pub.vote!;
  let g = s.game;
  const ballots: number[] = g.players.map((_, seat) => {
    if (!isAlive(g, seat)) return NOT_VOTING;
    const b = s.ballots[seat];
    if (b !== undefined) return b;
    const pid = pidOfSeat(r, c, seat);
    return pid && c.online.includes(pid) ? NO_BALLOT : OFFLINE;
  });
  const voters = ballots.filter((b) => b !== NOT_VOTING && b !== OFFLINE).length;
  g = { ...g, vote: g.vote ? { ...g.vote, counts: {}, voters } : g.vote };
  if (v.round === 3) g = setCount(g, -1, ballots.filter((b) => b === 1).length);
  else for (const seat of v.pool) g = setCount(g, seat, ballots.filter((b) => b === seat).length);
  const last: ClosedVote = { round: v.round, pool: v.pool.slice(), ballots };
  const outcome = voteOutcome(g);
  const next = outcome.kind === 'out' ? eliminateByVote(g, outcome.seats) : advanceVote(g);
  const closed = { ...r, pub: { ...pub, last } };
  if (next.phase === 'vote' && next.vote) {
    if (next.vote.round === 2) return enter(closed, next, 'defence', c.now, TIMES.defence, { vote: null, speakers: next.vote.tied.slice(), speaker: 0 }, { ballots: {} });
    return enterVote(closed, next, c.now, 3, next.vote.tied.slice());
  }
  return after(closed, next, c.now);
}

/** The step's time is up, or the admin moved on («Далі», «Почати», «До голосування», «Ніч»). */
function advance(r: MafiaRoom, c: Ctx): MafiaRoom {
  const pub = r.pub!;
  const g = r.secret!.game;
  const now = c.now;
  switch (pub.phase) {
    case 'deal':
      return after(r, startFirst(g), now);
    case 'night':
      // Stage M1 placeholder: no forms yet, so the dawn resolves an empty night (nobody dies).
      return after(r, applyDawn(g), now);
    case 'news':
      return afterNews(r, g, now);
    case 'kamikaze':
      // No pick in time: he takes nobody.
      return lastWords(r, finishIfWon({ ...g, kamikaze: null }), now);
    case 'last':
      if (pub.speaker + 1 < pub.speakers.length) return enter(r, g, 'last', now, TIMES.lastWord, { speaker: pub.speaker + 1 });
      return afterLast(r, g, now);
    case 'day':
      return closeDay(r, g, now);
    case 'vote':
      return closeVote(r, c);
    case 'defence':
      if (pub.speaker + 1 < pub.speakers.length) return enter(r, g, 'defence', now, TIMES.defence, { speaker: pub.speaker + 1 });
      return enterVote(r, g, now, 2, g.vote?.tied.slice() ?? pub.speakers.slice());
    case 'end':
      return r;
  }
}

/** A player leaves the game for good (removed by the admin, or kicked from the room). */
function remove(r: MafiaRoom, seat: number, now: number): MafiaRoom {
  const s = r.secret!;
  const g0 = s.game;
  if (!isAlive(g0, seat) || g0.phase === 'end') return r;
  const g = removePlayer(g0, seat);
  const pub = r.pub!;
  const gone = (x: number) => !isAlive(g, x);
  const nomBy = Object.fromEntries(Object.entries(s.nomBy).filter(([k, v]) => !gone(Number(k)) && !gone(v)));
  const ballots = Object.fromEntries(Object.entries(s.ballots).filter(([k]) => !gone(Number(k))));
  const vote = pub.vote ? { ...pub.vote, pool: pub.vote.pool.filter((x) => !gone(x)), alibi: pub.vote.alibi !== null && gone(pub.vote.alibi) ? null : pub.vote.alibi } : null;
  let next = withGame(r, g, { noms: pub.noms.filter((x) => !gone(x)), vote: vote ? { ...vote, cast: Object.keys(ballots).length } : null }, { nomBy, ballots });
  if (g.phase === 'end') return enter(next, g, 'end', now, null);
  // A step that no longer has anyone to wait for moves on.
  const np = next.pub!;
  if ((np.phase === 'last' || np.phase === 'defence') && gone(np.speakers[np.speaker] ?? -1)) next = advance(next, { admin: true, now, members: [], roster: [], online: [], random: cryptoU32 });
  else if (np.phase === 'kamikaze' && g.kamikaze === null) next = lastWords(next, g, now);
  else if (np.phase === 'vote' && np.vote && np.vote.pool.length === 0) next = after(next, { ...g, phase: 'morning', report: 'vote', dead: [], vote: null }, now);
  return next;
}

/* ───────────────────────────── Intents ───────────────────────────── */

function seatsOk(r: MafiaRoom, c: Ctx): boolean {
  const n = c.members.length;
  return n >= ONLINE_MIN && c.members.every((p) => r.vers[c.roster.indexOf(p)] === MAFIA_ONLINE_V);
}

/** The host deals: roles drawn with its own randomness (concept §2.4.7). The admin's intent carries only the round. */
function deal(r: MafiaRoom, c: Ctx): MafiaRoom {
  const st = r.settings!;
  const seats = c.members.slice(0, ONLINE_MAX).map((p) => c.roster.indexOf(p));
  const n = seats.length;
  const l = lineupFor(st, n);
  const rng = rngFrom(c.random);
  const gid = newGid(c.random);
  // Names are not repeated in the secret: seats stand for them (the public part has the names).
  const g0 = createGame(
    seats.map((_, i) => String(i + 1)),
    l.roles,
    'phone',
    st.rules,
    c.now,
    rng,
    { voice: false, seats: false },
  );
  const game: MafiaGame = { ...g0, id: gid };
  const base: MafiaRoom = { ...r, round: r.round + 1, seats, gid, pub: { ...emptyPublic(), step: 1 }, secret: { game, forms: {}, ballots: {}, notes: {}, nomBy: {} } };
  return withGame(base, game);
}

function sameStep(r: MafiaRoom, d: Record<string, unknown>): boolean {
  return !!r.pub && own(d, 'gid') === r.gid && own(d, 'step') === r.pub.step;
}

function applyIntent(r: MafiaRoom, i: Intent, c: Ctx): MafiaRoom {
  const d = isObj(i.data) ? i.data : {};
  const idx = c.roster.indexOf(i.pid);
  if (idx < 0 || idx >= ROSTER_MAX) return r;
  const phase = phaseOf(r);
  switch (i.kind) {
    case 'mafia:name': {
      const v = int(own(d, 'v'), 0, 1_000_000, 0);
      const vers = r.vers.slice();
      while (vers.length <= idx) vers.push(0);
      vers[idx] = v;
      const names = r.names.slice();
      while (names.length <= idx) names.push('');
      const name = cleanLine(own(d, 'name'), NAME_MAX);
      if (!name) names[idx] = '';
      else {
        // Unique among members: «Олег», «Олег 2».
        const taken = new Set(c.members.filter((p) => p !== i.pid).map((p) => dedupeKey(nameAt({ ...r, names }, c.roster.indexOf(p)))));
        let unique = name;
        for (let k = 2; taken.has(dedupeKey(unique)); k++) unique = `${name.slice(0, NAME_MAX - 3)} ${k}`;
        names[idx] = unique;
      }
      return { ...r, names, vers };
    }
    case 'mafia:settings': {
      if (!c.admin || (phase !== 'lobby' && phase !== 'end') || own(d, 'round') !== r.round) return r;
      const s = parseSettings(own(d, 'settings'));
      return s ? { ...r, settings: s } : r;
    }
    case 'mafia:deal': {
      if (!c.admin || phase !== 'lobby' || !r.settings || own(d, 'round') !== r.round || !seatsOk(r, c)) return r;
      return deal(r, c);
    }
    case 'mafia:again': {
      // «Ще раз»: back to the lobby with the same members (late joiners are seated at the next deal).
      if (!c.admin || phase !== 'end' || own(d, 'gid') !== r.gid) return r;
      const { secret: _s, ...rest } = r;
      return { ...rest, pub: null, gid: null, seats: [] };
    }
    case 'mafia:end': {
      if (!c.admin || !r.pub || phase === 'end' || own(d, 'gid') !== r.gid) return r;
      return enter(r, r.secret!.game, 'end', c.now, null, { stopped: true, vote: null, speakers: [], speaker: 0 });
    }
    case 'mafia:remove': {
      const seat = own(d, 'seat');
      if (!c.admin || !r.pub || own(d, 'gid') !== r.gid || typeof seat !== 'number' || !Number.isInteger(seat)) return r;
      return remove(r, seat, c.now);
    }
  }
  // Everything else belongs to the current step.
  if (!r.pub || !r.secret || !sameStep(r, d)) return r;
  const pub = r.pub;
  const s = r.secret;
  const g = s.game;
  const seat = r.seats.indexOf(idx);
  const living = seat >= 0 && isAlive(g, seat);
  switch (i.kind) {
    case 'mafia:seen': {
      if (pub.phase !== 'deal' || seat < 0 || pub.seen.includes(seat)) return r;
      return startIfAllSeen({ ...r, pub: { ...pub, seen: [...pub.seen, seat] } }, c);
    }
    case 'mafia:next': {
      // The admin moves any step on; a speaker may end their own last word or defence («Далі»).
      const speaking = (pub.phase === 'last' || pub.phase === 'defence') && pub.speakers[pub.speaker] === seat;
      if (!c.admin && !speaking) return r;
      if (pub.phase === 'end') return r;
      return advance(r, c);
    }
    case 'mafia:pause': {
      if (!c.admin || pub.ends === null || pub.left !== null) return r;
      return { ...r, pub: { ...pub, left: Math.max(0, pub.ends - c.now) } };
    }
    case 'mafia:resume': {
      if (!c.admin || pub.left === null) return r;
      return { ...r, pub: { ...pub, ends: c.now + pub.left, left: null } };
    }
    case 'mafia:minute': {
      if (!c.admin || pub.ends === null || (pub.phase !== 'day' && pub.phase !== 'last' && pub.phase !== 'defence')) return r;
      if (pub.left !== null) return { ...r, pub: { ...pub, left: pub.left + TIMES.minute, dur: pub.dur + TIMES.minute } };
      return { ...r, pub: { ...pub, ends: Math.max(pub.ends, c.now) + TIMES.minute, dur: pub.dur + TIMES.minute } };
    }
    case 'mafia:nominate': {
      const to = own(d, 'seat');
      if (pub.phase !== 'day' || !living || typeof to !== 'number' || to === seat || !isAlive(g, to)) return r;
      // One nomination per player: a new one replaces the old (unless someone else also named that one).
      const nomBy = { ...s.nomBy, [seat]: to };
      const named = new Set(Object.values(nomBy));
      const noms = pub.noms.filter((x) => named.has(x));
      if (!noms.includes(to)) noms.push(to);
      return { ...r, pub: { ...pub, noms }, secret: { ...s, nomBy } };
    }
    case 'mafia:withdraw': {
      if (pub.phase !== 'day' || seat < 0 || s.nomBy[seat] === undefined) return r;
      const { [seat]: _w, ...nomBy } = s.nomBy;
      const named = new Set(Object.values(nomBy));
      return { ...r, pub: { ...pub, noms: pub.noms.filter((x) => named.has(x)) }, secret: { ...s, nomBy } };
    }
    case 'mafia:ballot': {
      const v = pub.vote;
      const to = own(d, 'target');
      if (pub.phase !== 'vote' || !v || !living || typeof to !== 'number' || !Number.isInteger(to)) return r;
      const ok = v.round === 3 ? to === 0 || to === 1 : to === NOBODY || (v.pool.includes(to) && to !== v.alibi);
      if (!ok) return r;
      const ballots = { ...s.ballots, [seat]: to };
      return { ...r, pub: { ...pub, vote: { ...v, cast: Object.keys(ballots).length } }, secret: { ...s, ballots } };
    }
    case 'mafia:vote-close':
      return c.admin && pub.phase === 'vote' ? closeVote(r, c) : r;
    case 'mafia:kamikaze': {
      const to = own(d, 'seat');
      if (pub.phase !== 'kamikaze' || g.kamikaze !== seat || seat < 0 || typeof to !== 'number' || !isAlive(g, to)) return r;
      const next = kamikazePick(g, to);
      const r2 = withGame(r, next, { dead: next.dead.slice() });
      return next.phase === 'end' ? enter(r2, next, 'end', c.now, null) : lastWords(r2, next, c.now);
    }
    default:
      return r;
  }
}

function startIfAllSeen(r: MafiaRoom, c: Ctx): MafiaRoom {
  const pub = r.pub!;
  if (pub.phase !== 'deal') return r;
  // Every ONLINE seated player has looked (an absent phone never blocks the game; concept §4).
  const waiting = r.seats.some((_, seat) => {
    const pid = pidOfSeat(r, c, seat);
    return !!pid && c.members.includes(pid) && c.online.includes(pid) && !pub.seen.includes(seat);
  });
  return waiting ? r : advance(r, c);
}

/** All living players online have voted: close after a short grace (a changed mind still counts). */
function scheduleClose(r: MafiaRoom, c: Ctx): MafiaRoom {
  const pub = r.pub;
  if (!pub || !r.secret || pub.phase !== 'vote' || pub.ends !== null || pub.left !== null) return r;
  const g = r.secret!.game;
  const need = alive(g).filter((seat) => {
    const pid = pidOfSeat(r, c, seat);
    return !!pid && c.online.includes(pid);
  });
  if (!need.length || !need.every((seat) => r.secret!.ballots[seat] !== undefined)) return r;
  return { ...r, pub: { ...pub, ends: c.now + TIMES.voteGrace, dur: TIMES.voteGrace } };
}

export const mafiaRules: GameRules<MafiaRoom> = {
  apply: (r, i, c) => {
    const next = applyIntent(r, i, fill(c));
    return next === r ? r : scheduleClose(next, fill(c));
  },
  tick(r, c0) {
    if (!r.pub || !r.secret || r.pub.phase === 'end') return r;
    const c = fill(c0);
    let next = r;
    // A seated player kicked from the room leaves the game (concept §2.4.9, §7).
    for (let seat = 0; seat < r.seats.length; seat++) {
      const pid = pidOfSeat(next, c, seat);
      if (pid && !c.members.includes(pid) && isAlive(next.secret!.game, seat)) next = remove(next, seat, c.now);
    }
    const pub = next.pub!;
    if (pub.phase === 'deal') next = startIfAllSeen(next, c);
    else if (pub.ends !== null && pub.left === null && c.now >= pub.ends) next = advance(next, c);
    else next = scheduleClose(next, c);
    return next;
  },
};

/* ───────────────────────────── Validation (snapshots, saved sessions) ───────────────────────────── */

const seatIn = (x: unknown, n: number): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 0 && x < n;
const seatList = (x: unknown, n: number, max = ONLINE_MAX): number[] => (Array.isArray(x) ? [...new Set(x.slice(0, max).filter((s) => seatIn(s, n)))] : []);
const PHASES: readonly MPhase[] = ['deal', 'night', 'news', 'kamikaze', 'last', 'day', 'vote', 'defence', 'end'];
const WINNERS: readonly Winner[] = ['town', 'mafia', 'maniac', 'draw', 'suicide'];
const finite = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

function parseSeatMap(raw: unknown, n: number, ok: (v: number) => boolean): Record<number, number> {
  const out: Record<number, number> = {};
  if (!isObj(raw)) return out;
  for (const [k, v] of Object.entries(raw).slice(0, ONLINE_MAX)) if (seatIn(Number(k), n) && typeof v === 'number' && Number.isInteger(v) && ok(v)) out[Number(k)] = v;
  return out;
}

function parseSecret(raw: unknown, n: number): MafiaSecret | null {
  if (!isObj(raw)) return null;
  const gr = own(raw, 'game');
  if (!isObj(gr)) return null;
  const createdAt = own(gr, 'createdAt');
  // Room time is the creator's clock: judge the game's age by itself, not by this phone's clock.
  const g = parseGame(gr, finite(createdAt) ? createdAt : 0);
  if (!g || g.players.length !== n) return null;
  const vr = isObj(gr.vote) ? own(gr.vote, 'voters') : undefined;
  const game: MafiaGame = g.vote && typeof vr === 'number' && Number.isInteger(vr) && vr >= 0 && vr <= n ? { ...g, vote: { ...g.vote, voters: vr } } : g;
  const notes: Record<number, number[]> = {};
  const nr = own(raw, 'notes');
  if (isObj(nr)) for (const [k, v] of Object.entries(nr).slice(0, ONLINE_MAX)) if (seatIn(Number(k), n) && Array.isArray(v)) notes[Number(k)] = v.slice(0, 15).filter((x): x is number => typeof x === 'number' && Number.isInteger(x));
  const forms: MafiaSecret['forms'] = {};
  const fr = own(raw, 'forms');
  if (isObj(fr)) for (const [k, v] of Object.entries(fr).slice(0, ONLINE_MAX)) if (seatIn(Number(k), n) && Array.isArray(v) && v.length === 3 && v.every((x) => Number.isInteger(x))) forms[Number(k)] = v as [number, number, number];
  return {
    game,
    forms,
    ballots: parseSeatMap(own(raw, 'ballots'), n, (v) => v >= NOBODY && v < n),
    notes,
    nomBy: parseSeatMap(own(raw, 'nomBy'), n, (v) => v >= 0 && v < n),
  };
}

function parseVotePublic(raw: unknown, n: number): VotePublic | null {
  if (!isObj(raw)) return null;
  const alibi = own(raw, 'alibi');
  return {
    round: oneOf(own(raw, 'round'), [1, 2, 3] as const, 1),
    pool: seatList(own(raw, 'pool'), n),
    alibi: seatIn(alibi, n) ? alibi : null,
    cast: int(own(raw, 'cast'), 0, n, 0),
  };
}

function parseClosed(raw: unknown, n: number): ClosedVote | null {
  if (!isObj(raw)) return null;
  const b = own(raw, 'ballots');
  if (!Array.isArray(b) || b.length !== n) return null;
  return {
    round: oneOf(own(raw, 'round'), [1, 2, 3] as const, 1),
    pool: seatList(own(raw, 'pool'), n),
    ballots: b.map((x) => (typeof x === 'number' && Number.isInteger(x) && x >= NOT_VOTING && x < n ? x : NOT_VOTING)),
  };
}

function parsePublic(raw: unknown, n: number): MafiaPublic | null {
  if (!isObj(raw)) return null;
  const phase = own(raw, 'phase');
  if (!(PHASES as readonly string[]).includes(phase as string)) return null;
  const roles = own(raw, 'roles');
  const ends = own(raw, 'ends');
  const left = own(raw, 'left');
  const winner = own(raw, 'winner');
  const kam = own(raw, 'kamikaze');
  const sw = own(raw, 'suicideWon');
  return {
    phase: phase as MPhase,
    step: int(own(raw, 'step'), 0, Number.MAX_SAFE_INTEGER, 0),
    night: int(own(raw, 'night'), 0, 999, 0),
    day: int(own(raw, 'day'), 1, 999, 1),
    ends: finite(ends) ? ends : null,
    dur: int(own(raw, 'dur'), 0, 24 * 3_600_000, 0),
    left: finite(left) && left >= 0 ? left : null,
    alive: seatList(own(raw, 'alive'), n),
    roles: Array.from({ length: n }, (_, i) => {
      const c = Array.isArray(roles) ? roles[i] : null;
      return typeof c === 'string' && roleOfCode(c) ? c : null;
    }),
    out: seatList(own(raw, 'out'), n),
    report: own(raw, 'report') === 'vote' ? 'vote' : 'dawn',
    dead: seatList(own(raw, 'dead'), n),
    seen: seatList(own(raw, 'seen'), n),
    noms: seatList(own(raw, 'noms'), n),
    vote: parseVotePublic(own(raw, 'vote'), n),
    last: parseClosed(own(raw, 'last'), n),
    speakers: seatList(own(raw, 'speakers'), n),
    speaker: int(own(raw, 'speaker'), 0, ONLINE_MAX, 0),
    kamikaze: seatIn(kam, n) ? kam : null,
    winner: (WINNERS as readonly string[]).includes(winner as string) ? (winner as Winner) : null,
    stopped: bool(own(raw, 'stopped'), false),
    suicideWon: seatIn(sw, n) ? sw : null,
  };
}

/** A room from a snapshot or a saved session, validated; null when it is not a Mafia room. */
export function parseMafiaRoom(raw: unknown): MafiaRoom | null {
  if (!isObj(raw) || own(raw, 'v') !== 1 || own(raw, 'g') !== 'mafia') return null;
  const namesRaw = own(raw, 'names');
  const versRaw = own(raw, 'vers');
  const names = Array.isArray(namesRaw) ? namesRaw.slice(0, ROSTER_MAX).map((x) => cleanLine(x, NAME_MAX)) : [];
  const vers = Array.isArray(versRaw) ? versRaw.slice(0, ROSTER_MAX).map((x) => int(x, 0, 1_000_000, 0)) : [];
  const seatsRaw = own(raw, 'seats');
  const seats = Array.isArray(seatsRaw) ? seatsRaw.slice(0, ONLINE_MAX).filter((x): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 0 && x < ROSTER_MAX) : [];
  if (new Set(seats).size !== seats.length) return null;
  const gid = own(raw, 'gid');
  const pubRaw = own(raw, 'pub');
  const room: MafiaRoom = {
    v: 1,
    g: 'mafia',
    settings: parseSettings(own(raw, 'settings')),
    names,
    vers,
    round: int(own(raw, 'round'), 0, 1_000_000, 0),
    seats,
    gid: typeof gid === 'string' && /^[a-z0-9-]{1,32}$/.test(gid) ? gid : null,
    pub: null,
  };
  if (pubRaw === null || pubRaw === undefined) return room;
  const n = seats.length;
  if (n < ONLINE_MIN || !room.gid || !room.settings) return null;
  const pub = parsePublic(pubRaw, n);
  if (!pub) return null;
  const secretRaw = own(raw, 'secret');
  const secret = secretRaw === undefined ? undefined : parseSecret(secretRaw, n);
  if (secret === null) return null;
  return secret ? { ...room, pub, secret } : { ...room, pub };
}

/* ───────────────────────────── Slices (the plain adapter) ───────────────────────────── */

/**
 * The slice of one seat, from the plain secret (stage M1). The vault (M3) computes the same on the
 * holders and seals it per seat. A dead player's slice keeps only the role and the notes.
 */
export function sliceFor(r: MafiaRoom, seat: number): MafiaSlice | null {
  const s = r.secret;
  if (!s || !r.pub || seat < 0 || seat >= r.seats.length) return null;
  const g = s.game;
  const p = g.players[seat]!;
  const slice: MafiaSlice = { srev: 0, seat, role: ROLE_CODE[p.role], notes: (s.notes[seat] ?? []).slice() };
  if (!p.alive) return slice;
  if (isMafia(p.role)) {
    slice.fam = g.players.flatMap((x, i) => (i !== seat && isMafia(x.role) ? [x.role === 'don' ? -(i + 1) : i] : []));
    slice.shooter = shooter(g);
  }
  if (p.role === 'commissar') {
    const sg = seatOf(g, 'sergeant');
    if (sg !== -1) slice.partner = sg;
  }
  if (p.role === 'sergeant') {
    const cm = seatOf(g, 'commissar');
    if (cm !== -1) slice.partner = cm;
  }
  const phase = r.pub.phase;
  if (phase === 'day' && s.nomBy[seat] !== undefined) slice.mine = [s.nomBy[seat]!];
  if (phase === 'vote' && s.ballots[seat] !== undefined) slice.mine = [s.ballots[seat]!];
  return slice;
}

/** Every seat's slice (what `GameRules.secret.slices` will hand the vault in M3). */
export function slicesOf(r: MafiaRoom): MafiaSlice[] {
  return r.seats.map((_, seat) => sliceFor(r, seat)!).filter(Boolean);
}

/** A slice from the wire (M3) or the plain adapter, validated. */
export function parseSlice(raw: unknown, n: number): MafiaSlice | null {
  if (!isObj(raw)) return null;
  const seat = own(raw, 'seat');
  const role = own(raw, 'role');
  if (!seatIn(seat, n) || typeof role !== 'string' || !roleOfCode(role)) return null;
  const nums = (x: unknown, max: number) => (Array.isArray(x) ? x.slice(0, max).filter((v): v is number => typeof v === 'number' && Number.isInteger(v) && v >= -n - 1 && v < n) : undefined);
  const out: MafiaSlice = { srev: int(own(raw, 'srev'), 0, Number.MAX_SAFE_INTEGER, 0), seat, role, notes: nums(own(raw, 'notes'), 15) ?? [] };
  const fam = nums(own(raw, 'fam'), ONLINE_MAX);
  if (fam) out.fam = fam;
  const sh = own(raw, 'shooter');
  if (typeof sh === 'number' && Number.isInteger(sh) && sh >= -1 && sh < n) out.shooter = sh;
  const pa = own(raw, 'partner');
  if (seatIn(pa, n)) out.partner = pa;
  const mine = nums(own(raw, 'mine'), 2);
  if (mine) out.mine = mine;
  return out;
}

/* ───────────────────────────── One phone's view ───────────────────────────── */

export interface SeatView {
  seat: number;
  pid: Pid;
  name: string;
  alive: boolean;
  /** The role everyone may see (policy), else null. */
  role: RoleId | null;
  me: boolean;
  /** Has looked at the card (deal). */
  seen: boolean;
  /** Still a member of the room (not kicked). */
  present: boolean;
}

export interface MafiaView {
  phase: MafiaRoomPhase;
  round: number;
  gid: string | null;
  step: number;
  settings: MafiaOnlineSettings | null;
  /** Lobby: the roles in play for the current member count, and the skipped ones. */
  lineup: Lineup | null;
  /** Members on an app with other online Mafia rules (names): «Онови застосунок». */
  outdated: string[];
  /** Members in the room (lobby: everyone; later: the seated plus spectators). */
  memberCount: number;
  seats: SeatView[];
  /** This phone's seat, or −1 (a spectator: joined after the deal). */
  mySeat: number;
  meAlive: boolean;
  /** Room-time timer of this step. */
  timer: { ends: number; dur: number; left: number; running: boolean } | null;
  day: number;
  night: number;
  report: 'dawn' | 'vote';
  dead: number[];
  noms: number[];
  vote: (VotePublic & { total: number }) | null;
  last: ClosedVote | null;
  /** Last word or defence: who speaks now. */
  speaker: number | null;
  speakerIdx: number;
  speakers: number[];
  kamikaze: number | null;
  winner: Winner | null;
  stopped: boolean;
  suicideWon: number | null;
  seen: number;
  /** The last word or defence is this phone's. */
  speaking: boolean;
}

export function viewFor(r: MafiaRoom, me: Pid, members: readonly Pid[], roster: readonly Pid[], now: number): MafiaView {
  const pub = r.pub;
  const myIdx = roster.indexOf(me);
  const mySeat = pub ? r.seats.indexOf(myIdx) : -1;
  const seats: SeatView[] = pub
    ? r.seats.map((idx, seat) => ({
        seat,
        pid: roster[idx] ?? '',
        name: nameAt(r, idx),
        alive: pub.alive.includes(seat),
        role: roleOfCode(pub.roles[seat]),
        me: seat === mySeat,
        seen: pub.seen.includes(seat),
        present: members.includes(roster[idx] ?? ''),
      }))
    : [];
  const n = members.length;
  const outdated = members.filter((p) => {
    const v = r.vers[roster.indexOf(p)] ?? 0;
    return v !== 0 && v !== MAFIA_ONLINE_V;
  }).map((p) => nameAt(r, roster.indexOf(p)));
  let timer: MafiaView['timer'] = null;
  if (pub && (pub.ends !== null || pub.left !== null)) {
    const left = pub.left ?? Math.max(0, (pub.ends ?? now) - now);
    timer = { ends: pub.ends ?? now + left, dur: Math.max(pub.dur, left), left, running: pub.left === null };
  }
  const speaking = (pub?.phase === 'last' || pub?.phase === 'defence') && pub.speakers[pub.speaker] === mySeat && mySeat >= 0;
  return {
    phase: phaseOf(r),
    round: r.round,
    gid: r.gid,
    step: pub?.step ?? 0,
    settings: r.settings,
    lineup: !pub && r.settings ? lineupFor(r.settings, n) : null,
    outdated,
    memberCount: n,
    seats,
    mySeat,
    meAlive: !!pub && mySeat >= 0 && pub.alive.includes(mySeat),
    timer,
    day: pub?.day ?? 1,
    night: pub?.night ?? 0,
    report: pub?.report ?? 'dawn',
    dead: pub?.dead ?? [],
    noms: pub?.noms ?? [],
    vote: pub?.vote ? { ...pub.vote, total: pub.alive.length } : null,
    last: pub?.last ?? null,
    speaker: pub && (pub.phase === 'last' || pub.phase === 'defence') ? (pub.speakers[pub.speaker] ?? null) : null,
    speakerIdx: pub?.speaker ?? 0,
    speakers: pub?.speakers ?? [],
    kamikaze: pub?.kamikaze ?? null,
    winner: pub?.winner ?? null,
    stopped: pub?.stopped ?? false,
    suicideWon: pub?.suicideWon ?? null,
    seen: pub?.seen.length ?? 0,
    speaking,
  };
}

/** Every role id (for tests and the preview). */
export const ALL_ROLES = ROLE_IDS;
