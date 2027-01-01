/**
 * Alias in play (route tlumach/game): the shell around the phases, the ⋯ menu, leaving, and the
 * rule that the word is covered the moment anything takes the attention away from it.
 */
import { useEffect, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { Button, Dialog, IconButton, Screen, Sheet } from '../../../core/ui/components';
import { haptic, useWakeLock } from '../../../core/ui/device';
import { navigate, resetTo, route } from '../../../core/ui/nav';
import { t } from '../../../core/i18n';
import { changeSquads, endGame, finishGame, flipWord, giveLast, loadWords, nextPerson, nextTurn, pause, play, playWithoutNames, presentCount, reopenList, startTurn, table } from '../state/store';
import { MIN_SQUAD } from '../logic/squads';
import { Course } from '../../../core/ui/course';
import { courseOf } from './course';
import { SquadPeople } from './People';
import { flash, LastWord, Ready, TurnView } from './Turn';
import { End, Review } from './Review';
import type { BandOf } from './parts';
import { FeedbackItem } from '../../../core/ui/feedback';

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
  const [menu, setMenu] = useState<null | 'menu' | 'people' | 'finish'>(null);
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
      <Screen name="tlumach-game" game="tlumach" stage>
        <div class="play">
          <div class="band" />
          <h1 class="big">{t('tlumach.menu.ended')}</h1>
          <div class="dock">
            <Button kind="primary" block onClick={exit}>
              {t('tlumach.menu.toMenu')}
            </Button>
          </div>
        </div>
      </Screen>
    );
  }

  /** From the end back to the setup, with the same teams in it. */
  const setUp = () => {
    resetTo({ name: 'tlumach/home' });
    navigate({ name: 'tlumach/setup' });
  };
  const seatNow = () => {
    if (presentCount() >= g.teams.length * MIN_SQUAD) changeSquads();
    setMenu(null);
  };
  const band: BandOf = (meta) => (
    <div class="band">
      <Course of={courseOf(g, finishGame, g.phase === 'turn' ? t('tlumach.menu.finishBodyTurn') : undefined)} said={meta} />
      <IconButton icon="more" label={t('tlumach.menu.open')} class="band__end tl-band__end" onClick={() => setMenu('menu')} />
    </div>
  );
  let view;
  switch (g.phase) {
    case 'ready':
      view = <Ready g={g} band={band} start={startTurn} onPerson={() => nextPerson() && haptic(6)} key={stepKey} />;
      break;
    case 'turn':
      view = <TurnView g={g} table={table} band={band} key={stepKey} />;
      break;
    case 'last':
      view = <LastWord g={g} table={table} key={stepKey} />;
      break;
    case 'review':
      view = <Review g={g} band={band} edit={{ flip: flipWord, last: giveLast }} hint={t('tlumach.review.hint')} onNext={nextTurn} key={stepKey} />;
      break;
    case 'end':
      view = <End g={g} onExit={exit} onSetup={setUp} key={stepKey} />;
      break;
  }

  return (
    <Screen name="tlumach-game" game="tlumach" stage bright={g.phase === 'end'}>
      {view}
      {/* The end of the time, for a screen reader. Never the word: the team would hear it. */}
      <div class="visually-hidden" role="status" aria-live="assertive">
        {g.phase === 'last' ? t('tlumach.last.title') : g.phase === 'review' ? t('tlumach.turn.over') : ''}
      </div>
      {flash.value > 0 && <div class="tl-flash" key={flash.value} aria-hidden="true" />}

      <Sheet open={menu === 'menu'} onClose={() => setMenu(null)} title={t('tlumach.menu.title')}>
        <div class="menu-list">
          {g.phase === 'ready' && g.back && (
            <Button
              block
              onClick={() => {
                setMenu(null);
                reopenList();
              }}
            >
              {t('tlumach.menu.list')}
            </Button>
          )}
          {g.phase === 'ready' && g.squads && (
            <Button block onClick={() => setMenu('people')}>
              {t('tlumach.menu.people')}
            </Button>
          )}
          <Button block onClick={() => setMenu('finish')}>
            {t('tlumach.menu.finish')}
          </Button>
          <FeedbackItem game="tlumach" onClose={() => setMenu(null)} />
          <Button block onClick={exit}>
            {t('tlumach.menu.exit')}
          </Button>
        </div>
      </Sheet>

      <SquadPeople
        open={menu === 'people'}
        teams={g.teams.length}
        note={t('tlumach.menu.peopleNote')}
        action={t('tlumach.setup.done')}
        onAction={seatNow}
        onNoNames={() => {
          playWithoutNames();
          setMenu(null);
        }}
        onClose={seatNow}
      />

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
