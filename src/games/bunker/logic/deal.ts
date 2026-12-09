/**
 * «Бункер» deal (docs/concepts/09-bunker.md §6.2), pure with the RNG injected: the pool from the
 * active modules under the content policy, a bounded constructive balance with a relaxing fallback,
 * forms resolved by sex, the age and body detail, and every text frozen into the game.
 */
import { dedupeKey } from '../../../core/logic/text';
import { cryptoU32, randInt, type U32Source } from '../../../core/logic/random';
import { TRAIT_CATS } from '../content/lint';
import { EXCLUDED_TAGS, isExcluded, isWarTagged, warHits } from '../content/policy';
import { forms, type BunkerModule, type Catastrophe, type Trait, type TraitCat, type Value } from './content';
import { exclusionPlan, FEATURES_TOTAL, MAX_PLAYERS, MIN_PLAYERS, places, ROUNDS, THREATS, TRAITS, type PlanKind } from './rules';
import type { BunkerGame, Sex } from './engine';

/** A trait in the pool, with its duplicate key. */
export interface PoolTrait extends Trait {
  key: string;
}
export interface PoolCatastrophe extends Catastrophe {
  key: string;
  /** historyKey of the title. */
  hkey: string;
}
export interface PoolLine {
  t: string;
  key: string;
  hkey: string;
}

export interface Pool {
  traits: Record<TraitCat, PoolTrait[]>;
  catastrophe: PoolCatastrophe[];
  feature: PoolLine[];
  threat: PoolLine[];
}

/**
 * Merge the active modules into one pool: duplicates across modules (by every form) are kept once,
 * excluded catastrophes are filtered by tag, and any other text that hits the war lint is dropped
 * while war is excluded (built-ins never do; this guards stored and imported data).
 */
export function buildPool(modules: readonly BunkerModule[], excluded: readonly string[] = EXCLUDED_TAGS): Pool {
  const lint = excluded.includes('війна');
  const clean = (...texts: string[]) => !lint || texts.every((s) => warHits(s).length === 0);
  const traits = Object.fromEntries(TRAIT_CATS.map((c) => [c, [] as PoolTrait[]])) as Record<TraitCat, PoolTrait[]>;
  const seen = new Map<string, Set<string>>();
  const fresh = (cat: string, keys: string[]): boolean => {
    let s = seen.get(cat);
    if (!s) seen.set(cat, (s = new Set()));
    if (keys.some((k) => k === '' || s.has(k))) return false;
    keys.forEach((k) => s.add(k));
    return true;
  };
  const pool: Pool = { traits, catastrophe: [], feature: [], threat: [] };
  for (const m of modules) {
    for (const c of TRAIT_CATS) {
      for (const x of m[c]) {
        const fs = forms(x);
        if (fs.length === 0 || !clean(...fs)) continue;
        const keys = fs.map(dedupeKey);
        if (fresh(c, keys)) traits[c].push({ ...x, key: keys[0]! });
      }
    }
    for (const x of m.catastrophe) {
      if (isExcluded(x.tags, excluded)) continue;
      if (!isWarTagged(x.tags) && !clean(x.title, x.text)) continue;
      const key = dedupeKey(x.title);
      if (fresh('catastrophe', [key])) pool.catastrophe.push({ ...x, key, hkey: historyKey(x.title) });
    }
    for (const c of ['feature', 'threat'] as const) {
      for (const x of m[c]) {
        if (!clean(x.t)) continue;
        const key = dedupeKey(x.t);
        if (fresh(c, [key])) pool[c].push({ t: x.t, key, hkey: historyKey(x.t) });
      }
    }
  }
  return pool;
}

export type Shortfall = { cat: TraitCat | 'catastrophe' | 'feature' | 'threat'; have: number; need: number };

/** What the pool lacks for N players (§5.3): N per trait category, 1 catastrophe, the features, 2 threats. */
export function shortfall(pool: Pool, n: number): Shortfall[] {
  const out: Shortfall[] = [];
  for (const c of TRAIT_CATS) if (pool.traits[c].length < n) out.push({ cat: c, have: pool.traits[c].length, need: n });
  if (pool.catastrophe.length < 1) out.push({ cat: 'catastrophe', have: 0, need: 1 });
  if (pool.feature.length < FEATURES_TOTAL) out.push({ cat: 'feature', have: pool.feature.length, need: FEATURES_TOTAL });
  if (pool.threat.length < THREATS) out.push({ cat: 'threat', have: pool.threat.length, need: THREATS });
  return out;
}

/**
 * A short, stable history key for a text: FNV-1a over its duplicate key, 8 hex digits. History
 * travels in the online room (§3.6), so it holds these instead of the texts.
 */
export function historyKey(text: string): string {
  const k = dedupeKey(text);
  let h = 0x811c9dc5;
  for (let i = 0; i < k.length; i++) {
    h ^= k.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/** History keys (historyKey) of catastrophes and features used in the last games (weighted down, never impossible). */
export interface RecentKeys {
  cat: readonly string[];
  feat: readonly string[];
}

/** Formats «Вік і тіло»: «Жінка · 34 роки · лівша». Injected so the text goes through i18n. */
export type BodyFormat = (sex: Sex, age: number, detail: string) => string;

export interface DealInput {
  n: number;
  kind: PlanKind;
  pool: Pool;
  body: BodyFormat;
  recent?: RecentKeys;
  rng?: U32Source;
}

export interface DealResult {
  game: BunkerGame;
  /** Relaxation level per dossier (0 = every target met). Logged for tests only. */
  relax: number[];
  /** The pool items behind each dossier, in category order. For tests only; never stored. */
  picks: PoolTrait[][];
  /** History keys of this game's catastrophe and features. */
  keys: { cat: string; feat: string[] };
}

export class DealError extends Error {
  constructor(readonly shortfall: Shortfall[]) {
    super('bunker deal: pool too small');
  }
}

/** Relaxation levels, in order (§6.2). Uniqueness is never dropped. */
export const RELAX = {
  strict: 0,
  /** Drop «at least one +1 and one −1». */
  noMinimums: 1,
  /** Then the +1 cap. */
  noPlusCap: 2,
  /** Then the health cap. */
  noHealthCap: 3,
  /** Last resort, so the deal always returns: any unused item (the −1 cap goes too). */
  any: 4,
} as const;

export const ATTEMPTS_PER_DOSSIER = 200;
const MAX_PLUS = 3;
const MAX_MINUS = 2;
const HEALTH_SEVERE = 2;

/** The deal-wide cap on health items with sev ≥ 2. */
export const healthCap = (n: number): number => Math.max(1, Math.floor(n / 4));

/** Age 18–80, about 70 % in 22–60. */
export function drawAge(rng: U32Source): number {
  if (randInt(100, rng) < 70) return 22 + randInt(39, rng);
  const k = randInt(4 + 20, rng); // 18–21 or 61–80
  return k < 4 ? 18 + k : 61 + (k - 4);
}

/** Pick an index with weights (integers ≥ 0, total > 0). */
function weighted(weights: readonly number[], rng: U32Source): number {
  const total = weights.reduce((a, b) => a + b, 0);
  let x = randInt(total, rng);
  for (let i = 0; i < weights.length; i++) {
    if (x < weights[i]!) return i;
    x -= weights[i]!;
  }
  return weights.length - 1;
}

/** k distinct items, recently used ones weighted 1 against 4. */
function pickRecentAware<T extends { hkey: string }>(items: readonly T[], k: number, recent: readonly string[], rng: U32Source): T[] {
  const left = items.slice();
  const out: T[] = [];
  const old = new Set(recent);
  for (let i = 0; i < k && left.length > 0; i++) {
    const j = weighted(left.map((x) => (old.has(x.hkey) ? 1 : 4)), rng);
    out.push(left[j]!);
    left.splice(j, 1);
  }
  return out;
}

/** The remaining items of one category, bucketed by value. */
type Buckets = Record<'-1' | '0' | '1', PoolTrait[]>;

const VALUES: readonly Value[] = [-1, 0, 1];
const bucketOf = (b: Buckets, v: Value): PoolTrait[] => b[String(v) as keyof Buckets];

interface DealState {
  buckets: Record<TraitCat, Buckets>;
  severeLeft: number;
}

const isSevere = (x: PoolTrait): boolean => (x.sev ?? 1) >= HEALTH_SEVERE;

/** Items of a bucket that the current level allows (the health cap). */
function allowed(state: DealState, c: TraitCat, v: Value, level: number): PoolTrait[] {
  const b = bucketOf(state.buckets[c], v);
  if (c !== 'health' || level >= RELAX.noHealthCap || state.severeLeft > 0) return b;
  return b.filter((x) => !isSevere(x));
}

/**
 * Draw a value pattern for one dossier at a relaxation level, guided by what is left: the mandatory
 * +1 and −1 go to categories with supply, the rest follow the supply. Null when the pattern breaks a
 * target or needs an empty bucket.
 */
function drawPattern(state: DealState, level: number, rng: U32Source): Value[] | null {
  const pattern: (Value | null)[] = TRAIT_CATS.map(() => null);
  const supply = (i: number, v: Value) => allowed(state, TRAIT_CATS[i]!, v, level).length;
  if (level < RELAX.noMinimums) {
    for (const v of [1, -1] as const) {
      const w = TRAIT_CATS.map((_, i) => (pattern[i] === null ? supply(i, v) : 0));
      if (w.every((x) => x === 0)) return null;
      pattern[weighted(w, rng)] = v;
    }
  }
  // Fill the rest by supply, never past a cap that still applies at this level.
  let plusSoFar = pattern.filter((v) => v === 1).length;
  let minusSoFar = pattern.filter((v) => v === -1).length;
  for (let i = 0; i < TRAITS; i++) {
    if (pattern[i] !== null) continue;
    const w = VALUES.map((v) =>
      (v === 1 && level < RELAX.noPlusCap && plusSoFar >= MAX_PLUS) || (v === -1 && level < RELAX.any && minusSoFar >= MAX_MINUS) ? 0 : supply(i, v),
    );
    if (w.every((x) => x === 0)) return null;
    const v = VALUES[weighted(w, rng)]!;
    pattern[i] = v;
    if (v === 1) plusSoFar++;
    if (v === -1) minusSoFar++;
  }
  const p = pattern as Value[];
  const plus = p.filter((v) => v === 1).length;
  const minus = p.filter((v) => v === -1).length;
  if (level < RELAX.noMinimums && (plus < 1 || minus < 1)) return null;
  if (level < RELAX.noPlusCap && plus > MAX_PLUS) return null;
  if (level < RELAX.any && minus > MAX_MINUS) return null;
  // The health cap needs a non-severe item when no severe slot is left.
  if (p.some((v, i) => supply(i, v) === 0)) return null;
  return p;
}

/** Take one random item from a bucket (respecting the health cap) and remove it. */
function take(state: DealState, c: TraitCat, v: Value, level: number, rng: U32Source): PoolTrait {
  const options = allowed(state, c, v, level);
  const x = options[randInt(options.length, rng)]!;
  const b = bucketOf(state.buckets[c], v);
  b.splice(b.indexOf(x), 1);
  if (c === 'health' && isSevere(x)) state.severeLeft--;
  return x;
}

/** One dossier's items, at the lowest relaxation level that works. */
function dealDossier(state: DealState, rng: U32Source): { items: PoolTrait[]; level: number } {
  for (const level of [RELAX.strict, RELAX.noMinimums, RELAX.noPlusCap, RELAX.noHealthCap]) {
    for (let a = 0; a < ATTEMPTS_PER_DOSSIER; a++) {
      const p = drawPattern(state, level, rng);
      if (p) return { items: TRAIT_CATS.map((c, i) => take(state, c, p[i]!, level, rng)), level };
    }
  }
  // Any unused item per category: the pool holds at least N per category, so this always succeeds.
  const items = TRAIT_CATS.map((c) => {
    const vs = VALUES.filter((v) => bucketOf(state.buckets[c], v).length > 0);
    return take(state, c, vs[randInt(vs.length, rng)]!, RELAX.any, rng);
  });
  return { items, level: RELAX.any };
}

/** The text of a trait for a sex. */
export const formFor = (x: Trait, sex: Sex): string => x.t ?? (sex === 'm' ? x.m : x.f) ?? '';

/** Deal a game. Throws DealError when the pool is short for N (the UI disables the deal before that). */
export function deal(input: DealInput): DealResult {
  const { n, kind, pool, body } = input;
  const rng = input.rng ?? cryptoU32;
  if (!Number.isInteger(n) || n < MIN_PLAYERS || n > MAX_PLAYERS) throw new RangeError(`bunker deal: n must be ${MIN_PLAYERS}..${MAX_PLAYERS}`);
  const short = shortfall(pool, n);
  if (short.length) throw new DealError(short);

  const state: DealState = {
    buckets: Object.fromEntries(
      TRAIT_CATS.map((c) => [c, { '-1': pool.traits[c].filter((x) => x.v === -1), '0': pool.traits[c].filter((x) => x.v === 0), '1': pool.traits[c].filter((x) => x.v === 1) }]),
    ) as Record<TraitCat, Buckets>,
    severeLeft: healthCap(n),
  };
  const recent = input.recent ?? { cat: [], feat: [] };
  const cat = pickRecentAware(pool.catastrophe, 1, recent.cat, rng)[0]!;
  const feat = pickRecentAware(pool.feature, FEATURES_TOTAL, recent.feat, rng);
  const threat = pickRecentAware(pool.threat, THREATS, [], rng);

  const sex: Sex[] = [];
  const d: string[][] = [];
  const relax: number[] = [];
  const picks: PoolTrait[][] = [];
  for (let s = 0; s < n; s++) {
    const x = randInt(2, rng) === 0 ? 'm' : 'f';
    const { items, level } = dealDossier(state, rng);
    sex.push(x);
    relax.push(level);
    picks.push(items);
    d.push(TRAIT_CATS.map((c, i) => (c === 'body' ? body(x, drawAge(rng), formFor(items[i]!, x)) : formFor(items[i]!, x))));
  }

  const rounds = ROUNDS[kind];
  const game: BunkerGame = {
    v: 1,
    n,
    places: places(n),
    plan: exclusionPlan(n, rounds),
    cat: { title: cat.title, text: cat.text, years: cat.years },
    feat: feat.map((f) => f.t),
    featShown: 0,
    threat: threat.map((t) => t.t),
    sex,
    d,
    shown: d.map(() => new Array<number>(TRAITS).fill(0)),
    out: d.map(() => null),
    round: 0,
    starter: 0,
    turn: 0,
    phase: 'briefing',
    vote: null,
    finale: null,
  };
  return { game, relax, picks, keys: { cat: cat.hkey, feat: feat.map((f) => f.hkey) } };
}

/** Did a dossier meet every target? (For tests and the property check.) */
export function meetsTargets(values: readonly Value[]): boolean {
  const plus = values.filter((v) => v === 1).length;
  const minus = values.filter((v) => v === -1).length;
  return plus >= 1 && minus >= 1 && plus <= MAX_PLUS && minus <= MAX_MINUS;
}
