/**
 * Rules for the pairs of «Схоже слово» (docs/concepts/14-near-word.md §5), read by
 * scripts/check-content.mjs and the unit tests. Self-contained, erasable TypeScript only.
 */
export const PAIRS_MIN = 200;
/** Two words of 320 px poster type at most, one word of 13 letters. */
export const NEAR_MAX = 16;
const TOKEN_MAX = 13;
const WORD_RE = /^[А-ЩЬЮЯҐЄІЇ][а-щьюяґєії’-]*(?: [а-щьюяґєії][а-щьюяґєії’-]*)?$/u;

const low = (s: string) => s.toLocaleLowerCase('uk');

/** What is wrong with a pair, in words for the console. */
export function pairProblems(pair: readonly string[]): string[] {
  if (pair.length !== 2) return ['must be two words divided by «/»'];
  const out: string[] = [];
  for (const w of pair) {
    if (!WORD_RE.test(w)) out.push(`«${w}»: one or two Ukrainian words, a capital first, ’ for the apostrophe`);
    if (w.length > NEAR_MAX || w.split(' ').some((x) => x.length > TOKEN_MAX)) out.push(`«${w}» is too long`);
  }
  // A word to a line on the card: one line against two is seen across the table, and one card is the spy's.
  if (pair[0]!.split(' ').length !== pair[1]!.split(' ').length) out.push('one word against two: the cards look different');
  const [a, b] = [low(pair[0]!), low(pair[1]!)];
  // «Лист / Листівка»: the word itself gives the other one away.
  if (a.slice(0, 4) === b.slice(0, 4)) out.push('both words begin alike');
  return out;
}
