import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanLine, countLabel, dedupeKey, FORMS, plural, truncate } from '../../src/core/logic/text';

// Invisible / special characters are always built from code points so this
// source file itself contains none of them.
const cp = (...codes: number[]): string => String.fromCodePoint(...codes);
const ZWSP = cp(0x200b);
const ZWNJ = cp(0x200c);
const ZWJ = cp(0x200d);
const LRM = cp(0x200e);
const RLM = cp(0x200f);
const BOM = cp(0xfeff);
const LRE = cp(0x202a);
const RLO = cp(0x202e);
const PDF = cp(0x202c);
const LRI = cp(0x2066);
const PDI = cp(0x2069);
const SHY = cp(0xad);
const NBSP = cp(0xa0);
const VS16 = cp(0xfe0f);
const BRAILLE_BLANK = cp(0x2800);
const RQ = cp(0x2019); // ’ — the canonical apostrophe
const LQ = cp(0x2018); // ‘
const MOD_APOS = cp(0x02bc); // ʼ
const EMOJI = cp(0x1f600);
const HEART = cp(0x2764) + VS16; // heavy black heart + emoji presentation selector
const FAMILY = [0x1f468, 0x1f469, 0x1f467].map((c) => cp(c)).join(ZWJ); // 5 code points, one grapheme
const FLAG_UA = cp(0x1f1fa, 0x1f1e6); // 2 regional indicators
const THUMB_TONE = cp(0x1f44d, 0x1f3fd); // 👍 + skin tone

const range = (a: number, b: number): number[] => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const cps = (s: string): number => Array.from(s).length;

const isWellFormed = (s: string): boolean =>
  Array.from(s).every((ch) => {
    const c = ch.codePointAt(0)!;
    return c < 0xd800 || c > 0xdfff;
  });

describe('cleanLine', () => {
  it.each([undefined, null, 5, true, {}, [], ['a']])('returns "" for non-string input %s', (v) => {
    expect(cleanLine(v, 40)).toBe('');
  });

  it('strips a zero-width space inside a word', () => {
    expect(cleanLine('Ки' + ZWSP + 'їв', 40)).toBe('Київ');
  });

  it('strips BOM, soft hyphen, LRM/RLM', () => {
    expect(cleanLine(BOM + 'Ки' + SHY + 'їв' + LRM + RLM, 40)).toBe('Київ');
  });

  it('strips bidi embeddings/overrides/isolates (RLO, LRE, PDF, LRI, PDI) so text cannot be visually reversed', () => {
    expect(cleanLine('abc' + RLO + 'def' + PDF, 40)).toBe('abcdef');
    expect(cleanLine(LRE + 'Львів' + PDF, 40)).toBe('Львів');
    expect(cleanLine(LRI + 'Одеса' + PDI, 40)).toBe('Одеса');
  });

  const invisibles = [
    ...range(0x00, 0x08),
    ...range(0x0e, 0x1f),
    ...range(0x7f, 0x84),
    ...range(0x86, 0x9f),
    0xad,
    0x034f,
    0x061c,
    0x115f,
    0x1160,
    0x17b4,
    0x17b5,
    ...range(0x180b, 0x180f),
    0x200b,
    0x200e,
    0x200f,
    ...range(0x202a, 0x202e),
    ...range(0x2060, 0x206f),
    0x2800,
    0x3164,
    ...range(0xfe00, 0xfe0e),
    0xfeff,
    0xffa0,
    ...range(0xfff0, 0xfffb),
    ...range(0x1bca0, 0x1bca3),
    ...range(0x1d173, 0x1d17a),
    0xe0001,
    ...range(0xe0020, 0xe007f),
    0xe0100,
    0xe01ef,
  ];
  it(`removes every listed invisible / looks-empty code point (${invisibles.length} of them)`, () => {
    for (const c of invisibles) {
      expect(cleanLine('a' + cp(c) + 'b', 40), `U+${c.toString(16)}`).toBe('ab');
    }
  });

  it('turns line/page breaks into a space instead of gluing words: TAB LF VT FF CR NEL LS PS', () => {
    for (const c of [0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x85, 0x2028, 0x2029]) {
      expect(cleanLine('Біла' + cp(c) + 'Церква', 40), `U+${c.toString(16)}`).toBe('Біла Церква');
    }
    expect(cleanLine('  a\tb\nc\r\nd  ', 40)).toBe('a b c d');
  });

  it('removes Unicode tag characters (invisible "ASCII smuggling")', () => {
    const hidden = cp(0xe0001, 0xe0068, 0xe0069, 0xe007f);
    expect(cleanLine('Київ' + hidden, 40)).toBe('Київ');
    expect(dedupeKey('Київ' + hidden)).toBe(dedupeKey('Київ'));
  });

  it('keeps ZWJ / ZWNJ / VS16 inside emoji sequences', () => {
    expect(cleanLine(FAMILY + ' Родина', 40)).toBe(FAMILY + ' Родина');
    expect(cleanLine(HEART + ' Серце', 40)).toBe(HEART + ' Серце');
    expect(cleanLine(THUMB_TONE + FLAG_UA, 40)).toBe(THUMB_TONE + FLAG_UA);
    expect(cleanLine('a' + ZWNJ + 'b', 40)).toBe('a' + ZWNJ + 'b');
  });

  it('drops joiners that join nothing (word start, before a space, at the end)', () => {
    expect(cleanLine(ZWJ + 'Київ', 40)).toBe('Київ');
    expect(cleanLine(VS16 + 'Київ', 40)).toBe('Київ');
    expect(cleanLine('Київ' + ZWJ, 40)).toBe('Київ');
    expect(cleanLine('Київ' + ZWNJ + ' Львів', 40)).toBe('Київ Львів');
    expect(cleanLine('a ' + ZWJ + ' b', 40)).toBe('a b');
    expect(cleanLine('a ' + VS16 + ZWJ + 'b', 40)).toBe('a b');
  });

  it('returns "" for text that would render as nothing', () => {
    expect(cleanLine(ZWSP + BOM + RLO + SHY + cp(0x3164), 40)).toBe('');
    expect(cleanLine(BRAILLE_BLANK.repeat(5), 40)).toBe('');
    expect(cleanLine(ZWJ + ZWNJ + VS16, 40)).toBe('');
    expect(cleanLine(' ' + ZWJ + ' ' + VS16 + ' ' + BRAILLE_BLANK + NBSP, 40)).toBe('');
    expect(cleanLine(cp(0x115f, 0x1160, 0xffa0), 40)).toBe('');
  });

  it('collapses NBSP and typographic spaces into one ASCII space', () => {
    const spaces = [0xa0, 0x1680, ...range(0x2000, 0x200a), 0x202f, 0x205f, 0x3000];
    for (const c of spaces) {
      expect(cleanLine('a' + cp(c) + cp(c) + 'b', 40), `U+${c.toString(16)}`).toBe('a b');
    }
    expect(cleanLine(NBSP + ' Київ ' + NBSP + NBSP, 40)).toBe('Київ');
    expect(cleanLine('a ' + NBSP + ' ' + ZWSP + ' b', 40)).toBe('a b');
  });

  it('normalises to NFC (decomposed й / ї / é become single code points)', () => {
    expect(cleanLine('и' + cp(0x306), 40)).toBe(cp(0x439));
    expect(cleanLine('і' + cp(0x308), 40)).toBe(cp(0x457));
    expect(cleanLine('e' + cp(0x301), 40)).toBe(cp(0xe9));
  });

  it.each([
    ["'", 'ASCII apostrophe'],
    ['`', 'backtick'],
    [MOD_APOS, 'U+02BC modifier letter apostrophe'],
    [LQ, 'U+2018 left single quote'],
    [RQ, 'U+2019 (already canonical)'],
    [cp(0xb4), 'U+00B4 acute accent'],
    [cp(0x2b9), 'U+02B9 modifier prime'],
    [cp(0x2032), 'U+2032 prime'],
  ])('normalises %s (%s) between letters to U+2019', (apos) => {
    expect(cleanLine('п' + apos + 'ять', 40)).toBe('п' + RQ + 'ять');
  });

  it('normalises every apostrophe in a multi-word string', () => {
    expect(cleanLine("Об'єкт д`Артаньяна сім" + MOD_APOS + 'я', 40)).toBe('Об' + RQ + 'єкт д' + RQ + 'Артаньяна сім' + RQ + 'я');
  });

  it('leaves apostrophes at word edges or next to digits/spaces alone', () => {
    expect(cleanLine("'Київ'", 40)).toBe("'Київ'");
    expect(cleanLine("Київ'", 40)).toBe("Київ'");
    expect(cleanLine("rock 'n' roll", 40)).toBe("rock 'n' roll");
    expect(cleanLine("5'6", 40)).toBe("5'6");
    expect(cleanLine("a''b", 40)).toBe("a''b");
  });

  it('truncates to max code points', () => {
    expect(cleanLine('a'.repeat(50), 40)).toBe('a'.repeat(40));
    expect(cleanLine('я'.repeat(41), 40)).toHaveLength(40);
  });

  it('never splits a surrogate pair when truncating emoji', () => {
    const out = cleanLine(EMOJI.repeat(50), 40);
    expect(cps(out)).toBe(40);
    expect(isWellFormed(out)).toBe(true);
    const mixed = cleanLine('a' + EMOJI.repeat(45), 40);
    expect(cps(mixed)).toBe(40);
    expect(isWellFormed(mixed)).toBe(true);
  });

  it('never splits a ZWJ sequence, a flag or a skin-tone emoji when truncating', () => {
    expect(cleanLine('a'.repeat(38) + FAMILY, 40)).toBe('a'.repeat(38));
    expect(cleanLine('a'.repeat(39) + FLAG_UA, 40)).toBe('a'.repeat(39));
    expect(cleanLine('a'.repeat(39) + THUMB_TONE, 40)).toBe('a'.repeat(39));
    expect(cleanLine('a'.repeat(35) + FAMILY + 'z', 40)).toBe('a'.repeat(35) + FAMILY);
  });

  it('caps "Zalgo" stacks at two combining marks per letter', () => {
    expect(cleanLine('a' + cp(0x301).repeat(60), 40)).toBe(('a' + cp(0x301)).normalize('NFC') + cp(0x301).repeat(2));
  });

  it('keeps a string whose UTF-16 length exceeds max but whose code-point count does not', () => {
    const s = EMOJI.repeat(30); // .length 60, 30 code points
    expect(cleanLine(s, 40)).toBe(s);
  });

  it('trims a trailing space left over by truncation', () => {
    expect(cleanLine('a'.repeat(39) + ' bcd', 40)).toBe('a'.repeat(39));
  });

  it('is idempotent', () => {
    const samples = [
      '  Об' + "'" + 'єкт  ' + ZWSP,
      'a' + NBSP + 'b',
      EMOJI.repeat(45),
      'п`ять ' + RLO + 'x',
      ZWJ + FAMILY + ZWJ + ' ' + VS16,
      'a'.repeat(37) + FAMILY,
      'Біла' + cp(0x85) + 'Церква',
    ];
    for (const s of samples) {
      const once = cleanLine(s, 40);
      expect(cleanLine(once, 40)).toBe(once);
    }
  });
});

describe('truncate', () => {
  it('returns the same string when short enough', () => {
    expect(truncate('abc', 3)).toBe('abc');
    expect(truncate('', 0)).toBe('');
    expect(truncate(FAMILY, 5)).toBe(FAMILY);
  });
  it('cuts by code points and never leaves a lone surrogate', () => {
    const out = truncate('ab' + EMOJI + EMOJI, 3);
    expect(out).toBe('ab' + EMOJI);
    expect(isWellFormed(out)).toBe(true);
  });
  it('cuts before a grapheme that does not fit', () => {
    expect(truncate('ab' + FAMILY, 4)).toBe('ab');
    expect(truncate('ab' + FLAG_UA + 'c', 3)).toBe('ab');
  });

  describe('fallback without Intl.Segmenter', () => {
    afterEach(() => {
      vi.unstubAllGlobals();
      vi.resetModules();
    });
    it('still never leaves a lone surrogate or a dangling ZWJ', async () => {
      const fakeIntl = Object.create(Intl) as typeof Intl;
      Object.defineProperty(fakeIntl, 'Segmenter', { value: undefined });
      vi.stubGlobal('Intl', fakeIntl);
      vi.resetModules();
      const mod = await import('../../src/core/logic/text');
      vi.unstubAllGlobals();
      const out = mod.cleanLine('a'.repeat(38) + FAMILY, 40); // a code-point cut lands right after a ZWJ
      expect(isWellFormed(out)).toBe(true);
      expect(out.endsWith(ZWJ)).toBe(false);
      expect(cps(out)).toBeLessThanOrEqual(40);
    });
  });
});

describe('dedupeKey', () => {
  const same = (a: string, b: string) => expect(dedupeKey(a), `${a} vs ${b}`).toBe(dedupeKey(b));

  it('is case-insensitive (Ukrainian letters included)', () => {
    same('КИЇВ', 'київ');
    same('Ґанок', 'ґанок');
    same('ЄВРОПА', 'європа');
    same('ІРПІНЬ', 'ірпінь');
  });

  it('is apostrophe-insensitive between letters', () => {
    same("П'ятихатки", 'Пʼятихатки');
    same("П'ятихатки", 'П' + RQ + 'ятихатки');
    same('П`ятихатки', 'П' + LQ + 'ятихатки');
    same("П'ятихатки", 'Пятихатки');
  });

  it('treats quotes at word edges the same as no quotes', () => {
    same('"Київ"', 'Київ');
    same('«Київ»', 'Київ');
    same('„Київ“', 'Київ');
    same(RQ + 'Київ' + RQ, 'Київ');
    same("'Київ'", 'Київ');
    same(LQ + 'Київ' + RQ, 'Київ');
  });

  it('ignores common punctuation and dashes', () => {
    same('Київ!', 'Київ');
    same('Київ.', 'Київ');
    same('Київ?', 'київ');
    same('(Київ)', 'Київ');
    same('Нью-Йорк', 'НьюЙорк');
    same('Нью–Йорк', 'Нью—Йорк');
    same('Київ ,  Львів', 'Київ Львів');
    same('Київ: центр;', 'Київ центр');
  });

  it('ignores invisible characters, emoji joiners/VS16 and extra whitespace', () => {
    same(' Ки' + ZWSP + 'їв ' + NBSP, 'Київ');
    same('Київ   Львів', 'Київ Львів');
    same('Ки' + ZWJ + 'їв', 'Київ');
    same('Ки' + ZWNJ + 'їв', 'Київ');
    same(HEART + ' Серце', cp(0x2764) + ' Серце');
    same('Київ' + BRAILLE_BLANK, 'Київ');
  });

  it('is ё/е-insensitive as its doc comment promises', () => {
    same('Ёлка', 'Елка');
    same('всё', 'все');
  });

  it('keeps genuinely different items apart', () => {
    expect(dedupeKey('Київ')).not.toBe(dedupeKey('Львів'));
    expect(dedupeKey('Ґанок')).not.toBe(dedupeKey('Ганок'));
    expect(dedupeKey('Кит')).not.toBe(dedupeKey('Кіт'));
    expect(dedupeKey(EMOJI + ' Бар')).not.toBe(dedupeKey('Бар'));
  });

  it('returns "" for empty, invisible-only or punctuation-only text', () => {
    expect(dedupeKey('')).toBe('');
    expect(dedupeKey(ZWSP + BOM)).toBe('');
    expect(dedupeKey(ZWJ + VS16)).toBe('');
    expect(dedupeKey('...!?')).toBe('');
    expect(dedupeKey('— – -')).toBe('');
  });
});

describe('plural', () => {
  const F = FORMS.location;
  it.each([
    [0, 'локацій'],
    [1, 'локація'],
    [2, 'локації'],
    [3, 'локації'],
    [4, 'локації'],
    [5, 'локацій'],
    [11, 'локацій'],
    [12, 'локацій'],
    [14, 'локацій'],
    [20, 'локацій'],
    [21, 'локація'],
    [22, 'локації'],
    [25, 'локацій'],
    [101, 'локація'],
    [104, 'локації'],
    [111, 'локацій'],
    [112, 'локацій'],
    [1000, 'локацій'],
    [1.5, 'локації'],
    [0.5, 'локації'],
  ])('plural(%s) → %s', (n, form) => {
    expect(plural(n, F)).toBe(form);
  });

  it('works with every predefined form set', () => {
    expect(countLabel(1, FORMS.player)).toBe('1 гравець');
    expect(countLabel(3, FORMS.player)).toBe('3 гравці');
    expect(countLabel(5, FORMS.spy)).toBe('5 шпигунів');
    expect(countLabel(2, FORMS.module)).toBe('2 модулі');
    expect(countLabel(21, FORMS.minute)).toBe('21 хвилина');
    expect(countLabel(14, FORMS.second)).toBe('14 секунд');
    expect(countLabel(5, FORMS.location)).toBe('5 локацій');
  });

  describe('fallback without Intl.PluralRules', () => {
    afterEach(() => {
      vi.unstubAllGlobals();
      vi.resetModules();
    });

    it('agrees with Intl.PluralRules for 0..1000', async () => {
      const reference = new Intl.PluralRules('uk');
      const fakeIntl = Object.create(Intl) as typeof Intl;
      Object.defineProperty(fakeIntl, 'PluralRules', { value: undefined });
      vi.stubGlobal('Intl', fakeIntl);
      vi.resetModules();
      const mod = await import('../../src/core/logic/text');
      vi.unstubAllGlobals();
      const forms = ['one', 'few', 'many'] as const;
      for (let n = 0; n <= 1000; n++) {
        const expected = reference.select(n);
        expect(mod.plural(n, forms), `n=${n}`).toBe(expected === 'other' ? 'few' : expected);
      }
    });
  });
});
