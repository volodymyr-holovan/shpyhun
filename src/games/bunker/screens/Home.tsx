/**
 * «Бункер» home (docs/concepts/09-bunker.md §2.1): the record-card wordmark, one functional line,
 * «Модулі» and «Правила», and one action. An unfinished game is continued from here, never reopened
 * straight onto a dossier.
 */
import { useEffect, useState } from 'preact/hooks';
import { Button, Dialog, IconButton, Row, Screen } from '../../../core/ui/components';
import { Icon } from '../../../core/ui/icons';
import { navigate, resetTo } from '../../../core/ui/nav';
import { t, tn } from '../../../core/i18n';
import { START_ROUTE } from '../../registry';
import { endGame, history, loadBuiltins, modulesLine, play, planKind, playerCount } from '../state/store';

export function HomeScreen() {
  const s = play.value;
  // A finale left half-way is offered too, so the staged reveal is not lost to a back gesture.
  const unfinished = s;
  const [confirmDrop, setConfirmDrop] = useState(false);
  useEffect(() => {
    void loadBuiltins();
  }, []);

  let resume = '';
  if (unfinished) {
    const ph = unfinished.game.phase;
    resume =
      ph === 'briefing'
        ? t('bunker.home.continueBriefing')
        : ph === 'deal'
          ? t('bunker.home.continueDeal')
          : ph === 'finale'
            ? t('bunker.home.continueFinale')
            : t('bunker.home.continue', { n: unfinished.game.round });
  }
  const played = history.value.games.length > 0;
  const summary = t('bunker.home.summary', {
    players: tn('core.units.player', playerCount.value),
    plan: planKind.value === 'quick' ? t('bunker.home.planQuick') : t('bunker.home.planFull'),
  });

  return (
    <Screen name="bunker-home" game="bunker" night>
      <div class="bk-home">
        <div class="bk-band">
          <button type="button" class="bk-band__back" onClick={() => resetTo(START_ROUTE)}>
            <Icon name="back" />
            <span>{t('bunker.home.back')}</span>
          </button>
          <IconButton icon="gear" label={t('core.menu.settings')} class="bk-band__end" onClick={() => navigate({ name: 'settings' })} />
        </div>

        <div class="bk-home__body">
          <div class="bk-mark">
            <span class="bk-card__hole" aria-hidden="true" />
            <p class="bk-mark__head">{t('bunker.tile.card')}</p>
            <h1 class="bk-mark__logo">{t('bunker.title')}</h1>
            {!unfinished && played && <p class="bk-mark__line">{t('bunker.home.lastTime', { summary })}</p>}
          </div>
        </div>

        <nav class="bk-home__rows" aria-label={t('bunker.home.sectionsLabel')}>
          <Row label={t('bunker.home.modules')} value={modulesLine()} onClick={() => navigate({ name: 'bunker/library' })} />
          <Row label={t('bunker.home.rules')} onClick={() => navigate({ name: 'bunker/rules' })} />
        </nav>

        <div class="bk-dock">
          {unfinished ? (
            <>
              <Button kind="ghost" block onClick={() => setConfirmDrop(true)}>
                {t('bunker.home.drop')}
              </Button>
              <Button kind="primary" size="lg" block onClick={() => navigate({ name: 'bunker/game' })}>
                {resume}
              </Button>
            </>
          ) : (
            <>
              {/* The one door to online play, as in Spy: «Створити» and «Приєднатися» are behind it. */}
              <Button kind="secondary" icon="people" block onClick={() => navigate({ name: 'bunker/online' })}>
                {t('core.online.play')}
              </Button>
              <Button kind="primary" size="lg" block onClick={() => navigate({ name: 'bunker/setup' })}>
                {t('bunker.home.newGame')}
              </Button>
            </>
          )}
        </div>
      </div>

      <Dialog
        open={confirmDrop}
        title={t('bunker.home.dropTitle')}
        onClose={() => setConfirmDrop(false)}
        actions={[
          {
            label: t('bunker.home.drop'),
            kind: 'primary',
            onClick: () => {
              endGame();
              setConfirmDrop(false);
            },
          },
          { label: t('bunker.home.dropKeep'), kind: 'secondary', onClick: () => setConfirmDrop(false) },
        ]}
      >
        <p>{t('bunker.home.dropBody')}</p>
      </Dialog>
    </Screen>
  );
}
