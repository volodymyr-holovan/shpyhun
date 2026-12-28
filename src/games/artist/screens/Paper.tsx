/**
 * The sheet of paper: the drawing, and along its lower edge the pencils of all players in the order of
 * the turns (docs/concepts/13-artist.md §2.2). One SVG, a square with a strip under it, as large as its
 * box lets it be; coordinates are the line's own (logic/line.ts).
 */
import { useRef } from 'preact/hooks';
import { Pencils, TRAY } from '../drawings';
import { drawerOf, turnOrder, type Game } from '../logic/engine';
import { finish, PEN, SIDE, type Points } from '../../../core/logic/line';
import { PENCILS } from '../logic/pencils';
import { pathFor, Pen, sheetPath, spotOn } from '../../../core/ui/pen';
import { t, tn } from '../../../core/i18n';

const SHEET = sheetPath(SIDE + TRAY);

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

export function Paper({ g, now = null, hand, only = null, onTap, replay = 0, fresh }: PaperProps) {
  const area = useRef<SVGRectElement>(null);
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
      {hand && now !== null && <Pen armAt={hand.armAt} draft={hand.draft} make={(raw) => finish(raw, hand.most)} onLine={hand.onDraft} colour={PENCILS[now]!} width={PEN} />}
      {!hand && onTap && <rect class="paper__area" ref={area} width={SIDE} height={SIDE} onClick={(e) => onTap(...spotOn(e, area.current!))} />}
    </svg>
  );
}
