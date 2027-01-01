/**
 * Online «Брехалище» (docs/concepts/22-fibs.md §6). Loaded on demand by screens/OnlineLazy.tsx.
 *
 * One route (`fibs/online`) shows whatever the room is doing: entry → searching → lobby → a fact after another
 * (its category, writing, voting, the opening, the points) → the end → lobby.
 */
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { openLabel, OpenPage, Page, ScorePage, winners } from '../../../../core/bluff/pages';
import { RoomVote, RoomWait } from '../../../../core/bluff/room';
import type { Member } from '../../../../core/net/store';
import { Button, toast } from '../../../../core/ui/components';
import { PassButton } from '../../../../core/ui/deal';
import { coverUp, CoverTurn, type Opened } from '../../../../core/ui/turn';
import { cleanLine } from '../../../../core/logic/text';
import { haptic } from '../../../../core/ui/device';
import { AdminMenu } from '../../../../core/screens/online/AdminMenu';
import { RoomScreen, type RoomDoors } from '../../../../core/screens/online/Room';
import { Band, CodeBlock, keepInRoom, NameSheet, PeopleList, PersonSheet } from '../../../../core/screens/online/Shared';
import { AdminLeads, StepButton } from '../../../../core/screens/online/Step';
import { trackRoom } from '../../../../core/state/join';
import { t } from '../../../../core/i18n';
import { bluffCourse } from '../../../../core/bluff/course';
import { HeadCut, OneBeast } from '../../drawings';
import { circlesFor, LIE_MAX, openingNow, openings } from '../../logic/game';
import { kit, setup } from '../../state/store';
import { CirclesSaid, CirclesSheet } from '../../screens/Setup';
import { FactText, PackOf, PickPage, shownOf, useLie, Writing } from '../../screens/Pages';
import { ONLINE_MAX, ONLINE_MIN, type FibsView } from '../logic';
import { openFibsOnline, type FibsOnline } from '../store';

/** The loader's entry: opens the one store, wires the app lifecycle, returns the screen. */
export async function loadOnline() {
  const a = await openFibsOnline();
  keepInRoom(a.net);
  trackRoom('fibs', a.net);
  return function OnlineRoute() {
    return <OnlineScreen a={a} />;
  };
}

interface Props {
  a: FibsOnline;
  v: FibsView;
}

/** This phone still has something to write. */
const writes = (v: FibsView) => v.phase === 'write' && v.mySeat >= 0 && !v.seats[v.mySeat]!.ready;

export function OnlineScreen({ a }: { a: FibsOnline }) {
  const v = a.view.value;
  const on = !!v && v.phase !== 'lobby';
  const deep = on && writes(v!);
  return (
    <RoomScreen shell={a.shell} ready={!!v} stage={on} secret={deep} awake={on && v!.phase !== 'end'} bright={on && !deep} class={on ? 'screen--fixed' : undefined}>
      {(doors) => (!v ? null : on ? <Round a={a} v={v} doors={doors} key={v.id} /> : <Lobby a={a} v={v} doors={doors} />)}
    </RoomScreen>
  );
}

/* ─────────────────────────── The lobby ─────────────────────────── */

function Lobby({ a, v, doors }: Props & { doors: RoomDoors }) {
  const admin = a.net.amAdmin.value;
  const [sheet, setSheet] = useState(false);
  const [person, setPerson] = useState<Member | null>(null);
  const [nameOpen, setNameOpen] = useState(false);
  const n = Math.max(ONLINE_MIN, a.present.value);

  // The admin's setup is the room's settings: push every change.
  const { circles } = setup.value;
  const pushed = useRef<number | null>(null);
  useEffect(() => {
    if (admin && pushed.current !== null && pushed.current !== circles) a.pushSettings();
    pushed.current = circles;
  }, [circles, admin]);

  return (
    <div class="play online-lobby">
      <Band shell={a.shell} meta={t('core.online.room')} onBack={doors.onLeave} onConn={doors.onConn} />
      <div class="online__body">
        <CodeBlock shell={a.shell} lobby />
        <PeopleList shell={a.shell} admin={admin} onMe={() => setNameOpen(true)} onPerson={setPerson} />
        {v.settings && (
          <div class="says">
            <CirclesSaid circles={circlesFor(n, v.settings.circles)} onOpen={admin ? () => setSheet(true) : undefined} />
          </div>
        )}
      </div>
      <div class="dock">
        <DealButton a={a} v={v} label={t('bluff.online.start')} />
      </div>
      <CirclesSheet open={sheet} onClose={() => setSheet(false)} circles={circlesFor(n, circles)} n={n} onCircles={(x) => kit.patchSetup({ circles: x })} />
      <PersonSheet shell={a.shell} member={person} onClose={() => setPerson(null)} />
      <NameSheet shell={a.shell} open={nameOpen} onClose={() => setNameOpen(false)} doneLabel={t('fibs.setup.done')} />
    </div>
  );
}

/** The next game for the admin, what everybody waits for on the other phones. */
function DealButton({ a, v, label }: Props & { label: string }) {
  if (!a.net.amAdmin.value) return <p class="note online__wait">{t('core.online.waitingAdmin')}</p>;
  if (!a.canDeal.value) return <p class="note online__wait">{t('bluff.online.needPlayers', { min: ONLINE_MIN, max: ONLINE_MAX })}</p>;
  return <StepButton step={v.step} label={label} run={a.deal} />;
}

/* ─────────────────────────── A fact ─────────────────────────── */

type RoomPage = Props & { band: ComponentChildren };
const nameAt = (v: FibsView) => (seat: number) => v.seats[seat]?.name ?? '';
const swap = async (a: FibsOnline) => toast(t((await a.swap()) ? 'fibs.fact.swapped' : 'fibs.pick.failed'));

function Round({ a, v, doors }: Props & { doors: RoomDoors }) {
  const admin = a.net.amAdmin.value;
  const [menu, setMenu] = useState(false);
  const [person, setPerson] = useState<Member | null>(null);
  const openMenu = () => {
    coverUp();
    if (admin) setMenu(true);
    else doors.onConn();
  };
  // One button in the corner, with the room's code on it: the admin's opens the game's menu.
  const band = <Band shell={a.shell} meta={v.phase === 'end' ? '' : t('fibs.count', { n: v.no + 1, total: v.total })} course={v.phase === 'end' ? undefined : bluffCourse(v, v.seats.map((s) => s.name), (k) => (k === v.no ? t('fibs.count', { n: k + 1, total: v.total }) : String(k + 1)), admin ? a.finish : undefined)} onConn={openMenu} menu={admin ? t('bluff.menu.title') : undefined} />;
  const page: RoomPage = { a, v, band };
  return (
    <>
      {v.phase === 'pick' && <Pick {...page} key={v.step} />}
      {v.phase === 'write' && (writes(v) ? <Turn {...page} key={v.step} /> : <Wait {...page} />)}
      {v.phase === 'vote' && <Vote {...page} key={v.step} />}
      {v.phase === 'open' && (
        <OpenPage
          band={band}
          shown={shownOf(v.round!, nameAt(v))}
          lie={<OneBeast />}
          truth={<OneBeast truth />}
          dock={admin ? <StepButton step={v.step} label={openLabel(openingNow(v.round!), v.round!.shown + 1 >= openings(v.round!).length)} run={a.open} /> : <AdminLeads />}
          key={v.step}
        />
      )}
      {v.phase === 'score' && (
        <ScorePage
          band={band}
          points={v.points}
          plus={v.plus}
          nameOf={nameAt(v)}
          dock={admin ? <StepButton step={v.step} label={t('fibs.score.next')} run={a.next} /> : <AdminLeads />}
        />
      )}
      {v.phase === 'end' && <End {...page} />}
      {admin && (
        <AdminMenu
          shell={a.shell}
          title={t('bluff.menu.title')}
          open={menu}
          onClose={() => setMenu(false)}
          onPerson={setPerson}
          onConn={doors.onConn}
          items={[
            v.maySwap && { label: t('fibs.fact.swap'), run: () => void swap(a) },
            v.adminMaySwap && { label: t('fibs.fact.swap'), run: () => void swap(a), ask: { title: t('fibs.menu.swapTitle'), body: t('fibs.menu.swapBody'), yes: t('fibs.fact.swap') } },
            v.phase !== 'end' && (v.no > 0 || v.phase === 'score') && { label: t('bluff.menu.finish'), run: a.finish, ask: { title: t('bluff.online.finishTitle'), body: t('fibs.online.finishBody'), yes: t('bluff.menu.finish') } },
            v.phase !== 'end' && { label: t('bluff.online.toLobby'), run: a.toLobby, ask: { title: t('bluff.online.toLobbyTitle'), body: t('fibs.online.toLobbyBody'), yes: t('bluff.online.toLobby') } },
          ]}
        />
      )}
      <PersonSheet shell={a.shell} member={person} onClose={() => setPerson(null)} />
    </>
  );
}

/** One chooses on their own phone; the admin may do it for somebody who is away or cannot decide. */
function Pick({ a, v, band }: RoomPage) {
  const admin = a.net.amAdmin.value;
  const [instead, setInstead] = useState(false);
  const mine = v.picker === v.mySeat;
  useEffect(() => {
    if (mine) haptic([30, 60, 30]);
  }, []);
  if (mine || instead) return <PickPage band={band} title={mine ? t('fibs.online.yours') : t('fibs.pick.title', { name: nameAt(v)(v.picker) })} g={v.offer} onFact={a.pick} />;
  return (
    <Page
      band={band}
      dock={
        admin ? (
          <Button kind="secondary" block onClick={() => setInstead(true)}>
            {t('fibs.online.chooseMyself')}
          </Button>
        ) : (
          <div class="bl-row" />
        )
      }
    >
      <h1 class="bl-title bl-title--big" dir="auto">
        {t('fibs.online.choosing', { name: nameAt(v)(v.picker) })}
      </h1>
    </Page>
  );
}

const Know = ({ a }: { a: FibsOnline }) => (
  <button type="button" class="link fi-know" onClick={() => void swap(a)}>
    {t('fibs.online.know')}
  </button>
);

function Turn({ a, v, band }: RoomPage) {
  const draft = kit.roomDraftOf(v);
  const text = cleanLine(draft.text[0], LIE_MAX);
  const lie = useLie(v.fact!);
  // The next fact, and the phone may be lying on the table.
  useEffect(() => haptic([30, 60, 30]), []);
  return (
    <CoverTurn
      band={band}
      above={
        <div class="fi-over">
          <FactText text={v.fact!.text} small tag="h1" />
          <PackOf n={v.seats.length} given={v.seats.filter((s) => s.ready).length} />
        </div>
      }
      name={t('fibs.online.cover')}
      hint={t('fibs.online.coverHint')}
      art={<HeadCut />}
      word={t(draft.opened ? 'bluff.write.again' : 'bluff.write.open')}
      onOpen={() => kit.patchRoomDraft(v, { opened: true })}
    >
      {({ armAt, hide }: Opened) => (
        <Writing
          band={band}
          fact={v.fact!}
          text={draft.text[0] ?? ''}
          close={lie.close(text)}
          onText={(x) => kit.patchRoomDraft(v, { text: [x] })}
          under={v.maySwap ? <Know a={a} /> : undefined}
          action={
            <PassButton
              armAt={text ? armAt : null}
              word={t('bluff.online.give')}
              aria={t('bluff.online.give')}
              onPass={() => {
                if (lie.refuse(text)) return;
                hide();
                a.give(text);
              }}
            />
          }
        />
      )}
    </CoverTurn>
  );
}

/** What the pages of a room ask of this game. */
const seated = ({ a, v }: Props) => ({ seats: v.seats, step: v.step, mine: v.mySeat, onGo: a.net.amAdmin.value && v.mayGoOn ? a.go : undefined });

const Wait = ({ a, v, band }: RoomPage) => (
  <RoomWait {...seated({ a, v })} band={band} about={<FactText text={v.fact!.text} small />} state={(all, ready) => <PackOf n={all} given={ready} />}>
    {v.maySwap && v.mySeat >= 0 && <Know a={a} />}
  </RoomWait>
);

const Vote = ({ a, v, band }: RoomPage) => (
  <RoomVote {...seated({ a, v })} band={band} lines={v.lines} own={v.own} picked={v.picked} about={<FactText text={v.fact!.text} small tag="h1" />} ask={t('fibs.online.which')} pick={t('fibs.online.pick')} onVote={a.vote} />
);

function End({ a, v, band }: RoomPage) {
  return (
    <ScorePage
      band={band}
      title={winners(v.points, nameAt(v))}
      points={v.points}
      plus={v.plus}
      nameOf={nameAt(v)}
      dock={
        a.net.amAdmin.value ? (
          <div class="pair">
            <StepButton step={v.step} label={t('bluff.online.toLobby')} run={a.toLobby} kind="secondary" />
            <DealButton a={a} v={v} label={t('bluff.end.again')} />
          </div>
        ) : (
          <DealButton a={a} v={v} label="" />
        )
      }
    />
  );
}
