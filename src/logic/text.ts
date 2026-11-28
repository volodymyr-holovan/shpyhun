/**
 * Text hygiene for anything a user types or imports.
 * Everything rendered goes through Preact's text escaping, so this is not about
 * XSS — it is about invisible characters, spoofing (bidi overrides), runaway
 * lengths and consistent duplicate detection.
 */

// Character classes are built from numeric code points (String.fromCodePoint),
// so the source holds no literal invisible characters and no escapes to mangle.
const cls = (ranges: ReadonlyArray<readonly [number, number]>): string =>
  ranges
    .map(([a, b]) => (a === b ? String.fromCodePoint(a) : String.fromCodePoint(a) + '-' + String.fromCodePoint(b)))
    .join('');

// Deleted outright: control chars, bidi controls, zero-width space, BOM, soft hyphen,
// Hangul fillers, braille blank, invisible operators, text-presentation variation
// selectors, tag characters and other format controls that render as nothing.
// Kept: ZWNJ U+200C, ZWJ U+200D and VS16 U+FE0F — they hold emoji sequences together
// (dedupeKey ignores them). The 'u' flag is required for the astral ranges.
const INVISIBLE = new RegExp(
  '[' +
    cls([
      [0x00, 0x08], [0x0e, 0x1f], [0x7f, 0x84], [0x86, 0x9f], [0xad, 0xad],
      [0x034f, 0x034f], [0x061c, 0x061c], [0x115f, 0x1160], [0x17b4, 0x17b5], [0x180b, 0x180f],
      [0x200b, 0x200b], [0x200e, 0x200f], [0x202a, 0x202e], [0x2060, 0x206f],
      [0x2800, 0x2800], [0x3164, 0x3164],
      [0xfe00, 0xfe0e], [0xfeff, 0xfeff], [0xffa0, 0xffa0], [0xfff0, 0xfffb],
      [0x1bca0, 0x1bca3], [0x1d173, 0x1d17a], [0xe0000, 0xe007f], [0xe0100, 0xe01ef],
    ]) +
    ']',
  'gu',
);
// Line/page breaks (TAB, LF, VT, FF, CR, NEL, LS, PS), NBSP and typographic spaces → a space.
const ODD_SPACES = new RegExp(
  '[' +
    cls([
      [0x09, 0x0d], [0x85, 0x85], [0xa0, 0xa0], [0x1680, 0x1680], [0x2000, 0x200a],
      [0x2028, 0x2029], [0x202f, 0x202f], [0x205f, 0x205f], [0x3000, 0x3000],
    ]) +
    ']',
  'gu',
);
const JOINERS = cls([[0x200c, 0x200d], [0xfe0f, 0xfe0f]]);
const ZW_JOINERS = cls([[0x200c, 0x200d]]);
/** Joiners that join nothing: at the start of a word, or ZWJ/ZWNJ before a space / the end. */
// Linear replacement for an alternation-with-lookahead that was quadratic on long ZWJ runs.
const LEAD_JOINERS = new RegExp(`(^|\\s)[${JOINERS}]+`, 'gu');
const ZW_RUN = new RegExp(`[${ZW_JOINERS}]+`, 'gu');
const dropOrphanJoiners = (s: string): string =>
  s.replace(LEAD_JOINERS, '$1').replace(ZW_RUN, (m: string, off: number, str: string) => {
    const next = str[off + m.length];
    return next === undefined || /\s/u.test(next) ? '' : m;
  });
const ALL_JOINERS = new RegExp(`[${JOINERS}]`, 'gu');
// Straight/curly/modifier apostrophes between letters become the typographic one.
const RIGHT_QUOTE = String.fromCodePoint(0x2019);
const APOSTROPHE_BETWEEN_LETTERS = /(\p{L})['`´ʹʼ‘’′](?=\p{L})/gu;

const graphemes =
  typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function' ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;

function* graphemesOf(s: string): Generator<string> {
  for (const g of graphemes!.segment(s)) yield g.segment;
}

/**
 * Cap at `max` code points without splitting a surrogate pair or, where
 * Intl.Segmenter exists, a grapheme (emoji ZWJ sequences, flags, skin tones).
 */
export function truncate(s: string, max: number): string {
  if (s.length <= max) return s;
  let out = '';
  let n = 0;
  for (const part of graphemes ? graphemesOf(s) : s) {
    const len = graphemes ? Array.from(part).length : 1;
    if (n + len > max) return out.trimEnd();
    out += part;
    n += len;
  }
  return s;
}

/** Clean a single-line label: NFC, no invisibles, single spaces, trimmed, capped. */
export function cleanLine(input: unknown, max: number): string {
  if (typeof input !== 'string') return '';
  // Never run regexes over megabytes when only `max` characters can survive.
  let s = (Number.isFinite(max) && max < 100_000 ? input.slice(0, max * 8 + 64) : input).normalize('NFC');
  s = s.replace(INVISIBLE, '');
  s = s.replace(ODD_SPACES, ' ').replace(/\s+/g, ' ').trim();
  s = dropOrphanJoiners(s).replace(/\s+/g, ' ').trim();
  // At most two combining marks per letter («Zalgo» towers would break the card layout).
  s = s.replace(/(\p{M}{2})\p{M}+/gu, '$1');
  s = s.replace(APOSTROPHE_BETWEEN_LETTERS, '$1' + RIGHT_QUOTE);
  // Without Intl.Segmenter a cut can leave a dangling ZWJ at the end.
  return dropOrphanJoiners(truncate(s, max)).trim();
}

/** Key used for duplicate detection: case-, apostrophe-, ё/е- and emoji-joiner-insensitive. */
export function dedupeKey(s: string): string {
  return cleanLine(s, 200)
    .replace(ALL_JOINERS, '')
    .toLocaleLowerCase('uk')
    .replace(/ё/g, 'е')
    .split(RIGHT_QUOTE).join('')
    // Apostrophes left at word edges are quotes, like the double quotes here.
    .replace(/[.,!?;:«»"„“”'`´ʹʼ‘′()\-–—]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Ukrainian plural form picker. forms: [one, few, many] e.g. ['локація','локації','локацій'] */
const pr = typeof Intl !== 'undefined' && Intl.PluralRules ? new Intl.PluralRules('uk') : null;
export function plural(n: number, forms: readonly [string, string, string]): string {
  const [one, few, many] = forms;
  if (!Number.isInteger(n)) return few; // fractional numbers use the "few"/other form in Ukrainian
  let cat: string;
  if (pr) cat = pr.select(n);
  else {
    const m10 = n % 10;
    const m100 = n % 100;
    cat = m10 === 1 && m100 !== 11 ? 'one' : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? 'few' : 'many';
  }
  return cat === 'one' ? one : cat === 'few' ? few : many;
}

/** "5 локацій" */
export function countLabel(n: number, forms: readonly [string, string, string]): string {
  return `${n} ${plural(n, forms)}`;
}

export const FORMS = {
  location: ['локація', 'локації', 'локацій'],
  player: ['гравець', 'гравці', 'гравців'],
  spy: ['шпигун', 'шпигуни', 'шпигунів'],
  module: ['модуль', 'модулі', 'модулів'],
  minute: ['хвилина', 'хвилини', 'хвилин'],
  second: ['секунда', 'секунди', 'секунд'],
} as const satisfies Record<string, readonly [string, string, string]>;
