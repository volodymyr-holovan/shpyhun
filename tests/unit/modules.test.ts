import { describe, expect, it } from 'vitest';
import {
  cleanList,
  duplicateIndices,
  EXPORT_FORMAT,
  exportJSON,
  exportText,
  fileNameFor,
  LIMITS,
  parseImport,
  parseListPreview,
  parseLocationList,
  sanitizeModule,
  uniqueName,
  type ModuleData,
} from '../../src/games/spy/logic/modules';

const cp = (...codes: number[]): string => String.fromCodePoint(...codes);
const ZWSP = cp(0x200b);
const LRM = cp(0x200e);
const BOM = cp(0xfeff);
const NBSP = cp(0xa0);
const RQ = cp(0x2019); // ’
const HOSPITAL = cp(0x1f3e5); // 🏥

const items = (text: string, existing?: string[]) => parseLocationList(text, existing).items;
const one = (s: string) => cleanList([s]).items;
const EMPTY = { items: [], duplicates: 0, overflow: 0, blanks: 0, tooLong: 0 };

describe('parseLocationList — splitting', () => {
  it('splits a newline list (LF, CRLF and CR)', () => {
    expect(items('Київ\nЛьвів\nОдеса')).toEqual(['Київ', 'Львів', 'Одеса']);
    expect(items('Київ\r\nЛьвів\r\nОдеса')).toEqual(['Київ', 'Львів', 'Одеса']);
    expect(items('Київ\rЛьвів')).toEqual(['Київ', 'Львів']);
  });

  it('splits a single comma-separated line ("Аеропорт, Банк, Пляж" → 3 items)', () => {
    expect(items('Аеропорт, Банк, Пляж')).toEqual(['Аеропорт', 'Банк', 'Пляж']);
    expect(items('Київ,Львів,,Одеса,')).toEqual(['Київ', 'Львів', 'Одеса']);
    expect(items('\n\n  Київ, Львів  \n\n')).toEqual(['Київ', 'Львів']);
  });

  it('splits on semicolons in a single line and when every line has one', () => {
    expect(items('Київ; Львів; Одеса')).toEqual(['Київ', 'Львів', 'Одеса']);
    expect(items('Київ, Львів; Одеса')).toEqual(['Київ', 'Львів', 'Одеса']);
    expect(items('Київ; Львів\nОдеса; Харків')).toEqual(['Київ', 'Львів', 'Одеса', 'Харків']);
  });

  it('does not split commas inside a multi-line list (one item per line wins)', () => {
    expect(items('Нью-Йорк, США\nПариж, Франція')).toEqual(['Нью-Йорк, США', 'Париж, Франція']);
    expect(items('Київ; Львів\nОдеса')).toEqual(['Київ; Львів', 'Одеса']);
  });

  it('a spreadsheet paste (most lines contain a TAB) keeps the first column', () => {
    expect(items('Лікарня\tЛікар\nБанк\tКасир\nПляж\tРятувальник')).toEqual(['Лікарня', 'Банк', 'Пляж']);
    expect(items('Лікарня\tЛікар\tхірург\nБанк\tКасир\nПляж')).toEqual(['Лікарня', 'Банк', 'Пляж']);
  });

  it('a TAB in a minority of lines is just whitespace', () => {
    expect(items('Лікарня\tЛікар\nБанк\nПляж')).toEqual(['Лікарня Лікар', 'Банк', 'Пляж']);
  });

  it('tab-indented lines are not mistaken for an empty first column', () => {
    expect(items('\t- Банк\n\t- Пляж\n\t\tЛіс')).toEqual(['Банк', 'Пляж', 'Ліс']);
  });
});

describe('parseLocationList — markers, quotes, punctuation', () => {
  it.each([
    ['1. Лікарня', 'Лікарня'],
    ['1)Банк', 'Банк'],
    ['12. Суми', 'Суми'],
    ['100) Луцьк', 'Луцьк'],
    ['7.Рівне', 'Рівне'],
    ['1-й поверх', '1-й поверх'],
    ['7 чудес світу', '7 чудес світу'],
    ['1.5 км від міста', '1.5 км від міста'],
    ['7:40', '7:40'],
    ['1000. Подія', '1000. Подія'],
    ['2024', '2024'],
    ['24/7 магазин', '24/7 магазин'],
    ['1+1 студія', '1+1 студія'],
    ['3D-кінотеатр', '3D-кінотеатр'],
    ['— Пляж', 'Пляж'],
    ['– Дніпро', 'Дніпро'],
    ['- Київ', 'Київ'],
    ['-20 градусів', '-20 градусів'],
    ['• Львів', 'Львів'],
    ['* Одеса', 'Одеса'],
    ['*Секретна база', 'Секретна база'],
    ['· Рівне', 'Рівне'],
    ['▪ Луцьк', 'Луцьк'],
    ['● Суми', 'Суми'],
    ['◦ Ірпінь', 'Ірпінь'],
    ['► Ужгород', 'Ужгород'],
    ['(3) Одеса', 'Одеса'],
    ['[4] Харків', 'Харків'],
    ['«Кав’ярня»;', 'Кав’ярня'],
    [HOSPITAL + ' Лікарня', HOSPITAL + ' Лікарня'],
  ])('%j → %j', (input, expected) => {
    expect(one(input)).toEqual([expected]);
    expect(items(`${input}\nЗаглушка`)).toEqual([expected, 'Заглушка']);
  });

  it('strips markers after cleaning, so an invisible prefix does not hide them', () => {
    expect(items(ZWSP + '1. Київ\n' + LRM + '- Львів\n' + BOM + '• Одеса\n' + NBSP + '2) Харків')).toEqual(['Київ', 'Львів', 'Одеса', 'Харків']);
  });

  it('strips stacked markers ("1. 2. Банк", "- 1. Банк")', () => {
    expect(one('1. 2. Банк')).toEqual(['Банк']);
    expect(one('- 1. Банк')).toEqual(['Банк']);
    expect(one('1. «Лікарня».')).toEqual(['Лікарня']);
  });

  it('strips Markdown "# " / "> " so a location can never look like a text-format heading', () => {
    expect(items('# Школа\n> Банк\n## Ліс')).toEqual(['Школа', 'Банк', 'Ліс']);
    expect(one('#хештег')).toEqual(['#хештег']);
  });

  it.each([
    ['«Кафе»', 'Кафе'],
    ['“Кафе”', 'Кафе'],
    ['„Кафе“', 'Кафе'],
    ['"Кафе"', 'Кафе'],
    ["'Кафе'", 'Кафе'],
    ['‘Кафе’', 'Кафе'],
    ["'Кав'ярня'", 'Кав’ярня'],
    ['’Кав’ярня’', 'Кав’ярня'],
    ['«Кафе».', 'Кафе'],
  ])('strips surrounding quotes: %j → %j', (input, expected) => {
    expect(one(input)).toEqual([expected]);
  });

  it.each(['«Кафе» і «Бар»', 'Кафе «Ромашка»', '«Ромашка» кафе', '«Кафе «Ромашка»»', '«Кафе', 'Кафе»'])(
    'leaves quotes that are not one surrounding pair: %j',
    (input) => {
      expect(one(input)).toEqual([input]);
    },
  );

  it('strips trailing . , ; : but not ! or ?', () => {
    expect(one('Банк.')).toEqual(['Банк']);
    expect(one('Банк,;:')).toEqual(['Банк']);
    expect(one('Бар...')).toEqual(['Бар']);
    expect(one('Банк!')).toEqual(['Банк!']);
    expect(one('Що?')).toEqual(['Що?']);
    expect(one('Т.Г. Шевченка')).toEqual(['Т.Г. Шевченка']);
  });
});

describe('parseLocationList — counting and limits', () => {
  it('drops blank and marker-only entries and counts them only between items', () => {
    const r = parseLocationList('\n\nКиїв\n\n   \n' + NBSP + '\n1.\n-\n•\n\tЛьвів\t\n\n');
    expect(r).toEqual({ items: ['Київ', 'Львів'], duplicates: 0, overflow: 0, blanks: 6, tooLong: 0 });
  });

  it('punctuation-only entries count as blanks', () => {
    expect(parseLocationList('Київ\n!!!\n...\n«»\nЛьвів')).toEqual({ ...EMPTY, items: ['Київ', 'Львів'], blanks: 3 });
    expect(parseLocationList('Київ\n!!!\n...')).toEqual({ ...EMPTY, items: ['Київ'] });
  });

  it('empty input gives an empty result', () => {
    expect(parseLocationList('')).toEqual(EMPTY);
    expect(parseLocationList('\n\n  \n')).toEqual(EMPTY);
  });

  it('removes duplicates case-, apostrophe-, quote- and punctuation-insensitively and counts them', () => {
    const r = parseLocationList("Київ\nкиїв\nКИЇВ!\nЛьвів\nОб'єкт\nОбʼєкт\nОб" + RQ + 'єкт\n«Львів»\nЛьвів.');
    expect(r.items).toEqual(['Київ', 'Львів', 'Об' + RQ + 'єкт']);
    expect(r.duplicates).toBe(6);
  });

  it('treats items that duplicate existing ones as duplicates', () => {
    const r = parseLocationList('Київ\nОдеса\nпʼятихатки', ['київ', "П'ятихатки"]);
    expect(r.items).toEqual(['Одеса']);
    expect(r.duplicates).toBe(2);
  });

  it('cleans invisible characters and odd spaces in each item', () => {
    expect(items('Ки' + ZWSP + 'їв\nБіла' + NBSP + NBSP + 'Церква')).toEqual(['Київ', 'Біла Церква']);
  });

  it(`caps a module at ${LIMITS.locationsPerModule} items and counts the overflow`, () => {
    const text = Array.from({ length: LIMITS.locationsPerModule + 5 }, (_, i) => `Місце ${i}`).join('\n');
    const r = parseLocationList(text);
    expect(r.items).toHaveLength(LIMITS.locationsPerModule);
    expect(r.overflow).toBe(5);
    expect(r.items[0]).toBe('Місце 0');
    expect(r.items.at(-1)).toBe(`Місце ${LIMITS.locationsPerModule - 1}`);
  });

  it('counts existing items toward the cap', () => {
    const existing = Array.from({ length: LIMITS.locationsPerModule - 2 }, (_, i) => `Старе ${i}`);
    const r = parseLocationList('Нове 1\nНове 2\nНове 3\nНове 4', existing);
    expect(r.items).toEqual(['Нове 1', 'Нове 2']);
    expect(r.overflow).toBe(2);
  });

  it('a duplicate past the cap counts as a duplicate, not as overflow', () => {
    const lines = Array.from({ length: LIMITS.locationsPerModule }, (_, i) => `Місце ${i}`);
    const r = parseLocationList([...lines, 'місце 0', 'Зовсім нове'].join('\n'));
    expect(r.duplicates).toBe(1);
    expect(r.overflow).toBe(1);
  });

  it(`truncates long items to ${LIMITS.location} code points, counts them as tooLong, dedupes on the cut text`, () => {
    const long = 'Дуже довга назва локації, яка ніяк не влазить у картку';
    const r = parseLocationList(`${long} А\n${long} Б\nКоротка`);
    expect(r.items).toHaveLength(2);
    expect(Array.from(r.items[0]!).length).toBeLessThanOrEqual(LIMITS.location);
    expect(r.duplicates).toBe(1);
    expect(r.tooLong).toBe(1);
  });

  it('a cut that lands on a comma does not leave trailing punctuation', () => {
    expect(one('А'.repeat(39) + ', хвіст')).toEqual(['А'.repeat(39)]);
  });

  it('every returned item is clean, non-empty and within the length limit', () => {
    const noisy = ['  1. ' + ZWSP + 'Київ  ', '-' + NBSP + 'Львів', 'x'.repeat(100), cp(0x1f600).repeat(60), '(4)' + LRM + 'Одеса', '«' + 'я'.repeat(50) + '»'];
    for (const it of items(noisy.join('\n'))) {
      expect(it).not.toBe('');
      expect(it).toBe(it.trim());
      expect(Array.from(it).length).toBeLessThanOrEqual(LIMITS.location);
      expect(it).not.toMatch(/\s{2}/);
    }
  });

  it('cleaning is idempotent (a reload re-cleans stored lists and must not change them)', () => {
    const samples = [
      '1. 2. «Кав’ярня»;',
      'А'.repeat(39) + ', хвіст',
      '«' + 'я'.repeat(50) + '»',
      "'Кав'ярня'",
      '- 1.5 км від міста.',
      HOSPITAL + ' Лікарня',
      '— —  Пляж ;',
      '«Кафе» і «Бар».',
      'x'.repeat(39) + ' ' + cp(0x1f468, 0x200d, 0x1f469),
    ];
    for (const s of samples) {
      const once = cleanList([s]).items;
      expect(cleanList(once).items, s).toEqual(once);
    }
  });

  it('parses a 1 000-line paste quickly', () => {
    const text = Array.from({ length: 1000 }, (_, i) => `${(i % 999) + 1}. Місце номер ${i}`).join('\n');
    const t0 = performance.now();
    const r = parseLocationList(text);
    expect(performance.now() - t0).toBeLessThan(500);
    expect(r.items).toHaveLength(1000);
  });
});

describe('parseListPreview', () => {
  it('line separator never splits on commas, even for a single line', () => {
    expect(parseListPreview('Аеропорт, Банк').items).toEqual(['Аеропорт, Банк']);
    expect(parseListPreview('Аеропорт, Банк', [], 'line').items).toEqual(['Аеропорт, Банк']);
  });

  it('comma separator splits on commas and lines', () => {
    expect(parseListPreview('Аеропорт, Банк\nПляж, Ліс', [], 'comma').items).toEqual(['Аеропорт', 'Банк', 'Пляж', 'Ліс']);
    expect(parseListPreview('A; B, C', [], 'comma').items).toEqual(['A; B', 'C']);
  });

  it('semicolon separator splits on semicolons only (and lines)', () => {
    expect(parseListPreview('A; B, C\nD', [], 'semicolon').items).toEqual(['A', 'B, C', 'D']);
  });

  it('reports duplicates, blanks, tooLong (and overflow)', () => {
    const r = parseListPreview('Банк, , банк, ' + 'Я'.repeat(60) + ', Пляж,', ['Пляж'], 'comma');
    expect(r).toEqual({ items: ['Банк', 'Я'.repeat(40)], duplicates: 2, overflow: 0, blanks: 1, tooLong: 1 });
  });

  it('applies the spreadsheet first-column rule in line mode', () => {
    expect(parseListPreview('Лікарня\tЛікар\nБанк\tКасир').items).toEqual(['Лікарня', 'Банк']);
  });
});

describe('cleanList', () => {
  it('cleans pre-separated items without comma/semicolon splitting', () => {
    expect(cleanList(['Нью-Йорк, США'])).toEqual({ ...EMPTY, items: ['Нью-Йорк, США'] });
    expect(cleanList(['A; B', ' C; D '])).toEqual({ ...EMPTY, items: ['A; B', 'C; D'] });
  });

  it('dedupes against itself and existing items, collapses embedded newlines, strips markers', () => {
    expect(cleanList(['Київ', 'київ', 'Львів', 'Одеса\nцентр', '1. Рим'], ['Львів'])).toEqual({
      ...EMPTY,
      items: ['Київ', 'Одеса центр', 'Рим'],
      duplicates: 2,
    });
  });

  it('tolerates non-string entries at runtime', () => {
    expect(cleanList(['Київ', 5 as unknown as string, null as unknown as string, 'Львів']).items).toEqual(['Київ', 'Львів']);
  });
});

describe('duplicateIndices', () => {
  it('flags later duplicates only', () => {
    expect([...duplicateIndices(['Київ', 'Львів', 'київ', 'Одеса', 'Львів!', 'КИЇВ'])].sort()).toEqual([2, 4, 5]);
  });

  it('ignores empty / punctuation-only entries', () => {
    expect(duplicateIndices(['', '', '...', '!!!', 'Київ']).size).toBe(0);
  });

  it('detects apostrophe variants', () => {
    expect([...duplicateIndices(["П'ять", 'Пʼять', 'П`ять'])]).toEqual([1, 2]);
  });

  it('returns an empty set for no duplicates / empty list', () => {
    expect(duplicateIndices([]).size).toBe(0);
    expect(duplicateIndices(['a', 'b', 'c']).size).toBe(0);
  });
});

describe('sanitizeModule', () => {
  it.each([null, undefined, 42, 'Київ', true, [], [{ locations: ['a'] }], () => 1])('returns null for %s', (v) => {
    expect(sanitizeModule(v)).toBeNull();
  });

  it('returns null when locations are missing, not an array, empty, or contain no strings', () => {
    expect(sanitizeModule({ name: 'x' })).toBeNull();
    expect(sanitizeModule({ name: 'x', locations: 'Київ, Львів' })).toBeNull();
    expect(sanitizeModule({ name: 'x', locations: {} })).toBeNull();
    expect(sanitizeModule({ name: 'x', locations: [] })).toBeNull();
    expect(sanitizeModule({ name: 'x', locations: [1, null, {}, ['Київ'], true] })).toBeNull();
    expect(sanitizeModule({ name: 'x', locations: ['', '   ', ZWSP] })).toBeNull();
  });

  it('keeps only string items, cleaned and de-duplicated', () => {
    const m = sanitizeModule({ name: 'Міста', locations: ['Київ', 5, null, ' Львів ', {}, ['x'], 'київ', 'Ки' + ZWSP + 'їв'] });
    expect(m).toEqual({ name: 'Міста', description: '', locations: ['Київ', 'Львів'] });
  });

  it('accepts the "items" / "words" / "title" aliases', () => {
    expect(sanitizeModule({ title: 'T', items: ['a'] })).toEqual({ name: 'T', description: '', locations: ['a'] });
    expect(sanitizeModule({ words: ['a', 'b'] }, 'FB')?.locations).toEqual(['a', 'b']);
  });

  it('falls back to the fallback name, then "Без назви"', () => {
    expect(sanitizeModule({ locations: ['a'] })?.name).toBe('Без назви');
    expect(sanitizeModule({ locations: ['a'] }, 'Імпорт')?.name).toBe('Імпорт');
    expect(sanitizeModule({ name: '   ', locations: ['a'] }, 'Імпорт')?.name).toBe('Імпорт');
    expect(sanitizeModule({ name: ZWSP, locations: ['a'] }, 'Імпорт')?.name).toBe('Імпорт');
    expect(sanitizeModule({ name: 42, locations: ['a'] }, 'Імпорт')?.name).toBe('Імпорт');
    expect(sanitizeModule({ name: '', locations: ['a'] }, '   ')?.name).toBe('Без назви');
  });

  it('truncates name and description and ignores a non-string description', () => {
    const m = sanitizeModule({ name: 'N'.repeat(100), description: 'D'.repeat(500), locations: ['a'] })!;
    expect(m.name).toHaveLength(LIMITS.moduleName);
    expect(m.description).toHaveLength(LIMITS.description);
    expect(sanitizeModule({ description: { evil: 1 }, locations: ['a'] })?.description).toBe('');
  });

  it('returns exactly name/description/locations — never foreign keys', () => {
    const m = sanitizeModule({ name: 'x', locations: ['a'], extra: 1, id: 'evil', builtin: true });
    expect(Object.keys(m!).sort()).toEqual(['description', 'locations', 'name']);
  });

  it('is immune to __proto__ / constructor pollution payloads', () => {
    const raw = JSON.parse('{"__proto__":{"polluted":1},"constructor":{"prototype":{"polluted2":1}},"name":"x","locations":["a","b"]}');
    const m = sanitizeModule(raw)!;
    expect(m).toEqual({ name: 'x', description: '', locations: ['a', 'b'] });
    expect(Object.keys(m).sort()).toEqual(['description', 'locations', 'name']);
    expect(Object.getPrototypeOf(m)).toBe(Object.prototype);
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
    expect(({} as Record<string, unknown>)['polluted2']).toBeUndefined();
    expect(Object.prototype.hasOwnProperty.call(Object.prototype, 'polluted')).toBe(false);
  });

  it('a __proto__ payload cannot smuggle in locations or a name', () => {
    expect(sanitizeModule(JSON.parse('{"__proto__":{"locations":["a"],"name":"evil"}}'))).toBeNull();
  });

  it('does not read inherited properties', () => {
    expect(sanitizeModule(Object.create({ locations: ['a', 'b'], name: 'inherited' }) as object)).toBeNull();
  });

  it('keeps a single location that contains a comma as one location', () => {
    expect(sanitizeModule({ name: 'x', locations: ['Вашингтон, округ Колумбія'] })?.locations).toEqual(['Вашингтон, округ Колумбія']);
  });

  it('keeps locations that contain semicolons intact', () => {
    expect(sanitizeModule({ name: 'x', locations: ['A; B', 'C; D'] })?.locations).toEqual(['A; B', 'C; D']);
  });

  it(`caps a huge location list at ${LIMITS.locationsPerModule}`, () => {
    const m = sanitizeModule({ name: 'x', locations: Array.from({ length: 5000 }, (_, i) => `L${i}`) })!;
    expect(m.locations).toHaveLength(LIMITS.locationsPerModule);
  });
});

describe('exportText / text import format', () => {
  const mods: ModuleData[] = [
    { name: 'Космос', description: 'Усе про космос', locations: ['Місяць', 'Марс', 'Орбітальна станція'] },
    { name: 'Об' + RQ + 'єкти', description: '', locations: ['Сім' + RQ + 'я', 'Нью-Йорк, США', 'Підводний човен'] },
  ];

  it('writes "# name", "> description", one location per line, modules separated by a blank line', () => {
    expect(exportText(mods[0]!)).toBe('# Космос\n> Усе про космос\nМісяць\nМарс\nОрбітальна станція');
    expect(exportText(mods)).toBe(exportText(mods[0]!) + '\n\n' + exportText(mods[1]!));
    expect(exportText(mods[1]!)).not.toContain('>');
    expect(exportText({ name: '', description: '', locations: ['a'] })).toBe('# Без назви\na');
  });

  it.each([0, 1])('round-trips one module (%i)', (i) => {
    expect(parseImport(exportText(mods[i]!))).toEqual({ modules: [mods[i]], errors: [] });
  });

  it('round-trips several modules at once', () => {
    expect(parseImport(exportText(mods))).toEqual({ modules: mods, errors: [] });
  });

  it('parses several hand-written modules, multi-line descriptions and ## headings', () => {
    const r = parseImport('# Космос\n> Про\n> космос\nМісяць\nМарс\n\n## Море\nПляж\nПірс');
    expect(r).toEqual({
      modules: [
        { name: 'Космос', description: 'Про космос', locations: ['Місяць', 'Марс'] },
        { name: 'Море', description: '', locations: ['Пляж', 'Пірс'] },
      ],
      errors: [],
    });
  });

  it('lines before the first heading form a module with the fallback name', () => {
    const r = parseImport('Аеропорт\nБанк\n# Море\nПляж', 'Мій список');
    expect(r.modules.map((m) => [m.name, m.locations])).toEqual([
      ['Мій список', ['Аеропорт', 'Банк']],
      ['Море', ['Пляж']],
    ]);
  });

  it('a heading without locations is skipped with a message; a bare "#" gets the fallback name', () => {
    const r = parseImport('# Порожній\n\n# Повний\nБанк\n#\nПляж');
    expect(r.modules.map((m) => m.name)).toEqual(['Повний', 'Імпортований набір']);
    expect(r.errors).toEqual(['Набір «Порожній» без локацій — пропущено.']);
  });

  it('only headings, no locations → one clear error', () => {
    expect(parseImport('# A\n# B')).toEqual({ modules: [], errors: ['Не знайшлося жодної локації. Один рядок — одна локація.'] });
  });

  it('"#хештег" is a location, not a heading', () => {
    expect(parseImport('#хештег\nБанк').modules[0]?.locations).toEqual(['#хештег', 'Банк']);
  });

  it(`caps the number of text modules at ${LIMITS.modules}`, () => {
    const text = Array.from({ length: LIMITS.modules + 3 }, (_, i) => `# M${i}\nБанк`).join('\n');
    const r = parseImport(text);
    expect(r.modules).toHaveLength(LIMITS.modules);
    expect(r.errors).toEqual([`Узято лише перші ${LIMITS.modules} наборів.`]);
  });

  describe('legacy format (Шпигун · модуль / Назва: / Опис: / ---)', () => {
    it('is still accepted', () => {
      const r = parseImport('Шпигун · модуль\nНазва: Космос\nОпис: Про космос\n---\nМісяць\nМарс');
      expect(r).toEqual({ modules: [{ name: 'Космос', description: 'Про космос', locations: ['Місяць', 'Марс'] }], errors: [] });
    });

    it('header without a separator, case-insensitive keys, blank line after header', () => {
      expect(parseImport('НАЗВА: Космос\n\nМісяць\nМарс').modules[0]).toEqual({ name: 'Космос', description: '', locations: ['Місяць', 'Марс'] });
      expect(parseImport('назва:Космос\nопис : x\nМісяць').modules[0]).toEqual({ name: 'Космос', description: 'x', locations: ['Місяць'] });
    });

    it('accepts other separators (===, ___, ***, —)', () => {
      for (const sep of ['===', '___', '***', '—', '------']) {
        expect(parseImport(`Назва: К\n${sep}\nМісяць`).modules[0]?.locations, sep).toEqual(['Місяць']);
      }
    });

    it('empty name falls back; header-only → error', () => {
      expect(parseImport('Назва:\n---\nМісяць').modules[0]?.name).toBe('Імпортований набір');
      expect(parseImport('Шпигун · модуль\nНазва: Порожній\n---')).toEqual({
        modules: [],
        errors: ['Не знайшлося жодної локації. Один рядок — одна локація.'],
      });
    });

    it('a first line merely starting with "Шпигун" is a location, not a header', () => {
      for (const first of ['Шпигун - база', 'Шпигун: штаб', 'Шпигун·набір']) {
        const r = parseImport(`${first}\nБанк`);
        expect(r.modules[0]?.name, first).toBe('Імпортований набір');
        expect(r.modules[0]?.locations, first).toEqual([first, 'Банк']);
      }
    });
  });
});

describe('parseImport — JSON and plain text', () => {
  const mods: ModuleData[] = [
    { name: 'Космос', description: 'Усе про космос', locations: ['Місяць', 'Марс', 'Орбітальна станція'] },
    { name: 'Об' + RQ + 'єкти', description: '', locations: ['Сім' + RQ + 'я', 'Нью-Йорк, США', 'Підводний човен'] },
  ];

  it('round-trips exportJSON', () => {
    const json = exportJSON(mods);
    const parsed = JSON.parse(json) as Record<string, unknown>;
    expect(parsed['format']).toBe(EXPORT_FORMAT);
    expect(parsed['version']).toBe(1);
    expect(parseImport(json)).toEqual({ modules: mods, errors: [] });
  });

  it('round-trips exportJSON for a single-location module whose location has a comma', () => {
    const single: ModuleData[] = [{ name: 'Столиця', description: '', locations: ['Вашингтон, округ Колумбія'] }];
    expect(parseImport(exportJSON(single)).modules).toEqual(single);
  });

  it('exportJSON only writes name/description/locations', () => {
    const libModule = { ...mods[0]!, id: 'u-1', builtin: false, createdAt: 1 };
    const lib: ModuleData[] = [libModule];
    const parsed = JSON.parse(exportJSON(lib)) as { modules: Record<string, unknown>[] };
    expect(Object.keys(parsed.modules[0]!).sort()).toEqual(['description', 'locations', 'name']);
  });

  it('accepts a bare array of modules and a single module object', () => {
    expect(parseImport(JSON.stringify(mods))).toEqual({ modules: mods, errors: [] });
    expect(parseImport(JSON.stringify({ name: 'Один', locations: ['a', 'b'] })).modules).toEqual([{ name: 'Один', description: '', locations: ['a', 'b'] }]);
  });

  it('a bare JSON array of strings becomes one module with the fallback name', () => {
    expect(parseImport('["Київ", "київ", " Львів ", "1. Одеса"]', 'Міста')).toEqual({
      modules: [{ name: 'Міста', description: '', locations: ['Київ', 'Львів', 'Одеса'] }],
      errors: [],
    });
    expect(parseImport('["", "  "]')).toEqual({ modules: [], errors: ['Не знайшлося жодної локації. Один рядок — одна локація.'] });
  });

  it('a mixed array imports the module objects and reports the rest', () => {
    const r = parseImport(JSON.stringify(['Київ', { name: 'M', locations: ['a'] }]));
    expect(r.modules).toEqual([{ name: 'M', description: '', locations: ['a'] }]);
    expect(r.errors).toEqual(['Пропущено записів без локацій: 1.']);
  });

  it('uses the fallback name for nameless JSON modules', () => {
    expect(parseImport('{"locations":["a"]}').modules[0]?.name).toBe('Імпортований набір');
    expect(parseImport('{"locations":["a"]}', 'Мій файл').modules[0]?.name).toBe('Мій файл');
  });

  it('skips unusable entries and reports how many', () => {
    const r = parseImport(JSON.stringify({ modules: [mods[0], { name: 'empty', locations: [] }, 42, null] }));
    expect(r.modules).toEqual([mods[0]]);
    expect(r.errors).toEqual(['Пропущено записів без локацій: 3.']);
  });

  it('reports when nothing usable was found', () => {
    expect(parseImport('{"modules":[]}').errors[0]).toBe('У файлі не знайшлося жодного набору з локаціями.');
    expect(parseImport('[]').errors[0]).toBe('У файлі не знайшлося жодного набору з локаціями.');
    expect(parseImport('[1, 2, 3]')).toEqual({ modules: [], errors: ['У файлі не знайшлося жодного набору з локаціями.', 'Пропущено записів без локацій: 3.'] });
  });

  it(`takes only the first ${LIMITS.modules} JSON modules`, () => {
    const many = Array.from({ length: LIMITS.modules + 10 }, (_, i) => ({ name: `M${i}`, locations: ['a'] }));
    const r = parseImport(JSON.stringify(many));
    expect(r.modules).toHaveLength(LIMITS.modules);
    expect(r.errors).toEqual([`Узято лише перші ${LIMITS.modules} наборів.`]);
  });

  it('JSON pollution payloads do not reach Object.prototype', () => {
    const r = parseImport('{"__proto__":{"pollutedImport":1},"modules":[{"__proto__":{"x":1},"name":"a","locations":["b"]}]}');
    expect(r.modules).toEqual([{ name: 'a', description: '', locations: ['b'] }]);
    expect(({} as Record<string, unknown>)['pollutedImport']).toBeUndefined();
    expect(({} as Record<string, unknown>)['x']).toBeUndefined();
  });

  it('text that starts with a bracket but is not JSON is read as a text list', () => {
    expect(parseImport('[1] Аеропорт\n[2] Банк').modules[0]?.locations).toEqual(['Аеропорт', 'Банк']);
    expect(parseImport('{Банк}\nПляж').modules[0]?.locations).toEqual(['{Банк}', 'Пляж']);
  });

  it('a broken file that clearly is JSON still gets the JSON error (no junk module)', () => {
    for (const bad of ['{"name": "x", }', '[{"name": "x"', '["Київ", "Льв', '{}}', '[]]', '{ "locations": [ }']) {
      expect(parseImport(bad), bad).toEqual({ modules: [], errors: ['Не вдалося прочитати JSON: файл пошкоджений або це не набір.'] });
    }
  });

  it('plain text without a header becomes one module with the fallback name', () => {
    expect(parseImport('Київ\nЛьвів\nОдеса')).toEqual({
      modules: [{ name: 'Імпортований набір', description: '', locations: ['Київ', 'Львів', 'Одеса'] }],
      errors: [],
    });
    expect(parseImport('Аеропорт, Банк, Пляж', 'Міста').modules[0]).toEqual({ name: 'Міста', description: '', locations: ['Аеропорт', 'Банк', 'Пляж'] });
  });

  it('empty / whitespace-only input → "nothing to import"', () => {
    for (const empty of ['', '   ', '\n\n\t', BOM, BOM + '  \n']) {
      expect(parseImport(empty)).toEqual({ modules: [], errors: ['Порожньо — нема чого імпортувати.'] });
    }
  });

  it('oversize input is rejected before parsing; exactly the limit is still parsed', () => {
    const big = parseImport('a'.repeat(LIMITS.importChars + 1));
    expect(big.modules).toEqual([]);
    expect(big.errors[0]).toMatch(/завеликий/);
    const max = parseImport('a'.repeat(LIMITS.importChars));
    expect(max.modules).toHaveLength(1);
    expect(max.modules[0]!.locations[0]).toHaveLength(LIMITS.location);
  });

  it('a BOM prefix is ignored for JSON and for text', () => {
    expect(parseImport(BOM + exportJSON(mods)).modules).toEqual(mods);
    expect(parseImport(BOM + exportText(mods)).modules).toEqual(mods);
    expect(parseImport(BOM + 'Київ\nЛьвів').modules[0]?.locations).toEqual(['Київ', 'Львів']);
  });
});

describe('uniqueName', () => {
  it('keeps a free name', () => {
    expect(uniqueName('Космос', ['Місто'])).toBe('Космос');
    expect(uniqueName('Космос', [])).toBe('Космос');
  });

  it('appends (2), (3)… when taken, case-insensitively', () => {
    expect(uniqueName('Космос', ['Космос'])).toBe('Космос (2)');
    expect(uniqueName('Космос', ['КОСМОС'])).toBe('Космос (2)');
    expect(uniqueName('Космос', ['Космос', 'космос (2)'])).toBe('Космос (3)');
  });

  it('does not stack suffixes: "Космос (2)" taken → "Космос (3)"', () => {
    expect(uniqueName('Космос (2)', ['Космос', 'Космос (2)'])).toBe('Космос (3)');
  });

  it('accepts any iterable', () => {
    expect(uniqueName('a', new Set(['a']))).toBe('a (2)');
  });

  it(`never exceeds the module-name limit (${LIMITS.moduleName}) when adding a suffix`, () => {
    const long = 'Я'.repeat(LIMITS.moduleName);
    const taken = [long];
    for (let i = 0; i < 12; i++) {
      const n = uniqueName(long, taken);
      expect(Array.from(n).length, n).toBeLessThanOrEqual(LIMITS.moduleName);
      expect(taken.map((t) => t.toLowerCase())).not.toContain(n.toLowerCase());
      taken.push(n);
    }
  });
});

describe('fileNameFor', () => {
  it.each([
    ['Космос', 'космос.shpyhun.json'],
    ['Мій набір №2!', 'мій-набір-2.shpyhun.json'],
    ['../../etc/passwd', 'etc-passwd.shpyhun.json'],
    ['a<b>c:d"e/f\\g|h?i*j', 'a-b-c-d-e-f-g-h-i-j.shpyhun.json'],
    ['  Їжа  ', 'їжа.shpyhun.json'],
    ['Ґанок і ЄВРО', 'ґанок-і-євро.shpyhun.json'],
    ['Об' + RQ + 'єкти', 'обєкти.shpyhun.json'],
    ["Об'єкти й сім'я", 'обєкти-й-сімя.shpyhun.json'],
    ['Пʼять', 'пять.shpyhun.json'],
    ['', 'module.shpyhun.json'],
    ['!!!', 'module.shpyhun.json'],
    ["'''", 'module.shpyhun.json'],
    [ZWSP + BOM, 'module.shpyhun.json'],
  ])('fileNameFor(%j) = %s', (name, expected) => {
    expect(fileNameFor(name)).toBe(expected);
  });

  it('only ever produces letters, digits and dashes before the extension, capped in length', () => {
    for (const name of ['x'.repeat(200), 'a / b \\ c', cp(0x1f600) + 'Емоджі', 'Нью-Йорк — Париж', 'CON', 'tab\tname']) {
      const f = fileNameFor(name);
      expect(f).toMatch(/^[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*\.shpyhun\.json$/u);
      expect(f.length).toBeLessThanOrEqual(40 + '.shpyhun.json'.length);
    }
  });
});

describe('module difficulty', () => {
  it('JSON keeps a valid difficulty, drops anything else', () => {
    expect(sanitizeModule({ name: 'A', locations: ['Банк', 'Пляж'], difficulty: 2 })?.difficulty).toBe(2);
    for (const bad of [0, 4, '2', 1.5, null, {}]) {
      expect(sanitizeModule({ name: 'A', locations: ['Банк', 'Пляж'], difficulty: bad })).not.toHaveProperty('difficulty');
    }
  });
  it('round-trips through the JSON export; unrated modules export no field', () => {
    const rated: ModuleData = { name: 'A', description: '', locations: ['Банк', 'Пляж'], difficulty: 3 };
    const plain: ModuleData = { name: 'B', description: '', locations: ['Школа', 'Парк'] };
    const back = parseImport(exportJSON([rated, plain]));
    expect(back.modules[0]!.difficulty).toBe(3);
    expect(back.modules[1]).not.toHaveProperty('difficulty');
    expect(JSON.parse(exportJSON([plain])).modules[0]).not.toHaveProperty('difficulty');
  });
  it('the text format is unchanged (older versions still import it)', () => {
    expect(exportText({ name: 'A', description: '', locations: ['Банк'], difficulty: 2 })).not.toMatch(/2|склад/i);
  });
});

describe('the built-in sets', () => {
  it('have a place in the library, every one of them: the start sorts nothing by the alphabet', async () => {
    const { builtins } = await import('../../src/games/spy/data/builtin');
    const { uk } = await import('../../src/games/spy/content/uk');
    expect(builtins.value.map((m) => m.id)).toEqual([...uk.order]);
  });
});
