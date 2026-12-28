/**
 * Drawing with a finger on a sheet of paper, shared by the games that draw (docs/concepts/13-artist.md §3,
 * 16-broken-telephone.md §3): the line under the finger, the sheet cut by hand, a pencil. The sheet is an
 * SVG whose units are the line's own (core/logic/line.ts); what stands on it is each game's business.
 */
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { capturePointer } from './components';
import { MAX_RAW, pathOf, place, SIDE, type Points } from '../logic/line';
import '../styles/pen.css';

/** Cut by hand: no side is quite straight. `h`: the height of a sheet that is SIDE wide. */
export const sheetPath = (h: number): string =>
  `M14 3L${SIDE - 18} 0Q${SIDE} 1 ${SIDE} 18L${SIDE - 3} ${h - 20}Q${SIDE - 3} ${h} ${SIDE - 22} ${h - 1}L20 ${h - 4}Q3 ${h - 4} 3 ${h - 22}L0 20Q0 3 14 3Z`;

/** Where on the sheet a touch is. `area`: the square one draws in. */
export const spotOn = (e: MouseEvent, area: Element): [number, number] => place(e.clientX, e.clientY, area.getBoundingClientRect());

/** A line's own path, once per line: lines never change, and the sheet is drawn again with every tap. */
const paths = new WeakMap<Points, string>();
export function pathFor(line: Points): string {
  let d = paths.get(line);
  if (d === undefined) paths.set(line, (d = pathOf(line)));
  return d;
}

/** A finger that has moved less than this adds nothing to the line. */
const STEP = 3;

/** When the finger last left the sheet. Android's «back» from the edge begins as a line, and no game takes it for one. */
export const pencil = { liftedAt: -Infinity };
/** Back this soon after a line is the edge of the screen under the same finger. */
const BACK_AFTER_LINE_MS = 500;
export const justDrew = (): boolean => performance.now() - pencil.liftedAt < BACK_AFTER_LINE_MS;

export interface PenProps {
  /** The sheet takes no touches before this moment: the phone has just changed hands. */
  armAt: number;
  /** A line that waits to be kept: it is shown, and no other can be begun. */
  draft?: Points | null;
  /** What the finger drew, ready to keep, or null when it is nothing. */
  make: (raw: Points) => Points | null;
  onLine: (line: Points | null) => void;
  /** Changes when the line has moved into the drawing below: the live one is taken away in the same frame. */
  rev?: unknown;
  colour: string;
  width: number;
}

/**
 * The line under the finger. It is written straight into the page once per frame, without a render, so
 * it keeps up with the finger on an old phone. One finger draws; the others, and a sleeve, do not count.
 */
export function Pen({ armAt, draft = null, make, onLine, rev, colour, width }: PenProps) {
  const area = useRef<SVGRectElement>(null);
  const path = useRef<SVGPathElement>(null);
  const stroke = useRef<{ id: number; raw: number[]; frame: number } | null>(null);

  const show = (line: Points) => path.current?.setAttribute('d', pathOf(line));
  useLayoutEffect(() => {
    if (!stroke.current) show(draft ?? []);
  }, [draft, rev]);

  const begin = (e: PointerEvent) => {
    if (draft || stroke.current || !e.isPrimary || e.button !== 0 || performance.now() < armAt) return;
    capturePointer(e);
    stroke.current = { id: e.pointerId, raw: [], frame: 0 };
    pencil.liftedAt = Infinity;
    add(e);
  };
  const add = (e: PointerEvent) => {
    const { raw } = stroke.current!;
    const [x, y] = spotOn(e, area.current!);
    const k = raw.length;
    if (!k || Math.hypot(x - raw[k - 2]!, y - raw[k - 1]!) >= STEP) raw.push(x, y);
  };
  const move = (e: PointerEvent) => {
    const s = stroke.current;
    if (s?.id !== e.pointerId) return;
    const all = e.getCoalescedEvents?.() ?? [];
    for (const c of all.length ? all : [e]) add(c);
    if (s.raw.length >= MAX_RAW * 2) return end();
    cancelAnimationFrame(s.frame);
    s.frame = requestAnimationFrame(() => show(s.raw));
  };
  const lift = (e: PointerEvent) => {
    if (stroke.current?.id !== e.pointerId) return;
    if (e.type === 'pointerup') add(e);
    end();
  };
  const end = () => {
    const s = stroke.current;
    if (!s) return;
    stroke.current = null;
    pencil.liftedAt = performance.now();
    cancelAnimationFrame(s.frame);
    const line = make(s.raw);
    show(line ?? []); // at once: a brush of the hand leaves nothing
    onLine(line);
  };
  const latest = useRef(end);
  latest.current = end;

  useEffect(() => {
    const el = area.current!;
    // iOS takes a touch near the edge for «back», and a drag for scrolling, unless the touch itself is refused.
    // One that has already become a scroll (a second finger outside the sheet) cannot be refused any more.
    const refuse = (e: TouchEvent) => e.cancelable && e.preventDefault();
    // A call, a notification shade: what was drawn stays.
    const away = () => latest.current();
    el.addEventListener('touchstart', refuse, { passive: false });
    el.addEventListener('touchmove', refuse, { passive: false });
    window.addEventListener('blur', away);
    return () => {
      el.removeEventListener('touchstart', refuse);
      el.removeEventListener('touchmove', refuse);
      window.removeEventListener('blur', away);
      if (!stroke.current) return;
      cancelAnimationFrame(stroke.current.frame);
      pencil.liftedAt = performance.now();
    };
  }, []);

  return (
    <>
      <path ref={path} class="line" fill="none" stroke={colour} stroke-width={width} stroke-linecap="round" stroke-linejoin="round" />
      <rect ref={area} class="paper__area" width={SIDE} height={SIDE} onPointerDown={begin} onPointerMove={move} onPointerUp={lift} onPointerCancel={lift} />
    </>
  );
}

/** One pencil standing on its end, the tip at (0, 0). */
export function Pencil({ colour, w }: { colour: string; w: number }) {
  const h = w / 2;
  const cone = w * 1.05;
  const tip = cone * 0.36;
  const lead = h * 0.36;
  return (
    <>
      <path class="pencil__wood" d={`M${-h} ${cone + 9}L${-lead} ${tip}H${lead}L${h} ${cone + 9}Z`} />
      <path fill={colour} d={`M${-lead} ${tip}L0 0L${lead} ${tip}ZM${-h} 200V${cone}Q${-h * 0.66} ${cone + 14} ${-h / 3} ${cone}Q0 ${cone + 14} ${h / 3} ${cone}Q${h * 0.66} ${cone + 14} ${h} ${cone}V200Z`} />
    </>
  );
}
