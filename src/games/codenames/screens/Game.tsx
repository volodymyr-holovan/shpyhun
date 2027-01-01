/**
 * «Codenames» on one phone (route codenames/game): a captain looks at the key under a cover and passes the
 * phone to the team; the team opens words; the phone goes to the other captain.
 */
import { useEffect, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { Button, Dialog, IconButton, Screen, Sheet } from '../../../core/ui/components';
import { GuardedButton, HANDOVER_GUARD_MS, PassButton } from '../../../core/ui/deal';
import { coverUp, CoverTurn, EndedPage, TableBand, type Opened } from '../../../core/ui/turn';
import { haptic, useWakeLock } from '../../../core/ui/device';
import { navigate, resetTo, route } from '../../../core/ui/nav';
import { t, tn } from '../../../core/i18n';
import { HareCut } from '../drawings';
import { clue, finish, left, mayFinish, mayStop, open, passOn, turnOf } from '../logic/game';
import type { Game } from '../logic/persist';
import { again, game, kit, startClock, startGame, step } from '../state/store';
import { courseOf } from './course';
import { Board, CountStepper, EndPage, feel, OpenDock, SayLine, sayOf, Score, sided, triesText, TurnClock } from './Pages';
import { FeedbackCorner, FeedbackItem } from '../../../core/ui/feedback';

/* ─────────────────────────── Shell ─────────────────────────── */

type Layer = null | 'menu' | 'fresh';
/** Opened by ⋯ and by «back» (the guard below is installed before the screen is). */
const layer = signal<Layer>(null);
/** The captain looks at the key once more in the middle of the team's turn. */
const peek = signal(false);

export function codenamesBackGuard(): boolean {
  const g = game.value;
  if (route.value.name !== 'codenames/game' || !g || g.phase === 'end') return true;
  openMenu();
  return false;
}
const openMenu = () => {
  coverUp();
  layer.value = 'menu';
};
const close = () => (layer.value = null);
const home = () => resetTo({ name: 'codenames/home' });

export function GameScreen() {
  const g = game.value;
  useWakeLock(!!g && g.phase !== 'end');
  useEffect(
    () => () => {
      close();
      peek.value = false;
      // A game everybody has seen the end of is not kept: the start screen offers a new one.
      if (game.value?.phase === 'end') kit.end();
    },
    [],
  );
  if (!g) {
    return (
      <Screen name="codenames-game" game="codenames" stage>
        <EndedPage onHome={home} />
      </Screen>
    );
  }
  const looks = peek.value && g.phase === 'board';
  const secret = g.phase === 'key' || looks;
  return (
    <Screen name="codenames-game" game="codenames" stage bright={!secret} class="screen--fixed screen--cn">
      {g.phase === 'key' && <Captain g={g} key={`${g.id}-${turnOf(g)}`} />}
      {looks && <Peek g={g} />}
      {(g.phase === 'board' || g.phase === 'done') && !looks && <Table g={g} key={`${g.id}-${turnOf(g)}`} />}
      {g.phase === 'end' && <End g={g} />}
      <Menu g={g} />
    </Screen>
  );
}

function Menu({ g }: { g: Game }) {
  return (
    <>
      <Sheet open={layer.value === 'menu'} onClose={close} title={t('codenames.menu.title')}>
        <div class="menu-list">
          {g.phase === 'board' && !peek.value && (
            <Button
              block
              onClick={() => {
                close();
                peek.value = true;
              }}
            >
              {t('codenames.menu.peek')}
            </Button>
          )}
          {mayFinish(g) && (
            <Button
              block
              onClick={() => {
                close();
                peek.value = false;
                step(finish);
              }}
            >
              {t('core.course.finish')}
            </Button>
          )}
          <Button block onClick={() => (layer.value = 'fresh')}>
            {t('codenames.menu.fresh')}
          </Button>
          <FeedbackItem game="codenames" onClose={close} />
          <Button block onClick={home}>
            {t('core.deal.exit')}
          </Button>
        </div>
      </Sheet>
      <Dialog
        open={layer.value === 'fresh'}
        title={t('codenames.menu.freshTitle')}
        onClose={close}
        actions={[
          {
            label: t('codenames.menu.fresh'),
            kind: 'primary',
            onClick: () => {
              close();
              peek.value = false;
              startGame();
            },
          },
          { label: t('core.common.cancel'), kind: 'secondary', onClick: close },
        ]}
      >
        <p>{t('codenames.menu.freshBody')}</p>
      </Dialog>
    </>
  );
}

const ScoreOf = ({ g }: { g: Game }) => <Score left={[left(g, 0), left(g, 1)]} turn={g.turn} tries={triesText(g)} />;
const leftOf = (g: Game) => () => (g.since ? g.time * 1000 - (Date.now() - g.since) : g.time * 1000);
/** `still`: the key is open under it. */
const Band = ({ g, text, still }: { g: Game; text?: string; still?: boolean }) => (
  <TableBand text={text} course={courseOf(g, () => step(finish))} still={still} onMenu={openMenu}>
    {g.time > 0 && g.phase !== 'done' && <TurnClock key={g.phase} leftMs={leftOf(g)} running={g.since > 0} />}
  </TableBand>
);

/* ─────────────────────────── The captain ─────────────────────────── */

function Captain({ g }: { g: Game }) {
  const most = left(g, g.turn);
  const [count, setCount] = useState(Math.min(2, most));
  const [opened, setOpened] = useState(false);
  const sub = count ? tn('codenames.key.sub', count) : t('codenames.key.subZero');
  return (
    <CoverTurn
      band={<Band g={g} />}
      above={<ScoreOf g={g} />}
      name={sided('cover', g.turn)}
      hint={t('codenames.cover.hint')}
      art={<HareCut side={g.turn} />}
      word={t(opened ? 'codenames.cover.again' : 'codenames.cover.open')}
      onOpen={() => {
        setOpened(true);
        startClock();
      }}
    >
      {({ armAt, hide }: Opened) => (
        <div class="play cn cn--key">
          <Band g={g} text={sided('cover', g.turn)} still />
          <ScoreOf g={g} />
          <SayLine>{t('codenames.key.say')}</SayLine>
          <Board cards={g.cards} mode="key" />
          <div class="dock">
            <CountStepper count={count} max={most} onCount={setCount} />
            <PassButton
              armAt={armAt}
              word={t('codenames.key.pass')}
              sub={sub}
              aria={`${t('codenames.key.pass')}, ${sub}`}
              onPass={() => {
                hide(); // synchronous: the key goes before the next frame
                haptic(8);
                step((x) => clue(x, count));
              }}
            />
          </div>
        </div>
      )}
    </CoverTurn>
  );
}

function Peek({ g }: { g: Game }) {
  return (
    <CoverTurn
      band={<TableBand onMenu={openMenu} start={<IconButton icon="back" label={t('codenames.key.back')} class="band__start" onClick={() => (peek.value = false)} />} />}
      above={<ScoreOf g={g} />}
      name={sided('cover', g.turn)}
      hint={t('codenames.cover.hint')}
      art={<HareCut side={g.turn} />}
      word={t('codenames.cover.open')}
      onOpen={() => step((x) => ({ ...x, looks: (x.looks ?? 0) + 1 }))}
    >
      {({ armAt, hide }: Opened) => (
        <div class="play cn cn--key">
          <Band g={g} text={sided('cover', g.turn)} still />
          <ScoreOf g={g} />
          <SayLine>{sayOf(g)}</SayLine>
          <Board cards={g.cards} mode="key" />
          <div class="dock">
            <GuardedButton
              armAt={armAt}
              class="btn btn--primary btn--block"
              onTap={() => {
                hide();
                peek.value = false;
              }}
            >
              {t('codenames.key.back')}
            </GuardedButton>
          </div>
        </div>
      )}
    </CoverTurn>
  );
}

/* ─────────────────────────── The team ─────────────────────────── */

function Table({ g }: { g: Game }) {
  const [point, setPoint] = useState(-1);
  const [doneAt, setDoneAt] = useState(0);
  const word = g.cards[point];
  return (
    <div class="play cn">
      <Band g={g} />
      <ScoreOf g={g} />
      <SayLine>
        {sayOf(g)}
        {!!g.looks && <small>{t('codenames.board.looks', { n: g.looks })}</small>}
      </SayLine>
      <Board
        cards={g.cards}
        mode="table"
        point={point}
        last={g.last}
        onTap={
          g.phase === 'board'
            ? (i) => {
                haptic(6);
                setPoint(i === point ? -1 : i);
              }
            : undefined
        }
      />
      <div class="dock">
        {g.phase === 'board' ? (
          <OpenDock
            word={word?.text}
            mayStop={mayStop(g)}
            onOpen={() => {
              setPoint(-1);
              setDoneAt(performance.now());
              step((x) => open(x, point));
              feel(game.value!, g.turn);
            }}
            onStop={() => step(passOn)}
          />
        ) : (
          <GuardedButton armAt={doneAt + HANDOVER_GUARD_MS} class="btn btn--primary btn--block" onTap={() => step(passOn)}>
            {sided('next', g.turn === 0 ? 1 : 0)}
          </GuardedButton>
        )}
      </div>
    </div>
  );
}

function End({ g }: { g: Game }) {
  const [armAt] = useState(() => performance.now() + HANDOVER_GUARD_MS);
  return (
    <EndPage
      g={g}
      band={
        <TableBand
          start={
            <IconButton
              icon="back"
              label={t('core.deal.toHome')}
              class="band__start"
              onClick={() => {
                kit.end();
                home();
              }}
            />
          }
        >
          <FeedbackCorner game="codenames" />
        </TableBand>
      }
    >
      <div class="pair">
        <GuardedButton
          armAt={armAt}
          class="btn btn--secondary"
          onTap={() => {
            kit.end();
            home();
            navigate({ name: 'codenames/setup' });
          }}
        >
          {t('codenames.end.setup')}
        </GuardedButton>
        <GuardedButton armAt={armAt} class="btn btn--primary" onTap={again}>
          {t('codenames.end.again')}
        </GuardedButton>
      </div>
    </EndPage>
  );
}
