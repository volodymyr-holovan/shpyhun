/**
 * A line drawn with a finger, in any game with a sheet of paper (docs/concepts/13-artist.md §3): whole
 * numbers 0…SIDE across a square sheet, kept flat ([x, y, x, y, …]). Pure functions, no DOM.
 */
export const SIDE = 1000;
/** Width of a pencil's line on the sheet. */
export const PEN = 13;
/** A touch shorter than this is a brush of the hand, not a line. */
export const MIN_LENGTH = 30;
/** Points kept in a line at the most. */
export const MAX_POINTS = 200;
/** Points taken from the finger before the line is closed for it: a minute of drawing without a stop. */
export const MAX_RAW = 6000;

export type Points = readonly number[];

const clamp = (v: number): number => Math.min(SIDE, Math.max(0, Math.round(v)));

/** A place on the sheet from a place on the screen. `box`: the sheet as it is drawn now. */
export function place(clientX: number, clientY: number, box: { left: number; top: number; width: number; height: number }): [number, number] {
  return [clamp(((clientX - box.left) / box.width) * SIDE), clamp(((clientY - box.top) / box.height) * SIDE)];
}

export function lengthOf(p: Points): number {
  let sum = 0;
  for (let i = 2; i < p.length; i += 2) sum += Math.hypot(p[i]! - p[i - 2]!, p[i + 1]! - p[i - 1]!);
  return sum;
}

/** Squared distance from (x, y) to the segment a–b. */
function toSegment(x: number, y: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len = dx * dx + dy * dy;
  const t = len === 0 ? 0 : Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / len));
  return (x - ax - t * dx) ** 2 + (y - ay - t * dy) ** 2;
}

/** Ramer–Douglas–Peucker with a stack of its own: a long line must not overflow the call stack. */
function thin(p: Points, tolerance: number): number[] {
  const n = p.length / 2;
  const keep = new Uint8Array(n);
  keep[0] = keep[n - 1] = 1;
  const todo: [number, number][] = [[0, n - 1]];
  while (todo.length) {
    const [a, b] = todo.pop()!;
    let far = -1;
    let most = tolerance * tolerance;
    for (let i = a + 1; i < b; i++) {
      const d = toSegment(p[i * 2]!, p[i * 2 + 1]!, p[a * 2]!, p[a * 2 + 1]!, p[b * 2]!, p[b * 2 + 1]!);
      if (d > most) {
        most = d;
        far = i;
      }
    }
    if (far > 0) {
      keep[far] = 1;
      todo.push([a, far], [far, b]);
    }
  }
  const out: number[] = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(p[i * 2]!, p[i * 2 + 1]!);
  return out;
}

/** The line as it is kept: without the points that do not change it, and never more than `most` of them. */
export function simplify(p: Points, most = MAX_POINTS): number[] {
  if (p.length <= 4) return p.slice();
  let tolerance = 2;
  let out = thin(p, tolerance);
  while (out.length / 2 > most) out = thin(p, (tolerance *= 2));
  return out;
}

/** What the finger drew, ready to keep, or null when it only brushed the sheet. */
export const finish = (raw: Points, most = MAX_POINTS): number[] | null => (lengthOf(raw) >= MIN_LENGTH ? simplify(raw, most) : null);

/** The line as an SVG path: smooth, through the middle of every pair of points. */
export function pathOf(p: Points): string {
  const n = p.length / 2;
  if (n < 1) return '';
  if (n === 1) return `M${p[0]} ${p[1]}h0.1`;
  let d = `M${p[0]} ${p[1]}`;
  for (let i = 1; i < n - 1; i++) d += `Q${p[i * 2]} ${p[i * 2 + 1]} ${(p[i * 2]! + p[i * 2 + 2]!) / 2} ${(p[i * 2 + 1]! + p[i * 2 + 3]!) / 2}`;
  return `${d}L${p[n * 2 - 2]} ${p[n * 2 - 1]}`;
}

/** The line nearest to a tap, or null when none is within `reach`. */
export function lineAt(lines: readonly Points[], x: number, y: number, reach = 45): number | null {
  let best: number | null = null;
  let most = reach * reach;
  lines.forEach((p, k) => {
    for (let i = 0; i + 1 < p.length; i += 2) {
      const j = i + 2 < p.length ? i + 2 : i;
      const d = toSegment(x, y, p[i]!, p[i + 1]!, p[j]!, p[j + 1]!);
      // The later line lies on top, so it wins a draw.
      if (d <= most) {
        most = d;
        best = k;
      }
    }
  });
  return best;
}
