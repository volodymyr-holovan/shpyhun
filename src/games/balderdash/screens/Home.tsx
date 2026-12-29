/** The start screen: the ducks on their pond, and the ways in. */
import { GameHome } from '../../../core/ui/home';
import { navigate } from '../../../core/ui/nav';
import { t } from '../../../core/i18n';
import { DucksArt } from '../drawings';
import { game, kit, party } from '../state/store';

export function HomeScreen() {
  const g = game.value;
  return (
    <GameHome
      game="balderdash"
      light
      name={t('balderdash.title')}
      art={<DucksArt />}
      links={[{ label: t('balderdash.home.rules'), onClick: () => navigate({ name: 'balderdash/rules' }) }]}
      online={() => navigate({ name: 'balderdash/online' })}
      unfinished={g && kit.hasUnfinished() ? { state: t('balderdash.count', { n: g.no + 1, total: g.total }), onContinue: () => navigate({ name: 'balderdash/game' }), onDrop: kit.end } : null}
      onNew={() => {
        party.seatTable();
        navigate({ name: 'balderdash/setup' });
      }}
    />
  );
}
