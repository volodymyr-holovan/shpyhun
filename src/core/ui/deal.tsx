/**
 * The secret deal's controls, shared by every game (concept: docs/concepts/05-deal-flow-v2.md):
 * the tap-to-reveal hook and the pass button that can never be triggered by the opening tap.
 * Each game draws its own card and pad; the timing and the guards live here.
 */
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { capturePointer, toast } from './components';
import { haptic } from './device';
import { lastLayerClosedAt } from './nav';
import { isMashing, keyboardUser } from './taps';
import { screenCaptured } from '../platform/platform';
import { t } from '../i18n';

/** A press that moves farther than this is a swipe or a brush, not a tap: it opens nothing. */
const REVEAL_SLOP_PX = 14;
/** A finger resting longer than this is not a tap either (a phone held by its screen edge). */
const REVEAL_MAX_PRESS_MS = 2000;
/** An open card left alone this long hides itself (persist mode): a phone put down face-up stops showing it. */
const IDLE_HIDE_MS = 60_000;
/** A quick re-check (no persist) hides itself this long after opening. */
const PEEK_HIDE_MS = 8_000;

/**
 * Tap surface that reveals a card (the owner replaced every press-and-hold with a tap in 1.4).
 * - Opening needs a deliberate tap on the pad: the card appears when the finger lifts, and only if
 *   it did not move (a swipe or a brush over the screen shows nothing). Keyboard and screen-reader
 *   activation open it the same way.
 * - `persist` (the deal): the card stays until the caller hides it (pass), the app loses focus, the
 *   screen is captured (iOS) or it is left alone for a minute.
 *   Without `persist` (the round's re-check) a second tap hides it, and it hides itself after 8 s.
 * - Always hides on window blur, pagehide, a hidden tab and freeze.
 * - `disabledUntil` swallows input right after a hand-over (double-tap guard).
 * - `releasedAt`: when the opening finger/key was lifted (for arming the pass button).
 */
export function useReveal(opts: { onShow: () => void; disabledUntil?: number; persist?: boolean }) {
  const [shown, setShown] = useState(false);
  const [pressing, setPressing] = useState(false);
  const [releasedAt, setReleasedAt] = useState<number | null>(null);
  const [shownAt, setShownAt] = useState<number | null>(null);
  /** When the card last went from shown to hidden (or the hook mounted): arms the pass button of the hidden state. */
  const [hiddenAt, setHiddenAt] = useState(() => performance.now());
  const since = useRef<number | null>(null);
  /** The press in progress on the pad: pointer id (null for a key), where and when it began. */
  const press = useRef<{ id: number | null; x: number; y: number; at: number } | null>(null);
  const idleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const persist = !!opts.persist;

  const clearTimers = () => {
    if (idleTimer.current) clearTimeout(idleTimer.current);
    idleTimer.current = null;
  };
  const restTimer = () => {
    clearTimers();
    idleTimer.current = setTimeout(hide, persist ? IDLE_HIDE_MS : PEEK_HIDE_MS);
  };

  const show = () => {
    if (since.current !== null) return;
    if (screenCaptured.value) {
      // iOS cannot block recording: refuse to reveal instead.
      toast(t('core.common.recordingBlocked'));
      return;
    }
    since.current = performance.now();
    document.documentElement.classList.add('role-open');
    setShown(true);
    setShownAt(since.current);
    // A tap opens on release: the finger is already up.
    setReleasedAt(since.current);
    haptic(18);
    opts.onShow();
    restTimer();
  };

  const hide = () => {
    clearTimers();
    press.current = null;
    setPressing(false);
    // Synchronous: drop the class before React re-renders, so an OS snapshot taken now shows nothing.
    document.documentElement.classList.remove('role-open');
    if (since.current !== null) {
      since.current = null;
      setHiddenAt(performance.now());
    }
    setShown(false);
    setShownAt(null);
    setReleasedAt(null);
  };

  const until = opts.disabledUntil ?? 0;
  const blocked = () => until > performance.now();
  /** The same, for the look of the control: tonal until it answers. */
  const [asleep, setAsleep] = useState(blocked);
  useEffect(() => {
    const ms = until - performance.now();
    setAsleep(ms > 0);
    if (ms <= 0 || ms === Infinity) return;
    const tm = setTimeout(() => setAsleep(false), ms);
    return () => clearTimeout(tm);
  }, [until]);

  /** A finished tap on the pad: opens the card, or hides a re-check. */
  const activate = () => {
    if (blocked()) return;
    if (since.current === null) show();
    else if (!persist) hide();
  };

  const cancel = () => {
    press.current = null;
    setPressing(false);
  };

  const begin = (id: number | null, x = 0, y = 0) => {
    if (blocked() || press.current) return;
    press.current = { id, x, y, at: performance.now() };
    setPressing(true);
  };

  /** The pressing finger lifted: a tap if it stayed put and was not a long rest. */
  const end = (id: number | null, x = 0, y = 0) => {
    const p = press.current;
    if (!p || p.id !== id) return;
    cancel();
    const still = Math.hypot(x - p.x, y - p.y) <= REVEAL_SLOP_PX;
    if (still && performance.now() - p.at <= REVEAL_MAX_PRESS_MS) activate();
  };

  // Screen recording or mirroring started while the card is open (iOS): hide it.
  useEffect(() => {
    if (screenCaptured.value && since.current !== null) hide();
  }, [screenCaptured.value]);

  // A pressing finger that moves too far is a swipe: drop the press at once (no pressed look).
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const p = press.current;
      if (p && p.id === e.pointerId && Math.hypot(e.clientX - p.x, e.clientY - p.y) > REVEAL_SLOP_PX) cancel();
    };
    const onUp = (e: PointerEvent) => end(e.pointerId, e.clientX, e.clientY);
    const onCancel = (e: PointerEvent) => {
      if (press.current?.id === e.pointerId) cancel();
    };
    window.addEventListener('pointermove', onMove, true);
    window.addEventListener('pointerup', onUp, true);
    window.addEventListener('pointercancel', onCancel, true);
    return () => {
      window.removeEventListener('pointermove', onMove, true);
      window.removeEventListener('pointerup', onUp, true);
      window.removeEventListener('pointercancel', onCancel, true);
    };
  }, []);

  // A card somebody works on (draws, writes) is not left alone: every touch and every letter counts anew.
  useEffect(() => {
    if (!persist) return;
    const busy = () => since.current !== null && restTimer();
    const events = ['pointerdown', 'pointerup', 'keydown', 'input'] as const;
    for (const e of events) window.addEventListener(e, busy, true);
    return () => {
      for (const e of events) window.removeEventListener(e, busy, true);
    };
  }, [persist]);

  useEffect(() => {
    const onHide = () => hide();
    const onVis = () => {
      if (document.visibilityState !== 'visible') hide();
    };
    window.addEventListener('blur', onHide);
    window.addEventListener('pagehide', onHide);
    document.addEventListener('visibilitychange', onVis);
    document.addEventListener('freeze', onHide);
    return () => {
      window.removeEventListener('blur', onHide);
      window.removeEventListener('pagehide', onHide);
      document.removeEventListener('visibilitychange', onVis);
      document.removeEventListener('freeze', onHide);
      clearTimers();
      document.documentElement.classList.remove('role-open');
    };
  }, []);

  const padProps = {
    'aria-disabled': asleep,
    onPointerDown: (e: PointerEvent) => {
      if (!e.isPrimary || e.button !== 0 || isMashing()) return;
      capturePointer(e);
      begin(e.pointerId, e.clientX, e.clientY);
    },
    // Screen readers activate with a synthetic click and no press (detail 0).
    onClick: (e: MouseEvent) => {
      if (e.detail === 0 && !press.current) activate();
    },
    onContextMenu: (e: Event) => e.preventDefault(),
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key !== ' ' && e.key !== 'Enter') return;
      e.preventDefault(); // no synthetic click: the key works like a finger
      if (!e.repeat) begin(null);
    },
    onKeyUp: (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter') end(null);
    },
    onBlur: () => {
      // Focus leaving the pad cancels a press; an open, persistent card stays.
      cancel();
      if (since.current !== null && !persist) hide();
    },
  };

  return { shown, pressing, shownAt, releasedAt, hiddenAt, padProps, hide };
}

/**
 * Input is ignored this long after a hand-over or a new screen, so a second tap (a double tap, or an
 * impatient one) cannot open the next card or answer the next question. The control looks asleep meanwhile.
 */
export const HANDOVER_GUARD_MS = 900;
/** … and this long after a sheet or a dialog closed over it. */
const LAYER_GUARD_MS = 450;
/** The pass button arms this long after the card appears … */
export const PASS_MIN_VIEW_MS = 600;
/** … and this long after the finger (or key) that opened it lifted. */
export const PASS_AFTER_RELEASE_MS = 200;
/** A tap on the pass button: shorter than this and moving less than TAP_SLOP_PX (no resting thumb, no drag). */
const TAP_MAX_MS = 700;
const TAP_SLOP_PX = 12;

/** A field, a sheet or a dialog has the keys: a button that wakes up under it must not take them. */
const typing = () => document.documentElement.classList.contains('has-layer') || !!document.activeElement?.matches('input, textarea');

/**
 * A button that ignores taps until `armAt`, then accepts a keyboard/screen-reader click or a clean
 * tap that STARTED after arming. The tap that opened a card can never trigger it (a touchscreen
 * delivers that tap's click to whatever is under the finger once the card has opened), and
 * neither can a resting thumb. `armedClass` is added once armed.
 */
export function GuardedButton({
  armAt,
  class: cls,
  armedClass = 'is-armed',
  aria,
  onTap,
  children,
}: {
  armAt: number | null;
  class: string;
  armedClass?: string;
  aria?: string;
  onTap: () => void;
  children: ComponentChildren;
}) {
  const [armed, setArmed] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);
  const down = useRef<{ id: number; t: number; x: number; y: number; moved: boolean } | null>(null);
  useEffect(() => {
    setArmed(false);
    if (armAt === null) return;
    const tm = setTimeout(() => {
      setArmed(true);
      if (keyboardUser() && !typing()) ref.current?.focus({ preventScroll: true });
    }, Math.max(0, armAt - performance.now()));
    return () => clearTimeout(tm);
  }, [armAt]);
  // armAt is checked here too: the effect that disarms runs after the paint, a fast second tap before it.
  const ready = () => armed && armAt !== null && performance.now() >= armAt && performance.now() - lastLayerClosedAt() > LAYER_GUARD_MS;
  return (
    <button
      ref={ref}
      type="button"
      class={[cls, armed && armedClass].filter(Boolean).join(' ')}
      aria-disabled={!armed}
      aria-label={aria}
      onPointerDown={(e) => {
        down.current = ready() && !isMashing() && e.isPrimary && e.button === 0 ? { id: e.pointerId, t: performance.now(), x: e.clientX, y: e.clientY, moved: false } : null;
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
        onTap();
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {children}
    </button>
  );
}

/**
 * The big button of a step. It lies where the last step's button was just tapped, so for a moment after it
 * appears it takes no taps: a double tap must not skip a verdict or start a new game. One that stays on
 * the screen for the next step needs a new `key`. `quick`: on a setup, where only the double tap matters.
 */
export function NextButton({ kind = 'primary', class: cls, disabled, quick, onTap, children }: { kind?: 'primary' | 'secondary'; class?: string; disabled?: boolean; quick?: boolean; onTap: () => void; children: ComponentChildren }) {
  const [since] = useState(() => performance.now());
  return (
    <GuardedButton armAt={disabled ? null : since + (quick ? LAYER_GUARD_MS : HANDOVER_GUARD_MS)} class={['btn', `btn--${kind}`, 'btn--block', cls].filter(Boolean).join(' ')} onTap={onTap}>
      <span class="btn__label">{children}</span>
    </GuardedButton>
  );
}

/** «ПЕРЕДАТИ»: hides the card and hands over; disarmed (outline, aria-disabled) until `armAt`. */
export function PassButton({ armAt, word, sub, aria, onPass }: { armAt: number | null; word: string; sub?: string; aria: string; onPass: () => void }) {
  return (
    <GuardedButton armAt={armAt} class="pass" aria={aria} onTap={onPass}>
      <span class="pass__word">{word}</span>
      {sub && (
        <span class="pass__sub" dir="auto">
          {sub}
        </span>
      )}
    </GuardedButton>
  );
}

/**
 * The tap pad (classes in each game's CSS: .reveal-pad, .reveal-pad--strip, __word,
 * __label). `strip`: the compact re-open control of the "seen, hidden" state.
 */
export function RevealPad({
  pad,
  shown,
  pressing,
  word,
  label,
  strip,
}: {
  pad: ReturnType<typeof useReveal>['padProps'];
  shown: boolean;
  pressing?: boolean;
  word: string;
  label?: string;
  strip?: boolean;
}) {
  return (
    <button
      type="button"
      class={['reveal-pad', strip && 'reveal-pad--strip', shown && 'is-active', pressing && !shown && 'is-pressing'].filter(Boolean).join(' ')}
      {...pad}
    >
      <span class="reveal-pad__word">{word}</span>
      {label && <span class="reveal-pad__label">{label}</span>}
    </button>
  );
}
