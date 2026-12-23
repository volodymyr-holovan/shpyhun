/**
 * The crow of «Шпигун», a paper cut: outlines and knife strokes only, so the app (drawings.tsx) and the
 * icons (scripts/render-icons.mjs) draw the same bird. It looks right; (0, 0) is the top of the wire
 * between its feet, about 200 × 130 units in all. One body, four heads.
 */

/** From, to, width, bend: the arguments of `slit` (core/ui/papercut.ts). */
export type Stroke = readonly [x1: number, y1: number, x2: number, y2: number, w: number, bend: number];

export const BODY =
  'M-4 -92C-18 -84 -33 -68 -50 -53C-70 -36 -92 -20 -112 -6L-117 2C-116 5 -113 5.5 -110 4.5L-112 9C-110 12 -107 11.5 -104 10L-104.5 14C-102 17 -98 15.5 -95 13.5' +
  'C-80 5 -62 -8 -46 -13C-38 -15.7 -32 -16.6 -26 -16.8C-22 -14.6 -18 -12.6 -14.5 -11L-15 -3L-8 -3L-8.5 -11.5C-6 -13 -3 -15 -1 -18' +
  'C3 -18 6 -18 9 -18.5C12 -15 14 -13 16 -11.5L15.5 -3L22.5 -3L22 -12C27 -16 32 -22 36 -29C43 -41 48 -54 48.5 -68L42 -86L-2 -84Z';

/** Three toes hang over the wire, the fourth holds it from behind. */
const foot = (x: number): string => {
  const p = (dx: number, dy: number) => `${Math.round((x + dx) * 10) / 10} ${dy}`;
  return (
    `M${p(-4, -5)}C${p(-5, -3)} ${p(-9, -2.5)} ${p(-11, 0)}C${p(-13, 2.5)} ${p(-12, 6)} ${p(-10.5, 7.5)}C${p(-9.8, 5)} ${p(-8.5, 3)} ${p(-6, 2.2)}L${p(-2.6, 1.6)}` +
    `C${p(-3.6, 4)} ${p(-3.2, 7)} ${p(-1.8, 9)}C${p(-0.8, 6.8)} ${p(0.2, 4.6)} ${p(1.6, 2.2)}L${p(4.4, 2)}C${p(4.2, 4.6)} ${p(4.8, 7.2)} ${p(6.4, 9)}C${p(7, 6.6)} ${p(7.6, 4.4)} ${p(8.8, 2.8)}` +
    `C${p(10.6, 3.4)} ${p(12.2, 5)} ${p(13, 7.6)}C${p(14.6, 5)} ${p(14.8, 1.8)} ${p(12.6, -0.4)}C${p(10, -2.6)} ${p(5, -3)} ${p(4, -5)}Z`
  );
};
export const FEET = foot(-11.5) + foot(19);

/** The shoulder, three quills, the tail. */
export const WING: readonly Stroke[] = [
  [8, -84, -34, -56, 4.2, -0.06],
  [20, -72, -88, 0, 5.6, -0.07],
  [27, -57, -60, -13.5, 5.2, -0.1],
  [30, -42, -31, -22, 4.4, -0.13],
  [-66, -26, -105, 4, 2.6, -0.04],
];

export type Pose = 'ahead' | 'back' | 'caw' | 'low';

/** The outline runs on under the body's edge. Strokes: the gape, where the beak leaves the face, the throat. */
export const HEADS: Record<Pose, { d: string; cuts: readonly Stroke[]; eye: readonly [x: number, y: number] }> = {
  /** A flat brow that runs straight into a long beak. */
  ahead: {
    d: 'M-12.5 -86.3C-4 -92.2 5 -109 26 -109C36 -109 43 -105.5 49 -101.5C60 -100 72 -96.5 81 -90.5C84.5 -88 86 -85 85.5 -82.5C76 -86 66 -87 57 -86.5C53.5 -84 50 -80 48.8 -74.5C48.4 -72.5 48.6 -70 48.5 -66L6 -64Z',
    cuts: [[50, -92.8, 76, -89.4, 1.5, 0.05], [46.5, -100.5, 45, -84, 1.7, 0.12], [40, -78, 34, -60, 2.8, 0.14], [30, -80, 25, -62, 2.6, 0.14]],
    eye: [35.5, -96.5],
  },
  /** Over the shoulder. */
  back: {
    d: 'M48.5 -68C49 -85 46 -104 31 -108.5C18 -112 4 -109 -4 -103.5C-15 -102.5 -27 -99.5 -36 -94C-39.5 -91.5 -41 -88.5 -40.5 -86C-31 -89 -21 -89.5 -12 -88.5C-10 -86 -8 -84 -5 -82L4 -60L40 -56Z',
    cuts: [[-5, -94.8, -31, -92.4, 1.5, -0.05], [-2, -102, 0.5, -86, 1.7, -0.12], [23, -84, 29, -67, 2.8, -0.14], [33, -84, 38, -66, 2.6, -0.14]],
    eye: [10.5, -98],
  },
  /** Up, calling. */
  caw: {
    d: 'M-12.5 -86.3C-5 -91.5 -3 -111 16 -115C25 -117 33 -116.5 39 -115C49 -119 60 -125 67 -133C69 -132.5 70 -130 69.5 -127C66 -118 58 -110 50 -105.5C59 -106 68 -108.5 75 -112C77 -110.5 76.5 -108 74.5 -106C66 -98.5 55 -93.5 47 -92C48.6 -85 49 -77 48.5 -66L6 -64Z',
    cuts: [[38, -114, 45.5, -95, 1.7, 0.16], [40, -86, 37, -66, 2.8, 0.14], [30, -86, 26, -66, 2.6, 0.14]],
    eye: [29, -106],
  },
  /** Sunk between the shoulders. */
  low: {
    d: 'M-12.5 -86.3C-3 -92.6 12 -103 28 -100C36 -98 42 -94 46.5 -89.5C56 -85.5 66 -79 73 -71C75.5 -68 76 -65 75 -62.5C67 -68.5 58 -72 49.5 -73.5C49 -72 48.6 -70 48.5 -66L6 -64Z',
    cuts: [[48, -80.6, 69.5, -69.5, 1.5, 0.05], [45, -88.6, 41, -73, 1.7, 0.12], [36, -72, 30, -55, 2.8, 0.14], [26, -76, 21, -58, 2.6, 0.14]],
    eye: [32.5, -87],
  },
};

export const eye = ([x, y]: readonly [number, number], r = 3.1): string => `M${x - r} ${y}A${r} ${r} 0 1 0 ${x + r} ${y}A${r} ${r} 0 1 0 ${x - r} ${y}Z`;
