/** The start screen: the two hares, the fox behind its drift, and the ways in. */
import { GameHome } from '../../../core/ui/home';
import { navigate } from '../../../core/ui/nav';
import { t } from '../../../core/i18n';
import { HaresArt } from '../drawings';
import { game, kit } from '../state/store';
import { sided } from './Pages';

export function HomeScreen() {
  const g = game.value;
  return (
    <GameHome
      game="codenames"
      light
      name={t('codenames.title')}
      art={<HaresArt />}
      links={[{ label: t('codenames.home.rules'), onClick: () => navigate({ name: 'codenames/rules' }) }]}
      online={() => navigate({ name: 'codenames/online' })}
      unfinished={g && kit.hasUnfinished() ? { state: `${sided('turn', g.turn)}.`, onContinue: () => navigate({ name: 'codenames/game' }), onDrop: kit.end } : null}
      onNew={() => navigate({ name: 'codenames/setup' })}
    />
  );
}
