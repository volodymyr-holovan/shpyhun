/** How far apart two words are, in slips of a hand. Erasable TypeScript only: scripts/check-content.mjs reads it too. */

const ROW = 40;
let [prev2, prev, cur] = [new Uint8Array(ROW), new Uint8Array(ROW), new Uint8Array(ROW)];

/**
 * Wrong, missing, extra and swapped letters between `a` and `b`, or `most` + 1. `open`: the end of `b` may
 * be missing, for a word that is still being typed.
 */
export function mistakes(a: string, b: string, most: number, open = false): number {
  const n = a.length;
  const m = b.length;
  if (n >= ROW || m >= ROW || n - m > most || (!open && m - n > most)) return most + 1;
  for (let j = 0; j <= m; j++) prev[j] = j;
  let best = n;
  for (let i = 1; i <= n; i++) {
    cur[0] = i;
    let low = i;
    for (let j = 1; j <= m; j++) {
      let v = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2]! + 1);
      cur[j] = v;
      if (v < low) low = v;
    }
    if (low > most) return most + 1;
    if (i === n) best = open ? low : cur[m]!;
    [prev2, prev, cur] = [prev, cur, prev2];
  }
  return best;
}
