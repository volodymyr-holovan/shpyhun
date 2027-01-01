/**
 * «Зіпсований телефон» on one phone (route telephone/game): the phone goes round, everybody works under
 * their own cover, and then the table looks at the chain.
 */
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { Button, Dialog, FitText, IconButton, Screen, Sheet, toast } from '../../../core/ui/components';
import { GuardedButton, HANDOVER_GUARD_MS, NextButton, PASS_AFTER_RELEASE_MS, PASS_MIN_VIEW_MS, PassButton, RevealPad, useReveal } from '../../../core/ui/deal';
import { Course, roundOf, type CourseOf } from '../../../core/ui/course';
import { NameSheet } from '../../../core/ui/pass-round';
import { PeopleSheet } from '../../../core/ui/people';
import { RoleCardCover } from '../../../core/ui/role-card';
import { blip, endSignal, haptic, useWakeLock } from '../../../core/ui/device';
import { formatClock, useNow } from '../../../core/ui/clock';
import { justDrew } from '../../../core/ui/pen';
import { navigate, resetTo, route } from '../../../core/ui/nav';
import { cleanLine } from '../../../core/logic/text';
import { NAME_MAX } from '../../../core/state/roster';
import { t } from '../../../core/i18n';
import { ElephantCut } from '../drawings';
import { ChainRow } from '../chain-row';
import { finish, isLastTurn, lastLink, mayFinish, MIN_PLAYERS, nextKind, passOn, SAY_MAX, seatAt, seatNow, showAgain, showNext, swapTask, type Game } from '../logic/chain';
import { lists } from '../logic/tasks';
import { newTask } from '../logic/new-task';
import { draftOf, endGame, game, nameSeat, patchDraft, played, setup, step } from '../state/store';
import { DrawWork, SayWork } from './Work';
import { ShowEnd, ShowPage, type Shown } from './Show';
import { begin, usePeople } from './Setup';
import { FeedbackCorner, FeedbackItem } from '../../../core/ui/feedback';

/* ─────────────────────────── Shell ─────────────────────────── */

type Layer = null | 'menu' | 'redo' | 'people';
/** Opened by ⋯ and by «back» (the guard below is installed before the screen is). */
const layer = signal<Layer>(null);

export function telephoneBackGuard(): boolean {
  const g = game.value;
  if (route.value.name !== 'telephone/game' || !g || g.phase === 'end') return true;
  if (justDrew()) return false;
  openMenu();
  return false;
}

/** The cover comes back first: the work under it is a secret, and it is kept. */
const openMenu = () => {
  window.dispatchEvent(new Event('blur'));
  layer.value = 'menu';
};
const close = () => (layer.value = null);
const home = () => resetTo({ name: 'telephone/home' });
const setUp = () => {
  endGame();
  home();
  navigate({ name: 'telephone/setup' });
};

export function GameScreen() {
  const g = game.value;
  const people = usePeople();
  useWakeLock(!!g && g.phase !== 'end');
  useEffect(
    () => () => {
      close();
      // A chain that everybody has seen is not kept: the start screen offers a new one.
      if (game.value?.phase === 'end') endGame();
    },
    [],
  );
  useEffect(() => window.scrollTo(0, 0), [g?.phase]);

  if (!g) {
    return (
      <Screen name="telephone-game" game="telephone" stage>
        <div class="play">
          <div class="band" />
          <h1 class="big">{t('telephone.menu.ended')}</h1>
          <div class="dock">
            <Button kind="primary" block onClick={home}>
              {t('telephone.menu.toHome')}
            </Button>
          </div>
        </div>
      </Screen>
    );
  }

  const redo = () => {
    close();
    if (begin()) toast(t('telephone.menu.redone', { name: game.value!.players[seatNow(game.value!)]! }));
    else toast(t('telephone.setup.tooFew', { min: MIN_PLAYERS }));
  };

  return (
    <Screen name="telephone-game" game="telephone" stage bright={g.phase !== 'turn'} class="screen--telephone-page">
      {g.phase === 'turn' && <Turn g={g} key={`${g.id}-${g.step}`} />}
      {g.phase === 'table' && <Table g={g} />}
      {g.phase === 'show' && <ShowPage chain={shownOf(g)} shown={g.shown} band={<Band text="" />} onNext={() => step(showNext)} />}
      {g.phase === 'end' && <End g={g} />}
      <Menu g={g} />
      <Dialog
        open={layer.value === 'redo'}
        title={t('telephone.menu.redoTitle')}
        onClose={close}
        actions={[
          { label: t('telephone.menu.redo'), kind: 'primary', onClick: redo },
          { label: t('telephone.menu.cancel'), kind: 'secondary', onClick: close },
        ]}
      >
        <p>{t('telephone.menu.redoText')}</p>
      </Dialog>
      {/* From the ⋯ menu a new chain follows; at the end the change waits for «Ще раунд». */}
      <PeopleSheet {...people} open={layer.value === 'people'} onClose={close} action={g.phase === 'end' ? undefined : { label: t('telephone.menu.redo'), onClick: redo }} />
    </Screen>
  );
}

function Menu({ g }: { g: Game }) {
  const turn = g.phase === 'turn';
  const drawn = turn && nextKind(g.links) === 'draw' && draftOf(g).text !== '';
  return (
    <Sheet open={layer.value === 'menu'} onClose={close} title={t('telephone.menu.title')}>
      <div class="menu-list">
        {drawn && (
          <Button
            block
            onClick={() => {
              patchDraft(g, { text: '' });
              close();
            }}
          >
            {t('telephone.menu.startOver')}
          </Button>
        )}
        {turn && (
          <Button
            block
            onClick={() => {
              close();
              passTurn(g, null);
            }}
          >
            {t('telephone.menu.skip')}
          </Button>
        )}
        {mayFinish(g) && (
          <Button
            block
            onClick={() => {
              close();
              step(finish);
            }}
          >
            {t('telephone.menu.showNow')}
          </Button>
        )}
        <Button block onClick={() => (layer.value = 'redo')}>
          {t('telephone.menu.redo')}
        </Button>
        <Button block onClick={() => (layer.value = 'people')}>
          {t('telephone.menu.people')}
        </Button>
        <FeedbackItem game="telephone" onClose={close} />
        <Button block onClick={home}>
          {t('telephone.menu.exit')}
        </Button>
      </div>
    </Sheet>
  );
}

/** Who has had the phone, who has it and who is next; what each of them did is for the show. */
const courseOf = (g: Game): CourseOf => ({
  ...roundOf(g.players.map((_, k) => g.players[seatAt(g, k)]!), g.step),
  onFinish: mayFinish(g) ? () => step(finish) : undefined,
  finishLabel: t('telephone.menu.showNow'),
});

function Band({ text, course, children }: { text: ComponentChildren; course?: CourseOf; children?: ComponentChildren }) {
  return (
    <div class="band">
      {course ? (
        <Course of={course} said={text} />
      ) : (
        <span class="band__meta" dir="auto">
          {text}
        </span>
      )}
      {children}
      <IconButton icon="more" label={t('telephone.menu.title')} class="icon-btn--menu band__end" onClick={openMenu} />
    </div>
  );
}

/* ─────────────────────────── One turn ─────────────────────────── */

/** The work of this turn goes on; the first one uses the task up. */
function passTurn(g: Game, text: string | null): void {
  if (step((x) => (x.id === g.id && x.step === g.step ? passOn(x, text) : x)) && g.step === 0) played(lists.value, g.at);
}

function Turn({ g }: { g: Game }) {
  const seat = seatNow(g);
  const work = draftOf(g);
  const [guardUntil, setGuardUntil] = useState(() => performance.now() + HANDOVER_GUARD_MS);
  const [naming, setNaming] = useState(false);
  const r = useReveal({ persist: true, onShow: () => patchDraft(g, { opened: true }), disabledUntil: naming ? Infinity : guardUntil });
  const closeNaming = () => {
    setNaming(false);
    // The tap that closed the sheet must not open the work under it.
    setGuardUntil(performance.now() + HANDOVER_GUARD_MS);
  };

  if (r.shown) {
    return <Work g={g} armAt={Math.max(r.shownAt! + PASS_MIN_VIEW_MS, r.releasedAt! + PASS_AFTER_RELEASE_MS)} hide={r.hide} />;
  }
  return (
    <div class="play deal deal--cover">
      <Band text="" course={courseOf(g)} />
      <Chain g={g} />
      <div class="deal__stage">
        <RoleCardCover art={<ElephantCut />}>
          <div class="cover__name">
            <FitText text={g.players[seat]!} max={88} min={34} />
          </div>
          <p class="cover__hint">{t('core.deal.hintOthers')}</p>
          {!work.opened && !setup.value.useNames && (
            <button type="button" class="link cover__write" onClick={() => setNaming(true)}>
              {t('core.deal.writeName')}
            </button>
          )}
        </RoleCardCover>
      </div>
      <div class="deal__controls">
        <RevealPad pad={r.padProps} shown={false} pressing={r.pressing} word={t(work.opened ? 'telephone.cover.again' : 'telephone.cover.open')} />
      </div>
      <NameSheet
        open={naming}
        onClose={closeNaming}
        onSave={(text) => {
          const clean = cleanLine(text, NAME_MAX);
          if (clean) nameSeat(seat, clean);
          closeNaming();
        }}
      />
    </div>
  );
}

/** Ticks before the end of a turn. */
const TICKS = 3;

/** The time of this turn; it stands while the cover is closed. */
function useTurnClock(g: Game): { left: number | null; up: boolean } {
  const [from] = useState(() => ({ at: Date.now(), used: draftOf(g).used }));
  const total = g.sec * 1000;
  const spent = useRef(from.used);
  const over = spent.current >= total;
  const now = useNow(g.sec > 0 && !over, 200);
  if (!over) spent.current = from.used + Math.max(0, now - from.at);
  const left = Math.max(0, total - spent.current);
  const sec = Math.ceil(left / 1000);
  const last = useRef(sec);
  useEffect(() => {
    if (!g.sec || sec === last.current) return;
    last.current = sec;
    if (sec === 0) endSignal();
    else if (sec <= TICKS) blip('tick');
  }, [sec]);
  useEffect(
    () => () => {
      const x = game.peek();
      if (g.sec && x?.id === g.id && x.step === g.step) patchDraft(x, { used: spent.current });
    },
    [],
  );
  return { left: g.sec ? left : null, up: g.sec > 0 && left <= 0 };
}

function Work({ g, armAt, hide }: { g: Game; armAt: number; hide: () => void }) {
  const seat = seatNow(g);
  const { left, up } = useTurnClock(g);
  const { text } = draftOf(g);
  const kind = nextKind(g.links);
  const seen = lastLink(g.links)?.text ?? g.task;
  const ready = kind === 'draw' ? text : cleanLine(text, SAY_MAX);
  const last = isLastTurn(g);
  const next = last ? '' : g.players[seatAt(g, g.step + 1)]!;
  const pass = () => {
    hide(); // synchronous: the class goes before the next frame
    haptic(8);
    passTurn(g, ready || null);
  };
  const band = (
    <Band text={up ? t('telephone.turn.timeUp') : t('telephone.turn.count', { name: g.players[seat]!, n: g.step + 1, total: g.players.length })}>
      {left !== null && (
        <span class="tel-clock" role="timer">
          {formatClock(left)}
        </span>
      )}
    </Band>
  );
  const action = (
    <PassButton
      armAt={ready || up ? armAt : null}
      word={t(last ? 'telephone.turn.finish' : 'telephone.turn.pass')}
      sub={last ? t('telephone.turn.finishSub') : t('telephone.turn.passSub', { name: next })}
      aria={last ? `${t('telephone.turn.finish')} ${t('telephone.turn.finishSub')}` : t('telephone.turn.passAria', { name: next })}
      onPass={pass}
    />
  );
  if (kind === 'say') return <SayWork band={band} code={seen} text={text} onText={(v) => patchDraft(g, { text: v })} locked={up} action={action} />;
  const swap = () => {
    const other = newTask([{ text: g.task, at: g.at }]);
    if (step((x) => swapTask(x, other))) toast(t('telephone.turn.swapped'));
  };
  return <DrawWork band={band} words={seen} code={text} onCode={(code) => patchDraft(game.peek()!, { text: code })} onSwap={g.step === 0 && !up ? swap : undefined} armAt={armAt} locked={up} action={action} />;
}

/* ─────────────────────────── The table ─────────────────────────── */

const shownOf = (g: Game): Shown => ({ task: g.task, links: g.links, nameOf: (i) => g.players[i]!, codeOf: (l) => l.text });

/** The chain as far as it is, a slip for every turn. */
const Chain = ({ g }: { g: Game }) => (
  <ChainRow
    n={g.players.length}
    step={g.step}
    kindAt={(k) => g.links.find((l) => l.by === seatAt(g, k))?.kind}
    label={t('telephone.cover.chain', { n: Math.min(g.step + 1, g.players.length), total: g.players.length })}
  />
);

function Table({ g }: { g: Game }) {
  return (
    <div class="play tel tel--table">
      <Band text="" />
      <div class="tel-table">
        <Chain g={g} />
        <h1 class="big">{t('telephone.show.tableTitle')}</h1>
        <p class="lead">{t('telephone.show.tableText')}</p>
      </div>
      <div class="dock">
        <NextButton onTap={() => step(showNext)}>{t('telephone.show.open')}</NextButton>
      </div>
    </div>
  );
}

function End({ g }: { g: Game }) {
  const [armAt] = useState(() => performance.now() + HANDOVER_GUARD_MS);
  return (
    <ShowEnd
      chain={shownOf(g)}
      band={
        <div class="band">
          <IconButton
            icon="back"
            label={t('telephone.show.toHome')}
            class="band__start"
            onClick={() => {
              endGame();
              home();
            }}
          />
          <span class="band__meta" />
          {g.links.length > 0 && <IconButton icon="refresh" label={t('telephone.show.replay')} class="band__end" onClick={() => step(showAgain)} />}
          <FeedbackCorner game="telephone" />
        </div>
      }
    >
      <div class="pair">
        <GuardedButton armAt={armAt} class="btn btn--secondary" onTap={() => (layer.value = 'people')}>
          {t('telephone.show.people')}
        </GuardedButton>
        <GuardedButton armAt={armAt} class="btn btn--secondary" onTap={setUp}>
          {t('telephone.show.setup')}
        </GuardedButton>
      </div>
      <GuardedButton
        armAt={armAt}
        class="btn btn--primary btn--block"
        onTap={() => {
          if (!begin()) setUp();
        }}
      >
        {t('telephone.show.again')}
      </GuardedButton>
    </ShowEnd>
  );
}
