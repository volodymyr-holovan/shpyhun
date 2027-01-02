/**
 * Internationalisation core. UI text lives in per-area catalogs (src/core/i18n/<lang>/*,
 * src/games/<id>/i18n/<lang>/*). src/i18n/catalog.ts holds what the start needs, a game's screens bring
 * the rest.
 *
 *   t('core.settings.title')                      → "Налаштування"
 *   t('core.settings.aboutVersion', { version })  → interpolates {version}
 *   tn('core.units.player', 5)                    → "5 гравців"   (plural message)
 *   tn('core.units.player', 5, { bare: true })    → "гравців"     (form only)
 *
 * A language is made of parts, each fetched with what needs it (`perLanguage`). Ukrainian is bundled and
 * is the fallback for any missing message; content (words, cards) never falls back. Reading `locale`
 * inside t() makes every rendered string re-render when the language changes.
 * See docs/I18N.md and docs/concepts/18-languages.md.
 */
import { batch, signal } from '@preact/signals';
import { SHELLS, uk, type Catalog } from '../../i18n/catalog';
import { DEFAULT_LANGUAGE, FALLBACK_LANGUAGE, INSTEAD, PSEUDO, READY, REVIEW, STUBS } from '../../i18n/languages';
import { pseudoOf } from './pseudo';

/** A plural message: CLDR categories. Ukrainian uses one / few / many (+ other for fractions), German one / other. */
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

/** The shape of the Ukrainian texts for another language: any wording, and the plural forms that language has. */
export type Translation<T = Catalog> = { readonly [K in keyof T]: T[K] extends string ? string : IsPlural<T[K]> extends true ? Plural : Translation<T[K]> };

/** The same as far as it has got: the rest is shown in Ukrainian (STUBS in src/i18n/languages.ts). */
export type Begun<T = Catalog> = { readonly [K in keyof T]?: T[K] extends string ? string : IsPlural<T[K]> extends true ? Plural : Begun<T[K]> };

/** The language in use (BCP 47). */
export const locale = signal<string>(FALLBACK_LANGUAGE);

const DEV = !!import.meta.env?.DEV;

export function supportedLanguages(): string[] {
  return DEV ? [...READY, PSEUDO] : [...READY];
}

/* ─────────────────────────── The parts of a language ─────────────────────────── */

/** One part of the app in each language it has: the thing itself (it is in the bundle) or how to fetch it. */
export type Sources<T> = { readonly [lang: string]: T | (() => Promise<T>) };

/** Whose words and cards a language has: a language that is only begun takes the Ukrainian ones. */
export const contentOf = (lang: string): string => ((STUBS as readonly string[]).includes(lang) ? FALLBACK_LANGUAGE : lang);

export interface Part {
  /** Fetch and take what the language in use has; nothing to do when it is here already. Rejects when there is none. */
  load(): Promise<void>;
}

interface Kept {
  area: string | undefined;
  /** Take the same value once more: the reviewer has changed something in it. */
  again(): void;
  /** Fetch for a language about to be switched to; resolves to what applies it. Null when this part has nothing to change. */
  fetch(lang: string): Promise<() => void> | null;
}
const parts = new Set<Kept>();
const coming = new Set<Promise<void>>();

/**
 * Texts, word lists, cards: whatever differs by language. `take` gets the value at the first `load()` and
 * again each time the language changes, together with everything else (setLanguage). `area`: the game whose
 * content it is, for the corrections of a reviewer.
 */
export function perLanguage<T>(sources: Sources<T>, take: (value: T, lang: string) => void, area?: string): Part {
  let taken: string | null = null;
  let last: T;
  let wanted = false;
  let running: Promise<void> | null = null;
  const own = (lang: string) => (Object.hasOwn(sources, lang) ? lang : contentOf(lang));
  const source = (lang: string) => (Object.hasOwn(sources, lang) ? sources[lang] : DEV && lang === PSEUDO ? sources[FALLBACK_LANGUAGE] : undefined);
  const read = async (s: T | (() => Promise<T>)): Promise<T> => (typeof s === 'function' ? (s as () => Promise<T>)() : s);
  const accept = (value: T, lang: string) => {
    taken = lang;
    if (REVIEW) last = value;
    take(REVIEW && area ? corrected(value, area) : value, lang);
  };

  parts.add({
    area,
    again: () => taken !== null && accept(last, taken),
    fetch(language) {
      const lang = own(language);
      const s = source(lang);
      if (!wanted || taken === lang || s === undefined) return null;
      return read(s).then((v) => () => accept(v, lang));
    },
  });

  const part: Part = {
    load() {
      wanted = true;
      const lang = own(locale.peek());
      if (taken === lang) return Promise.resolve();
      const s = source(lang);
      if (s === undefined) return Promise.reject(new Error(`nothing in ${lang}`));
      if (typeof s !== 'function') {
        accept(s, lang);
        return Promise.resolve();
      }
      if (running) return running;
      const now = read(s)
        .then((v) => {
          running = null;
          // Switched meanwhile: the switch has brought its own, or this part starts again.
          return own(locale.peek()) === lang ? accept(v, lang) : part.load();
        })
        .finally(() => {
          running = null;
          coming.delete(now);
        });
      running = now;
      coming.add(now);
      return now;
    },
  };
  return part;
}

/* ─────────────────────────── For the reviewer of a translation (docs/concepts/24-german.md) ─────────────────────────── */

/** Everything that is being said, as it is said: where a text stands is found out from it. */
export const review: { said: ((key: string, params: Params | undefined, text: string) => void) | null } = { said: null };
const revision = signal(0);
/** Corrected content by game: the line as it is in the files → as the reviewer wants it. */
const lines = new Map<string, ReadonlyMap<string, string>>();

function corrected<T>(value: T, area: string): T {
  const by = lines.get(area);
  if (!by?.size) return value;
  const walk = (v: unknown): unknown => {
    if (typeof v === 'string') return v.includes('\n') ? v.split('\n').map((l) => by.get(l) ?? l).join('\n') : (by.get(v) ?? v);
    if (Array.isArray(v)) return v.map(walk);
    return v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)])) : v;
  };
  return walk(value) as T;
}
/** Another wording for a message of the language in use; seen at once. */
export function reword(key: string, value: string | Plural): void {
  const path = key.split('.');
  const set = (node: unknown, i: number): unknown => (i === path.length ? value : { ...(node as object), [path[i]!]: set((node as Record<string, unknown> | undefined)?.[path[i]!], i + 1) });
  catalogs.set(locale.peek(), set(catalogs.get(locale.peek()), 0) as Record<string, unknown>);
  revision.value++;
}
export function correctContent(area: string, by: ReadonlyMap<string, string>): void {
  lines.set(area, by);
  batch(() => parts.forEach((p) => p.area === area && p.again()));
}

/** Where something of one language is stored: Ukrainian under the plain key, as before there were others. */
export const perLangKey = (key: string, lang: string): string => (contentOf(lang) === FALLBACK_LANGUAGE || lang === PSEUDO ? key : `${key}:${lang}`);

/** Everything asked for so far has come, or has failed and said so to whoever asked. */
export async function partsHere(): Promise<void> {
  while (coming.size) await Promise.allSettled([...coming]);
}

const catalogs = new Map<string, Record<string, unknown>>();
const put = (lang: string, texts: object): void => void catalogs.set(lang, { ...catalogs.get(lang), ...texts });

put(FALLBACK_LANGUAGE, uk);
// Ukrainian never goes, so it is not put again on the way back to it: that would leave a game without another
// language (its part has nothing new to bring) with its shell only.
void perLanguage(SHELLS, (texts, lang) => lang !== FALLBACK_LANGUAGE && put(lang, texts)).load();

/**
 * All the words of a game (src/games/<id>/i18n/index.ts), for the menu had only its name. Ukrainian comes
 * with the game's screens; another language is fetched next to them (core/ui/lazy-game.tsx waits for it).
 */
export function addTexts<K extends keyof Catalog>(game: K, sources: { readonly uk: Catalog[K] } & Sources<Translation<Catalog[K]>>): void {
  put(FALLBACK_LANGUAGE, { [game]: sources.uk });
  perLanguage<Translation<Catalog[K]>>(sources, (texts, lang) => put(lang, { [game]: texts }))
    .load()
    .catch(() => {}); // not translated yet, or no network: the Ukrainian words are there
}

/**
 * Pick the UI language: an explicit setting if supported, otherwise the first supported
 * system language (exact, then by base language), otherwise English,
 * and German where that is still empty (INSTEAD)
 * (the page for a reviewer has none: Ukrainian or whatever there is).
 */
export function resolveLanguage(setting: string, preferred: readonly string[], supported: readonly string[]): string {
  const has = (l: string) => supported.includes(l);
  if (setting !== 'system' && has(setting)) return setting;
  const opens = (l: string) => (has(INSTEAD[l] ?? '') ? INSTEAD[l]! : l);
  for (const p of preferred) {
    if (has(p)) return opens(p);
    const base = p.toLowerCase().split('-')[0]!;
    if (has(base)) return opens(base);
  }
  return opens([DEFAULT_LANGUAGE, FALLBACK_LANGUAGE].find(has) ?? supported[0]!);
}

/** Bumped by every switch, so that of two quick ones the later wins. */
let switches = 0;
const toFetch = (lang: string) => [...parts].map((p) => p.fetch(lang)).filter((x) => x !== null);

/**
 * Switch the language: everything the app has asked for so far is fetched first and then changes in one
 * step. False when it could not be fetched; the old language stays.
 */
export async function setLanguage(setting: string): Promise<boolean> {
  const nav = typeof navigator !== 'undefined' ? navigator.languages ?? [navigator.language] : [];
  const lang = resolveLanguage(setting, nav, supportedLanguages());
  const mine = ++switches;
  if (lang !== locale.peek()) {
    let apply: (() => void)[];
    try {
      apply = await Promise.all(toFetch(lang));
    } catch {
      return false;
    }
    if (mine !== switches) return true;
    batch(() => {
      for (const a of apply) a();
      locale.value = lang;
    });
  }
  // A game that came while the rest was being fetched has taken the old language: it changes now.
  try {
    for (let late = toFetch(lang); late.length; late = toFetch(lang)) {
      const apply = await Promise.all(late);
      if (mine !== switches) return true;
      batch(() => apply.forEach((a) => a()));
    }
  } catch {
    // no network just now: that game goes on in Ukrainian
  }
  if (typeof document !== 'undefined') document.documentElement.lang = lang === PSEUDO ? FALLBACK_LANGUAGE : lang;
  return true;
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
  if (REVIEW) void revision.value;
  if (DEV && lang === PSEUDO) return { value: pseudoOf(lookup(FALLBACK_LANGUAGE, key)), lang: FALLBACK_LANGUAGE };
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
  if (DEV && typeof window !== 'undefined') console.error(`no text for ${key}`);
}

/** A plain message. Missing keys return the key itself (visible in development, never a crash). */
export function t(key: TextKey, params?: Params): string {
  const v = find(key);
  if (v === undefined) missing(key);
  const text = typeof v === 'string' ? interpolate(v, params) : key;
  if (REVIEW) review.said?.(key, params, text);
  return text;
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
  const whole = bare || form.includes('{n}') ? text : `${n} ${text}`;
  if (REVIEW) review.said?.(key, { ...vars, ...(bare ? { bare: 1 } : {}) }, whole);
  return whole;
}

/* ─────────────────────────── What else a language decides ─────────────────────────── */

const spoken = (): string => (locale.value === PSEUDO ? FALLBACK_LANGUAGE : locale.value);

/** A word or a title in the middle of a sentence. German nouns keep their capital, and abbreviations do everywhere. */
export function inSentence(word: string): string {
  const lang = spoken();
  if (lang === 'de' || /^\p{Lu}\p{Lu}/u.test(word)) return word;
  return word.charAt(0).toLocaleLowerCase(lang) + word.slice(1);
}

const collators = new Map<string, Intl.Collator | null>();
/** Order of the alphabet, for lists that people read. Never for what several phones must agree on. */
export function compareText(a: string, b: string): number {
  const lang = spoken();
  let by = collators.get(lang);
  if (by === undefined) collators.set(lang, (by = typeof Intl !== 'undefined' ? new Intl.Collator(lang, { sensitivity: 'base', numeric: true }) : null));
  return by ? by.compare(a, b) : a.localeCompare(b);
}

/** 20000 → «20 000», "20.000", "20,000". */
export const formatNumber = (n: number): string => n.toLocaleString(spoken());
