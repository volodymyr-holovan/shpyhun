/**
 * «Бункер» content: the module sanitiser, import and export (src/games/bunker/logic/content.ts), the
 * stored-value parsers (persist.ts), the war policy lint (content/policy.ts) with its Cyrillic word
 * boundaries and exceptions, the other stop-lists (content/lint.ts), and linear time on hostile input.
 */
import { describe, expect, it } from 'vitest';
import baseJson from '../../src/games/bunker/content/uk/base.json';
import adultJson from '../../src/games/bunker/content/uk/adult.json';
import { bunker as copy } from '../../src/games/bunker/i18n/uk';
import { baseForbiddenHits, baseHealthHits, genderedWords, pregnancyHits, tabooHits, typographyProblems } from '../../src/games/bunker/content/lint';
import { EXCLUDED_TAGS, isExcluded, warExcluded, warHits, WAR_EXCEPTIONS } from '../../src/games/bunker/content/policy';
import {
  droppedCount,
  exportModule,
  freshId,
  importModule,
  itemCount,
  LIMITS,
  sanitizeModule,
  totalsOf,
  type BunkerModule,
} from '../../src/games/bunker/logic/content';
import { dedupeKey } from '../../src/core/logic/text';
import { historyKey, USED_MAX } from '../../src/games/bunker/logic/deal';
import {
  DEFAULT_SETUP,
  parseBuiltinPrefs,
  parseHistory,
  parseModuleIndex,
  parseSetup,
  parseUserModule,
  pushHistory,
  storedModule,
} from '../../src/games/bunker/logic/persist';
import { BASE } from './bunker-helpers';

const counter = () => {
  let i = 0;
  return () => `u${++i}`;
};
/** Invisible characters, built from code points so the source holds none. */
const [ZWSP, RLO, BOM] = [0x200b, 0x202e, 0xfeff].map((c) => String.fromCodePoint(c));
const NO_TOTALS = { modules: 0, items: 0, chars: 0 };
const file = (extra: Record<string, unknown>) => JSON.stringify({ format: 'shpyhun-bunker', version: 1, id: 'x', name: 'Мій', rating: 'base', ...extra });

describe('the built-in modules', () => {
  it('sanitise without dropping anything', () => {
    for (const [raw, id] of [[baseJson, 'base'], [adultJson, 'adult']] as const) {
      const r = sanitizeModule(raw, { id })!;
      expect(droppedCount(r.report)).toBe(0);
      expect(itemCount(r.module)).toBe(
        ['profession', 'body', 'health', 'hobby', 'baggage', 'fact', 'catastrophe', 'feature', 'threat'].reduce((n, c) => n + (raw as unknown as Record<string, unknown[]>)[c]!.length, 0),
      );
    }
  });

  it('hold no war-adjacent text, and the UI copy neither', () => {
    const texts = (m: BunkerModule) => [
      m.name,
      m.description,
      ...['profession', 'body', 'health', 'hobby', 'baggage', 'fact'].flatMap((c) => (m[c as 'body'] as { t?: string; m?: string; f?: string }[]).flatMap((x) => [x.t, x.m, x.f])),
      ...m.catastrophe.flatMap((c) => [c.title, c.text]),
      ...m.feature.map((x) => x.t),
      ...m.threat.map((x) => x.t),
    ];
    const all = [...texts(BASE), ...texts(sanitizeModule(adultJson, { id: 'adult' })!.module)].filter((s): s is string => !!s);
    expect(all.flatMap(warHits)).toEqual([]);
    const walk = (o: unknown): string[] => (typeof o === 'string' ? [o] : Object.values(o as object).flatMap(walk));
    expect(walk(copy).flatMap(warHits)).toEqual([]);
  });

  it('war catastrophes are excluded by default', () => {
    expect(EXCLUDED_TAGS).toEqual(['війна']);
    expect(warExcluded()).toBe(true);
    expect(isExcluded(['війна'])).toBe(true);
    expect(isExcluded(['природа'])).toBe(false);
  });
});

describe('the war lint', () => {
  it('matches stems at a Cyrillic word start, in any case', () => {
    expect(warHits('Укриття в підвалі')).toEqual(['Укритт']);
    expect(warHits('Повітряна ТРИВОГА')).toEqual(['ТРИВОГ']);
    expect(warHits('біля АЕС')).toEqual(['АЕС']);
    expect(warHits('сусідня аес')).toEqual(['аес']);
    expect(warHits('«Бомбосховище»')).toEqual(['Бомб']);
    expect(warHits('Ракетний  удар')).toEqual(['Ракетний  удар']);
    expect(warHits('ракетний обстріл')).toEqual(['обстріл']);
    expect(warHits('Карта лінії фронту')).toEqual(['фронт']);
  });

  it('does not match inside a word', () => {
    expect(warHits('Стриманий потяг')).toEqual([]); // «тяг», not a stem
    expect(warHits('Аквадамба')).toEqual([]); // «дамб» inside a word
    expect(warHits('Ліхтарик на динамо')).toEqual([]);
    expect(warHits('Неввійна')).toEqual([]);
  });

  it('honours the exceptions (false positives)', () => {
    expect(warHits('Тенісна ракетка')).toEqual([]);
    expect(warHits('Фронтенд-розробник')).toEqual([]);
    expect(warHits('Похід на полонину')).toEqual([]);
    expect(warHits('Танцює полонез')).toEqual([]);
    expect(warHits('Тривожність перед іспитом')).toEqual([]);
    expect(warHits('Нафтовий танкер')).toEqual([]);
    expect(warHits('Бомбоньєрка з цукерками')).toEqual([]);
    expect(warHits('Диверсифікація портфеля')).toEqual([]);
    expect(WAR_EXCEPTIONS.every(([, why]) => why.length > 0)).toBe(true);
    // An exception never hides a real stem next to it.
    expect(warHits('Ракетка і ракетний удар')).toEqual(['ракетний удар']);
  });

  it('is linear on hostile strings', () => {
    const hostile = ['ракетн' + ' '.repeat(50_000), 'ракетний'.repeat(20_000), 'а'.repeat(200_000), ('ракетн' + 'ь'.repeat(11) + '  ').repeat(5000)];
    for (const s of hostile) {
      const t = performance.now();
      warHits(s);
      tabooHits(s);
      baseForbiddenHits(s);
      genderedWords(s);
      typographyProblems(s);
      expect(performance.now() - t).toBeLessThan(200);
    }
  });
});

describe('the other stop-lists', () => {
  it('catch alcohol, drugs and crime (base), diagnoses (base health), pregnancy and taboos', () => {
    expect(baseForbiddenHits('Ящик пива')).toEqual(['пива']); // a whole-word stem
    expect(baseForbiddenHits('Пивонія в горщику')).toEqual([]);
    expect(baseForbiddenHits('Пиво')).toEqual(['Пиво']);
    expect(baseForbiddenHits('Пачка цигарок')).toEqual(['цигар']);
    expect(baseForbiddenHits('Злочинне минуле')).toEqual(['Злочин']);
    expect(baseForbiddenHits('Барабан')).toEqual([]);
    expect(baseHealthHits('Депресія')).toEqual(['Депрес']);
    expect(baseHealthHits('Сліпучий спалах')).toEqual(['Сліп']); // health only: never write it there
    expect(pregnancyHits('Вагітність')).toEqual(['Вагітн']);
    expect(tabooHits('Секстант')).toEqual([]);
    expect(tabooHits('Росінка на траві')).toEqual([]);
    expect(tabooHits('Совок і віник')).toEqual([]);
  });

  it('flags neutral texts that look gendered, not nominal phrases', () => {
    expect(genderedWords('Працював на маяку')).toEqual(['Працював']);
    expect(genderedWords('Закінчила школу')).toEqual(['Закінчила']);
    expect(genderedWords('Дуже сміливий')).toEqual(['сміливий']);
    expect(genderedWords('Чорний пояс з карате')).toEqual([]);
    expect(genderedWords('Три роки на маяку')).toEqual([]);
  });

  it('reports typography problems', () => {
    expect(typographyProblems('Кав’ярня')).toEqual([]);
    expect(typographyProblems("Кав'ярня")).toHaveLength(1);
    expect(typographyProblems('"Лапки"')).toHaveLength(1);
    expect(typographyProblems('Так - ні')).toHaveLength(1);
    expect(typographyProblems('кінець.')).toHaveLength(2);
    expect(typographyProblems(' Пробіл')).toContain('extra spaces');
  });
});

describe('sanitise, import and export', () => {
  it('round-trips the built-ins through export and import', () => {
    const r = importModule(exportModule(BASE), { existingIds: [], totals: NO_TOTALS, make: counter() });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.module).toEqual({ ...BASE, id: 'u1' });
    expect(droppedCount(r.report)).toBe(0);
  });

  it('fills defaults for missing v, sev, tags and years', () => {
    const r = importModule(
      file({ health: [{ t: 'Нежить' }], catastrophe: [{ title: 'Туман', text: 'Густий туман.' }], hobby: [{ t: 'Шахи', v: 7 }] }),
      { existingIds: [], totals: NO_TOTALS, make: counter() },
    );
    expect(r.ok && r.module.health[0]).toEqual({ t: 'Нежить', v: 0, sev: 1 });
    expect(r.ok && r.module.catastrophe[0]).toEqual({ title: 'Туман', text: 'Густий туман.', years: 1, tags: ['інше'] });
    expect(r.ok && r.module.hobby[0]).toEqual({ t: 'Шахи', v: 0 });
  });

  it('drops invalid, over-long, duplicate and war-adjacent items and counts them; keeps the rest', () => {
    const r = importModule(
      file({
        profession: [{ t: 'Лікар' }, { t: 'Суддя', common: true }, { m: 'Кухар', f: 'Кухарка' }, { m: 'Кухар', f: 'Кухарочка' }, { m: 'Лише' }, 'рядок'],
        baggage: [{ t: 'Я'.repeat(33) }, { t: 'Тенісна ракетка' }, { t: 'Карта укриттів' }, { t: '  тенісна   РАКЕТКА ' }],
        catastrophe: [{ title: 'Напад', text: 'Почалася війна.', tags: ['війна'] }, { title: 'Злива', text: 'Сирени не вщухають.' }],
        unknownField: [1, 2, 3],
      }),
      { existingIds: [], totals: NO_TOTALS, make: counter() },
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.module.profession).toEqual([{ t: 'Суддя', common: true, v: 0 }, { m: 'Кухар', f: 'Кухарка', v: 0 }]);
    expect(r.module.baggage.map((x) => x.t)).toEqual(['Тенісна ракетка']);
    // A war-tagged catastrophe is kept (the tag switch filters it at the deal); a war allusion elsewhere is dropped.
    expect(r.module.catastrophe.map((x) => x.title)).toEqual(['Напад']);
    expect(r.report).toMatchObject({ invalid: 3, tooLong: 1, duplicate: 2, policy: 2 });
  });

  it('keeps war-adjacent items when the policy allows war', () => {
    const r = importModule(file({ baggage: [{ t: 'Карта укриттів' }] }), { existingIds: [], totals: NO_TOTALS, make: counter(), excludedTags: [] });
    expect(r.ok && r.module.baggage).toHaveLength(1);
  });

  it('treats m === f as a common form and reads a newer version best-effort', () => {
    const raw = JSON.parse(file({ profession: [{ m: 'Бариста', f: 'Бариста', v: 1 }] }));
    const r = sanitizeModule({ ...raw, version: 3, future: { x: 1 } }, { id: 'a' })!;
    expect(r.module.profession).toEqual([{ t: 'Бариста', common: true, v: 1 }]);
    expect(r.report.newer).toBe(true);
  });

  it('refuses what is not a Bunker module, broken JSON, empty modules and oversized files', () => {
    const opts = { existingIds: [], totals: NO_TOTALS, make: counter() };
    expect(importModule('{', opts)).toEqual({ ok: false, reason: 'json' });
    expect(importModule(JSON.stringify({ format: 'shpyhun', version: 1 }), opts)).toEqual({ ok: false, reason: 'format' });
    expect(importModule(JSON.stringify({ format: 'shpyhun-bunker', version: 0 }), opts)).toEqual({ ok: false, reason: 'format' });
    expect(importModule(file({}), opts)).toEqual({ ok: false, reason: 'empty' });
    expect(importModule('x'.repeat(LIMITS.importChars + 1), opts)).toEqual({ ok: false, reason: 'tooBig' });
    expect(importModule(BOM + exportModule(BASE), opts).ok).toBe(true);
  });

  it('caps each category at 500 items and never walks an unbounded array', () => {
    const many = Array.from({ length: 5000 }, (_, i) => ({ t: `Річ ${i}` }));
    const r = importModule(file({ baggage: many }), { existingIds: [], totals: NO_TOTALS, make: counter() });
    expect(r.ok && r.module.baggage).toHaveLength(500);
    expect(r.ok && r.report.overflow).toBe(4500);
  });

  it('never trusts the id: built-in and existing ids are reassigned', () => {
    const opts = (existingIds: string[], make: () => string) => ({ existingIds, totals: NO_TOTALS, make });
    const r1 = importModule(exportModule(BASE), opts([], () => 'base'));
    expect(r1.ok && r1.module.id).not.toBe('base');
    const ids = ['u1', 'adult', 'u2', 'u3'];
    let i = 0;
    const r2 = importModule(exportModule(BASE), opts(['u1', 'u2'], () => ids[i++] ?? 'zz'));
    expect(r2.ok && r2.module.id).toBe('u3');
    expect(freshId(['m1'], () => 'base')).toBe('m2');
    expect(freshId([], () => 'Bad Id!')).toBe('m1');
  });

  it('enforces the totals across user modules', () => {
    const one = exportModule(BASE);
    const opts = (totals: { modules: number; items: number; chars: number }) => ({ existingIds: [], totals, make: counter() });
    expect(importModule(one, opts({ modules: 50, items: 0, chars: 0 }))).toEqual({ ok: false, reason: 'limitModules' });
    expect(importModule(one, opts({ modules: 1, items: 19_900, chars: 0 }))).toEqual({ ok: false, reason: 'limitItems' });
    expect(importModule(one, opts({ modules: 1, items: 0, chars: 1_990_000 }))).toEqual({ ok: false, reason: 'limitSize' });
    expect(totalsOf([BASE]).items).toBe(itemCount(BASE));
  });

  it('cleans invisible characters and odd apostrophes on import', () => {
    const r = importModule(file({ hobby: [{ t: 'Кав' + ZWSP + 'а' + RLO + 'рня' }, { t: "Пів'ячий спів" }] }), { existingIds: [], totals: NO_TOTALS, make: counter() });
    expect(r.ok && r.module.hobby.map((x) => x.t)).toEqual(['Каварня', 'Пів’ячий спів']);
  });
});

describe('stored values', () => {
  it('setup: defaults field by field', () => {
    expect(parseSetup({ count: 99, plan: 'weird', speech: 45, discussion: 7, modules: ['ok-1', 'BAD', 'ok-1', 3] })).toEqual({
      count: DEFAULT_SETUP.count,
      plan: 'auto',
      speech: 45,
      discussion: 0,
      modules: ['ok-1'],
    });
    expect(parseSetup('x')).toBeNull();
  });

  it('builtin prefs: 16+ only when explicitly on', () => {
    expect(parseBuiltinPrefs({ adult: true })).toEqual({ adult: true });
    expect(parseBuiltinPrefs({ adult: 'yes' })).toEqual({ adult: false });
    expect(parseBuiltinPrefs(null)).toBeNull();
  });

  it('history keeps the last 3 games, each as one bounded string of keys', () => {
    let h = parseHistory({ games: [] })!;
    for (let i = 0; i < 5; i++) h = pushHistory(h, `k${i}-_`);
    expect(h.games).toEqual(['k4-_', 'k3-_', 'k2-_']);
    expect(parseHistory(JSON.parse(JSON.stringify(h)))).toEqual(h);
    expect(parseHistory({ games: ['aa', 'bb', 'cc', 'dd'] })!.games).toHaveLength(3);
    expect(parseHistory({ games: 'x' })).toBeNull();
    const used = (x: unknown) => parseHistory({ games: [x] })!.games[0];
    expect(used('a'.repeat(USED_MAX))).toHaveLength(USED_MAX);
    for (const bad of [undefined, null, 7, ['ab'], 'abc', 'Не', 'a b ', 'ab\n', 'a'.repeat(USED_MAX + 2)]) expect(used(bad)).toBe('');
  });

  it('a history written by 1.5.0 still counts: its catastrophe and features', () => {
    const used = (x: unknown) => parseHistory({ games: [x] })!.games[0];
    // Two whole hashes become the keys of the same texts.
    const hash = (s: string) => {
      let v = 0x811c9dc5;
      for (const c of dedupeKey(s)) v = Math.imul(v ^ c.charCodeAt(0), 0x01000193) >>> 0;
      return v.toString(16).padStart(8, '0');
    };
    const [a, b] = [BASE.catastrophe[0]!.title, BASE.feature[0]!.t];
    expect(used({ cat: hash(a), feat: [hash(b)] })).toBe(historyKey(a) + historyKey(b));
    expect(used({ cat: 'Не ключ', feat: [hash(b)] })).toBe('');
    expect(used({ cat: hash(a), feat: ['zz', hash(b)] })).toBe(historyKey(a));
    expect(used({ cat: hash(a) })).toBe(historyKey(a));
    expect(used({ cat: hash(a), feat: new Array(500).fill(hash(b)) })).toHaveLength(12);
  });

  it('module index: unique, valid ids, never a built-in id, at most 50', () => {
    const idx = parseModuleIndex([{ id: 'a', enabled: true }, { id: 'a' }, { id: 'base' }, { id: 'B!' }, 7, ...Array.from({ length: 80 }, (_, i) => ({ id: `m${i}` }))]);
    expect(idx![0]).toEqual({ id: 'a', enabled: true });
    expect(idx).toHaveLength(50);
    expect(idx!.some((e) => e.id === 'base')).toBe(false);
    expect(parseModuleIndex({})).toBeNull();
  });

  it('a stored user module is sanitised again and takes its id from the key', () => {
    const stored = JSON.parse(JSON.stringify(storedModule({ ...BASE, id: 'u7' })));
    expect(parseUserModule({ ...stored, id: 'base' }, 'u7')).toEqual({ ...BASE, id: 'u7' });
    expect(parseUserModule(stored, 'base')).toBeNull();
    expect(parseUserModule({ nope: 1 }, 'u7')).toBeNull();
  });
});
