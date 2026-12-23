/**
 * «Бункер» home: the burrow, and the ways in. An unfinished game is continued from here, never reopened
 * straight onto a dossier; a finale left half-way is offered too, so the staged reveal is not lost.
 */
import { useEffect } from 'preact/hooks';
import { GameHome } from '../../../core/ui/home';
import { navigate } from '../../../core/ui/nav';
import { t } from '../../../core/i18n';
import { BurrowArt } from '../drawings';
import { finaleSteps, roundsOf } from '../logic/engine';
import type { OfflineState } from '../logic/offline';
import { endGame, loadBuiltins, play, seatTable } from '../state/store';

/** Where an unfinished game stopped. */
function stateText(s: OfflineState): string {
  const g = s.game;
  if (g.phase === 'briefing') return t('bunker.home.stateBriefing');
  if (g.phase === 'deal') return t('bunker.home.stateDeal', { current: s.dealIdx + (s.dealView === 'cover' ? 0 : 1), total: g.n });
  if (g.phase === 'finale') return t('bunker.home.stateFinale');
  return t('bunker.home.stateRound', { n: g.round, total: roundsOf(g) });
}

export function HomeScreen() {
  useEffect(() => {
    void loadBuiltins();
  }, []);
  const s = play.value;
  // At the last step everything is told: the next game starts clean.
  const waits = s && !(s.game.finale && s.game.finale.step >= finaleSteps(s.game) - 1) ? s : null;
  return (
    <GameHome
      game="bunker"
      name={t('bunker.title')}
      art={<BurrowArt />}
      links={[
        { label: t('bunker.home.rules'), onClick: () => navigate({ name: 'bunker/rules' }) },
        { label: t('bunker.home.modules'), onClick: () => navigate({ name: 'bunker/library' }) },
      ]}
      online={() => navigate({ name: 'bunker/online' })}
      unfinished={waits ? { state: stateText(waits), onContinue: () => navigate({ name: 'bunker/game' }), onDrop: endGame } : null}
      onNew={() => {
        seatTable();
        navigate({ name: 'bunker/setup' });
      }}
    />
  );
}
