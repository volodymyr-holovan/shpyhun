/**
 * One phone for everybody or a phone for each: the first thing on «Нова гра» and on the page of rooms, so whoever
 * looks for online play in either place finds it (docs/concepts/25-clearer-play.md §4). One phone is chosen already.
 */
import { Segmented } from './components';
import { replace, type Route } from './nav';
import { t } from '../i18n';
import { GAMES } from '../../games/registry';

export function Ways({ game, rooms }: { game: string; rooms?: boolean }) {
  const online = GAMES.find((g) => g.id === game)?.online;
  if (!online) return null;
  return (
    <div class="ways">
      <Segmented<'one' | 'each'>
        label={t('core.home.ways')}
        value={rooms ? 'each' : 'one'}
        onChange={(way) => replace(way === 'each' ? online : ({ name: `${game}/setup` } as Route))}
        options={[
          { value: 'one', label: t('core.home.onePhone') },
          { value: 'each', label: t('core.home.eachPhone') },
        ]}
      />
    </div>
  );
}
