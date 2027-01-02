/**
 * What keeps the app translatable (docs/I18N.md): no text and no language written into the code, a
 * mechanism that switches everything in one step, and complete translations for every language offered.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { compareText, formatNumber, inSentence, locale, partsHere, perLanguage, perLangKey, resolveLanguage, setLanguage, supportedLanguages, t, tn } from '../../src/core/i18n';
import { pseudo } from '../../src/core/i18n/pseudo';
import { SHELLS, uk } from '../../src/i18n/catalog';
import { LANGUAGES, READY, STUBS } from '../../src/i18n/languages';
import { GAMES } from '../../src/games/registry';

const src = fileURLToPath(new URL('../../src/', import.meta.url));
function* files(dir: string): Generator<string> {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) yield* files(p);
    else if (/\.tsx?$/.test(f)) yield p;
  }
}
/** The code without comments: enough for looking at its strings. */
const bare = (code: string) => code.replace(/\/\*[\s\S]*?\*\//g, (m) => '\n'.repeat(m.split('\n').length - 1)).replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
const code = [...files(src)]
  .map((p) => ({ name: relative(src, p).replaceAll('\\', '/'), text: bare(readFileSync(p, 'utf8')) }))
  .filter((f) => !/\/i18n\/|^i18n\/|\/content\//.test(f.name));

afterEach(() => {
  locale.value = 'uk';
});

describe('the code', () => {
  /** Cyrillic that is not a text for the player, each with its reason. */
  const ALLOWED: Record<string, string> = {
    'core/logic/room-code.ts': 'letters typed on another keyboard layout',
    'core/logic/word-lint.ts': 'the letters a word of a list may have',
    'core/logic/text.ts': 'ё and е are one letter for comparing',
    'core/news/scenes.tsx': 'the two languages side by side in the pictures of 1.12',
    'core/platform/forms.ts': 'answers of the Google forms, as they are written there',
    'core/ui/slab.ts': 'hyphenation',
    'core/ui/type.ts': 'measuring the typeface',
    'games/artist/logic/engine.ts': 'widths of letters',
    'games/bunker/logic/content.ts': 'ids of the tags of catastrophes',
    'games/bunker/logic/deal.ts': 'ids of the tags of catastrophes',
    'games/fibs/logic/close.ts': 'letters that sound alike, for comparing answers',
    'games/spy/data/builtin.ts': 'ids of the tags of sets',
    'games/spy/logic/modules.ts': 'headers of files exported by old versions',
    'games/spy/logic/pool.ts': 'the names of the spy in any language',
    'games/spy/screens/library/Library.tsx': 'the id of the tag of own sets',
  };
  it('holds no text for players: they come from the message files', () => {
    const found = code.filter((f) => !/\/preview\.ts$|^core\/news\/notes\//.test(f.name) && !(f.name in ALLOWED) && /[Ѐ-ӿ]/.test(f.text)).map((f) => f.name);
    expect(found).toEqual([]);
  });
  it('names no language: order, case and numbers ask the one in use', () => {
    // The notes of 1.12 offer the other of the two languages by name.
    const found = code.filter((f) => f.name !== 'core/news/News.tsx' && /['"]uk(-UA)?['"]/.test(f.text.replace(/languages: \['uk'\]|locale\.value === 'uk'/g, ''))).map((f) => f.name);
    expect(found).toEqual([]);
  });
});

/* ─────────────────────────── The mechanism ─────────────────────────── */

describe('perLanguage', () => {
  it('takes what the language in use has, at once when it is in the bundle', () => {
    const got: string[] = [];
    void perLanguage({ uk: 'слова' }, (v) => got.push(v)).load();
    expect(got).toEqual(['слова']);
  });
  it('changes everything in one step, after all of it has come', async () => {
    const seen: [string, string][] = [];
    let word = '';
    let release = (_: string) => {};
    const part = perLanguage({ uk: 'Кіт', qps: () => new Promise<string>((r) => (release = r)) }, (v) => (word = v));
    await part.load();
    const stop = locale.subscribe((l) => void seen.push([l, word]));
    const switching = setLanguage('qps');
    await Promise.resolve();
    expect([locale.value, word]).toEqual(['uk', 'Кіт']);
    release('Katze');
    expect(await switching).toBe(true);
    expect([locale.value, word]).toEqual(['qps', 'Katze']);
    expect(seen).toEqual([['uk', 'Кіт'], ['qps', 'Katze']]);
    stop();
  });
  it('keeps the old language when a part cannot be fetched', async () => {
    const bad = perLanguage({ uk: 1, qps: () => Promise.reject(new Error('offline')) }, () => {});
    await bad.load();
    // Only this test's part fails, and it stays registered: let it work afterwards.
    expect(await setLanguage('qps')).toBe(false);
    expect(locale.value).toBe('uk');
  });
  it('leaves alone what nobody has asked for yet', async () => {
    let fetched = 0;
    perLanguage({ uk: 1, de: () => (fetched++, Promise.resolve(2)) }, () => {});
    await setLanguage('de');
    expect([fetched, locale.value]).toEqual([0, 'de']);
  });
  it('a language that is only begun keeps the Ukrainian words and cards, and what is remembered about them', async () => {
    const got: [string, string][] = [];
    await perLanguage({ uk: 'слова', de: 'Wörter' }, (v, lang) => got.push([v, lang])).load();
    for (const lang of ['en', 'de', 'ru']) expect(await setLanguage(lang)).toBe(true);
    expect(got).toEqual([['слова', 'uk'], ['Wörter', 'de'], ['слова', 'uk']]);
    expect(perLangKey('tlumach:seen', 'ru')).toBe('tlumach:seen');
    expect([t('core.settings.title'), t('spy.title'), t('core.deal.passWord')]).toEqual(['Настройки', 'Шпион', 'Передати']);
  });
  it('says so when the language has nothing, and never deals Ukrainian words instead', async () => {
    const got: number[] = [];
    const part = perLanguage({ uk: 1 }, (v) => got.push(v));
    locale.value = 'de';
    await expect(part.load()).rejects.toThrow();
    expect(got).toEqual([]);
  });
  it('knows when everything asked for is there', async () => {
    let word = '';
    const part = perLanguage({ uk: () => new Promise<string>((r) => setTimeout(() => r('ось'), 5)) }, (v) => (word = v));
    void part.load();
    await partsHere();
    expect(word).toBe('ось');
  });
  it('stores each language apart, Ukrainian where it always was', () => {
    expect([perLangKey('tlumach:seen', 'uk'), perLangKey('tlumach:seen', 'de')]).toEqual(['tlumach:seen', 'tlumach:seen:de']);
  });
});

describe('the language of a new phone', () => {
  const opens = (...phone: string[]) => resolveLanguage('system', phone, supportedLanguages());
  it('is the one of the phone; German instead of English and of what the app does not speak, until English has games', () => {
    expect([opens('uk-UA'), opens('de-AT'), opens('ru'), opens('en-GB')]).toEqual(['uk', 'de', 'ru', 'de']);
    expect([opens('pl-PL'), opens(), opens('fr-FR', 'it-IT')]).toEqual(['de', 'de', 'de']);
    // The phone's second language is its owner's too.
    expect(opens('pl-PL', 'uk-UA')).toBe('uk');
  });
  it('gives way to the one that was chosen', () => {
    expect(['uk', 'en'].map((l) => resolveLanguage(l, ['en-US'], supportedLanguages()))).toEqual(['uk', 'en']);
  });
});

describe('what a language decides', () => {
  it('a word inside a sentence starts small, but not in German and not an abbreviation', () => {
    expect([inSentence('Тварини'), inSentence('Їжа'), inSentence('IT-фахівець')]).toEqual(['тварини', 'їжа', 'IT-фахівець']);
    locale.value = 'de';
    expect(inSentence('Tiere')).toBe('Tiere');
  });
  it('the alphabet and the numbers', () => {
    expect(['Їжак', 'Іван', 'Ґанок', 'Гора'].sort(compareText)).toEqual(['Гора', 'Ґанок', 'Іван', 'Їжак']);
    expect(formatNumber(20000).replace(/\s/g, ' ')).toBe('20 000');
    locale.value = 'de';
    expect(formatNumber(20000)).toBe('20.000');
  });
});

/* ─────────────────────────── The texts ─────────────────────────── */

const isPlural = (v: unknown): v is Record<string, string> => typeof v === 'object' && v !== null && typeof (v as { other?: unknown }).other === 'string' && typeof (v as { one?: unknown }).one === 'string';
const params = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

/** What is wrong with a translation: a key too few or too many, other parameters, a missing plural form. */
function problems(lang: string, from: unknown, to: unknown, path = ''): string[] {
  if (typeof from === 'string') {
    if (typeof to !== 'string' || !to) return [`${path}: missing`];
    return params(from).join() === params(to).join() ? [] : [`${path}: {${params(from)}} became {${params(to)}}`];
  }
  if (isPlural(from)) {
    if (!isPlural(to)) return [`${path}: missing`];
    const need = new Intl.PluralRules(lang).resolvedOptions().pluralCategories;
    return need.filter((c) => !to[c]).map((c) => `${path}: no form «${c}»`);
  }
  const a = from as Record<string, unknown>;
  const b = (to ?? {}) as Record<string, unknown>;
  return [...Object.keys(a).flatMap((k) => problems(lang, a[k], b[k], path ? `${path}.${k}` : k)), ...Object.keys(b).filter((k) => !(k in a)).map((k) => `${path}.${k}: not in the Ukrainian texts`)];
}

describe('translations', () => {
  it('the check itself finds what it should', () => {
    const from = { a: 'Гравців: {n}', b: { one: 'гра', few: 'гри', many: 'ігор', other: 'гри' }, c: 'так' };
    expect(problems('de', from, { a: 'Spieler: {n}', b: { one: 'Spiel', other: 'Spiele' }, c: 'ja' })).toEqual([]);
    expect(problems('ru', from, { a: 'Игроков: {k}', b: { one: 'игра', other: 'игры' }, d: 'x' })).toEqual(['a: {n} became {k}', 'b: no form «few»', 'b: no form «many»', 'c: missing', '.d: not in the Ukrainian texts']);
  });
  it('Ukrainian has every plural form it needs', () => {
    expect(problems('uk', uk, uk)).toEqual([]);
  });
  it('a language that is only begun says everything outside the games, and its games stand in grey', async () => {
    const inside = /^core\.(course|deal|people)\.\S+: missing$|^(?!core\.)\w+\.(?!(title|description):)\S+: missing$/;
    for (const lang of STUBS) {
      expect(problems(lang, uk, await (SHELLS as Record<string, () => Promise<unknown>>)[lang]!()).filter((p) => !inside.test(p))).toEqual([]);
      expect(GAMES.filter((g) => g.languages.includes(lang))).toEqual([]);
    }
  });
  it('every other language offered is complete, texts and content', async () => {
    for (const lang of READY.filter((l) => l !== 'uk' && !STUBS.includes(l))) {
      const shell = (SHELLS as Record<string, unknown>)[lang];
      expect(typeof shell, `${LANGUAGES[lang]}: src/i18n/${lang}.ts`).toBe('function');
      expect(problems(lang, uk, await (shell as () => Promise<unknown>)())).toEqual([]);
      // A game that is not in this language yet stands in the menu in grey, with its name and its line only (in the shell).
      for (const game of GAMES.filter((g) => g.languages.includes(lang)).map((g) => g.id)) {
        const [from, to] = await Promise.all(['uk', lang].map((l) => import(`../../src/games/${game}/i18n/${l}/index.ts`).then((m: Record<string, unknown>) => m[game])));
        expect(problems(lang, from, to, game)).toEqual([]);
      }
    }
  });
});

describe('the pseudo-language', () => {
  it('stretches words, keeps parameters and marks every message', () => {
    expect(pseudo('Гравців: {n}')).toBe('[Гра\u0301ааавців: {n}]');
    locale.value = 'qps';
    expect(t('core.menu.settings')).toMatch(/^\[.*\]$/);
    expect(t('core.menu.settings').length).toBeGreaterThan(uk.core.menu.settings.length * 1.25);
    expect(tn('core.units.player', 5)).toMatch(/^5 \[/);
  });
});
