/**
 * Online «Balderdash» (docs/concepts/21-balderdash.md §3). Loaded on demand by screens/OnlineLazy.tsx.
 *
 * One route (`balderdash/online`) shows whatever the room is doing: entry → searching → lobby → a word after
 * another (writing, voting, the opening, the points) → the end → lobby.
 */
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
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
import { DuckCut } from '../../drawings';
import { MEANING_MAX } from '../../logic/game';
import { kit, setup } from '../../state/store';
import { openLabel, shownOf } from '../../screens/Game';
import { TotalSaid, TotalSheet } from '../../screens/Setup';
import { Lines, OpenPage, Page, RaftOf, ScorePage, winners, Word, Writing } from '../../screens/Pages';
import { ONLINE_MAX, ONLINE_MIN, type BalderdashView } from '../logic';
import { openBalderdashOnline, type BalderdashOnline } from '../store';
import './online.css';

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
        <DealButton a={a} v={v} label={t('balderdash.online.start')} />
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
  if (!a.canDeal.value) return <p class="note online__wait">{t('balderdash.online.needPlayers', { min: ONLINE_MIN, max: ONLINE_MAX })}</p>;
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
  const band = <Band shell={a.shell} meta={v.phase === 'end' ? '' : t('balderdash.count', { n: v.no + 1, total: v.total })} onConn={openMenu} menu={admin ? t('balderdash.menu.title') : undefined} />;
  const page: RoomPage = { a, v, band };
  return (
    <>
      {v.phase === 'write' && (writes(v) ? <Turn {...page} key={v.step} /> : <Wait {...page} />)}
      {v.phase === 'vote' && <Vote {...page} key={v.step} />}
      {v.phase === 'open' && (
        <OpenPage band={band} shown={shownOf(v.round!, nameAt(v))} dock={admin ? <StepButton step={v.step} label={openLabel(v.round!)} run={a.open} /> : <AdminLeads />} key={v.step} />
      )}
      {v.phase === 'score' && (
        <ScorePage
          band={band}
          title={t('balderdash.score.title')}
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
          title={t('balderdash.menu.title')}
          open={menu}
          onClose={() => setMenu(false)}
          onPerson={setPerson}
          onConn={doors.onConn}
          items={[
            v.maySwap && { label: t('balderdash.word.swap'), run: a.swap },
            v.adminMaySwap && { label: t('balderdash.word.swap'), run: a.swap, ask: { title: t('balderdash.menu.swapTitle'), body: t('balderdash.menu.swapBody'), yes: t('balderdash.word.swap') } },
            v.phase !== 'end' && (v.no > 0 || v.phase === 'score') && { label: t('balderdash.menu.finish'), run: a.finish, ask: { title: t('balderdash.online.finishTitle'), body: t('balderdash.online.finishBody'), yes: t('balderdash.menu.finish') } },
            v.phase !== 'end' && { label: t('balderdash.online.toLobby'), run: a.toLobby, ask: { title: t('balderdash.online.toLobbyTitle'), body: t('balderdash.online.toLobbyBody'), yes: t('balderdash.online.toLobby') } },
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
      word={t(draft.opened ? 'balderdash.write.again' : 'balderdash.write.open')}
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
              word={t('balderdash.online.give')}
              aria={t('balderdash.online.give')}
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

/** Who has been waited for and who is still at it, among those who are here. */
function waiting(v: BalderdashView): { ready: number; all: number; busy: string } {
  const here = v.seats.filter((s) => s.pid || s.ready);
  const busy = here.filter((s) => !s.ready);
  return { ready: here.length - busy.length, all: here.length, busy: busy.map((s) => s.name).join(', ') };
}

/** Whoever has written, and whoever came in the middle. */
function Wait({ a, v, band }: RoomPage) {
  const { ready, all, busy } = waiting(v);
  return (
    <Page band={band} dock={<div class="ba-row">{a.net.amAdmin.value && v.mayGoOn && <StepButton step={v.step} label={t('balderdash.online.go')} run={a.go} kind="secondary" />}</div>}>
      <Word text={v.word} />
      <RaftOf n={all} given={ready} />
      <div aria-live="polite">
        <h1 class="ba-title">{t('balderdash.online.ready', { n: ready, total: all })}</h1>
        {busy && <p class="lead ba-flush">{t('core.online.waitingFor', { names: busy })}</p>}
      </div>
      {v.mySeat < 0 && <p class="ba__note">{t('core.online.waitRound')}</p>}
      {v.maySwap && v.mySeat >= 0 && <Know a={a} />}
    </Page>
  );
}

function Vote({ a, v, band }: RoomPage) {
  const [choice, setChoice] = useState(v.picked);
  const { busy } = waiting(v);
  const guest = v.mySeat < 0;
  const done = v.picked >= 0 && choice === v.picked;
  return (
    <Page
      band={band}
      dock={
        guest || done ? (
          a.net.amAdmin.value && v.mayGoOn ? (
            <StepButton step={v.step} label={t('balderdash.online.go')} run={a.go} kind="secondary" />
          ) : (
            <p class="note online__wait">{busy ? t('core.online.waitingFor', { names: busy }) : t('core.online.waitRound')}</p>
          )
        ) : (
          <Button
            kind="primary"
            block
            disabled={choice < 0}
            onClick={() => {
              haptic(8);
              a.vote(choice);
            }}
          >
            {choice < 0 ? t('balderdash.online.pick') : t('balderdash.online.choose', { n: choice + 1 })}
          </Button>
        )
      }
    >
      <div class="ba-head">
        <h1 class="ba-title" dir="auto">
          {v.word}
        </h1>
        <p class="ba__note">{done ? t('balderdash.online.chosen', { n: v.picked + 1 }) : t('balderdash.online.which')}</p>
      </div>
      <Lines lines={v.lines} own={v.own} picked={choice} onPick={guest ? undefined : setChoice} />
    </Page>
  );
}

function End({ a, v, band }: RoomPage) {
  return (
    <ScorePage
      band={band}
      title={winners(v.points, nameAt(v)) || t('balderdash.score.title')}
      points={v.points}
      plus={v.plus}
      nameOf={nameAt(v)}
      dock={
        a.net.amAdmin.value ? (
          <div class="pair">
            <StepButton step={v.step} label={t('balderdash.online.toLobby')} run={a.toLobby} kind="secondary" />
            <DealButton a={a} v={v} label={t('balderdash.end.again')} />
          </div>
        ) : (
          <DealButton a={a} v={v} label="" />
        )
      }
    />
  );
}
