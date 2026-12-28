import { describe, expect, it } from 'vitest';
import { buildPool, poolHealth, searchKey, sortWords } from '../../src/games/spy/logic/pool';
import { dedupeKey } from '../../src/core/logic/text';

describe('buildPool', () => {
  it('unions modules with unique keys, keeps the first text, accumulates every module id', () => {
    const pool = buildPool([
      { id: 'a', locations: ['Банк', 'Лікарня', "П'ятихатки"] },
      { id: 'b', locations: ['БАНК!', 'Метро', 'Пʼятихатки'] },
      { id: 'c', locations: ['«Банк»', 'Парк'] },
    ]);
    expect(pool.map((p) => [p.text, p.moduleIds])).toEqual([
      ['Банк', ['a', 'b', 'c']],
      ['Лікарня', ['a']],
      ["П'ятихатки", ['a', 'b']],
      ['Метро', ['b']],
      ['Парк', ['c']],
    ]);
    const keys = pool.map((p) => p.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const p of pool) expect(p.key).toBe(dedupeKey(p.text));
  });

  it('does not repeat a module id when a module lists the same location twice', () => {
    const pool = buildPool([{ id: 'a', locations: ['Банк', 'банк', 'Банк.'] }]);
    expect(pool).toEqual([{ text: 'Банк', key: 'банк', moduleIds: ['a'] }]);
  });

  it('skips disabled keys for that module only', () => {
    const pool = buildPool([
      { id: 'a', locations: ['Банк', 'Лікарня'], disabled: new Set(['банк']) },
      { id: 'b', locations: ['Банк', 'Метро'] },
    ]);
    expect(pool.map((p) => [p.text, p.moduleIds])).toEqual([
      ['Лікарня', ['a']],
      ['Банк', ['b']],
      ['Метро', ['b']],
    ]);
  });

  it('skips blank / invisible-only / punctuation-only entries', () => {
    expect(buildPool([{ id: 'a', locations: ['', '  ', String.fromCodePoint(0x200b), '...', 'Банк'] }]).map((p) => p.text)).toEqual(['Банк']);
  });

  it('empty input → empty pool; does not mutate the modules', () => {
    expect(buildPool([])).toEqual([]);
    const mods = Object.freeze([Object.freeze({ id: 'a', locations: Object.freeze(['Банк']) })]);
    expect(() => buildPool(mods)).not.toThrow();
  });

  it('two calls return independent items (moduleIds arrays are not shared)', () => {
    const mods = [
      { id: 'a', locations: ['Банк'] },
      { id: 'b', locations: ['Банк'] },
    ];
    const p1 = buildPool(mods);
    p1[0]!.moduleIds.push('zzz');
    expect(buildPool(mods)[0]!.moduleIds).toEqual(['a', 'b']);
  });
});

describe('poolHealth', () => {
  it.each([
    [0, 'empty'],
    [1, 'tooSmall'],
    [2, 'small'],
    [7, 'small'],
    [8, 'ok'],
    [40, 'ok'],
    [41, 'large'],
    [5000, 'large'],
  ])('poolHealth(%i) = %s', (n, h) => {
    expect(poolHealth(n)).toBe(h);
  });
});

describe('sortWords', () => {
  it('orders "Ґанок, Єнот, Їжак, Іван, Абрикос" in Ukrainian alphabetical order', () => {
    expect(sortWords(['Ґанок', 'Єнот', 'Їжак', 'Іван', 'Абрикос'])).toEqual(['Абрикос', 'Ґанок', 'Єнот', 'Іван', 'Їжак']);
  });

  it('places Ґ after Г, Є after Е, І and Ї after И, Й after Ї', () => {
    expect(sortWords(['Йод', 'Їжак', 'Іван', 'Иней', 'Єнот', 'Ехо', 'Ґанок', 'Гора', 'Яма', 'Абрикос'])).toEqual([
      'Абрикос',
      'Гора',
      'Ґанок',
      'Ехо',
      'Єнот',
      'Иней',
      'Іван',
      'Їжак',
      'Йод',
      'Яма',
    ]);
  });

  it('is case-insensitive and does not mutate its input', () => {
    const input = Object.freeze(['яма', 'Банк', 'абрикос']);
    expect(sortWords(input)).toEqual(['абрикос', 'Банк', 'яма']);
    expect(input).toEqual(['яма', 'Банк', 'абрикос']);
  });
});

describe('searchKey', () => {
  it('ignores case, apostrophes and punctuation', () => {
    expect(searchKey("П'ять")).toBe(searchKey('пять'));
    expect(searchKey('Пʼять!')).toBe(searchKey('ПЯТЬ'));
    expect(searchKey('Нью-Йорк')).toBe('ньюйорк');
  });
});
