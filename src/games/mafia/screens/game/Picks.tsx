/** The living, by seat, to tap. One tap selects; what it leads to is always another tap. */
import { targets, type Ask, type MafiaGame } from '../../logic/engine';

/** How many players an ask needs: Cupid and the journalist pick two. */
export const picksFor = (ask: Ask): 1 | 2 => (ask.kind === 'link' || ask.kind === 'compare' ? 2 : 1);

/** The selection after a tap: one player, or the last two tapped. */
export function tapped(sel: readonly number[], seat: number, need: 1 | 2): number[] {
  if (need === 1) return [seat];
  return sel.includes(seat) ? sel.filter((x) => x !== seat) : [...sel, seat].slice(-2);
}

/** A complete pick of this ask, or null. */
export function pickOf(sel: readonly number[], ask: Ask): number | [number, number] | null {
  const need = picksFor(ask);
  if (sel.length !== need) return null;
  return need === 2 ? [sel[0]!, sel[1]!] : sel[0]!;
}

/** Numbers are short: three to a row at a usual table, more at a big one. */
export const gridClass = (g: MafiaGame, n: number): string => (!g.seats ? 'mg-picks' : n > 12 ? 'mg-picks mg-picks--seats mg-picks--many' : 'mg-picks mg-picks--seats');

/** Whom this role may pick tonight. */
export const allowed = (g: MafiaGame, ask: Ask, actor: number): number[] => targets(g, ask, actor);

/**
 * `blocked`: players who stay in their place and cannot be picked. The list always has the same rows,
 * so nobody reads anything from a gap.
 */
export function PickGrid({
  g,
  sel,
  blocked,
  many,
  label,
  onPick,
}: {
  g: MafiaGame;
  sel: readonly number[];
  blocked?: (seat: number) => boolean;
  many?: boolean;
  label: string;
  onPick: (seat: number) => void;
}) {
  return (
    <div class={gridClass(g, g.players.filter((p) => p.alive).length)} role={many ? 'group' : 'radiogroup'} aria-label={label}>
      {g.players.map((p, i) => {
        if (!p.alive) return null;
        const on = sel.includes(i);
        return (
          <button
            key={i}
            type="button"
            role={many ? 'checkbox' : 'radio'}
            aria-checked={on}
            class={on ? 'pick is-on' : 'pick'}
            disabled={blocked?.(i)}
            dir="auto"
            onClick={() => onPick(i)}
          >
            {p.name}
          </button>
        );
      })}
    </div>
  );
}
