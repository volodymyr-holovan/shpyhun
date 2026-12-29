/** The start screen: the hen that draws with her foot, and the ways in. */
import { GameHome } from '../../../core/ui/home';
import { navigate } from '../../../core/ui/nav';
import { t } from '../../../core/i18n';
import { HenArt } from '../drawings';
import { linesInAll, type Game } from '../logic/engine';
import { endGame, game, hasUnfinished, seatTable } from '../state/store';

/** Where an unfinished game stopped. */
function stateText(g: Game): string {
  switch (g.phase) {
    case 'deal':
      return t('artist.home.resumeDeal', { current: g.opens.filter((n) => n > 0).length, total: g.players.length });
    case 'draw':
      return t('artist.home.resumeDraw', { current: g.lines.length, total: linesInAll(g) });
    case 'talk':
      return t('artist.home.resumeTalk');
    default:
      return t('artist.home.resumeVote');
  }
}

export function HomeScreen() {
  return (
    <GameHome
      game="artist"
      light
      name={t('artist.title')}
      art={<HenArt />}
      links={[{ label: t('artist.home.rules'), onClick: () => navigate({ name: 'artist/rules' }) }]}
      online={() => navigate({ name: 'artist/online' })}
      unfinished={hasUnfinished() ? { state: stateText(game.value!), onContinue: () => navigate({ name: 'artist/game' }), onDrop: endGame } : null}
      onNew={() => {
        seatTable();
        navigate({ name: 'artist/setup' });
      }}
    />
  );
}
