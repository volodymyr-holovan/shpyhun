/**
 * «Бункер» content modules (docs/concepts/09-bunker.md §5): the types, the sanitiser shared by the
 * built-ins, storage and import, the export format, and the totals across user modules.
 *
 * Defensive: only own, known fields are read; every text goes through cleanLine, the caps, the
 * duplicate key (every form) and the war lint; invalid or excluded items are dropped and counted,
 * the rest of the file is kept. Module ids are never trusted from a file.
 */
import { cleanLine, dedupeKey } from '../../../core/logic/text';
import { CAPS, TRAIT_CATS } from '../content/lint';
import { CATASTROPHE_TAGS, EXCLUDED_TAGS, isWarTagged, warExcluded, warHits, type CatastropheTag } from '../content/policy';

export const FORMAT = 'shpyhun-bunker';
export const VERSION = 1;
export const BUILTIN_IDS = ['base', 'adult'] as const;

export type TraitCat = (typeof TRAIT_CATS)[number];
export type Rating = 'base' | '16';
export type Value = -1 | 0 | 1;

/** A trait: a neutral text `t`, or paired forms `m` + `f`. */
export interface Trait {
  t?: string;
  m?: string;
  f?: string;
  /** Profession only: a common-gender noun («Бариста»), so `t` reads right for both. */
  common?: boolean;
  /** −1 weak, 0 situational, 1 useful. Used only by the deal, never shown. */
  v: Value;
  /** Health only: 0–3. */
  sev?: number;
}

export interface Catastrophe {
  title: string;
  text: string;
  years: number;
  tags: CatastropheTag[];
}

export interface Line {
  t: string;
}

export interface BunkerModule {
  id: string;
  name: string;
  description: string;
  rating: Rating;
  profession: Trait[];
  body: Trait[];
  health: Trait[];
  hobby: Trait[];
  baggage: Trait[];
  fact: Trait[];
  catastrophe: Catastrophe[];
  feature: Line[];
  threat: Line[];
}

export const LIMITS = {
  /** Raw characters of an import file before JSON.parse. */
  importChars: 2_000_000,
  modules: 50,
  totalItems: 20_000,
  /** Characters of stored JSON across user modules. */
  totalChars: 2_000_000,
  yearsMax: 99,
} as const;

/** Why items were dropped from a module. */
export interface Report {
  invalid: number;
  tooLong: number;
  duplicate: number;
  policy: number;
  overflow: number;
  /** The file has a higher `version`: read best-effort. */
  newer: boolean;
}

export const emptyReport = (): Report => ({ invalid: 0, tooLong: 0, duplicate: 0, policy: 0, overflow: 0, newer: false });
export const droppedCount = (r: Report): number => r.invalid + r.tooLong + r.duplicate + r.policy + r.overflow;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const own = (o: Record<string, unknown>, k: string): unknown => (Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined);

/** Clean a text and check its cap: '' when missing, null when over the cap. */
function text(raw: unknown, cap: number): string | null {
  // cleanLine with a generous cap first, so an over-long text is reported, not silently cut.
  const s = cleanLine(raw, cap * 2 + 8);
  if (Array.from(s).length > cap) return null;
  return s;
}

const value = (v: unknown): Value => (v === -1 || v === 0 || v === 1 ? v : 0);
const severity = (v: unknown): number => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 3 ? v : 1);
const years = (v: unknown): number => (typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= LIMITS.yearsMax ? v : 1);

/** Every form of a trait, for duplicates and the lint. */
export const forms = (x: Trait): string[] => [x.t, x.m, x.f].filter((s): s is string => typeof s === 'string' && s !== '');

/** The duplicate keys of an item (every form). */
export const itemKeys = (cat: string, x: Trait | Catastrophe | Line): string[] =>
  cat === 'catastrophe' ? [dedupeKey((x as Catastrophe).title)] : forms(x as Trait).map(dedupeKey);

interface Ctx {
  report: Report;
  lintWar: boolean;
}

function sanitizeTrait(raw: unknown, cat: TraitCat, ctx: Ctx): Trait | null {
  if (!isObj(raw)) {
    ctx.report.invalid++;
    return null;
  }
  const cap = cat === 'body' ? CAPS.body : CAPS.trait;
  const t = text(own(raw, 't'), cap);
  const m = text(own(raw, 'm'), cap);
  const f = text(own(raw, 'f'), cap);
  if (t === null || m === null || f === null) {
    ctx.report.tooLong++;
    return null;
  }
  const out: Trait = { v: value(own(raw, 'v')) };
  if (m && f && m !== f) {
    out.m = m;
    out.f = f;
  } else if (m && f) {
    out.t = m; // the same text twice is a common form
    if (cat === 'profession') out.common = true;
  } else if (t && !m && !f) {
    out.t = t;
    if (cat === 'profession') {
      // A profession needs both forms or an explicit common-gender mark; a lone «Лікар» would misgender.
      if (own(raw, 'common') !== true) {
        ctx.report.invalid++;
        return null;
      }
      out.common = true;
    }
  } else {
    ctx.report.invalid++;
    return null;
  }
  if (cat === 'health') out.sev = severity(own(raw, 'sev'));
  if (ctx.lintWar && forms(out).some((s) => warHits(s).length > 0)) {
    ctx.report.policy++;
    return null;
  }
  return out;
}

function sanitizeCatastrophe(raw: unknown, ctx: Ctx): Catastrophe | null {
  if (!isObj(raw)) {
    ctx.report.invalid++;
    return null;
  }
  const title = text(own(raw, 'title'), CAPS.catTitle);
  const body = text(own(raw, 'text'), CAPS.catText);
  if (title === null || body === null) {
    ctx.report.tooLong++;
    return null;
  }
  if (!title || !body) {
    ctx.report.invalid++;
    return null;
  }
  const rawTags = own(raw, 'tags');
  const tags = Array.isArray(rawTags)
    ? [...new Set(rawTags.slice(0, 16).filter((x): x is CatastropheTag => typeof x === 'string' && (CATASTROPHE_TAGS as readonly string[]).includes(x)))]
    : [];
  const out: Catastrophe = { title, text: body, years: years(own(raw, 'years')), tags: tags.length ? tags : ['інше'] };
  // A war-tagged catastrophe is governed by the tag switch at the deal, not by the lint.
  if (ctx.lintWar && !isWarTagged(out.tags) && (warHits(title).length > 0 || warHits(body).length > 0)) {
    ctx.report.policy++;
    return null;
  }
  return out;
}

function sanitizeLine(raw: unknown, cap: number, ctx: Ctx): Line | null {
  const src = isObj(raw) ? own(raw, 't') : raw;
  const t = text(src, cap);
  if (t === null) {
    ctx.report.tooLong++;
    return null;
  }
  if (!t) {
    ctx.report.invalid++;
    return null;
  }
  if (ctx.lintWar && warHits(t).length > 0) {
    ctx.report.policy++;
    return null;
  }
  return { t };
}

/** Clean one category's list: caps, drops, duplicates by every form. */
function list<T extends Trait | Catastrophe | Line>(raw: unknown, cat: string, clean: (x: unknown) => T | null, ctx: Ctx): T[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: T[] = [];
  // Never walk an unbounded array: anything past twice the cap is overflow without being read.
  const items = raw.length > CAPS.perCategory * 2 ? raw.slice(0, CAPS.perCategory * 2) : raw;
  ctx.report.overflow += raw.length - items.length;
  for (const x of items) {
    const item = clean(x);
    if (!item) continue;
    const keys = itemKeys(cat, item);
    if (keys.some((k) => k === '' || seen.has(k))) {
      ctx.report.duplicate++;
      continue;
    }
    if (out.length >= CAPS.perCategory) {
      ctx.report.overflow++;
      continue;
    }
    keys.forEach((k) => seen.add(k));
    out.push(item);
  }
  return out;
}

export interface SanitizeOptions {
  /** The id the module gets (ids are never taken from a file). */
  id: string;
  /** The policy: while war is excluded, items that hit the war lint are dropped. */
  excludedTags?: readonly string[];
  /** Name used when the file has none. */
  fallbackName?: string;
}

/** Accept an unknown value and return a clean module with a report, or null if it is not a Bunker module at all. */
export function sanitizeModule(raw: unknown, opts: SanitizeOptions): { module: BunkerModule; report: Report } | null {
  if (!isObj(raw) || own(raw, 'format') !== FORMAT) return null;
  const version = own(raw, 'version');
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) return null;
  const report = emptyReport();
  report.newer = version > VERSION;
  const ctx: Ctx = { report, lintWar: warExcluded(opts.excludedTags ?? EXCLUDED_TAGS) };
  const trait = (cat: TraitCat) => list(own(raw, cat), cat, (x) => sanitizeTrait(x, cat, ctx), ctx);
  const name = cleanLine(own(raw, 'name'), CAPS.name) || cleanLine(opts.fallbackName ?? '', CAPS.name);
  const module: BunkerModule = {
    id: opts.id,
    name,
    description: cleanLine(own(raw, 'description'), CAPS.description),
    rating: own(raw, 'rating') === '16' ? '16' : 'base',
    profession: trait('profession'),
    body: trait('body'),
    health: trait('health'),
    hobby: trait('hobby'),
    baggage: trait('baggage'),
    fact: trait('fact'),
    catastrophe: list(own(raw, 'catastrophe'), 'catastrophe', (x) => sanitizeCatastrophe(x, ctx), ctx),
    feature: list(own(raw, 'feature'), 'feature', (x) => sanitizeLine(x, CAPS.feature, ctx), ctx),
    threat: list(own(raw, 'threat'), 'threat', (x) => sanitizeLine(x, CAPS.threat, ctx), ctx),
  };
  return { module, report };
}

/** Items in a module (all categories). */
export const itemCount = (m: BunkerModule): number =>
  TRAIT_CATS.reduce((n, c) => n + m[c].length, 0) + m.catastrophe.length + m.feature.length + m.threat.length;

/** The export file (the same format the importer reads), as pretty JSON. */
export function exportModule(m: BunkerModule): string {
  const { id, name, description, rating, ...cats } = m;
  return JSON.stringify({ format: FORMAT, version: VERSION, id, name, description, rating, ...cats }, null, 2) + '\n';
}

/** A fresh id that collides with neither a built-in nor an existing module. */
export function freshId(existing: readonly string[], make: () => string): string {
  const taken = new Set<string>([...BUILTIN_IDS, ...existing]);
  for (let i = 0; i < 100; i++) {
    const id = make();
    if (/^[a-z0-9-]{1,40}$/.test(id) && !taken.has(id)) return id;
  }
  // `make` is random; a hundred collisions in a row means it is broken, not unlucky.
  let n = existing.length + 1;
  while (taken.has(`m${n}`)) n++;
  return `m${n}`;
}

export type ImportResult =
  | { ok: true; module: BunkerModule; report: Report }
  | { ok: false; reason: 'tooBig' | 'json' | 'format' | 'empty' | 'limitModules' | 'limitItems' | 'limitSize' };

/** Totals already stored across user modules. */
export interface Totals {
  modules: number;
  items: number;
  chars: number;
}

export const totalsOf = (mods: readonly BunkerModule[]): Totals => ({
  modules: mods.length,
  items: mods.reduce((n, m) => n + itemCount(m), 0),
  chars: mods.reduce((n, m) => n + JSON.stringify(m).length, 0),
});

/** Would adding this module break a total limit (§5.4)? */
export function overLimit(t: Totals, m: BunkerModule): 'limitModules' | 'limitItems' | 'limitSize' | null {
  if (t.modules + 1 > LIMITS.modules) return 'limitModules';
  if (t.items + itemCount(m) > LIMITS.totalItems) return 'limitItems';
  if (t.chars + JSON.stringify(m).length > LIMITS.totalChars) return 'limitSize';
  return null;
}

/**
 * Import a `*.shpyhun-bunker.json` file: size cap before parsing, sanitise, a fresh id, the totals.
 * `existingIds` are the user modules' ids; `make` makes random ids.
 */
export function importModule(
  fileText: string,
  opts: { existingIds: readonly string[]; totals: Totals; make: () => string; excludedTags?: readonly string[]; fallbackName?: string },
): ImportResult {
  if (typeof fileText !== 'string' || fileText.length > LIMITS.importChars) return { ok: false, reason: 'tooBig' };
  let raw: unknown;
  try {
    raw = JSON.parse(fileText.charCodeAt(0) === 0xfeff ? fileText.slice(1) : fileText);
  } catch {
    return { ok: false, reason: 'json' };
  }
  const res = sanitizeModule(raw, {
    id: freshId(opts.existingIds, opts.make),
    ...(opts.excludedTags ? { excludedTags: opts.excludedTags } : {}),
    ...(opts.fallbackName ? { fallbackName: opts.fallbackName } : {}),
  });
  if (!res) return { ok: false, reason: 'format' };
  if (itemCount(res.module) === 0) return { ok: false, reason: 'empty' };
  const over = overLimit(opts.totals, res.module);
  if (over) return { ok: false, reason: over };
  return { ok: true, module: res.module, report: res.report };
}
