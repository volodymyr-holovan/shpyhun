/**
 * Online «17%» (docs/concepts/21-balderdash.md §3). Loaded on demand by screens/OnlineLazy.tsx.
 *
 * One route (`balderdash/online`) shows whatever the room is doing: entry → searching → lobby → a word after
 * another (writing, voting, the opening, the points) → the end → lobby.
 */
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { openLabel, OpenPage, ScorePage, winners } from '../../../../core/bluff/pages';
import { RoomVote, RoomWait } from '../../../../core/bluff/room';
import type { Member } from '../../../../core/net/store';
import { toast } from '../../../../core/ui/components';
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
import { DuckCut, OneDuck } from '../../drawings';
import { MEANING_MAX, openingNow, openings } from '../../logic/game';
import { kit, setup } from '../../state/store';
import { TotalSaid, TotalSheet } from '../../screens/Setup';
import { RaftOf, shownOf, Word, Writing } from '../../screens/Pages';
import { ONLINE_MAX, ONLINE_MIN, type BalderdashView } from '../logic';
import { openBalderdashOnline, type BalderdashOnline } from '../store';

/** The loader's entry: opens the one store, wires the app lifecycle, returns the screen. */
export async function loadOnline() {
  const a = await openBalderdashOnline();
  keepInRoom(a.net);
  trackRoom('balderdash', a.net);
  return function OnlineRoute() {
    return <OnlineScreen a={a} />;
  };
}

interface Props {
  a: BalderdashOnline;
  v: BalderdashView;
}

/** This phone still has something to write. */
const writes = (v: BalderdashView) => v.phase === 'write' && v.mySeat >= 0 && !v.seats[v.mySeat]!.ready;

export function OnlineScreen({ a }: { a: BalderdashOnline }) {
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

  // The admin's setup is the room's settings: push every change.
  const { total } = setup.value;
  const pushed = useRef<number | null>(null);
  useEffect(() => {
    if (admin && pushed.current !== null && pushed.current !== total) a.pushSettings();
    pushed.current = total;
  }, [total, admin]);

  return (
    <div class="play online-lobby">
      <Band shell={a.shell} meta={t('core.online.room')} onBack={doors.onLeave} onConn={doors.onConn} />
      <div class="online__body">
        <CodeBlock shell={a.shell} lobby />
        <PeopleList shell={a.shell} admin={admin} onMe={() => setNameOpen(true)} onPerson={setPerson} />
        {v.settings && (
          <div class="says">
            <TotalSaid total={v.settings.total} onOpen={admin ? () => setSheet(true) : undefined} />
          </div>
        )}
      </div>
      <div class="dock">
        <DealButton a={a} v={v} label={t('bluff.online.start')} />
      </div>
      <TotalSheet open={sheet} onClose={() => setSheet(false)} total={total} onTotal={(x) => kit.patchSetup({ total: x })} />
      <PersonSheet shell={a.shell} member={person} onClose={() => setPerson(null)} />
      <NameSheet shell={a.shell} open={nameOpen} onClose={() => setNameOpen(false)} doneLabel={t('balderdash.setup.done')} />
    </div>
  );
}

/** The next game for the admin, what everybody waits for on the other phones. */
function DealButton({ a, v, label }: Props & { label: string }) {
  if (!a.net.amAdmin.value) return <p class="note online__wait">{t('core.online.waitingAdmin')}</p>;
  if (!a.canDeal.value) return <p class="note online__wait">{t('bluff.online.needPlayers', { min: ONLINE_MIN, max: ONLINE_MAX })}</p>;
  return <StepButton step={v.step} label={label} run={a.deal} />;
}

/* ─────────────────────────── A word ─────────────────────────── */

type RoomPage = Props & { band: ComponentChildren };
const nameAt = (v: BalderdashView) => (seat: number) => v.seats[seat]?.name ?? '';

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
  const band = <Band shell={a.shell} meta={v.phase === 'end' ? '' : t('balderdash.count', { n: v.no + 1, total: v.total })} course={v.phase === 'end' ? undefined : bluffCourse(v, v.phase === 'score' ? v.points : v.points.map((p, seat) => p - (v.plus[seat] ?? 0)), v.seats.map((s) => s.name), (k) => (k === v.no ? t('balderdash.count', { n: k + 1, total: v.total }) : String(k + 1)), admin ? a.finish : undefined)} onConn={openMenu} menu={admin ? t('bluff.menu.title') : undefined} />;
  const page: RoomPage = { a, v, band };
  return (
    <>
      {v.phase === 'write' && (writes(v) ? <Turn {...page} key={v.step} /> : <Wait {...page} />)}
      {v.phase === 'vote' && <Vote {...page} key={v.step} />}
      {v.phase === 'open' && (
        <OpenPage
          band={band}
          shown={shownOf(v.round!, nameAt(v))}
          lie={<OneDuck />}
          truth={<OneDuck alive />}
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
          dock={admin ? <StepButton step={v.step} label={t('balderdash.score.next')} run={a.next} /> : <AdminLeads />}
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
            v.maySwap && { label: t('balderdash.word.swap'), run: a.swap },
            v.adminMaySwap && { label: t('balderdash.word.swap'), run: a.swap, ask: { title: t('balderdash.menu.swapTitle'), body: t('balderdash.menu.swapBody'), yes: t('balderdash.word.swap') } },
            v.phase !== 'end' && (v.no > 0 || v.phase === 'score') && { label: t('bluff.menu.finish'), run: a.finish, ask: { title: t('bluff.online.finishTitle'), body: t('balderdash.online.finishBody'), yes: t('bluff.menu.finish') } },
            v.phase !== 'end' && { label: t('bluff.online.toLobby'), run: a.toLobby, ask: { title: t('bluff.online.toLobbyTitle'), body: t('balderdash.online.toLobbyBody'), yes: t('bluff.online.toLobby') } },
          ]}
        />
      )}
      <PersonSheet shell={a.shell} member={person} onClose={() => setPerson(null)} />
    </>
  );
}

const Know = ({ a }: { a: BalderdashOnline }) => (
  <button
    type="button"
    class="link ba-know"
    onClick={() => {
      a.swap();
      toast(t('balderdash.word.swapped'));
    }}
  >
    {t('balderdash.online.know')}
  </button>
);

function Turn({ a, v, band }: RoomPage) {
  const draft = kit.roomDraftOf(v);
  const text = cleanLine(draft.text[0], MEANING_MAX);
  // The next word, and the phone may be lying on the table.
  useEffect(() => haptic([30, 60, 30]), []);
  return (
    <CoverTurn
      band={band}
      above={<RaftOf n={v.seats.length} given={v.seats.filter((s) => s.ready).length} />}
      name={v.word}
      hint={t('balderdash.online.cover')}
      art={<DuckCut />}
      word={t(draft.opened ? 'bluff.write.again' : 'bluff.write.open')}
      onOpen={() => kit.patchRoomDraft(v, { opened: true })}
    >
      {({ armAt, hide }: Opened) => (
        <Writing
          band={band}
          word={v.word}
          text={draft.text[0] ?? ''}
          onText={(x) => kit.patchRoomDraft(v, { text: [x] })}
          under={v.maySwap ? <Know a={a} /> : undefined}
          action={
            <PassButton
              armAt={text ? armAt : null}
              word={t('bluff.online.give')}
              aria={t('bluff.online.give')}
              onPass={() => {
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
  <RoomWait {...seated({ a, v })} band={band} about={<Word text={v.word} />} state={(all, ready) => <RaftOf n={all} given={ready} />}>
    {v.maySwap && v.mySeat >= 0 && <Know a={a} />}
  </RoomWait>
);

const Vote = ({ a, v, band }: RoomPage) => (
  <RoomVote
    {...seated({ a, v })}
    band={band}
    lines={v.lines}
    own={v.own}
    picked={v.picked}
    about={
      <h1 class="bl-title" dir="auto">
        {v.word}
      </h1>
    }
    ask={t('balderdash.online.which')}
    pick={t('balderdash.online.pick')}
    onVote={a.vote}
  />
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
