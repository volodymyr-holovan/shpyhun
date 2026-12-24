/**
 * The game as a pure state machine. No DOM, no storage, no Date.now():
 * randomness and time are passed in, so every rule is unit-testable.
 */
import { randInt, type U32Source, cryptoU32, randomId, weightedIndex, weightedSample } from '../../../core/logic/random';
import { type PoolItem, sortUk } from './pool';
import { t, tn } from '../../../core/i18n';

/** `near` is «Схоже слово» (docs/concepts/14-near-word.md): everybody has a word, the spy's is a little different. */
export type Mode = 'words' | 'questions' | 'near';
/**
 * `ready`: everybody has a role and the round has not begun. Since 1.6 one phone never stops there (the
 * last «Сховати» opens the round); online rooms still pass through it, and versions before 1.6 sent it.
 * `vote`: the table points at somebody, and the two answers lie closed on the screen (one phone only).
 */
export type Phase = 'deal' | 'ready' | 'round' | 'vote' | 'reveal';
export type ListSize = 0 | 20 | 30;
/** Locations on the table when the sets hold more: enough to hide in, few enough to guess from. */
export const TABLE_LIST = 24;
/** The app was away longer than this while the clock ran: the round is stopped at the moment it was left. */
export const AWAY_MS = 20_000;

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 99;

export interface Rules {
  /** Spy sees the module name (only meaningful when the pool spans 2+ modules). */
  spyKnowsTheme: boolean;
  /** With 2+ spies, each spy sees the others. */
  spiesKnowEachOther: boolean;
  /** Players may re-check their role mid-round (publicly counted). */
  allowRecheck: boolean;
  /** 0 = the whole pool is the public list; otherwise a random subset that contains the answer. */
  listSize: ListSize;
}

export const DEFAULT_RULES: Rules = { spyKnowsTheme: false, spiesKnowEachOther: false, allowRecheck: true, listSize: 0 };

export interface History {
  /** Location keys, most recent first. */
  recent: string[];
  /** Spy labels of the last rounds, most recent first (max 2 rounds kept). */
  spyRounds: string[][];
  lastStarter: string | null;
}

export const EMPTY_HISTORY: History = { recent: [], spyRounds: [], lastStarter: null };
export const RECENT_CAP = 300;

export interface GameConfig {
  mode: Mode;
  /** Player labels in seating order. */
  players: string[];
  spyCount: number;
  /** Not used by `near`, which draws from `pairs`. */
  pool: readonly PoolItem[];
  pairs?: readonly (readonly [string, string])[];
  moduleName: (id: string) => string;
  /** `listSize`: any number here; the setup only ever stores 0, 20 or 30. */
  rules: Omit<Rules, 'listSize'> & { listSize: number };
  /** 0 = no timer. */
  timerMs: number;
}

export interface Game {
  v: 1;
  id: string;
  createdAt: number;
  mode: Mode;
  players: string[];
  spies: number[];
  location: string;
  /** `near`: the spies' own word; `location` is everybody else's. */
  near: string | null;
  locationKey: string;
  moduleName: string;
  /** Shown on spy cards when the theme rule applies; null otherwise. */
  themeHint: string | null;
  spiesKnowEachOther: boolean;
  allowRecheck: boolean;
  /** Public list for this round when a subset was drawn; null = whole pool of `moduleIds`. */
  list: string[] | null;
  moduleIds: string[];
  starter: number;
  phase: Phase;
  dealIdx: number;
  /** How many times each card was opened during the deal. */
  opens: number[];
  /** Mid-round role re-checks per player. */
  checks: number[];
  timerTotal: number;
  /** Epoch ms when the timer runs out; null while paused / not started. */
  timerEndsAt: number | null;
  /** Remaining ms while paused / not started. */
  timerLeft: number;
  /** Somebody has started the clock (it waits for a tap after the deal). */
  clockStarted: boolean;
  /** When the app went to the background with the clock running (null: it is on screen). */
  awayAt: number | null;
  /** The clock was stopped because nobody was there; when it would have run out otherwise. */
  awayEndsAt: number | null;
  /** The clock ran when the vote was called: it goes on if the table returns to talking. */
  voteResume: boolean;
  /** The two answers of the last screen, opened in any order. */
  shownSpy: boolean;
  shownPlace: boolean;
}

export class GameError extends Error {}

/* ─────────────────────────── Helpers ─────────────────────────── */

/** Recommended spies: 3–8 → 1, 9–14 → 2, 15–22 → 3, 23–32 → 4, then +1 per 10 players. */
export function autoSpies(n: number): number {
  if (n <= 8) return 1;
  if (n <= 14) return 2;
  if (n <= 22) return 3;
  if (n <= 32) return 4;
  return Math.min(maxSpies(n), 4 + Math.ceil((n - 32) / 10));
}

/** Civilians must outnumber spies at least two to one (3 players: one spy). */
export function maxSpies(n: number): number {
  return Math.max(1, Math.floor((n - 1) / 3));
}

export function clampSpies(spies: number, n: number): number {
  const s = Number.isFinite(spies) ? Math.round(spies) : 1;
  return Math.min(Math.max(1, s), maxSpies(n));
}

/** Recommended round length in minutes for the question mode: 6 + (n−4)/2, 6…20. */
export function autoTimerMinutes(mode: Mode, n: number): number {
  if (mode === 'questions') return Math.min(20, Math.max(6, Math.round(6 + (n - 4) / 2)));
  return Math.min(15, Math.max(3, n));
}

const W_NORMAL = 100;
/** Recently played locations stay possible, just much less likely. */
const W_RECENT = 15;
const W_SPY_LAST = 50;
const W_SPY_TWICE = 25;
const W_STARTER_LAST = 30;
/** In associations the first word leans on nothing, so a spy opens the round half as often. Not never: that would clear the starter. */
const STARTER_SPY = 0.5;

/** Weight per pool item: the most recent ⌊pool/2⌋ played locations get W_RECENT. */
export function locationWeights(pool: readonly PoolItem[], recent: readonly string[]): number[] {
  const inPool = new Set(pool.map((p) => p.key));
  const budget = Math.floor(pool.length / 2);
  const soft = new Set<string>();
  for (const k of recent) {
    if (soft.size >= budget) break;
    if (inPool.has(k)) soft.add(k);
  }
  return pool.map((p) => (soft.has(p.key) ? W_RECENT : W_NORMAL));
}

export function spyWeights(players: readonly string[], spyRounds: readonly string[][]): number[] {
  const last = new Set(spyRounds[0] ?? []);
  const before = new Set(spyRounds[1] ?? []);
  return players.map((p) => (last.has(p) ? (before.has(p) ? W_SPY_TWICE : W_SPY_LAST) : W_NORMAL));
}

/* ─────────────────────────── Create ─────────────────────────── */

export function createGame(
  cfg: GameConfig,
  history: History,
  now: number,
  rng: U32Source = cryptoU32,
): { game: Game; history: History } {
  const n = cfg.players.length;
  if (n < MIN_PLAYERS || n > MAX_PLAYERS) throw new GameError(t('spy.logic.errors.playerRange', { min: MIN_PLAYERS, players: tn('core.units.player', MAX_PLAYERS) }));
  const pairs = cfg.mode === 'near' ? (cfg.pairs ?? []) : null;
  const pool: readonly PoolItem[] = pairs ? pairs.map((p) => ({ key: `~${p.join('/')}`, text: p[0], moduleIds: [] })) : cfg.pool;
  if (pool.length < 2) throw new GameError(t('spy.logic.errors.tooFewLocations'));

  const spyCount = clampSpies(cfg.spyCount, n);
  const at = weightedIndex(locationWeights(pool, history.recent), rng);
  const loc = pool[at]!;
  // Either word of a pair may be the spy's.
  const pair = pairs ? (randInt(2, rng) ? pairs[at]! : ([pairs[at]![1], pairs[at]![0]] as const)) : null;
  const moduleName = pair ? '' : cfg.moduleName(loc.moduleIds[randInt(loc.moduleIds.length, rng)]!);
  const spies = weightedSample(spyWeights(cfg.players, history.spyRounds), spyCount, rng).sort((a, b) => a - b);
  const starter = weightedIndex(
    cfg.players.map((p, i) => (p === history.lastStarter ? W_STARTER_LAST : W_NORMAL) * (cfg.mode === 'words' && spies.includes(i) ? STARTER_SPY : 1)),
    rng,
  );

  const modulesInPool = new Set<string>();
  for (const p of pool) for (const id of p.moduleIds) modulesInPool.add(id);
  // With a single module the theme is public anyway (it heads the location list), so the spy
  // sees it too — otherwise «Тема: Класика» vs «Тема: невідома» would expose the spy.
  const themeHint = moduleName && (modulesInPool.size === 1 || cfg.rules.spyKnowsTheme) ? moduleName : null;

  // The public list is frozen into the game: editing or hiding modules mid-round
  // must never shrink it down to the answer.
  let list: string[] | null;
  // Two words on a list would tell the spy everything.
  if (pair) list = null;
  else if (cfg.rules.listSize > 0 && cfg.pool.length > cfg.rules.listSize) {
    const others = cfg.pool.filter((p) => p.key !== loc.key);
    const picked = weightedSample(others.map(() => 1), cfg.rules.listSize - 1, rng).map((i) => others[i]!.text);
    list = sortUk([...picked, loc.text]);
  } else list = sortUk(cfg.pool.map((p) => p.text));

  const game: Game = {
    v: 1,
    id: randomId('g'),
    createdAt: now,
    mode: cfg.mode,
    players: cfg.players.slice(),
    spies,
    location: pair ? pair[0] : loc.text,
    near: pair ? pair[1] : null,
    locationKey: loc.key,
    moduleName,
    themeHint,
    spiesKnowEachOther: !pair && cfg.rules.spiesKnowEachOther,
    allowRecheck: cfg.rules.allowRecheck,
    list,
    moduleIds: [...modulesInPool],
    starter,
    phase: 'deal',
    dealIdx: 0,
    opens: new Array<number>(n).fill(0),
    checks: new Array<number>(n).fill(0),
    timerTotal: cfg.timerMs,
    timerEndsAt: null,
    timerLeft: cfg.timerMs,
    clockStarted: false,
    awayAt: null,
    awayEndsAt: null,
    voteResume: false,
    shownSpy: false,
    shownPlace: false,
  };

  const nextHistory: History = {
    recent: [loc.key, ...history.recent.filter((k) => k !== loc.key)].slice(0, RECENT_CAP),
    spyRounds: [spies.map((i) => cfg.players[i]!), ...history.spyRounds].slice(0, 2),
    lastStarter: cfg.players[starter]!,
  };
  return { game, history: nextHistory };
}

/* ─────────────────────────── Cards ─────────────────────────── */

export interface Card {
  /** Big line. */
  title: string;
  /** Small line — always present, so spy and civilian cards have the same shape. */
  note: string;
  /** Explicit role flag — never infer it from the text (a module could contain «Ти шпигун»). */
  spy: boolean;
}

export function isSpy(g: Game, i: number): boolean {
  return g.spies.includes(i);
}

/** Title of every spy card in the current language (the role card shows it at the same size and line count as a location). */
export function spyTitle(): string {
  return t('spy.logic.card.spyTitle');
}

/**
 * The card wording is built here on every call from what the saved game stores (location,
 * module name, theme hint, player names). So after a language change mid-game the wording
 * ("Набір «…»", the spy title) follows the new language, while the location and module names
 * keep the language they were dealt in. That is acceptable: nothing about the roles changes.
 */
export function cardFor(g: Game, i: number): Card {
  // Nobody is told who the spy is, the spy included: the cards differ in the word and in nothing else.
  if (g.near !== null) return { title: isSpy(g, i) ? g.near : g.location, note: t('spy.logic.card.near'), spy: false };
  // Civilians and spies get the same line about the set, so the small print's shape leaks nothing.
  const set = (name: string | null) => (name ? t('spy.logic.card.theme', { theme: name }) : t('spy.logic.card.themeUnknown'));
  if (!isSpy(g, i)) return { title: g.location, note: set(g.moduleName), spy: false };
  const others = g.spies.filter((s) => s !== i).map((s) => g.players[s]!);
  const parts = [set(g.themeHint)];
  if (g.spiesKnowEachOther && others.length > 0) {
    parts.push(t(others.length > 1 ? 'spy.logic.card.otherSpies' : 'spy.logic.card.anotherSpy', { names: others.join(', ') }));
  }
  return { title: spyTitle(), note: parts.join('. '), spy: true };
}

/* ─────────────────────────── Transitions ─────────────────────────── */

export function recordOpen(g: Game, i: number): Game {
  if (g.phase !== 'deal' || i !== g.dealIdx) return g;
  const opens = g.opens.slice();
  opens[i] = (opens[i] ?? 0) + 1;
  return { ...g, opens };
}

/** Next player; after the last one the round begins (its clock waits for a tap). */
export function dealNext(g: Game): Game {
  if (g.phase !== 'deal') return g;
  if ((g.opens[g.dealIdx] ?? 0) === 0) return g; // nobody skips their card
  if (g.dealIdx >= g.players.length - 1) return { ...g, phase: 'round', timerEndsAt: null };
  return { ...g, dealIdx: g.dealIdx + 1 };
}

/** The round with its clock running at once (online: everybody has looked at their card). */
export function startRound(g: Game, now: number): Game {
  if (g.phase !== 'ready') return g;
  return { ...g, phase: 'round', clockStarted: true, timerEndsAt: g.timerTotal > 0 ? now + g.timerLeft : null };
}

/** The round is open but its clock has not been started yet. */
export function clockWaits(g: Game): boolean {
  return g.phase === 'round' && g.timerTotal > 0 && !g.clockStarted;
}

export function timeLeft(g: Game, now: number): number {
  if (g.timerTotal <= 0) return 0;
  if (g.timerEndsAt === null) return Math.max(0, g.timerLeft);
  // Never more than the round has, whatever happened to the phone's own clock.
  return Math.min(g.timerTotal, Math.max(0, g.timerEndsAt - now));
}

export function isTimerRunning(g: Game): boolean {
  return g.phase === 'round' && g.timerEndsAt !== null;
}

export function pauseTimer(g: Game, now: number): Game {
  if (!isTimerRunning(g)) return g;
  return { ...g, timerEndsAt: null, timerLeft: timeLeft(g, now) };
}

export function resumeTimer(g: Game, now: number): Game {
  if (g.phase !== 'round' || g.timerTotal <= 0 || g.timerEndsAt !== null || g.timerLeft <= 0) return g;
  return { ...g, clockStarted: true, timerEndsAt: now + g.timerLeft, awayEndsAt: null };
}

export function addMinute(g: Game, now: number): Game {
  if (g.phase !== 'round' || g.timerTotal <= 0) return g;
  const left = timeLeft(g, now) + 60_000;
  const wasRunning = g.timerEndsAt !== null || timeLeft(g, now) === 0;
  return { ...g, timerTotal: Math.max(g.timerTotal, left), timerLeft: left, timerEndsAt: wasRunning ? now + left : null };
}

export function recordCheck(g: Game, i: number): Game {
  if (g.phase !== 'round' || !g.allowRecheck || i < 0 || i >= g.players.length) return g;
  const checks = g.checks.slice();
  checks[i] = (checks[i] ?? 0) + 1;
  return { ...g, checks };
}

/* A phone that was put away does not eat the round. */

/** The app left the screen. */
export function goAway(g: Game, now: number): Game {
  return isTimerRunning(g) && !g.awayAt ? { ...g, awayAt: now } : g;
}

/** It is back: after a short glance the clock has simply gone on, after a long absence it stands where it was left. */
export function comeBack(g: Game, now: number): Game {
  if (!g.awayAt) return g;
  const back = { ...g, awayAt: null };
  if (!isTimerRunning(g) || now - g.awayAt < AWAY_MS) return back;
  const left = Math.max(0, g.timerEndsAt! - g.awayAt);
  return left > 0 ? { ...back, timerEndsAt: null, timerLeft: left, awayEndsAt: g.timerEndsAt } : back;
}

/** «Час ішов»: the table played on without the phone, so the clock is taken as if it had never stopped. */
export function countAbsence(g: Game, now: number): Game {
  if (g.phase !== 'round' || !g.awayEndsAt) return g;
  const left = Math.max(0, g.awayEndsAt - now);
  return { ...g, awayEndsAt: null, timerLeft: left, timerEndsAt: left > 0 ? g.awayEndsAt : null };
}

/* The end of a round. The app does not judge: it holds the two answers until somebody turns them over. */

export function callVote(g: Game, now: number): Game {
  if (g.phase !== 'round') return g;
  return { ...g, phase: 'vote', voteResume: isTimerRunning(g) && timeLeft(g, now) > 0, timerLeft: timeLeft(g, now), timerEndsAt: null, awayAt: null, awayEndsAt: null, shownSpy: false, shownPlace: false };
}

/** «Ще поговоримо»: possible only while both answers are closed. */
export function backToTalk(g: Game, now: number): Game {
  if (g.phase !== 'vote' || g.shownSpy || g.shownPlace) return g;
  return { ...g, phase: 'round', timerEndsAt: g.voteResume && g.timerLeft > 0 ? now + g.timerLeft : null };
}

/** Turn an answer over; with both open the round is finished. */
export function openAnswer(g: Game, which: 'spy' | 'place'): Game {
  if (g.phase !== 'vote') return g;
  const next = which === 'spy' ? { ...g, shownSpy: true } : { ...g, shownPlace: true };
  return next.shownSpy && next.shownPlace ? { ...next, phase: 'reveal' } : next;
}

/** Everything open at once (online: every phone shows the end together). */
export function reveal(g: Game, now: number): Game {
  if (g.phase !== 'round' && g.phase !== 'ready' && g.phase !== 'vote') return g;
  return { ...g, phase: 'reveal', timerLeft: timeLeft(g, now), timerEndsAt: null };
}

/** A player without a name writes it on the cover, before the card is opened. Names stay unique. */
export function renameSeat(g: Game, i: number, name: string): Game {
  if (g.phase !== 'deal' || i !== g.dealIdx || (g.opens[i] ?? 0) > 0 || !name) return g;
  const taken = new Set(g.players.filter((_, k) => k !== i).map((p) => p.toLocaleLowerCase('uk')));
  let unique = name;
  for (let k = 2; taken.has(unique.toLocaleLowerCase('uk')); k++) unique = `${name} ${k}`;
  const players = g.players.slice();
  players[i] = unique;
  return { ...g, players };
}

/** Players whose card was opened more than once during the deal, e.g. "Гравець 3 ×2". */
export function extraOpens(g: Game): { name: string; count: number }[] {
  return g.opens.map((c, i) => ({ name: g.players[i]!, count: c })).filter((x) => x.count > 1);
}

export function rechecks(g: Game): { name: string; count: number }[] {
  return g.checks.map((c, i) => ({ name: g.players[i]!, count: c })).filter((x) => x.count > 0);
}
