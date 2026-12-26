/**
 * Online «Бункер» screens (docs/concepts/09-bunker.md §3.2). Loaded on demand by
 * screens/OnlineLazy.tsx; never part of the offline bundle.
 *
 * One route (`bunker/online`) shows whatever the room is doing: entry → searching → lobby →
 * briefing → deal → rounds → finale → lobby. The public scenes are the offline ones; every phone
 * adds only its own dossier, which opens with a tap and always starts covered, also after a reload.
 */
import { useEffect, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import type { Member, NetStore } from '../../../../core/net/store';
import { RoomScreen } from '../../../../core/screens/online/Room';
import { AdminMenu } from '../../../../core/screens/online/AdminMenu';
import { useOwnLayer } from '../../../../core/screens/online/OwnCard';
import { ConnBadge, keepInRoom, PersonSheet, Trouble, troubleWith } from '../../../../core/screens/online/Shared';
import { trackRoom } from '../../../../core/state/join';
import { t } from '../../../../core/i18n';
import type { BunkerGame } from '../../logic/engine';
import { loadBuiltins } from '../../state/store';
import { BoardSheet } from '../../screens/game/Table';
import { finaleDone } from '../../screens/game/Finale';
import { Band, LookPair, seatNo, type TableState } from '../../screens/game/parts';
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
  keepInRoom(b.net);
  trackRoom('bunker', b.net);
  return function OnlineRoute() {
    return <OnlineScreen b={b} />;
  };
}

/* ─────────────────────────── The screen ─────────────────────────── */

export function OnlineScreen({ b }: { b: BunkerOnline }) {
  const view = b.view.value;
  const game = view?.game;
  useEffect(() => void loadBuiltins(), []);
  return (
    <RoomScreen
      shell={b.shell}
      ready={!!view}
      stage={!!game}
      secret={!!game && view!.mySeat >= 0}
      awake={!!game && view!.phase !== 'finale'}
      bright={!!game && finaleDone(game)}
    >
      {({ onConn, onLeave }) => {
        if (!view) return null;
        if (!game) return <Lobby b={b} v={view} onLeave={onLeave} onConn={onConn} />;
        return <Game b={b} v={view} g={game} onConn={onConn} onLeave={onLeave} key={view.no} />;
      }}
    </RoomScreen>
  );
}

/* ─────────────────────────── The game shell ─────────────────────────── */

function Game({ b, v, g, onConn, onLeave }: { b: BunkerOnline; v: BunkerView; g: BunkerGame; onConn: () => void; onLeave: () => void }) {
  const admin = b.net.amAdmin.value;
  const s: TableState = { game: g, names: v.names };
  const [board, setBoard] = useState(false);
  const mine = useOwnLayer();
  const [menu, setMenu] = useState(false);
  const [person, setPerson] = useState<Member | null>(null);
  const seated = v.mySeat >= 0;
  const over = g.phase === 'finale';

  useEffect(() => {
    window.scrollTo(0, 0);
    // My own turn comes with its own cover; the finale is public.
    if (mine.open && (over || (g.phase === 'turn' && g.turn === v.mySeat))) mine.close();
  }, [v.step]);

  // One button in the corner, with the room's code on it: the admin's opens the game's menu, where the
  // connection is too.
  const trouble = troubleWith(b.net as NetStore<unknown>);
  const band = (meta = '', clock?: ComponentChildren) => (
    <Band
      meta={seated ? (meta ? t('bunker.online.band', { meta, seat: seatNo(v.mySeat) }) : seatNo(v.mySeat)) : meta}
      clock={clock}
      said={trouble && <Trouble shell={b.shell} />}
      end={<ConnBadge shell={b.shell} onClick={admin ? () => setMenu(true) : onConn} menu={admin ? t('bunker.round.menu') : undefined} />}
    />
  );
  const tools = <LookPair onBoard={() => setBoard(true)} onMine={seated ? mine.show : undefined} />;
  const p: SceneProps = { b, v, g, s, admin, band, tools };

  let body: ComponentChildren;
  // An admin who joined later still leads the game, without a seat.
  if (!seated && !over && !admin) body = <Waiting p={p} onBoard={() => setBoard(true)} onLeave={onLeave} />;
  else if (mine.open && v.mine) body = <OwnDossier v={v} band={band()} onHidden={mine.close} onBack={mine.close} />;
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

function AdminSheet({ p, open, onClose, onPerson, onConn }: { p: SceneProps; open: boolean; onClose: () => void; onPerson: (m: Member) => void; onConn: () => void }) {
  const { b, v, g } = p;
  const early = g.phase === 'briefing' || g.phase === 'deal';
  const voting = g.phase === 'vote' || (g.phase === 'tie' && g.vote?.lot === null);
  return (
    <AdminMenu
      shell={b.shell}
      title={t('bunker.online.admin.title')}
      open={open}
      onClose={onClose}
      onPerson={onPerson}
      onConn={onConn}
      items={[
        g.phase === 'turn' && { label: t('bunker.turn.skip'), run: b.skip, ask: { title: t('bunker.turn.skipTitle'), body: t('bunker.turn.skipBody'), yes: t('bunker.turn.skip') } },
        voting && { label: t('bunker.vote.back'), run: b.back },
        early && { label: t('bunker.online.admin.toLobby'), run: b.toLobby, ask: { title: t('bunker.online.admin.toLobbyTitle'), body: t('bunker.online.admin.toLobbyBody'), yes: t('bunker.online.admin.toLobby') } },
        !early && g.phase !== 'finale' && { label: t('bunker.leave.finish'), run: b.finish, ask: { title: t('bunker.leave.finishTitle'), body: t('bunker.leave.finishBody'), yes: t('bunker.leave.finishYes') } },
      ]}
      note={(m) => {
        const seat = v.seats.find((x) => x.pid === m.pid)?.seat;
        return seat === undefined ? '' : seatNo(seat);
      }}
    />
  );
}
