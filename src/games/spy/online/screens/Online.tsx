/**
 * Online «Шпигун» screens (contract docs/concepts/07-online-ui-contract.md, looks docs/concepts/12-redesign.md).
 * Loaded on demand by screens/OnlineLazy.tsx; never part of the offline bundle.
 *
 * One route (`spy/online`) shows whatever the room is doing: entry → searching → lobby → deal →
 * round → vote → results → reveal → next round. Every phone shows only its own card.
 */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { openSpyOnline, settingsFromSetup, type SpyOnline } from '../store';
import type { SpyRoom, SpyView } from '../logic';
import type { Member } from '../../../../core/net/store';
import { Button, Dialog, FitText, Screen, SearchField, Sheet, Toggle, toast } from '../../../../core/ui/components';
import { useReveal, RevealPad, GuardedButton, HANDOVER_GUARD_MS, PASS_MIN_VIEW_MS, PASS_AFTER_RELEASE_MS } from '../../../../core/ui/deal';
import { formatClock } from '../../../../core/ui/clock';
import { primeAudio, useClockSounds, useWakeLock } from '../../../../core/ui/device';
import {
  Band as CoreBand,
  CodeBlock,
  ConnSheet,
  Entry as CoreEntry,
  keepInRoom,
  LeaveDialog,
  NameSheet,
  PeopleList,
  PersonSheet,
  Searching,
  useNotices,
  type OnlineShell,
} from '../../../../core/screens/online/Shared';
import { trackRoom } from '../../../../core/state/join';
import { t, tn } from '../../../../core/i18n';
import { autoSpies, autoTimerMinutes, clampSpies } from '../../logic/engine';
import { searchKey } from '../../logic/pool';
import { setup, tips } from '../../state/store';
import { CountingWire } from '../../drawings';
import { LocationsSheet, PlaceAnswer, SpyAnswer } from '../../screens/game/Game';
import { noteRoom, RoleCard, RoleCardCover, useSlab } from '../../screens/game/RoleCard';
import { GameSaid, ModeSheet, ModulesSheet, SpiesSheet, TimerSheet, type SetupSheet } from '../../screens/Setup';
import { onlineBack, onlineSecret } from '../../screens/online-flag';
import './online.css';

/** The loader's entry: opens the one store, wires the app lifecycle, returns the screen. */
export async function loadOnline() {
  const spy = await openSpyOnline();
  keepInRoom(spy.net);
  trackRoom('spy', spy.net);
  return function OnlineRoute() {
    return <OnlineScreen spy={spy} />;
  };
}

/* ─────────────────────────── Helpers ─────────────────────────── */

function nameOfPid(view: SpyView | null, pid: string): string {
  return view?.players.find((p) => p.pid === pid)?.name ?? '';
}

/** The shared online screens' view of this game (names come from the Spy view). */
const shells = new WeakMap<SpyOnline, OnlineShell<SpyRoom>>();
function shellOf(spy: SpyOnline): OnlineShell<SpyRoom> {
  let s = shells.get(spy);
  if (!s) {
    s = { net: spy.net, game: 'spy', invite: () => t('core.online.shareText', { code: spy.net.code.value ?? '' }), nameOf: (pid) => nameOfPid(spy.view.value, pid), setName: spy.setName, createRoom: spy.createRoom, joinRoom: spy.joinRoom };
    shells.set(spy, s);
  }
  return s;
}

/* ─────────────────────────── The screen ─────────────────────────── */

const GAME_PHASES = new Set(['deal', 'round', 'vote', 'results', 'reveal']);

export function OnlineScreen({ spy }: { spy: SpyOnline }) {
  const net = spy.net;
  const shell = shellOf(spy);
  const phase = net.phase.value;
  const view = spy.view.value;
  const [leaveAsk, setLeaveAsk] = useState(false);
  const [connOpen, setConnOpen] = useState(false);
  const inRoom = phase === 'joined' || phase === 'searching';
  const inGame = phase === 'joined' && !!view && GAME_PHASES.has(view.phase);
  useWakeLock(inGame && view!.phase !== 'reveal');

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
  useNotices(shell);

  const leave = () => {
    setLeaveAsk(false);
    void net.leave();
  };
  const onLeave = () => setLeaveAsk(true);
  const onConn = () => setConnOpen(true);

  let body: ComponentChildren;
  if (phase === 'idle' || phase === 'failed') body = <Entry spy={spy} />;
  else if (phase === 'searching' || !view) body = <Searching shell={shell} onLeave={onLeave} />;
  else if (view.phase === 'lobby') body = <Lobby spy={spy} view={view} onLeave={onLeave} onConn={onConn} />;
  // An admin who was not dealt in (their phone was gone) still leads the round for the others.
  else if (!view.seated && !net.amAdmin.value) body = <NextRound spy={spy} onConn={onConn} onLeave={onLeave} />;
  else if (view.phase === 'deal') body = <Deal spy={spy} view={view} onConn={onConn} />;
  else if (view.phase === 'reveal') body = <Reveal spy={spy} view={view} onConn={onConn} />;
  else body = <Round spy={spy} view={view} onConn={onConn} />;

  return (
    <Screen name="online" game="spy" stage={inGame} bright={inGame && view!.seated && view!.phase === 'reveal'}>
      {body}
      <ConnSheet shell={shell} open={connOpen} onClose={() => setConnOpen(false)} onLeave={onLeave} />
      <LeaveDialog open={leaveAsk} onClose={() => setLeaveAsk(false)} onLeave={leave} />
    </Screen>
  );
}

function Band({ meta = '', onConn, onBack, spy }: { meta?: ComponentChildren; onConn?: () => void; onBack?: () => void; spy: SpyOnline }) {
  return <CoreBand shell={shellOf(spy)} meta={meta} onConn={onConn} onBack={onBack} />;
}

function Entry({ spy }: { spy: SpyOnline }) {
  const privacy = !tips.value.includes('online-privacy');
  return <CoreEntry shell={shellOf(spy)} privacy={privacy} onPrivacySeen={() => (tips.value = [...tips.value, 'online-privacy'])} />;
}

/* ─────────────────────────── Lobby ─────────────────────────── */

function Lobby({ spy, view, onLeave, onConn }: { spy: SpyOnline; view: SpyView; onLeave: () => void; onConn: () => void }) {
  const net = spy.net;
  const shell = shellOf(spy);
  const admin = net.amAdmin.value;
  const n = net.members.value.length;
  const [sheet, setSheet] = useState<null | SetupSheet>(null);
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

  const s = view.settings;
  return (
    <div class="play online-lobby">
      <Band spy={spy} meta={t('core.online.room')} onBack={onLeave} onConn={onConn} />
      <div class="online__body">
        <CodeBlock shell={shell} lobby />
        <PeopleList shell={shell} admin={admin} onMe={() => setNameOpen(true)} onPerson={setPerson} />
        {s && (
          <div class="says">
            <GameSaid
              spies={s.spies > 0 ? clampSpies(s.spies, Math.max(3, n)) : autoSpies(Math.max(3, n))}
              mode={s.mode}
              minutes={s.timer < 0 ? autoTimerMinutes(s.mode, Math.max(3, n)) : Math.round(s.timer / 60)}
              sets={s.modules}
              rules={s.rules}
              onOpen={admin ? setSheet : undefined}
            />
          </div>
        )}
        {admin && s && s.mode !== 'near' && (
          <div class="online__toggle">
            <Toggle checked={s.allowGuess} onChange={(v) => net.act('spy:settings', { settings: settingsFromSetup(v) })} label={t('spy.online.allowGuess')} hint={t('spy.online.allowGuessHint')} />
          </div>
        )}
      </div>
      <div class="dock">
        <AdminDeal spy={spy} label={t(setupNow.mode === 'near' ? 'spy.setup.dealButtonNear' : 'spy.online.deal')} />
      </div>

      <ModeSheet open={sheet === 'mode'} onClose={() => setSheet(null)} />
      <SpiesSheet open={sheet === 'spies'} onClose={() => setSheet(null)} players={n} />
      <TimerSheet open={sheet === 'timer'} onClose={() => setSheet(null)} />
      <ModulesSheet open={sheet === 'modules'} onClose={() => setSheet(null)} />
      <PersonSheet shell={shell} member={person} onClose={() => setPerson(null)} />
      <NameSheet shell={shell} open={nameOpen} onClose={() => setNameOpen(false)} doneLabel={t('spy.setup.done')} />
    </div>
  );
}

/** «Роздати ролі» for the admin, what everybody waits for on the other phones. */
function AdminDeal({ spy, label }: { spy: SpyOnline; label: string }) {
  // It takes the place of the button that led here: an impatient second tap must not deal.
  const [since] = useState(() => performance.now());
  if (!spy.net.amAdmin.value) return <p class="note online__wait">{t('core.online.waitingAdmin')}</p>;
  const old = spy.tooOld.value;
  if (old.length > 0) return <p class="note online__wait">{t('spy.online.tooOld', { names: old.join(', ') })}</p>;
  if (!spy.canDeal.value) return <p class="note online__wait">{t('spy.online.needPlayers')}</p>;
  return (
    <GuardedButton armAt={since + HANDOVER_GUARD_MS} class="btn btn--primary btn--lg btn--block" onTap={() => spy.deal() || toast(t('spy.setup.blockerTooFewLocations'))}>
      {label}
    </GuardedButton>
  );
}

/* ─────────────────────────── The own card ─────────────────────────── */

/**
 * This phone's card: a cover, then the card with «Сховати». On one's own phone there is no pass
 * button; the card still hides when the app loses focus or after a minute untouched.
 */
function OwnCard({ view, onShown, onHidden, onGuess }: { view: SpyView; onShown?: () => void; onHidden?: () => void; onGuess?: () => void }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [guardUntil] = useState(() => performance.now() + 300);
  const r = useReveal({ persist: true, onShow: () => {
    primeAudio(); // iOS: this tap lets the clock sound later
    onShown?.();
  }, disabledUntil: guardUntil });
  const card = view.card;
  // «Схоже слово» has no public list: this phone's card is measured by its own word.
  const { spec, measure } = useSlab(view.near ? [card?.title ?? ''] : view.locations, stageRef, `${view.round}`, view.near);
  const me = view.players.find((p) => p.me);
  const seats = view.players.filter((p) => p.seated).map((p) => p.name);
  const s = view.settings;
  const spies = s ? (s.spies > 0 ? clampSpies(s.spies, seats.length) : autoSpies(seats.length)) : 1;
  const room = !view.near && s?.rules.spiesKnowEachOther && spies > 1 ? noteRoom(seats, spies, s.modules) : undefined;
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
            <RoleCard card={card} near={view.near} who={me?.name ?? ''} spec={spec} measure={measure} room={room} />
          </div>
        ) : (
          <RoleCardCover room={room}>
            <div class="cover__name">
              <FitText text={me?.name ?? ''} max={88} min={34} />
            </div>
            <p class="cover__hint">{t('core.deal.hintOthers')}</p>
          </RoleCardCover>
        )}
      </div>
      <div class="deal__controls">
        {r.shown ? (
          <>
            {onGuess && view.canGuess && (
              <Button
                block
                onClick={() => {
                  r.hide();
                  onGuess();
                }}
              >
                {t('spy.online.guessButton')}
              </Button>
            )}
            {/* Guarded like «Передати»: the tap that opened the card lands here on a touchscreen. */}
            <GuardedButton
              armAt={r.shownAt !== null && r.releasedAt !== null ? Math.max(r.shownAt + PASS_MIN_VIEW_MS, r.releasedAt + PASS_AFTER_RELEASE_MS) : null}
              class="btn btn--primary btn--block"
              onTap={() => r.hide()}
            >
              {t('spy.online.hide')}
            </GuardedButton>
          </>
        ) : (
          <RevealPad pad={r.padProps} shown={false} pressing={r.pressing} word={t(view.near ? 'spy.game.card.openNear' : 'spy.online.show')} />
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
  const recheck = !!view.settings?.rules.allowRecheck;
  const looking = view.seated && (!me?.ready || again);
  const since = useMemo(() => performance.now(), [looking]);
  if (looking) {
    return (
      <div class="play deal deal--online">
        <Band spy={spy} onConn={onConn} />
        <OwnCard
          view={view}
          onShown={() => {
            if (me?.ready) spy.recheck();
          }}
          onHidden={() => {
            if (!me?.ready) spy.ready();
            setAgain(false);
          }}
        />
      </div>
    );
  }
  return (
    <div class="play">
      <Band spy={spy} onConn={onConn} />
      <div class="online__body online__body--center">
        <h1 class="big">{t(view.near ? 'spy.online.readyTitleNear' : 'spy.online.readyTitle', { ready: ready.length, total: seated.length })}</h1>
        {waiting.length > 0 && <p class="lead">{t('spy.online.waitingFor', { names: waiting.join(', ') })}</p>}
        {!view.seated && <p class="note">{t('spy.online.adminUnseated')}</p>}
      </div>
      <CountingWire n={seated.length} landed={seated.map((p) => p.ready)} />
      <div class="dock">
        {view.seated && recheck && (
          <Button block onClick={() => setAgain(true)}>
            {t(view.near ? 'spy.game.round.myWord' : 'spy.online.myRole')}
          </Button>
        )}
        {spy.net.amAdmin.value && (
          // Appears where «Сховати» was: a second tap there must not start without the others.
          <GuardedButton armAt={since + HANDOVER_GUARD_MS} class="btn btn--secondary btn--block" onTap={() => spy.startRound()}>
            {t('spy.online.startRound')}
          </GuardedButton>
        )}
      </div>
    </div>
  );
}

/**
 * Two actions are newer than the first online version. A phone with that version may hold the room, and
 * it leaves them out: say so instead of letting the button do nothing.
 */
function expectChange(spy: SpyOnline, run: () => void): void {
  const now = () => `${spy.view.value?.round}-${spy.view.value?.phase}`;
  const before = now();
  run();
  setTimeout(() => {
    if (spy.net.phase.value === 'joined' && now() === before) toast(t('spy.online.oldHost'));
  }, 6000);
}

/* ─────────────────────────── Round, vote, results ─────────────────────────── */

function Talk({ spy, view }: { spy: SpyOnline; view: SpyView }) {
  const admin = spy.net.amAdmin.value;
  const timer = view.timer;
  const over = !!timer && timer.left <= 0;
  const words = view.settings?.mode !== 'questions';
  useClockSounds(timer?.left ?? 1, !!timer?.running);
  return (
    <>
      {timer && (
        <section class={['timer', !timer.running && !over && 'is-paused', timer.left >= 600_000 && 'timer--long'].filter(Boolean).join(' ')} role="timer" aria-live="off" aria-label={t('spy.game.round.clockLabel')}>
          <p class="timer__digits">{formatClock(timer.left)}</p>
          {admin && (
            <div class="timer__controls">
              {!over && (
                <button type="button" class="chip" onClick={() => (timer.running ? spy.pauseTimer() : spy.resumeTimer())}>
                  {timer.running ? t('spy.game.round.pause') : t('spy.game.round.resume')}
                </button>
              )}
              <button type="button" class="chip" aria-label={t('spy.game.round.addMinuteAria')} onClick={() => spy.addMinute()}>
                {t('spy.game.round.addMinute')}
              </button>
            </div>
          )}
        </section>
      )}
      {view.starter && (
        <section class="round__lead">
          <h1 class="round__starter">
            {words ? t('spy.game.round.starterWords') : t('spy.game.round.starterQuestions')}{' '}
            <span class="round__name">
              <FitText text={view.starter} max={92} min={34} />
            </span>
          </h1>
          <p class="lead">{t(view.near ? 'spy.game.round.ruleNear' : words ? 'spy.game.round.ruleWords' : 'spy.game.round.ruleQuestions')}</p>
        </section>
      )}
    </>
  );
}

function Ballot({ spy, view }: { spy: SpyOnline; view: SpyView }) {
  const vote = view.vote!;
  // Marked at once; the host confirms a moment later.
  const [pick, setPick] = useState<string | null>(null);
  const mine = pick ?? vote.mine;
  return (
    <section class="online-vote">
      <h1 class="big">{t('spy.online.voteTitle')}</h1>
      {view.seated && <p class="lead">{t('spy.online.voteChange')}</p>}
      <div class="pick-grid" role="radiogroup" aria-label={t('spy.online.voteTitle')} hidden={!view.seated}>
        {view.players
          .filter((p) => p.seated && !p.me)
          .map((p) => (
            <button
              type="button"
              key={p.pid}
              role="radio"
              aria-checked={mine === p.pid}
              class={mine === p.pid ? 'pick is-on' : 'pick'}
              onClick={() => {
                setPick(p.pid);
                spy.vote(p.pid);
              }}
              dir="auto"
            >
              {p.name}
            </button>
          ))}
      </div>
      <p class="online-vote__count">{t('spy.online.votedCount', { voted: vote.voted, total: vote.total })}</p>
    </section>
  );
}

/** Two or more names share the first place. */
const tied = (view: SpyView): boolean => {
  const tally = view.vote?.tally ?? [];
  return tally.length > 1 && tally[0]!.votes === tally[1]!.votes;
};

function Tally({ view }: { view: SpyView }) {
  const vote = view.vote!;
  const tally = vote.tally ?? [];
  const most = Math.max(1, tally[0]?.votes ?? 1);
  return (
    <section class="online-vote">
      {tied(view) || !tally.length ? (
        <h1 class="big">{tally.length ? t('spy.online.resultsTie') : t('spy.online.resultsNone')}</h1>
      ) : (
        <h1 class="round__starter">
          {t('spy.online.resultsTop')}{' '}
          <span class="round__name">
            <FitText text={tally[0]!.name} max={72} min={30} />
          </span>
        </h1>
      )}
      <ul class="votes">
        {tally.map((x) => (
          <li key={x.pid} style={{ '--share': x.votes / most } as never}>
            <span dir="auto">{x.name}</span>
            <b>{x.votes}</b>
          </li>
        ))}
      </ul>
      {vote.missing > 0 && <p class="note">{tn('spy.online.notVoted', vote.missing)}.</p>}
    </section>
  );
}

function Round({ spy, view, onConn }: { spy: SpyOnline; view: SpyView; onConn: () => void }) {
  const admin = spy.net.amAdmin.value;
  const [roleOpen, setRoleOpen] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [guessOpen, setGuessOpen] = useState(false);
  const [closeAsk, setCloseAsk] = useState(false);
  const checks = view.players.filter((p) => p.checks > 0);
  const vote = view.vote;
  const talking = view.phase === 'round';
  // The buttons change under the finger with the phase: each new set sleeps for a moment.
  const armAt = useMemo(() => performance.now(), [view.phase]) + HANDOVER_GUARD_MS;
  const main = (label: string, run: () => void, kind = 'primary') => (
    <GuardedButton armAt={armAt} class={`btn btn--${kind} btn--lg btn--block`} onTap={run}>
      {label}
    </GuardedButton>
  );
  const recheck = !!view.settings?.rules.allowRecheck;
  const mine = t(view.near ? 'spy.game.round.myWord' : 'spy.online.myRole');

  let actions: ComponentChildren = null;
  if (view.phase === 'vote' && vote) {
    actions = admin && main(t('spy.online.closeVote'), () => (vote.missing > 0 ? setCloseAsk(true) : spy.closeVote()), vote.missing === 0 ? 'primary' : 'secondary');
  } else if (view.phase === 'results' && vote) {
    const again = tied(view);
    actions = admin ? (
      <>
        <div class="pair pair--rows">
          <Button onClick={() => spy.continueRound()}>{t('spy.online.continueRound')}</Button>
          {again && (
            <GuardedButton armAt={armAt} class="btn btn--secondary" onTap={() => spy.reveal()}>
              {t('spy.online.revealButton')}
            </GuardedButton>
          )}
        </div>
        {again ? main(t('spy.online.voteAgain'), () => expectChange(spy, () => spy.openVote())) : main(t('spy.online.revealButton'), () => spy.reveal())}
      </>
    ) : (
      <p class="note online__wait">{t('spy.online.waitingResults')}</p>
    );
  } else if (admin) {
    actions = main(t('spy.game.round.vote'), () => spy.openVote());
  }

  return (
    <div class={['play round round--online', talking && !view.timer && 'round--notimer'].filter(Boolean).join(' ')}>
      <Band spy={spy} onConn={onConn} />
      <div class="round__body">
        {view.phase === 'vote' && vote ? <Ballot spy={spy} view={view} /> : view.phase === 'results' && vote ? <Tally view={view} /> : <Talk spy={spy} view={view} />}
        {!view.seated && <p class="note">{t('spy.online.adminUnseated')}</p>}
        {checks.length > 0 && (
          <div class="round__audit">
            <p>{t(view.near ? 'spy.game.round.auditChecksNear' : 'spy.online.rechecked', { list: checks.map((p) => t(p.checks > 1 ? 'core.deal.auditItem' : 'core.deal.auditOnce', { name: p.name, count: p.checks })).join(', ') })}</p>
          </div>
        )}
      </div>
      {talking && <CountingWire n={view.players.filter((p) => p.seated).length} landed={view.players.filter((p) => p.seated).map(() => true)} />}
      <div class="dock">
        {/* Also after the tally: a caught spy names the location from the own card. */}
        <div class="pair">
          {!view.near && <Button onClick={() => setListOpen(true)}>{t('spy.game.round.locations')}</Button>}
          {view.seated && recheck && <Button onClick={() => setRoleOpen(true)}>{mine}</Button>}
          {/* Without second looks the way to a guess cannot lead over the card, and it stands on every phone. */}
          {view.seated && !recheck && !view.near && view.settings?.allowGuess && !view.guess && (
            <Button onClick={() => (view.canGuess ? setGuessOpen(true) : toast(t('spy.online.guessOnlySpy')))}>{t('spy.online.guessButton')}</Button>
          )}
        </div>
        {actions}
      </div>

      <Sheet open={roleOpen} onClose={() => setRoleOpen(false)} title={mine}>
        {roleOpen && (
          <div class="recheck online-recheck" data-stage="">
            <OwnCard
              view={view}
              onShown={() => spy.recheck()}
              onGuess={() => {
                setRoleOpen(false);
                setGuessOpen(true);
              }}
            />
          </div>
        )}
      </Sheet>
      <LocationsSheet list={view.locations} open={listOpen} onClose={() => setListOpen(false)} />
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
        {vote && <p>{tn('spy.online.notVoted', vote.missing)}.</p>}
      </Dialog>
    </div>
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
        {view.locations.length > 40 && <SearchField value={q} onInput={setQ} placeholder={t('spy.game.round.searchLocation')} />}
        <div class="pick-grid" role="radiogroup" aria-label={t('spy.online.guessTitle')}>
          {shown.map((l) => (
            <button type="button" role="radio" aria-checked={pick === l} key={l} class={pick === l ? 'pick is-on' : 'pick'} onClick={() => setPick(l)} dir="auto">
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

/* ─────────────────────────── The end and the next round ─────────────────────────── */

function Reveal({ spy, view, onConn }: { spy: SpyOnline; view: SpyView; onConn: () => void }) {
  const rv = view.reveal;
  const seated = view.players.filter((p) => p.seated).map((p) => p.pid);
  const spies = rv?.spies ?? [];
  // «Схоже слово»: the names first, so that the spy can still say the word of the others.
  const closed = !!rv && rv.location === null;
  const since = useMemo(() => performance.now(), [closed]);
  const admin = spy.net.amAdmin.value;
  const g = view.guess;
  return (
    <div class="play finale is-done">
      <Band spy={spy} onConn={onConn} />
      <CountingWire n={seated.length} landed={seated.map(() => true)} white={(rv?.spyPids ?? []).map((pid) => seated.indexOf(pid))} />
      <div class="answers">
        {closed && <h1 class="big">{t(spies.length > 1 ? 'spy.game.vote.canGuessNearMany' : 'spy.game.vote.canGuessNear')}</h1>}
        <SpyAnswer names={spies} word={rv?.near} shown />
        {!closed && <PlaceAnswer location={rv?.location ?? ''} set={rv?.theme ?? ''} near={view.near} shown />}
        {g && <p class="online__guessline">{t(g.ok ? 'spy.online.guessRight' : 'spy.online.guessWrong', { name: g.by, location: g.text })}</p>}
      </div>
      <div class="dock">
        {closed ? (
          admin ? (
            <GuardedButton armAt={since + HANDOVER_GUARD_MS} class="btn btn--primary btn--lg btn--block" onTap={() => spy.openWord()}>
              {t('spy.game.vote.openWord')}
            </GuardedButton>
          ) : (
            <p class="note online__wait">{t('spy.online.waitingResults')}</p>
          )
        ) : (
          <>
            {admin && (
              <GuardedButton armAt={since + HANDOVER_GUARD_MS} class="btn btn--secondary btn--block" onTap={() => expectChange(spy, () => spy.toLobby())}>
                {t('spy.online.toLobby')}
              </GuardedButton>
            )}
            <AdminDeal spy={spy} label={t('spy.online.nextRound')} />
          </>
        )}
      </div>
    </div>
  );
}

function NextRound({ spy, onConn, onLeave }: { spy: SpyOnline; onConn: () => void; onLeave: () => void }) {
  return (
    <div class="play">
      <Band spy={spy} onConn={onConn} />
      <div class="online__body online__body--center">
        <h1 class="big">{t('spy.online.waitingNextRound')}</h1>
        <p class="lead">{t('spy.online.waitingNextRoundNote')}</p>
      </div>
      <div class="dock">
        <Button size="lg" block onClick={onLeave}>
          {t('core.online.leave')}
        </Button>
      </div>
    </div>
  );
}
