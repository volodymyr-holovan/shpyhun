/**
 * Online «Just One» (docs/concepts/19-just-one.md §3). Loaded on demand by screens/OnlineLazy.tsx.
 *
 * One route (`justone/online`) shows whatever the room is doing: entry → searching → lobby → a word after
 * another (writing, looking at the hints, guessing, the word) → the end → lobby.
 */
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Member } from '../../../../core/net/store';
import { toast } from '../../../../core/ui/components';
import { PassButton } from '../../../../core/ui/deal';
import { coverUp, CoverTurn, type Opened } from '../../../../core/ui/turn';
import { haptic } from '../../../../core/ui/device';
import { AdminMenu } from '../../../../core/screens/online/AdminMenu';
import { RoomScreen, type RoomDoors } from '../../../../core/screens/online/Room';
import { Band, CodeBlock, keepInRoom, NameSheet, PeopleList, PersonSheet } from '../../../../core/screens/online/Shared';
import { AdminLeads, StepButton } from '../../../../core/screens/online/Step';
import { trackRoom } from '../../../../core/state/join';
import { t } from '../../../../core/i18n';
import { courseOf } from '../../screens/course';
import { GoatCut } from '../../drawings';
import { kit, setup } from '../../state/store';
import { TotalSaid, TotalSheet } from '../../screens/Setup';
import { AnswerPage, BridgeOf, CheckPage, cleanHints, EndPage, GuessPage, Writing } from '../../screens/Pages';
import { ONLINE_MAX, ONLINE_MIN, type JustoneView } from '../logic';
import { openJustoneOnline, type JustoneOnline } from '../store';
import './online.css';

/** The loader's entry: opens the one store, wires the app lifecycle, returns the screen. */
export async function loadOnline() {
  const a = await openJustoneOnline();
  keepInRoom(a.net);
  trackRoom('justone', a.net);
  return function OnlineRoute() {
    return <OnlineScreen a={a} />;
  };
}

interface Props {
  a: JustoneOnline;
  v: JustoneView;
}

export function OnlineScreen({ a }: { a: JustoneOnline }) {
  const v = a.view.value;
  const on = !!v && v.phase !== 'lobby';
  const secret = v?.phase === 'write' || v?.phase === 'check';
  // While a word is a secret the guesser's phone stands on the bright ground: a look across the table tells who it is.
  const deep = secret && v!.role === 'writer';
  return (
    <RoomScreen shell={a.shell} ready={!!v} stage={on} secret={!!deep} awake={on && v!.phase !== 'end'} bright={on && !deep} class={on ? 'screen--fixed' : undefined}>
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
        <DealButton a={a} v={v} label={t('justone.online.start')} />
      </div>
      <TotalSheet open={sheet} onClose={() => setSheet(false)} total={total} onTotal={(x) => kit.patchSetup({ total: x })} />
      <PersonSheet shell={a.shell} member={person} onClose={() => setPerson(null)} />
      <NameSheet shell={a.shell} open={nameOpen} onClose={() => setNameOpen(false)} doneLabel={t('justone.setup.done')} />
    </div>
  );
}

/** The next game for the admin, what everybody waits for on the other phones. */
function DealButton({ a, v, label }: Props & { label: string }) {
  if (!a.net.amAdmin.value) return <p class="note online__wait">{t('core.online.waitingAdmin')}</p>;
  if (!a.canDeal.value) return <p class="note online__wait">{t('justone.online.needPlayers', { min: ONLINE_MIN, max: ONLINE_MAX })}</p>;
  return <StepButton step={v.step} label={label} run={a.deal} />;
}

/* ─────────────────────────── A word ─────────────────────────── */

type Page = Props & { band: ComponentChildren };
const nameAt = (v: JustoneView) => (seat: number) => v.seats[seat]?.name ?? '';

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
  const band = <Band shell={a.shell} meta={v.phase === 'end' ? '' : t('justone.count', { n: v.past.length + 1, total: v.total })} course={v.phase === 'end' ? undefined : courseOf({ past: v.past, total: v.total, guesser: v.guesser, names: v.seats.map((s) => s.name) }, admin ? a.finish : undefined)} onConn={openMenu} menu={admin ? t('justone.menu.title') : undefined} />;
  const page: Page = { a, v, band };
  const written = v.phase === 'write' && v.role === 'writer' && !v.seats[v.mySeat]!.given;
  return (
    <>
      {written && <Turn {...page} key={v.step} />}
      {((v.phase === 'write' && !written) || (v.phase === 'check' && v.role !== 'writer')) && <Wait {...page} />}
      {v.phase === 'check' && v.role === 'writer' && <Check {...page} key={v.step} />}
      {v.phase === 'guess' && <Guess {...page} />}
      {v.phase === 'answer' && <TheWord {...page} />}
      {v.phase === 'end' && <End {...page} />}
      {admin && (
        <AdminMenu
          shell={a.shell}
          title={t('justone.menu.title')}
          open={menu}
          onClose={() => setMenu(false)}
          onPerson={setPerson}
          onConn={doors.onConn}
          items={[
            v.mayUndo && { label: t('justone.menu.undo'), run: a.undo },
            v.adminMaySwap && { label: t('justone.menu.swap'), run: a.swap, ask: { title: t('justone.online.swapTitle'), body: t('justone.online.swapBody'), yes: t('justone.write.swap') } },
            (v.phase === 'write' || v.phase === 'check' || v.phase === 'guess') && { label: t('justone.online.skipGuesser'), run: a.skip },
            v.phase !== 'end' && v.past.length > 0 && { label: t('justone.menu.finish'), run: a.finish, ask: { title: t('justone.online.finishTitle'), body: t('justone.online.finishBody'), yes: t('justone.menu.finish') } },
            v.phase !== 'end' && { label: t('justone.online.toLobby'), run: a.toLobby, ask: { title: t('justone.online.toLobbyTitle'), body: t('justone.online.toLobbyBody'), yes: t('justone.online.toLobby') } },
          ]}
        />
      )}
      <PersonSheet shell={a.shell} member={person} onClose={() => setPerson(null)} />
    </>
  );
}

function Turn({ a, v, band }: Page) {
  const draft = kit.roomDraftOf(v);
  const ready = cleanHints(draft.text);
  const guesser = nameAt(v)(v.guesser);
  // The next word, and the phone may be lying on the table.
  useEffect(() => haptic([30, 60, 30]), []);
  return (
    <CoverTurn
      band={band}
      above={<BridgeOf past={v.past} total={v.total} />}
      name={t('justone.online.cover')}
      hint={t('justone.write.hint', { name: guesser })}
      art={<GoatCut />}
      word={t(draft.opened ? 'justone.write.again' : 'justone.write.open')}
      onOpen={() => kit.patchRoomDraft(v, { opened: true })}
    >
      {({ armAt, hide }: Opened) => (
        <Writing
          band={band}
          word={v.word!}
          n={v.each}
          lines={draft.text}
          onLines={(text) => kit.patchRoomDraft(v, { text })}
          onSwap={
            v.maySwap
              ? () => {
                  a.swap();
                  toast(t('justone.write.swapped'));
                }
              : undefined
          }
          action={
            <PassButton
              armAt={ready.length ? armAt : null}
              word={t('justone.online.finish')}
              aria={t('justone.online.finish')}
              onPass={() => {
                hide();
                a.give(ready);
              }}
            />
          }
        />
      )}
    </CoverTurn>
  );
}

/** Whoever has written, the one who guesses and who came in the middle: who is still at it. */
function Wait({ a, v, band }: Page) {
  const writers = v.seats.filter((s, i) => i !== v.guesser && (s.pid || s.given));
  const busy = writers.filter((s) => !s.given);
  const ready = t('justone.online.ready', { n: writers.length - busy.length, total: writers.length });
  return (
    <div class="play jo">
      {band}
      <div class="jo__page" aria-live="polite">
        <BridgeOf past={v.past} total={v.total} />
        {v.role === 'guesser' ? (
          <>
            <h1 class="big jo-flush">{t('justone.online.youGuess')}</h1>
            <p class="lead jo-flush">{v.phase === 'check' ? t('justone.online.checking') : t('justone.online.youWait')}</p>
          </>
        ) : (
          <h1 class="big jo-flush">{v.phase === 'check' ? t('justone.guess.title', { name: nameAt(v)(v.guesser) }) : ready}</h1>
        )}
        {busy.length > 0 && <p class="lead jo-flush">{t('core.online.waitingFor', { names: busy.map((s) => s.name).join(', ') })}</p>}
        {v.role === 'guest' && <p class="jo__note">{t('core.online.waitRound')}</p>}
      </div>
      {/* The row is there from the start, so nothing jumps when the admin may go on. */}
      <div class="dock jo-row">{a.net.amAdmin.value && v.mayGoOn && <StepButton step={v.step} label={t('justone.online.go')} run={a.go} kind="secondary" />}</div>
    </div>
  );
}

function Check({ a, v, band }: Page) {
  const guesser = nameAt(v)(v.guesser);
  return (
    <CheckPage
      band={band}
      word={v.word!}
      hints={v.hints}
      nameOf={nameAt(v)}
      onTap={(i) => a.strike(i, !v.hints[i]!.out)}
      dock={<StepButton step={v.step} label={t('justone.online.show', { name: guesser })} run={a.show} />}
    />
  );
}

function Guess({ a, v, band }: Page) {
  const name = nameAt(v)(v.guesser);
  if (v.role === 'writer') {
    return (
      <AnswerPage
        band={band}
        word={v.word!}
        hints={v.hints}
        nameOf={nameAt(v)}
        note={t('justone.guess.title', { name })}
        dock={<Verdict a={a} v={v} />}
      />
    );
  }
  return (
    <GuessPage
      band={band}
      title={v.role === 'guesser' ? t('justone.online.sayIt') : t('justone.guess.title', { name })}
      hints={v.hints}
      out={v.out}
      dock={v.role === 'guesser' ? <StepButton step={v.step} label={t('justone.guess.pass')} run={a.pass} kind="secondary" /> : <p class="note online__wait">{t('core.online.waitRound')}</p>}
    />
  );
}

/** Any of the writers says how it was. */
const Verdict = ({ a, v }: Props) => (
  <div class="pair">
    <StepButton step={v.step} label={t('justone.answer.wrong')} run={() => a.verdict(false)} kind="secondary" />
    <StepButton step={v.step} label={t('justone.answer.won')} run={() => a.verdict(true)} />
  </div>
);

function TheWord({ a, v, band }: Page) {
  const what = v.fate === 'won' ? t('justone.answer.won') : v.fate === 'wrong' ? t('justone.answer.lost') : v.fate ? t('justone.answer.passed') : undefined;
  return (
    <AnswerPage
      band={band}
      word={v.word!}
      hints={v.hints}
      nameOf={nameAt(v)}
      note={what}
      dock={!v.fate ? v.role === 'writer' ? <Verdict a={a} v={v} /> : <AdminLeads /> : a.net.amAdmin.value ? <StepButton step={v.step} label={t('justone.answer.next')} run={a.next} /> : <AdminLeads />}
    />
  );
}

function End({ a, v, band }: Page) {
  return (
    <EndPage band={band} past={v.past} total={v.total}>
      {a.net.amAdmin.value ? (
        <div class="pair">
          <StepButton step={v.step} label={t('justone.online.toLobby')} run={a.toLobby} kind="secondary" />
          <DealButton a={a} v={v} label={t('justone.end.again')} />
        </div>
      ) : (
        <DealButton a={a} v={v} label="" />
      )}
    </EndPage>
  );
}
