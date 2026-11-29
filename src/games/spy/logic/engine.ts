/**
 * The game as a pure state machine. No DOM, no storage, no Date.now():
 * randomness and time are passed in, so every rule is unit-testable.
 */
import { randInt, type U32Source, cryptoU32, randomId } from '../../../core/logic/random';
import { type PoolItem, sortUk } from './pool';
import { t, tn } from '../../../core/i18n';

export type Mode = 'words' | 'questions';
export type Phase = 'deal' | 'ready' | 'round' | 'reveal';
export type ListSize = 0 | 20 | 30;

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
  pool: readonly PoolItem[];
  moduleName: (id: string) => string;
  rules: Rules;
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

/** Pick an index with probability proportional to integer weights. */
function weightedIndex(weights: readonly number[], rng: U32Source): number {
  const total = weights.reduce((a, b) => a + b, 0);
  if (total <= 0) return randInt(weights.length, rng);
  let r = randInt(total, rng);
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i]!;
    if (r < 0) return i;
  }
  return weights.length - 1;
}

/** k distinct indices, weighted, without replacement. */
function weightedSample(weights: readonly number[], k: number, rng: U32Source): number[] {
  const w = weights.slice();
  const out: number[] = [];
  for (let j = 0; j < k; j++) {
    const i = weightedIndex(w, rng);
    out.push(i);
    w[i] = 0;
  }
  return out;
}

const W_NORMAL = 100;
/** Recently played locations stay possible, just much less likely. */
const W_RECENT = 15;
const W_SPY_LAST = 50;
const W_SPY_TWICE = 25;
const W_STARTER_LAST = 30;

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
  if (cfg.pool.length < 2) throw new GameError(t('spy.logic.errors.tooFewLocations'));

  const spyCount = clampSpies(cfg.spyCount, n);
  const loc = cfg.pool[weightedIndex(locationWeights(cfg.pool, history.recent), rng)]!;
  const moduleId = loc.moduleIds[randInt(loc.moduleIds.length, rng)]!;
  const moduleName = cfg.moduleName(moduleId);
  const spies = weightedSample(spyWeights(cfg.players, history.spyRounds), spyCount, rng).sort((a, b) => a - b);
  const starter = weightedIndex(
    cfg.players.map((p) => (p === history.lastStarter ? W_STARTER_LAST : W_NORMAL)),
    rng,
  );

  const modulesInPool = new Set<string>();
  for (const p of cfg.pool) for (const id of p.moduleIds) modulesInPool.add(id);
  // With a single module the theme is public anyway (it heads the location list), so the spy
  // sees it too — otherwise «Тема: Класика» vs «Тема: невідома» would expose the spy.
  const themeHint = moduleName && (modulesInPool.size === 1 || cfg.rules.spyKnowsTheme) ? moduleName : null;

  // The public list is frozen into the game: editing or hiding modules mid-round
  // must never shrink it down to the answer.
  let list: string[];
  if (cfg.rules.listSize > 0 && cfg.pool.length > cfg.rules.listSize) {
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
    location: loc.text,
    locationKey: loc.key,
    moduleName,
    themeHint,
    spiesKnowEachOther: cfg.rules.spiesKnowEachOther,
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
 * Ukrainian spy-card title, fixed at load time.
 * @deprecated Use spyTitle(): this constant does not follow a language change.
 */
export const SPY_TITLE = 'Ти шпигун';

/**
 * The card wording is built here on every call from what the saved game stores (location,
 * module name, theme hint, player names). So after a language change mid-game the wording
 * ("Тема: …", the spy title) follows the new language, while the location and module names
 * keep the language they were dealt in. That is acceptable: nothing about the roles changes.
 */
export function cardFor(g: Game, i: number): Card {
  // Civilians and spies get the same "Тема: …" line, so the small line's shape leaks nothing.
  if (!isSpy(g, i)) return { title: g.location, note: t('spy.logic.card.theme', { theme: g.moduleName || t('spy.logic.card.themeUnknown') }), spy: false };
  const others = g.spies.filter((s) => s !== i).map((s) => g.players[s]!);
  const parts: string[] = [t('spy.logic.card.theme', { theme: g.themeHint || t('spy.logic.card.themeUnknown') })];
  if (g.spiesKnowEachOther && others.length > 0) {
    parts.push(t(others.length > 1 ? 'spy.logic.card.otherSpies' : 'spy.logic.card.anotherSpy', { names: others.join(', ') }));
  }
  return { title: spyTitle(), note: parts.join(' · '), spy: true };
}

/* ─────────────────────────── Transitions ─────────────────────────── */

export function recordOpen(g: Game, i: number): Game {
  if (g.phase !== 'deal' || i !== g.dealIdx) return g;
  const opens = g.opens.slice();
  opens[i] = (opens[i] ?? 0) + 1;
  return { ...g, opens };
}

/** Next player, or the "everyone has a role" screen after the last one. */
export function dealNext(g: Game): Game {
  if (g.phase !== 'deal') return g;
  if ((g.opens[g.dealIdx] ?? 0) === 0) return g; // nobody skips their card
  if (g.dealIdx >= g.players.length - 1) return { ...g, phase: 'ready' };
  return { ...g, dealIdx: g.dealIdx + 1 };
}

export function startRound(g: Game, now: number): Game {
  if (g.phase !== 'ready') return g;
  return { ...g, phase: 'round', timerEndsAt: g.timerTotal > 0 ? now + g.timerLeft : null };
}

export function timeLeft(g: Game, now: number): number {
  if (g.timerTotal <= 0) return 0;
  if (g.timerEndsAt === null) return Math.max(0, g.timerLeft);
  return Math.max(0, g.timerEndsAt - now);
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
  return { ...g, timerEndsAt: now + g.timerLeft };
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

export function reveal(g: Game, now: number): Game {
  if (g.phase !== 'round' && g.phase !== 'ready') return g;
  return { ...g, phase: 'reveal', timerLeft: timeLeft(g, now), timerEndsAt: null };
}

/** Players whose card was opened more than once during the deal, e.g. "Гравець 3 ×2". */
export function extraOpens(g: Game): { name: string; count: number }[] {
  return g.opens.map((c, i) => ({ name: g.players[i]!, count: c })).filter((x) => x.count > 1);
}

export function rechecks(g: Game): { name: string; count: number }[] {
  return g.checks.map((c, i) => ({ name: g.players[i]!, count: c })).filter((x) => x.count > 0);
}
