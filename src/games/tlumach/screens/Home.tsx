/** Alias home: the parrot that must not say the word, and the ways in. */
import { useEffect } from 'preact/hooks';
import { GameHome } from '../../../core/ui/home';
import { navigate } from '../../../core/ui/nav';
import { t } from '../../../core/i18n';
import { PerchArt } from '../drawings';
import { teamNow, type Game } from '../logic/engine';
import { endGame, hasUnfinished, loadWords, play, seatPeople } from '../state/store';

/** Where an unfinished game stopped. */
function stateText(g: Game): string {
  const name = g.teams[teamNow(g)]!;
  switch (g.phase) {
    case 'turn':
      return t('tlumach.home.resumeTurn', { name });
    case 'last':
      return t(g.cfg.lastWord === 'own' ? 'tlumach.home.resumeLastOwn' : 'tlumach.home.resumeLast');
    case 'review':
      return t('tlumach.home.resumeReview');
    default:
      return t('tlumach.home.resumeReady', { name });
  }
}

export function HomeScreen() {
  useEffect(() => {
    void loadWords();
  }, []);
  return (
    <GameHome
      game="tlumach"
      name={t('tlumach.title')}
      art={<PerchArt />}
      online={() => navigate({ name: 'tlumach/online' })}
      links={[{ label: t('tlumach.home.rules'), onClick: () => navigate({ name: 'tlumach/rules' }) }]}
      unfinished={hasUnfinished() ? { state: stateText(play.value!), onContinue: () => navigate({ name: 'tlumach/game' }), onDrop: endGame } : null}
      onNew={() => {
        seatPeople();
        navigate({ name: 'tlumach/setup' });
      }}
    />
  );
}
