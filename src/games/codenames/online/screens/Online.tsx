/**
 * Online «Codenames» (docs/concepts/20-codenames.md §4). Loaded on demand by screens/OnlineLazy.tsx.
 *
 * One route (`codenames/online`) shows whatever the room is doing: entry → searching → lobby (two columns)
 * → turns (the captains over their keys, everybody else over the board) → the end → lobby.
 */
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Member } from '../../../../core/net/store';
import { Button, IconButton, Sheet, syncBarColour } from '../../../../core/ui/components';
import { coverUp, CoverTurn } from '../../../../core/ui/turn';
import { haptic, primeAudio } from '../../../../core/ui/device';
import { cleanLine } from '../../../../core/logic/text';
import { AdminMenu } from '../../../../core/screens/online/AdminMenu';
import { RoomScreen, type RoomDoors } from '../../../../core/screens/online/Room';
import { Band, CodeBlock, keepInRoom, marksOf, NameSheet, PersonSheet } from '../../../../core/screens/online/Shared';
import { AdminLeads, StepButton } from '../../../../core/screens/online/Step';
import { trackRoom } from '../../../../core/state/join';
import { t } from '../../../../core/i18n';
import { courseOf } from '../../screens/course';
import { HareCut, HareHead } from '../../drawings';
import { mayFinish, mayStop, other, type Side } from '../../logic/game';
import { CLUE_MAX } from '../../logic/persist';
import { kit, setup } from '../../state/store';
import { TimeSaid, TimeSheet } from '../../screens/Setup';
import { Board, clueText, CountStepper, EndPage, feel, OpenDock, SayLine, sayOf, Score, sided, triesText, TurnClock } from '../../screens/Pages';
import { liesOnBoard, ONLINE_MAX, ONLINE_MIN, type CodenamesView, type Person } from '../logic';
import { openCodenamesOnline, type CodenamesOnline } from '../store';
import './online.css';

/** The loader's entry: opens the one store, wires the app lifecycle, returns the screen. */
export async function loadOnline() {
  const a = await openCodenamesOnline();
  keepInRoom(a.net);
  trackRoom('codenames', a.net);
  return function OnlineRoute() {
    return <OnlineScreen a={a} />;
  };
}

interface Props {
  a: CodenamesOnline;
  v: CodenamesView;
}
/** They have the key before them. */
const hasKey = (v: CodenamesView) => v.role === 'captain' || v.role === 'knows';

/** The whole phone is of its team's colour (styles/theme.css), so that nobody has to ask which one is theirs. */
function useTeamGround(side: Side | -1): void {
  useLayoutEffect(() => {
    if (side < 0) return;
    const root = document.documentElement;
    const cls = side === 0 ? 'cn-for-blue' : 'cn-for-red';
    root.classList.add(cls);
    syncBarColour();
    return () => {
      root.classList.remove(cls);
      syncBarColour();
    };
  }, [side]);
}

export function OnlineScreen({ a }: { a: CodenamesOnline }) {
  const v = a.view.value;
  const on = !!v && v.phase !== 'lobby';
  const deep = on && v!.phase !== 'end' && hasKey(v!);
  useTeamGround(on ? v!.mySide : -1);
  return (
    <RoomScreen shell={a.shell} ready={!!v} stage={on} secret={deep} awake={on && v!.phase !== 'end'} bright={on && !deep} class={on ? 'screen--fixed screen--cn' : undefined}>
      {(doors) => (!v ? null : on ? <Round a={a} v={v} doors={doors} key={v.id} /> : <Lobby a={a} v={v} doors={doors} />)}
    </RoomScreen>
  );
}

/* ─────────────────────────── The lobby ─────────────────────────── */

const memberOf = (a: CodenamesOnline, p: Person): Member | undefined => a.net.members.value.find((m) => m.pid === p.pid);

function Lobby({ a, v, doors }: Props & { doors: RoomDoors }) {
  const admin = a.net.amAdmin.value;
  const [sheet, setSheet] = useState<'time' | 'me' | 'name' | null>(null);
  const [person, setPerson] = useState<Member | null>(null);
  const close = () => setSheet(null);

  // The admin's setup is the room's settings: push every change.
  const { time } = setup.value;
  const pushed = useRef<number | null>(null);
  useEffect(() => {
    if (admin && pushed.current !== null && pushed.current !== time) a.pushSettings();
    pushed.current = time;
  }, [time, admin]);

  const me = v.squads.flat().find((p) => p.i === v.me);
  const side = v.mySide === -1 ? 0 : v.mySide;
  return (
    <div class="play online-lobby">
      <Band shell={a.shell} meta={t('core.online.room')} onBack={doors.onLeave} onConn={doors.onConn} />
      <div class="online__body">
        <CodeBlock shell={a.shell} lobby />
        <div class="crews">
          {v.squads.map((people, s) => (
            <section class={`crew cn-crew cn-crew--${s ? 'red' : 'blue'}`} key={s}>
              <h2 class="crew__name">
                <HareHead side={s as Side} />
                {t(s ? 'codenames.side.red' : 'codenames.side.blue')}
              </h2>
              <ul class="people">
                {people.length === 0 && <li class="note">{t('codenames.online.empty')}</li>}
                {people.map((p) => {
                  const m = memberOf(a, p);
                  const lead = p.captain ? t('codenames.online.captain') : undefined;
                  const marks = m ? marksOf(m, lead) : (lead ?? '');
                  return (
                    <li key={p.i} class={`people__row people__row--${m?.presence ?? 'offline'}`}>
                      <button type="button" class="people__btn" disabled={!m || (!m.me && !admin)} onClick={() => (m!.me ? setSheet('me') : setPerson(m!))}>
                        <span class="people__name" dir="auto">
                          {p.name}
                        </span>
                        {marks && <span class="people__marks">{marks}</span>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
        {admin && v.squads.flat().length > 2 && (
          <button type="button" class="link cn-mix" onClick={a.mix}>
            {t('codenames.online.mix')}
          </button>
        )}
        {v.settings && (
          <div class="says">
            <TimeSaid time={v.settings.time} onOpen={admin ? () => setSheet('time') : undefined} />
          </div>
        )}
      </div>
      <div class="dock">
        <DealButton a={a} v={v} label={t('codenames.online.start')} />
      </div>
      <TimeSheet open={sheet === 'time'} onClose={close} time={time} onTime={(x) => kit.patchSetup({ time: x })} />
      <Sheet open={sheet === 'me'} onClose={close} title={me?.name ?? ''}>
        <div class="online__actions">
          <Button
            block
            onClick={() => {
              a.move(v.me, other(side));
              close();
            }}
          >
            {sided('online.to', other(side))}
          </Button>
          {!me?.captain && (
            <Button
              block
              onClick={() => {
                a.lead(v.me);
                close();
              }}
            >
              {t('codenames.online.lead')}
            </Button>
          )}
          <Button block onClick={() => setSheet('name')}>
            {t('codenames.online.rename')}
          </Button>
        </div>
      </Sheet>
      <NameSheet shell={a.shell} open={sheet === 'name'} onClose={close} doneLabel={t('codenames.setup.done')} />
      <PersonOf a={a} v={v} member={person} onClose={() => setPerson(null)} />
    </div>
  );
}

/** What the admin may do with one player: another team, the captain's place, and what every room has. */
function PersonOf({ a, v, member, onClose }: Props & { member: Member | null; onClose: () => void }) {
  const s = member ? v.squads.findIndex((x) => x.some((p) => p.pid === member.pid)) : -1;
  const who = s < 0 ? undefined : v.squads[s]!.find((p) => p.pid === member!.pid);
  const act = (run: () => void) => () => {
    run();
    onClose();
  };
  const to = s === 0 ? 1 : 0;
  return (
    <PersonSheet shell={a.shell} member={member} onClose={onClose}>
      {who && !who.captain && (
        <>
          <Button block onClick={act(() => a.lead(who.i))}>
            {t('codenames.online.makeLead')}
          </Button>
          <Button block onClick={act(() => a.move(who.i, to))}>
            {sided('online.move', to)}
          </Button>
        </>
      )}
    </PersonSheet>
  );
}

/** The next game for the admin, what everybody waits for on the other phones. */
function DealButton({ a, v, label }: Props & { label: string }) {
  if (!a.net.amAdmin.value) return <p class="note online__wait">{t('core.online.waitingAdmin')}</p>;
  if (a.canDeal.value) return <StepButton step={v.step} label={label} run={a.deal} />;
  const n = a.net.members.value.length;
  return <p class="note online__wait">{n < ONLINE_MIN || n > ONLINE_MAX ? t('codenames.online.needPlayers', { min: ONLINE_MIN, max: ONLINE_MAX }) : t('codenames.online.needTwo')}</p>;
}

/* ─────────────────────────── A game ─────────────────────────── */

type Page = Props & { band: ComponentChildren };

function Round({ a, v, doors }: Props & { doors: RoomDoors }) {
  const admin = a.net.amAdmin.value;
  const [menu, setMenu] = useState(false);
  const [person, setPerson] = useState<Member | null>(null);
  const g = v.round!;
  const openMenu = () => {
    coverUp();
    if (admin) setMenu(true);
    else doors.onConn();
  };
  const over = v.phase === 'end';

  // A word has been opened: every phone feels whose it was.
  const opened = g.cards.reduce((n, c) => n + (c.open ? 1 : 0), 0);
  const was = useRef(opened);
  useEffect(() => {
    if (opened > was.current && g.last >= 0) feel(g, v.mySide === -1 ? g.turn : v.mySide);
    was.current = opened;
  }, [opened]);

  const clock = v.ends > 0 && <TurnClock key={`${v.phase}-${v.clues.length}`} leftMs={a.msLeft} />;
  const band = (
    <Band shell={a.shell} meta={over ? '' : hasKey(v) ? sided('cover', v.mySide as Side) : ''} course={over ? undefined : courseOf(v.round!, admin ? a.finish : undefined)} onConn={openMenu} menu={admin ? t('codenames.menu.title') : undefined}>
      {clock}
    </Band>
  );
  const page: Page = { a, v, band };
  return (
    <>
      {over ? <End {...page} /> : hasKey(v) ? <Captain {...page} key="key" /> : <Table {...page} key="table" />}
      {admin && (
        <AdminMenu
          shell={a.shell}
          title={t('codenames.menu.title')}
          open={menu}
          onClose={() => setMenu(false)}
          onPerson={setPerson}
          onConn={doors.onConn}
          note={(m) => (v.squads.flat().find((p) => p.pid === m.pid)?.captain ? t('codenames.online.captain') : '')}
          items={[
            !over && { label: t('codenames.online.skip'), run: a.skip },
            !over && mayFinish(v.round!) && { label: t('core.course.finish'), run: a.finish },
            { label: t('codenames.online.toLobby'), run: a.toLobby, ask: over ? undefined : { title: t('codenames.online.finishTitle'), body: t('codenames.online.finishBody'), yes: t('codenames.online.toLobby') } },
          ]}
        />
      )}
      <PersonOf a={a} v={v} member={person} onClose={() => setPerson(null)} />
    </>
  );
}

const ScoreOf = ({ v }: { v: CodenamesView }) => <Score left={v.left} turn={v.round!.turn} tries={triesText(v.round!)} mine={v.mySide} />;

/** Until something has been said: whose team this phone is of, and who leads it. */
function openingOf(v: CodenamesView): string {
  const side = v.mySide;
  if (side < 0) return '';
  const captain = v.squads[side as Side].find((p) => p.captain);
  return captain && captain.i !== v.me ? sided('online.mineLed', side as Side, { name: captain.name }) : sided('online.mine', side as Side);
}
/** What the others do, in the place of the buttons. The team of this phone is always said with it. */
function Waiting({ v }: { v: CodenamesView }) {
  const { turn } = v.round!;
  const side = v.mySide;
  const what = v.phase === 'key' ? 'thinks' : 'wait';
  if (side < 0) return <Wait>{sided(`online.${what}`, turn)}</Wait>;
  return (
    <Wait>
      <b class="cn-mine">{sided('online.mine', side as Side)}</b>{' '}
      {t(`codenames.online.${what}${turn === side ? 'Own' : 'Theirs'}`)}
    </Wait>
  );
}

/** The line over the board, and behind it all the clues of the game. */
function Said({ v, text = sayOf(v.round!) || openingOf(v) }: { v: CodenamesView; text?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div class="cn-said">
        <SayLine>{text}</SayLine>
        {v.clues.length > 1 && (
          <IconButton icon="list" label={t('codenames.online.clues')} class="cn-said__all" onClick={() => setOpen(true)} />
        )}
      </div>
      <Sheet open={open} onClose={() => setOpen(false)} title={t('codenames.online.clues')}>
        <ul class="cn-clues">
          {[...v.clues].reverse().map((c, i) => (
            <li key={v.clues.length - i} class={c.side ? 'cn-clue cn-clue--red' : 'cn-clue cn-clue--blue'}>
              <HareHead side={c.side} />
              <span dir="auto">{clueText(c)}</span>
            </li>
          ))}
        </ul>
      </Sheet>
    </>
  );
}

const Wait = ({ children }: { children: ComponentChildren }) => <p class="note online__wait">{children}</p>;

/** The key lies before a captain all the game, under a cover. */
function Captain({ a, v, band }: Page) {
  const g = v.round!;
  const side = v.mySide as Side;
  const mine = v.role === 'captain' && v.phase === 'key' && g.turn === side;
  const [giving, setGiving] = useState(false);
  // Their turn, and the phone may be lying on the table.
  useEffect(() => {
    if (mine) haptic([30, 60, 30]);
    else setGiving(false);
  }, [mine]);
  return (
    <CoverTurn
      band={band}
      above={<ScoreOf v={v} />}
      name={sided('cover', side)}
      hint={t('codenames.online.coverHint')}
      art={<HareCut side={side} />}
      word={t('codenames.cover.open')}
      onOpen={() => void primeAudio()}
    >
      {() => (
        <div class="play cn cn--key">
          {band}
          <ScoreOf v={v} />
          <Said v={v} text={mine && g.last < 0 ? t('codenames.online.yours') : undefined} />
          <Board cards={g.cards} mode="key" who={(i) => v.points[i] ?? []} last={g.last} />
          <div class="dock cn-row">
            {!v.whole ? (
              <Wait>{t('codenames.online.noCaptain')}</Wait>
            ) : mine ? (
              <Button kind="primary" block onClick={() => setGiving(true)}>
                {t('codenames.online.give')}
              </Button>
            ) : (
              <Waiting v={v} />
            )}
          </div>
          <ClueSheet a={a} v={v} open={giving && mine} onClose={() => setGiving(false)} />
        </div>
      )}
    </CoverTurn>
  );
}

function ClueSheet({ a, v, open, onClose }: Props & { open: boolean; onClose: () => void }) {
  const most = v.left[v.round!.turn];
  const [text, setText] = useState('');
  const [count, setCount] = useState(Math.min(2, most));
  const said = cleanLine(text, CLUE_MAX);
  const lies = liesOnBoard(v.round!.cards, said);
  const give = () => {
    if (!said || lies) return;
    a.give(Math.min(count, most), said);
    haptic(8);
    onClose();
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('codenames.online.clueTitle')}
      footer={
        <Button kind="primary" block disabled={!said || lies} onClick={give}>
          {said ? clueText({ side: 0, count: Math.min(count, most), text: said }) : t('codenames.online.give')}
        </Button>
      }
    >
      <input
        class="field cn-ask"
        value={text}
        maxLength={CLUE_MAX}
        placeholder={t('codenames.online.ask')}
        aria-label={t('codenames.online.ask')}
        autocomplete="off"
        enterKeyHint="done"
        data-autofocus=""
        onInput={(e) => setText((e.currentTarget as HTMLInputElement).value)}
      />
      <p class="note cn-lies" role="status">
        {lies ? t('codenames.online.onBoard') : ''}
      </p>
      <CountStepper count={Math.min(count, most)} max={most} onCount={setCount} />
    </Sheet>
  );
}

function Table({ a, v, band }: Page) {
  const g = v.round!;
  const mine = v.role === 'team' && v.phase === 'board' && g.turn === v.mySide;
  const point = a.point.value;
  // Asked for, and not yet answered: the scene it was asked in.
  const [sent, setSent] = useState(-1);
  const busy = sent === v.step;
  useEffect(() => {
    if (!busy) return;
    const id = setTimeout(() => setSent(-1), 5000);
    return () => clearTimeout(id);
  }, [busy]);
  useEffect(() => {
    if (mine) haptic([30, 60, 30]);
  }, [mine]);
  const send = (run: () => void) => () => {
    setSent(v.step);
    run();
  };
  return (
    <div class="play cn">
      {band}
      <ScoreOf v={v} />
      <Said v={v} />
      <Board
        cards={g.cards}
        mode="table"
        point={mine ? point : -1}
        last={g.last}
        who={(i) => v.points[i] ?? []}
        onTap={
          mine
            ? (i) => {
                primeAudio();
                haptic(6);
                a.pointAt(i);
              }
            : undefined
        }
      />
      <div class="dock cn-row">
        {!v.whole ? (
          <Wait>{t('codenames.online.noCaptain')}</Wait>
        ) : mine ? (
          <OpenDock word={g.cards[point]?.text} mayStop={mayStop(g)} busy={busy} onOpen={send(() => a.open(point))} onStop={send(a.stop)} />
        ) : (
          <Waiting v={v} />
        )}
      </div>
    </div>
  );
}

function End({ a, v, band }: Page) {
  return (
    <EndPage g={v.round!} band={band} mine={v.mySide}>
      {a.net.amAdmin.value ? (
        <div class="pair">
          <StepButton step={v.step} label={t('codenames.online.toLobby')} run={a.toLobby} kind="secondary" />
          <DealButton a={a} v={v} label={t('codenames.end.again')} />
        </div>
      ) : (
        <AdminLeads />
      )}
    </EndPage>
  );
}
