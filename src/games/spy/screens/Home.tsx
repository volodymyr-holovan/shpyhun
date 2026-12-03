import { useState } from 'preact/hooks';
import { game, setup, players, effectiveSpies, activeModules, activePool, startGame, endGame, GameError, storageIssue, timerSecondsFor } from '../state/store';
import { timeLeft } from '../logic/engine';
import { Button, Dialog, Screen, toast } from '../../../core/ui/components';
import { Icon } from '../../../core/ui/icons';
import { navigate } from '../../../core/ui/nav';
import { updateReady, applyUpdate } from '../../../core/ui/sw-register';
import { t, tn } from '../../../core/i18n';
import { UpdateNotice } from '../../../core/screens/UpdateCard';

export function summaryLine(): string {
  const s = setup.value;
  const n = players.value.length;
  const mods = activeModules.value;
  const parts = [tn('core.units.player', n), tn('core.units.spy', effectiveSpies.value), s.mode === 'words' ? t('spy.setup.modeWords') : t('spy.setup.modeQuestions')];
  const sec = timerSecondsFor(s, n);
  if (sec > 0) parts.push(t('spy.home.summaryMinutes', { n: Math.round(sec / 60) }));
  const names = mods.slice(0, 2).map((m) => m.name).join(t('spy.home.summaryNamesSeparator'));
  const modules = mods.length > 2 ? t('spy.home.summaryModulesMore', { names, n: mods.length - 2 }) : names;
  return `${parts.join(t('spy.home.summarySeparator'))}\n${modules}`;
}

export function HomeScreen() {
  const g = game.value;
  const unfinished = g && g.phase !== 'reveal' ? g : null;
  const [confirmDrop, setConfirmDrop] = useState(false);
  const poolOk = activePool.value.length >= 2 && players.value.length >= 3;

  const [confirmQuick, setConfirmQuick] = useState(false);
  const quickStart = (force = false) => {
    // Never silently replace an unfinished game.
    if (unfinished && !force) {
      setConfirmQuick(true);
      return;
    }
    setConfirmQuick(false);
    try {
      startGame();
      navigate({ name: 'spy/game' });
    } catch (e) {
      toast(e instanceof GameError ? e.message : t('spy.home.startFailed'));
      navigate({ name: 'spy/setup' });
    }
  };

  let resumeText = '';
  if (unfinished) {
    if (unfinished.phase === 'deal') resumeText = t('spy.home.resumeDeal', { current: unfinished.dealIdx + 1, total: unfinished.players.length });
    else if (unfinished.phase === 'ready') resumeText = t('spy.home.resumeReady');
    else if (unfinished.timerTotal > 0) {
      const left = Math.ceil(timeLeft(unfinished, Date.now()) / 1000);
      resumeText = left > 0 ? t('spy.home.resumeRunningLeft', { time: `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` }) : t('spy.home.resumeRunningTimeUp');
    } else resumeText = t('spy.home.resumeRunning');
  }

  const [line1, line2] = summaryLine().split('\n');

  return (
    <Screen name="home">
      <div class={unfinished ? 'home home--resume' : 'home'}>
        <header class="home__brand">
          <h1 class="home__logo" aria-label={t('spy.home.logoLabel')}>
            <span class="home__logo-line" aria-hidden="true">{t('spy.home.logoLine1')}</span>
            <span class="home__logo-line" aria-hidden="true">{t('spy.home.logoLine2')}</span>
            {/* The fly-poster "snipe": a strip pasted across the logo. */}
            <span class="snipe" aria-hidden="true">
              {t('spy.home.snipe')}
            </span>
          </h1>
        </header>

        {updateReady.value && !unfinished && (
          <div class="notice notice--update">
            <p>{t('spy.home.updateAvailable')}</p>
            <Button kind="secondary" onClick={applyUpdate}>
              {t('spy.home.updateButton')}
            </Button>
          </div>
        )}
        {!unfinished && <UpdateNotice />}
        {storageIssue.value !== 'none' && (
          <div class="notice">
            <p>
              {storageIssue.value === 'unavailable'
                ? t('spy.home.storageUnavailable')
                : storageIssue.value === 'quota'
                  ? t('spy.home.storageQuota')
                  : t('spy.home.storageCorrupt')}
            </p>
            <button type="button" class="notice__close" aria-label={t('spy.home.close')} onClick={() => (storageIssue.value = 'none')}>
              <Icon name="close" size={18} />
            </button>
          </div>
        )}

        {unfinished && (
          <section class="resume" aria-label={t('spy.home.resumeLabel')}>
            <p class="resume__title">{t('spy.home.resumeTitle')}</p>
            <p class="resume__state">{resumeText}</p>
            <div class="resume__actions">
              <Button kind="primary" icon="play" onClick={() => navigate({ name: 'spy/game' })}>
                {t('spy.home.continue')}
              </Button>
              <Button kind="ghost" onClick={() => setConfirmDrop(true)}>
                {t('spy.home.drop')}
              </Button>
            </div>
          </section>
        )}

        <nav class="home__links" aria-label={t('spy.home.sectionsLabel')}>
          <button type="button" class="home-link" onClick={() => navigate({ name: 'spy/library' })}>
            <Icon name="stack" />
            <span>{t('spy.home.linkModules')}</span>
          </button>
          <button type="button" class="home-link" onClick={() => navigate({ name: 'spy/rules' })}>
            <Icon name="book" />
            <span>{t('spy.home.linkRules')}</span>
          </button>
          <button type="button" class="home-link" onClick={() => navigate({ name: 'settings' })}>
            <Icon name="gear" />
            <span>{t('spy.home.linkSettings')}</span>
          </button>
        </nav>

        <nav class="home__main" aria-label={t('spy.home.startLabel')}>
          <Button kind="primary" size="lg" block onClick={() => navigate({ name: 'spy/setup' })}>
            {t('spy.home.newGame')}
          </Button>
          {/* With an unfinished round, «Продовжити» is the quick way back in; «Як минулого разу»
              would only replace that game, so it waits until the round is finished. */}
          {!unfinished && (
            <button type="button" class="quick" onClick={() => quickStart()} disabled={!poolOk}>
              <span class="quick__label">{t('spy.home.quickLabel')}</span>
              <span class="quick__summary">{line1}</span>
              <span class="quick__summary quick__summary--mods">{poolOk ? line2 : t('spy.home.quickNoModules')}</span>
              <Icon name="play" class="quick__icon" />
            </button>
          )}
        </nav>

      </div>

      <Dialog
        open={confirmDrop}
        title={t('spy.home.dropTitle')}
        onClose={() => setConfirmDrop(false)}
        actions={[
          {
            label: t('spy.home.drop'),
            kind: 'primary',
            onClick: () => {
              endGame();
              setConfirmDrop(false);
            },
          },
          { label: t('spy.home.dropKeep'), kind: 'ghost', onClick: () => setConfirmDrop(false) },
        ]}
      >
        <p>{t('spy.home.dropBody')}</p>
      </Dialog>
      <Dialog
        open={confirmQuick}
        title={t('spy.home.quickConfirmTitle')}
        onClose={() => setConfirmQuick(false)}
        actions={[
          { label: t('spy.home.quickConfirmDeal'), kind: 'primary', onClick: () => quickStart(true) },
          {
            label: t('spy.home.quickConfirmContinue'),
            kind: 'ghost',
            onClick: () => {
              setConfirmQuick(false);
              navigate({ name: 'spy/game' });
            },
          },
        ]}
      >
        <p>{t('spy.home.quickConfirmBody')}</p>
      </Dialog>
    </Screen>
  );
}
