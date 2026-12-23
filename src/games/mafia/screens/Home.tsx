import { GameHome } from '../../../core/ui/home';
import { navigate } from '../../../core/ui/nav';
import { t } from '../../../core/i18n';
import { game, endGame, isOver, seatTable } from '../state/store';
import { FlockArt } from '../drawings';
import { dayNumber } from '../logic/engine';
import { MAFIA_ONLINE } from './online-flag';

/** Where an unfinished game stopped. */
function stateText(): string {
  const g = game.value!;
  if (g.phase === 'deal') return t('mafia.home.resumeDeal', { current: g.dealIdx + 1, total: g.players.length });
  if (g.phase === 'handoff') return t('mafia.home.resumeHandoff');
  if (g.phase === 'night') return g.night === 0 ? t('mafia.game.night.acquaintance') : t('mafia.home.resumeNight', { n: g.night });
  return t('mafia.home.resumeDay', { n: dayNumber(g) });
}

export function HomeScreen() {
  const g = game.value;
  return (
    <GameHome
      game="mafia"
      name={t('mafia.title')}
      art={<FlockArt />}
      links={[
        { label: t('mafia.home.linkRules'), onClick: () => navigate({ name: 'mafia/rules' }) },
        { label: t('mafia.home.linkRoles'), onClick: () => navigate({ name: 'mafia/roles' }) },
      ]}
      online={MAFIA_ONLINE ? () => navigate({ name: 'mafia/online' }) : undefined}
      unfinished={g && !isOver(g) ? { state: stateText(), onContinue: () => navigate({ name: 'mafia/game' }), onDrop: endGame } : null}
      onNew={() => {
        seatTable();
        navigate({ name: 'mafia/setup' });
      }}
    />
  );
}
