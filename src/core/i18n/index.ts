/**
 * Internationalisation core. UI text lives in per-area catalogs
 * (src/core/i18n/uk/*, src/games/<id>/i18n/uk/*). src/i18n/catalog.ts holds what the start needs, a game's
 * screens bring the rest.
 *
 *   t('core.settings.title')                      → "Налаштування"
 *   t('core.settings.aboutVersion', { version })  → interpolates {version}
 *   tn('core.units.player', 5)                    → "5 гравців"   (plural message)
 *   tn('core.units.player', 5, { bare: true })    → "гравців"     (form only)
 *
 * Ukrainian is bundled and is the fallback for any missing key. Other languages are
 * loaded on demand (LOADERS in src/i18n/catalog.ts). Reading `locale` inside t() makes
 * every rendered string re-render when the language changes.
 * See docs/I18N.md.
 */
import { signal } from '@preact/signals';
import { FALLBACK_LANGUAGE, LOADERS, uk, type Catalog } from '../../i18n/catalog';

/** A plural message: CLDR categories. Ukrainian uses one / few / many (+ other for fractions). */
export interface Plural {
  one: string;
  two?: string;
  few?: string;
  many?: string;
  zero?: string;
  other: string;
}

type IsPlural<T> = T extends { one: string; other: string } ? true : false;

/** Dot paths to plain-string messages. */
type TextPaths<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends string ? `${P}${K}` : IsPlural<T[K]> extends true ? never : TextPaths<T[K], `${P}${K}.`>;
}[keyof T & string];

/** Dot paths to plural messages. */
type PluralPaths<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends string ? never : IsPlural<T[K]> extends true ? `${P}${K}` : PluralPaths<T[K], `${P}${K}.`>;
}[keyof T & string];

export type TextKey = TextPaths<Catalog>;
export type PluralKey = PluralPaths<Catalog>;
export type Params = Record<string, string | number>;

/** Same shape as the Ukrainian catalog with every message a string (for translators). */
export type Translation<T = Catalog> = { [K in keyof T]: T[K] extends string ? string : Translation<T[K]> };

const catalogs = new Map<string, unknown>([[FALLBACK_LANGUAGE, uk]]);

/** A game's screens bring the rest of its Ukrainian words (src/games/<id>/i18n/index.ts). */
export function addTexts(texts: Partial<Catalog>): void {
  catalogs.set(FALLBACK_LANGUAGE, { ...(catalogs.get(FALLBACK_LANGUAGE) as object), ...texts });
}

/** The language in use (BCP 47). */
export const locale = signal<string>(FALLBACK_LANGUAGE);

export function supportedLanguages(): string[] {
  return [...new Set([FALLBACK_LANGUAGE, ...Object.keys(LOADERS)])];
}

/**
 * Pick the UI language: an explicit setting if supported, otherwise the first supported
 * system language (exact, then by base language), otherwise the fallback.
 */
export function resolveLanguage(setting: string, preferred: readonly string[], supported: readonly string[]): string {
  const has = (l: string) => supported.includes(l);
  if (setting !== 'system' && has(setting)) return setting;
  for (const p of preferred) {
    if (has(p)) return p;
    const base = p.toLowerCase().split('-')[0]!;
    if (has(base)) return base;
  }
  return FALLBACK_LANGUAGE;
}

/** Switch the language (loading its catalog if needed). Unknown or failed languages fall back silently. */
export async function setLanguage(setting: string): Promise<void> {
  const nav = typeof navigator !== 'undefined' ? navigator.languages ?? [navigator.language] : [];
  const lang = resolveLanguage(setting, nav, supportedLanguages());
  if (!catalogs.has(lang)) {
    try {
      const load = LOADERS[lang];
      if (load) catalogs.set(lang, await load());
    } catch {
      /* stay on the current language */
    }
  }
  if (!catalogs.has(lang)) return;
  locale.value = lang;
  if (typeof document !== 'undefined') document.documentElement.lang = lang;
}

function lookup(lang: string, key: string): unknown {
  let node: unknown = catalogs.get(lang);
  for (const part of key.split('.')) {
    if (typeof node !== 'object' || node === null) return undefined;
    node = (node as Record<string, unknown>)[part];
  }
  return node;
}

function find(key: string): unknown {
  return findWithLang(key).value;
}

/** The message and the language it was found in (a missing key falls back to Ukrainian). */
function findWithLang(key: string): { value: unknown; lang: string } {
  const lang = locale.value; // tracked: re-render on language change
  const v = lookup(lang, key);
  return v !== undefined ? { value: v, lang } : { value: lookup(FALLBACK_LANGUAGE, key), lang: FALLBACK_LANGUAGE };
}

const PARAM_RE = /\{(\w+)\}/g;

function interpolate(s: string, params?: Params): string {
  if (!params) return s;
  return s.replace(PARAM_RE, (m, name: string) => (Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : m));
}

/** The stress test and the layout sweep listen for it: a word asked for before its game has brought it. */
function missing(key: string): void {
  if (import.meta.env?.DEV && typeof window !== 'undefined') console.error(`no text for ${key}`);
}

/** A plain message. Missing keys return the key itself (visible in development, never a crash). */
export function t(key: TextKey, params?: Params): string {
  const v = find(key);
  if (v === undefined) missing(key);
  return typeof v === 'string' ? interpolate(v, params) : key;
}

const rulesCache = new Map<string, Intl.PluralRules | null>();
function pluralRules(lang: string): Intl.PluralRules | null {
  if (!rulesCache.has(lang)) {
    try {
      rulesCache.set(lang, new Intl.PluralRules(lang));
    } catch {
      rulesCache.set(lang, null);
    }
  }
  return rulesCache.get(lang)!;
}

/** CLDR category for n, with a built-in Ukrainian rule where Intl is missing. */
export function pluralCategory(n: number, lang = locale.value): keyof Plural {
  const pr = pluralRules(lang);
  if (pr) return pr.select(n) as keyof Plural;
  if (!Number.isInteger(n)) return 'other';
  const m10 = n % 10;
  const m100 = n % 100;
  return m10 === 1 && m100 !== 11 ? 'one' : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? 'few' : 'many';
}

/**
 * A plural message for n. The message may contain {n} (and other params); a message without
 * {n} is prefixed with the number ("5 гравців"). `bare` returns the form alone ("гравців").
 */
export function tn(key: PluralKey, n: number, params?: { [name: string]: string | number | boolean | undefined; bare?: boolean }): string {
  const found = findWithLang(key);
  const v = found.value as Plural | undefined;
  if (!v || typeof v !== 'object') {
    missing(key);
    return key;
  }
  // Plural rules of the language the message is written in (a fallback message keeps its own grammar).
  const form = v[pluralCategory(n, found.lang)] ?? v.other;
  const { bare, ...rest } = params ?? {};
  const vars: Params = { n };
  for (const [k, v] of Object.entries(rest)) if (typeof v === 'string' || typeof v === 'number') vars[k] = v;
  const text = interpolate(form, vars);
  if (bare || form.includes('{n}')) return text;
  return `${n} ${text}`;
}
