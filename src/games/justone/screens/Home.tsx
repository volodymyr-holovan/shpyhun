/** The start screen: the two goats on their bridge, and the ways in. */
import { GameHome } from '../../../core/ui/home';
import { navigate } from '../../../core/ui/nav';
import { t } from '../../../core/i18n';
import { GoatsArt } from '../drawings';
import { game, kit, party } from '../state/store';

export function HomeScreen() {
  const g = game.value;
  return (
    <GameHome
      game="justone"
      light
      name={t('justone.title')}
      art={<GoatsArt />}
      links={[{ label: t('justone.home.rules'), onClick: () => navigate({ name: 'justone/rules' }) }]}
      online={() => navigate({ name: 'justone/online' })}
      unfinished={g && kit.hasUnfinished() ? { state: t('justone.count', { n: g.past.length + 1, total: g.total }), onContinue: () => navigate({ name: 'justone/game' }), onDrop: kit.end } : null}
      onNew={() => {
        party.seatTable();
        navigate({ name: 'justone/setup' });
      }}
    />
  );
}
