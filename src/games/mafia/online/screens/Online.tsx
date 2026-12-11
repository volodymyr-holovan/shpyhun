/**
 * Online «Мафія» screens (concept docs/concepts/10-mafia-online.md §4, §5, §8, §10; stages M0–M4). Loaded on
 * demand by screens/OnlineLazy.tsx; never part of the offline bundle.
 *
 * One route (`mafia/online`) shows whatever the room is doing: entry → searching → lobby → deal →
 * (night) → morning → last words → day → vote → … → end → lobby. Screens read only the public view
 * and this phone's own slice: never another player's role beyond what the rules reveal to all.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { signal } from '@preact/signals';
import { openMafiaOnline, type MafiaOnline } from '../store';
import { NOBODY, NOT_VOTING, OFFLINE, NO_BALLOT, NIGHT_SECONDS, ONLINE_MAX, ONLINE_MIN, RES, inMask, narration, noteParts, roleOfCode, timerLine, type AskKind, type ClosedVote, type MafiaRoomPhase, type MafiaSlice, type MafiaView, type SeatView, type VoiceWhere } from '../logic';
import { queue, setVoiceEnabled, stopVoice, unlockVoice } from '../../voice';
import type { Member } from '../../../../core/net/store';
import { Button, Dialog, FitText, IconButton, Screen, Sheet, toast } from '../../../../core/ui/components';
import { Icon } from '../../../../core/ui/icons';
import { useReveal, RevealPad, GuardedButton, PASS_MIN_VIEW_MS, PASS_AFTER_RELEASE_MS } from '../../../../core/ui/deal';
import { navigate } from '../../../../core/ui/nav';
import { copyText, shareText } from '../../../../core/platform/platform';
import { t, tn, type TextKey } from '../../../../core/i18n';
import { AskPrompt, Band, ConnSheet, Entry, LeaveDialog, NameSheet, PersonSheet, SEP, Searching, formatClock, useNotices } from '../../../../core/screens/online/Shared';
import { artUrl } from '../../art';
import { isMafia, type RoleId } from '../../logic/roles';
import { setup } from '../../state/store';
import { onlineBack, onlineSecret } from '../../screens/online-flag';
import './online.css';

/** The loader's entry: opens the one store, wires the app lifecycle, returns the screen. */
export async function loadOnline() {
  const m = await openMafiaOnline();
  installLifecycle(m);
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

/* ─────────────────────────── Helpers ─────────────────────────── */

const roleName = (r: RoleId | null) => (r ? t(`mafia.roles.${r}.name`) : t('mafia.game.morning.roleHidden'));

function seatName(v: MafiaView, seat: number | null | undefined): string {
  return seat === null || seat === undefined ? '' : (v.seats[seat]?.name ?? '');
}

/** The band's status line: the phase in the game's words. */
function phaseLine(v: MafiaView): string {
  switch (v.phase) {
    case 'lobby':
      return t('mafia.online.phase.lobby');
    case 'deal':
      return t('mafia.online.phase.deal');
    case 'night':
      return v.night === 0 ? t('mafia.game.night.acquaintance') : t('mafia.game.night.title', { n: v.night });
    case 'end':
      return t('mafia.online.phase.end');
    default:
      return t('mafia.game.day.title', { n: v.day });
  }
}

/* ─────────────────────────── The screen ─────────────────────────── */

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
  if (phase === 'idle' || phase === 'failed') body = <Entry shell={m.shell} privacy={!privacySeen.value} onPrivacySeen={() => (privacySeen.value = true)} />;
  else if (phase === 'searching' || !view) body = <Searching shell={m.shell} onLeave={onLeave} frame={(c) => <section class="mo-panel">{c}</section>} />;
  else if (view.phase === 'lobby') body = <Lobby m={m} v={view} onLeave={onLeave} onConn={onConn} />;
  else body = <Game m={m} v={view} slice={slice} onConn={onConn} onLeave={onLeave} />;

  return (
    <Screen name="online" game="mafia" dark>
      {body}
      <ConnSheet shell={m.shell} open={connOpen} onClose={() => setConnOpen(false)} onLeave={onLeave}>
        {view?.settings && speaksHere(m, view) !== 'off' && <LocalMute m={m} />}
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

/** «Звук на цьому телефоні»: in the connection sheet, every phone. */
function LocalMute({ m }: { m: MafiaOnline }) {
  const on = !m.localMute.value;
  return (
    <div class="mo-adminrow mo-mute">
      <span class="field-label">{t('mafia.online.voice.local')}</span>
      <div class="mo-seg" role="radiogroup" aria-label={t('mafia.online.voice.local')}>
        {[true, false].map((x) => (
          <button key={String(x)} type="button" role="radio" aria-checked={on === x} class={['chip', on === x && 'is-on'].filter(Boolean).join(' ')} onClick={() => m.setLocalMute(!x)}>
            {x ? t('mafia.online.voice.localOn') : t('mafia.online.voice.localOff')}
          </button>
        ))}
      </div>
    </div>
  );
}

const VOICE_WHERE: readonly VoiceWhere[] = ['all', 'admin', 'off'];

/* ─────────────────────────── Lobby ─────────────────────────── */

function Lobby({ m, v, onLeave, onConn }: { m: MafiaOnline; v: MafiaView; onLeave: () => void; onConn: () => void }) {
  const net = m.net;
  const code = net.code.value ?? '';
  const admin = net.amAdmin.value;
  const members = net.members.value;
  const [person, setPerson] = useState<Member | null>(null);
  const [nameOpen, setNameOpen] = useState(false);
  const n = members.length;

  // The admin's offline Mafia setup is the room's settings: push every change (and the night length).
  const setupNow = setup.value;
  const night = m.nightSec.value;
  const voiceWhere = m.voice.value;
  const [voiceOpen, setVoiceOpen] = useState(false);
  // A reloaded admin phone starts from the room's own choices, so it never pushes defaults over them.
  useEffect(() => {
    const st = m.net.room.value?.game.settings;
    if (st) {
      m.voice.value = st.voice;
      m.nightSec.value = st.nightSec;
    }
  }, []);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (admin) m.pushSettings();
  }, [setupNow, night, voiceWhere, admin, n]);

  const share = () => {
    void shareText(t('core.online.share'), t('mafia.online.shareText', { code })).then((r) => {
      if (r === 'copied') toast(t('core.online.copied'));
    });
  };
  const copy = () => {
    void copyText(code).then((ok) => ok && toast(t('core.online.copied')));
  };
  const s = v.settings;
  const l = v.lineup;
  const summary = s
    ? [
        t('mafia.home.summaryMafia', { n: l?.mafia ?? 1 }),
        s.rules.daySeconds > 0 ? t('mafia.online.lobby.dayTimer', { n: Math.round(s.rules.daySeconds / 60) }) : t('mafia.online.lobby.dayTimerOff'),
      ].join(SEP)
    : '';
  const nameOf = m.shell.nameOf;
  // Two questions a night at a big table: 45 s is too short (TalkBack users; concept §3).
  const tooShort = n > 12 && !!l && l.roles.some((r) => r === 'don' || r === 'journalist' || r === 'cupid');
  useEffect(() => {
    if (tooShort && night === 45) m.nightSec.value = 60;
  }, [tooShort, night]);

  return (
    <div class="stage online-lobby mo-lobby">
      <Band shell={m.shell} meta={t('mafia.online.phase.lobby')} onBack={onLeave} onConn={onConn} />
      <div class="online__body">
        <section class="mo-panel online-codecard">
          <p class="online-code-hero" aria-label={t('core.online.codeLabel')}>
            {code}
          </p>
          <div class="online-codecard__acts">
            <button type="button" class="chip" onClick={copy}>
              <Icon name="copy" />
              {t('core.online.copy')}
            </button>
            <button type="button" class="chip" onClick={share}>
              <Icon name="share" />
              {t('core.online.share')}
            </button>
          </div>
        </section>

        <p class="field-label online__head">{t('mafia.online.lobby.lineup')}</p>
        {l && (
          <>
            <p class="mo-lineup">
              {[...new Set(l.roles)].map((r) => {
                const k = l.roles.filter((x) => x === r).length;
                return `${t(`mafia.roles.${r}.name`)}${k > 1 ? ` ×${k}` : ''}`;
              }).join(SEP)}
            </p>
            {l.skipped.map((x) => (
              <p key={x.role} class="note mo-skipped">
                {t('mafia.online.lobby.skipped', { role: t(`mafia.roles.${x.role}.name`), why: whyText(x.why, n) })}
              </p>
            ))}
            <p class="note mo-summary">{summary}</p>
          </>
        )}
        {s && (
          <p class="note mo-voice">
            {t('mafia.online.lobby.voice', { where: t(`mafia.online.voice.${s.voice}`) })}
            {admin && (
              <>
                {SEP}
                <button type="button" class="link" onClick={() => setVoiceOpen(true)}>
                  {t('mafia.online.lobby.voiceChange')}
                </button>
              </>
            )}
          </p>
        )}
        <p class="note mo-holders">{t('mafia.online.lobby.holders')}</p>
        {admin && (
          <div class="mo-adminrow">
            <span class="field-label">{t('mafia.online.lobby.nightLength')}</span>
            <div class="mo-seg" role="radiogroup" aria-label={t('mafia.online.lobby.nightLength')}>
              {NIGHT_SECONDS.map((sec) => (
                <button
                  key={sec}
                  type="button"
                  role="radio"
                  aria-checked={night === sec}
                  disabled={sec === 45 && tooShort}
                  class={['chip', night === sec && 'is-on'].filter(Boolean).join(' ')}
                  onClick={() => (m.nightSec.value = sec)}
                >
                  {t('mafia.online.lobby.nightSeconds', { n: sec })}
                </button>
              ))}
            </div>
            <button type="button" class="chip" onClick={() => navigate({ name: 'mafia/setup' })}>
              <Icon name="gear" />
              {t('mafia.online.lobby.openSetup')}
            </button>
          </div>
        )}

        <p class="field-label online__head online__head--row">
          <span>{t('core.online.players')}</span>
          <span>{n}</span>
        </p>
        <ul class="people">
          {members.map((mb) => {
            const marks = [mb.me && t('core.online.youMark'), mb.admin && t('core.online.adminMark'), mb.acting && t('core.online.actingMark')].filter(Boolean).join(SEP);
            return (
              <li key={mb.pid} class={`people__row people__row--${mb.presence}`}>
                <button type="button" class="people__btn" disabled={!mb.me && !(admin && !mb.me)} onClick={() => (mb.me ? setNameOpen(true) : setPerson(mb))}>
                  <span class="people__name" dir="auto">
                    {nameOf(mb.pid)}
                    {marks && <small>{marks}</small>}
                  </span>
                  <span class="people__presence">{t(`core.online.presence.${mb.presence}`)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      <div class="dock">
        {v.outdated.length > 0 && <p class="note online__wait">{t('mafia.online.lobby.outdated', { names: v.outdated.join(', ') })}</p>}
        {admin ? (
          m.canDeal.value ? (
            <Button kind="primary" size="lg" block onClick={() => m.deal()}>
              {t('mafia.online.lobby.deal')}
              <span class="btn__count">{tn('core.units.player', n)}</span>
            </Button>
          ) : (
            v.outdated.length === 0 && <p class="note online__wait">{t('mafia.online.lobby.needPlayers', { min: ONLINE_MIN, max: ONLINE_MAX })}</p>
          )
        ) : (
          <p class="note online__wait">{t('core.online.waitingAdmin')}</p>
        )}
      </div>
      <PersonSheet shell={m.shell} member={person} onClose={() => setPerson(null)} />
      <NameSheet shell={m.shell} open={nameOpen} onClose={() => setNameOpen(false)} doneLabel={t('core.common.close')} />
      <Sheet open={voiceOpen} onClose={() => setVoiceOpen(false)} title={t('mafia.online.voice.title')}>
        <div class="online__actions" role="radiogroup" aria-label={t('mafia.online.voice.title')}>
          {VOICE_WHERE.map((w) => (
            <Button
              key={w}
              kind={voiceWhere === w ? 'primary' : 'secondary'}
              block
              role="radio"
              aria-checked={voiceWhere === w}
              onClick={() => {
                m.voice.value = w;
                setVoiceOpen(false);
              }}
            >
              {t(`mafia.online.voice.${w}`)}
            </Button>
          ))}
        </div>
      </Sheet>
    </div>
  );
}

function whyText(w: { why: string; min?: number }, n: number): string {
  switch (w.why) {
    case 'players':
      return t('mafia.setup.why.players', { min: w.min ?? ONLINE_MIN });
    case 'family':
      return t('mafia.setup.why.family');
    case 'maniacSeat':
      return t('mafia.setup.why.maniacSeat');
    case 'needsCommissar':
      return t('mafia.setup.why.needsCommissar');
    default:
      return t('mafia.setup.why.tooMany', { n });
  }
}

/* ─────────────────────────── The game ─────────────────────────── */

function Game({ m, v, slice, onConn, onLeave }: { m: MafiaOnline; v: MafiaView; slice: MafiaSlice | null; onConn: () => void; onLeave: () => void }) {
  const admin = m.net.amAdmin.value;
  const [roleOpen, setRoleOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [person, setPerson] = useState<Member | null>(null);
  const seated = v.mySeat >= 0;
  const band = (
    <Band shell={m.shell} meta={phaseLine(v)} onConn={onConn}>
      {seated && v.phase !== 'deal' && <IconButton icon="eye" label={t('mafia.online.card.myRole')} class="band__end mo-band__btn" onClick={() => setRoleOpen(true)} />}
      {admin && <IconButton icon="more" label={t('mafia.online.admin.open')} class="band__end mo-band__btn" onClick={() => setAdminOpen(true)} />}
    </Band>
  );

  let body: ComponentChildren;
  if (m.lock.value.locked && v.phase !== 'end') body = <Locked m={m} band={band} />;
  else if (!seated && v.phase !== 'end') body = <Spectator v={v} band={band} onLeave={onLeave} />;
  else if (v.phase === 'deal') body = <Deal m={m} v={v} slice={slice} band={band} />;
  else if (v.phase === 'night') body = <NightStep m={m} v={v} slice={slice} band={band} key={`${v.gid}-${v.night}`} />;
  else if (v.phase === 'news') body = <News m={m} v={v} slice={slice} band={band} />;
  else if (v.phase === 'kamikaze') body = <Kamikaze m={m} v={v} band={band} />;
  else if (v.phase === 'last' || v.phase === 'defence') body = <Speech m={m} v={v} band={band} />;
  else if (v.phase === 'day') body = <Day m={m} v={v} slice={slice} band={band} />;
  else if (v.phase === 'vote') body = <VoteStep m={m} v={v} slice={slice} band={band} />;
  else body = <End m={m} v={v} band={band} onLeave={onLeave} />;

  return (
    <>
      {body}
      <Sheet open={roleOpen} onClose={() => setRoleOpen(false)} title={t('mafia.online.card.myRole')}>
        {roleOpen && slice && (
          <div class="mo-recheck">
            <OwnCard v={v} slice={slice} />
            <Notes v={v} slice={slice} />
          </div>
        )}
      </Sheet>
      <AdminSheet m={m} v={v} open={adminOpen} onClose={() => setAdminOpen(false)} onPerson={(p) => setPerson(p)} />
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
    <div class="stage">
      {band}
      <div class="online__body mo-center" aria-live="polite">
        <p class="mo-big">{t('mafia.online.lock.waiting', { names: names.join(t('mafia.online.lock.or')) })}</p>
        <p class="note">{t('mafia.online.lock.ask')}</p>
      </div>
      {m.net.amAdmin.value && (
        <div class="dock">
          <Button kind="secondary" block onClick={() => setAsk(true)}>
            {t('mafia.online.lock.abandon')}
          </Button>
        </div>
      )}
      <Dialog
        open={ask}
        title={t('mafia.online.lock.abandonConfirm')}
        onClose={() => setAsk(false)}
        actions={[
          {
            label: t('mafia.online.lock.abandon'),
            kind: 'primary',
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

/** «Зробити хостом»: while a game runs, only to a phone that holds the roles (concept §2.4.6, §9). */
function MakeHostButton({ m, v, member, onDone }: { m: MafiaOnline; v: MafiaView; member: Member; onDone: () => void }) {
  if (member.host || v.phase === 'end' || !m.lock.value.holderPids.includes(member.pid)) return null;
  return (
    <Button
      kind="secondary"
      block
      onClick={() => {
        m.net.act('room:host', { to: member.pid });
        onDone();
      }}
    >
      {t('mafia.online.admin.makeHost')}
    </Button>
  );
}

/** «Віддати місце»: a spectator's phone takes the seat of a player who is offline (concept §7). */
function ReseatButton({ m, v, pid, onDone }: { m: MafiaOnline; v: MafiaView; pid: string; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const spectator = !v.seats.some((x) => x.pid === pid);
  if (!spectator || v.phase === 'end' || !v.gid) return null;
  const offline = new Set(m.net.members.value.filter((x) => x.presence === 'offline').map((x) => x.pid));
  const free = v.seats.filter((x) => x.alive && (!x.present || offline.has(x.pid)));
  const name = m.shell.nameOf(pid);
  return (
    <>
      <Button kind="secondary" block onClick={() => setOpen(true)}>
        {t('mafia.online.admin.reseat')}
      </Button>
      <Sheet open={open} onClose={() => setOpen(false)} title={t('mafia.online.admin.reseatTitle', { name })}>
        <div class="online__actions">
          {free.length === 0 && <p class="note">{t('mafia.online.admin.reseatNone')}</p>}
          {free.map((x) => (
            <Button
              key={x.seat}
              kind="secondary"
              block
              onClick={() => {
                m.reseat(x.seat, pid);
                setOpen(false);
                onDone();
              }}
            >
              {x.name}
            </Button>
          ))}
        </div>
      </Sheet>
    </>
  );
}

/** «Вивести з гри»: the player leaves the game and stays in the room as a spectator (confirmed). */
function RemoveButton({ m, v, pid, onDone }: { m: MafiaOnline; v: MafiaView; pid: string; onDone: () => void }) {
  const [ask, setAsk] = useState(false);
  const seat = v.seats.find((s) => s.pid === pid);
  if (!seat || !seat.alive || v.phase === 'end') return null;
  return (
    <>
      <Button kind="secondary" block onClick={() => setAsk(true)}>
        {t('mafia.online.admin.remove')}
      </Button>
      <Dialog
        open={ask}
        title={t('mafia.online.admin.removeConfirm', { name: seat.name })}
        onClose={() => setAsk(false)}
        actions={[
          {
            label: t('mafia.online.admin.remove'),
            kind: 'primary',
            onClick: () => {
              m.remove(seat.seat);
              setAsk(false);
              onDone();
            },
          },
          { label: t('core.common.cancel'), kind: 'secondary', onClick: () => setAsk(false) },
        ]}
      >
        <p>{t('mafia.online.admin.removeBody', { name: seat.name })}</p>
      </Dialog>
    </>
  );
}

/* ─────────────────────────── The own card ─────────────────────────── */

/** What this player knows from the start: the family (the Don marked) and who picks the kill, or the partner. */
function knownLine(v: MafiaView, slice: MafiaSlice): string | null {
  const role = roleOfCode(slice.role);
  if (!role) return null;
  if (isMafia(role) && slice.fam) {
    const names = slice.fam.map((x) => (x < 0 ? t('mafia.game.card.donMark', { name: seatName(v, -x - 1) }) : seatName(v, x)));
    const fam = names.length ? t('mafia.game.card.family', { names: names.join(', ') }) : t('mafia.game.card.familyAlone');
    if (!names.length || slice.shooter === undefined || slice.shooter < 0) return fam;
    return `${fam} ${slice.shooter === slice.seat ? t('mafia.online.card.shooterYou') : t('mafia.online.card.shooterIs', { name: seatName(v, slice.shooter) })}`;
  }
  const lover = slice.lover !== undefined ? t('mafia.online.result.pair', { name: seatName(v, slice.lover) }) : null;
  const both = (x: string) => (lover ? `${x} ${lover}.` : x);
  if (role === 'sergeant' && slice.partner !== undefined) return both(t('mafia.game.card.commissarIs', { name: seatName(v, slice.partner) }));
  if (role === 'commissar' && slice.partner !== undefined) return both(t('mafia.game.card.sergeantIs', { name: seatName(v, slice.partner) }));
  return lover;
}

/** A result word inside a line: «Тарас — мафія». */
const lower = (x: string) => x.toLocaleLowerCase('uk');

const RES_WORD: Record<number, TextKey> = {
  [RES.mafia]: 'mafia.game.night.isMafia',
  [RES.notMafia]: 'mafia.game.night.notMafia',
  [RES.commissar]: 'mafia.game.night.isCommissar',
  [RES.notCommissar]: 'mafia.game.night.notCommissar',
  [RES.same]: 'mafia.game.night.sameTeam',
  [RES.diff]: 'mafia.game.night.diffTeam',
};

/** One check-history entry or check result as a line: «Тарас — мафія», «Тарас і Іра — одна команда». */
function checkLine(v: MafiaView, a: number, b: number, res: number): string {
  const word = lower(t(RES_WORD[res] ?? 'mafia.game.night.accepted'));
  return b >= 0 ? t('mafia.online.result.two', { a: seatName(v, a), b: seatName(v, b), res: word }) : t('mafia.online.result.one', { name: seatName(v, a), res: word });
}

/** The private result of the last dawn, line by line (concept §5.5). */
function resultLines(v: MafiaView, slice: MafiaSlice): string[] {
  const res = slice.res ?? [];
  const lines: string[] = [];
  for (let i = 0; i + 1 < res.length; i += 2) {
    const code = res[i]!;
    const seat = res[i + 1]!;
    if (code === RES.same || code === RES.diff) {
      // The journalist's pair is in the newest note.
      const n = [...slice.notes].reverse().map(noteParts).find((x) => x.res === code && x.a === seat);
      lines.push(checkLine(v, seat, n?.b ?? -1, code));
    } else if (RES_WORD[code]) lines.push(checkLine(v, seat, -1, code));
    else if (code === RES.sgtMafia || code === RES.sgtNot) lines.push(t('mafia.online.result.sergeant', { name: seatName(v, seat), res: lower(t(code === RES.sgtMafia ? 'mafia.game.night.isMafia' : 'mafia.game.night.notMafia')) }));
    else if (code === RES.pair) lines.push(t('mafia.online.result.pair', { name: seatName(v, seat) }));
    else if (code === RES.linked) lines.push(t('mafia.online.result.linked'));
    else if (code === RES.noTarget) lines.push(t('mafia.online.result.noTarget'));
    else lines.push(t('mafia.game.night.accepted'));
  }
  return lines;
}

/** «Мої нотатки»: the check history inside the own card (concept §5.5). */
function Notes({ v, slice }: { v: MafiaView; slice: MafiaSlice }) {
  if (!slice.notes.length) return null;
  return (
    <section class="mo-notes" aria-label={t('mafia.online.notes.title')}>
      <p class="field-label">{t('mafia.online.notes.title')}</p>
      <ul>
        {slice.notes.map((n, i) => {
          const x = noteParts(n);
          return (
            <li key={i} dir="auto">
              {checkLine(v, x.a, x.b, x.res)}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function CardFace({ v, slice }: { v: MafiaView; slice: MafiaSlice }) {
  const role = roleOfCode(slice.role) ?? 'civilian';
  const known = knownLine(v, slice);
  return (
    <article class="mcard" aria-label={t(`mafia.roles.${role}.name`)}>
      {artUrl(role) && <img class="mcard__art" src={artUrl(role)} alt="" decoding="sync" draggable={false} />}
      <div class="mcard__text">
        <p class="mcard__who">{seatName(v, slice.seat)}</p>
        <h2 class="mcard__name">{t(`mafia.roles.${role}.name`)}</h2>
        <p class="mcard__short">{t(`mafia.roles.${role}.short`)}</p>
        {known && <p class="mcard__known">{known}</p>}
      </div>
    </article>
  );
}

/**
 * This phone's card: the back with «Показати», the card with «Сховати». On one's own phone there is
 * no pass button; «Сховати» is guarded like one (the opening tap can never hide it), and the card
 * hides when the app loses focus or after a minute untouched.
 */
function OwnCard({ v, slice, onHidden }: { v: MafiaView; slice: MafiaSlice; onHidden?: () => void }) {
  const [guardUntil] = useState(() => performance.now() + 300);
  const r = useReveal({ persist: true, onShow: () => {}, disabledUntil: guardUntil });
  const wasShown = useRef(false);
  useEffect(() => {
    if (r.shown) wasShown.current = true;
    else if (wasShown.current) onHidden?.();
  }, [r.shown]);
  return (
    <div class="mo-card">
      <div class="mg-deal__stage">
        {r.shown ? (
          <div class="mg-deal__card">
            <CardFace v={v} slice={slice} />
          </div>
        ) : (
          <div class="mcard mcard--cover">
            {artUrl('back') && <img class="mcard__art" src={artUrl('back')} alt="" decoding="async" draggable={false} />}
            <div class="mcard__text">
              <p class="mcard__lead">{t('mafia.online.card.lead')}</p>
              <div class="mcard__holder">
                <FitText text={seatName(v, slice.seat)} max={96} min={30} />
              </div>
              <p class="mcard__hint">{t('mafia.online.card.hint')}</p>
            </div>
          </div>
        )}
      </div>
      <div class="mg-deal__controls online__controls">
        {r.shown ? (
          <GuardedButton
            armAt={r.shownAt !== null && r.releasedAt !== null ? Math.max(r.shownAt + PASS_MIN_VIEW_MS, r.releasedAt + PASS_AFTER_RELEASE_MS) : null}
            class="btn btn--primary btn--md btn--block online__hide"
            onTap={() => r.hide()}
          >
            {t('mafia.online.card.hide')}
          </GuardedButton>
        ) : (
          <RevealPad pad={r.padProps} shown={false} pressing={r.pressing} word={t('mafia.online.card.show')} />
        )}
      </div>
    </div>
  );
}

/* ─────────────────────────── Steps ─────────────────────────── */

/** The deal this phone last opened its card for (a re-deal of the same round is said aloud, §2.4.7). */
let shownDeal: { round: number; gid: string } | null = null;

function Deal({ m, v, slice, band }: { m: MafiaOnline; v: MafiaView; slice: MafiaSlice | null; band: ComponentChildren }) {
  const me = v.seats[v.mySeat];
  const [again, setAgain] = useState(false);
  const total = v.seats.length;
  // The cards open only once the deal is durable: a deal applied twice would give other roles.
  if (!v.ready || (!slice && !me?.seen)) {
    return (
      <div class="stage">
        {band}
        <div class="online__body mo-center" aria-live="polite">
          <p class="mo-big">{t('mafia.online.card.dealing')}</p>
        </div>
      </div>
    );
  }
  const reDealt = !!shownDeal && shownDeal.round === v.round && shownDeal.gid !== v.gid;
  if (slice && (!me?.seen || again)) {
    return (
      <div class="mg-deal mo-deal">
        {band}
        {reDealt && <p class="note mo-redealt">{t('mafia.online.card.reDealt')}</p>}
        <OwnCard
          v={v}
          slice={slice}
          onHidden={() => {
            if (v.gid) shownDeal = { round: v.round, gid: v.gid };
            if (!me?.seen) m.seen();
            setAgain(false);
          }}
        />
      </div>
    );
  }
  const waiting = v.seats.filter((s) => !s.seen && s.present).map((s) => s.name);
  return (
    <div class="stage">
      {band}
      <div class="online__body mo-center">
        <p class="online-count">{t('mafia.online.card.seenCount', { seen: v.seen, total })}</p>
        {waiting.length > 0 && <p class="note online__waiting">{t('mafia.online.card.waitingFor', { names: waiting.join(', ') })}</p>}
      </div>
      <div class="dock">
        <Button kind="ghost" icon="eye" block onClick={() => setAgain(true)}>
          {t('mafia.online.card.myRole')}
        </Button>
        {m.net.amAdmin.value && (
          <Button kind="primary" size="lg" block onClick={() => m.next()}>
            {t('mafia.online.card.start')}
          </Button>
        )}
      </div>
    </div>
  );
}

/** The step's countdown in room time (no sound, no live announcements). */
function Clock({ v, label }: { v: MafiaView; label?: string }) {
  const tm = v.timer;
  if (!tm) return null;
  return (
    <section class={['mo-clock', !tm.running && 'is-paused', tm.left <= 0 && 'is-over'].filter(Boolean).join(' ')} role="timer" aria-live="off">
      {label && <p class="mo-clock__label">{label}</p>}
      <p class="mo-clock__time">{tm.running ? formatClock(tm.left) : t('mafia.online.paused')}</p>
      <div class="mo-clock__bar" aria-hidden="true">
        <i style={{ transform: `scaleX(${Math.max(0, Math.min(1, tm.left / Math.max(1, tm.dur)))})` }} />
      </div>
    </section>
  );
}

function Spectator({ v, band, onLeave }: { v: MafiaView; band: ComponentChildren; onLeave: () => void }) {
  return (
    <div class="stage">
      {band}
      <div class="online__body mo-center">
        <p class="mg-kicker">{phaseLine(v)}</p>
        <p class="mo-big">{t('mafia.online.spectator')}</p>
        {v.phase === 'night' && <Clock v={v} />}
      </div>
      <div class="dock">
        <Button kind="secondary" size="lg" block onClick={onLeave}>
          {t('core.online.leave')}
        </Button>
      </div>
    </div>
  );
}

/** The question's words: the offline night's where the meaning is the same (concept §13). */
function askText(k: AskKind): string {
  switch (k) {
    case 'compare':
    case 'compare2':
    case 'link2':
    case 'trust':
      return t(`mafia.online.night.ask.${k}`);
    case 'checkDon':
      return t('mafia.game.night.ask.check');
    case 'suspect':
      return t('mafia.game.night.ask.cover');
    default:
      return t(`mafia.game.night.ask.${k}`);
  }
}

function NightStep({ m, v, slice, band }: { m: MafiaOnline; v: MafiaView; slice: MafiaSlice | null; band: ComponentChildren }) {
  if (v.meAlive && slice?.asks?.length && v.sched) return <NightForm m={m} v={v} slice={slice} band={band} />;
  return (
    <div class="stage">
      {band}
      <div class="online__body mo-center">
        <p class="mg-kicker">{phaseLine(v)}</p>
        <p class="mo-big">{t('mafia.online.night.out')}</p>
        <Clock v={v} />
      </div>
      <div class="dock" />
    </div>
  );
}

/** Polite announcements at 20 s and 10 s left (concept §5.2): the same words for every role. */
function leftAnnouncement(left: number): string {
  if (left <= 0) return '';
  if (left <= 10) return t('mafia.game.night.left', { n: 10 });
  if (left <= 20) return t('mafia.game.night.left', { n: 20 });
  return '';
}

/**
 * The night form, identical for every living player (concept §5.2): covered until tapped, the same
 * number of questions, every living player on the list (nothing greyed out), the same refusal line
 * in the same place for every role, an auto-collapse after each pick, the shared line under the
 * grid. Picks live in the store, so slots send them while the form is covered.
 */
function NightForm({ m, v, slice, band }: { m: MafiaOnline; v: MafiaView; slice: MafiaSlice; band: ComponentChildren }) {
  const [guardUntil] = useState(() => performance.now() + 300);
  const r = useReveal({ persist: true, onShow: () => {}, disabledUntil: guardUntil });
  const [editing, setEditing] = useState<number | null>(null);
  const [refused, setRefused] = useState(0);
  const now = m.now.value;
  const sch = v.sched!;
  const asks = slice.asks!;
  const picks = m.picks.value;
  const locked = now >= sch.lockAt;
  const paused = !sch.running;
  const readOnly = locked || paused;
  const missing = asks.findIndex((_, i) => (picks[i] ?? -1) < 0);
  const open = readOnly ? null : (editing ?? (missing >= 0 ? missing : null));
  const left = Math.max(0, Math.ceil((sch.lockAt - now) / 1000));
  const living = v.seats.filter((x) => x.alive);
  const role = roleOfCode(slice.role);
  const chosen = asks.map((_, i) => picks[i] ?? -1).filter((x) => x >= 0);

  // The opening tap lifts over the grid: taps right after opening are not picks.
  const armed = () => r.shownAt !== null && performance.now() - r.shownAt > 400;
  const tap = (seat: number) => {
    if (!armed() || open === null) return;
    const [kind, mask] = asks[open]!;
    const ok = inMask(mask, seat) && !((kind === 'compare2' || kind === 'link2') && picks[0] === seat);
    if (!ok) {
      setRefused((n) => n + 1);
      return;
    }
    if (m.pick(open, seat)) {
      setRefused(0);
      setEditing(open + 1 < asks.length ? open + 1 : null);
    }
  };

  // The shared line: the countdown for everyone; for the family also the target and suggestions.
  const shared: string[] = [paused ? t('mafia.online.paused') : locked ? t('mafia.online.night.locked') : t('mafia.game.night.left', { n: left })];
  if (r.shown && role && isMafia(role) && slice.sugg && slice.shooter !== undefined && slice.shooter >= 0) {
    const sh = slice.shooter;
    let target = sh === slice.seat ? (picks[0] ?? -1) : -1;
    for (let i = 0; i + 1 < slice.sugg.length; i += 2) if (slice.sugg[i] === sh && sh !== slice.seat) target = slice.sugg[i + 1]!;
    shared.push(target >= 0 ? t('mafia.online.night.target', { name: seatName(v, target) }) : t('mafia.online.night.noTarget'));
    for (let i = 0; i + 1 < slice.sugg.length; i += 2) if (slice.sugg[i] !== sh) shared.push(t('mafia.online.night.suggestion', { who: seatName(v, slice.sugg[i]!), whom: seatName(v, slice.sugg[i + 1]!) }));
  }
  const refuseText = refused ? t('mafia.online.night.refused') + (refused % 2 ? '' : '\u00a0') : '';
  const mineText = t('mafia.online.night.mine', { names: chosen.length ? chosen.map((x) => seatName(v, x)).join(', ') : '—' });

  return (
    <div class="stage mo-night">
      {band}
      <div class="online__body mo-night__body">
        <p class="mo-night__intro">{t('mafia.online.night.intro')}</p>
        {r.shown ? (
          <section class="mo-form role-card" aria-label={phaseLine(v)}>
            {open !== null ? (
              <>
                {chosen.length > 0 && open > 0 ? <p class="mo-form__mine">{mineText}</p> : null}
                <h2 class="mo-form__q">{askText(asks[open]![0])}</h2>
                <div class="mo-form__grid" role="radiogroup" aria-label={askText(asks[open]![0])}>
                  {living.map((x) => (
                    <button
                      key={x.seat}
                      type="button"
                      role="radio"
                      aria-checked={picks[open] === x.seat}
                      class={['choice', 'mo-pick', picks[open] === x.seat && 'is-on'].filter(Boolean).join(' ')}
                      onClick={() => tap(x.seat)}
                      dir="auto"
                    >
                      <span class="choice__title">{x.name}</span>
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <>
                <h2 class="mo-form__q">{locked ? t('mafia.online.night.locked') : paused ? t('mafia.online.paused') : phaseLine(v)}</h2>
                <button
                  type="button"
                  class="mo-form__change"
                  disabled={readOnly}
                  onClick={() => {
                    if (!armed()) return;
                    setRefused(0);
                    setEditing(0);
                  }}
                >
                  <span dir="auto">{mineText}</span>
                  {!readOnly && <span class="mo-form__changeword">{` ${SEP.trim()} ${t('mafia.online.night.change')}`}</span>}
                </button>
              </>
            )}
          </section>
        ) : (
          <div class="mo-cover">
            <p class="mo-cover__title">{phaseLine(v)}</p>
          </div>
        )}
        <p class="mo-form__refuse" aria-live="polite">
          {r.shown ? refuseText : ''}
        </p>
        <div class="mo-form__foot">
          <p class="mo-form__shared">{shared.join(SEP)}</p>
          {r.shown && (
            <GuardedButton
              armAt={r.shownAt !== null && r.releasedAt !== null ? Math.max(r.shownAt + PASS_MIN_VIEW_MS, r.releasedAt + PASS_AFTER_RELEASE_MS) : null}
              class="btn btn--secondary btn--md mo-form__hide"
              onTap={() => r.hide()}
            >
              {t('mafia.online.card.hide')}
            </GuardedButton>
          )}
        </div>
        <p class="visually-hidden" aria-live="polite">
          {readOnly ? '' : leftAnnouncement(left)}
        </p>
      </div>
      {!r.shown && (
        <div class="dock">
          <RevealPad pad={r.padProps} shown={false} pressing={r.pressing} word={t('mafia.online.night.cover')} />
        </div>
      )}
    </div>
  );
}

function DeadList({ v, seats }: { v: MafiaView; seats: number[] }) {
  return (
    <ul class="mg-deadlist">
      {seats.map((s) => {
        const sv = v.seats[s];
        if (!sv) return null;
        return (
          <li key={s} class="mg-dead">
            {sv.role && artUrl(sv.role, true) && <img class="mg-dead__art" src={artUrl(sv.role, true)} alt="" />}
            <span class="mg-dead__name" dir="auto">
              {sv.name}
            </span>
            <span class="mg-dead__role">{roleName(sv.role)}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** Who voted for whom in a closed vote: every ballot is public, like raised hands. */
function Ballots({ v, last }: { v: MafiaView; last: ClosedVote }) {
  const rows = last.ballots.flatMap((b, seat) => (b === NOT_VOTING ? [] : [[seat, b] as const]));
  return (
    <section class="mo-ballots" aria-label={t('mafia.online.vote.ballots')}>
      <p class="field-label">{t('mafia.online.vote.ballots')}</p>
      <ul>
        {rows.map(([seat, b]) => (
          <li key={seat} class={b === OFFLINE ? 'is-off' : ''}>
            <span dir="auto">{seatName(v, seat)}</span>
            <b dir="auto">
              {b === OFFLINE
                ? t('mafia.online.vote.offline')
                : last.round === 3
                  ? b === 1
                    ? t('mafia.online.vote.yesWord')
                    : t('mafia.online.vote.noWord')
                  : b === NOBODY || b === NO_BALLOT
                    ? t('mafia.online.vote.nobody')
                    : seatName(v, b)}
            </b>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** «Результат ночі»: the first seconds of the morning, privately on every living phone (concept §5.5). */
function ResultPanel({ v, slice, band }: { v: MafiaView; slice: MafiaSlice; band: ComponentChildren }) {
  return (
    <div class="stage">
      {band}
      <div class="online__body mo-center mo-result">
        <p class="mg-kicker">{t('mafia.online.result.title')}</p>
        <p class="mo-result__line" dir="auto">
          {resultLines(v, slice).join('\n')}
        </p>
      </div>
      <div class="dock" />
    </div>
  );
}

function News({ m, v, slice, band }: { m: MafiaOnline; v: MafiaView; slice: MafiaSlice | null; band: ComponentChildren }) {
  if (v.report === 'dawn' && v.panelUntil !== null && m.now.value < v.panelUntil && v.meAlive && slice?.res?.length) return <ResultPanel v={v} slice={slice} band={band} />;
  const vote = v.report === 'vote';
  const dead = v.dead;
  const head = dead.length === 0 ? (vote ? t('mafia.game.morning.nobodyOut') : t('mafia.game.morning.nobodyDied')) : vote ? t('mafia.game.morning.out') : t('mafia.game.morning.died');
  const left = v.timer ? Math.ceil(v.timer.left / 1000) : 0;
  return (
    <div class="stage">
      {band}
      <div class="online__body mo-news">
        <header class="mg-paper">
          <p class="mg-paper__kicker">{vote ? t('mafia.game.morning.verdictKicker', { n: v.day }) : t('mafia.game.morning.kicker', { n: v.day })}</p>
          <h1 class="mg-paper__head">{head}</h1>
        </header>
        {dead.length > 0 && <DeadList v={v} seats={dead} />}
        {vote && v.suicideWon !== null && dead.includes(v.suicideWon) && <p class="mg-note mg-note--strong">{t('mafia.game.morning.suicideWon', { name: seatName(v, v.suicideWon) })}</p>}
        {vote && v.last && <Ballots v={v} last={v.last} />}
      </div>
      <div class="dock">
        {vote && v.timer && <p class="note online__wait">{v.timer.running ? t('mafia.online.morning.toNight', { n: left }) : t('mafia.online.paused')}</p>}
        {m.net.amAdmin.value && <AdminNext m={m} v={v} />}
      </div>
    </div>
  );
}

function Kamikaze({ m, v, band }: { m: MafiaOnline; v: MafiaView; band: ComponentChildren }) {
  const mine = v.kamikaze === v.mySeat;
  const [sel, setSel] = useState<number | null>(null);
  const living = v.seats.filter((s) => s.alive);
  return (
    <div class="stage">
      {band}
      <div class="online__body">
        <p class="mo-title">{mine ? t('mafia.online.morning.kamikazeMine') : t('mafia.online.morning.kamikazeOther', { name: seatName(v, v.kamikaze) })}</p>
        <Clock v={v} />
        {mine && (
          <div class="online-vote__grid mo-grid" role="radiogroup" aria-label={t('mafia.online.morning.kamikazeMine')}>
            {living.map((s) => (
              <button key={s.seat} type="button" role="radio" aria-checked={sel === s.seat} class={['choice', 'online-vote__pick', sel === s.seat && 'is-on'].filter(Boolean).join(' ')} onClick={() => setSel(s.seat)} dir="auto">
                <span class="choice__title">{s.name}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      <div class="dock">
        {mine && (
          <Button kind="primary" size="lg" block disabled={sel === null} onClick={() => sel !== null && m.kamikaze(sel)}>
            {sel === null ? t('mafia.game.morning.kamikazeConfirm') : t('mafia.online.morning.kamikazeTake', { name: seatName(v, sel) })}
          </Button>
        )}
        {m.net.amAdmin.value && <AdminNext m={m} v={v} />}
      </div>
    </div>
  );
}

function Speech({ m, v, band }: { m: MafiaOnline; v: MafiaView; band: ComponentChildren }) {
  const defence = v.phase === 'defence';
  const name = seatName(v, v.speaker);
  const label = v.speaking ? (defence ? t('mafia.online.defence.mine') : t('mafia.online.lastWord.mine')) : defence ? t('mafia.game.vote.defence', { name }) : t('mafia.game.morning.lastWord', { name });
  return (
    <div class="stage">
      {band}
      <div class="online__body mo-center">
        {defence && <p class="mg-kicker">{t('mafia.game.vote.tie')}</p>}
        <Clock v={v} label={label} />
        {defence && v.last && <Ballots v={v} last={v.last} />}
      </div>
      <div class="dock">
        {v.speaking && (
          <Button kind="primary" size="lg" block onClick={() => m.next()}>
            {t('mafia.game.morning.lastWordDone')}
          </Button>
        )}
        {m.net.amAdmin.value && !v.speaking && <AdminNext m={m} v={v} />}
      </div>
    </div>
  );
}

function Day({ m, v, slice, band }: { m: MafiaOnline; v: MafiaView; slice: MafiaSlice | null; band: ComponentChildren }) {
  const [pick, setPick] = useState<SeatView | null>(null);
  const mine = slice?.mine?.[0];
  const living = v.seats.filter((s) => s.alive);
  return (
    <div class="stage">
      {band}
      <div class="online__body">
        {v.timer ? <Clock v={v} /> : <p class="mg-lead">{t('mafia.game.day.discuss')}</p>}
        <section class="mo-noms" aria-label={t('mafia.online.day.nominees')}>
          <p class="field-label">{t('mafia.online.day.nominees')}</p>
          {v.noms.length ? (
            <p class="mo-chips">
              {v.noms.map((s, i) => (
                <span key={s} class="mo-chip" dir="auto">
                  {i + 1}. {seatName(v, s)}
                </span>
              ))}
            </p>
          ) : (
            <p class="note">{t('mafia.online.day.noNominees')}</p>
          )}
        </section>
        {v.meAlive && <p class="note mo-hint">{t('mafia.online.day.discuss')}</p>}
        <div class="online-vote__grid mo-grid">
          {living.map((s) => (
            <button
              key={s.seat}
              type="button"
              class={['choice', 'online-vote__pick', v.noms.includes(s.seat) && 'is-nom', mine === s.seat && 'is-on'].filter(Boolean).join(' ')}
              disabled={!v.meAlive || s.me}
              onClick={() => setPick(s)}
              dir="auto"
            >
              <span class="choice__title">{s.name}</span>
            </button>
          ))}
        </div>
      </div>
      <div class="dock">
        {m.net.amAdmin.value && (
          <Button kind="primary" size="lg" block onClick={() => m.next()}>
            {t('mafia.online.admin.toVote')}
          </Button>
        )}
      </div>
      <Sheet open={!!pick} onClose={() => setPick(null)} title={pick?.name ?? ''}>
        <div class="online__actions">
          {pick && mine === pick.seat ? (
            <Button
              kind="secondary"
              block
              onClick={() => {
                m.withdraw();
                setPick(null);
              }}
            >
              {t('mafia.online.day.withdraw')}
            </Button>
          ) : (
            <Button
              kind="primary"
              block
              onClick={() => {
                if (pick) m.nominate(pick.seat);
                setPick(null);
              }}
            >
              {t('mafia.online.day.nominate')}
            </Button>
          )}
        </div>
      </Sheet>
    </div>
  );
}

function VoteStep({ m, v, slice, band }: { m: MafiaOnline; v: MafiaView; slice: MafiaSlice | null; band: ComponentChildren }) {
  const vote = v.vote!;
  const mine = slice?.mine?.[0];
  const [ask, setAsk] = useState(false);
  const admin = m.net.amAdmin.value;
  const offline = v.seats.filter((s) => s.alive && m.net.members.value.find((x) => x.pid === s.pid)?.presence === 'offline').length;
  const choose = (target: number) => v.meAlive && m.ballot(target);
  const pick = (key: number, label: string, disabled = false, note?: string) => (
    <button
      key={key}
      type="button"
      role="radio"
      aria-checked={mine === key}
      disabled={disabled || !v.meAlive}
      class={['choice', 'online-vote__pick', mine === key && 'is-on'].filter(Boolean).join(' ')}
      onClick={() => choose(key)}
      dir="auto"
    >
      <span class="choice__title">{label}</span>
      {note && <span class="choice__hint">{note}</span>}
      {mine === key && <Icon name="check" />}
    </button>
  );
  return (
    <div class="stage">
      {band}
      <div class="online__body online-vote">
        <h1 class="online-title">{vote.round === 3 ? t('mafia.game.vote.allOutTitle') : vote.round === 2 ? t('mafia.online.vote.titleRevote') : t('mafia.online.vote.title')}</h1>
        {vote.round === 3 && <p class="mg-lead">{vote.pool.map((s) => seatName(v, s)).join(', ')}</p>}
        {v.meAlive && <p class="note">{t('mafia.online.vote.change')}</p>}
        <div class="online-vote__grid mo-grid" role="radiogroup" aria-label={t('mafia.online.vote.title')}>
          {vote.round === 3
            ? [pick(1, t('mafia.online.vote.yes')), pick(0, t('mafia.online.vote.no'))]
            : [...vote.pool.map((s) => (s === vote.alibi ? pick(s, seatName(v, s), true, t('mafia.online.vote.alibi')) : pick(s, seatName(v, s)))), pick(NOBODY, t('mafia.online.vote.nobody'))]}
        </div>
        <p class="online-count online-count--small" aria-live="polite">
          {t('mafia.online.vote.cast', { n: vote.cast, total: vote.total })}
        </p>
      </div>
      <div class="dock">
        {admin && (
          <Button kind="primary" size="lg" block onClick={() => (offline > 0 ? setAsk(true) : m.closeVote())}>
            {t('mafia.online.admin.closeVote')}
          </Button>
        )}
      </div>
      <Dialog
        open={ask}
        title={t('mafia.online.vote.closeMissingTitle')}
        onClose={() => setAsk(false)}
        actions={[
          {
            label: t('mafia.online.admin.closeVote'),
            kind: 'primary',
            onClick: () => {
              setAsk(false);
              m.closeVote();
            },
          },
          { label: t('core.common.cancel'), kind: 'secondary', onClick: () => setAsk(false) },
        ]}
      >
        <p>{tn('mafia.online.vote.closeMissing', offline)}</p>
      </Dialog>
    </div>
  );
}

function End({ m, v, band, onLeave }: { m: MafiaOnline; v: MafiaView; band: ComponentChildren; onLeave: () => void }) {
  const w = v.winner;
  return (
    <div class="stage">
      {band}
      <div class="online__body mo-news">
        <header class="mg-paper">
          <p class="mg-paper__kicker">{t('mafia.game.end.kicker')}</p>
          <h1 class="mg-paper__head">{w ? t(`mafia.game.end.${w}`) : t('mafia.online.end.stopped')}</h1>
        </header>
        {v.suicideWon !== null && w !== 'suicide' && <p class="mg-note">{t('mafia.game.end.suicideToo', { name: seatName(v, v.suicideWon) })}</p>}
        <ul class="mg-deadlist mg-deadlist--all">
          {v.seats.map((s) => (
            <li key={s.seat} class={['mg-dead', !s.alive && 'is-out'].filter(Boolean).join(' ')}>
              {s.role && artUrl(s.role, true) && <img class="mg-dead__art" src={artUrl(s.role, true)} alt="" />}
              <span class="mg-dead__name" dir="auto">
                {s.name}
              </span>
              <span class="mg-dead__role">{roleName(s.role)}</span>
            </li>
          ))}
        </ul>
        {v.last && <Ballots v={v} last={v.last} />}
      </div>
      <div class="dock">
        {m.net.amAdmin.value ? (
          <Button kind="primary" size="lg" block onClick={() => m.again()}>
            {t('mafia.game.end.again')}
          </Button>
        ) : (
          <p class="note online__wait">{t('core.online.waitingAdmin')}</p>
        )}
        <Button kind="ghost" block onClick={onLeave}>
          {t('core.online.leave')}
        </Button>
      </div>
    </div>
  );
}

/* ─────────────────────────── Admin ─────────────────────────── */

/** The admin's «move on now» for the step on screen, in the step's words. */
function nextLabel(v: MafiaView): string {
  switch (v.phase) {
    case 'deal':
      return t('mafia.online.admin.start');
    case 'news':
      return v.report === 'vote' ? t('mafia.online.admin.night') : t('mafia.online.admin.next');
    case 'kamikaze':
    case 'last':
    case 'defence':
      return t('mafia.online.admin.skip');
    case 'day':
      return t('mafia.online.admin.toVote');
    case 'vote':
      return t('mafia.online.admin.closeVote');
    default:
      return t('mafia.online.admin.next');
  }
}

function AdminNext({ m, v }: { m: MafiaOnline; v: MafiaView }) {
  return (
    <Button kind="secondary" block onClick={() => m.next()}>
      {nextLabel(v)}
    </Button>
  );
}

function AdminSheet({ m, v, open, onClose, onPerson }: { m: MafiaOnline; v: MafiaView; open: boolean; onClose: () => void; onPerson: (p: Member) => void }) {
  const [endAsk, setEndAsk] = useState(false);
  const tm = v.timer;
  const run = (f: () => void) => () => {
    f();
    onClose();
  };
  const people = m.net.members.value.filter((x) => !x.me);
  return (
    <>
      <Sheet open={open && !endAsk} onClose={onClose} title={t('mafia.online.admin.title')}>
        <div class="online__actions">
          {tm && (tm.running ? <Button block onClick={run(() => m.pause())}>{t('mafia.online.admin.pause')}</Button> : <Button block onClick={run(() => m.resume())}>{t('mafia.online.admin.resume')}</Button>)}
          {tm && (v.phase === 'day' || v.phase === 'last' || v.phase === 'defence') && (
            <Button block onClick={run(() => m.minute())}>
              {t('mafia.online.admin.minute')}
            </Button>
          )}
          {v.phase !== 'end' && v.phase !== 'night' && (
            <Button block onClick={run(() => m.next())}>
              {nextLabel(v)}
            </Button>
          )}
          {people.length > 0 && <p class="field-label mo-sheet-head">{t('core.online.players')}</p>}
          {people.length > 0 && (
            <ul class="people">
              {people.map((p) => (
                <li key={p.pid} class={`people__row people__row--${p.presence}`}>
                  <button type="button" class="people__btn" onClick={() => (onClose(), onPerson(p))}>
                    <span class="people__name" dir="auto">
                      {m.shell.nameOf(p.pid)}
                    </span>
                    <span class="people__presence">{t(`core.online.presence.${p.presence}`)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {v.phase !== 'end' && (
            <Button kind="ghost" block onClick={() => setEndAsk(true)}>
              {t('mafia.online.admin.endGame')}
            </Button>
          )}
        </div>
      </Sheet>
      <Dialog
        open={endAsk}
        title={t('mafia.online.admin.endConfirm')}
        onClose={() => setEndAsk(false)}
        actions={[
          {
            label: t('mafia.online.admin.endGame'),
            kind: 'primary',
            onClick: () => {
              setEndAsk(false);
              onClose();
              m.endGame();
            },
          },
          { label: t('core.common.cancel'), kind: 'secondary', onClick: () => setEndAsk(false) },
        ]}
      />
    </>
  );
}
