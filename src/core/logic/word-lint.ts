/**
 * Rules for a list of single words, a line each (content/<lang>/words.txt), read by scripts/check-content.mjs
 * and the unit tests.
 *
 * Self-contained on purpose (no imports, erasable TypeScript only): the script loads this file with Node's
 * type stripping. The pattern is linear.
 */
const WORD_RE = /^[А-ЩЬЮЯҐЄІЇ][а-щьюяґєії]*(?:[’-][а-щьюяґєії]+)*$/u;

export function wordProblems(w: string, max: number): string[] {
  const out: string[] = [];
  if (!WORD_RE.test(w)) out.push('must be one Ukrainian word with a capital first, ’ for the apostrophe');
  if (w.length > max) out.push(`${w.length} characters, the most is ${max}`);
  return out;
}
