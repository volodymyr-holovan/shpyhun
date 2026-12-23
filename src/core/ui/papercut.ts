/**
 * The app's drawings are paper cuts: a silhouette, and slits through it that let the ground show.
 * The slits are written as strokes of a knife (from, to, width, bend), so a drawing stays small and
 * can be corrected by hand. Used by each game's art.tsx; the grammar is in docs/concepts/12-redesign.md §2.
 */
const r = (n: number) => Math.round(n * 10) / 10;

/** A slit from a to b, pointed at both ends and `w` wide; `bend` bows it by that fraction of its length. */
export function slit(x1: number, y1: number, x2: number, y2: number, w: number, bend = 0): string {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  const nx = -dy / len;
  const ny = dx / len;
  const mx = (x1 + x2) / 2 + nx * bend * len;
  const my = (y1 + y2) / 2 + ny * bend * len;
  return `M${r(x1)} ${r(y1)}Q${r(mx + nx * w)} ${r(my + ny * w)} ${r(x2)} ${r(y2)}Q${r(mx - nx * w)} ${r(my - ny * w)} ${r(x1)} ${r(y1)}Z`;
}

/** A drop: round at a, pointed at b. */
export function drop(x1: number, y1: number, x2: number, y2: number, w: number): string {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  const ux = dx / len;
  const uy = dy / len;
  const p = (a: number, b: number) => `${r(x1 + ux * a - uy * b)} ${r(y1 + uy * a + ux * b)}`;
  return `M${p(len, 0)}C${p(len * 0.6, w * 0.4)} ${p(len * 0.45, w)} ${p(w * 0.4, w)}C${p(-w * 0.95, w)} ${p(-w * 0.95, -w)} ${p(w * 0.4, -w)}C${p(len * 0.45, -w)} ${p(len * 0.6, -w * 0.4)} ${p(len, 0)}Z`;
}

/** Where a figure stands (its feet), how large, and which way it looks. */
export interface Place {
  x: number;
  y: number;
  s?: number;
  flip?: boolean;
}

export function at({ x, y, s = 1, flip }: Place): string {
  return `translate(${x} ${y}) scale(${flip ? -s : s} ${s})`;
}
