/**
 * Rules for the tasks of «Зіпсований телефон» (docs/concepts/16-broken-telephone.md §8), read by
 * scripts/check-content.mjs and the unit tests.
 *
 * Self-contained on purpose (no imports, erasable TypeScript only): the script loads this file with
 * Node's type stripping. Every pattern is linear.
 */
export const WHO_MIN = 120;
export const WHAT_MIN = 180;
/** «Водій автобуса штовхає візок у супермаркеті» still fits the slip on a 320 px phone. */
export const WHO_MAX = 16;
export const WHAT_MAX = 32;

const WHO_RE = /^[А-ЩЬЮЯҐЄІЇ][а-щьюяґєії’-]*(?: [а-щьюяґєії’-]+)?$/u;
const WHAT_RE = /^[а-щьюяґєії’-]+(?: [а-щьюяґєії’-]+)*$/u;
/** Present tense, one person: nobody's gender matters, and any two halves agree. */
const DOING_RE = /(?:є|е|ть|ться)$/u;

export function whoProblems(w: unknown): string[] {
  if (typeof w !== 'string') return ['not a string'];
  const out: string[] = [];
  if (!WHO_RE.test(w)) out.push('must be one or two Ukrainian words with a capital first, ’ for the apostrophe');
  if (w.length > WHO_MAX) out.push(`${w.length} characters, the most is ${WHO_MAX}`);
  return out;
}

export function whatProblems(w: unknown): string[] {
  if (typeof w !== 'string') return ['not a string'];
  const out: string[] = [];
  if (!WHAT_RE.test(w)) out.push('must be Ukrainian words in small letters, ’ for the apostrophe');
  if (!DOING_RE.test(w.split(' ')[0]!)) out.push('must begin with a verb of the present tense');
  if (!w.includes(' ')) out.push('a verb alone is too little to draw');
  if (w.length > WHAT_MAX) out.push(`${w.length} characters, the most is ${WHAT_MAX}`);
  return out;
}
