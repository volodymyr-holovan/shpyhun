/**
 * The state of one Mafia game and every transition, as pure functions over a serialisable
 * value (so a reload resumes at the same step). Rules: docs/research/mafia-rules.md;
 * flow: docs/concepts/06-mafia.md.
 *
 * Seats are indices into `players` (seating order). A night's choices are recorded as they
 * happen and resolved together at dawn (research §4.3).
 */
import { shuffle, type U32Source, cryptoU32, randomId } from '../../../core/logic/random';
import { isMafia, WAKE_ORDER, type RoleId } from './roles';

export type HostMode = 'host' | 'phone';
export type Winner = 'town' | 'mafia' | 'maniac' | 'draw';
/** 'left': went home, or (online) gone for good or removed from the room. */
export type Cause = 'mafia' | 'maniac' | 'vote' | 'lover' | 'courtesan' | 'kamikaze' | 'left';

export interface Rules {
  /** The mafia (and everyone else) act on the first night too. */
  firstNightKill: boolean;
  /** Roles of the dead stay hidden until the end. */
  closed: boolean;
  /** 30 s last word for every eliminated player. */
  lastWord: boolean;
  /** Day discussion in seconds; 0 = no timer. */
  daySeconds: number;
}

export const DEFAULT_RULES: Rules = { firstNightKill: false, closed: false, lastWord: true, daySeconds: 0 };

export interface Player {
  name: string;
  role: RoleId;
  alive: boolean;
  /** Night or day number on which they left, and how. */
  out?: { at: number; day: boolean; cause: Cause };
}

/** What each role chose tonight (seats). Mafia picks are per mafioso. */
export interface Choices {
  courtesan?: number;
  mafia: Record<number, number>;
  don?: number;
  maniac?: number;
  doctor?: number;
  bodyguard?: number;
  commissar?: number;
  journalist?: [number, number];
  cupid?: [number, number];
  /** The cover answers of players with no action (never shown; kept only to keep screens equal). */
  cover: Record<number, number>;
}

export type Phase =
  | 'deal'
  /** «Ведучий»: the phone goes to the host after the deal. */
  | 'handoff'
  | 'night'
  /** The dead and their last words. */
  | 'morning'
  /** Discussion with the optional timer. */
  | 'day'
  | 'vote'
  | 'end';

export interface Vote {
  nominees: number[];
  /** Hands per nominee, filled one by one. */
  counts: Record<number, number>;
  /** 1 = first vote, 2 = re-vote among the tied. */
  round: 1 | 2;
  /** The tied seats of the previous round. */
  tied: number[];
  /**
   * Online only: how many ballots form the base of this round (living players minus those offline
   * when the vote closed). Unset offline: the base is every living player.
   */
  voters?: number;
}

/** One thing somebody did at night, for «Як усе було»: whom they chose, and what a check told them. */
export interface Deed {
  role: RoleId;
  to: number[];
  yes?: boolean;
}

/** A night or a day as it is retold when the game is over. */
export interface Chapter {
  n: number;
  day: boolean;
  deeds: Deed[];
  out: { seat: number; cause: Cause }[];
}

/** The day's clock on one phone (logic/clock.ts). */
export interface DayClock {
  /** What is left while it stands. */
  left: number;
  /** When it runs out (epoch ms), or null while it stands. */
  ends: number | null;
  /** The vote stopped it: it goes on when the talk does. */
  held?: true;
  /** The app left the screen at this moment. */
  away?: number;
}

export interface MafiaGame {
  v: 1;
  id: string;
  createdAt: number;
  host: HostMode;
  /** The narrator speaks (fixed when the game is dealt; «Телефон» always speaks). */
  voice: boolean;
  /** Players are seat numbers («№3»), not names. */
  seats: boolean;
  rules: Rules;
  players: Player[];
  phase: Phase;
  /** Deal: whose card is up, and how many times each card was opened (public re-check counter). */
  dealIdx: number;
  opens: number[];
  /**
   * Nights started so far. 0 before the first night; the acquaintance night (Cupid only) is
   * night 0 too. Acting nights are 1, 2, … (see dayNumber for the day label).
   */
  night: number;
  /** Phone mode: the seats in tonight's pass order and how far it got. Host mode: the script step. */
  order: number[];
  step: number;
  choices: Choices;
  /** Memory across nights. */
  lovers: [number, number] | null;
  doctorLast: number | null;
  doctorSelfUsed: boolean;
  courtesanLast: number | null;
  bodyguardLast: number | null;
  /** Seat of the Putana's client: protected from today's vote. */
  alibi: number | null;
  /** The sergeant took over the checks (the commissar is gone). */
  sergeantPromoted: boolean;
  /** Morning: who died last night (or left by the vote), in order. */
  dead: number[];
  /** What the 'morning' phase reports: the night's dawn, or the vote's result. */
  report: 'dawn' | 'vote';
  /** A dead Kamikaze who still has to pick (seat), if any. */
  kamikaze: number | null;
  vote: Vote | null;
  /** The Suicide was voted out: his personal win (the game may go on). */
  suicideWon: number | null;
  winner: Winner | null;
  /** One phone only (logic/story.ts): what has happened, kept from everybody until the end. */
  log?: Chapter[];
  /** One phone only: the game is decided, and the death or verdict that decided it is still to be read out. */
  news?: true;
  /** One phone only: the clock of the day on screen. */
  clock?: DayClock;
}

export class MafiaError extends Error {}

/* ─────────────────────────── Start ─────────────────────────── */

export function createGame(
  names: readonly string[],
  roles: readonly RoleId[],
  host: HostMode,
  rules: Rules,
  now = Date.now(),
  rng: U32Source = cryptoU32,
  opts: { voice?: boolean; seats?: boolean } = {},
): MafiaGame {
  if (names.length !== roles.length) throw new MafiaError('names and roles differ in length');
  const dealt = shuffle(roles, rng);
  return {
    v: 1,
    id: randomId('m-'),
    createdAt: now,
    host,
    voice: host === 'phone' ? true : !!opts.voice,
    seats: !!opts.seats,
    rules,
    players: names.map((name, i) => ({ name, role: dealt[i]!, alive: true })),
    phase: 'deal',
    dealIdx: 0,
    opens: names.map(() => 0),
    night: 0,
    order: [],
    step: 0,
    choices: emptyChoices(),
    lovers: null,
    doctorLast: null,
    doctorSelfUsed: false,
    courtesanLast: null,
    bodyguardLast: null,
    alibi: null,
    sergeantPromoted: false,
    dead: [],
    report: 'dawn',
    kamikaze: null,
    vote: null,
    suicideWon: null,
    winner: null,
  };
}

export function emptyChoices(): Choices {
  return { mafia: {}, cover: {} };
}

/* ─────────────────────────── Queries ─────────────────────────── */

export const alive = (g: MafiaGame): number[] => g.players.flatMap((p, i) => (p.alive ? [i] : []));
export const seatOf = (g: MafiaGame, role: RoleId): number => g.players.findIndex((p) => p.role === role);
export const inGame = (g: MafiaGame, role: RoleId): boolean => g.players.some((p) => p.role === role);
export const isAlive = (g: MafiaGame, seat: number): boolean => !!g.players[seat]?.alive;
const aliveRole = (g: MafiaGame, role: RoleId): number => {
  const s = seatOf(g, role);
  return s !== -1 && g.players[s]!.alive ? s : -1;
};

/** The family's seats (Don included). */
export const family = (g: MafiaGame): number[] => g.players.flatMap((p, i) => (isMafia(p.role) ? [i] : []));

/** Whoever does the checks: the commissar, or the sergeant after he took over. */
export function checker(g: MafiaGame): number {
  return g.sergeantPromoted ? aliveRole(g, 'sergeant') : aliveRole(g, 'commissar');
}

/** True on a night where roles act: every night but the acquaintance night (night 0). */
export function actingNight(g: MafiaGame): boolean {
  return g.night >= 1;
}

/**
 * The number of the current day: the acquaintance happens on the cards, so the game opens with
 * Day 1 and Night 1 follows it; with «Вбивство в першу ніч» Night 1 comes first (critique M2).
 */
export function dayNumber(g: Pick<MafiaGame, 'rules' | 'night'>): number {
  return g.rules.firstNightKill ? Math.max(1, g.night) : g.night + 1;
}

/** Cupid still has to link the lovers (he wakes on the acquaintance night, or on Night 1). */
export function cupidPending(g: MafiaGame): boolean {
  return inGame(g, 'cupid') && g.lovers === null && g.choices.cupid === undefined;
}

/** Who taps the family's target: the Don while he lives, else the first living mafioso by seat. */
export function shooter(g: MafiaGame): number {
  const don = aliveRole(g, 'don');
  if (don !== -1) return don;
  return g.players.findIndex((p) => p.alive && p.role === 'mafia');
}

/* ─────────────────────────── Deal ─────────────────────────── */

export function recordOpen(g: MafiaGame, i: number): MafiaGame {
  const opens = g.opens.slice();
  opens[i] = (opens[i] ?? 0) + 1;
  return { ...g, opens };
}

/** Everyone's card was seen: the host takes the phone, or the game starts. */
export function dealNext(g: MafiaGame): MafiaGame {
  if (g.phase !== 'deal') return g;
  if (g.dealIdx < g.players.length - 1) return { ...g, dealIdx: g.dealIdx + 1 };
  if (g.host === 'host') return { ...g, phase: 'handoff' };
  return startFirst(g);
}

/** After the deal (or the hand-off): Night 1 with the first-night kill, the acquaintance night for Cupid, else Day 1. */
export function startFirst(g: MafiaGame): MafiaGame {
  if (g.rules.firstNightKill) return startNight({ ...g, night: 0 });
  if (inGame(g, 'cupid')) return { ...g, phase: 'night', night: 0, step: 0, choices: emptyChoices(), dead: [], vote: null };
  return { ...g, night: 0, phase: 'day', vote: null };
}

/* ─────────────────────────── Night ─────────────────────────── */

export type StepKind =
  /** Cupid links two players (night 1). */
  | 'cupid'
  /** The lovers open their eyes and see each other (night 1, host mode). */
  | 'lovers'
  /** The family meets (quiet night 1, host mode). */
  | 'meet'
  /** The commissar and the sergeant meet (night 1, host mode). */
  | 'meetSergeant'
  /** A role acts. */
  | 'act';

export interface Step {
  kind: StepKind;
  role: RoleId;
}

/**
 * Somebody still answers when this role is called tonight. Everybody knows who is out and what they
 * were, so an open game wastes no time on them; in a closed one the silence would give the role away.
 * Whoever leaves in the middle of a night is called until dawn: the steps keep their places.
 */
function called(g: MafiaGame, role: RoleId): boolean {
  if (g.rules.closed) return inGame(g, role);
  const heirs: readonly RoleId[] = role === 'mafia' ? ['mafia', 'don'] : role === 'commissar' ? ['commissar', 'sergeant'] : [role];
  return g.players.some((p) => heirs.includes(p.role) && (p.alive || (g.phase === 'night' && !!p.out && !p.out.day && p.out.at === g.night)));
}

/** Tonight's script, in wake order (research §4.2). */
export function script(g: MafiaGame): Step[] {
  const steps: Step[] = [];
  if (inGame(g, 'cupid') && (g.night === 0 || (g.night === 1 && g.rules.firstNightKill))) steps.push({ kind: 'cupid', role: 'cupid' }, { kind: 'lovers', role: 'cupid' });
  if (!actingNight(g)) return steps;
  for (const r of WAKE_ORDER) if (inGame(g, r) && called(g, r)) steps.push({ kind: 'act', role: r });
  return steps;
}

export function startNight(g: MafiaGame): MafiaGame {
  const night = g.night + 1;
  return { ...g, phase: 'night', night, step: 0, order: [], choices: emptyChoices(), dead: [], vote: null, alibi: null, kamikaze: null };
}

/** What a seat is asked tonight (phone mode), or what a role does (host mode). */
export type Ask =
  | { kind: 'kill'; role: 'mafia' | 'maniac' }
  | { kind: 'heal' }
  | { kind: 'guard' }
  | { kind: 'visit' }
  | { kind: 'check'; role: 'commissar' | 'don' }
  | { kind: 'compare' }
  | { kind: 'link' }
  | { kind: 'cover' };

/**
 * The question a living seat answers on its private screen tonight (phone mode).
 * The Don answers the family's kill first and his own check after (two picks on one screen).
 */
export function askFor(g: MafiaGame, seat: number): Ask[] {
  const role = g.players[seat]!.role;
  if (role === 'cupid' && cupidPending(g)) return [{ kind: 'link' }];
  if (!actingNight(g)) return [{ kind: 'cover' }];
  switch (role) {
    case 'mafia':
      return [{ kind: 'kill', role: 'mafia' }];
    case 'don':
      return [{ kind: 'kill', role: 'mafia' }, { kind: 'check', role: 'don' }];
    case 'maniac':
      return [{ kind: 'kill', role: 'maniac' }];
    case 'doctor':
      return [{ kind: 'heal' }];
    case 'bodyguard':
      return [{ kind: 'guard' }];
    case 'courtesan':
      return [{ kind: 'visit' }];
    case 'commissar':
      return g.sergeantPromoted ? [{ kind: 'cover' }] : [{ kind: 'check', role: 'commissar' }];
    case 'sergeant':
      return g.sergeantPromoted ? [{ kind: 'check', role: 'commissar' }] : [{ kind: 'cover' }];
    case 'journalist':
      return [{ kind: 'compare' }];
    default:
      return [{ kind: 'cover' }];
  }
}

/** Seats a role may pick tonight. `actor` is the picking seat (or -1 in host mode for a dead role). */
export function targets(g: MafiaGame, ask: Ask, actor: number): number[] {
  const living = alive(g);
  switch (ask.kind) {
    case 'heal': {
      return living.filter((s) => s !== g.doctorLast && !(s === actor && g.doctorSelfUsed));
    }
    case 'guard':
      return living.filter((s) => s !== actor && s !== g.bodyguardLast);
    case 'visit':
      return living.filter((s) => s !== actor && s !== g.courtesanLast);
    case 'check':
    case 'compare':
    case 'cover':
      return living.filter((s) => s !== actor);
    case 'kill':
      // The family may shoot one of their own; the Maniac never himself.
      return ask.role === 'maniac' ? living.filter((s) => s !== actor) : living;
    case 'link':
      return living;
    default:
      return living;
  }
}

/** The live answer of a check (research §3.3): the commissar learns mafia / not, the Don commissar / not. */
export function checkAnswer(g: MafiaGame, role: 'commissar' | 'don', target: number): boolean {
  const r = g.players[target]!.role;
  if (role === 'commissar') return isMafia(r);
  // The Don looks for whoever checks: the commissar, or the sergeant once he took over.
  return g.sergeantPromoted ? r === 'sergeant' : r === 'commissar';
}

/** The journalist's answer: true when both are on the same side (mafia vs. not mafia). */
export function compareAnswer(g: MafiaGame, a: number, b: number): boolean {
  return isMafia(g.players[a]!.role) === isMafia(g.players[b]!.role);
}

/** Record one pick. Unknown or illegal picks are ignored (the UI never offers them). */
export function choose(g: MafiaGame, ask: Ask, actor: number, pick: number | [number, number]): MafiaGame {
  const c: Choices = { ...g.choices, mafia: { ...g.choices.mafia }, cover: { ...g.choices.cover } };
  if (Array.isArray(pick)) {
    const [a, b] = pick;
    if (a === b) return g;
    const ok = ask.kind === 'link' ? alive(g) : targets(g, ask, actor);
    if (!ok.includes(a) || !ok.includes(b)) return g;
    if (ask.kind === 'link') c.cupid = [a, b];
    else if (ask.kind === 'compare') c.journalist = [a, b];
    else return g;
    return { ...g, choices: c };
  }
  if (!targets(g, ask, actor).includes(pick)) return g;
  switch (ask.kind) {
    case 'kill':
      if (ask.role === 'mafia') c.mafia[actor] = pick;
      else c.maniac = pick;
      break;
    case 'heal':
      c.doctor = pick;
      break;
    case 'guard':
      c.bodyguard = pick;
      break;
    case 'visit':
      c.courtesan = pick;
      break;
    case 'check':
      if (ask.role === 'don') c.don = pick;
      else c.commissar = pick;
      break;
    case 'cover':
      c.cover[actor] = pick;
      break;
    default:
      return g;
  }
  return { ...g, choices: c };
}

/**
 * The family's target: unanimous, or the Don's pick when he made one, else a miss
 * (research §3.3). Picks of dead or blocked mafiosi do not count.
 */
export function mafiaTarget(g: MafiaGame, blocked: number | null): number | null {
  const picks = Object.entries(g.choices.mafia)
    .map(([k, v]) => [Number(k), v] as const)
    .filter(([s]) => isAlive(g, s) && isMafia(g.players[s]!.role));
  if (picks.length === 0) return null;
  // The Putana's visit to any mafioso: the family misses tonight.
  if (blocked !== null && isMafia(g.players[blocked]!.role)) return null;
  const don = picks.find(([s]) => g.players[s]!.role === 'don');
  if (don) return don[1];
  const first = picks[0]![1];
  return picks.every(([, t]) => t === first) ? first : null;
}

export interface Dawn {
  /** Deaths in the order they happen (attacks, then cascades). */
  dead: number[];
  causes: Record<number, Cause>;
  /** The Putana's client (alibi for the day). */
  client: number | null;
}

/** Resolve the night (research §4.3). Pure: returns what happens, `applyDawn` applies it. */
export function resolveDawn(g: MafiaGame): Dawn {
  const c = g.choices;
  const causes: Record<number, Cause> = {};
  const dead: number[] = [];
  const kill = (s: number, why: Cause) => {
    if (s < 0 || !isAlive(g, s) || dead.includes(s)) return;
    dead.push(s);
    causes[s] = why;
  };

  if (!actingNight(g)) {
    // A quiet first night: only Cupid acts; nobody dies.
    return { dead, causes, client: null };
  }

  // 1. Blocks: the Putana's client.
  const courtesan = aliveRole(g, 'courtesan');
  const client = courtesan !== -1 && c.courtesan !== undefined && isAlive(g, c.courtesan) ? c.courtesan : null;
  const blockedRole = client !== null ? g.players[client]!.role : null;
  const live = (role: RoleId) => aliveRole(g, role) !== -1 && blockedRole !== role;

  // 2. Attacks.
  const attacks: { to: number; by: 'mafia' | 'maniac' }[] = [];
  const mt = mafiaTarget(g, client);
  if (mt !== null) attacks.push({ to: mt, by: 'mafia' });
  if (live('maniac') && c.maniac !== undefined) attacks.push({ to: c.maniac, by: 'maniac' });

  // 3. Not at home.
  let hits = attacks.filter((a) => a.to !== client);

  // 4. Bodyguard redirect.
  const bodyguard = aliveRole(g, 'bodyguard');
  if (live('bodyguard') && c.bodyguard !== undefined) {
    hits = hits.map((a) => (a.to === c.bodyguard ? { ...a, to: bodyguard } : a));
  }

  // 5. Doctor.
  const healed = live('doctor') && c.doctor !== undefined ? c.doctor : null;
  hits = hits.filter((a) => a.to !== healed);

  // 6. Primary deaths.
  for (const a of hits) kill(a.to, a.by);

  // 7. Cascades (cannot be healed).
  cascade(g, dead, causes, kill, client, healed, true);
  return { dead, causes, client };
}

/** Knock-on deaths: the Putana's client, the lovers. (The Kamikaze picks separately.) */
function cascade(
  g: MafiaGame,
  dead: number[],
  causes: Record<number, Cause>,
  kill: (s: number, why: Cause) => void,
  client: number | null,
  healed: number | null,
  night: boolean,
): void {
  const lovers = g.lovers ?? (night && g.choices.cupid ? g.choices.cupid : null);
  for (let guard = 0; guard < 64; guard++) {
    const before = dead.length;
    if (night && client !== null) {
      const courtesan = seatOf(g, 'courtesan');
      if (dead.includes(courtesan) && client !== healed) kill(client, 'courtesan');
    }
    if (lovers) {
      const [a, b] = lovers;
      if (dead.includes(a)) kill(b, 'lover');
      if (dead.includes(b)) kill(a, 'lover');
    }
    if (dead.length === before) break;
  }
  void causes;
}

/** Apply the dawn: the dead leave, memory for the next night, the morning starts. */
export function applyDawn(g: MafiaGame, d: Dawn = resolveDawn(g)): MafiaGame {
  const players = g.players.map((p, i) => (d.dead.includes(i) ? { ...p, alive: false, out: { at: g.night, day: false, cause: d.causes[i]! } } : p));
  const c = g.choices;
  const acting = actingNight(g);
  // A doctor the Putana visited healed nobody: his limits are not used up (review minor 6).
  const doctorSeat = aliveRole(g, 'doctor');
  const doctorActed = acting && doctorSeat !== -1 && c.doctor !== undefined && d.client !== doctorSeat;
  let next: MafiaGame = {
    ...g,
    players,
    phase: 'morning',
    report: 'dawn',
    dead: d.dead,
    alibi: d.client,
    lovers: g.lovers ?? (c.cupid ? c.cupid : null),
    doctorLast: doctorActed ? (c.doctor ?? null) : acting ? null : g.doctorLast,
    doctorSelfUsed: g.doctorSelfUsed || (doctorActed && c.doctor === seatOf(g, 'doctor')),
    courtesanLast: acting ? (c.courtesan ?? null) : g.courtesanLast,
    bodyguardLast: acting ? (c.bodyguard ?? null) : g.bodyguardLast,
  };
  next = promoteSergeant(next);
  const kam = d.dead.find((s) => g.players[s]!.role === 'kamikaze');
  next.kamikaze = kam !== undefined && alive(next).length > 0 ? kam : null;
  return finishIfWon(next);
}

function promoteSergeant(g: MafiaGame): MafiaGame {
  if (g.sergeantPromoted) return g;
  const com = seatOf(g, 'commissar');
  const ser = seatOf(g, 'sergeant');
  if (com !== -1 && ser !== -1 && !g.players[com]!.alive && g.players[ser]!.alive) return { ...g, sergeantPromoted: true };
  return g;
}

/* ─────────────────────────── Eliminations by day ─────────────────────────── */

/** The Kamikaze's pick: that player leaves too (cannot be prevented), with lovers' grief. */
export function kamikazePick(g: MafiaGame, target: number): MafiaGame {
  if (g.kamikaze === null || !isAlive(g, target)) return g;
  const dead = [target];
  const causes: Record<number, Cause> = { [target]: 'kamikaze' };
  const kill = (s: number, why: Cause) => {
    if (!isAlive(g, s) || dead.includes(s)) return;
    dead.push(s);
    causes[s] = why;
  };
  cascade(g, dead, causes, kill, null, null, false);
  const day = g.report === 'vote';
  const players = g.players.map((p, i) => (dead.includes(i) ? { ...p, alive: false, out: { at: g.night, day, cause: causes[i]! } } : p));
  return finishIfWon(promoteSergeant({ ...g, players, kamikaze: null, dead: [...g.dead, ...dead] }));
}

/**
 * A player leaves the game for good (online: gone, or removed from the room), cause 'left'. The
 * lovers' grief follows, the sergeant takes over if needed, a pending vote forgets them, and the
 * win check runs. A leaving Kamikaze takes nobody (he did not die).
 */
export function removePlayer(g: MafiaGame, seat: number): MafiaGame {
  if (g.phase === 'end' || !isAlive(g, seat)) return g;
  const dead = [seat];
  const causes: Record<number, Cause> = { [seat]: 'left' };
  const kill = (s: number, why: Cause) => {
    if (!isAlive(g, s) || dead.includes(s)) return;
    dead.push(s);
    causes[s] = why;
  };
  cascade(g, dead, causes, kill, null, null, false);
  const day = g.phase !== 'night';
  const players = g.players.map((p, i) => (dead.includes(i) ? { ...p, alive: false, out: { at: g.night, day, cause: causes[i]! } } : p));
  let vote = g.vote;
  if (vote) vote = { ...vote, nominees: vote.nominees.filter((s) => !dead.includes(s)), tied: vote.tied.filter((s) => !dead.includes(s)) };
  const kamikaze = g.kamikaze !== null && dead.includes(g.kamikaze) ? null : g.kamikaze;
  // A lover who dies of grief and was the Kamikaze still picks, as after any other death.
  const kam = dead.find((s) => s !== seat && g.players[s]!.role === 'kamikaze');
  const next = promoteSergeant({ ...g, players, vote, kamikaze: kamikaze ?? (kam !== undefined ? kam : null) });
  if (next.kamikaze !== null && alive(next).length === 0) next.kamikaze = null;
  return finishIfWon(next);
}

export function startVote(g: MafiaGame, nominees: number[]): MafiaGame {
  const ok = [...new Set(nominees)].filter((s) => isAlive(g, s));
  return { ...g, phase: 'vote', dead: [], vote: { nominees: ok, counts: {}, round: 1, tied: [] } };
}

export function setCount(g: MafiaGame, seat: number, n: number): MafiaGame {
  if (!g.vote) return g;
  const max = alive(g).length;
  return { ...g, vote: { ...g.vote, counts: { ...g.vote.counts, [seat]: Math.max(0, Math.min(max, Math.round(n))) } } };
}

export type VoteOutcome = { kind: 'out'; seats: number[] } | { kind: 'none' } | { kind: 'tie'; seats: number[] };

/** Who can vote in this round: `vote.voters` when set (online), else every living player. */
export function voteBase(g: MafiaGame): number {
  const n = alive(g).length;
  const v = g.vote?.voters;
  return v !== undefined && Number.isInteger(v) && v >= 0 ? Math.min(v, n) : n;
}

/** Hands nobody raised: the «Нікого» votes of the current round. */
export function abstentions(g: MafiaGame): number {
  const v = g.vote;
  if (!v) return 0;
  const pool = v.round === 2 ? v.tied : v.nominees;
  return Math.max(0, voteBase(g) - pool.reduce((a, s) => a + (v.counts[s] ?? 0), 0));
}

/** What the counts say (research §1.5–1.6). */
export function voteOutcome(g: MafiaGame): VoteOutcome {
  const v = g.vote;
  if (!v || v.nominees.length === 0) return { kind: 'none' };
  // The Putana's client may be nominated, but his alibi keeps him in (research §4.3).
  const pool = (v.round === 2 ? v.tied : v.nominees).filter((s) => s !== g.alibi);
  let best = 0;
  let sum = 0;
  for (const s of pool) {
    best = Math.max(best, v.counts[s] ?? 0);
    sum += v.counts[s] ?? 0;
  }
  // Everyone who did not raise a hand voted «Нікого»: a nominee must beat them too (critique M5).
  const nobody = Math.max(0, voteBase(g) - sum);
  if (best === 0 || best <= nobody) return { kind: 'none' };
  const top = pool.filter((s) => (v.counts[s] ?? 0) === best);
  if (top.length === 1) return { kind: 'out', seats: top };
  if (v.round === 1) return { kind: 'tie', seats: top };
  // A second tie: the same candidates → nobody; fewer → vote again.
  return top.length === v.tied.length ? { kind: 'none' } : { kind: 'tie', seats: top };
}

/** Move the vote on: a re-vote among the tied, or the result. */
export function advanceVote(g: MafiaGame): MafiaGame {
  const o = voteOutcome(g);
  const v = g.vote;
  if (!v) return g;
  // A new round has a new base: `voters` belongs to the round that just closed.
  const { voters: _voters, ...rest } = v;
  if (o.kind === 'tie') return { ...g, vote: { ...rest, round: 2, tied: o.seats, counts: {} } };
  if (o.kind === 'none') return { ...g, phase: 'morning', report: 'vote', dead: [], vote: null };
  return eliminateByVote(g, o.seats);
}

/** The vote's result: they leave, with lovers' grief, the Suicide's win and the Kamikaze's pick. */
export function eliminateByVote(g: MafiaGame, seats: number[]): MafiaGame {
  const dead: number[] = [];
  const causes: Record<number, Cause> = {};
  const kill = (s: number, why: Cause) => {
    if (!isAlive(g, s) || dead.includes(s)) return;
    dead.push(s);
    causes[s] = why;
  };
  for (const s of seats) kill(s, 'vote');
  cascade(g, dead, causes, kill, null, null, false);
  const players = g.players.map((p, i) => (dead.includes(i) ? { ...p, alive: false, out: { at: g.night, day: true, cause: causes[i]! } } : p));
  const suicide = seats.find((s) => g.players[s]!.role === 'suicide');
  let next: MafiaGame = promoteSergeant({ ...g, players, phase: 'morning', report: 'vote', dead, vote: null, suicideWon: suicide ?? g.suicideWon });
  const kam = dead.find((s) => g.players[s]!.role === 'kamikaze');
  next.kamikaze = kam !== undefined && alive(next).length > 0 ? kam : null;
  return finishIfWon(next);
}

/* ─────────────────────────── Win ─────────────────────────── */

/** Research §1.9, checked after every elimination. */
export function winner(g: MafiaGame): Winner | null {
  let m = 0;
  let k = 0;
  let o = 0;
  for (const p of g.players) {
    if (!p.alive) continue;
    if (isMafia(p.role)) m++;
    else if (p.role === 'maniac') k++;
    else o++;
  }
  if (m + k + o === 0) return 'draw';
  if (m === 0 && k === 0) return 'town';
  if (k === 1 && m + o <= 1) return 'maniac';
  if (k === 0 && m >= o) return 'mafia';
  return null;
}

/** The table stops before the end: those the town was looking for are still at large, so they have won. */
export function finishNow(g: MafiaGame): MafiaGame {
  if (g.phase === 'end') return g;
  const at = (is: (r: RoleId) => boolean) => g.players.some((p) => p.alive && is(p.role));
  return { ...g, kamikaze: null, phase: 'end', winner: winner(g) ?? (at(isMafia) ? 'mafia' : at((r) => r === 'maniac') ? 'maniac' : 'town') };
}

/** End the game if someone has won — but only once a pending Kamikaze pick is made. */
export function finishIfWon(g: MafiaGame): MafiaGame {
  if (g.kamikaze !== null) return g;
  const w = winner(g);
  return w ? { ...g, phase: 'end', winner: w } : g;
}

/** After the morning (night deaths and last words): the day starts. */
export function startDay(g: MafiaGame): MafiaGame {
  if (g.phase === 'end') return g;
  return { ...g, phase: 'day', vote: null };
}

/* ─────────────────────────── Helpers for the screens ─────────────────────────── */

/** Every role dealt in this game (for the role list shown before the deal and in rules). */
export function dealtRoles(g: MafiaGame): RoleId[] {
  return [...new Set(g.players.map((p) => p.role))];
}
