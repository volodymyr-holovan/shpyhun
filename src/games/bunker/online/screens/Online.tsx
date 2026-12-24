/**
 * Online «Бункер» screens (docs/concepts/09-bunker.md §3.2). Loaded on demand by
 * screens/OnlineLazy.tsx; never part of the offline bundle.
 *
 * One route (`bunker/online`) shows whatever the room is doing: entry → searching → lobby →
 * briefing → deal → rounds → finale → lobby. The public scenes are the offline ones; every phone
 * adds only its own dossier, which opens with a tap and always starts covered, also after a reload.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { signal } from '@preact/signals';
import type { Member } from '../../../../core/net/store';
import { Button, Dialog, Screen, Sheet } from '../../../../core/ui/components';
import { useWakeLock } from '../../../../core/ui/device';
import { pushLayer } from '../../../../core/ui/nav';
import { AskPrompt, ConnBadge, ConnSheet, Entry, LeaveDialog, PeopleList, PersonSheet, Searching, useNotices } from '../../../../core/screens/online/Shared';
import { trackRoom } from '../../../../core/state/join';
import { t } from '../../../../core/i18n';
import type { BunkerGame } from '../../logic/engine';
import { loadBuiltins } from '../../state/store';
import { BoardSheet } from '../../screens/game/Table';
import { finaleDone } from '../../screens/game/Finale';
import { Band, LookPair, seatNo, type TableState } from '../../screens/game/parts';
import { onlineBack, onlineSecret } from '../../screens/online-flag';
import type { BunkerView } from '../logic';
import { openBunkerOnline, type BunkerOnline } from '../store';
import { Lobby } from './Lobby';
import { Briefing, Deal, Discussion, OwnDossier, RoundStart, Turn, Waiting } from './Round';
import { Ballot, Excluded, Finale, Result, Tie } from './Vote';
import type { SceneProps } from './common';
import './online.css';

/** The loader's entry: opens the one store, wires the app lifecycle, returns the screen. */
export async function loadOnline() {
  const b = await openBunkerOnline();
  installLifecycle(b);
  trackRoom('bunker', b.net);
  return function OnlineRoute() {
    return <OnlineScreen b={b} />;
  };
}

let lifecycle = false;
function installLifecycle(b: BunkerOnline): void {
  if (lifecycle) return;
  lifecycle = true;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') b.net.appPaused();
    else b.net.appResumed();
  });
  // The network came back: reconnect now rather than after the backoff.
  window.addEventListener('online', () => b.net.appResumed());
}

/** The privacy line at the entry: once per app run. */
const privacySeen = signal(false);

/* ─────────────────────────── The screen ─────────────────────────── */

export function OnlineScreen({ b }: { b: BunkerOnline }) {
  const net = b.net;
  const phase = net.phase.value;
  const view = b.view.value;
  const [leaveAsk, setLeaveAsk] = useState(false);
  const [connOpen, setConnOpen] = useState(false);
  const inRoom = phase === 'joined' || phase === 'searching';
  const inGame = phase === 'joined' && !!view?.game;
  const seated = inGame && view!.mySeat >= 0;

  useEffect(() => void loadBuiltins(), []);
  // No screenshots while this phone's dossier can be on screen (FLAG_SECURE, iOS cover).
  useEffect(() => {
    onlineSecret.value = seated;
  }, [seated]);
  useEffect(
    () => () => {
      onlineSecret.value = false;
      onlineBack.handle = null;
    },
    [],
  );
  // The system back button: in a room it asks before leaving.
  onlineBack.handle = () => {
    if (!inRoom) return true;
    document.documentElement.classList.remove('role-open');
    window.dispatchEvent(new Event('blur'));
    setLeaveAsk(true);
    return false;
  };
  useNotices(b.shell);
  useWakeLock(inGame && view!.phase !== 'finale');

  const onConn = () => setConnOpen(true);
  const onLeave = () => setLeaveAsk(true);
  let body: ComponentChildren;
  if (phase === 'idle' || phase === 'failed') body = <Entry shell={b.shell} game="bunker" privacy={!privacySeen.value} onPrivacySeen={() => (privacySeen.value = true)} />;
  else if (phase === 'searching' || !view) body = <Searching shell={b.shell} onLeave={onLeave} />;
  else if (!view.game) body = <Lobby b={b} v={view} onLeave={onLeave} onConn={onConn} />;
  else body = <Game b={b} v={view} g={view.game} onConn={onConn} onLeave={onLeave} key={view.no} />;

  return (
    <Screen name="online" game="bunker" stage={inGame} bright={inGame && finaleDone(view!.game!)}>
      {body}
      <ConnSheet shell={b.shell} open={connOpen} onClose={() => setConnOpen(false)} onLeave={onLeave} />
      <LeaveDialog
        open={leaveAsk}
        onClose={() => setLeaveAsk(false)}
        onLeave={() => {
          setLeaveAsk(false);
          void net.leave();
        }}
      />
      <AskPrompt shell={b.shell} />
    </Screen>
  );
}

/* ─────────────────────────── The game shell ─────────────────────────── */

function Game({ b, v, g, onConn, onLeave }: { b: BunkerOnline; v: BunkerView; g: BunkerGame; onConn: () => void; onLeave: () => void }) {
  const admin = b.net.amAdmin.value;
  const s: TableState = { game: g, names: v.names };
  const [board, setBoard] = useState(false);
  const [mine, setMine] = useState(false);
  const [menu, setMenu] = useState(false);
  const [person, setPerson] = useState<Member | null>(null);
  const seated = v.mySeat >= 0;
  const over = g.phase === 'finale';

  // «Моє досьє» is a layer over the table: back closes it first.
  const open = useRef(false);
  const closeMine = () => {
    document.documentElement.classList.remove('role-open');
    open.current = false;
    setMine(false);
  };
  useEffect(() => {
    if (!mine) return;
    open.current = true;
    return pushLayer(() => {
      if (!open.current) return false;
      closeMine();
      return true;
    });
  }, [mine]);
  useEffect(() => {
    window.scrollTo(0, 0);
    // My own turn comes with its own cover; the finale is public.
    if (mine && (over || (g.phase === 'turn' && g.turn === v.mySeat))) closeMine();
  }, [v.step]);

  // One ⋯ in the corner: the admin's opens the game's menu (the connection is in it), and the
  // connection stands beside it only when something is wrong with it.
  const st = b.net.status.value;
  const trouble = st.lost || st.host === 'waiting' || st.clockIssue;
  const band = (meta = '', clock?: ComponentChildren) => (
    <Band
      meta={seated ? (meta ? t('bunker.online.band', { meta, seat: seatNo(v.mySeat) }) : seatNo(v.mySeat)) : meta}
      clock={clock}
      end={(trouble || !admin) && <ConnBadge shell={b.shell} onClick={onConn} />}
      onMenu={admin ? () => setMenu(true) : undefined}
    />
  );
  const tools = <LookPair onBoard={() => setBoard(true)} onMine={seated ? () => setMine(true) : undefined} />;
  const p: SceneProps = { b, v, g, s, admin, band, tools };

  let body: ComponentChildren;
  // An admin who joined later still leads the game, without a seat.
  if (!seated && !over && !admin) body = <Waiting p={p} onBoard={() => setBoard(true)} onLeave={onLeave} />;
  else if (mine && v.mine) body = <OwnDossier v={v} band={band()} onHidden={closeMine} onBack={closeMine} />;
  else
    switch (v.phase) {
      case 'briefing':
        body = <Briefing p={p} />;
        break;
      case 'deal':
        body = <Deal p={p} />;
        break;
      case 'roundStart':
        body = <RoundStart p={p} />;
        break;
      case 'turn':
        body = <Turn p={p} key={`${g.round}-${g.turn}`} />;
        break;
      case 'discussion':
        body = <Discussion p={p} key={g.round} />;
        break;
      case 'vote':
        body = v.vote?.open ? <Ballot p={p} key={v.step} /> : <Result p={p} key={v.step} />;
        break;
      case 'tie':
        body = <Tie p={p} />;
        break;
      case 'excluded':
        body = <Excluded p={p} />;
        break;
      case 'finale':
        body = <Finale p={p} onBoard={() => setBoard(true)} />;
        break;
      default:
        body = null;
    }

  return (
    <>
      {body}
      <BoardSheet s={s} open={board} onClose={() => setBoard(false)} allOpen={finaleDone(g)} />
      {admin && <AdminSheet p={p} open={menu} onClose={() => setMenu(false)} onPerson={setPerson} onConn={onConn} />}
      <PersonSheet shell={b.shell} member={person} onClose={() => setPerson(null)} />
    </>
  );
}

/* ─────────────────────────── The admin's menu ─────────────────────────── */

type Ask = 'skip' | 'finish' | 'lobby';

function AdminSheet({ p, open, onClose, onPerson, onConn }: { p: SceneProps; open: boolean; onClose: () => void; onPerson: (m: Member) => void; onConn: () => void }) {
  const { b, v, g } = p;
  const [ask, setAsk] = useState<null | Ask>(null);
  const run = (f: () => void) => () => {
    onClose();
    f();
  };
  const early = g.phase === 'briefing' || g.phase === 'deal';
  const voting = g.phase === 'vote' || (g.phase === 'tie' && g.vote?.lot === null);
  const asks: Record<Ask, { title: string; body: string; yes: string; run: () => void }> = {
    skip: { title: t('bunker.turn.skipTitle'), body: t('bunker.turn.skipBody'), yes: t('bunker.turn.skip'), run: b.skip },
    finish: { title: t('bunker.leave.finishTitle'), body: t('bunker.leave.finishBody'), yes: t('bunker.leave.finishYes'), run: b.finish },
    lobby: { title: t('bunker.online.admin.toLobbyTitle'), body: t('bunker.online.admin.toLobbyBody'), yes: t('bunker.online.admin.toLobby'), run: b.toLobby },
  };
  const item = (label: string, f: () => void) => (
    <Button block onClick={run(f)}>
      {label}
    </Button>
  );
  const seatOf = (m: Member) => {
    const seat = v.seats.find((x) => x.pid === m.pid)?.seat;
    return seat === undefined ? '' : seatNo(seat);
  };
  return (
    <>
      <Sheet open={open} onClose={onClose} title={t('bunker.online.admin.title')}>
        <div class="menu-list">
          {g.phase === 'turn' && item(t('bunker.turn.skip'), () => setAsk('skip'))}
          {voting && item(t('bunker.vote.back'), b.back)}
          {early && item(t('bunker.online.admin.toLobby'), () => setAsk('lobby'))}
          {!early && g.phase !== 'finale' && item(t('bunker.leave.finish'), () => setAsk('finish'))}
          {item(t('core.online.connTitle'), onConn)}
        </div>
        <PeopleList shell={b.shell} admin onMe={() => {}} onPerson={(m) => run(() => onPerson(m))()} note={seatOf} />
      </Sheet>
      <Dialog
        open={ask !== null}
        title={ask ? asks[ask].title : ''}
        onClose={() => setAsk(null)}
        actions={[
          {
            label: ask ? asks[ask].yes : '',
            kind: 'primary',
            onClick: () => {
              const a = ask;
              setAsk(null);
              if (a) asks[a].run();
            },
          },
          { label: t('core.common.cancel'), kind: 'secondary', onClick: () => setAsk(null) },
        ]}
      >
        <p>{ask && asks[ask].body}</p>
      </Dialog>
    </>
  );
}
