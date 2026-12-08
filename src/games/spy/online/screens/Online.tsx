/**
 * Online «Шпигун» screens (concept 08 §5, contract docs/concepts/07-online-ui-contract.md).
 * Loaded on demand by screens/OnlineLazy.tsx; never part of the offline bundle.
 *
 * One route (`spy/online`) shows whatever the room is doing: entry → searching → lobby → deal →
 * round → vote → results → reveal → next round. Every phone shows only its own card.
 */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { openSpyOnline, settingsFromSetup, type SpyOnline } from '../store';
import type { SpyView } from '../logic';
import type { Member, NetNotice } from '../../../../core/net/store';
import { Button, Dialog, FitText, IconButton, Row, Screen, SearchField, Sheet, Toggle, toast } from '../../../../core/ui/components';
import { Icon } from '../../../../core/ui/icons';
import { useReveal, RevealPad, GuardedButton, PASS_MIN_VIEW_MS, PASS_AFTER_RELEASE_MS } from '../../../../core/ui/deal';
import { goBack } from '../../../../core/ui/nav';
import { copyText, shareText } from '../../../../core/platform/platform';
import { t, tn } from '../../../../core/i18n';
import { searchKey } from '../../logic/pool';
import { setup, tips } from '../../state/store';
import { Folder, RoleCard, useSlab } from '../../screens/game/RoleCard';
import { ModeSheet, ModulesSheet, SpiesSheet, TimerSheet } from '../../screens/Setup';
import { onlineBack, onlineSecret } from '../../screens/online-flag';
import './online.css';

/** The loader's entry: opens the one store, wires the app lifecycle, returns the screen. */
export async function loadOnline() {
  const spy = await openSpyOnline();
  installLifecycle(spy);
  return function OnlineRoute() {
    return <OnlineScreen spy={spy} />;
  };
}

let lifecycle = false;
function installLifecycle(spy: SpyOnline): void {
  if (lifecycle) return;
  lifecycle = true;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') spy.net.appPaused();
    else spy.net.appResumed();
  });
  // The network came back: reconnect now rather than after the backoff.
  window.addEventListener('online', () => spy.net.appResumed());
}

/* ─────────────────────────── Helpers ─────────────────────────── */

const SEP = ' · ';

function digitsOf(text: string): string {
  return text.replace(/\D/g, '').slice(0, 12);
}

/** «482109375512» → «4821-0937-5512» (partial input too). */
function formatDigits(d: string): string {
  return [d.slice(0, 4), d.slice(4, 8), d.slice(8, 12)].filter(Boolean).join('-');
}

function formatClock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

function nameOfPid(view: SpyView | null, pid: string): string {
  return view?.players.find((p) => p.pid === pid)?.name ?? '';
}

function modeName(mode: 'words' | 'questions'): string {
  return mode === 'words' ? t('spy.setup.modeWords') : t('spy.setup.modeQuestions');
}

function settingsLine(view: SpyView): string {
  const s = view.settings;
  if (!s) return '';
  const parts = [modeName(s.mode)];
  parts.push(s.spies > 0 ? tn('core.units.spy', s.spies) : t('spy.online.spiesAuto'));
  parts.push(s.timer === 0 ? t('spy.setup.noTimer') : s.timer < 0 ? t('spy.online.timerAuto') : t('spy.setup.timerMinutes', { n: Math.round(s.timer / 60) }));
  if (s.modules.length) parts.push(s.modules.join(t('spy.home.summaryNamesSeparator')));
  return parts.join(SEP);
}

/* ─────────────────────────── The screen ─────────────────────────── */

const GAME_PHASES = new Set(['deal', 'round', 'vote', 'results', 'reveal']);

export function OnlineScreen({ spy }: { spy: SpyOnline }) {
  const net = spy.net;
  const phase = net.phase.value;
  const view = spy.view.value;
  const [leaveAsk, setLeaveAsk] = useState(false);
  const [connOpen, setConnOpen] = useState(false);
  const inRoom = phase === 'joined' || phase === 'searching';
  const inGame = phase === 'joined' && !!view && GAME_PHASES.has(view.phase);

  // Secret screens: no screenshots while a card can be on screen (FLAG_SECURE, iOS cover).
  useEffect(() => {
    onlineSecret.value = inGame;
  }, [inGame]);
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

  // One-off notices: shown once as a toast, then dismissed.
  const notices = net.notices.value;
  useEffect(() => {
    for (const n of notices) {
      toast(noticeText(n, view));
      net.dismiss(n);
    }
  }, [notices]);

  const leave = () => {
    setLeaveAsk(false);
    void net.leave();
  };

  let body: ComponentChildren;
  if (phase === 'idle' || phase === 'failed') body = <Entry spy={spy} />;
  else if (phase === 'searching' || !view) body = <Searching spy={spy} onLeave={() => setLeaveAsk(true)} />;
  else if (view.phase === 'lobby') body = <Lobby spy={spy} view={view} onLeave={() => setLeaveAsk(true)} onConn={() => setConnOpen(true)} />;
  else if (!view.seated) body = <NextRound spy={spy} view={view} onConn={() => setConnOpen(true)} onLeave={() => setLeaveAsk(true)} />;
  else if (view.phase === 'deal') body = <Deal spy={spy} view={view} onConn={() => setConnOpen(true)} />;
  else if (view.phase === 'reveal') body = <Reveal spy={spy} view={view} onConn={() => setConnOpen(true)} />;
  else body = <Round spy={spy} view={view} onConn={() => setConnOpen(true)} />;

  return (
    <Screen name="online" dark={inGame} night={!inGame}>
      {body}
      <ConnSheet spy={spy} open={connOpen} onClose={() => setConnOpen(false)} onLeave={() => setLeaveAsk(true)} />
      <Dialog
        open={leaveAsk}
        title={t('core.online.leaveConfirm')}
        onClose={() => setLeaveAsk(false)}
        actions={[
          { label: t('core.online.stay'), kind: 'primary', onClick: () => setLeaveAsk(false) },
          { label: t('core.online.leave'), kind: 'secondary', onClick: leave },
        ]}
      >
        <p>{t('core.online.leaveBody')}</p>
      </Dialog>
    </Screen>
  );
}

function noticeText(n: NetNotice, view: SpyView | null): string {
  switch (n.kind) {
    case 'host-changed':
      return t('core.online.notices.hostChanged', { name: nameOfPid(view, n.host) });
    case 'became-host':
      return t('core.online.notices.becameHost');
    case 'acting-admin':
      return t('core.online.notices.actingAdmin', { name: nameOfPid(view, n.pid) });
    case 'admin-back':
      return t('core.online.notices.adminBack', { name: nameOfPid(view, n.pid) });
    case 'clock':
      return t('core.online.errors.clock');
  }
}

/* ─────────────────────────── Band and connection ─────────────────────────── */

function Band({ meta, onConn, onBack, spy }: { meta: ComponentChildren; onConn?: () => void; onBack?: () => void; spy: SpyOnline }) {
  return (
    <div class="band">
      {onBack && <IconButton icon="back" label={t('core.common.back')} class="band__start" onClick={onBack} />}
      <span class="band__meta">{meta}</span>
      {onConn && <ConnBadge spy={spy} onClick={onConn} />}
    </div>
  );
}

function ConnBadge({ spy, onClick }: { spy: SpyOnline; onClick: () => void }) {
  const st = spy.net.status.value;
  const state = st.lost ? 'lost' : st.host === 'waiting' ? 'waiting' : st.clockIssue ? 'unstable' : 'ok';
  const word = st.lost ? t('core.online.lost') : st.host === 'waiting' ? t('core.online.waitingHost') : t('core.online.presence.online');
  return (
    <button type="button" class={`conn conn--${state}`} onClick={onClick} aria-label={`${t('core.online.connTitle')}: ${word}`}>
      <i aria-hidden="true" />
      <span>{word}</span>
    </button>
  );
}

function ConnSheet({ spy, open, onClose, onLeave }: { spy: SpyOnline; open: boolean; onClose: () => void; onLeave: () => void }) {
  const net = spy.net;
  const st = net.status.value;
  const host = net.members.value.find((m) => m.host);
  const view = spy.view.value;
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('core.online.connTitle')}
      footer={
        <Button
          kind="secondary"
          block
          onClick={() => {
            onClose();
            onLeave();
          }}
        >
          {t('core.online.leave')}
        </Button>
      }
    >
      <ul class="conn-list">
        <li>{st.lost ? t('core.online.lost') : t('core.online.relays', { open: st.open, total: st.total })}</li>
        {host && <li>{host.me ? t('core.online.hostIsMe') : t('core.online.hostIs', { name: nameOfPid(view, host.pid) })}</li>}
        {st.host === 'waiting' && <li>{t('core.online.waitingHost')}</li>}
        {st.clockIssue && <li>{t('core.online.errors.clock')}</li>}
        {net.code.value && <li class="conn-list__code">{t('core.online.codeLabel')}: {net.code.value}</li>}
      </ul>
    </Sheet>
  );
}

/* ─────────────────────────── Entry: create or join ─────────────────────────── */

function Entry({ spy }: { spy: SpyOnline }) {
  const net = spy.net;
  const [digits, setDigits] = useState(() => digitsOf(net.code.value ?? ''));
  const [name, setName] = useState(net.profileName.value);
  const [bad, setBad] = useState(false);
  const [busy, setBusy] = useState(false);
  const err = net.phase.value === 'failed' ? net.error.value : null;
  const resumable = net.resumable.value;
  const complete = digits.length === 12;
  const privacy = !tips.value.includes('online-privacy');

  const before = () => {
    if (name !== net.profileName.value) spy.setName(name);
    if (privacy) tips.value = [...tips.value, 'online-privacy'];
  };
  const create = async () => {
    if (busy) return;
    setBusy(true);
    before();
    try {
      await spy.createRoom();
    } finally {
      setBusy(false);
    }
  };
  const join = async () => {
    if (busy) return;
    if (!complete) {
      setBad(true);
      return;
    }
    setBusy(true);
    before();
    try {
      const ok = await spy.joinRoom(digits);
      setBad(!ok);
    } finally {
      setBusy(false);
    }
  };

  let error = '';
  if (bad) error = t('core.online.errors.badCode');
  else if (err === 'no-relay') error = t('core.online.errors.noRelay');
  else if (err === 'not-found') error = t('core.online.errors.notFound');
  else if (err === 'kicked') error = t('core.online.errors.kicked');

  return (
    <div class="stage online-entry">
      <Band spy={spy} meta={t('core.online.play')} onBack={goBack} />
      <div class="online__body">
        {resumable && (
          <div class="online__rows">
            <Row label={t('core.online.resume', { code: resumable.code })} onClick={() => void net.resume()} />
          </div>
        )}
        <label class="field-label" for="online-code">
          {t('core.online.codeLabel')}
        </label>
        <input
          id="online-code"
          class="field online-code"
          inputMode="numeric"
          autocomplete="off"
          enterKeyHint="go"
          spellcheck={false}
          placeholder={t('core.online.codeHint')}
          value={formatDigits(digits)}
          onInput={(e) => {
            const el = e.currentTarget as HTMLInputElement;
            const d = digitsOf(el.value);
            setDigits(d);
            setBad(false);
            el.value = formatDigits(d);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void join();
          }}
        />
        {error && (
          <p class="online__error" role="alert">
            {error}
          </p>
        )}
        <label class="field-label online__gap" for="online-name">
          {t('core.online.nameLabel')}
        </label>
        <input
          id="online-name"
          class="field"
          maxLength={24}
          autocomplete="off"
          autocapitalize="words"
          enterKeyHint="done"
          placeholder={t('core.online.nameHint')}
          value={name}
          onInput={(e) => setName((e.currentTarget as HTMLInputElement).value)}
        />
        {privacy && <p class="note online__privacy">{t('core.online.privacy')}</p>}
      </div>
      <div class="dock">
        {complete ? (
          <>
            <Button kind="ghost" block disabled={busy} onClick={() => void create()}>
              {t('core.online.create')}
            </Button>
            <Button kind="primary" size="lg" block disabled={busy} onClick={() => void join()}>
              {err === 'no-relay' || err === 'not-found' ? t('core.online.retry') : t('core.online.join')}
            </Button>
          </>
        ) : (
          <Button kind="primary" size="lg" block disabled={busy} onClick={() => void create()}>
            {t('core.online.create')}
          </Button>
        )}
      </div>
    </div>
  );
}

function Searching({ spy, onLeave }: { spy: SpyOnline; onLeave: () => void }) {
  return (
    <div class="stage">
      <Band spy={spy} meta={t('core.online.join')} />
      <div class="stage__body">
        <Folder tab={t('core.online.codeLabel')}>
          <p class="online-code-hero">{spy.net.code.value}</p>
          <p class="note online__searching" role="status">
            {t('core.online.searching')}
          </p>
        </Folder>
      </div>
      <div class="dock">
        <Button kind="secondary" size="lg" block onClick={onLeave}>
          {t('core.common.cancel')}
        </Button>
      </div>
    </div>
  );
}

/* ─────────────────────────── Lobby ─────────────────────────── */

function Lobby({ spy, view, onLeave, onConn }: { spy: SpyOnline; view: SpyView; onLeave: () => void; onConn: () => void }) {
  const net = spy.net;
  const code = net.code.value ?? '';
  const admin = net.amAdmin.value;
  const members = net.members.value;
  const [sheet, setSheet] = useState<null | 'mode' | 'spies' | 'timer' | 'modules'>(null);
  const [person, setPerson] = useState<Member | null>(null);
  const [nameOpen, setNameOpen] = useState(false);

  // The admin's setup is the room's settings: push every change.
  const setupNow = setup.value;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (admin) spy.pushSettings();
  }, [setupNow, admin]);

  const share = () => {
    void shareText(t('core.online.share'), t('core.online.shareText', { code })).then((r) => {
      if (r === 'copied') toast(t('core.online.copied'));
    });
  };
  const copy = () => {
    void copyText(code).then((ok) => ok && toast(t('core.online.copied')));
  };
  const s = view.settings;
  const allowGuess = s?.allowGuess ?? true;
  const n = members.length;

  return (
    <div class="stage online-lobby">
      <Band spy={spy} meta={t('spy.online.phase.lobby')} onBack={onLeave} onConn={onConn} />
      <div class="online__body">
        <Folder tab={t('core.online.codeLabel')} class="online-codecard">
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
        </Folder>

        <p class="field-label online__head">{t('core.online.game')}</p>
        {admin && s ? (
          <div class="online__rows">
            <Row label={t('spy.setup.modeTitle')} value={modeName(s.mode)} onClick={() => setSheet('mode')} />
            <Row label={t('spy.setup.spiesTitle')} value={s.spies > 0 ? String(s.spies) : t('spy.online.auto')} onClick={() => setSheet('spies')} />
            <Row
              label={t('spy.setup.timerLabel')}
              value={s.timer === 0 ? t('spy.setup.noTimer') : s.timer < 0 ? t('spy.online.auto') : t('spy.setup.timerMinutes', { n: Math.round(s.timer / 60) })}
              onClick={() => setSheet('timer')}
            />
            <Row label={t('spy.setup.modulesLabel')} value={s.modules.join(t('spy.home.summaryNamesSeparator')) || t('spy.setup.modulesNone')} onClick={() => setSheet('modules')} />
            <Toggle checked={allowGuess} onChange={(v) => net.act('spy:settings', { settings: settingsFromSetup(v) })} label={t('spy.online.allowGuess')} />
          </div>
        ) : (
          <p class="online__summary">{settingsLine(view)}</p>
        )}

        <p class="field-label online__head online__head--row">
          <span>{t('core.online.players')}</span>
          <span>{n}</span>
        </p>
        <ul class="people">
          {members.map((m) => {
            const name = nameOfPid(view, m.pid);
            const marks = [m.me && t('core.online.youMark'), m.admin && t('core.online.adminMark'), m.acting && t('core.online.actingMark')].filter(Boolean).join(SEP);
            const canManage = admin && !m.me;
            return (
              <li key={m.pid} class={`people__row people__row--${m.presence}`}>
                <button
                  type="button"
                  class="people__btn"
                  disabled={!m.me && !canManage}
                  onClick={() => (m.me ? setNameOpen(true) : setPerson(m))}
                >
                  <span class="people__name" dir="auto">
                    {name}
                    {marks && <small>{marks}</small>}
                  </span>
                  <span class="people__presence">{t(`core.online.presence.${m.presence}`)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      <div class="dock">
        {admin ? (
          spy.canDeal.value ? (
            <Button kind="primary" size="lg" block onClick={() => spy.deal() || toast(t('spy.setup.blockerTooFewLocations'))}>
              {t('spy.online.deal')}
              <span class="btn__count">{tn('core.units.player', n)}</span>
            </Button>
          ) : (
            <p class="note online__wait">{t('spy.online.needPlayers')}</p>
          )
        ) : (
          <p class="note online__wait">{t('core.online.waitingAdmin')}</p>
        )}
      </div>

      <ModeSheet open={sheet === 'mode'} onClose={() => setSheet(null)} />
      <SpiesSheet open={sheet === 'spies'} onClose={() => setSheet(null)} players={n} />
      <TimerSheet open={sheet === 'timer'} onClose={() => setSheet(null)} />
      <ModulesSheet open={sheet === 'modules'} onClose={() => setSheet(null)} />
      <PersonSheet spy={spy} view={view} member={person} onClose={() => setPerson(null)} />
      <NameSheet spy={spy} open={nameOpen} onClose={() => setNameOpen(false)} />
    </div>
  );
}

function NameSheet({ spy, open, onClose }: { spy: SpyOnline; open: boolean; onClose: () => void }) {
  const [name, setName] = useState(spy.net.profileName.value);
  const save = () => {
    spy.setName(name);
    onClose();
  };
  return (
    <Sheet open={open} onClose={onClose} title={t('core.online.nameLabel')} footer={<Button kind="primary" block onClick={save}>{t('spy.setup.done')}</Button>}>
      <input
        class="field"
        maxLength={24}
        autocomplete="off"
        autocapitalize="words"
        enterKeyHint="done"
        placeholder={t('core.online.nameHint')}
        value={name}
        data-autofocus=""
        onInput={(e) => setName((e.currentTarget as HTMLInputElement).value)}
        onKeyDown={(e) => e.key === 'Enter' && save()}
      />
    </Sheet>
  );
}

/** Admin actions on one player: transfer the rights, remove from the room (both confirmed). */
function PersonSheet({ spy, view, member, onClose }: { spy: SpyOnline; view: SpyView; member: Member | null; onClose: () => void }) {
  const [ask, setAsk] = useState<null | 'kick' | 'transfer'>(null);
  const name = member ? nameOfPid(view, member.pid) : '';
  // Only the admin itself (not an acting one) can hand the rights over; the host and the admin can't be kicked.
  const meAdmin = spy.net.members.value.some((m) => m.me && m.admin);
  const close = () => {
    setAsk(null);
    onClose();
  };
  return (
    <>
      <Sheet open={!!member && !ask} onClose={close} title={name}>
        <div class="online__actions">
          {meAdmin && (
            <Button kind="secondary" block onClick={() => setAsk('transfer')}>
              {t('core.online.admin.transfer')}
            </Button>
          )}
          {member && !member.host && !member.admin && (
            <Button kind="secondary" block onClick={() => setAsk('kick')}>
              {t('core.online.admin.kick')}
            </Button>
          )}
        </div>
      </Sheet>
      <Dialog
        open={!!ask}
        title={ask === 'kick' ? t('core.online.admin.kickConfirm', { name }) : t('core.online.admin.transferConfirm', { name })}
        onClose={close}
        actions={[
          {
            label: ask === 'kick' ? t('core.online.admin.kick') : t('core.online.admin.transfer'),
            kind: 'primary',
            onClick: () => {
              if (member) {
                if (ask === 'kick') spy.net.kick(member.pid);
                else spy.net.transferAdmin(member.pid);
              }
              close();
            },
          },
          { label: t('core.common.cancel'), kind: 'secondary', onClick: close },
        ]}
      />
    </>
  );
}

/* ─────────────────────────── The own card ─────────────────────────── */

/**
 * This phone's card: a cover with «Показати», the card with «Сховати». On one's own phone there
 * is no pass button; the card still hides when the app loses focus or after a minute untouched.
 */
function OwnCard({
  view,
  lead,
  onShown,
  onHidden,
  onGuess,
}: {
  view: SpyView;
  lead: string;
  onShown?: () => void;
  onHidden?: () => void;
  onGuess?: () => void;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [guardUntil] = useState(() => performance.now() + 300);
  const r = useReveal({ persist: true, onShow: () => onShown?.(), disabledUntil: guardUntil });
  const { spec, measure } = useSlab(view.locations, stageRef, `${view.round}`);
  const me = view.players.find((p) => p.me);
  const card = view.card;
  const wasShown = useRef(false);
  useEffect(() => {
    if (r.shown) wasShown.current = true;
    else if (wasShown.current) onHidden?.();
  }, [r.shown]);
  return (
    <>
      <div class="deal__stage" ref={stageRef}>
        {r.shown && card ? (
          <div class="deal__card">
            <RoleCard card={card} who={me?.name ?? ''} spec={spec} measure={measure} />
            {onGuess && view.canGuess && (
              <Button
                kind="ghost"
                class="online__guess"
                onClick={() => {
                  r.hide();
                  onGuess();
                }}
              >
                {t('spy.online.guessButton')}
              </Button>
            )}
          </div>
        ) : (
          <Folder tab={t('spy.game.card.secret')} class="role-card role-card--cover">
            <p class="cover__lead">{lead}</p>
            <div class="cover__name">
              <FitText text={me?.name ?? ''} max={104} min={36} />
            </div>
            <p class="cover__hint">{t('spy.game.deal.hintOthers')}</p>
          </Folder>
        )}
      </div>
      <div class="deal__controls online__controls">
        {r.shown ? (
          // Guarded like «Передати»: the tap that opened the card lands here on a touchscreen.
          <GuardedButton
            armAt={r.shownAt !== null && r.releasedAt !== null ? Math.max(r.shownAt + PASS_MIN_VIEW_MS, r.releasedAt + PASS_AFTER_RELEASE_MS) : null}
            class="btn btn--primary btn--md btn--block online__hide"
            onTap={() => r.hide()}
          >
            {t('spy.online.hide')}
          </GuardedButton>
        ) : (
          <RevealPad pad={r.padProps} shown={false} pressing={r.pressing} word={t('spy.online.show')} />
        )}
      </div>
    </>
  );
}

/* ─────────────────────────── Deal ─────────────────────────── */

function Deal({ spy, view, onConn }: { spy: SpyOnline; view: SpyView; onConn: () => void }) {
  const me = view.players.find((p) => p.me);
  const [again, setAgain] = useState(false);
  const seated = view.players.filter((p) => p.seated);
  const ready = seated.filter((p) => p.ready);
  const waiting = seated.filter((p) => !p.ready).map((p) => p.name);
  const meta = t('spy.online.phase.deal');
  if (!me?.ready || again) {
    return (
      <div class="deal deal--online">
        <Band spy={spy} meta={meta} onConn={onConn} />
        <OwnCard
          view={view}
          lead={t('spy.game.card.labelRole')}
          onHidden={() => {
            if (!me?.ready) spy.ready();
            setAgain(false);
          }}
        />
      </div>
    );
  }
  return (
    <div class="stage">
      <Band spy={spy} meta={meta} onConn={onConn} />
      <div class="stage__body">
        <Folder tab={t('spy.game.card.secret')}>
          <p class="online-count">{t('spy.online.readyCount', { ready: ready.length, total: seated.length })}</p>
          {waiting.length > 0 && <p class="note online__waiting">{t('spy.online.waitingFor', { names: waiting.join(t('spy.home.summaryNamesSeparator')) })}</p>}
        </Folder>
      </div>
      <div class="dock">
        <Button kind="ghost" icon="eye" block onClick={() => setAgain(true)}>
          {t('spy.online.myRole')}
        </Button>
        {spy.net.amAdmin.value && (
          <Button kind="primary" size="lg" block onClick={() => spy.startRound()}>
            {t('spy.online.startRound')}
          </Button>
        )}
      </div>
    </div>
  );
}

/* ─────────────────────────── Round, vote, results ─────────────────────────── */

function Round({ spy, view, onConn }: { spy: SpyOnline; view: SpyView; onConn: () => void }) {
  const admin = spy.net.amAdmin.value;
  const [roleOpen, setRoleOpen] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [guessOpen, setGuessOpen] = useState(false);
  const [closeAsk, setCloseAsk] = useState(false);
  const timer = view.timer;
  const over = !!timer && timer.left <= 0;
  const s = view.settings;
  const meta = [s ? modeName(s.mode) : '', t(`spy.online.phase.${view.phase}`)].filter(Boolean).join(SEP);
  const checks = view.players.filter((p) => p.checks > 0);
  const vote = view.vote;

  let main: ComponentChildren;
  let actions: ComponentChildren = null;
  if (view.phase === 'vote' && vote) {
    const choices = view.players.filter((p) => p.seated && !p.me);
    main = (
      <section class="online-vote">
        <h1 class="online-title">{t('spy.online.voteTitle')}</h1>
        <p class="note">{t('spy.online.voteChange')}</p>
        <div class="online-vote__grid" role="radiogroup" aria-label={t('spy.online.voteTitle')}>
          {choices.map((p) => (
            <button
              type="button"
              key={p.pid}
              role="radio"
              aria-checked={vote.mine === p.pid}
              class={['choice', 'online-vote__pick', vote.mine === p.pid && 'is-on'].filter(Boolean).join(' ')}
              onClick={() => spy.vote(p.pid)}
              dir="auto"
            >
              <span class="choice__title">{p.name}</span>
              {vote.mine === p.pid && <Icon name="check" />}
            </button>
          ))}
        </div>
        <p class="online-count online-count--small">{t('spy.online.votedCount', { voted: vote.voted, total: vote.total })}</p>
      </section>
    );
    if (admin)
      actions = (
        <Button kind={vote.missing === 0 ? 'primary' : 'secondary'} size="lg" block onClick={() => (vote.missing > 0 ? setCloseAsk(true) : spy.closeVote())}>
          {t('spy.online.closeVote')}
        </Button>
      );
  } else if (view.phase === 'results' && vote) {
    main = (
      <Folder tab={t('spy.online.phase.results')}>
        <ul class="votes">
          {(vote.tally ?? []).map((x) => (
            <li key={x.pid}>
              <span dir="auto">{x.name}</span>
              <b>{x.votes}</b>
            </li>
          ))}
        </ul>
        {vote.missing > 0 && <p class="note online__missing">{tn('spy.online.notVoted', vote.missing)}</p>}
      </Folder>
    );
    actions = admin ? (
      <>
        <Button kind="ghost" block onClick={() => spy.continueRound()}>
          {t('spy.online.continueRound')}
        </Button>
        <Button kind="primary" size="lg" block onClick={() => spy.reveal()}>
          {t('spy.online.revealButton')}
        </Button>
      </>
    ) : (
      <p class="note online__wait">{t('spy.online.waitingResults')}</p>
    );
  } else {
    main = (
      <>
        {timer ? (
          <section class={['timer', !timer.running && !over && 'is-paused'].filter(Boolean).join(' ')} role="timer" aria-live="off">
            <p class="field-label">{over ? t('spy.game.round.timeUpLabel') : timer.running ? t('spy.game.round.timerLabel') : t('spy.game.round.paused')}</p>
            <p class="timer__digits">{formatClock(timer.left)}</p>
            <div class="timer__bar" aria-hidden="true">
              <i style={{ transform: `scaleX(${Math.max(0, Math.min(1, timer.left / Math.max(1, timer.total)))})` }} />
            </div>
            {admin && (
              <div class="timer__controls">
                {!over &&
                  (timer.running ? (
                    <button type="button" class="chip" onClick={() => spy.pauseTimer()}>
                      <Icon name="pause" />
                      {t('spy.online.pause')}
                    </button>
                  ) : (
                    <button type="button" class="chip" onClick={() => spy.resumeTimer()}>
                      <Icon name="play" />
                      {t('spy.online.resume')}
                    </button>
                  ))}
                <button type="button" class="chip" aria-label={t('spy.game.round.addMinuteAria')} onClick={() => spy.addMinute()}>
                  <Icon name="plus" />
                  {t('spy.game.round.addMinute')}
                </button>
              </div>
            )}
          </section>
        ) : (
          <section class="timer timer--none">
            <p class="field-label">{t('spy.game.round.noTimerLabel')}</p>
            <p class="note">{t('spy.game.round.noTimer')}</p>
          </section>
        )}
        {view.starter && (
          <section class="round__lead">
            <p class="field-label">{t('spy.game.round.starterWords')}</p>
            <p class="round__name" dir="auto">
              {view.starter}
            </p>
          </section>
        )}
      </>
    );
    if (admin)
      actions = (
        <Button kind={over ? 'primary' : 'secondary'} size="lg" block onClick={() => spy.openVote()}>
          {t('spy.online.openVote')}
        </Button>
      );
  }

  return (
    <div class="round round--online">
      <Band spy={spy} meta={meta} onConn={onConn} />
      <div class="round__body">
        {main}
        {view.guess && <p class="online__guessline">{guessLine(view)}</p>}
        {checks.length > 0 && (
          <div class="round__audit">
            {checks.map((p) => (
              <p key={p.pid}>
                <Icon name="eye" size={20} />
                <span>{tn('spy.online.rechecked', p.checks, { name: p.name })}</span>
              </p>
            ))}
          </div>
        )}
      </div>
      <div class="dock">
        <div class="dock__pair">
          <Button kind="ghost" icon="list" onClick={() => setListOpen(true)}>
            {t('spy.game.round.locations')}
          </Button>
          <Button kind="ghost" icon="eye" onClick={() => setRoleOpen(true)}>
            {t('spy.online.myRole')}
          </Button>
        </div>
        {actions}
      </div>

      <Sheet open={roleOpen} onClose={() => setRoleOpen(false)} title={t('spy.online.myRole')}>
        {roleOpen && (
          <div class="recheck online-recheck" data-stage="dark">
            <OwnCard
              view={view}
              lead={t('spy.game.round.recheckLead')}
              onShown={() => spy.recheck()}
              onGuess={() => {
                setRoleOpen(false);
                setGuessOpen(true);
              }}
            />
          </div>
        )}
      </Sheet>
      <LocationsSheet view={view} open={listOpen} onClose={() => setListOpen(false)} />
      {guessOpen && <GuessSheet spy={spy} view={view} onClose={() => setGuessOpen(false)} />}
      <Dialog
        open={closeAsk}
        title={t('spy.online.closeVoteMissing')}
        onClose={() => setCloseAsk(false)}
        actions={[
          {
            label: t('spy.online.closeVote'),
            kind: 'primary',
            onClick: () => {
              setCloseAsk(false);
              spy.closeVote();
            },
          },
          { label: t('core.common.cancel'), kind: 'secondary', onClick: () => setCloseAsk(false) },
        ]}
      >
        {vote && <p>{tn('spy.online.notVoted', vote.missing)}</p>}
      </Dialog>
    </div>
  );
}

function guessLine(view: SpyView): string {
  const g = view.guess!;
  return t(g.ok ? 'spy.online.guessRight' : 'spy.online.guessWrong', { name: g.by, location: g.text });
}

function LocationsSheet({ view, open, onClose }: { view: SpyView; open: boolean; onClose: () => void }) {
  const [q, setQ] = useState('');
  const key = searchKey(q);
  const list = view.locations;
  const shown = key ? list.filter((l) => searchKey(l).includes(key)) : list;
  return (
    <Sheet open={open} onClose={onClose} title={t('spy.game.round.locationsTitle', { count: list.length })} wide>
      {list.length > 12 && <SearchField value={q} onInput={setQ} placeholder={t('spy.game.round.searchLocation')} />}
      <ul class="loc-grid">
        {shown.map((l) => (
          <li key={l} dir="auto">
            {l}
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

/** The spy names the location: pick from the public list, then confirm (it ends the round). */
function GuessSheet({ spy, view, onClose }: { spy: SpyOnline; view: SpyView; onClose: () => void }) {
  const [q, setQ] = useState('');
  const [pick, setPick] = useState<string | null>(null);
  const [ask, setAsk] = useState(false);
  const key = searchKey(q);
  const shown = useMemo(() => (key ? view.locations.filter((l) => searchKey(l).includes(key)) : view.locations), [key, view.locations]);
  // The picker says "I am the spy": it hides like a card when the app loses focus.
  useEffect(() => {
    const hide = () => onClose();
    const vis = () => document.visibilityState !== 'visible' && onClose();
    window.addEventListener('blur', hide);
    document.addEventListener('visibilitychange', vis);
    return () => {
      window.removeEventListener('blur', hide);
      document.removeEventListener('visibilitychange', vis);
    };
  }, []);
  return (
    <>
      <Sheet
        open={!ask}
        onClose={onClose}
        title={t('spy.online.guessTitle')}
        wide
        footer={
          <Button kind="primary" block disabled={!pick} onClick={() => setAsk(true)}>
            {t('spy.online.guessName')}
            {pick && <span class="btn__count">{pick}</span>}
          </Button>
        }
      >
        {view.locations.length > 12 && <SearchField value={q} onInput={setQ} placeholder={t('spy.game.round.searchLocation')} />}
        <div class="online-guess" role="radiogroup" aria-label={t('spy.online.guessTitle')}>
          {shown.map((l) => (
            <button type="button" role="radio" aria-checked={pick === l} key={l} class={['online-guess__loc', pick === l && 'is-on'].filter(Boolean).join(' ')} onClick={() => setPick(l)} dir="auto">
              {l}
            </button>
          ))}
        </div>
      </Sheet>
      <Dialog
        open={ask}
        title={t('spy.online.guessConfirm', { location: pick ?? '' })}
        onClose={() => setAsk(false)}
        actions={[
          {
            label: t('spy.online.guessName'),
            kind: 'primary',
            onClick: () => {
              if (pick) spy.guess(pick);
              onClose();
            },
          },
          { label: t('core.common.cancel'), kind: 'secondary', onClick: () => setAsk(false) },
        ]}
      />
    </>
  );
}

/* ─────────────────────────── Reveal and the next round ─────────────────────────── */

function Reveal({ spy, view, onConn }: { spy: SpyOnline; view: SpyView; onConn: () => void }) {
  const rv = view.reveal;
  const admin = spy.net.amAdmin.value;
  return (
    <div class="stage reveal">
      <Band spy={spy} meta={t('spy.game.reveal.classified')} onConn={onConn} />
      <div class="stage__body">
        <Folder tab={t('spy.game.reveal.closed')} class="reveal__folder">
          <p class="folder__label">{t('spy.game.reveal.location')}</p>
          <div class="reveal__location">
            <FitText text={rv?.location ?? ''} max={72} min={28} />
          </div>
          {rv?.theme && <p class="reveal__module">{rv.theme}</p>}
          <div class="reveal__spies">
            <p class="folder__label">{(rv?.spies.length ?? 0) > 1 ? t('spy.game.reveal.spies') : t('spy.game.reveal.spy')}</p>
            <ul>
              {(rv?.spies ?? []).map((s) => (
                <li key={s} dir="auto">
                  {s}
                </li>
              ))}
            </ul>
          </div>
          {view.guess && <p class="note online__guessline">{guessLine(view)}</p>}
        </Folder>
      </div>
      <div class="dock">
        {admin ? (
          spy.canDeal.value ? (
            <Button kind="primary" size="lg" block onClick={() => spy.deal() || toast(t('spy.setup.blockerTooFewLocations'))}>
              {t('spy.online.nextRound')}
            </Button>
          ) : (
            <p class="note online__wait">{t('spy.online.needPlayers')}</p>
          )
        ) : (
          <p class="note online__wait">{t('core.online.waitingAdmin')}</p>
        )}
      </div>
    </div>
  );
}

function NextRound({ spy, view, onConn, onLeave }: { spy: SpyOnline; view: SpyView; onConn: () => void; onLeave: () => void }) {
  return (
    <div class="stage">
      <Band spy={spy} meta={t(`spy.online.phase.${view.phase}`)} onConn={onConn} />
      <div class="stage__body">
        <Folder tab={t('spy.online.phase.lobby')}>
          <p class="online-count">{t('spy.online.waitingNextRound')}</p>
        </Folder>
      </div>
      <div class="dock">
        <Button kind="secondary" size="lg" block onClick={onLeave}>
          {t('core.online.leave')}
        </Button>
      </div>
    </div>
  );
}
