import { game, endGame, seatTable } from '../state/store';
import { timeLeft } from '../logic/engine';
import { GameHome } from '../../../core/ui/home';
import { navigate } from '../../../core/ui/nav';
import { t } from '../../../core/i18n';
import { WireArt } from '../drawings';
import { formatClock } from '../../../core/ui/clock';

/** Where an unfinished game stopped. */
function stateText(): string {
  const g = game.value!;
  if (g.phase === 'deal') return t(g.near === null ? 'spy.home.resumeDeal' : 'spy.home.resumeDealNear', { current: g.opens.filter((n) => n > 0).length, total: g.players.length });
  if (g.phase === 'vote') return t('spy.home.resumeVote');
  if (g.timerTotal === 0) return '';
  const left = timeLeft(g, Date.now());
  return left > 0 ? t('spy.home.resumeRunningLeft', { time: formatClock(left) }) : t('spy.home.resumeRunningTimeUp');
}

export function HomeScreen() {
  const g = game.value;
  return (
    <GameHome
      game="spy"
      name={t('spy.title')}
      art={<WireArt />}
      links={[
        { label: t('spy.home.linkRules'), onClick: () => navigate({ name: 'spy/rules' }) },
        { label: t('spy.home.linkModules'), onClick: () => navigate({ name: 'spy/library' }) },
      ]}
      online={() => navigate({ name: 'spy/online' })}
      unfinished={g && g.phase !== 'reveal' ? { state: stateText(), onContinue: () => navigate({ name: 'spy/game' }), onDrop: endGame } : null}
      onNew={() => {
        seatTable();
        navigate({ name: 'spy/setup' });
      }}
    />
  );
}
