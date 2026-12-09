/**
 * Online «Мафія» screens (concept docs/concepts/10-mafia-online.md §4, §10; stages M0–M1). Loaded on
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
import { NOBODY, NOT_VOTING, OFFLINE, NO_BALLOT, NIGHT_SECONDS, ONLINE_MAX, ONLINE_MIN, roleOfCode, type ClosedVote, type MafiaSlice, type MafiaView, type SeatView } from '../logic';
import type { Member } from '../../../../core/net/store';
import { Button, Dialog, FitText, IconButton, Screen, Sheet, toast } from '../../../../core/ui/components';
import { Icon } from '../../../../core/ui/icons';
import { useReveal, RevealPad, GuardedButton, PASS_MIN_VIEW_MS, PASS_AFTER_RELEASE_MS } from '../../../../core/ui/deal';
import { navigate } from '../../../../core/ui/nav';
import { copyText, shareText } from '../../../../core/platform/platform';
import { t, tn } from '../../../../core/i18n';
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
  useEffect(
    () => () => {
      onlineSecret.value = false;
      onlineBack.handle = null;
    },
    [],
  );
  onlineBack.handle = () => {
    if (!inRoom) return true;
    document.documentElement.classList.remove('role-open');
    window.dispatchEvent(new Event('blur'));
    setLeaveAsk(true);
    return false;
  };
  useNotices(m.shell);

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
      <ConnSheet shell={m.shell} open={connOpen} onClose={() => setConnOpen(false)} onLeave={onLeave} />
      <LeaveDialog open={leaveAsk} onClose={() => setLeaveAsk(false)} onLeave={leave} />
      <AskPrompt shell={m.shell} />
    </Screen>
  );
}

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
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (admin) m.pushSettings();
  }, [setupNow, night, admin, n]);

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
        {admin && (
          <div class="mo-adminrow">
            <span class="field-label">{t('mafia.online.lobby.nightLength')}</span>
            <div class="mo-seg" role="radiogroup" aria-label={t('mafia.online.lobby.nightLength')}>
              {NIGHT_SECONDS.map((sec) => (
                <button key={sec} type="button" role="radio" aria-checked={night === sec} class={['chip', night === sec && 'is-on'].filter(Boolean).join(' ')} onClick={() => (m.nightSec.value = sec)}>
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
  if (!seated && v.phase !== 'end') body = <Spectator v={v} band={band} onLeave={onLeave} />;
  else if (v.phase === 'deal') body = <Deal m={m} v={v} slice={slice} band={band} />;
  else if (v.phase === 'night') body = <NightStep m={m} v={v} band={band} />;
  else if (v.phase === 'news') body = <News m={m} v={v} band={band} />;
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
          </div>
        )}
      </Sheet>
      <AdminSheet m={m} v={v} open={adminOpen} onClose={() => setAdminOpen(false)} onPerson={(p) => setPerson(p)} />
      <PersonSheet shell={m.shell} member={person} onClose={() => setPerson(null)}>
        {person && <RemoveButton m={m} v={v} pid={person.pid} onDone={() => setPerson(null)} />}
      </PersonSheet>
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
  if (role === 'sergeant' && slice.partner !== undefined) return t('mafia.game.card.commissarIs', { name: seatName(v, slice.partner) });
  if (role === 'commissar' && slice.partner !== undefined) return t('mafia.game.card.sergeantIs', { name: seatName(v, slice.partner) });
  return null;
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

function Deal({ m, v, slice, band }: { m: MafiaOnline; v: MafiaView; slice: MafiaSlice | null; band: ComponentChildren }) {
  const me = v.seats[v.mySeat];
  const [again, setAgain] = useState(false);
  const total = v.seats.length;
  if (slice && (!me?.seen || again)) {
    return (
      <div class="mg-deal mo-deal">
        {band}
        <OwnCard
          v={v}
          slice={slice}
          onHidden={() => {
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
      </div>
      <div class="dock">
        <Button kind="secondary" size="lg" block onClick={onLeave}>
          {t('core.online.leave')}
        </Button>
      </div>
    </div>
  );
}

function NightStep({ m, v, band }: { m: MafiaOnline; v: MafiaView; band: ComponentChildren }) {
  return (
    <div class="stage">
      {band}
      <div class="online__body mo-center">
        <p class="mg-kicker">{phaseLine(v)}</p>
        <p class="mo-big">{v.meAlive ? t('mafia.online.night.placeholder') : t('mafia.online.night.out')}</p>
        <Clock v={v} />
      </div>
      <div class="dock">{m.net.amAdmin.value && <AdminNext m={m} v={v} />}</div>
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

function News({ m, v, band }: { m: MafiaOnline; v: MafiaView; band: ComponentChildren }) {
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
          {v.phase !== 'end' && (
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
