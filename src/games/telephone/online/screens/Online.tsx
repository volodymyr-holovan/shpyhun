/**
 * Online «Зіпсований телефон» (docs/concepts/16-broken-telephone.md §6). Loaded on demand by
 * screens/OnlineLazy.tsx.
 *
 * One route (`telephone/online`) shows whatever the room is doing: entry → searching → lobby → the work,
 * step by step → the chains one after another → everybody leafs on their own → lobby.
 */
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Member } from '../../../../core/net/store';
import { IconButton, toast } from '../../../../core/ui/components';
import { GuardedButton, HANDOVER_GUARD_MS, PASS_AFTER_RELEASE_MS, PASS_MIN_VIEW_MS, PassButton, RevealPad, useReveal } from '../../../../core/ui/deal';
import { RoleCardCover } from '../../../../core/ui/role-card';
import { blip, endSignal, haptic, primeAudio } from '../../../../core/ui/device';
import { formatClock, useNow } from '../../../../core/ui/clock';
import { AdminMenu } from '../../../../core/screens/online/AdminMenu';
import { RoomScreen, type RoomDoors } from '../../../../core/screens/online/Room';
import { Band, CodeBlock, keepInRoom, NameSheet, PeopleList, PersonSheet } from '../../../../core/screens/online/Shared';
import { AdminLeads, StepButton } from '../../../../core/screens/online/Step';
import { trackRoom } from '../../../../core/state/join';
import { cleanLine } from '../../../../core/logic/text';
import { t } from '../../../../core/i18n';
import type { CourseOf } from '../../../../core/ui/course';
import { ElephantCut } from '../../drawings';
import { ChainRow } from '../../chain-row';
import { SAY_MAX } from '../../logic/chain';
import { patchRoomDraft, roomDraftOf, setup } from '../../state/store';
import { TimeSaid, TimeSheet } from '../../screens/Setup';
import { patchSetup } from '../../state/store';
import { DrawWork, SayWork } from '../../screens/Work';
import { ShowEnd, ShowPage, type Shown } from '../../screens/Show';
import { ONLINE_MAX, ONLINE_MIN, type TelephoneView } from '../logic';
import { openTelephoneOnline, type TelephoneOnline } from '../store';
import './online.css';

/** The loader's entry: opens the one store, wires the app lifecycle, returns the screen. */
export async function loadOnline() {
  const a = await openTelephoneOnline();
  keepInRoom(a.net);
  trackRoom('telephone', a.net);
  return function OnlineRoute() {
    return <OnlineScreen a={a} />;
  };
}

interface Props {
  a: TelephoneOnline;
  v: TelephoneView;
}

export function OnlineScreen({ a }: { a: TelephoneOnline }) {
  const v = a.view.value;
  const on = !!v && v.phase !== 'lobby';
  const working = v?.phase === 'work';
  return (
    <RoomScreen shell={a.shell} ready={!!v} stage={on} secret={working && v!.mySeat >= 0} awake={on && v!.phase !== 'free'} bright={on && !working} class={on ? 'screen--telephone-page' : undefined}>
      {(doors) => (!v ? null : on ? <Round a={a} v={v} doors={doors} key={v.id} /> : <Lobby a={a} v={v} doors={doors} />)}
    </RoomScreen>
  );
}

/* ─────────────────────────── The lobby ─────────────────────────── */

function Lobby({ a, v, doors }: Props & { doors: RoomDoors }) {
  const admin = a.net.amAdmin.value;
  const [time, setTime] = useState(false);
  const [person, setPerson] = useState<Member | null>(null);
  const [nameOpen, setNameOpen] = useState(false);

  // The admin's setup is the room's settings: push every change.
  const { sec } = setup.value;
  const pushed = useRef<number | null>(null);
  useEffect(() => {
    if (admin && pushed.current !== null && pushed.current !== sec) a.pushSettings();
    pushed.current = sec;
  }, [sec, admin]);

  return (
    <div class="play online-lobby">
      <Band shell={a.shell} meta={t('core.online.room')} onBack={doors.onLeave} onConn={doors.onConn} />
      <div class="online__body">
        <CodeBlock shell={a.shell} lobby />
        <PeopleList shell={a.shell} admin={admin} onMe={() => setNameOpen(true)} onPerson={setPerson} />
        {v.settings && (
          <div class="says">
            <TimeSaid sec={v.settings.sec} onOpen={admin ? () => setTime(true) : undefined} />
          </div>
        )}
      </div>
      <div class="dock">
        <DealButton a={a} v={v} label={t('telephone.setup.start')} />
      </div>
      <TimeSheet open={time} onClose={() => setTime(false)} sec={sec} onSec={(x) => patchSetup({ sec: x })} />
      <PersonSheet shell={a.shell} member={person} onClose={() => setPerson(null)} />
      <NameSheet shell={a.shell} open={nameOpen} onClose={() => setNameOpen(false)} doneLabel={t('telephone.setup.done')} />
    </div>
  );
}

/** The next round for the admin, what everybody waits for on the other phones. */
function DealButton({ a, v, label }: Props & { label: string }) {
  if (!a.net.amAdmin.value) return <p class="note online__wait">{t('core.online.waitingAdmin')}</p>;
  if (!a.canDeal.value) return <p class="note online__wait">{t('telephone.online.needPlayers', { min: ONLINE_MIN, max: ONLINE_MAX })}</p>;
  return <StepButton step={v.step} label={label} run={a.deal} />;
}

/* ─────────────────────────── The round ─────────────────────────── */

/** Everybody draws and writes by turns: what this step is, and what the next ones are. */
const stepsOf = (v: TelephoneView, onFinish?: () => void): CourseOf => ({
  steps: Array.from({ length: v.steps }, (_, k) => ({ label: t(k % 2 ? 'telephone.online.stepSay' : 'telephone.online.stepDraw') })),
  now: v.k,
  onFinish,
  finishLabel: t('telephone.show.open'),
  finishNote: t('telephone.online.stopBody'),
});

type BandOf = (meta: string, more?: ComponentChildren, course?: CourseOf) => ComponentChildren;

function Round({ a, v, doors }: Props & { doors: RoomDoors }) {
  const admin = a.net.amAdmin.value;
  const [menu, setMenu] = useState(false);
  const [person, setPerson] = useState<Member | null>(null);
  const openMenu = () => {
    // The cover comes back first: the work under it is a secret, and it is kept.
    window.dispatchEvent(new Event('blur'));
    if (admin) setMenu(true);
    else doors.onConn();
  };
  // One button in the corner, with the room's code on it: the admin's opens the game's menu.
  const band: BandOf = (meta, more, course) => (
    <Band shell={a.shell} meta={meta} course={course} onConn={openMenu} menu={admin ? t('telephone.menu.title') : undefined}>
      {more}
    </Band>
  );

  return (
    <>
      {v.phase === 'work' ? v.work ? <Turn a={a} v={v} band={band} key={v.step} /> : <Wait a={a} v={v} band={band} /> : v.phase === 'show' ? <Show a={a} v={v} band={band} /> : <Leaf a={a} v={v} band={band} />}
      {admin && (
        <AdminMenu
          shell={a.shell}
          title={t('telephone.menu.title')}
          open={menu}
          onClose={() => setMenu(false)}
          onPerson={setPerson}
          onConn={doors.onConn}
          items={[
            v.mayGoOn && { label: t('telephone.online.go'), run: a.go },
            v.mayStop && {
              label: t('telephone.show.open'),
              run: a.stop,
              ask: { title: t('telephone.online.stopTitle'), body: t('telephone.online.stopBody'), yes: t('telephone.show.open') },
            },
            v.phase === 'show' && { label: t('telephone.online.all'), run: a.all },
            v.phase !== 'free' && {
              label: t('telephone.online.toLobby'),
              run: a.toLobby,
              ask: { title: t('telephone.online.toLobbyTitle'), body: t('telephone.online.toLobbyBody'), yes: t('telephone.online.toLobby') },
            },
          ]}
        />
      )}
      <PersonSheet shell={a.shell} member={person} onClose={() => setPerson(null)} />
    </>
  );
}

/* ─────────────────────────── The work of one step ─────────────────────────── */

/** Ticks before the end of a step. */
const TICKS = 3;

const clockOf = (left: number | null) =>
  left !== null && (
    <span class="tel-clock" role="timer">
      {formatClock(left)}
    </span>
  );
const leftOf = (a: TelephoneOnline, v: TelephoneView): number | null => (v.until ? Math.min(v.sec * 1000, Math.max(0, v.until - a.net.roomNow())) : null);

/** What is left of the step on the room's clock; `null` without one. It goes on under the cover: everybody has the same. */
function useStepClock(a: TelephoneOnline, v: TelephoneView, onUp: () => void): number | null {
  useNow(v.until > 0, 200);
  const left = leftOf(a, v);
  const sec = left === null ? null : Math.ceil(left / 1000);
  const last = useRef(sec);
  useEffect(() => {
    if (sec === null || (sec === last.current && sec > 0)) return;
    last.current = sec;
    if (sec === 0) {
      endSignal();
      onUp();
    } else if (sec <= TICKS) blip('tick');
  }, [sec]);
  return left;
}

/** How long a drawing may be on its way before its place in the chain can be skipped. */
const LOST_AFTER_MS = 12_000;

function Turn({ a, v, band }: Props & { band: BandOf }) {
  const work = v.work!;
  const [guardUntil] = useState(() => performance.now() + HANDOVER_GUARD_MS);
  const r = useReveal({
    persist: true,
    onShow: () => {
      primeAudio(); // iOS: this tap lets the clock sound later
      patchRoomDraft(v, { opened: true });
    },
    disabledUntil: guardUntil,
  });
  const draft = roomDraftOf(v);
  const ready = work.kind === 'draw' ? draft.text : cleanLine(draft.text, SAY_MAX);
  const give = (text: string | null) => {
    r.hide();
    a.give(text);
  };
  const left = useStepClock(a, v, () => give(ready || null));
  // The next work, and the phone may be lying on the table.
  useEffect(() => {
    haptic([30, 60, 30]);
  }, []);

  const drawing = work.kind === 'say' ? a.drawing(work.seen) : '';
  const missing = work.kind === 'say' && !drawing;
  const [lost, setLost] = useState(false);
  useEffect(() => {
    if (!missing) return;
    const id = setTimeout(() => setLost(true), LOST_AFTER_MS);
    return () => clearTimeout(id);
  }, [missing]);

  const head = band(t('telephone.online.count', { n: v.k + 1, total: v.steps }), clockOf(left), stepsOf(v));
  if (!r.shown) {
    return (
      <div class="play deal deal--online">
        {head}
        <div class="deal__stage">
          <RoleCardCover art={<ElephantCut />}>
            <div class="cover__name">
              <h1 class="big tel-what">{t(work.kind === 'draw' ? 'telephone.online.draw' : 'telephone.online.say')}</h1>
            </div>
            <p class="cover__hint">{t('core.deal.hintOthers')}</p>
          </RoleCardCover>
        </div>
        <div class="deal__controls">
          <RevealPad pad={r.padProps} shown={false} pressing={r.pressing} word={t(draft.opened ? 'telephone.cover.again' : 'telephone.cover.open')} />
        </div>
      </div>
    );
  }
  const armAt = Math.max(r.shownAt! + PASS_MIN_VIEW_MS, r.releasedAt! + PASS_AFTER_RELEASE_MS);
  const action =
    missing && lost ? (
      <GuardedButton armAt={armAt} class="btn btn--secondary btn--block" onTap={() => give(null)}>
        {t('telephone.menu.skip')}
      </GuardedButton>
    ) : (
      <PassButton armAt={ready && !missing ? armAt : null} word={t('telephone.turn.finish')} aria={t('telephone.turn.finish')} onPass={() => give(ready || null)} />
    );
  if (work.kind === 'say') return <SayWork band={head} code={drawing} text={draft.text} onText={(text) => patchRoomDraft(v, { text })} locked={missing} action={action} />;
  const swap = () => {
    a.swap();
    toast(t('telephone.turn.swapped'));
  };
  return <DrawWork band={head} words={work.seen} code={draft.text} onCode={(text) => patchRoomDraft(v, { text })} onSwap={v.k === 0 ? swap : undefined} armAt={armAt} action={action} />;
}

/** The own work is given (or this phone came in the middle): who is still at it. */
function Wait({ a, v, band }: Props & { band: BandOf }) {
  const here = v.seats.filter((s) => s.pid || s.given);
  const busy = v.seats.filter((s) => s.pid && !s.given);
  useNow(v.until > 0);
  return (
    <div class="play tel tel--table">
      {band(t('telephone.online.count', { n: v.k + 1, total: v.steps }), clockOf(leftOf(a, v)), stepsOf(v, a.net.amAdmin.value && v.mayStop ? a.stop : undefined))}
      <div class="tel-table" aria-live="polite">
        <ChainRow n={v.seats.length} step={v.seats.length} kindAt={(s) => (v.seats[s]!.given ? 'draw' : undefined)} open label={t('telephone.online.ready', { n: here.length - busy.length, total: here.length })} />
        <h1 class="big">{t('telephone.online.ready', { n: here.length - busy.length, total: here.length })}</h1>
        {busy.length > 0 && <p class="lead tel-who">{t('core.online.waitingFor', { names: busy.map((s) => s.name).join(', ') })}</p>}
        {v.mySeat < 0 && <p class="note tel-who">{t('core.online.waitRound')}</p>}
      </div>
      {/* The row is there from the start, so nothing jumps when the admin may go on. */}
      <div class="dock">{a.net.amAdmin.value && v.mayGoOn && <StepButton step={v.step} label={t('telephone.online.go')} run={a.go} kind="secondary" />}</div>
    </div>
  );
}

/* ─────────────────────────── What became of the tasks ─────────────────────────── */

const shownOf = (a: TelephoneOnline, v: TelephoneView, c: number): Shown => ({
  task: v.chains[c]!.task,
  links: v.chains[c]!.links,
  nameOf: (seat) => v.seats[seat]!.name,
  codeOf: (l) => a.drawing(l.text),
});

/** The admin opens link after link; all phones show the same. */
function Show({ a, v, band }: Props & { band: BandOf }) {
  const admin = a.net.amAdmin.value;
  const chain = shownOf(a, v, v.c);
  const head = band(t('telephone.online.chain', { n: v.c + 1, total: v.chains.length }));
  const next = (label: string) => (admin ? <StepButton step={v.step} label={label} run={a.next} /> : <AdminLeads />);
  if (v.shown === 0) {
    return (
      <div class="play tel tel--table">
        {band('')}
        <div class="tel-table">
          <ChainRow n={v.seats.length} step={v.seats.length} kindAt={() => 'draw'} label="" />
          <h1 class="big">{t('telephone.online.everybody')}</h1>
          <p class="lead">{t('telephone.online.together')}</p>
        </div>
        <div class="dock">{next(t('telephone.show.open'))}</div>
      </div>
    );
  }
  if (v.shown <= chain.links.length) return <ShowPage key={v.c} chain={chain} shown={v.shown} band={head} dock={next(t('telephone.show.next'))} />;
  return (
    <ShowEnd key={v.c} chain={chain} band={head}>
      {next(t(v.c + 1 < v.chains.length ? 'telephone.online.nextChain' : 'telephone.online.toLeaf'))}
    </ShowEnd>
  );
}

/** Everybody goes through the chains on their own. */
function Leaf({ a, v, band }: Props & { band: BandOf }) {
  const total = v.chains.length;
  const [at, setAt] = useState(0);
  const c = Math.min(at, total - 1);
  const buttons = a.net.amAdmin.value ? (
    <div class="pair">
      <StepButton step={v.step} label={t('telephone.online.toLobby')} run={a.toLobby} kind="secondary" />
      <DealButton a={a} v={v} label={t('telephone.show.again')} />
    </div>
  ) : (
    <DealButton a={a} v={v} label="" />
  );
  if (!total) {
    return (
      <div class="play tel tel--table">
        {band('')}
        <div class="tel-table">
          <h1 class="big">{t('telephone.show.nothing')}</h1>
        </div>
        <div class="dock">{buttons}</div>
      </div>
    );
  }
  return (
    <ShowEnd key={c} chain={shownOf(a, v, c)} band={band('')}>
      <div class="tel-leaf">
        <IconButton icon="back" label={t('telephone.online.leafBack')} onClick={() => setAt((c + total - 1) % total)} />
        <p aria-live="polite">{t('telephone.online.chain', { n: c + 1, total })}</p>
        <IconButton icon="back" class="tel-leaf__on" label={t('telephone.online.leafOn')} onClick={() => setAt((c + 1) % total)} />
      </div>
      {buttons}
    </ShowEnd>
  );
}
