/**
 * A drawing as a string (docs/concepts/16-broken-telephone.md §3). Everything around it (storage, a room,
 * the show) handles the string only; whoever shows it reads the strokes out of it.
 *
 * A stroke is written as: its pen and width (one letter), the first point (two letters each for x and y),
 * then steps; a dot after it closes it. The grid is 250 × 250, so a usual step takes two letters, one for
 * each direction (−31…31); a longer one is `_` and the point itself.
 */
import { simplify, SIDE, type Points } from '../../../core/logic/line';

export interface Stroke {
  /** Index in PENS; RUBBER takes away. */
  pen: number;
  wide: boolean;
  points: Points;
}

/** On paper only; told apart by people who see colours differently as well (light and dark ones alternate). */
export const PENS: readonly string[] = ['#1b1b1b', '#d3222a', '#e87f00', '#1f8a3b', '#1a5fd8', '#7a4a21'];
export const RUBBER = PENS.length;
/** Widths on a sheet 1000 wide: [thin, thick]. */
export const PEN_WIDTHS = [13, 38] as const;
export const RUBBER_WIDTHS = [48, 120] as const;
export const widthOf = (pen: number, wide: boolean): number => (pen === RUBBER ? RUBBER_WIDTHS : PEN_WIDTHS)[wide ? 1 : 0];

/** The longest drawing: what a room can carry in one message with room to spare. */
export const CODE_MAX = 6000;
/** With less room than this nothing worth seeing fits any more. */
const ROOM_MIN = 24;
/** Points of one stroke at the most, on an empty sheet; the fuller the sheet, the fewer. */
const POINTS_MAX = 200;
const POINTS_MIN = 8;

const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const END = '.';
const GRID = 250;
const UNIT = SIDE / GRID;
const REACH = 31;
const FAR = 63;
const digit = new Map([...ABC].map((c, i) => [c, i]));

const two = (v: number): string => ABC[v >> 6]! + ABC[v & 63]!;
const onGrid = (v: number): number => Math.min(GRID, Math.max(0, Math.round(v / UNIT)));

function write(pen: number, wide: boolean, p: Points): string {
  let x = onGrid(p[0]!);
  let y = onGrid(p[1]!);
  let out = ABC[pen * 2 + (wide ? 1 : 0)]! + two(x) + two(y);
  for (let i = 2; i + 1 < p.length; i += 2) {
    const nx = onGrid(p[i]!);
    const ny = onGrid(p[i + 1]!);
    const dx = nx - x;
    const dy = ny - y;
    if (!dx && !dy) continue;
    out += Math.abs(dx) <= REACH && Math.abs(dy) <= REACH ? ABC[dx + REACH]! + ABC[dy + REACH]! : ABC[FAR]! + two(nx) + two(ny);
    x = nx;
    y = ny;
  }
  return out + END;
}

export const isFull = (code: string): boolean => CODE_MAX - code.length < ROOM_MIN;

/** The drawing with one more stroke; the same drawing when nothing fits on the sheet any more. */
export function addStroke(code: string, pen: number, wide: boolean, raw: Points): string {
  const room = CODE_MAX - code.length;
  if (raw.length < 2 || room < ROOM_MIN) return code;
  for (let most = Math.min(POINTS_MAX, Math.max(POINTS_MIN, room >> 4)); most >= 2; most >>= 1) {
    const next = write(pen, wide, simplify(raw, most));
    if (next.length <= room) return code + next;
  }
  return code;
}

export const undoStroke = (code: string): string => code.slice(0, code.lastIndexOf(END, code.length - 2) + 1);

/** The strokes of a drawing, or null when the string is not one. It may have come from another phone. */
export function readSketch(code: unknown): Stroke[] | null {
  if (typeof code !== 'string' || !code || code.length > CODE_MAX || !code.endsWith(END)) return null;
  const out: Stroke[] = [];
  for (const s of code.slice(0, -1).split(END)) {
    const stroke = readStroke(s);
    if (!stroke) return null;
    out.push(stroke);
  }
  return out;
}

function readStroke(s: string): Stroke | null {
  const v: number[] = [];
  for (const c of s) {
    const n = digit.get(c);
    if (n === undefined) return null;
    v.push(n);
  }
  if (v.length < 5) return null;
  const tool = v[0]!;
  const pen = tool >> 1;
  if (pen > RUBBER) return null;
  let i = 1;
  const pair = (): number => {
    const n = (v[i]! << 6) | v[i + 1]!;
    i += 2;
    return n;
  };
  let x = pair();
  let y = pair();
  const points = [x * UNIT, y * UNIT];
  const fits = () => x >= 0 && x <= GRID && y >= 0 && y <= GRID;
  while (fits() && i < v.length) {
    if (v[i] === FAR) {
      if (i + 5 > v.length) return null;
      i++;
      x = pair();
      y = pair();
    } else {
      if (i + 2 > v.length || v[i + 1] === FAR) return null;
      x += v[i]! - REACH;
      y += v[i + 1]! - REACH;
      i += 2;
    }
    points.push(x * UNIT, y * UNIT);
  }
  return fits() ? { pen, wide: (tool & 1) === 1, points } : null;
}
