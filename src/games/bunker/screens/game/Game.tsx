/**
 * «Бункер» on one phone (route bunker/game, secret as a whole): the shell around the phases, the ⋯
 * menu, the back guard, the board and the public re-check (docs/concepts/09-bunker.md §2).
 */
import { useEffect, useLayoutEffect, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { Button, Dialog, Screen, Sheet, toast } from '../../../../core/ui/components';
import { NextButton } from '../../../../core/ui/deal';
import { PeopleSheet } from '../../../../core/ui/people';
import { useWakeLock } from '../../../../core/ui/device';
import { pushLayer, resetTo, route } from '../../../../core/ui/nav';
import { t } from '../../../../core/i18n';
import { finishNow } from '../../logic/engine';
import { MIN_PLAYERS } from '../../logic/rules';
import { playerLeft, turnNext } from '../../logic/offline';
import { act, actGame, endGame, hidePrivate, loadBuiltins, newGame, play, SetupError } from '../../state/store';
import { usePeople } from '../Setup';
import { Deal, Recheck, Turn } from './Secret';
import { BoardSheet, Briefing, RoundStart, SeatPicks, Talk, WhoSheet } from './Table';
import { Excluded, leaveVote, Tie, Vote } from './Vote';
import { Finale, finaleDone } from './Finale';
import { Band, called } from './parts';
import { FeedbackItem } from '../../../../core/ui/feedback';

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

type Menu = null | 'menu' | 'left' | 'skip' | 'finish' | 'redeal' | 'people';

export function GameScreen() {
  const s = play.value;
  const people = usePeople();
  const [menu, setMenu] = useState<Menu>(null);
  const [skipMenu, setSkipMenu] = useState(false);
  const [leaving, setLeaving] = useState<number | null>(null);
  const [board, setBoard] = useState(false);
  const [mine, setMine] = useState(false);
  useWakeLock(!!s && s.game.phase !== 'finale');
  useEffect(() => {
    void loadBuiltins(); // «Ще гра» deals again from the same sets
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
  useLayoutEffect(() => {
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
      <Screen name="bunker-game" game="bunker" stage>
        <div class="play">
          <Band />
          <div class="bk-name">
            <h1 class="big">{t('bunker.leave.ended')}</h1>
          </div>
          <div class="dock">
            <NextButton onTap={() => resetTo({ name: 'bunker/home' })}>{t('bunker.leave.toHome')}</NextButton>
          </div>
        </div>
      </Screen>
    );
  }

  const g = s.game;
  const done = finaleDone(g);
  const close = () => setMenu(null);
  const openMenu = (skip = false) => {
    setSkipMenu(skip);
    setMenu('menu');
  };
  const onBoard = () => setBoard(true);
  const onMine = () => setMine(true);
  /** The game waits on the start screen. */
  const exit = () => {
    leaveAsk.value = false;
    close();
    resetTo({ name: 'bunker/home' });
  };
  const deal = (said?: string) => {
    leaveAsk.value = false;
    close();
    try {
      newGame();
      if (said) toast(said);
    } catch (e) {
      toast(e instanceof SetupError ? e.message : t('bunker.setup.dealFailed'));
      if (people.count < MIN_PLAYERS) setMenu('people');
    }
  };
  const redeal = () => deal(t('bunker.leave.redealt'));
  const inRounds = g.phase !== 'briefing' && g.phase !== 'deal' && g.phase !== 'finale';
  const voting = g.phase === 'vote' || (g.phase === 'tie' && g.vote?.lot === null);

  let view;
  if (seat !== null) view = <Recheck s={s} seat={seat} onDone={() => (checking.value = null)} key={`check-${seat}`} />;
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
        view = <Talk s={s} onMenu={openMenu} onBoard={onBoard} onMine={onMine} key={`talk-${g.round}`} />;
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
        view = <Finale s={s} onBoard={onBoard} onPeople={() => setMenu('people')} onAgain={() => deal()} onHome={() => (endGame(), resetTo({ name: 'bunker/home' }))} />;
        break;
    }

  // Who can leave: everyone who has not left yet (someone out by a vote only stops voting).
  const leavable = g.out.flatMap((o, i) => (o?.why === 'left' ? [] : [i]));

  return (
    <Screen name="bunker-game" game="bunker" stage bright={done}>
      {view}

      <Sheet open={menu === 'menu'} onClose={close} title={t('bunker.round.menu')}>
        <div class="menu-list">
          {skipMenu && g.phase === 'turn' && (
            <Button block onClick={() => setMenu('skip')}>
              {t('bunker.turn.skip')}
            </Button>
          )}
          {voting && (
            <Button block onClick={() => (close(), leaveVote())}>
              {t('bunker.vote.back')}
            </Button>
          )}
          {inRounds && (
            <Button block onClick={() => setMenu('left')}>
              {t('bunker.leave.left')}
            </Button>
          )}
          {inRounds && (
            <Button block onClick={() => setMenu('finish')}>
              {t('bunker.leave.finish')}
            </Button>
          )}
          <Button block onClick={() => (g.phase === 'briefing' ? redeal() : setMenu('redeal'))}>
            {t('bunker.leave.redeal')}
          </Button>
          <Button block onClick={() => setMenu('people')}>
            {t('bunker.leave.people')}
          </Button>
          <FeedbackItem game="bunker" onClose={close} />
          <Button block onClick={exit}>
            {t('bunker.leave.exit')}
          </Button>
        </div>
      </Sheet>

      <Sheet open={menu === 'left'} onClose={close} title={t('bunker.leave.leftPick')}>
        <SeatPicks
          s={s}
          seats={leavable}
          onPick={(i) => {
            close();
            setLeaving(i);
          }}
        />
      </Sheet>

      <Dialog
        open={leaving !== null}
        title={leaving !== null ? t('bunker.leave.leftConfirm', { who: called(s, leaving) }) : ''}
        onClose={() => setLeaving(null)}
        actions={[
          {
            label: t('bunker.leave.leftYes'),
            kind: 'primary',
            onClick: () => {
              const seatOut = leaving;
              setLeaving(null);
              if (seatOut !== null) act((x) => playerLeft(x, seatOut));
            },
          },
          { label: t('core.common.cancel'), kind: 'secondary', onClick: () => setLeaving(null) },
        ]}
      >
        <p>{t('bunker.leave.leftBody')}</p>
      </Dialog>

      <Dialog
        open={menu === 'skip'}
        title={t('bunker.turn.skipTitle')}
        onClose={close}
        actions={[
          {
            label: t('bunker.turn.skip'),
            kind: 'primary',
            onClick: () => {
              close();
              act(turnNext);
            },
          },
          { label: t('core.common.cancel'), kind: 'secondary', onClick: close },
        ]}
      >
        <p>{t('bunker.turn.skipBody')}</p>
      </Dialog>

      <Dialog
        open={menu === 'finish'}
        title={t('bunker.leave.finishTitle')}
        onClose={close}
        actions={[
          {
            label: t('bunker.leave.finishYes'),
            kind: 'primary',
            onClick: () => {
              close();
              actGame(finishNow);
            },
          },
          { label: t('core.common.cancel'), kind: 'secondary', onClick: close },
        ]}
      >
        <p>{t('bunker.leave.finishBody')}</p>
      </Dialog>

      <Dialog
        open={menu === 'redeal'}
        title={t('bunker.leave.redealTitle')}
        onClose={close}
        actions={[
          { label: t('bunker.leave.redeal'), kind: 'primary', onClick: redeal },
          { label: t('core.common.cancel'), kind: 'secondary', onClick: close },
        ]}
      >
        <p>{t('bunker.leave.redealBody')}</p>
      </Dialog>

      <Dialog
        open={leaveAsk.value}
        title={t('bunker.leave.title')}
        onClose={() => (leaveAsk.value = false)}
        actions={[
          { label: t('bunker.leave.stay'), kind: 'primary', onClick: () => (leaveAsk.value = false) },
          {
            label: t('bunker.leave.people'),
            kind: 'secondary',
            onClick: () => {
              leaveAsk.value = false;
              setMenu('people');
            },
          },
          { label: t('bunker.leave.exit'), kind: 'secondary', onClick: exit },
        ]}
      >
        <p>{t('bunker.leave.body')}</p>
      </Dialog>

      {/* In the middle of a game a new deal follows the change; after it, «Ще гра» does. */}
      <PeopleSheet {...people} open={menu === 'people'} onClose={close} action={done ? undefined : { label: t('bunker.leave.redeal'), onClick: redeal }} />
      <BoardSheet s={s} open={board} onClose={() => setBoard(false)} allOpen={done} />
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

