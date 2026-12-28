/**
 * Mafia's saved state: the setup (`mafia:setup`) and the game in progress (`mafia:game`).
 * Every stored value is parsed defensively on boot; unusable data returns null so the core
 * keeps a copy and reports it (core/state/data.ts).
 */
import { batch, computed, effect, signal } from '@preact/signals';
import { schedule } from '../../../core/state/storage';
import { bool, int, isObj, oneOf, own, strArr, type Reader } from '../../../core/state/data';
import { presentNames, roster, NAME_MAX } from '../../../core/state/roster';
import { playersFor, rememberPeople } from '../../../core/state/table';
import { cleanLine } from '../../../core/logic/text';
import { t } from '../../../core/i18n';
import { OPTIONAL_ROLES, ROLE_IDS, ROLES, type RoleId } from '../logic/roles';
import { autoDayMinutes, lineup, MAX_PLAYERS, MIN_PLAYERS, type Lineup } from '../logic/setup';
import { createGame, dayNumber, DEFAULT_RULES, emptyChoices, MafiaError, type Chapter, type DayClock, type Deed, type HostMode, type MafiaGame, type Phase, type Rules, type Winner } from '../logic/engine';
import { releaseClock, timeLeft } from '../logic/clock';
import { LOG_MAX, passOn } from '../logic/story';

/** Day timer: 0 = off, -1 = automatic by table size, else seconds. */
export const TIMER_AUTO = -1;
export const TIMER_MAX_SEC = 30 * 60;

export interface MafiaSetup {
  useNames: boolean;
  /** Player count when names are off (the host not included). */
  count: number;
  /** 0 = recommended. */
  mafia: number;
  /** Optional roles switched on. */
  roles: RoleId[];
  host: HostMode;
  /** The narrator's voice, remembered per host mode. */
  voiceHost: boolean;
  voicePhone: boolean;
  timer: number;
  rules: Omit<Rules, 'daySeconds'>;
}

export const DEFAULT_SETUP: MafiaSetup = {
  useNames: false,
  count: 8,
  mafia: 0,
  roles: OPTIONAL_ROLES.filter((r) => ROLES[r].defaultOn),
  host: 'host',
  voiceHost: false,
  voicePhone: true,
  timer: TIMER_AUTO,
  rules: { firstNightKill: false, closed: false, lastWord: true },
};

/** A game left alone this long is not offered again. */
const GAME_MAX_AGE_MS = 12 * 60 * 60 * 1000;

/* ─────────────────────────── Parsers ─────────────────────────── */

function parseVariants(raw: unknown): MafiaSetup['rules'] {
  const d = DEFAULT_SETUP.rules;
  if (!isObj(raw)) return d;
  return {
    firstNightKill: bool(own(raw, 'firstNightKill'), d.firstNightKill),
    closed: bool(own(raw, 'closed'), d.closed),
    lastWord: bool(own(raw, 'lastWord'), d.lastWord),
  };
}

export function parseSetup(raw: unknown): MafiaSetup | null {
  if (!isObj(raw)) return null;
  const d = DEFAULT_SETUP;
  const roles = strArr(own(raw, 'roles'), 32).filter((r): r is RoleId => (OPTIONAL_ROLES as readonly string[]).includes(r));
  const timer = own(raw, 'timer');
  return {
    useNames: bool(own(raw, 'useNames'), d.useNames),
    count: int(own(raw, 'count'), MIN_PLAYERS, MAX_PLAYERS, d.count),
    mafia: int(own(raw, 'mafia'), 0, MAX_PLAYERS, d.mafia),
    roles: [...new Set(roles)],
    host: oneOf(own(raw, 'host'), ['host', 'phone'] as const, d.host),
    voiceHost: bool(own(raw, 'voiceHost'), d.voiceHost),
    voicePhone: bool(own(raw, 'voicePhone'), d.voicePhone),
    timer: timer === TIMER_AUTO ? TIMER_AUTO : int(timer, 0, TIMER_MAX_SEC, d.timer),
    rules: parseVariants(own(raw, 'rules')),
  };
}

const PHASES: readonly Phase[] = ['deal', 'handoff', 'night', 'morning', 'day', 'vote', 'end'];
const WINNERS: readonly Winner[] = ['town', 'mafia', 'maniac', 'draw'];
const CAUSES = ['mafia', 'maniac', 'vote', 'lover', 'courtesan', 'kamikaze', 'left'] as const;

const seat = (v: unknown, n: number): number | null => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < n ? v : null);
const seatOrNull = (v: unknown, n: number): number | null | undefined => (v === null ? null : (seat(v, n) ?? undefined));
const pair = (v: unknown, n: number): [number, number] | null => {
  if (!Array.isArray(v) || v.length !== 2) return null;
  const a = seat(v[0], n);
  const b = seat(v[1], n);
  return a !== null && b !== null && a !== b ? [a, b] : null;
};
function seatMap(v: unknown, n: number): Record<number, number> {
  const out: Record<number, number> = {};
  if (!isObj(v)) return out;
  for (const [k, x] of Object.entries(v)) {
    const s = seat(Number(k), n);
    const to = seat(x, n);
    if (s !== null && to !== null) out[s] = to;
  }
  return out;
}

const seats = (v: unknown, n: number, max = n): number[] => (Array.isArray(v) ? v.slice(0, max).map((x) => seat(x, n)).filter((x): x is number => x !== null) : []);

/** What has happened so far. A line that makes no sense is left out; the game goes on without it. */
function parseLog(raw: unknown, n: number): Chapter[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const chapters: Chapter[] = [];
  for (const c of raw.slice(-LOG_MAX)) {
    if (!isObj(c)) continue;
    const deeds: Deed[] = [];
    const rawDeeds = own(c, 'deeds');
    for (const d of Array.isArray(rawDeeds) ? rawDeeds.slice(0, 16) : []) {
      const role = isObj(d) ? own(d, 'role') : undefined;
      if (!isObj(d) || !(ROLE_IDS as readonly string[]).includes(role as string)) continue;
      const to = seats(own(d, 'to'), n, 2);
      const yes = own(d, 'yes');
      if (to.length) deeds.push({ role: role as RoleId, to, ...(typeof yes === 'boolean' ? { yes } : {}) });
    }
    const out: Chapter['out'] = [];
    const rawOut = own(c, 'out');
    for (const o of Array.isArray(rawOut) ? rawOut.slice(0, n) : []) {
      if (!isObj(o)) continue;
      const s = seat(own(o, 'seat'), n);
      const cause = own(o, 'cause');
      if (s !== null && (CAUSES as readonly string[]).includes(cause as string)) out.push({ seat: s, cause: cause as Chapter['out'][number]['cause'] });
    }
    chapters.push({ n: int(own(c, 'n'), 0, 999, 0), day: bool(own(c, 'day'), false), deeds, out });
  }
  return chapters;
}

/** Nobody saw a clock tick while the game was closed: it stands where it was. */
function parseClock(raw: unknown, now: number): DayClock | undefined {
  if (!isObj(raw)) return undefined;
  const ends = own(raw, 'ends');
  const away = own(raw, 'away');
  const max = TIMER_MAX_SEC * 2000;
  const kept = int(own(raw, 'left'), 0, max, 0);
  if (typeof ends !== 'number' || !Number.isFinite(ends)) return own(raw, 'held') === true && kept > 0 ? { left: kept, ends: null, held: true } : { left: kept, ends: null };
  const seen = typeof away === 'number' && Number.isFinite(away) ? away : now;
  return { left: Math.round(timeLeft({ left: kept, ends }, seen)), ends: null };
}

/** A saved game, or null when it is unusable (then it is not resumed). */
export function parseGame(raw: unknown, now = Date.now()): MafiaGame | null {
  if (!isObj(raw) || own(raw, 'v') !== 1) return null;
  const createdAt = own(raw, 'createdAt');
  if (typeof createdAt !== 'number' || now - createdAt > GAME_MAX_AGE_MS) return null;
  const ps = own(raw, 'players');
  if (!Array.isArray(ps) || ps.length < MIN_PLAYERS || ps.length > MAX_PLAYERS) return null;
  const n = ps.length;
  const players: MafiaGame['players'] = [];
  for (const p of ps) {
    if (!isObj(p)) return null;
    const typed = cleanLine(own(p, 'name'), NAME_MAX + 4);
    // The seat's own name keeps its no-break space, which cleaning takes for a careless one.
    const seat = defaultName(players.length);
    const name = typed === cleanLine(seat, NAME_MAX + 4) ? seat : typed;
    const role = own(p, 'role');
    if (!name || !(ROLE_IDS as readonly string[]).includes(role as string)) return null;
    const out = own(p, 'out');
    let o: MafiaGame['players'][number]['out'];
    if (isObj(out)) {
      const cause = own(out, 'cause');
      if (!(CAUSES as readonly string[]).includes(cause as string)) return null;
      o = { at: int(own(out, 'at'), 0, 999, 0), day: bool(own(out, 'day'), false), cause: cause as (typeof CAUSES)[number] };
    }
    players.push({ name, role: role as RoleId, alive: bool(own(p, 'alive'), true), ...(o ? { out: o } : {}) });
  }
  const phase = own(raw, 'phase');
  if (!(PHASES as readonly string[]).includes(phase as string)) return null;
  const host = own(raw, 'host');
  if (host !== 'host' && host !== 'phone') return null;
  const rulesRaw = own(raw, 'rules');
  const v = parseVariants(rulesRaw);
  const rules: Rules = { ...v, daySeconds: isObj(rulesRaw) ? int(own(rulesRaw, 'daySeconds'), 0, TIMER_MAX_SEC, 0) : 0 };
  const c = own(raw, 'choices');
  const cc = isObj(c) ? c : {};
  const opt = (k: string) => seat(own(cc, k), n) ?? undefined;
  const choices: MafiaGame['choices'] = { mafia: seatMap(own(cc, 'mafia'), n), cover: seatMap(own(cc, 'cover'), n) };
  for (const k of ['courtesan', 'don', 'maniac', 'doctor', 'bodyguard', 'commissar'] as const) {
    const x = opt(k);
    if (x !== undefined) choices[k] = x;
  }
  const j = pair(own(cc, 'journalist'), n);
  if (j) choices.journalist = j;
  const cu = pair(own(cc, 'cupid'), n);
  if (cu) choices.cupid = cu;
  const voteRaw = own(raw, 'vote');
  let vote: MafiaGame['vote'] = null;
  if (isObj(voteRaw)) {
    const nominees = seats(own(voteRaw, 'nominees'), n);
    const tied = seats(own(voteRaw, 'tied'), n);
    const counts: Record<number, number> = {};
    const rc = own(voteRaw, 'counts');
    if (isObj(rc)) for (const [k, x] of Object.entries(rc)) {
      const s = Number(k);
      if (seat(s, n) !== null && typeof x === 'number') counts[s] = int(x, 0, n, 0);
    }
    // Version 1.5 had a third round, «чи залишають гру всі?»: those games vote among the tied once more.
    const round = own(voteRaw, 'round');
    vote = { nominees: [...new Set(nominees)], counts, round: (round === 2 || round === 3) && tied.length > 0 ? 2 : 1, tied: [...new Set(tied)] };
  }
  const order = seats(own(raw, 'order'), n);
  const dead = seats(own(raw, 'dead'), n);
  const opens = Array.isArray(own(raw, 'opens')) ? (own(raw, 'opens') as unknown[]).slice(0, n).map((x) => int(x, 0, 999, 0)) : [];
  while (opens.length < n) opens.push(0);
  const winner = own(raw, 'winner');
  const id = own(raw, 'id');
  // Repair states that cannot happen (a hand-edited or half-written save): never an empty screen.
  let ph = phase as Phase;
  const livingSeats = new Set(players.flatMap((p, i) => (p.alive ? [i] : [])));
  if (vote) {
    vote.nominees = vote.nominees.filter((s) => livingSeats.has(s));
    vote.tied = vote.tied.filter((s) => livingSeats.has(s));
    if (vote.round === 2 && vote.tied.length === 0) vote = { ...vote, round: 1, counts: {} };
  }
  if (ph === 'vote' && !vote) ph = 'day';
  let kam = seatOrNull(own(raw, 'kamikaze'), n) ?? null;
  if (kam !== null && (players[kam]!.alive || players[kam]!.role !== 'kamikaze' || livingSeats.size === 0)) kam = null;
  const win = (WINNERS as readonly string[]).includes(winner as string) ? (winner as Winner) : null;
  if (ph === 'end' && !win) return null;
  const log = parseLog(own(raw, 'log'), n);
  const clock = parseClock(own(raw, 'clock'), now);
  return {
    v: 1,
    id: typeof id === 'string' && /^[a-z0-9-]{1,64}$/.test(id) ? id : 'm-restored',
    createdAt: Math.min(createdAt, now), // the phone's clock may have been set back
    host,
    voice: host === 'phone' ? true : bool(own(raw, 'voice'), false),
    seats: bool(own(raw, 'seats'), false),
    rules,
    players,
    phase: ph,
    dealIdx: int(own(raw, 'dealIdx'), 0, n - 1, 0),
    opens,
    night: int(own(raw, 'night'), 0, 999, 0),
    order: [...new Set(order)],
    step: int(own(raw, 'step'), 0, 999, 0),
    choices,
    lovers: pair(own(raw, 'lovers'), n),
    doctorLast: seatOrNull(own(raw, 'doctorLast'), n) ?? null,
    doctorSelfUsed: bool(own(raw, 'doctorSelfUsed'), false),
    courtesanLast: seatOrNull(own(raw, 'courtesanLast'), n) ?? null,
    bodyguardLast: seatOrNull(own(raw, 'bodyguardLast'), n) ?? null,
    alibi: seatOrNull(own(raw, 'alibi'), n) ?? null,
    sergeantPromoted: bool(own(raw, 'sergeantPromoted'), false),
    dead: [...new Set(dead)],
    report: own(raw, 'report') === 'vote' ? 'vote' : 'dawn',
    kamikaze: kam,
    vote,
    suicideWon: seatOrNull(own(raw, 'suicideWon'), n) ?? null,
    winner: win,
    ...(log ? { log } : {}),
    ...(ph === 'end' && own(raw, 'news') === true ? { news: true as const } : {}),
    ...(clock && rules.daySeconds > 0 && (ph === 'day' || ph === 'vote') ? { clock } : {}),
  };
}

/** The saved game of this phone. Games of version 1.5 are brought up to date. */
export function parseSaved(raw: unknown, now = Date.now()): MafiaGame | null {
  const g = parseGame(raw, now);
  if (!g) return null;
  // That night called the dead too, so its steps had other numbers: it starts over.
  if (g.phase === 'night' && !g.log) return { ...g, step: 0, choices: emptyChoices() };
  // The town voted for nominees only; now anybody may be voted out, and the hands are counted for all.
  if (g.phase === 'vote' && g.vote?.round === 1) return { ...g, vote: { ...g.vote, nominees: g.players.flatMap((p, i) => (p.alive ? [i] : [])) } };
  if (g.phase === 'day' && !g.clock && g.rules.daySeconds > 0) return { ...g, clock: { left: g.rules.daySeconds * 1000, ends: null } };
  return g;
}

/* ─────────────────────────── State ─────────────────────────── */

export const setup = signal<MafiaSetup>(DEFAULT_SETUP);
export const game = signal<MafiaGame | null>(null);

let persisting = false;

export function bootMafia(raw: ReadonlyMap<string, string>, read: Reader): void {
  batch(() => {
    setup.value = read('mafia:setup', parseSetup) ?? DEFAULT_SETUP;
    // An expired or invalid game is dropped quietly, not reported as corruption.
    const g = raw.get('mafia:game');
    let parsed: MafiaGame | null = null;
    try {
      parsed = g ? parseSaved(JSON.parse(g)) : null;
    } catch {
      parsed = null;
    }
    game.value = parsed;
  });
  if (persisting) return;
  persisting = true;
  effect(() => {
    const v = setup.value;
    schedule('mafia:setup', () => v);
  });
  effect(() => {
    const v = game.value;
    schedule('mafia:game', () => v ?? undefined, 0);
  });
}

export function resetMafia(): void {
  batch(() => {
    setup.value = DEFAULT_SETUP;
    game.value = null;
  });
}

/* ─────────────────────────── Setup ─────────────────────────── */

export function patchSetup(patch: Partial<MafiaSetup>): void {
  setup.value = { ...setup.value, ...patch };
}

/** Somebody changed the number by hand: every game of the evening may use it. A host is at the table too. */
export function setCount(count: number): void {
  patchSetup({ count });
  rememberPeople(setup.value.count, hosts());
}

const hosts = () => (setup.value.host === 'host' ? 1 : 0);

/** A new game: as many as there are people tonight, the host among them. */
export function seatTable(): void {
  const n = playersFor(MIN_PLAYERS, MAX_PLAYERS, hosts());
  if (n !== null && n !== setup.value.count) patchSetup({ count: n });
}

/** Whoever leads is not dealt a card: the people at the table stay the same, the players do not. */
export function setHost(host: HostMode): void {
  patchSetup({ host });
  seatTable();
}

export function toggleRole(r: RoleId, on: boolean): void {
  const cur = setup.value.roles.filter((x) => x !== r);
  patchSetup({ roles: on ? OPTIONAL_ROLES.filter((x) => x === r || cur.includes(x)) : cur });
}

export function defaultName(i: number): string {
  return t('mafia.setup.defaultName', { n: i + 1 });
}

/** Names of tonight's players in seating order (the host not included). */
export const players = computed<string[]>(() => {
  const s = setup.value;
  if (!s.useNames) return Array.from({ length: s.count }, (_, i) => defaultName(i));
  return presentNames(roster.value, MAX_PLAYERS);
});

export const table = computed<Lineup>(() => {
  const s = setup.value;
  return lineup(Math.max(MIN_PLAYERS, players.value.length), new Set(s.roles), s.mafia);
});

export function daySecondsFor(s: MafiaSetup, n: number): number {
  if (s.timer === TIMER_AUTO) return autoDayMinutes(n) * 60;
  return s.timer;
}

/** «Телефон» always speaks: it hosts an eyes-closed night (review M3). */
export function voiceOn(s: MafiaSetup = setup.value): boolean {
  return s.host === 'host' ? s.voiceHost : true;
}

export class SetupError extends Error {}

export function startGame(now = Date.now()): MafiaGame {
  const names = players.value;
  if (names.length < MIN_PLAYERS) throw new SetupError(t('mafia.setup.tooFew', { n: MIN_PLAYERS }));
  if (names.length > MAX_PLAYERS) throw new SetupError(t('mafia.setup.tooMany', { n: MAX_PLAYERS }));
  const s = setup.value;
  const l = lineup(names.length, new Set(s.roles), s.mafia);
  try {
    const g = createGame(names, l.roles, s.host, { ...DEFAULT_RULES, ...s.rules, daySeconds: daySecondsFor(s, names.length) }, now, undefined, {
      voice: voiceOn(s),
      seats: !s.useNames,
    });
    undoStack.value = [];
    game.value = { ...g, log: [] };
    return game.value;
  } catch (e) {
    throw e instanceof MafiaError ? new SetupError(t('mafia.setup.startFailed')) : e;
  }
}

/** What a backup keeps: the setup. The parser is the one of the boot. */
export function backupMafia(): unknown {
  return { v: 1, setup: setup.value };
}

export function restoreMafia(raw: unknown): void {
  const s = isObj(raw) ? parseSetup(own(raw, 'setup')) : null;
  if (s) setup.value = s;
}

/** Won, and the news that decided it has been read out: nothing is left to continue. */
export const isOver = (g: MafiaGame): boolean => g.phase === 'end' && !g.news;

export function setGame(g: MafiaGame | null): void {
  game.value = g;
}

/** Earlier states for «Назад» (in memory only; a reload forgets them). */
export const undoStack = signal<MafiaGame[]>([]);
const UNDO_MAX = 10;

/** A step the holder confirmed: it can be undone with «Назад». */
export function commit(next: MafiaGame): void {
  const cur = game.value;
  if (cur && cur !== next) undoStack.value = [...undoStack.value, cur].slice(-UNDO_MAX);
  game.value = next;
}

export function undo(): void {
  const st = undoStack.value;
  const prev = st[st.length - 1];
  if (!prev) return;
  const cur = game.value;
  // Time does not go back: within a day the clock keeps what it shows now.
  const clock = cur?.clock && prev.clock && dayNumber(cur) === dayNumber(prev) ? cur.clock : prev.clock;
  undoStack.value = st.slice(0, -1);
  const next = clock ? { ...prev, clock } : prev;
  // The vote had stopped it: back in the talk it goes on.
  game.value = next.phase === 'day' ? releaseClock(next, Date.now()) : next;
}

/** «Передати» or «Сховати»: a hand-over cannot be undone. */
export function passCard(): void {
  clearUndo();
  if (game.value) game.value = passOn(game.value, Date.now());
}

export function clearUndo(): void {
  undoStack.value = [];
}

export function endGame(): void {
  game.value = null;
  undoStack.value = [];
}
