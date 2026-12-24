/**
 * Online «Мафія» (concept docs/concepts/10-mafia-online.md §4, §5, §8, §10). Loaded on demand by
 * screens/OnlineLazy.tsx; never part of the offline bundle.
 *
 * One route (`mafia/online`) shows whatever the room is doing: entry → searching → lobby → deal →
 * (night) → morning → last words → day → vote → … → end → lobby. Screens read only the public view
 * and this phone's own slice: never another player's role beyond what the rules reveal to all.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { signal } from '@preact/signals';
import { openMafiaOnline, type MafiaOnline } from '../store';
import { narration, timerLine, type MafiaRoomPhase, type MafiaSlice, type MafiaView } from '../logic';
import { queue, setVoiceEnabled, stopVoice, unlockVoice } from '../../voice';
import type { Member } from '../../../../core/net/store';
import { Button, Dialog, Screen, Toggle } from '../../../../core/ui/components';
import { useWakeLock } from '../../../../core/ui/device';
import { t } from '../../../../core/i18n';
import { AskPrompt, Band, ConnSheet, Entry, LeaveDialog, PersonSheet, Searching, useNotices } from '../../../../core/screens/online/Shared';
import { trackRoom } from '../../../../core/state/join';
import { Town } from '../../drawings';
import { useNightfall } from '../../screens/nightfall';
import { onlineBack, onlineSecret } from '../../screens/online-flag';
import { AdminMenu, AdminNext, MakeHostButton, RemoveButton, ReseatButton } from './Admin';
import { Lobby } from './Lobby';
import { NightForm } from './NightForm';
import { MyRole, OwnCard } from './Own';
import { phaseLine } from './said';
import { Clock, Day, End, Kamikaze, lights, News, Speech, VoteStep } from './Steps';
import './online.css';

/** The loader's entry: opens the one store, wires the app lifecycle, returns the screen. */
export async function loadOnline() {
  const m = await openMafiaOnline();
  installLifecycle(m);
  trackRoom('mafia', m.net);
  return function OnlineRoute() {
    return <OnlineScreen m={m} />;
  };
}

let lifecycle = false;
function installLifecycle(m: MafiaOnline): void {
  if (lifecycle) return;
  lifecycle = true;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') m.net.appPaused();
    else m.net.appResumed();
  });
  window.addEventListener('online', () => m.net.appResumed());
}

/** The privacy line at the entry: once per app run (Spy keeps its own note). */
const privacySeen = signal(false);

export function OnlineScreen({ m }: { m: MafiaOnline }) {
  const net = m.net;
  const phase = net.phase.value;
  const view = m.view.value;
  const slice = m.slice.value;
  const [leaveAsk, setLeaveAsk] = useState(false);
  const [connOpen, setConnOpen] = useState(false);
  const inRoom = phase === 'joined' || phase === 'searching';
  const inGame = phase === 'joined' && !!view && view.phase !== 'lobby';
  const seated = inGame && !!view && view.mySeat >= 0;
  const over = inGame && view!.phase === 'end';
  useWakeLock(inGame && !over);
  useNightfall(inGame && view!.phase === 'night');

  // No screenshots while this phone's role can be on screen (FLAG_SECURE, iOS cover).
  useEffect(() => {
    onlineSecret.value = seated;
  }, [seated]);
  useEffect(() => {
    // The first tap on the online screen lets the narrator speak later (iOS, concept §8).
    document.addEventListener('pointerdown', unlockOnce, { capture: true });
    return () => {
      document.removeEventListener('pointerdown', unlockOnce, { capture: true });
      onlineSecret.value = false;
      onlineBack.handle = null;
    };
  }, []);
  onlineBack.handle = () => {
    if (!inRoom) return true;
    document.documentElement.classList.remove('role-open');
    window.dispatchEvent(new Event('blur'));
    setLeaveAsk(true);
    return false;
  };
  useNotices(m.shell);
  useNarrator(m, inGame ? view : null);

  const leave = () => {
    setLeaveAsk(false);
    void net.leave();
  };
  const onConn = () => setConnOpen(true);
  const onLeave = () => setLeaveAsk(true);

  let body: ComponentChildren;
  if (phase === 'idle' || phase === 'failed') body = <Entry shell={m.shell} game="mafia" privacy={!privacySeen.value} onPrivacySeen={() => (privacySeen.value = true)} />;
  else if (phase === 'searching' || !view) body = <Searching shell={m.shell} onLeave={onLeave} />;
  else if (view.phase === 'lobby') body = <Lobby m={m} v={view} onLeave={onLeave} onConn={onConn} />;
  else body = <Game m={m} v={view} slice={slice} onConn={onConn} onLeave={onLeave} />;

  return (
    <Screen name="online" game="mafia" stage={inGame} bright={over}>
      {body}
      <ConnSheet shell={m.shell} open={connOpen} onClose={() => setConnOpen(false)} onLeave={onLeave}>
        {view?.settings && speaksHere(m, view) !== 'off' && <Toggle checked={!m.localMute.value} onChange={(on) => m.setLocalMute(!on)} label={t('mafia.online.voice.local')} />}
      </ConnSheet>
      <LeaveDialog open={leaveAsk} onClose={() => setLeaveAsk(false)} onLeave={leave} />
      <AskPrompt shell={m.shell} />
    </Screen>
  );
}

/* ─────────────────────────── The narrator (concept §8) ─────────────────────────── */

let unlocked = false;
function unlockOnce(): void {
  if (unlocked) return;
  unlocked = true;
  unlockVoice();
}

/**
 * Does the narrator speak on this phone: 'on', 'muted' (the phone's own mute) or 'off' (the room's
 * setting is off, or «Лише на телефоні адміна» and this is not the admin's or acting admin's phone).
 */
function speaksHere(m: MafiaOnline, v: MafiaView): 'on' | 'muted' | 'off' {
  const where = v.settings?.voice ?? 'off';
  if (where === 'off' || (where === 'admin' && !m.net.amAdmin.value)) return 'off';
  return m.localMute.value ? 'muted' : 'on';
}

/**
 * Phase lines from the allow-list, once per deal and phase counter (a resent snapshot, a reload or
 * a host change never repeats one), and the day timer's last minute and seconds.
 */
function useNarrator(m: MafiaOnline, v: MafiaView | null): void {
  const prev = useRef<{ key: string; phase: MafiaRoomPhase } | null>(null);
  const left = useRef<{ key: string; ms: number } | null>(null);
  const key = v?.gid ? `${v.gid}:${v.step}` : '';
  const on = !!v && speaksHere(m, v) === 'on';
  useEffect(() => {
    if (!v || !key || prev.current?.key === key) return;
    const before = prev.current?.phase ?? null;
    prev.current = { key, phase: v.phase };
    if (!on || m.voiced(key)) return;
    m.markVoiced(key);
    const ids = narration(v, before);
    if (!ids.length) return;
    setVoiceEnabled(true);
    void queue(ids);
  }, [key, on]);
  // A muted phone stops at once.
  useEffect(() => {
    if (!on) stopVoice();
  }, [on]);
  // The day timer: one minute, ten seconds, time is up.
  const tm = v?.phase === 'day' ? v.timer : null;
  const ms = tm && tm.running ? tm.ends - m.now.value : null;
  useEffect(() => {
    if (ms === null || !key) {
      left.current = null;
      return;
    }
    const was = left.current?.key === key ? left.current.ms : Infinity;
    left.current = { key, ms };
    const line = timerLine(was, ms);
    if (!line || !on) return;
    const k = `${key}:${line}`;
    if (m.voiced(k)) return;
    m.markVoiced(k);
    setVoiceEnabled(true);
    void queue([line]);
  }, [ms === null ? null : Math.ceil(ms / 1000), key]);
}

/* ─────────────────────────── The game ─────────────────────────── */

function Game({ m, v, slice, onConn, onLeave }: { m: MafiaOnline; v: MafiaView; slice: MafiaSlice | null; onConn: () => void; onLeave: () => void }) {
  const [roleOpen, setRoleOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [person, setPerson] = useState<Member | null>(null);
  const seated = v.mySeat >= 0;
  const live = v.phase !== 'end';
  const st = m.net.status.value;
  // One ⋯: the admin's has the room's sheet inside. With a trouble on the line it is always that sheet.
  const fine = !st.lost && st.host !== 'waiting' && !st.clockIssue;
  const band = (
    <Band shell={m.shell} meta={phaseLine(v)} onConn={m.net.amAdmin.value && live && fine ? () => setMenuOpen(true) : onConn}>
      {seated && slice && live && v.phase !== 'deal' && (
        <button type="button" class="chip mo-myrole" onClick={() => setRoleOpen(true)}>
          {t('mafia.online.card.myRole')}
        </button>
      )}
    </Band>
  );

  const step = { m, v, slice, band };
  let body: ComponentChildren;
  if (m.lock.value.locked && live) body = <Locked m={m} band={band} />;
  else if (!seated && live) body = <Aside v={v} band={band} title={t('mafia.online.spectator')} lead={t('mafia.online.spectatorLead')} />;
  else if (v.phase === 'deal') body = <Deal {...step} />;
  else if (v.phase === 'night')
    body = v.meAlive && slice?.asks?.length && v.sched ? <NightForm m={m} v={v} slice={slice} band={band} key={`${v.gid}-${v.night}`} /> : <Aside v={v} band={band} title={t('mafia.online.out')} lead={t('mafia.online.outLead')} />;
  else if (v.phase === 'news') body = <News {...step} />;
  else if (v.phase === 'kamikaze') body = <Kamikaze {...step} />;
  else if (v.phase === 'last' || v.phase === 'defence') body = <Speech {...step} />;
  else if (v.phase === 'day') body = <Day {...step} />;
  else if (v.phase === 'vote') body = <VoteStep {...step} />;
  else body = <End {...step} onLeave={onLeave} />;

  return (
    <>
      {body}
      {roleOpen && slice && live && <MyRole v={v} slice={slice} onClose={() => setRoleOpen(false)} />}
      <AdminMenu m={m} v={v} open={menuOpen} onClose={() => setMenuOpen(false)} onPerson={setPerson} onRoom={onConn} />
      <PersonSheet shell={m.shell} member={person} onClose={() => setPerson(null)}>
        {person && <MakeHostButton m={m} v={v} member={person} onDone={() => setPerson(null)} />}
        {person && <ReseatButton m={m} v={v} pid={person.pid} onDone={() => setPerson(null)} />}
        {person && <RemoveButton m={m} v={v} pid={person.pid} onDone={() => setPerson(null)} />}
      </PersonSheet>
    </>
  );
}

/** The game is locked: the phones that hold it are gone (concept §2.4.6). Every phone waits; the admin can end it. */
function Locked({ m, band }: { m: MafiaOnline; band: ComponentChildren }) {
  const [ask, setAsk] = useState(false);
  const names = m.lock.value.holders;
  return (
    <div class="play">
      {band}
      <div class="online__body online__body--center" aria-live="polite">
        <h1 class="big">{t('mafia.online.lock.title')}</h1>
        <p class="lead" dir="auto">
          {t('mafia.online.lock.waiting', { names: names.join(t('mafia.online.lock.or')) })}
        </p>
      </div>
      <div class="dock">
        {m.net.amAdmin.value && (
          <Button block onClick={() => setAsk(true)}>
            {t('mafia.online.lock.abandon')}
          </Button>
        )}
      </div>
      <Dialog
        open={ask}
        title={t('mafia.online.lock.abandonConfirm')}
        onClose={() => setAsk(false)}
        actions={[
          {
            label: t('mafia.online.lock.abandon'),
            kind: 'danger',
            onClick: () => {
              setAsk(false);
              m.abandon();
            },
          },
          { label: t('core.common.cancel'), kind: 'secondary', onClick: () => setAsk(false) },
        ]}
      >
        <p>{t('mafia.online.lock.abandonBody')}</p>
      </Dialog>
    </div>
  );
}

/** A phone that only watches: somebody who is out at night, or who came after the deal. */
function Aside({ v, band, title, lead }: { v: MafiaView; band: ComponentChildren; title: string; lead: string }) {
  const night = v.phase === 'night';
  return (
    <div class="play mg-day">
      {band}
      <div class="mg-mid">
        {night && <Clock v={v} />}
        <div>
          <h1 class="big">{title}</h1>
          <p class="lead">{lead}</p>
        </div>
      </div>
      <Town lit={lights(v)} night={night} />
      <div class="dock" />
    </div>
  );
}

/** The deal this phone last opened its card for (a re-deal of the same round is said aloud, §2.4.7). */
let shownDeal: { round: number; gid: string } | null = null;

function Deal({ m, v, slice, band }: { m: MafiaOnline; v: MafiaView; slice: MafiaSlice | null; band: ComponentChildren }) {
  const me = v.seats[v.mySeat];
  const [again, setAgain] = useState(false);
  // The cards open only once the deal is durable: a deal applied twice would give other roles.
  if (!v.ready || (!slice && !me?.seen)) {
    return (
      <div class="play">
        {band}
        <div class="online__body online__body--center" aria-live="polite">
          <h1 class="big">{t('mafia.online.card.dealing')}</h1>
        </div>
      </div>
    );
  }
  const reDealt = !!shownDeal && shownDeal.round === v.round && shownDeal.gid !== v.gid;
  if (slice && (!me?.seen || again)) {
    return (
      <OwnCard
        v={v}
        slice={slice}
        band={band}
        note={reDealt ? t('mafia.online.card.reDealt') : undefined}
        onHidden={() => {
          if (v.gid) shownDeal = { round: v.round, gid: v.gid };
          if (!me?.seen) m.seen();
          setAgain(false);
        }}
      />
    );
  }
  const waiting = v.seats.filter((s) => !s.seen && s.present).map((s) => s.name);
  return (
    <div class="play">
      {band}
      <div class="mg-mid">
        <div>
          <h1 class="big">{t('mafia.online.card.seenCount', { seen: v.seen, total: v.seats.length })}</h1>
          {waiting.length > 0 && (
            <p class="lead" dir="auto">
              {t('mafia.online.card.waitingFor', { names: waiting.join(', ') })}
            </p>
          )}
        </div>
      </div>
      <Town lit={v.seats.map((s) => s.seen)} />
      <div class="dock">
        <Button block onClick={() => setAgain(true)}>
          {t('mafia.online.card.myRole')}
        </Button>
        {m.net.amAdmin.value && <AdminNext m={m} v={v} />}
      </div>
    </div>
  );
}
