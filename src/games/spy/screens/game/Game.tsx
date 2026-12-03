import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { game, setGame, startGame, endGame, GameError, library, showDealNews, markDealNewsSeen } from '../../state/store';
import {
  cardFor,
  dealNext,
  recordOpen,
  startRound,
  timeLeft,
  pauseTimer,
  resumeTimer,
  addMinute,
  reveal,
  recordCheck,
  extraOpens,
  rechecks,
  isTimerRunning,
  type Game as GameState,
} from '../../logic/engine';
import { buildPool, sortUk, searchKey } from '../../logic/pool';
import { Button, Dialog, HoldButton, IconButton, Screen, Sheet, SearchField, toast, FitText } from '../../../../core/ui/components';
import { RoleCard, RoleCardCover, RevealPad, Redacted, useReveal, useSlab } from './RoleCard';
import { lastLayerClosedAt, resetTo, route } from '../../../../core/ui/nav';
import { signal } from '@preact/signals';
import { chime, haptic, primeAudio, useWakeLock } from '../../../../core/ui/device';
import { locale, t, tn, type TextKey } from '../../../../core/i18n';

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

export function GameScreen() {
  const g = game.value;
  const leave = leaveAsk.value;
  const setLeave = (v: Leave) => {
    leaveAsk.value = v;
  };
  useWakeLock(!!g && g.phase !== 'reveal');
  useEffect(() => () => {
    leaveAsk.value = null;
  }, []);

  if (!g) {
    return (
      <Screen name="game" dark>
        <div class="stage stage--center">
          <p class="stage__lead">{t('spy.game.ended')}</p>
          <Button kind="primary" size="lg" block onClick={() => resetTo({ name: 'spy/home' })}>
            {t('spy.game.toHome')}
          </Button>
        </div>
      </Screen>
    );
  }

  const redeal = () => {
    setLeave(null);
    try {
      startGame();
      toast(t('spy.game.leave.redealt'));
    } catch (e) {
      toast(e instanceof GameError ? e.message : t('spy.game.leave.redealFailed'));
    }
  };
  const quit = () => {
    setLeave(null);
    endGame();
    resetTo({ name: 'spy/home' });
  };

  return (
    <Screen name="game" dark>
      {g.phase === 'deal' && <Deal g={g} key={`${g.id}-${g.dealIdx}`} onMenu={() => setLeave('deal')} />}
      {g.phase === 'ready' && <Ready g={g} />}
      {g.phase === 'round' && <Round g={g} onMenu={() => setLeave('round')} />}
      {g.phase === 'reveal' && <Reveal g={g} />}
      <Dialog
        open={leave !== null}
        title={leave === 'deal' ? t('spy.game.leave.dealTitle') : t('spy.game.leave.roundTitle')}
        onClose={() => setLeave(null)}
        actions={[
          { label: t('spy.game.leave.continue'), kind: 'primary', onClick: () => setLeave(null) },
          { label: t('spy.game.leave.redeal'), kind: 'secondary', onClick: redeal },
          { label: t('spy.game.leave.quit'), kind: 'ghost', onClick: quit },
        ]}
      >
        <p>
          {leave === 'deal'
            ? t('spy.game.leave.dealText')
            : t('spy.game.leave.roundText')}
        </p>
      </Dialog>
    </Screen>
  );
}

/* ─────────────────────────── Deal ─────────────────────────── */

/** Input is ignored this long after a hand-over, so a double tap cannot open the next card. */
const HANDOVER_GUARD_MS = 450;
/** The pass button arms this long after the card appears … */
const PASS_MIN_VIEW_MS = 600;
/** … and this long after the finger (or key) that opened it lifted. */
const PASS_AFTER_RELEASE_MS = 200;
/** A tap on the pass button: shorter than this and moving less than TAP_SLOP_PX (no resting thumb, no drag). */
const TAP_MAX_MS = 700;
const TAP_SLOP_PX = 12;

/** Last input was a key: move focus to a button only for keyboard users. */
let keyboardUser = false;
if (typeof window !== 'undefined') {
  window.addEventListener('keydown', () => (keyboardUser = true), true);
  window.addEventListener('pointerdown', () => (keyboardUser = false), true);
}

/**
 * «ПЕРЕДАТИ»: hides the card and hands over. Disarmed (outline, aria-disabled) until `armAt`;
 * then a keyboard/screen-reader click or a clean tap that STARTED after arming passes. The finger
 * that held the pad can never trigger it by lifting, and neither can a resting thumb.
 */
function PassButton({ armAt, word, sub, aria, onPass }: { armAt: number | null; word: string; sub: string; aria: string; onPass: () => void }) {
  const [armed, setArmed] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);
  const down = useRef<{ id: number; t: number; x: number; y: number; moved: boolean } | null>(null);
  useEffect(() => {
    setArmed(false);
    if (armAt === null) return;
    const tm = setTimeout(() => {
      setArmed(true);
      if (keyboardUser) ref.current?.focus({ preventScroll: true });
    }, Math.max(0, armAt - performance.now()));
    return () => clearTimeout(tm);
  }, [armAt]);
  const ready = () => armed && performance.now() - lastLayerClosedAt() > HANDOVER_GUARD_MS;
  return (
    <button
      ref={ref}
      type="button"
      class={['pass', armed && 'is-armed'].filter(Boolean).join(' ')}
      aria-disabled={!armed}
      aria-label={aria}
      onPointerDown={(e) => {
        down.current = ready() && e.isPrimary && e.button === 0 ? { id: e.pointerId, t: performance.now(), x: e.clientX, y: e.clientY, moved: false } : null;
      }}
      onPointerMove={(e) => {
        const d = down.current;
        if (d && e.pointerId === d.id && Math.hypot(e.clientX - d.x, e.clientY - d.y) > TAP_SLOP_PX) d.moved = true;
      }}
      onPointerCancel={() => (down.current = null)}
      onKeyDown={(e) => {
        // A held key repeats clicks: only the first press counts.
        if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault();
      }}
      onClick={(e) => {
        const d = down.current;
        down.current = null;
        if (!ready()) return;
        // detail 0: keyboard or screen reader. Otherwise only a clean tap that began after arming.
        if (e.detail !== 0 && (!d || d.moved || performance.now() - d.t > TAP_MAX_MS)) return;
        onPass();
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span class="pass__word">{word}</span>
      <span class="pass__sub" dir="auto">
        {sub}
      </span>
    </button>
  );
}

function Deal({ g, onMenu }: { g: GameState; onMenu: () => void }) {
  const i = g.dealIdx;
  const n = g.players.length;
  const name = g.players[i]!;
  const nextName = g.players[i + 1];
  const last = i === n - 1;
  const stageRef = useRef<HTMLDivElement>(null);
  const texts = useRoundList(g);
  const { spec, measure } = useSlab(texts, stageRef, g.id);
  // Deal is keyed by player: this is the moment the phone reached this player.
  const [arrivedAt] = useState(() => performance.now());
  const guardUntil = arrivedAt + HANDOVER_GUARD_MS;
  const lang = locale.value; // the card's wording follows the UI language
  const card = useMemo(() => cardFor(g, i), [g.id, i, lang]);
  const r = useReveal({
    persist: true,
    onShow: () => {
      const cur = game.value;
      if (cur) setGame(recordOpen(cur, i));
    },
    disabledUntil: guardUntil,
  });
  // Seen: opened at least once (also across a reload). Hidden again = state A′.
  const seen = (g.opens[i] ?? 0) > 0;
  // Keyboard / screen-reader users: the pad unmounts when the card opens; put focus on the card,
  // and on a new player's pad when the deal moves on.
  const cardRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!keyboardUser) return;
    if (r.shown) cardRef.current?.focus({ preventScroll: true });
    else (document.querySelector('.deal__controls .reveal-pad') as HTMLElement | null)?.focus({ preventScroll: true });
  }, [r.shown]);
  // The ⋯ menu opens the leave dialog: hide an open card first (the back button does the same).
  const menu = () => {
    r.hide();
    onMenu();
  };
  const news = i === 0 && showDealNews.value;

  const pass = () => {
    const cur = game.value;
    if (!cur) return;
    r.hide(); // synchronous: the class goes before the next frame
    haptic(8);
    if (news) markDealNewsSeen();
    setGame(dealNext(cur));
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
    <div class={`deal deal--${state}`}>
      <div class="deal__top">
        <span class="deal__count" aria-label={t('spy.game.deal.countLabel', { index: i + 1, total: n })}>
          <b>{i + 1}</b>/{n}
        </span>
        <IconButton icon="more" label={t('spy.game.menu')} class="deal__menu icon-btn--menu" onClick={menu} />
      </div>

      <div class="deal__stage" ref={stageRef}>
        {r.shown ? (
          <div class="deal__card" ref={cardRef} tabIndex={-1}>
            <RoleCard card={card} who={name} spec={spec} measure={measure} />
          </div>
        ) : (
          <RoleCardCover spec={spec}>
            <p class="handover__lead">{seen ? t('spy.game.deal.leadHidden') : i === 0 ? t('spy.game.deal.leadFirst') : t('spy.game.deal.leadNext')}</p>
            <div class="handover__name">
              <FitText text={name} max={150} min={36} />
            </div>
            <Redacted lines={spec.lines} />
            <p class="handover__hint">{seen ? t('spy.game.deal.hintHidden') : t('spy.game.deal.hintOthers')}</p>
            {news && !seen && <p class="deal__news">{t('spy.game.deal.news')}</p>}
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
          <RevealPad pad={r.padProps} shown={false} pressing={r.pressing} label={t('spy.game.card.padSee')} />
        )}
      </div>
    </div>
  );
}

/* ─────────────────────────── Ready ─────────────────────────── */

function Ready({ g }: { g: GameState }) {
  // A double tap on the last «Сховати» must not start the round (and timer) by itself.
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setArmed(true), 450);
    return () => clearTimeout(t);
  }, []);
  const begin = () => {
    if (!armed) return;
    primeAudio(); // iOS: audio must be unlocked by a tap before the timer can chime
    const cur = game.value;
    if (cur) setGame(startRound(cur, Date.now()));
  };
  return (
    <div class="stage stage--center ready">
      <p class="codeline">{t('spy.game.ready.codeline', { time: opTime(g) })}</p>
      <h2 class="stage__title">{t('spy.game.ready.title')}</h2>
      <p class="stage__lead">
        {g.mode === 'words'
          ? t('spy.game.ready.leadWords')
          : t('spy.game.ready.leadQuestions')}
      </p>
      <div class="stage__actions">
        <Button kind="primary" size="lg" block icon="play" onClick={begin}>
          {g.timerTotal > 0 ? t('spy.game.ready.startWithTimer') : t('spy.game.ready.start')}
        </Button>
      </div>
    </div>
  );
}

/* ─────────────────────────── Round ─────────────────────────── */

function useNow(active: boolean, ms = 250): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setNow(Date.now()), ms);
    const vis = () => setNow(Date.now());
    document.addEventListener('visibilitychange', vis);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', vis);
    };
  }, [active, ms]);
  return now;
}

function formatClock(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** "23:47": when the game was dealt, used as the operation's code name. */
function opTime(g: GameState): string {
  const d = new Date(g.createdAt);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Spy count in words up to four, so «Один шпигун» and «Два шпигуни» read alike. */
const SPY_WORDS: Record<number, TextKey> = {
  1: 'spy.game.round.spies1',
  2: 'spy.game.round.spies2',
  3: 'spy.game.round.spies3',
  4: 'spy.game.round.spies4',
};

/** "Аня ×2, Богдан ×3" for the round's audit lines. */
function auditList(items: readonly { name: string; count: number }[]): string {
  return items.map((o) => t('spy.game.round.auditItem', { name: o.name, count: o.count })).join(t('spy.game.round.auditSeparator'));
}

function Round({ g, onMenu }: { g: GameState; onMenu: () => void }) {
  const hasTimer = g.timerTotal > 0;
  const running = isTimerRunning(g);
  const now = useNow(hasTimer && running);
  const left = timeLeft(g, now);
  const over = hasTimer && left <= 0;
  const [listOpen, setListOpen] = useState(false);
  const [checkOpen, setCheckOpen] = useState(false);
  const alarmed = useRef(false);

  useEffect(() => {
    if (over && !alarmed.current) {
      alarmed.current = true;
      chime();
      haptic([200, 100, 200, 100, 400]);
    }
    if (!over) alarmed.current = false;
  }, [over]);

  const starter = g.players[g.starter]!;
  const opens = extraOpens(g);
  const checks = rechecks(g);
  const update = (fn: (x: GameState, t: number) => GameState) => {
    const cur = game.value;
    if (cur) setGame(fn(cur, Date.now()));
  };

  return (
    <div class={['round', over && 'is-over', !hasTimer && 'round--notimer'].filter(Boolean).join(' ')}>
      <p class="codeline">{t('spy.game.round.codeline', { time: opTime(g) })}</p>
      <div class="round__top">
        <span class="round__mode">{g.mode === 'words' ? t('spy.game.round.modeWords') : t('spy.game.round.modeQuestions')}</span>
        <span class="round__spies">{SPY_WORDS[g.spies.length] ? t(SPY_WORDS[g.spies.length]!) : tn('core.units.spy', g.spies.length)}</span>
        <IconButton icon="more" label={t('spy.game.menu')} class="icon-btn--menu" onClick={onMenu} />
      </div>

      <div class="round__lead">
        <p class="round__who">
          {g.mode === 'words' ? t('spy.game.round.starterWords') : t('spy.game.round.starterQuestions')}
          <strong dir="auto">{starter}</strong>
        </p>
        <p class="round__rule">
          {g.mode === 'words'
            ? t('spy.game.round.ruleWords')
            : t('spy.game.round.ruleQuestions')}
        </p>
      </div>

      {hasTimer ? (
        <div class={['timer', !running && !over && 'is-paused', !over && left < 60_000 && 'is-low'].filter(Boolean).join(' ')} role="timer" aria-live="off">
          {over ? (
            <p class="timer__over">{t('spy.game.round.timeUp')}</p>
          ) : (
            <>
              <p class="timer__label">{running ? t('spy.game.round.timerLabel') : t('spy.game.round.paused')}</p>
              <p class={['timer__digits', !running && 'is-paused', left < 60_000 && 'is-low'].filter(Boolean).join(' ')}>{formatClock(left)}</p>
              <Ruler total={g.timerTotal} left={left} />
            </>
          )}
          <div class="timer__controls">
            {!over &&
              (running ? (
                <Button kind="ghost" icon="pause" onClick={() => update(pauseTimer)}>
                  {t('spy.game.round.pause')}
                </Button>
              ) : (
                <Button kind="ghost" icon="play" onClick={() => update(resumeTimer)}>
                  {t('spy.game.round.resume')}
                </Button>
              ))}
            <Button kind="ghost" icon="plus" onClick={() => update(addMinute)}>
              {t('spy.game.round.addMinute')}
            </Button>
          </div>
        </div>
      ) : (
        <div class="timer timer--none">
          <p class="timer__none">{t('spy.game.round.noTimer')}</p>
        </div>
      )}

      {(opens.length > 0 || checks.length > 0) && (
        <div class="round__audit">
          {opens.length > 0 && <p>{t('spy.game.round.auditOpens', { list: auditList(opens) })}</p>}
          {checks.length > 0 && <p>{t('spy.game.round.auditChecks', { list: auditList(checks) })}</p>}
        </div>
      )}

      <div class="round__actions">
        <div class="round__pair">
          <Button icon="list" onClick={() => setListOpen(true)}>
            {t('spy.game.round.locations')}
          </Button>
          {g.allowRecheck && (
            <Button icon="eye" onClick={() => setCheckOpen(true)}>
              {t('spy.game.round.myRole')}
            </Button>
          )}
        </div>
        <HoldButton kind="secondary" block ms={1000} onDone={() => update(reveal)} hint={t('spy.game.round.finishHint')}>
          {t('spy.game.round.finish')}
        </HoldButton>
      </div>

      <LocationsSheet g={g} open={listOpen} onClose={() => setListOpen(false)} />
      {g.allowRecheck && <RecheckSheet g={g} open={checkOpen} onClose={() => setCheckOpen(false)} />}
    </div>
  );
}

/** Minute ruler under the timer: the remaining time drains towards zero on the left. */
function Ruler({ total, left }: { total: number; left: number }) {
  const mins = Math.max(1, Math.round(total / 60_000));
  const frac = Math.max(0, Math.min(1, left / Math.max(total, 1)));
  const labels = mins <= 10 ? Array.from({ length: mins + 1 }, (_, k) => k) : [0, Math.round(mins / 2), mins];
  return (
    <div class="ruler" aria-hidden="true" style={{ '--mins': String(mins) } as never}>
      <div class="ruler__track">
        <div class="ruler__left" style={{ transform: `scaleX(${frac})` }} />
      </div>
      <div class="ruler__ticks" />
      <div class="ruler__nums">
        {labels.map((k) => (
          <span key={k}>{k}</span>
        ))}
      </div>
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

function LocationsSheet({ g, open, onClose }: { g: GameState; open: boolean; onClose: () => void }) {
  const list = useRoundList(g);
  const [q, setQ] = useState('');
  const key = searchKey(q);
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
    <Sheet open={open} onClose={close} title={who === null ? t('spy.game.round.recheckTitle') : g.players[who]!}>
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
  const [guardUntil] = useState(() => performance.now() + 300);
  const lang = locale.value; // the card's wording follows the UI language
  const card = useMemo(() => cardFor(g, idx), [g.id, idx, lang]);
  const r = useReveal({
    onShow: () => {
      if (counted.current) return;
      counted.current = true;
      const cur = game.value;
      if (cur) setGame(recordCheck(cur, idx));
    },
    // Fixed at mount: the round re-renders every 250 ms while the timer runs, and a deadline
    // recomputed on each render would keep the pad locked forever.
    disabledUntil: guardUntil,
  });
  return (
    <div class="recheck" data-stage="dark">
      <div class="recheck__stage" ref={stageRef}>
        {r.shown ? (
          <RoleCard card={card} who={g.players[idx]!} spec={spec} measure={measure} />
        ) : (
          <RoleCardCover spec={spec}>
            <Redacted lines={spec.lines} />
            <p class="handover__hint" dir="auto">
              {t('spy.game.round.recheckHint', { name: g.players[idx]! })}
            </p>
          </RoleCardCover>
        )}
      </div>
      <RevealPad
        pad={r.padProps}
        shown={r.shown}
        pressing={r.pressing}
        word={r.shown ? t('spy.game.card.recheckRelease') : t('spy.game.card.padHold')}
        label={r.shown ? t('spy.game.card.recheckHides') : t('spy.game.card.padSee')}
      />
      <Button kind="ghost" block onClick={onDone}>
        {t('spy.game.done')}
      </Button>
    </div>
  );
}

/* ─────────────────────────── Reveal ─────────────────────────── */

function Reveal({ g }: { g: GameState }) {
  const again = () => {
    try {
      startGame();
    } catch (e) {
      toast(e instanceof GameError ? e.message : t('spy.game.reveal.againFailed'));
      resetTo({ name: 'spy/setup' });
    }
  };
  const spies = g.spies.map((i) => g.players[i]!);
  return (
    <div class="stage reveal">
      <p class="classified">{t('spy.game.reveal.classified')}</p>
      <p class="stage__eyebrow">{t('spy.game.reveal.location')}</p>
      <div class="reveal__location">
        <FitText text={g.location} max={120} min={32} />
      </div>
      {g.moduleName && <p class="reveal__module">{g.moduleName}</p>}
      <div class="reveal__spies">
        <p class="stage__eyebrow">{spies.length > 1 ? t('spy.game.reveal.spies') : t('spy.game.reveal.spy')}</p>
        <ul>
          {spies.map((s) => (
            <li key={s} dir="auto">
              {s}
            </li>
          ))}
        </ul>
      </div>
      <div class="stage__actions">
        <Button kind="primary" size="lg" block icon="refresh" onClick={again}>
          {t('spy.game.reveal.again')}
        </Button>
        <div class="round__pair">
          <Button
            onClick={() => {
              endGame();
              resetTo({ name: 'spy/setup' });
            }}
          >
            {t('spy.game.reveal.setup')}
          </Button>
          <Button
            kind="ghost"
            onClick={() => {
              endGame();
              resetTo({ name: 'spy/home' });
            }}
          >
            {t('spy.game.toHome')}
          </Button>
        </div>
      </div>
    </div>
  );
}
