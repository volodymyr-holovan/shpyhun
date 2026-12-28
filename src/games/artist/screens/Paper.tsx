/**
 * The sheet of paper: the drawing, and along its lower edge the pencils of all players in the order of
 * the turns (docs/concepts/13-artist.md §2.2). One SVG, a square with a strip under it, as large as its
 * box lets it be; coordinates are the line's own (logic/line.ts).
 */
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { Pencils, TRAY } from '../drawings';
import { drawerOf, turnOrder, type Game } from '../logic/engine';
import { finish, MAX_RAW, PEN, pathOf, place, SIDE, type Points } from '../logic/line';
import { PENCILS } from '../logic/pencils';
import { capturePointer } from '../../../core/ui/components';
import { t, tn } from '../../../core/i18n';

/** Cut by hand: no side is quite straight. */
const SHEET = `M14 3L${SIDE - 18} 0Q${SIDE} 1 ${SIDE} 18L${SIDE - 3} ${SIDE + TRAY - 20}Q${SIDE - 3} ${SIDE + TRAY} ${SIDE - 22} ${SIDE + TRAY - 1}L20 ${SIDE + TRAY - 4}Q3 ${SIDE + TRAY - 4} 3 ${SIDE + TRAY - 22}L0 20Q0 3 14 3Z`;
/** A finger that has moved less than this adds nothing to the line. */
const STEP = 3;

export interface Hand {
  /** The sheet takes no touches before this moment: the phone has just changed hands. */
  armAt: number;
  /** The line that waits to be passed; a new one can be drawn when there is none. */
  draft: Points | null;
  /** Points this line may keep (online the drawing has to fit a message). */
  most?: number;
  onDraft: (line: Points | null) => void;
}

interface PaperProps {
  g: Game;
  /** The seat that is drawing now, if any: its pencil stands taller and gives the colour. */
  now?: number | null;
  hand?: Hand;
  /** Only the lines of these seats stay in full colour. */
  only?: readonly number[] | null;
  onTap?: (x: number, y: number) => void;
  /** Counts the times the drawing was asked to be made again, line by line. */
  replay?: number;
  /** Lines that have just come from another device: each draws itself once. */
  fresh?: (k: number) => boolean;
}

/** A line never changes, and the sheet is drawn again with every tap. */
const paths = new WeakMap<Points, string>();
function pathFor(line: Points): string {
  let d = paths.get(line);
  if (d === undefined) paths.set(line, (d = pathOf(line)));
  return d;
}

export function Paper({ g, now = null, hand, only = null, onTap, replay = 0, fresh }: PaperProps) {
  const area = useRef<SVGRectElement>(null);
  const spot = (e: MouseEvent): [number, number] => place(e.clientX, e.clientY, area.current!.getBoundingClientRect());
  const drawn = g.lines.filter((l) => l.length).length;
  const n = g.lines.length;
  return (
    <svg
      class={['paper', hand && 'paper--live', replay > 0 && 'is-replay'].filter(Boolean).join(' ')}
      viewBox={`0 0 ${SIDE} ${SIDE + TRAY}`}
      role="img"
      aria-label={drawn ? t('artist.draw.sheet', { lines: tn('artist.draw.lines', drawn) }) : t('artist.draw.sheetEmpty')}
    >
      <path class="paper__sheet" d={SHEET} />
      <g class="paper__lines" fill="none" stroke-width={PEN} stroke-linecap="round" stroke-linejoin="round" key={`${g.id}-${replay}`}>
        {g.lines.map((line, k) => {
          if (!line.length) return null;
          const seat = drawerOf(g, k);
          return (
            <path
              key={k}
              class={['line', only && !only.includes(seat) && 'is-faded', fresh?.(k) && 'is-new'].filter(Boolean).join(' ')}
              d={pathFor(line)}
              stroke={PENCILS[seat]}
              pathLength={replay || fresh?.(k) ? 1 : undefined}
              style={replay ? { '--k': String(k / n), '--n': String(1 / n) } : undefined}
            />
          );
        })}
      </g>
      <g transform={`translate(0 ${SIDE})`} aria-hidden="true">
        <Pencils seats={turnOrder(g)} up={(seat) => (now !== null ? seat === now : !only || only.includes(seat))} />
      </g>
      {hand && now !== null && <Stroke {...hand} colour={PENCILS[now]!} area={area} spot={spot} />}
      {!hand && onTap && <rect class="paper__area" ref={area} width={SIDE} height={SIDE} onClick={(e) => onTap(...spot(e))} />}
    </svg>
  );
}

/** When the finger last left the sheet. Android's «back» from the edge begins as a line (Game.tsx does not take it for one). */
export const pencil = { liftedAt: -Infinity };

/**
 * The line under the finger. It is written straight into the page once per frame, without a render, so
 * it keeps up with the finger on an old phone. One finger draws; the others, and a sleeve, do not count.
 */
function Stroke({ armAt, draft, most, onDraft, colour, area, spot }: Hand & { colour: string; area: { current: SVGRectElement | null }; spot: (e: MouseEvent) => [number, number] }) {
  const path = useRef<SVGPathElement>(null);
  const stroke = useRef<{ id: number; raw: number[]; frame: number } | null>(null);

  const show = (line: Points) => path.current?.setAttribute('d', pathOf(line));
  useLayoutEffect(() => show(draft ?? []), [draft]);

  const begin = (e: PointerEvent) => {
    if (draft || stroke.current || !e.isPrimary || e.button !== 0 || performance.now() < armAt) return;
    capturePointer(e);
    stroke.current = { id: e.pointerId, raw: [], frame: 0 };
    pencil.liftedAt = Infinity;
    add(e);
  };
  const add = (e: PointerEvent) => {
    const { raw } = stroke.current!;
    const [x, y] = spot(e);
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
    const line = finish(s.raw, most);
    show(line ?? []); // at once: a brush of the hand leaves nothing
    onDraft(line);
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
      <path ref={path} class="line" fill="none" stroke={colour} stroke-width={PEN} stroke-linecap="round" stroke-linejoin="round" />
      <rect ref={area} class="paper__area" width={SIDE} height={SIDE} onPointerDown={begin} onPointerMove={move} onPointerUp={lift} onPointerCancel={lift} />
    </>
  );
}
