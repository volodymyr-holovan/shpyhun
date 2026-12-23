import { t, tn } from '../../../../core/i18n';
import type { LibModule } from '../../state/store';
import { difficultyWord } from './DifficultyMark';

/** A built-in set holds this many locations: only another number is worth saying. */
const USUAL = 24;

/** What tells one set from another in a list: how hard its words are, and a count that is out of the usual. */
export function SetMeta({ m }: { m: LibModule }) {
  const total = m.locations.length;
  const count = m.activeCount < total ? t('spy.library.list.partialCount', { active: m.activeCount, total }) : total === USUAL && m.difficulty ? '' : tn('core.units.location', total);
  return (
    <span class="set-meta">
      {count && <span class={m.activeCount < total ? 'set-meta__count is-partial' : 'set-meta__count'}>{count}</span>}
      {m.difficulty && <span>{difficultyWord(m.difficulty)}</span>}
    </span>
  );
}
