import { useState } from 'preact/hooks';
import { Button, Dialog, Screen, toast } from '../../../core/ui/components';
import { Icon } from '../../../core/ui/icons';
import { navigate, resetTo } from '../../../core/ui/nav';
import { t, tn } from '../../../core/i18n';
import { START_ROUTE } from '../../registry';
import { game, setup, players, table, startGame, endGame, SetupError, voiceOn } from '../state/store';
import { artUrl } from '../art';
import { dayNumber } from '../logic/engine';

/**
 * Online Mafia is still being built (docs/concepts/10-mafia-online.md §15: the night and the vault are
 * the release gate), so release builds hide its door. Dev builds and the e2e build
 * (VITE_MAFIA_ONLINE=1 in playwright.config.ts) show it.
 */
const MAFIA_ONLINE = import.meta.env.DEV || import.meta.env.VITE_MAFIA_ONLINE === '1';

/** One line about the last setup: «8 гравців · 2 мафіозі · Лікар, Комісар · ведучий». */
export function setupSummary(): string {
  const s = setup.value;
  const l = table.value;
  const parts = [tn('core.units.player', players.value.length), t('mafia.home.summaryMafia', { n: l.mafia })];
  const extra = l.active.map((r) => t(`mafia.roles.${r}.name`)).join(', ');
  if (extra) parts.push(extra);
  parts.push(s.host === 'host' ? t('mafia.home.summaryHost') : voiceOn(s) ? t('mafia.home.summaryPhoneVoice') : t('mafia.home.summaryPhone'));
  return parts.join(' · ');
}

export function HomeScreen() {
  const g = game.value;
  const unfinished = g && g.phase !== 'end' ? g : null;
  const [confirmDrop, setConfirmDrop] = useState(false);
  const [confirmQuick, setConfirmQuick] = useState(false);

  const quick = (force = false) => {
    if (unfinished && !force) {
      setConfirmQuick(true);
      return;
    }
    setConfirmQuick(false);
    try {
      startGame();
      navigate({ name: 'mafia/game' });
    } catch (e) {
      toast(e instanceof SetupError ? e.message : t('mafia.home.startFailed'));
      navigate({ name: 'mafia/setup' });
    }
  };

  let resume = '';
  if (unfinished) {
    if (unfinished.phase === 'deal') resume = t('mafia.home.resumeDeal', { current: unfinished.dealIdx + 1, total: unfinished.players.length });
    else if (unfinished.phase === 'handoff') resume = t('mafia.home.resumeHandoff');
    else if (unfinished.phase === 'night') resume = unfinished.night === 0 ? t('mafia.game.night.acquaintance') : t('mafia.home.resumeNight', { n: unfinished.night });
    else resume = t('mafia.home.resumeDay', { n: dayNumber(unfinished) });
  }

  return (
    <Screen name="mafia-home" game="mafia" dark>
      <div class={unfinished ? 'mhome mhome--resume' : 'mhome'}>
        <header class="mhome__poster">
          {artUrl('back') && <img class="mhome__art" src={artUrl('back')} alt="" decoding="async" />}
          <h1 class="mhome__logo">{t('mafia.home.logo')}</h1>
        </header>

        {unfinished && (
          <section class="mresume" aria-label={t('mafia.home.resumeTitle')}>
            <p class="mresume__title">{t('mafia.home.resumeTitle')}</p>
            <p class="mresume__state">{resume}</p>
            <div class="mresume__actions">
              <Button kind="primary" icon="play" onClick={() => navigate({ name: 'mafia/game' })}>
                {t('mafia.home.continue')}
              </Button>
              <Button kind="ghost" onClick={() => setConfirmDrop(true)}>
                {t('mafia.home.drop')}
              </Button>
            </div>
          </section>
        )}

        <nav class="mhome__links" aria-label={t('mafia.home.sectionsLabel')}>
          <button type="button" class="mlink" onClick={() => navigate({ name: 'mafia/roles' })}>
            {t('mafia.home.linkRoles')}
          </button>
          <button type="button" class="mlink" onClick={() => navigate({ name: 'mafia/rules' })}>
            {t('mafia.home.linkRules')}
          </button>
          <button type="button" class="mlink" onClick={() => resetTo(START_ROUTE)}>
            {t('mafia.home.linkGames')}
          </button>
          <button type="button" class="mlink mlink--icon" aria-label={t('mafia.home.linkSettings')} onClick={() => navigate({ name: 'settings' })}>
            <Icon name="gear" size={22} />
          </button>
        </nav>

        <nav class="mhome__main" aria-label={t('mafia.home.startLabel')}>
          {/* The one door to online play, as in Spy: «Створити» and «Приєднатися» are behind it. */}
          {!unfinished && MAFIA_ONLINE && (
            <Button kind="secondary" icon="people" block class="mhome__online" onClick={() => navigate({ name: 'mafia/online' })}>
              {t('core.online.play')}
            </Button>
          )}
          <Button kind="primary" size="lg" block onClick={() => navigate({ name: 'mafia/setup' })}>
            {t('mafia.home.newGame')}
          </Button>
          {!unfinished && (
            <button type="button" class="mquick" onClick={() => quick()}>
              <span class="mquick__label">{t('mafia.home.quick')}</span>
              <span class="mquick__summary">{setupSummary()}</span>
              <Icon name="play" class="mquick__icon" />
            </button>
          )}
        </nav>
      </div>

      <Dialog
        open={confirmDrop}
        title={t('mafia.home.dropTitle')}
        onClose={() => setConfirmDrop(false)}
        actions={[
          {
            label: t('mafia.home.drop'),
            kind: 'primary',
            onClick: () => {
              endGame();
              setConfirmDrop(false);
            },
          },
          { label: t('mafia.home.dropKeep'), kind: 'ghost', onClick: () => setConfirmDrop(false) },
        ]}
      >
        <p>{t('mafia.home.dropBody')}</p>
      </Dialog>
      <Dialog
        open={confirmQuick}
        title={t('mafia.home.quickConfirmTitle')}
        onClose={() => setConfirmQuick(false)}
        actions={[
          { label: t('mafia.home.quickConfirmStart'), kind: 'primary', onClick: () => quick(true) },
          {
            label: t('mafia.home.quickConfirmBack'),
            kind: 'ghost',
            onClick: () => {
              setConfirmQuick(false);
              navigate({ name: 'mafia/game' });
            },
          },
        ]}
      >
        <p>{t('mafia.home.quickConfirmBody')}</p>
      </Dialog>
    </Screen>
  );
}
