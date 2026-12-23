/**
 * «Тлумач» in play (route tlumach/game): the shell around the phases, the ⋯ menu, leaving, and the
 * rule that the word is covered the moment anything takes the attention away from it.
 */
import { useEffect, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { Button, Dialog, Screen, Sheet } from '../../../core/ui/components';
import { useWakeLock } from '../../../core/ui/device';
import { resetTo, route } from '../../../core/ui/nav';
import { t } from '../../../core/i18n';
import { endGame, finishGame, loadWords, pause, play, reopenList } from '../state/store';
import { flash, LastWord, Ready, TurnView } from './Turn';
import { End, Review } from './Review';

/** Set by the back guard; the game screen shows the dialog from it. */
const leaveAsk = signal(false);

/** Back during a game: a running word is covered first, then the question. The game stays resumable. */
export function tlumachBackGuard(): boolean {
  const g = play.value;
  if (route.value.name !== 'tlumach/game' || !g || g.phase === 'end') return true;
  window.dispatchEvent(new Event('blur')); // covers the word and stops a running count
  leaveAsk.value = true;
  return false;
}

export function GameScreen() {
  const g = play.value;
  const [menu, setMenu] = useState<null | 'menu' | 'finish'>(null);
  useWakeLock(!!g && g.phase !== 'end');

  useEffect(() => {
    void loadWords();
    const hide = () => void pause();
    const vis = () => {
      if (document.visibilityState === 'hidden') pause();
    };
    window.addEventListener('blur', hide);
    window.addEventListener('pagehide', hide);
    document.addEventListener('visibilitychange', vis);
    return () => {
      window.removeEventListener('blur', hide);
      window.removeEventListener('pagehide', hide);
      document.removeEventListener('visibilitychange', vis);
      leaveAsk.value = false;
      flash.value = 0; // not replayed when the game is opened again
      pause();
      // A finished game is not kept: its home screen offers a new one.
      if (play.value?.phase === 'end') endGame();
    };
  }, []);

  const stepKey = g ? `${g.phase}-${g.round}-${g.pos}` : '';
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [stepKey]);

  const exit = () => {
    leaveAsk.value = false;
    setMenu(null);
    resetTo({ name: 'tlumach/home' });
  };

  if (!g) {
    return (
      <Screen name="tlumach-game" game="tlumach" dark>
        <div class="tl-screen tl-covered">
          <div class="tl-covered__body">
            <p class="tl-big">{t('tlumach.menu.ended')}</p>
          </div>
          <div class="tl-dock">
            <Button kind="primary" size="lg" block onClick={exit}>
              {t('tlumach.menu.exit')}
            </Button>
          </div>
        </div>
      </Screen>
    );
  }

  const openMenu = () => setMenu('menu');
  let view;
  switch (g.phase) {
    case 'ready':
      view = <Ready g={g} onMenu={openMenu} key={stepKey} />;
      break;
    case 'turn':
      view = <TurnView g={g} onMenu={openMenu} key={stepKey} />;
      break;
    case 'last':
      view = <LastWord g={g} key={stepKey} />;
      break;
    case 'review':
      view = <Review g={g} onMenu={openMenu} key={stepKey} />;
      break;
    case 'end':
      view = <End g={g} onExit={exit} key={stepKey} />;
      break;
  }

  return (
    <Screen name="tlumach-game" game="tlumach" dark>
      {view}
      {/* The end of the time, for a screen reader. Never the word: the team would hear it. */}
      <div class="visually-hidden" role="status" aria-live="assertive">
        {g.phase === 'last' ? t('tlumach.last.title') : g.phase === 'review' ? t('tlumach.turn.over') : ''}
      </div>
      {flash.value > 0 && <div class="tl-flash" key={flash.value} aria-hidden="true" />}

      <Sheet open={menu === 'menu'} onClose={() => setMenu(null)} title={t('tlumach.menu.title')}>
        <div class="tl-menu">
          {g.phase === 'ready' && g.back && (
            <button
              type="button"
              class="tl-menu__item"
              onClick={() => {
                setMenu(null);
                reopenList();
              }}
            >
              {t('tlumach.menu.list')}
            </button>
          )}
          <button type="button" class="tl-menu__item" onClick={() => setMenu('finish')}>
            {t('tlumach.menu.finish')}
          </button>
          <button type="button" class="tl-menu__item" onClick={exit}>
            {t('tlumach.menu.exit')}
          </button>
        </div>
      </Sheet>

      <Dialog
        open={menu === 'finish'}
        title={t('tlumach.menu.finishTitle')}
        onClose={() => setMenu(null)}
        actions={[
          { label: t('tlumach.menu.finishNo'), kind: 'secondary', onClick: () => setMenu(null) },
          {
            label: t('tlumach.menu.finishYes'),
            kind: 'primary',
            onClick: () => {
              setMenu(null);
              finishGame();
            },
          },
        ]}
      >
        <p>{t(g.phase === 'turn' ? 'tlumach.menu.finishBodyTurn' : 'tlumach.menu.finishBody')}</p>
      </Dialog>

      <Dialog
        open={leaveAsk.value}
        title={t('tlumach.menu.leaveTitle')}
        onClose={() => (leaveAsk.value = false)}
        actions={[
          { label: t('tlumach.menu.leaveStay'), kind: 'primary', onClick: () => (leaveAsk.value = false) },
          { label: t('tlumach.menu.exit'), kind: 'secondary', onClick: exit },
        ]}
      >
        <p>{t('tlumach.menu.leaveBody')}</p>
      </Dialog>
    </Screen>
  );
}
