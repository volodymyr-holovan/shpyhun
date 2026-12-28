/**
 * The pseudo-language `qps` (docs/concepts/18-languages.md §6): Ukrainian messages a third longer, with an
 * accent on the stretched vowel and brackets around the whole. A string without brackets is not in the
 * catalog; a screen that breaks will break in German.
 */
const VOWEL = /[аеєиіїоуюяaeiouy]/i;
const ACCENT = '\u0301';

function stretch(word: string): string {
  const letters = Array.from(word);
  const at = letters.findIndex((c) => VOWEL.test(c));
  if (letters.length < 3 || at < 0) return word;
  const more = letters[at]!.toLowerCase().repeat(Math.ceil(letters.length / 3));
  return letters.slice(0, at + 1).join('') + ACCENT + more + letters.slice(at + 1).join('');
}

/** `{name}` placeholders stay as they are. */
export const pseudo = (s: string): string => (s ? `[${s.split(/(\{\w+\})/).map((p) => (p.startsWith('{') ? p : p.replace(/\p{L}+/gu, stretch))).join('')}]` : s);

/** A message of any shape: a text, a plural, a branch. */
export function pseudoOf(v: unknown): unknown {
  if (typeof v === 'string') return pseudo(v);
  if (typeof v !== 'object' || v === null) return v;
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, pseudoOf(x)]));
}
