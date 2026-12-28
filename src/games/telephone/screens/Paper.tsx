/**
 * The paper of «Зіпсований телефон»: a finished drawing, the sheet one draws on with its pencils, and the
 * slip with words. Units are those of core/logic/line.ts.
 */
import type { ComponentChildren } from 'preact';
import { useMemo } from 'preact/hooks';
import { FitText } from '../../../core/ui/components';
import { Pen, Pencil, pathFor, sheetPath } from '../../../core/ui/pen';
import { SIDE, simplify, type Points } from '../../../core/logic/line';
import { t, tn, type TextKey } from '../../../core/i18n';
import { PENS, readSketch, RUBBER, widthOf } from '../logic/sketch';

/** The rubber leaves paper behind it. */
export const colourOf = (pen: number): string => PENS[pen] ?? 'var(--paper)';

function Strokes({ code }: { code: string }) {
  const strokes = useMemo(() => readSketch(code) ?? [], [code]);
  const n = strokes.length;
  return (
    // A box of its own: a wide line at the edge must not run off the sheet.
    <svg width={SIDE} height={SIDE} overflow="hidden">
      <g fill="none" stroke-linecap="round" stroke-linejoin="round">
        {strokes.map((s, k) => (
          <path key={k} class="line" d={pathFor(s.points)} stroke={colourOf(s.pen)} stroke-width={widthOf(s.pen, s.wide)} pathLength={1} style={{ '--k': String(k / n), '--n': String(1 / n) } as never} />
        ))}
      </g>
    </svg>
  );
}

const lineCount = (code: string): number => code.split('.').length - 1;
export const sketchLabel = (code: string): string => (code ? t('telephone.turn.sheet', { lines: tn('telephone.turn.lines', lineCount(code)) }) : t('telephone.turn.sheetEmpty'));

/** Room for a signature under the drawing. */
const FOOT = 96;
const PLAIN = sheetPath(SIDE);
const SIGNED = sheetPath(SIDE + FOOT);

/** A finished drawing. `by`: signed in its corner. `play`: it draws itself, whole in under three seconds. */
export function Sketch({ code, by, play }: { code: string; by?: string; play?: boolean }) {
  return (
    <svg class={play ? 'paper is-replay' : 'paper'} viewBox={`0 0 ${SIDE} ${SIDE + (by ? FOOT : 0)}`} role="img" aria-label={sketchLabel(code)}>
      <path class="paper__sheet" d={by ? SIGNED : PLAIN} />
      <Strokes code={code} />
      {!code && (
        // In a room: the drawing is on its way (core/net/shelf.ts).
        <text class="tel-coming" x={SIDE / 2} y={SIDE / 2} text-anchor="middle" aria-hidden="true">
          {t('telephone.turn.coming')}
        </text>
      )}
      {by && (
        <text class="tel-sign" x={SIDE - 34} y={SIDE + 58} text-anchor="end" aria-hidden="true">
          {by}
        </text>
      )}
    </svg>
  );
}

export interface Tool {
  pen: number;
  wide: boolean;
}

/** The pencils along the lower edge. Tall enough for a thumb on a 320 px phone. */
const TRAY = 168;
const EASEL = sheetPath(SIDE + TRAY);
const NAMES = ['black', 'red', 'orange', 'green', 'blue', 'brown', 'rubber'] as const;
const SLOT = SIDE / NAMES.length;

const Rubber = ({ w }: { w: number }) => (
  <>
    <path fill="#e8788a" d={`M${-w / 2} 200V22Q${-w / 2} 4 ${-w / 2 + 16} 4L${w / 2 - 14} 0Q${w / 2} 0 ${w / 2} 18V200Z`} />
    <path fill="#4c6fb5" d={`M${-w / 2 - 4} 200V74L${w / 2 + 4} 68V200Z`} />
  </>
);

/** The sheet in the hands of whoever draws. `locked`: the time is up. */
export function Easel({ code, tool, onTool, onStroke, armAt, locked }: { code: string; tool: Tool; onTool: (t: Tool) => void; onStroke: (raw: Points) => void; armAt: number; locked?: boolean }) {
  return (
    <svg class={locked ? 'paper' : 'paper paper--live'} viewBox={`0 0 ${SIDE} ${SIDE + TRAY}`}>
      <path class="paper__sheet" d={EASEL} role="img" aria-label={sketchLabel(code)} />
      <Strokes code={code} />
      <g transform={`translate(0 ${SIDE})`} role="radiogroup" aria-label={t('telephone.turn.tools')}>
        <svg width={SIDE} height={TRAY} overflow="hidden">
          {NAMES.map((name, pen) => (
            <g
              key={name}
              class="tel-tool"
              transform={`translate(${SLOT * (pen + 0.5)} 14)`}
              role="radio"
              aria-checked={tool.pen === pen}
              aria-label={t(`telephone.turn.pens.${name}` as TextKey)}
              tabIndex={tool.pen === pen ? 0 : -1}
              onClick={() => onTool({ ...tool, pen })}
              onKeyDown={(e) => {
                const move = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
                if (!move) return;
                e.preventDefault();
                onTool({ ...tool, pen: (tool.pen + move + NAMES.length) % NAMES.length });
                const next = (e.currentTarget as Element)[move > 0 ? 'nextElementSibling' : 'previousElementSibling'];
                (next as SVGElement | null)?.focus();
              }}
            >
              <g class={tool.pen === pen ? 'pencil is-up' : 'pencil'}>{pen === RUBBER ? <Rubber w={84} /> : <Pencil colour={PENS[pen]!} w={74} />}</g>
              <rect class="paper__area" x={-SLOT / 2} y={-14} width={SLOT} height={TRAY} />
            </g>
          ))}
        </svg>
      </g>
      {!locked && (
        <svg width={SIDE} height={SIDE} overflow="hidden">
          <Pen armAt={armAt} make={(raw) => (raw.length > 2 ? simplify(raw) : [...raw])} onLine={(raw) => raw && onStroke(raw)} rev={code} colour={colourOf(tool.pen)} width={widthOf(tool.pen, tool.wide)} />
        </svg>
      )}
    </svg>
  );
}

/** Words on a slip of paper. `by`: whose they are, or «Завдання». */
export function Slip({ text, by, children, max = 34, class: cls }: { text: string; by?: string; children?: ComponentChildren; max?: number; class?: string }) {
  return (
    <div class={['tel-slip', by && 'tel-slip--signed', children && 'tel-slip--tool', cls].filter(Boolean).join(' ')}>
      <p class="tel-slip__text" dir="auto">
        <FitText text={text} max={max} min={17} />
      </p>
      {by && (
        <p class="tel-slip__by" dir="auto">
          {by}
        </p>
      )}
      {children}
    </div>
  );
}
