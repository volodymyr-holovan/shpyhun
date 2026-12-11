/**
 * «Бункер» on one phone (route bunker/game, secret as a whole): the shell around the phases, the ⋯
 * menu («Пропустити хід», «Гравець пішов», «Завершити зараз», «Вийти в меню»), the back guard,
 * the board and the public re-check (docs/concepts/09-bunker.md §2).
 */
import { useEffect, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { Button, Dialog, Screen, Sheet } from '../../../../core/ui/components';
import { useWakeLock } from '../../../../core/ui/device';
import { pushLayer, resetTo, route } from '../../../../core/ui/nav';
import { t } from '../../../../core/i18n';
import { finaleSteps, finishNow } from '../../logic/engine';
import { playerLeft, turnNext } from '../../logic/offline';
import { act, actGame, hidePrivate, lastOut, loadBuiltins, play, tick } from '../../state/store';
import { Deal, Recheck, Turn } from './Secret';
import { BoardSheet, Briefing, Pager, RoundStart, WhoSheet, Word } from './Table';
import { Excluded, Tie, Vote } from './Vote';
import { Finale } from './Finale';
import { who } from './parts';

/** Set by the back guard; the game screen shows the leave dialog from it. */
const leaveAsk = signal(false);
/** The public re-check in progress (a full-screen layer over the public screen). */
const checking = signal<number | null>(null);

/** Installed through the GameDefinition: back during a game asks first (the game stays resumable). */
export function bunkerBackGuard(): boolean {
  const s = play.value;
  if (route.value.name !== 'bunker/game' || !s || s.game.phase === 'finale') return true;
  document.documentElement.classList.remove('role-open');
  // Also cancels a tap in progress on a pad, so nothing opens under the dialog.
  window.dispatchEvent(new Event('blur'));
  leaveAsk.value = true;
  return false;
}

type Menu = null | 'menu' | 'leave' | 'skip' | 'finish';

export function GameScreen() {
  const s = play.value;
  const [menu, setMenu] = useState<Menu>(null);
  const [skipMenu, setSkipMenu] = useState(false);
  const [leaving, setLeaving] = useState<number | null>(null);
  const [board, setBoard] = useState(false);
  const [mine, setMine] = useState(false);
  useWakeLock(!!s && s.game.phase !== 'finale');
  useEffect(() => {
    void loadBuiltins(); // «Ще гра» deals again from the same modules
    tick();
    return () => {
      leaveAsk.value = false;
      checking.value = null;
      hidePrivate();
    };
  }, []);
  // Every step is a new screen: start it at the top (a phone rotated mid-game may have scrolled).
  const stepKey = s ? `${s.game.phase}-${s.game.round}-${s.game.turn}-${s.dealIdx}-${s.turnView}-${s.game.finale?.step ?? -1}` : '';
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [stepKey]);
  // The re-check is a layer: back closes it first.
  const seat = checking.value;
  useEffect(() => {
    if (seat === null) return;
    return pushLayer(() => {
      if (checking.value === null) return false;
      document.documentElement.classList.remove('role-open');
      checking.value = null;
      return true;
    });
  }, [seat !== null]);

  if (!s) {
    return (
      <Screen name="bunker-game" game="bunker" dark>
        <div class="bk-screen bk-screen--center">
          <p class="bk-lead">{t('bunker.leave.ended')}</p>
          <Button kind="primary" size="lg" block onClick={() => resetTo({ name: 'bunker/home' })}>
            {t('bunker.leave.toHome')}
          </Button>
        </div>
      </Screen>
    );
  }

  const g = s.game;
  const openMenu = (skip = false) => {
    setSkipMenu(skip);
    setMenu('menu');
  };
  const onBoard = () => setBoard(true);
  const onMine = () => setMine(true);
  const exit = () => {
    leaveAsk.value = false;
    setMenu(null);
    resetTo({ name: 'bunker/home' });
  };
  const canLeave = g.phase !== 'briefing' && g.phase !== 'deal' && g.phase !== 'finale';

  let view;
  if (seat !== null) view = <Recheck s={s} seat={seat} onDone={() => (checking.value = null)} key={`check-${seat}`} />;
  else if (lastOut.value !== null && g.phase === 'finale') view = <Excluded s={s} onMenu={openMenu} finale />;
  else
    switch (g.phase) {
      case 'briefing':
        view = <Briefing s={s} onMenu={openMenu} />;
        break;
      case 'deal':
        view = <Deal s={s} onMenu={openMenu} key={`deal-${s.dealIdx}`} />;
        break;
      case 'roundStart':
        view = <RoundStart s={s} onMenu={openMenu} onBoard={onBoard} onMine={onMine} key={`round-${g.round}`} />;
        break;
      case 'turn':
        view = <Turn s={s} onMenu={openMenu} onBoard={onBoard} />;
        break;
      case 'discussion':
        view = <Pager s={s} onMenu={openMenu} onBoard={onBoard} onMine={onMine} key={`pager-${g.round}`} />;
        break;
      case 'word':
        view = <Word s={s} onMenu={openMenu} />;
        break;
      case 'vote':
        view = <Vote s={s} onMenu={openMenu} key={`vote-${g.round}-${g.vote!.k}-${g.vote!.cand.join('.')}-${g.out.filter(Boolean).length}`} />;
        break;
      case 'tie':
        view = <Tie s={s} onMenu={openMenu} key={`tie-${g.vote!.k}-${(g.vote!.tie ?? []).join('.')}`} />;
        break;
      case 'excluded':
        view = <Excluded s={s} onMenu={openMenu} />;
        break;
      case 'finale':
        view = <Finale s={s} onBoard={onBoard} />;
        break;
    }

  // Who can leave: everyone who has not left yet (someone out by a vote only stops voting).
  const leavable = g.out.flatMap((o, i) => (o?.why === 'left' ? [] : [i]));

  return (
    <Screen name="bunker-game" game="bunker" dark>
      {view}

      <Sheet open={menu === 'menu'} onClose={() => setMenu(null)} title={t('bunker.round.menu')}>
        <div class="bk-menu">
          {skipMenu && g.phase === 'turn' && (
            <button type="button" class="bk-menu__item" onClick={() => setMenu('skip')}>
              {t('bunker.turn.skip')}
            </button>
          )}
          {canLeave && (
            <button type="button" class="bk-menu__item" onClick={() => setMenu('leave')}>
              {t('bunker.leave.left')}
            </button>
          )}
          {canLeave && (
            <button type="button" class="bk-menu__item" onClick={() => setMenu('finish')}>
              {t('bunker.leave.finish')}
            </button>
          )}
          <button type="button" class="bk-menu__item" onClick={exit}>
            {t('bunker.leave.exit')}
          </button>
        </div>
      </Sheet>

      <Sheet open={menu === 'leave'} onClose={() => setMenu(null)} title={t('bunker.leave.leftPick')}>
        <div class="bk-whogrid">
          {leavable.map((i) => (
            <button
              type="button"
              class="bk-who"
              key={i}
              onClick={() => {
                setMenu(null);
                setLeaving(i);
              }}
            >
              {who(s, i)}
            </button>
          ))}
        </div>
      </Sheet>

      <Dialog
        open={leaving !== null}
        title={leaving !== null ? t('bunker.leave.leftConfirm', { who: who(s, leaving) }) : ''}
        onClose={() => setLeaving(null)}
        actions={[
          { label: t('bunker.leave.leftNo'), kind: 'secondary', onClick: () => setLeaving(null) },
          {
            label: t('bunker.leave.leftYes'),
            kind: 'primary',
            onClick: () => {
              const seatOut = leaving;
              setLeaving(null);
              if (seatOut !== null) act((x) => playerLeft(x, seatOut));
            },
          },
        ]}
      >
        <p>{t('bunker.leave.leftBody')}</p>
      </Dialog>

      <Dialog
        open={menu === 'skip'}
        title={t('bunker.turn.skipTitle')}
        onClose={() => setMenu(null)}
        actions={[
          { label: t('bunker.turn.skipNo'), kind: 'secondary', onClick: () => setMenu(null) },
          {
            label: t('bunker.turn.skipYes'),
            kind: 'primary',
            onClick: () => {
              setMenu(null);
              act(turnNext);
            },
          },
        ]}
      >
        <p>{t('bunker.turn.skipBody')}</p>
      </Dialog>

      <Dialog
        open={menu === 'finish'}
        title={t('bunker.leave.finishTitle')}
        onClose={() => setMenu(null)}
        actions={[
          { label: t('bunker.leave.finishNo'), kind: 'secondary', onClick: () => setMenu(null) },
          {
            label: t('bunker.leave.finishYes'),
            kind: 'primary',
            onClick: () => {
              setMenu(null);
              actGame(finishNow);
            },
          },
        ]}
      >
        <p>{t('bunker.leave.finishBody')}</p>
      </Dialog>

      <Dialog
        open={leaveAsk.value}
        title={t('bunker.leave.backTitle')}
        onClose={() => (leaveAsk.value = false)}
        actions={[
          { label: t('bunker.leave.backStay'), kind: 'primary', onClick: () => (leaveAsk.value = false) },
          { label: t('bunker.leave.backLeave'), kind: 'secondary', onClick: exit },
        ]}
      >
        <p>{t('bunker.leave.backBody')}</p>
      </Dialog>

      <BoardSheet s={s} open={board} onClose={() => setBoard(false)} allOpen={g.phase === 'finale' && !!g.finale && g.finale.step >= finaleSteps(g) - 1} />
      <WhoSheet
        s={s}
        open={mine}
        onClose={() => setMine(false)}
        onPick={(i) => {
          setMine(false);
          checking.value = i;
        }}
      />
    </Screen>
  );
}

/** «Завершена» means the finale is reached: the menu poster stops marking it. */
export const hasUnfinished = (): boolean => {
  const s = play.value;
  return !!s && s.game.phase !== 'finale';
};

