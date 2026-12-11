/**
 * «Мафія» online: the pure room state, its transitions on the host, and what each phone may show
 * (concept docs/concepts/10-mafia-online.md, stages M0–M2).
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
import type { GameCtx, GameRules, GameSecret, Intent, Pid } from '../../../core/net/types';
import { bool, int, isObj, oneOf, own, strArr } from '../../../core/state/data';
import { cryptoU32, type U32Source } from '../../../core/logic/random';
import { t } from '../../../core/i18n';
import {
  actingNight,
  advanceVote,
  alive,
  applyDawn,
  checkAnswer,
  checker,
  choose,
  compareAnswer,
  createGame,
  dayNumber,
  DEFAULT_RULES,
  eliminateByVote,
  finishIfWon,
  inGame,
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
  targets,
  voteOutcome,
  type MafiaGame,
  type Rules,
  type Winner,
} from '../logic/engine';
import { isMafia, OPTIONAL_ROLES, ROLE_IDS, WAKE_ORDER, type RoleId } from '../logic/roles';
import { lineup, type Lineup } from '../logic/setup';
import { parseGame } from '../state/store';

/** The online game's own version (concept §2.4.10): every member must run the same rules. */
export const MAFIA_ONLINE_V = 2;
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
  /** The night: the forms lock this long before the dawn («Вибір зафіксовано»). */
  lock: 8_000,
  /** Slots: one every 15 s back from the lock, never earlier than 10 s into the night (concept §5.4). */
  slotGap: 15_000,
  slotMin: 10_000,
  /** A phone sends its slot within this long after the slot time (random per phone). */
  slotJitter: 2_000,
  /** After a host change or a resume close to the dawn, the host waits this long (concept §5.3). */
  grace: 15_000,
  /** The private result panel at the start of the morning (concept §5.5). */
  result: 4_000,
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
  /** The night: every living phone answers its form; the dawn resolves at the deadline (concept §5). */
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
  /** Questions per living player tonight (1 or 2; 0 outside the night), from public data only (concept §5.1). */
  q: number;
  /** Room time until which the morning opens with the private result panel (null: no panel). */
  panel: number | null;
  /**
   * The deal is durable (concept §2.4.7): the standby has the game key and every online phone has the
   * deal. The cards open only then: a deal applied twice would give different roles.
   */
  ready: boolean;
}

/** HOLDERS ONLY in stage M3. In M1 (plain adapter) it travels with the room; screens never read it. */
export interface MafiaSecret {
  /** The engine's game; player names are stripped (seat numbers), the public part has the names. */
  game: MafiaGame;
  /** Tonight's forms: seat → [slot, a, b] (a, b: seats or −1), the highest slot index received wins. */
  forms: Record<number, [slot: number, a: number, b: number]>;
  /** The last dawn's private results per seat, frozen from exactly the picks the dawn used: [code, seat, …]. */
  results: Record<number, number[]>;
  /** Open ballots of the current vote: seat → target (round 3: 1 yes, 0 no). */
  ballots: Record<number, number>;
  /** Check history per seat (at most 15 entries; `noteCode`). */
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
 * Role codes: ROLE_CODE. Every living seat gets the same fields at night (equal shapes, concept §2.5).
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
  /** Tonight's questions with the valid-seat masks (4 hex digits, bit i = seat i). */
  asks?: [kind: AskKind, validMask: string][];
  /** The own choice echo: tonight's picks (−1 = none); by day the own nomination; in a vote the own ballot. */
  mine?: number[];
  /** The slot index of the night form the host holds for this seat (−1: none yet). */
  fs?: number;
  /** The family's kill picks tonight, flat [seat, target, …] (the shooter's is the family's target). */
  sugg?: number[];
  /** The last dawn's result lines, flat [code (RES), seat or −1, …]. */
  res?: number[];
  /** The other lover (after Cupid's night). */
  lover?: number;
  notes: number[];
}

/* ───────────────────────────── The night: questions, slots, results ───────────────────────────── */

/**
 * What a living player is asked tonight (concept §5.1). Covers («Кого підозрюєш?», «А кому
 * довіряєш?») are asked of everyone without an action, so every living phone answers `q` questions.
 */
export const ASK_KINDS = ['kill', 'killAlone', 'heal', 'guard', 'visit', 'check', 'checkDon', 'compare', 'compare2', 'link', 'link2', 'suspect', 'trust'] as const;
export type AskKind = (typeof ASK_KINDS)[number];

/** Result line codes (concept §5.5). */
export const RES = {
  accepted: 0,
  mafia: 1,
  notMafia: 2,
  commissar: 3,
  notCommissar: 4,
  same: 5,
  diff: 6,
  linked: 7,
  pair: 8,
  sgtMafia: 9,
  sgtNot: 10,
  noTarget: 11,
} as const;
const RES_MAX = 11;

/** Cupid links tonight: night 0, or Night 1 with «Вбивство в першу ніч» (offline host mode's script). No second chance. */
export function cupidNight(g: MafiaGame): boolean {
  return inGame(g, 'cupid') && (g.night === 0 || (g.night === 1 && g.rules.firstNightKill));
}

/** Questions per living player tonight, from the dealt roles (public: the lineup) and the night number only. */
export function questionsFor(g: MafiaGame): 1 | 2 {
  if (cupidNight(g)) return 2;
  return actingNight(g) && (inGame(g, 'don') || inGame(g, 'journalist')) ? 2 : 1;
}

/** The questions of one living seat tonight, exactly `questionsFor(g)` of them. */
export function asksFor(g: MafiaGame, seat: number): AskKind[] {
  const role = g.players[seat]!.role;
  const q = questionsFor(g);
  let a: AskKind[] = ['suspect', 'trust'];
  if (role === 'cupid' && cupidNight(g)) a = ['link', 'link2'];
  else if (actingNight(g)) {
    if (role === 'mafia') a = ['kill', 'trust'];
    else if (role === 'don') a = ['kill', 'checkDon'];
    else if (role === 'maniac') a = ['killAlone', 'trust'];
    else if (role === 'doctor') a = ['heal', 'trust'];
    else if (role === 'bodyguard') a = ['guard', 'trust'];
    else if (role === 'courtesan') a = ['visit', 'trust'];
    else if (role === 'journalist') a = ['compare', 'compare2'];
    else if (checker(g) === seat) a = ['check', 'trust'];
  }
  return a.slice(0, q);
}

/**
 * The seats a question may pick: the engine's `targets()`, minus oneself for the family's kill
 * (online, every role has a refusal: concept §3, §5.2). The second pick of a pair also refuses
 * the first (checked against the first pick, not in the mask).
 */
export function validSeats(g: MafiaGame, kind: AskKind, seat: number): number[] {
  switch (kind) {
    case 'kill':
      return targets(g, { kind: 'kill', role: 'mafia' }, seat).filter((s) => s !== seat);
    case 'killAlone':
      return targets(g, { kind: 'kill', role: 'maniac' }, seat);
    case 'heal':
      return targets(g, { kind: 'heal' }, seat);
    case 'guard':
      return targets(g, { kind: 'guard' }, seat);
    case 'visit':
      return targets(g, { kind: 'visit' }, seat);
    case 'check':
    case 'checkDon':
    case 'compare':
    case 'compare2':
      return targets(g, { kind: 'check', role: 'commissar' }, seat);
    case 'link':
    case 'link2':
      return alive(g);
    default:
      return alive(g).filter((s) => s !== seat);
  }
}

/** Seats as a 16-bit mask in 4 hex digits (one length for every role). */
export function maskOf(seats: readonly number[]): string {
  let m = 0;
  for (const s of seats) if (s >= 0 && s < 16) m |= 1 << s;
  return m.toString(16).padStart(4, '0');
}
export function inMask(mask: string, seat: number): boolean {
  return seat >= 0 && seat < 16 && ((parseInt(mask, 16) >> seat) & 1) === 1;
}

/** Slot offsets from the start of a night of `nightMs` (ascending): T − 8 s − 15 s × k, never before 10 s. */
export function slotOffsets(nightMs: number): number[] {
  const out: number[] = [];
  for (let at = nightMs - TIMES.lock; at >= TIMES.slotMin; at -= TIMES.slotGap) out.unshift(at);
  return out;
}

/** A check-history entry: who (one or two seats) and the result code, in one number. */
export function noteCode(a: number, b: number, res: number): number {
  return ((a + 1) * 32 + (b + 1)) * 16 + res;
}
export function noteParts(n: number): { a: number; b: number; res: number } {
  return { res: n % 16, b: (Math.floor(n / 16) % 32) - 1, a: Math.floor(n / 512) - 1 };
}
const NOTE_MAX = noteCode(16, 16, 15);
const NOTES_KEPT = 15;

/** A seat's form tonight: [slot, a, b] or none. */
function formOf(s: MafiaSecret, seat: number): [number, number, number] {
  return s.forms[seat] ?? [-1, -1, -1];
}

/**
 * The dawn's inputs from the forms, as offline «Телефон» mode feeds the engine (logic/night.ts
 * `planStep`): per actor in wake order, the family's kill from the shooter only (the Don, else the
 * first living mafioso: the shooter rule), the checks from the checker. Then the private results,
 * frozen from exactly these choices, and the notes.
 */
export function nightChoices(s: MafiaSecret): { game: MafiaGame; results: Record<number, number[]>; notes: Record<number, number[]> } {
  let g = s.game;
  const living = (seat: number) => seat >= 0 && isAlive(g, seat);
  const holder = (role: RoleId) => {
    const seat = seatOf(g, role);
    return living(seat) ? seat : -1;
  };
  const cupidN = cupidNight(g);
  if (cupidN) {
    const c = holder('cupid');
    if (c !== -1) {
      const [, a, b] = formOf(s, c);
      if (a >= 0 && b >= 0) g = choose(g, { kind: 'link' }, c, [a, b]);
    }
  }
  if (actingNight(g)) {
    for (const role of WAKE_ORDER) {
      const seat = role === 'mafia' ? shooter(g) : role === 'commissar' ? checker(g) : holder(role);
      if (!living(seat)) continue;
      const [, a, b] = formOf(s, seat);
      if (role === 'don') {
        if (b >= 0) g = choose(g, { kind: 'check', role: 'don' }, seat, b);
        continue;
      }
      if (role === 'journalist') {
        if (a >= 0 && b >= 0) g = choose(g, { kind: 'compare' }, seat, [a, b]);
        continue;
      }
      if (a < 0) continue;
      if (role === 'courtesan') g = choose(g, { kind: 'visit' }, seat, a);
      else if (role === 'mafia') g = choose(g, { kind: 'kill', role: 'mafia' }, seat, a);
      else if (role === 'maniac') g = choose(g, { kind: 'kill', role: 'maniac' }, seat, a);
      else if (role === 'doctor') g = choose(g, { kind: 'heal' }, seat, a);
      else if (role === 'bodyguard') g = choose(g, { kind: 'guard' }, seat, a);
      else if (role === 'commissar') g = choose(g, { kind: 'check', role: 'commissar' }, seat, a);
    }
  }
  // Results from the recorded choices (what the dawn uses), never from raw forms.
  const c = g.choices;
  const results: Record<number, number[]> = {};
  const notes: Record<number, number[]> = { ...s.notes };
  const note = (seat: number, code: number) => (notes[seat] = [...(notes[seat] ?? []), code].slice(-NOTES_KEPT));
  const sh = shooter(g);
  const ck = checker(g);
  const lovers = cupidN ? c.cupid : undefined;
  for (const seat of alive(g)) {
    const role = g.players[seat]!.role;
    const out: number[] = [];
    if (seat === ck && c.commissar !== undefined) {
      const r = checkAnswer(g, 'commissar', c.commissar) ? RES.mafia : RES.notMafia;
      out.push(r, c.commissar);
      note(seat, noteCode(c.commissar, -1, r));
    }
    if (role === 'don' && c.don !== undefined) {
      const r = checkAnswer(g, 'don', c.don) ? RES.commissar : RES.notCommissar;
      out.push(r, c.don);
      note(seat, noteCode(c.don, -1, r));
    }
    if (role === 'journalist' && c.journalist) {
      const [a, b] = c.journalist;
      const r = compareAnswer(g, a, b) ? RES.same : RES.diff;
      out.push(r, a);
      note(seat, noteCode(a, b, r));
    }
    if (role === 'sergeant' && !g.sergeantPromoted && ck !== seat && c.commissar !== undefined) {
      const r = checkAnswer(g, 'commissar', c.commissar) ? RES.sgtMafia : RES.sgtNot;
      out.push(r, c.commissar);
      note(seat, noteCode(c.commissar, -1, r === RES.sgtMafia ? RES.mafia : RES.notMafia));
    }
    if (actingNight(g) && isMafia(role) && sh !== -1 && c.mafia[sh] === undefined) out.push(RES.noTarget, -1);
    if (lovers && lovers.includes(seat)) out.push(RES.pair, lovers[0] === seat ? lovers[1] : lovers[0]);
    else if (role === 'cupid' && lovers) out.push(RES.linked, -1);
    results[seat] = out.length ? out : [RES.accepted, -1];
  }
  return { game: g, results, notes };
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
  hostSince: number | undefined;
  /** The vault's durability (undefined: no vault, the plain adapter: always durable). */
  durable: boolean;
}

function fill(c: GameCtx | Omit<GameCtx, 'admin'>): Ctx {
  return {
    admin: 'admin' in c ? c.admin : false,
    now: c.now,
    members: c.members,
    roster: c.roster ?? c.members,
    online: c.online ?? c.members,
    random: c.random ?? cryptoU32,
    hostSince: c.hostSince,
    durable: c.vault ? c.vault.durable : true,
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
    q: 0,
    panel: null,
    ready: false,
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
  const night = phase === 'night' ? {} : { q: 0 };
  const panel = phase === 'news' ? {} : { panel: null };
  return withGame(r, g, { ...night, ...panel, ...patch, phase, step: r.pub!.step + 1, ends: dur === null ? null : now + dur, dur: dur ?? 0, left: null }, secret);
}

/* ───────────────────────────── The flow ───────────────────────────── */

/** From the engine's state after a step: the end, the night or the day. */
function after(r: MafiaRoom, g: MafiaGame, now: number): MafiaRoom {
  if (g.phase === 'end') return enter(r, g, 'end', now, null, { vote: null, speakers: [], speaker: 0 });
  if (g.phase === 'night') return enter(r, g, 'night', now, r.settings!.nightSec * 1000, { vote: null, noms: [], dead: [], speakers: [], speaker: 0, q: questionsFor(g), panel: null }, { ballots: {}, nomBy: {}, forms: {}, results: {} });
  if (g.phase === 'day') return enterDay(r, g, now);
  return enter(r, g, 'news', now, g.report === 'vote' ? TIMES.verdict : TIMES.news, { report: g.report, dead: g.dead.slice(), vote: null, speakers: [], speaker: 0, panel: null });
}

/** The dawn: the forms go to the engine, the results freeze, the morning opens with the private panel. */
function dawn(r: MafiaRoom, now: number): MafiaRoom {
  const s = r.secret!;
  const d = nightChoices(s);
  const g = applyDawn(d.game);
  const r2: MafiaRoom = { ...r, secret: { ...s, forms: {}, results: d.results, notes: d.notes } };
  if (g.phase === 'end') return enter(r2, g, 'end', now, null, { vote: null, speakers: [], speaker: 0 });
  return enter(r2, g, 'news', now, TIMES.result + TIMES.news, { report: 'dawn', dead: g.dead.slice(), vote: null, speakers: [], speaker: 0, panel: now + TIMES.result });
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
      return dawn(r, now);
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
  if ((np.phase === 'last' || np.phase === 'defence') && gone(np.speakers[np.speaker] ?? -1)) next = advance(next, { admin: true, now, members: [], roster: [], online: [], random: cryptoU32, hostSince: undefined, durable: true });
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
  // 45 s is too short for two questions at a big table (TalkBack users, concept §3).
  const nightSec = st.nightSec === 45 && n > 12 && l.roles.some((x) => x === 'don' || x === 'journalist' || x === 'cupid') ? 60 : st.nightSec;
  const base: MafiaRoom = { ...r, settings: { ...st, nightSec }, round: r.round + 1, seats, gid, pub: { ...emptyPublic(), step: 1, ready: c.durable }, secret: { game, forms: {}, results: {}, ballots: {}, notes: {}, nomBy: {} } };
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
    case 'mafia:abandon': {
      // «Завершити гру без розкриття ролей» (a locked game, concept §2.4.6): back to the lobby, no roles shown.
      if (!c.admin || !r.pub || own(d, 'gid') !== r.gid) return r;
      const { secret: _s, ...rest } = r;
      return { ...rest, pub: null, gid: null, seats: [] };
    }
    case 'mafia:reseat': {
      // «Віддати місце» (concept §7): an offline seat moves to a spectator's phone; the old one watches.
      const seat = own(d, 'seat');
      const to = own(d, 'to');
      if (!c.admin || !r.pub || !r.secret || own(d, 'gid') !== r.gid || r.pub.phase === 'end') return r;
      if (typeof seat !== 'number' || !Number.isInteger(seat) || seat < 0 || seat >= r.seats.length || typeof to !== 'string') return r;
      const toIdx = c.roster.indexOf(to);
      const from = pidOfSeat(r, c, seat);
      if (toIdx < 0 || r.seats.includes(toIdx) || !c.members.includes(to) || r.vers[toIdx] !== MAFIA_ONLINE_V) return r;
      if (from && c.members.includes(from) && c.online.includes(from)) return r;
      const seats = r.seats.slice();
      seats[seat] = toIdx;
      return { ...r, seats };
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
    case 'mafia:form':
      return applyForm(r, idx, d);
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
      if (pub.phase !== 'deal' || !pub.ready || seat < 0 || pub.seen.includes(seat)) return r;
      return startIfAllSeen({ ...r, pub: { ...pub, seen: [...pub.seen, seat] } }, c);
    }
    case 'mafia:next': {
      // The admin moves any step on; a speaker may end their own last word or defence («Далі»).
      const speaking = (pub.phase === 'last' || pub.phase === 'defence') && pub.speakers[pub.speaker] === seat;
      if (!c.admin && !speaking) return r;
      // The night is never shortened (concept §5.3): its length must not tell anything.
      if (pub.phase === 'end' || pub.phase === 'night') return r;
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
      if (next.phase === 'end') return enter(r, next, 'end', c.now, null, { dead: next.dead.slice() });
      // The paper again, with whom he took (then last words): a public step, as offline.
      return enter(r, next, 'news', c.now, TIMES.news, { dead: next.dead.slice(), panel: null });
    }
    default:
      return r;
  }
}

/**
 * A night form (concept §5.4): judged by its slot index, never by arrival time. The host keeps per
 * seat the content of the highest slot index ≤ the night's last slot; anything for another deal or
 * night, a dead seat or a higher index is a no-op (acked, ignored). Invalid picks count as none.
 */
function applyForm(r: MafiaRoom, idx: number, d: Record<string, unknown>): MafiaRoom {
  const pub = r.pub;
  const s = r.secret;
  if (!pub || !s || !r.settings || pub.phase !== 'night' || own(d, 'gid') !== r.gid || own(d, 'night') !== pub.night) return r;
  const g = s.game;
  const seat = r.seats.indexOf(idx);
  if (seat < 0 || !isAlive(g, seat)) return r;
  const slot = own(d, 'slot');
  const last = slotOffsets(r.settings.nightSec * 1000).length - 1;
  if (typeof slot !== 'number' || !Number.isInteger(slot) || slot < 0 || slot > last) return r;
  const prev = s.forms[seat];
  if (prev && prev[0] > slot) return r;
  const asks = asksFor(g, seat);
  const pick = (k: number, x: unknown) => (asks[k] && typeof x === 'number' && Number.isInteger(x) && validSeats(g, asks[k]!, seat).includes(x) ? x : -1);
  const a = pick(0, own(d, 'a'));
  let b = pick(1, own(d, 'b'));
  if ((asks[1] === 'compare2' || asks[1] === 'link2') && b === a) b = -1;
  if (prev && prev[0] === slot && prev[1] === a && prev[2] === b) return r;
  return { ...r, secret: { ...s, forms: { ...s.forms, [seat]: [slot, a, b] } } };
}

function startIfAllSeen(r: MafiaRoom, c: Ctx): MafiaRoom {
  const pub = r.pub!;
  if (pub.phase !== 'deal' || !pub.ready) return r;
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
  // The night forms and ballots: later resends, none into a silent inbox (concept §2.4.8, §12).
  privateKinds: ['mafia:form', 'mafia:ballot', 'mafia:kamikaze'],
  // Snapshots follow slot bursts and ballots, not each pick (concept §2.5).
  quiet: (r) => r.pub?.phase === 'night' || r.pub?.phase === 'vote',
  // The private part is sealed for the key holders; every phone opens only its own slice (§2.4).
  get secret() {
    return mafiaSecret;
  },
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
    // A host that took over or resumed shortly before the dawn waits, so phones whose slots went to
    // the old host can resend them (concept §5.3).
    const due = pub.ends === null ? null : pub.phase === 'night' ? Math.max(pub.ends, (c.hostSince ?? -Infinity) + TIMES.grace) : pub.ends;
    // The cards open once the deal is durable (concept §2.4.7); it stays so after a takeover.
    if (pub.phase === 'deal' && !pub.ready && c.durable) next = { ...next, pub: { ...pub, ready: true } };
    if (pub.phase === 'deal') next = startIfAllSeen(next, c);
    else if (due !== null && pub.left === null && c.now >= due) next = advance(next, c);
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
  if (isObj(nr)) for (const [k, v] of Object.entries(nr).slice(0, ONLINE_MAX)) if (seatIn(Number(k), n) && Array.isArray(v)) notes[Number(k)] = v.slice(-NOTES_KEPT).filter((x): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 0 && x <= NOTE_MAX);
  const forms: MafiaSecret['forms'] = {};
  const fr = own(raw, 'forms');
  if (isObj(fr)) for (const [k, v] of Object.entries(fr).slice(0, ONLINE_MAX)) if (seatIn(Number(k), n) && Array.isArray(v) && v.length === 3 && v.every((x) => Number.isInteger(x) && x >= -1 && x < 64)) forms[Number(k)] = v as [number, number, number];
  const results: MafiaSecret['results'] = {};
  const rr = own(raw, 'results');
  if (isObj(rr)) for (const [k, v] of Object.entries(rr).slice(0, ONLINE_MAX)) if (seatIn(Number(k), n) && Array.isArray(v)) results[Number(k)] = resList(v, n);
  return {
    game,
    forms,
    results,
    ballots: parseSeatMap(own(raw, 'ballots'), n, (v) => v >= NOBODY && v < n),
    notes,
    nomBy: parseSeatMap(own(raw, 'nomBy'), n, (v) => v >= 0 && v < n),
  };
}

/** Result pairs [code, seat] (at most three), validated. */
function resList(v: unknown[], n: number): number[] {
  const out: number[] = [];
  for (let i = 0; i + 1 < v.length && out.length < 6; i += 2) {
    const c = v[i];
    const seat = v[i + 1];
    if (typeof c === 'number' && Number.isInteger(c) && c >= 0 && c <= RES_MAX && typeof seat === 'number' && Number.isInteger(seat) && seat >= -1 && seat < n) out.push(c, seat);
  }
  return out;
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
    q: int(own(raw, 'q'), 0, 2, 0),
    panel: finite(own(raw, 'panel')) ? (own(raw, 'panel') as number) : null,
    ready: bool(own(raw, 'ready'), false),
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
  if (g.lovers && g.lovers.includes(seat)) slice.lover = g.lovers[0] === seat ? g.lovers[1] : g.lovers[0];
  const phase = r.pub.phase;
  if (phase === 'night') {
    // Every living seat: the same fields, the same counts (equal shapes; concept §2.5, §5.2).
    const [slot, a, b] = formOf(s, seat);
    slice.asks = asksFor(g, seat).map((k) => [k, maskOf(validSeats(g, k, seat))]);
    slice.mine = [a, b].slice(0, slice.asks.length);
    slice.fs = slot;
    if (isMafia(p.role) && actingNight(g)) {
      slice.sugg = g.players.flatMap((x, i) => {
        const pick = formOf(s, i)[1];
        return i !== seat && x.alive && isMafia(x.role) && pick >= 0 ? [i, pick] : [];
      });
    }
  }
  if (s.results[seat]) slice.res = s.results[seat]!.slice();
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
  const notesRaw = own(raw, 'notes');
  const notes = Array.isArray(notesRaw) ? notesRaw.slice(-NOTES_KEPT).filter((v): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= NOTE_MAX) : [];
  const out: MafiaSlice = { srev: int(own(raw, 'srev'), 0, Number.MAX_SAFE_INTEGER, 0), seat, role, notes };
  const fam = nums(own(raw, 'fam'), ONLINE_MAX);
  if (fam) out.fam = fam;
  const sh = own(raw, 'shooter');
  if (typeof sh === 'number' && Number.isInteger(sh) && sh >= -1 && sh < n) out.shooter = sh;
  const pa = own(raw, 'partner');
  if (seatIn(pa, n)) out.partner = pa;
  const mine = nums(own(raw, 'mine'), 2);
  if (mine) out.mine = mine;
  const asks = own(raw, 'asks');
  if (Array.isArray(asks)) {
    out.asks = asks
      .slice(0, 2)
      .filter((x): x is [AskKind, string] => Array.isArray(x) && (ASK_KINDS as readonly unknown[]).includes(x[0]) && typeof x[1] === 'string' && /^[0-9a-f]{4}$/.test(x[1]))
      .map(([k, m]) => [k, m]);
  }
  const fs = own(raw, 'fs');
  if (typeof fs === 'number' && Number.isInteger(fs) && fs >= -1 && fs < 64) out.fs = fs;
  const sugg = nums(own(raw, 'sugg'), 2 * ONLINE_MAX);
  if (sugg) out.sugg = sugg.slice(0, sugg.length - (sugg.length % 2));
  const res = own(raw, 'res');
  if (Array.isArray(res)) out.res = resList(res, n);
  const lo = own(raw, 'lover');
  if (seatIn(lo, n)) out.lover = lo;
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
  /** Tonight's questions per living player (0 outside the night). */
  q: number;
  /**
   * The night's schedule in room time (null outside the night): the slot times (ascending) and the
   * lock («Вибір зафіксовано»). Paused, they are where they will be if play resumed now.
   */
  sched: { slots: number[]; lockAt: number; ends: number; running: boolean } | null;
  /** Room time until which the morning shows the private result panel. */
  panelUntil: number | null;
  /** The deal is durable: the cards may open (concept §2.4.7). */
  ready: boolean;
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
    q: pub?.phase === 'night' ? pub.q : 0,
    sched: pub?.phase === 'night' && r.settings ? nightSchedule(pub, r.settings.nightSec * 1000, now) : null,
    panelUntil: pub?.phase === 'news' ? pub.panel : null,
    ready: pub?.ready ?? false,
  };
}

/** The night's slots and lock in room time; a paused night is laid out from `now` (it shifts by the pause). */
export function nightSchedule(pub: MafiaPublic, nightMs: number, now: number): { slots: number[]; lockAt: number; ends: number; running: boolean } {
  const running = pub.left === null;
  const ends = running ? (pub.ends ?? now) : now + (pub.left ?? 0);
  const start = ends - nightMs;
  return { slots: slotOffsets(nightMs).map((o) => start + o), lockAt: ends - TIMES.lock, ends, running };
}

/** The highest slot index whose time (plus this phone's jitter) has come, or −1. */
export function dueSlot(slots: readonly number[], now: number, jitter: readonly number[] = []): number {
  let due = -1;
  slots.forEach((at, i) => {
    if (now >= at + (jitter[i] ?? 0)) due = i;
  });
  return due;
}

/** Every role id (for tests and the preview). */
export const ALL_ROLES = ROLE_IDS;

/* ───────────────────────────── The vault's view of the game (concept §2.4) ───────────────────────────── */

/** Padding (concept §2.5): one slice, one sealed intent's data; the box by table size (fixed per game). */
export const PADS = {
  slice: 384,
  intent: 128,
  /** 2 KB buckets: enough for the worst case of that table (tests/unit/net-vault.test.ts). */
  box: (seats: number) => 2048 * Math.ceil((900 + 260 * Math.max(ONLINE_MIN, seats)) / 2048),
} as const;

export const mafiaSecret: GameSecret<MafiaRoom> = {
  gid: (r) => (r.pub && r.gid ? r.gid : null),
  get: (r) => r.secret,
  strip(r) {
    if (r.secret === undefined) return r;
    const { secret: _s, ...rest } = r;
    return rest;
  },
  restore(r, s) {
    if (!r.pub || !r.gid || !s) return r;
    return { ...r, secret: s as MafiaSecret };
  },
  merge(r, held) {
    if (!r.pub || !r.gid || held.gid !== r.gid || !held.secret || !held.pub) return r;
    // The names and versions are the room's own (they may have changed while the game was locked).
    return { ...held, names: r.names, vers: r.vers };
  },
  parse(raw, r) {
    if (!r.pub || r.seats.length < ONLINE_MIN) return null;
    return parseSecret(raw, r.seats.length);
  },
  slices(r, roster) {
    return r.seats.map((idx, seat) => ({ pid: roster[idx] ?? '', data: sliceFor(r, seat) }));
  },
  seatOf(r, roster, pid) {
    if (!r.pub) return -1;
    const idx = roster.indexOf(pid);
    return idx < 0 ? -1 : r.seats.indexOf(idx);
  },
  standbys(r, roster) {
    const pids = (seats: readonly number[]) => seats.map((s) => roster[r.seats[s] ?? -1]).filter((p): p is Pid => !!p);
    return { living: pids(r.pub?.alive ?? []), seated: pids(r.seats.map((_, i) => i)) };
  },
  pass: ['mafia:name', 'mafia:abandon'],
  pads: PADS,
};

/* ───────────────────────────── The narrator online (concept §8) ───────────────────────────── */

/**
 * Every line the narrator may say online: phase lines only. Never a role call, never the night's
 * order, never a line that asks for raised hands (online votes are ballots): no `vote_start`,
 * `vote_candidate`, `vote_allOut`; no `cupid_*`, `lovers_*`, `night_closeEyes`, `night_pass_*`.
 */
export const ONLINE_VOICE = [
  'night_start',
  'night_first_start',
  'day_start',
  'night_soon',
  'morning_dead_one',
  'morning_dead_many',
  'morning_dead_none',
  'morning_lovers',
  'kamikaze_trigger',
  'reveal_role',
  'reveal_hidden',
  'lastWord_start',
  'lastWord_end',
  'discussion_start',
  'timer_oneMinute',
  'timer_tenSeconds',
  'timer_end',
  'vote_nominate',
  'vote_none_nominees',
  'vote_alibi',
  'vote_tie',
  'vote_defense',
  'vote_revote',
  'vote_out_one',
  'vote_out_many',
  'vote_out_none',
  'win_suicide',
  'win_town',
  'win_mafia',
  'win_maniac',
  'win_draw',
  'end_roles',
] as const;
export type OnlineVoiceId = (typeof ONLINE_VOICE)[number];

/**
 * The lines for the step on screen, from the public view only (every phone computes the same).
 * `prev`: the phase of the step before, when this phone saw it (a pick after the Kamikaze's step,
 * a vote result without a vote). Played once per deal and phase counter (the caller dedupes).
 */
export function narration(v: MafiaView, prev: MafiaRoomPhase | null): OnlineVoiceId[] {
  const closed = !!v.settings?.rules.closed;
  const reveal: OnlineVoiceId = closed ? 'reveal_hidden' : 'reveal_role';
  const n = v.dead.length;
  switch (v.phase) {
    case 'night':
      return [v.night === 0 ? 'night_first_start' : 'night_start'];
    case 'news': {
      // The paper again after the Kamikaze's pick: whom he took (the role per policy).
      if (prev === 'kamikaze') return n > 0 ? [reveal] : [];
      if (v.report === 'dawn') return ['day_start', n === 0 ? 'morning_dead_none' : n === 1 ? 'morning_dead_one' : 'morning_dead_many'];
      // The day ended without nominees: nobody leaves today.
      if (prev === 'day') return ['vote_none_nominees', 'night_soon'];
      const out: OnlineVoiceId[] = [n === 0 ? 'vote_out_none' : n === 1 ? 'vote_out_one' : 'vote_out_many'];
      if (n > 0) out.push(reveal);
      if (v.suicideWon !== null && v.dead.includes(v.suicideWon)) out.push('win_suicide');
      out.push('night_soon');
      return out;
    }
    case 'kamikaze':
      // Never in a closed game: the line would name the role (concept §5.7).
      return closed ? [] : ['kamikaze_trigger'];
    case 'last':
      return ['lastWord_start'];
    case 'day':
      return ['discussion_start', 'vote_nominate'];
    case 'defence':
      return v.speakerIdx === 0 ? ['vote_tie', 'vote_defense'] : [];
    case 'vote':
      if (v.vote?.round === 2) return ['vote_revote'];
      return v.vote?.round === 1 && v.vote.alibi !== null ? ['vote_alibi'] : [];
    case 'end':
      if (v.stopped || !v.winner) return ['end_roles'];
      return [`win_${v.winner}` as OnlineVoiceId, 'end_roles'];
    default:
      return [];
  }
}

/** The day timer's lines: the threshold just crossed (60 s, 10 s, 0), or null. */
export function timerLine(leftBefore: number, leftNow: number): OnlineVoiceId | null {
  if (leftBefore > 60_000 && leftNow <= 60_000 && leftNow > 10_000) return 'timer_oneMinute';
  if (leftBefore > 10_000 && leftNow <= 10_000 && leftNow > 0) return 'timer_tenSeconds';
  if (leftBefore > 0 && leftNow <= 0) return 'timer_end';
  return null;
}
