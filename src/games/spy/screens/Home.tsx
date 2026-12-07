import { useState } from 'preact/hooks';
import { game, setup, players, activeModules, endGame, history, timerSecondsFor } from '../state/store';
import { timeLeft } from '../logic/engine';
import { Button, Dialog, IconButton, Row, Screen } from '../../../core/ui/components';
import { Icon } from '../../../core/ui/icons';
import { navigate, resetTo } from '../../../core/ui/nav';
import { START_ROUTE } from '../../registry';
import { t, tn } from '../../../core/i18n';
import { Folder } from './game/RoleCard';

/** "6 гравців · асоціації · 5 хв": the setup the next «Нова гра» starts from. */
export function summaryLine(): string {
  const s = setup.value;
  const n = players.value.length;
  const parts = [tn('core.units.player', n), (s.mode === 'words' ? t('spy.setup.modeWords') : t('spy.setup.modeQuestions')).toLocaleLowerCase('uk')];
  const sec = timerSecondsFor(s, n);
  if (sec > 0) parts.push(t('spy.home.summaryMinutes', { n: Math.round(sec / 60) }));
  return parts.join(t('spy.home.summarySeparator'));
}

/** "Класика, Місто зблизька та ще 2". */
export function modulesLine(): string {
  const mods = activeModules.value;
  if (mods.length === 0) return t('spy.setup.modulesNone');
  const names = mods
    .slice(0, 2)
    .map((m) => m.name)
    .join(t('spy.home.summaryNamesSeparator'));
  return mods.length > 2 ? t('spy.home.summaryModulesMore', { names, n: mods.length - 2 }) : names;
}

export function HomeScreen() {
  const g = game.value;
  const unfinished = g && g.phase !== 'reveal' ? g : null;
  const [confirmDrop, setConfirmDrop] = useState(false);

  let resumeText = '';
  if (unfinished) {
    if (unfinished.phase === 'deal') resumeText = t('spy.home.resumeDeal', { current: unfinished.dealIdx + 1, total: unfinished.players.length });
    else if (unfinished.phase === 'ready') resumeText = t('spy.home.resumeReady');
    else if (unfinished.timerTotal > 0) {
      const left = Math.ceil(timeLeft(unfinished, Date.now()) / 1000);
      resumeText = left > 0 ? t('spy.home.resumeRunningLeft', { time: `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` }) : t('spy.home.resumeRunningTimeUp');
    } else resumeText = t('spy.home.resumeRunning');
  }
  const played = history.value.recent.length > 0;

  return (
    <Screen name="home" night>
      <div class="home">
        <div class="band">
          <button type="button" class="band__back" onClick={() => resetTo(START_ROUTE)}>
            <Icon name="back" />
            <span>{t('spy.home.back')}</span>
          </button>
          <IconButton icon="gear" label={t('core.menu.settings')} class="band__end" onClick={() => navigate({ name: 'settings' })} />
        </div>

        <div class="home__body">
          <Folder tab={t('spy.game.card.secret')} class="home__folder">
            <h1 class="home__logo">{t('spy.home.logoLabel')}</h1>
            {unfinished ? (
              <p class="home__line" aria-label={t('spy.home.resumeLabel')}>
                <b>{t('spy.home.resumeTitle')}</b>
                <span>{resumeText}</span>
              </p>
            ) : (
              <p class="home__line">{played ? t('spy.home.lastTime', { summary: summaryLine() }) : summaryLine()}</p>
            )}
          </Folder>
        </div>

        <nav class="home__rows" aria-label={t('spy.home.sectionsLabel')}>
          <Row label={t('spy.home.linkModules')} value={modulesLine()} onClick={() => navigate({ name: 'spy/library' })} />
          <Row label={t('spy.home.linkRules')} onClick={() => navigate({ name: 'spy/rules' })} />
        </nav>

        <div class="dock">
          {unfinished ? (
            <>
              <Button kind="ghost" block onClick={() => setConfirmDrop(true)}>
                {t('spy.home.drop')}
              </Button>
              <Button kind="primary" size="lg" block onClick={() => navigate({ name: 'spy/game' })}>
                {t('spy.home.continue')}
              </Button>
            </>
          ) : (
            <>
              {/* The one door to online play: «Створити» and «Приєднатися» are behind it. */}
              <Button kind="secondary" icon="people" block onClick={() => navigate({ name: 'spy/online' })}>
                {t('core.online.play')}
              </Button>
              <Button kind="primary" size="lg" block onClick={() => navigate({ name: 'spy/setup' })}>
                {t('spy.home.newGame')}
              </Button>
            </>
          )}
        </div>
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
          { label: t('spy.home.dropKeep'), kind: 'secondary', onClick: () => setConfirmDrop(false) },
        ]}
      >
        <p>{t('spy.home.dropBody')}</p>
      </Dialog>
    </Screen>
  );
}
