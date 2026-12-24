/**
 * Rules for the subjects of «Зайвий художник» (docs/concepts/13-artist.md §6), read by
 * scripts/check-content.mjs and the unit tests.
 *
 * Self-contained on purpose (no imports, erasable TypeScript only): the script loads this file with
 * Node's type stripping. Every pattern is linear.
 */

export const THEMES_MIN = 12;
export const WORDS_MIN = 28;
/** The longest single word: it is set in poster type on a 320 px phone. */
export const TOKEN_MAX = 13;
export const WORD_MAX = 18;

/** One or two Ukrainian words, a capital first; the second may be a name («Червона Шапочка»). */
const WORD_RE = /^[А-ЩЬЮЯҐЄІЇ][а-щьюяґєії’-]*(?: [А-ЩЬЮЯҐЄІЇа-щьюяґєії][а-щьюяґєії’-]*){0,2}$/u;
/** Three words are allowed when one of them is as short as «у». */
const words = (s: string): number => s.split(' ').filter((x) => x.length > 1).length;

export function subjectProblems(w: unknown): string[] {
  if (typeof w !== 'string') return ['not a string'];
  const out: string[] = [];
  if (!WORD_RE.test(w)) out.push('must be Ukrainian words with a capital first, ’ for the apostrophe');
  if (words(w) > 2) out.push('more than two words');
  if (w.length > WORD_MAX) out.push(`${w.length} characters, the most is ${WORD_MAX}`);
  if (w.split(' ').some((x) => x.length > TOKEN_MAX)) out.push(`a word longer than ${TOKEN_MAX} letters`);
  return out;
}
