/** The start screen: the yard with the dogs, and the ways in. */
import { GameHome } from '../../../core/ui/home';
import { navigate } from '../../../core/ui/nav';
import { t } from '../../../core/i18n';
import { PackArt } from '../drawings';
import { game, kit, party } from '../state/store';

export function HomeScreen() {
  const g = game.value;
  return (
    <GameHome
      game="fibs"
      name={t('fibs.title')}
      art={<PackArt />}
      links={[{ label: t('fibs.home.rules'), onClick: () => navigate({ name: 'fibs/rules' }) }]}
      online={() => navigate({ name: 'fibs/online' })}
      unfinished={g && kit.hasUnfinished() ? { state: t('fibs.count', { n: g.no + 1, total: g.total }), onContinue: () => navigate({ name: 'fibs/game' }), onDrop: kit.end } : null}
      onNew={() => {
        party.seatTable();
        navigate({ name: 'fibs/setup' });
      }}
    />
  );
}
