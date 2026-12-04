import { useState } from 'preact/hooks';
import { HoldButton } from '../../../../core/ui/components';
import { t } from '../../../../core/i18n';
import { targets, type Ask, type MafiaGame } from '../../logic/engine';

/** How many players an ask needs: Cupid and the journalist pick two. */
export const picksFor = (ask: Ask): 1 | 2 => (ask.kind === 'link' || ask.kind === 'compare' ? 2 : 1);

/**
 * A list of every living player in seat order. Players the role may not pick tonight stay in
 * place, disabled (the list always has the same rows). A short hold confirms.
 */
export function Picker({ g, ask, actor, onConfirm }: { g: MafiaGame; ask: Ask; actor: number; onConfirm: (pick: number | [number, number]) => void }) {
  const need = picksFor(ask);
  const ok = ask.kind === 'link' ? g.players.flatMap((p, i) => (p.alive ? [i] : [])) : targets(g, ask, actor);
  const [sel, setSel] = useState<number[]>([]);
  const toggle = (s: number) => {
    if (!ok.includes(s)) return;
    setSel((cur) => (cur.includes(s) ? cur.filter((x) => x !== s) : need === 1 ? [s] : [...cur, s].slice(-2)));
  };
  const ready = sel.length === need;
  return (
    <div class="mg-picker">
      <ul class="mg-picker__list" role="listbox" aria-multiselectable={need === 2}>
        {g.players.map((p, i) =>
          p.alive ? (
            <li key={i}>
              <button
                type="button"
                role="option"
                aria-selected={sel.includes(i)}
                class={['mg-pick', sel.includes(i) && 'is-on'].filter(Boolean).join(' ')}
                disabled={!ok.includes(i)}
                onClick={() => toggle(i)}
              >
                {p.name}
              </button>
            </li>
          ) : null,
        )}
      </ul>
      <div class="mg-picker__confirm">
        {ready ? (
          <HoldButton kind="primary" block quiet ms={500} onDone={() => onConfirm(need === 2 ? [sel[0]!, sel[1]!] : sel[0]!)}>
            {t('mafia.game.night.confirm')}
          </HoldButton>
        ) : (
          <p class="mg-picker__hint">{need === 2 ? t('mafia.game.night.pickTwo') : t('mafia.game.night.pickOne')}</p>
        )}
      </div>
    </div>
  );
}
