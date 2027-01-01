/**
 * The game on one phone: the secret deal, then night, morning, day and vote until somebody has won
 * (docs/concepts/06-mafia.md, docs/concepts/12-redesign.md). This file is the frame: which screen, the
 * ⋯ menu, and the private screens that lie over the game.
 */
import { useEffect, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { Button, Dialog, IconButton, Screen, Sheet, toast } from '../../../../core/ui/components';
import { NextButton } from '../../../../core/ui/deal';
import { useWakeLock } from '../../../../core/ui/device';
import { resetTo, route } from '../../../../core/ui/nav';
import { t } from '../../../../core/i18n';
import type { MafiaGame } from '../../logic/engine';
import { finishNow } from '../../logic/engine';
import { begin, goOn, leaveGame } from '../../logic/story';
import { endGame, game, isOver, SetupError, startGame, undo, undoStack } from '../../state/store';
import { Town } from '../../town';
import { stopVoice } from '../../voice';
import { useNightfall } from '../nightfall';
import { PlayersSheet } from '../Setup';
import { Rechecks } from './Card';
import { DayView, Morning, step } from './Day';
import { canRecheck, Deal, MyRole, TakeOver } from './Deal';
import { End } from './End';
import { Night } from './Night';
import { PickGrid } from './Picks';
import { HostTable } from './Table';
import { nightOnAir } from './timeline';
import { Vote } from './Vote';
import { FeedbackItem } from '../../../../core/ui/feedback';

const menuOpen = signal(false);

/** Installed at boot. Back pauses a narrated night; anywhere else in a game it opens the ⋯ menu. */
export function mafiaBackGuard(): boolean {
  const g = game.value;
  if (route.value.name !== 'mafia/game' || !g || isOver(g)) return true;
  if (nightOnAir.pause) {
    nightOnAir.pause();
    return false;
  }
  document.documentElement.classList.remove('role-open');
  // Also cancels a press still inside the reveal delay, so a card cannot open under the menu.
  window.dispatchEvent(new Event('blur'));
  menuOpen.value = true;
  return false;
}

export function GameScreen() {
  const g = game.value;
  const [over, setOver] = useState<null | 'role' | 'takeover'>(null);
  const [table, setTable] = useState<false | 'ask' | 'show'>(false);
  useWakeLock(!!g && !isOver(g));
  useNightfall(g?.phase === 'night');
  useEffect(
    () => () => {
      menuOpen.value = false;
      stopVoice();
    },
    [],
  );

  if (!g) {
    return (
      <Screen name="game" game="mafia" stage>
        <div class="play">
          <div class="band" />
          <h1 class="big">{t('mafia.game.ended')}</h1>
          <div class="dock">
            <Button kind="primary" size="lg" block onClick={() => resetTo({ name: 'mafia/home' })}>
              {t('mafia.game.toHome')}
            </Button>
          </div>
        </div>
      </Screen>
    );
  }

  const openMenu = () => (menuOpen.value = true);
  const hostNight = g.host === 'host' && g.phase === 'night';
  const tools = (
    <>
      {undoStack.value.length > 0 && <IconButton icon="undo" label={t('mafia.game.undo')} onClick={undo} />}
      {hostNight && (
        <button type="button" class="chip" onClick={() => setTable('ask')}>
          {t('mafia.game.table.open')}
        </button>
      )}
      <IconButton icon="more" label={t('mafia.game.menu')} class="icon-btn--menu" onClick={openMenu} />
    </>
  );
  const done = isOver(g);
  return (
    <Screen name="game" game="mafia" stage bright={done}>
      {g.phase === 'deal' && <Deal g={g} key={`${g.id}-${g.dealIdx}`} onMenu={openMenu} />}
      {g.phase === 'handoff' && <Handoff g={g} onMenu={openMenu} />}
      {g.phase === 'night' && <Night g={g} key={`${g.id}-night-${g.night}`} tools={tools} />}
      {(g.phase === 'morning' || (g.phase === 'end' && !done)) && <Morning g={g} key={`${g.id}-${g.report}-${g.night}`} tools={tools} />}
      {g.phase === 'day' && <DayView g={g} key={`${g.id}-day-${g.night}`} tools={tools} />}
      {g.phase === 'vote' && g.vote && <Vote g={g} tools={tools} />}
      {done && <End g={g} />}

      {over === 'role' && canRecheck(g) && <MyRole g={g} onClose={() => setOver(null)} />}
      {over === 'takeover' && (
        <TakeOver
          g={g}
          onClose={() => setOver(null)}
          onTaken={() => {
            setOver(null);
            setTable('show');
          }}
        />
      )}
      <HostTable g={g} open={g.host === 'host' ? table : false} onOpen={setTable} />
      <Menu g={g} onRole={() => setOver('role')} onTakeOver={() => setOver('takeover')} onTable={() => setTable('ask')} />
    </Screen>
  );
}

/* ─────────────────────────── The ⋯ menu ─────────────────────────── */

type Ask = null | 'left' | 'redeal' | 'people' | 'quit';

function Menu({ g, onRole, onTakeOver, onTable }: { g: MafiaGame; onRole: () => void; onTakeOver: () => void; onTable: () => void }) {
  const [ask, setAsk] = useState<Ask>(null);
  const close = () => (menuOpen.value = false);
  const go = (f: () => void) => () => {
    close();
    f();
  };
  const dealt = g.phase !== 'deal' && g.phase !== 'handoff';
  const someoneOut = g.players.some((p) => !p.alive);
  const redeal = () => {
    setAsk(null);
    try {
      startGame();
      toast(t('mafia.game.more.redealt'));
    } catch (e) {
      toast(e instanceof SetupError ? e.message : t('mafia.game.more.redealFailed'));
    }
  };
  return (
    <>
      <Sheet
        open={menuOpen.value}
        onClose={close}
        title={t('mafia.game.more.title')}
        footer={
          <Button kind="primary" block onClick={close}>
            {t('mafia.game.more.go')}
          </Button>
        }
      >
        <div class="menu-list">
          {canRecheck(g) && <Button block onClick={go(onRole)}>{t('mafia.game.more.myRole')}</Button>}
          {dealt && g.phase !== 'end' && <Button block onClick={go(() => setAsk('left'))}>{t('mafia.game.more.left')}</Button>}
          {dealt && g.host === 'host' && <Button block onClick={go(onTable)}>{t('mafia.game.more.table')}</Button>}
          {dealt && g.host === 'phone' && someoneOut && g.phase !== 'end' && <Button block onClick={go(onTakeOver)}>{t('mafia.game.more.takeover')}</Button>}
          <Button block onClick={go(() => setAsk('redeal'))}>{t('mafia.game.more.redeal')}</Button>
          <Button block onClick={go(() => setAsk('people'))}>{t('mafia.game.more.people')}</Button>
          <FeedbackItem game="mafia" onClose={close} />
          <Button block onClick={go(() => resetTo({ name: 'mafia/home' }))}>{t('mafia.game.more.pause')}</Button>
          <Button block onClick={go(() => setAsk('quit'))}>{t('mafia.game.more.quit')}</Button>
        </div>
      </Sheet>
      <SomebodyLeft g={g} open={ask === 'left'} onClose={() => setAsk(null)} />
      {/* A new deal with other people starts from the same sheet; closing it changes nothing in this game. */}
      <PlayersSheet open={ask === 'people'} onClose={() => setAsk(null)} action={{ label: t('mafia.game.more.redeal'), onClick: redeal }} />
      <Dialog
        open={ask === 'redeal'}
        title={t('mafia.game.more.redealTitle')}
        onClose={() => setAsk(null)}
        actions={[
          { label: t('mafia.game.more.redeal'), kind: 'danger', onClick: redeal },
          { label: t('mafia.game.more.no'), kind: 'secondary', onClick: () => setAsk(null) },
        ]}
      >
        <p>{t('mafia.game.more.redealBody')}</p>
      </Dialog>
      <Dialog
        open={ask === 'quit'}
        title={t('mafia.game.more.quitTitle')}
        onClose={() => setAsk(null)}
        actions={[
          {
            label: t(dealt ? 'mafia.game.more.quitYes' : 'mafia.game.more.quit'),
            kind: dealt ? 'primary' : 'danger',
            onClick: () => {
              setAsk(null);
              if (dealt) return step(g.phase === 'end' ? goOn : finishNow);
              endGame();
              resetTo({ name: 'mafia/home' });
            },
          },
          { label: t('mafia.game.more.no'), kind: 'secondary', onClick: () => setAsk(null) },
        ]}
      >
        {g.phase !== 'end' && <p>{t(dealt ? 'mafia.game.more.quitBody' : 'mafia.game.more.quitDeal')}</p>}
      </Dialog>
    </>
  );
}

/** «Гравець пішов»: who, are you sure, and in an open game the role, as with everybody who is out. */
function SomebodyLeft({ g, open, onClose }: { g: MafiaGame; open: boolean; onClose: () => void }) {
  const [who, setWho] = useState<number | null>(null);
  const [gone, setGone] = useState<{ name: string; role: string }[] | null>(null);
  const name = who === null ? '' : (g.players[who]?.name ?? '');
  const leave = () => {
    if (who === null) return;
    const before = g.players;
    step((x) => leaveGame(x, who));
    const after = game.value;
    const left = after ? after.players.flatMap((p, i) => (before[i]!.alive && !p.alive ? [{ name: p.name, role: t(`mafia.roles.${p.role}.name`) }] : [])) : [];
    setWho(null);
    onClose();
    if (after && !after.rules.closed && after.phase !== 'end') setGone(left);
  };
  return (
    <>
      <Sheet open={open && who === null} onClose={onClose} title={t('mafia.game.left.who')}>
        <PickGrid g={g} sel={[]} label={t('mafia.game.left.who')} onPick={setWho} />
      </Sheet>
      <Dialog
        open={open && who !== null}
        title={t('mafia.game.left.ask', { name })}
        onClose={() => setWho(null)}
        actions={[
          { label: t('mafia.game.left.yes'), kind: 'danger', onClick: leave },
          { label: t('mafia.game.more.no'), kind: 'secondary', onClick: () => setWho(null) },
        ]}
      >
        <p>{t(g.rules.closed ? 'mafia.game.left.bodyClosed' : 'mafia.game.left.body')}</p>
      </Dialog>
      <Dialog
        open={gone !== null}
        title={gone && gone.length > 1 ? t('mafia.game.left.goneMany', { names: gone.map((p) => p.name).join(', ') }) : t('mafia.game.left.gone', { name: gone?.[0]?.name ?? '' })}
        onClose={() => setGone(null)}
        actions={[{ label: t('mafia.game.left.ok'), kind: 'primary', onClick: () => setGone(null) }]}
      >
        <p class="mg-left__role">{gone?.map((p) => p.role).join(', ')}</p>
      </Dialog>
    </>
  );
}

/* ─────────────────────────── Hand-off to the host ─────────────────────────── */

function Handoff({ g, onMenu }: { g: MafiaGame; onMenu: () => void }) {
  return (
    <div class="play mg-handoff">
      <div class="band">
        <span class="band__meta" />
        <IconButton icon="more" label={t('mafia.game.menu')} class="icon-btn--menu band__end" onClick={onMenu} />
      </div>
      <h1 class="big">{t('mafia.game.handoff.title')}</h1>
      <p class="lead">{t('mafia.game.handoff.lead')}</p>
      <Rechecks g={g} />
      <Town lit={g.players.map(() => true)} />
      <div class="dock">
        <NextButton onTap={() => step(begin)}>{t('mafia.game.handoff.start')}</NextButton>
      </div>
    </div>
  );
}
