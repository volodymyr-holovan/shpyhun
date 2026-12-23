import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { game, setGame, startGame, endGame, GameError, library, setup, writeName } from '../../state/store';
import {
  addMinute,
  backToTalk,
  callVote,
  cardFor,
  clockWaits,
  comeBack,
  countAbsence,
  dealNext,
  extraOpens,
  goAway,
  isTimerRunning,
  openAnswer,
  pauseTimer,
  rechecks,
  recordCheck,
  recordOpen,
  renameSeat,
  resumeTimer,
  timeLeft,
  type Game as GameState,
} from '../../logic/engine';
import { buildPool, sortUk, searchKey } from '../../logic/pool';
import { cleanLine } from '../../../../core/logic/text';
import { NAME_MAX } from '../../../../core/state/roster';
import { Button, Dialog, IconButton, Screen, Sheet, SearchField, toast, FitText } from '../../../../core/ui/components';
import { keyboardUser } from '../../../../core/ui/taps';
import { PeopleSheet } from '../../../../core/ui/people';
import { noteRoom, RoleCard, RoleCardCover, RevealPad, useReveal, useSlab } from './RoleCard';
import { CountingWire } from '../../drawings';
import { usePeople } from '../Setup';
import { resetTo, route } from '../../../../core/ui/nav';
import { GuardedButton, HANDOVER_GUARD_MS, PASS_MIN_VIEW_MS, PASS_AFTER_RELEASE_MS, PassButton } from '../../../../core/ui/deal';
import { signal } from '@preact/signals';
import { haptic, primeAudio, useClockSounds, useWakeLock } from '../../../../core/ui/device';
import { formatClock, useNow } from '../../../../core/ui/clock';
import { locale, t } from '../../../../core/i18n';

/* ─────────────────────────── Shell ─────────────────────────── */

type Leave = null | 'deal' | 'round';

/** Set by the app-wide back guard; the game screen shows the leave dialog from it. */
export const leaveAsk = signal<Leave>(null);

/**
 * Installed once at boot (not in a component effect, which would leave a window
 * right after navigation where a fast back press slips through).
 */
export function gameBackGuard(): boolean {
  const cur = game.value;
  if (route.value.name !== 'spy/game' || !cur || cur.phase === 'reveal') return true;
  document.documentElement.classList.remove('role-open');
  // Also cancels a press still inside the reveal delay, so the card can't open under the dialog.
  window.dispatchEvent(new Event('blur'));
  leaveAsk.value = cur.phase === 'deal' ? 'deal' : 'round';
  return false;
}

const update = (fn: (x: GameState, now: number) => GameState) => {
  const cur = game.value;
  if (cur) setGame(fn(cur, Date.now()));
};

/** The app leaves the screen and comes back: the clock must not run out for an empty table. */
function useAway(): void {
  useEffect(() => {
    const vis = () => update(document.visibilityState === 'visible' ? comeBack : goAway);
    const hide = () => update(goAway);
    vis();
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('pagehide', hide);
    return () => {
      document.removeEventListener('visibilitychange', vis);
      window.removeEventListener('pagehide', hide);
    };
  }, []);
}

export function GameScreen() {
  const g = game.value;
  const leave = leaveAsk.value;
  const [peopleOpen, setPeopleOpen] = useState(false);
  const people = usePeople();
  const setLeave = (v: Leave) => {
    leaveAsk.value = v;
  };
  useWakeLock(!!g && g.phase !== 'reveal');
  useAway();
  useEffect(() => () => {
    leaveAsk.value = null;
  }, []);

  if (!g) {
    return (
      <Screen name="game" game="spy" stage>
        <div class="play">
          <h1 class="big">{t('spy.game.ended')}</h1>
          <div class="dock">
            <Button kind="primary" size="lg" block onClick={() => resetTo({ name: 'spy/home' })}>
              {t('spy.game.toHome')}
            </Button>
          </div>
        </div>
      </Screen>
    );
  }

  const redeal = () => {
    setLeave(null);
    setPeopleOpen(false);
    try {
      startGame();
      toast(t('spy.game.leave.redealt'));
    } catch (e) {
      toast(e instanceof GameError ? e.message : t('spy.game.leave.redealFailed'));
    }
  };

  return (
    <Screen name="game" game="spy" stage bright={g.phase === 'reveal'}>
      {g.phase === 'deal' && <Deal g={g} key={`${g.id}-${g.dealIdx}`} onMenu={() => setLeave('deal')} />}
      {(g.phase === 'round' || g.phase === 'ready') && <Round g={g} onMenu={() => setLeave('round')} />}
      {(g.phase === 'vote' || g.phase === 'reveal') && <Vote g={g} onMenu={() => setLeave('round')} />}
      <Dialog
        open={leave !== null}
        title={leave === 'deal' ? t('spy.game.leave.dealTitle') : t('spy.game.leave.roundTitle')}
        onClose={() => setLeave(null)}
        actions={[
          { label: t('spy.game.leave.continue'), kind: 'primary', onClick: () => setLeave(null) },
          { label: t('spy.game.leave.redeal'), kind: 'secondary', onClick: redeal },
          {
            label: t('spy.game.leave.people'),
            kind: 'secondary',
            onClick: () => {
              setLeave(null);
              setPeopleOpen(true);
            },
          },
          {
            label: t('spy.game.leave.quit'),
            kind: 'secondary',
            onClick: () => {
              setLeave(null);
              endGame();
              resetTo({ name: 'spy/home' });
            },
          },
        ]}
      >
        <p>{leave === 'deal' ? t('spy.game.leave.dealText') : t('spy.game.leave.roundText')}</p>
      </Dialog>
      {/* From the ⋯ menu a new deal follows; after the reveal the change waits for «Ще раунд». */}
      <PeopleSheet {...people} open={peopleOpen} onClose={() => setPeopleOpen(false)} action={{ label: t('spy.game.leave.redeal'), onClick: redeal }} />
    </Screen>
  );
}

/* ─────────────────────────── Deal ─────────────────────────── */

function Deal({ g, onMenu }: { g: GameState; onMenu: () => void }) {
  const i = g.dealIdx;
  const n = g.players.length;
  const name = g.players[i]!;
  const nextName = g.players[i + 1];
  const last = i === n - 1;
  const stageRef = useRef<HTMLDivElement>(null);
  const texts = useRoundList(g);
  const { spec, measure } = useSlab(texts, stageRef, g.id);
  const room = useNoteRoom(g);
  // Deal is keyed by player: this is the moment the phone reached this player.
  const [guardUntil, setGuardUntil] = useState(() => performance.now() + HANDOVER_GUARD_MS);
  const [naming, setNaming] = useState(false);
  const lang = locale.value; // the card's wording follows the UI language
  const card = useMemo(() => cardFor(g, i), [g.id, i, lang]);
  const r = useReveal({
    persist: true,
    onShow: () => {
      const cur = game.value;
      if (cur) setGame(recordOpen(cur, i));
    },
    disabledUntil: naming ? Infinity : guardUntil,
  });
  // Seen: opened at least once (also across a reload). Hidden again = state A′.
  const seen = (g.opens[i] ?? 0) > 0;
  // Keyboard / screen-reader users: the open button unmounts when the card opens; put focus on
  // the card, and on the new player's open button when the deal moves on.
  const cardRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!keyboardUser()) return;
    if (r.shown) cardRef.current?.focus({ preventScroll: true });
    else (document.querySelector('.deal__controls .reveal-pad') as HTMLElement | null)?.focus({ preventScroll: true });
  }, [r.shown]);
  // The ⋯ menu opens the leave dialog: hide an open card first (the back button does the same).
  const menu = () => {
    r.hide();
    onMenu();
  };

  const pass = () => {
    const cur = game.value;
    if (!cur) return;
    r.hide(); // synchronous: the class goes before the next frame
    haptic(8);
    setGame(dealNext(cur));
  };
  const closeNaming = () => {
    setNaming(false);
    // The tap that closed the sheet must not open the card under it.
    setGuardUntil(performance.now() + HANDOVER_GUARD_MS);
  };

  let armAt: number | null = null;
  if (r.shown && r.shownAt !== null && r.releasedAt !== null) armAt = Math.max(r.shownAt + PASS_MIN_VIEW_MS, r.releasedAt + PASS_AFTER_RELEASE_MS);
  else if (!r.shown && seen) armAt = r.hiddenAt + HANDOVER_GUARD_MS;

  const passButton = (
    <PassButton
      armAt={armAt}
      word={last ? t('spy.game.deal.hideWord') : t('spy.game.deal.passWord')}
      sub={last ? t('spy.game.deal.hideSub') : t('spy.game.deal.passSub', { name: nextName ?? '' })}
      aria={last ? t('spy.game.deal.hideAria') : t('spy.game.deal.passAria', { name: nextName ?? '' })}
      onPass={pass}
    />
  );

  const state = r.shown ? 'open' : seen ? 'seen' : 'cover';
  return (
    <div class={`play deal deal--${state}`}>
      <div class="band deal__top">
        <span class="band__meta deal__count" aria-label={t('spy.game.deal.countLabel', { index: i + 1, total: n })}>
          {t('spy.game.deal.count', { index: i + 1, total: n })}
        </span>
        <IconButton icon="more" label={t('spy.game.menu')} class="icon-btn--menu band__end" onClick={menu} />
      </div>

      {/* Lands when the player has passed the phone on: while a card is open nothing else moves. */}
      <CountingWire n={n} landed={g.players.map((_, k) => k < i)} />

      <div class="deal__stage" ref={stageRef}>
        {r.shown ? (
          <div class="deal__card" ref={cardRef} tabIndex={-1}>
            <RoleCard card={card} who={name} spec={spec} measure={measure} room={room} />
          </div>
        ) : (
          <RoleCardCover room={room}>
            <div class="cover__name">
              <FitText text={name} max={88} min={34} />
            </div>
            <p class="cover__hint">{seen ? t('spy.game.deal.hintHidden') : t('spy.game.deal.hintOthers')}</p>
            {!seen && !setup.value.useNames && (
              <button type="button" class="link cover__write" onClick={() => setNaming(true)}>
                {t('spy.game.deal.writeName')}
              </button>
            )}
          </RoleCardCover>
        )}
      </div>

      {/* One fixed-height zone in the thumb area for all three states: nothing moves when the card opens. */}
      <div class="deal__controls">
        {r.shown ? (
          passButton
        ) : seen ? (
          <>
            <RevealPad strip pad={r.padProps} shown={false} pressing={r.pressing} word={t('spy.game.deal.again')} />
            {passButton}
          </>
        ) : (
          <RevealPad pad={r.padProps} shown={false} pressing={r.pressing} />
        )}
      </div>

      <NameSheet
        open={naming}
        onClose={closeNaming}
        onSave={(text) => {
          const cur = game.value;
          const clean = cleanLine(text, NAME_MAX);
          if (cur && clean) {
            const next = renameSeat(cur, i, clean);
            setGame(next);
            writeName(i, next.players[i]!);
          }
          closeNaming();
        }}
      />
    </div>
  );
}

function NameSheet({ open, onClose, onSave }: { open: boolean; onClose: () => void; onSave: (name: string) => void }) {
  const [text, setText] = useState('');
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('spy.game.deal.nameTitle')}
      footer={
        <Button kind="primary" block disabled={!text.trim()} onClick={() => onSave(text)}>
          {t('spy.game.deal.nameSave')}
        </Button>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) onSave(text);
        }}
      >
        <input
          class="field"
          value={text}
          maxLength={NAME_MAX}
          aria-label={t('spy.game.deal.nameTitle')}
          autocomplete="off"
          autocapitalize="words"
          enterKeyHint="done"
          name="shp-seat-name"
          data-autofocus=""
          onInput={(e) => setText((e.currentTarget as HTMLInputElement).value)}
        />
      </form>
    </Sheet>
  );
}

/* ─────────────────────────── Round ─────────────────────────── */

/** "Аня ×2, Богдан ×3" for the round's audit lines. */
function auditList(items: readonly { name: string; count: number }[]): string {
  return items.map((o) => t(o.count > 1 ? 'spy.game.round.auditItem' : 'spy.game.round.auditOnce', { name: o.name, count: o.count })).join(t('spy.game.round.auditSeparator'));
}

function Round({ g, onMenu }: { g: GameState; onMenu: () => void }) {
  const hasTimer = g.timerTotal > 0;
  const running = isTimerRunning(g);
  const now = useNow(hasTimer && (running || !!g.awayEndsAt)); // away: «лишиться 0:41» goes on counting
  const left = timeLeft(g, now);
  const over = hasTimer && left <= 0;
  const waits = clockWaits(g);
  const away = !running && !!g.awayEndsAt && !over;
  useClockSounds(left, running);
  const list = useRoundList(g);
  const audits = extraOpens(g).length + rechecks(g).length;
  const listed = useRoom(list.length <= TABLE_LIST_MAX ? (hasTimer ? 980 : 780) : Infinity, `${g.id}-${audits}-${away}`);
  const [listOpen, setListOpen] = useState(false);
  const [checkOpen, setCheckOpen] = useState(false);
  const [since] = useState(() => performance.now());

  const starter = g.players[g.starter]!;
  const opens = extraOpens(g);
  const checks = rechecks(g);
  const words = g.mode === 'words';
  const start = () => {
    primeAudio(); // iOS: audio must be unlocked by a tap before the clock can sound
    update(resumeTimer);
  };

  return (
    <div class={['play round', over && 'is-over', away && 'is-away', !hasTimer && 'round--notimer', listed && 'round--listed'].filter(Boolean).join(' ')}>
      <div class="band">
        <span class="band__meta" />
        <IconButton icon="more" label={t('spy.game.menu')} class="icon-btn--menu band__end" onClick={onMenu} />
      </div>

      <div class="round__body">
        {hasTimer && (
          <section class={['timer', !running && !over && 'is-paused', Math.max(left, g.timerTotal) >= 600_000 && 'timer--long'].filter(Boolean).join(' ')} role="timer" aria-live="off" aria-label={t('spy.game.round.clockLabel')}>
            <p class="timer__digits">{formatClock(left)}</p>
            {away ? (
              <p class="note">{t('spy.game.round.awayNote')}</p>
            ) : (
              !waits &&
              !over && (
                <div class="timer__controls">
                  <button type="button" class="chip" onClick={() => update(running ? pauseTimer : resumeTimer)}>
                    {running ? t('spy.game.round.pause') : t('spy.game.round.resume')}
                  </button>
                  <button type="button" class="chip" aria-label={t('spy.game.round.addMinuteAria')} onClick={() => update(addMinute)}>
                    {t('spy.game.round.addMinute')}
                  </button>
                </div>
              )
            )}
          </section>
        )}

        <section class="round__lead">
          {over ? (
            <h1 class="big">{t('spy.game.round.timeUpTitle')}</h1>
          ) : (
            <>
              <h1 class="round__starter">
                {words ? t('spy.game.round.starterWords') : t('spy.game.round.starterQuestions')}{' '}
                <span class="round__name">
                  <FitText text={starter} max={!listed ? 92 : window.innerHeight >= 1000 ? 84 : 48} min={34} key={listed ? 'small' : 'large'} />
                </span>
              </h1>
              <p class="lead">{words ? t('spy.game.round.ruleWords') : t('spy.game.round.ruleQuestions')}</p>
            </>
          )}
        </section>

        {listed && <LocationList items={list} />}

        {(opens.length > 0 || checks.length > 0) && (
          <div class="round__audit">
            {opens.length > 0 && <p>{t('spy.game.round.auditOpens', { list: auditList(opens) })}</p>}
            {checks.length > 0 && <p>{t('spy.game.round.auditChecks', { list: auditList(checks) })}</p>}
          </div>
        )}
      </div>

      <CountingWire n={g.players.length} landed={g.players.map(() => true)} />

      <div class="dock">
        <div class="pair">
          {!listed && <Button onClick={() => setListOpen(true)}>{t('spy.game.round.locations')}</Button>}
          {g.allowRecheck && <Button onClick={() => setCheckOpen(true)}>{t('spy.game.round.myRole')}</Button>}
        </div>
        {away ? (
          <>
            <Button block onClick={() => update(countAbsence)}>
              {g.awayEndsAt! > now ? t('spy.game.round.awayCount', { time: formatClock(g.awayEndsAt! - now) }) : t('spy.game.round.awayOver')}
            </Button>
            <Button kind="primary" block onClick={start}>
              {t('spy.game.round.awayResume', { time: formatClock(left) })}
            </Button>
          </>
        ) : waits ? (
          // Under the last «Сховати»: a double tap there must not start the clock.
          <GuardedButton armAt={since + HANDOVER_GUARD_MS} class="btn btn--primary btn--block" onTap={start}>
            {t('spy.game.round.startClock')}
          </GuardedButton>
        ) : (
          <GuardedButton armAt={since + HANDOVER_GUARD_MS} class="btn btn--primary btn--block" onTap={() => update(callVote)}>
            {t('spy.game.round.vote')}
          </GuardedButton>
        )}
      </div>

      <LocationsSheet list={list} open={listOpen} onClose={() => setListOpen(false)} />
      {g.allowRecheck && <RecheckSheet g={g} open={checkOpen} onClose={() => setCheckOpen(false)} />}
    </div>
  );
}

/** The public list the spy guesses from. Same for everyone; nothing marks the answer. */
function useRoundList(g: GameState): string[] {
  return useMemo(() => {
    if (g.list) return g.list;
    const ids = new Set(g.moduleIds);
    const mods = library.value.filter((m) => ids.has(m.id));
    const pool = buildPool(mods.map((m) => ({ id: m.id, locations: m.locations, disabled: m.disabled })));
    const texts = pool.map((p) => p.text);
    // The answer must be in the list even if its module was edited mid-game.
    if (!pool.some((p) => p.key === g.locationKey)) texts.push(g.location);
    return sortUk(texts);
  }, [g.id, g.list, library.value]);
}

/** The room every card keeps when the spies know one another (RoleCard.tsx). */
function useNoteRoom(g: GameState): string | undefined {
  return useMemo(() => {
    if (!g.spiesKnowEachOther || g.spies.length < 2) return undefined;
    const ids = new Set(g.moduleIds);
    return noteRoom(g.players, g.spies.length, library.value.filter((m) => ids.has(m.id)).map((m) => m.name));
  }, [g.id, g.players]);
}

/** More than this never fits under the starter's name. */
const TABLE_LIST_MAX = 24;

/**
 * Is there room on the round's own screen for the list? Then nobody has to ask for it, and asking says
 * nothing about the one who asks. Tried from `minHeight` up; taken back before the paint if it overflows.
 */
function useRoom(minHeight: number, key: string): boolean {
  const tall = () => window.innerHeight >= minHeight;
  const [room, setRoom] = useState(tall);
  useEffect(() => {
    const again = () => setRoom(tall());
    window.addEventListener('resize', again);
    return () => window.removeEventListener('resize', again);
  }, [minHeight]);
  useLayoutEffect(() => {
    if (room && document.documentElement.scrollHeight > window.innerHeight + 1) setRoom(false);
  }, [room, key]);
  return room;
}

function LocationList({ items }: { items: readonly string[] }) {
  return (
    <ul class="loc-grid">
      {items.map((l) => (
        <li key={l} dir="auto">
          {l}
        </li>
      ))}
    </ul>
  );
}

/** What may have been dealt: the spy guesses from it, everybody else checks against it. */
export function LocationsSheet({ list, open, onClose }: { list: readonly string[]; open: boolean; onClose: () => void }) {
  const [q, setQ] = useState('');
  const key = searchKey(q);
  const shown = key ? list.filter((l) => searchKey(l).includes(key)) : list;
  return (
    <Sheet open={open} onClose={onClose} title={t('spy.game.round.locationsTitle')} wide>
      <p class="muted">{t('spy.game.round.locationsNote')}</p>
      {list.length > 40 && <SearchField value={q} onInput={setQ} placeholder={t('spy.game.round.searchLocation')} />}
      <LocationList items={shown} />
      {shown.length === 0 && <p class="muted">{t('spy.game.round.nothingFound')}</p>}
    </Sheet>
  );
}

function RecheckSheet({ g, open, onClose }: { g: GameState; open: boolean; onClose: () => void }) {
  const [who, setWho] = useState<number | null>(null);
  const close = () => {
    setWho(null);
    onClose();
  };
  return (
    <Sheet open={open} onClose={close} title={who === null ? t('spy.game.round.recheckTitle') : t('spy.game.round.myRole')}>
      {who === null ? (
        <>
          <p class="muted">{t('spy.game.round.recheckNote')}</p>
          <div class="pick-grid">
            {g.players.map((p, idx) => (
              <button type="button" class="pick" key={p} onClick={() => setWho(idx)} dir="auto">
                {p}
              </button>
            ))}
          </div>
        </>
      ) : (
        <RecheckView g={g} idx={who} onDone={close} />
      )}
    </Sheet>
  );
}

function RecheckView({ g, idx, onDone }: { g: GameState; idx: number; onDone: () => void }) {
  const counted = useRef(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const texts = useRoundList(g);
  const { spec, measure } = useSlab(texts, stageRef, g.id);
  const room = useNoteRoom(g);
  const [guardUntil] = useState(() => performance.now() + 300);
  const lang = locale.value; // the card's wording follows the UI language
  const card = useMemo(() => cardFor(g, idx), [g.id, idx, lang]);
  const r = useReveal({
    persist: true, // «Сховати» takes the pad's place, and a pad that leaves the page would hide the card
    onShow: () => {
      if (counted.current) return;
      counted.current = true;
      const cur = game.value;
      if (cur) setGame(recordCheck(cur, idx));
    },
    // Fixed at mount: the round re-renders every 250 ms while the timer runs, and a deadline
    // recomputed on each render would keep the button locked forever.
    disabledUntil: guardUntil,
  });
  const who = g.players[idx]!;
  const armAt = r.shownAt !== null && r.releasedAt !== null ? Math.max(r.shownAt + PASS_MIN_VIEW_MS, r.releasedAt + PASS_AFTER_RELEASE_MS) : null;
  return (
    <div class="recheck" data-stage="">
      <div class="recheck__stage deal__stage" ref={stageRef}>
        {r.shown ? (
          <RoleCard card={card} who={who} spec={spec} measure={measure} room={room} />
        ) : (
          <RoleCardCover room={room}>
            <div class="cover__name">
              <FitText text={who} max={80} min={30} />
            </div>
            <p class="cover__hint" dir="auto">
              {t('spy.game.round.recheckHint')}
            </p>
          </RoleCardCover>
        )}
      </div>
      {r.shown ? (
        <GuardedButton armAt={armAt} class="btn btn--primary btn--block" onTap={onDone}>
          {t('spy.game.card.hide')}
        </GuardedButton>
      ) : (
        <RevealPad pad={r.padProps} shown={false} pressing={r.pressing} />
      )}
    </div>
  );
}

/* ─────────────────────────── The end ─────────────────────────── */

/**
 * The two answers. Each lies closed and is turned over by its own guarded button, in any order: the
 * table caught somebody, or the spy has just named the location, or an innocent was voted out. An
 * answer is not on the page until it is open. With both open the light comes back.
 */
function Vote({ g, onMenu }: { g: GameState; onMenu: () => void }) {
  const [since] = useState(() => performance.now());
  const [peopleOpen, setPeopleOpen] = useState(false);
  const people = usePeople();
  const done = g.phase === 'reveal';
  const many = g.spies.length > 1;
  const spy = !!g.shownSpy || done;
  const place = !!g.shownPlace || done;
  // The last answer lay where the buttons of the end are now: a second tap on it must not start a new round.
  const doneAt = useRef<number | null>(null);
  if (done) doneAt.current ??= performance.now();
  const endAt = done ? doneAt.current! + HANDOVER_GUARD_MS : null;
  const again = () => {
    try {
      startGame();
    } catch (e) {
      toast(e instanceof GameError ? e.message : t('spy.game.reveal.againFailed'));
      resetTo({ name: 'spy/setup' });
    }
  };
  const leaveTo = (name: 'spy/home' | 'spy/setup') => {
    endGame();
    resetTo({ name });
  };
  const open = (which: 'spy' | 'place') => {
    haptic(18);
    update((x) => openAnswer(x, which));
  };
  const heading = spy ? t(many ? 'spy.game.vote.canGuessMany' : 'spy.game.vote.canGuess') : place ? t('spy.game.vote.placeFirst') : t(many ? 'spy.game.vote.titleMany' : 'spy.game.vote.title');

  return (
    <div class={done ? 'play finale is-done' : 'play finale'}>
      <div class="band">
        {done && <IconButton icon="back" label={t('spy.game.toHome')} class="band__start" onClick={() => leaveTo('spy/home')} />}
        <span class="band__meta" />
        {!done && <IconButton icon="more" label={t('spy.game.menu')} class="icon-btn--menu band__end" onClick={onMenu} />}
      </div>

      {/* The title keeps its place when the answers are open, so the cards never move under a finger. */}
      <div class="finale__title">
        {!done && <h1 class="big">{heading}</h1>}
        {!spy && !place && <p class="lead">{t('spy.game.vote.pointAll')}</p>}
      </div>
      <CountingWire n={g.players.length} landed={g.players.map(() => true)} white={spy ? g.spies : []} />

      <div class="answers">
        <SpyAnswer names={g.spies.map((i) => g.players[i]!)} shown={spy} armAt={since + PASS_MIN_VIEW_MS} onOpen={() => open('spy')} />
        <PlaceAnswer location={g.location} set={g.moduleName} shown={place} armAt={since + PASS_MIN_VIEW_MS} onOpen={() => open('place')} />
      </div>

      <div class="dock">
        {done ? (
          <>
            <div class="pair">
              <GuardedButton armAt={endAt} class="btn btn--secondary" onTap={() => setPeopleOpen(true)}>
                {t('spy.game.reveal.people')}
              </GuardedButton>
              <GuardedButton armAt={endAt} class="btn btn--secondary" onTap={() => leaveTo('spy/setup')}>
                {t('spy.game.reveal.setup')}
              </GuardedButton>
            </div>
            <GuardedButton armAt={endAt} class="btn btn--primary btn--lg btn--block" onTap={again}>
              {t('spy.game.reveal.again')}
            </GuardedButton>
          </>
        ) : (
          !spy &&
          !place && (
            <GuardedButton armAt={since + HANDOVER_GUARD_MS} class="btn btn--secondary btn--block" onTap={() => update(backToTalk)}>
              {t('spy.game.vote.back')}
            </GuardedButton>
          )
        )}
      </div>
      <PeopleSheet {...people} open={peopleOpen} onClose={() => setPeopleOpen(false)} />
    </div>
  );
}

interface AnswerProps {
  shown: boolean;
  armAt?: number;
  onOpen?: () => void;
}

export function SpyAnswer({ names, ...p }: AnswerProps & { names: readonly string[] }) {
  const many = names.length > 1;
  return (
    <Answer {...p} word={many ? t('spy.game.vote.spies') : t('spy.game.vote.spy')} aria={t('spy.game.vote.openSpy')}>
      {p.shown && (
        <ul class={['answer__names', names.length > 1 && 'answer__names--some', names.length > 2 && 'answer__names--grid', names.length > 4 && 'answer__names--many'].filter(Boolean).join(' ')}>
          {names.map((name) => (
            <li key={name} dir="auto">
              <FitText text={name} max={names.length > 4 ? 26 : many ? 40 : 72} min={20} />
            </li>
          ))}
        </ul>
      )}
    </Answer>
  );
}

export function PlaceAnswer({ location, set, ...p }: AnswerProps & { location: string; set: string }) {
  return (
    <Answer {...p} word={t('spy.game.vote.place')} note={set && t('spy.game.reveal.fromSet', { name: set })} aria={t('spy.game.vote.openPlace')}>
      {p.shown && (
        <div class="answer__place">
          <FitText text={location} max={60} min={20} />
        </div>
      )}
    </Answer>
  );
}

function Answer({ word, note, aria, shown, armAt = 0, onOpen, children }: AnswerProps & { word: string; note?: string; aria: string; children: ComponentChildren }) {
  if (!shown)
    return (
      <GuardedButton armAt={armAt} class="answer answer--closed" aria={aria} onTap={() => onOpen?.()}>
        <span class="answer__what">{word}</span>
        <span class="answer__open">{t('spy.game.vote.open')}</span>
      </GuardedButton>
    );
  return <OpenAnswer word={word} note={note} children={children} />;
}

function OpenAnswer({ word, note, children }: { word: string; note?: string; children: ComponentChildren }) {
  const ref = useRef<HTMLElement>(null);
  // The button that was here is gone: a keyboard or screen-reader user goes on from the answer.
  useEffect(() => {
    if (keyboardUser()) ref.current?.focus({ preventScroll: true });
  }, []);
  return (
    <section class="answer" ref={ref} tabIndex={-1}>
      <p class="answer__what">
        {word}
        {note && <span class="answer__set">{note}</span>}
      </p>
      {children}
    </section>
  );
}
