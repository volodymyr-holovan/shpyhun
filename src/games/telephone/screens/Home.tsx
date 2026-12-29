/** The start screen: the elephant made out of a fly, and the ways in. */
import { GameHome } from '../../../core/ui/home';
import { navigate } from '../../../core/ui/nav';
import { t } from '../../../core/i18n';
import { ElephantArt } from '../drawings';
import { endGame, game, hasUnfinished, seatTable } from '../state/store';

export function HomeScreen() {
  const g = game.value;
  const state = g && (g.phase === 'turn' ? t('telephone.home.resumeTurn', { current: g.step + 1, total: g.players.length }) : t('telephone.home.resumeShow'));
  return (
    <GameHome
      game="telephone"
      light
      name={t('telephone.title')}
      art={<ElephantArt />}
      links={[{ label: t('telephone.home.rules'), onClick: () => navigate({ name: 'telephone/rules' }) }]}
      online={() => navigate({ name: 'telephone/online' })}
      unfinished={hasUnfinished() ? { state: state!, onContinue: () => navigate({ name: 'telephone/game' }), onDrop: endGame } : null}
      onNew={() => {
        seatTable();
        navigate({ name: 'telephone/setup' });
      }}
    />
  );
}
