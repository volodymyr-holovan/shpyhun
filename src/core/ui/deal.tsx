/**
 * The secret deal's controls, shared by every game (concept: docs/concepts/05-deal-flow-v2.md):
 * the hold-to-reveal hook and the pass button that can never be triggered by the opening hold.
 * Each game draws its own card and pad; the timing and the guards live here.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { capturePointer, toast } from './components';
import { haptic } from './device';
import { lastLayerClosedAt } from './nav';
import { screenCaptured } from '../platform/platform';
import { t } from '../i18n';

/** A deliberate press: long enough that brushing the screen shows nothing, short enough to feel instant. */
const HOLD_DELAY = 200;
/** An open card left alone this long hides itself (persist mode): a phone put down face-up stops showing it. */
const IDLE_HIDE_MS = 60_000;

/**
 * Press-and-hold surface that reveals a card.
 * - Opening needs a deliberate hold (200 ms, the pad fills smoothly meanwhile), so brushing the
 *   screen shows nothing. Keyboard and screen-reader activation open it the same way.
 * - `persist` (the deal): the card stays after the finger lifts, until the caller hides it (pass),
 *   the app loses focus, the screen is captured (iOS) or it is left alone for a minute.
 *   Without `persist` (the round's re-check) releasing hides it.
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
  const holding = useRef(false);
  /** The pointer that is holding (null for a key), tracked on the window: the pad unmounts when the card opens. */
  const holdPointer = useRef<number | null>(null);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const idleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const persist = !!opts.persist;

  const clearTimers = () => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    if (idleTimer.current) clearTimeout(idleTimer.current);
    holdTimer.current = idleTimer.current = null;
  };

  const show = () => {
    holdTimer.current = null;
    if (since.current !== null) return;
    if (screenCaptured.value) {
      // iOS cannot block recording: refuse to reveal instead.
      setPressing(false);
      toast(t('core.common.recordingBlocked'));
      return;
    }
    since.current = performance.now();
    document.documentElement.classList.add('role-open');
    setShown(true);
    setShownAt(since.current);
    setPressing(false);
    // Opened without a press (screen reader, keyboard click): nothing left to release.
    if (!holding.current) setReleasedAt(since.current);
    haptic(18);
    opts.onShow();
    if (persist) idleTimer.current = setTimeout(hide, IDLE_HIDE_MS);
  };

  const hide = () => {
    clearTimers();
    holding.current = false;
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

  /** The opening finger/key lifted: before the reveal it cancels; after it, persist keeps the card. */
  const release = () => {
    if (!holding.current) return;
    holding.current = false;
    if (since.current === null) {
      clearTimers();
      setPressing(false);
      return;
    }
    if (persist) setReleasedAt(performance.now());
    else hide();
  };

  const beginHold = (pointerId: number | null) => {
    if (since.current !== null || holdTimer.current) return;
    holding.current = true;
    holdPointer.current = pointerId;
    setPressing(true);
    holdTimer.current = setTimeout(show, HOLD_DELAY);
  };

  // Screen recording or mirroring started while the card is open (iOS): hide it.
  useEffect(() => {
    if (screenCaptured.value && since.current !== null) hide();
  }, [screenCaptured.value]);

  // The release of the opening finger/key, wherever it lands (the pad is gone once the card shows).
  useEffect(() => {
    const onUp = (e: PointerEvent) => {
      if (holding.current && holdPointer.current === e.pointerId) release();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (holding.current && holdPointer.current === null && (e.key === ' ' || e.key === 'Enter')) release();
    };
    window.addEventListener('pointerup', onUp, true);
    window.addEventListener('pointercancel', onUp, true);
    window.addEventListener('keyup', onKeyUp, true);
    return () => {
      window.removeEventListener('pointerup', onUp, true);
      window.removeEventListener('pointercancel', onUp, true);
      window.removeEventListener('keyup', onKeyUp, true);
    };
  }, []);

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

  const blocked = () => (opts.disabledUntil ?? 0) > performance.now();

  const padProps = {
    onPointerDown: (e: PointerEvent) => {
      if (!e.isPrimary || e.button !== 0 || blocked()) return;
      capturePointer(e);
      beginHold(e.pointerId);
    },
    onPointerUp: release,
    onPointerCancel: release,
    onLostPointerCapture: release,
    // Screen readers activate with a synthetic click and no press (detail 0): open at once.
    onClick: (e: MouseEvent) => {
      if (e.detail !== 0 || blocked() || holding.current) return;
      if (since.current === null) show();
      else if (!persist) hide();
    },
    onContextMenu: (e: Event) => e.preventDefault(),
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key !== ' ' && e.key !== 'Enter') return;
      e.preventDefault(); // no synthetic click: the key works like a finger
      if (e.repeat || blocked()) return;
      beginHold(null);
    },
    onKeyUp: (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter') release();
    },
    onBlur: () => {
      // Focus leaving the pad mid-press cancels it; an open, persistent card stays.
      if (since.current === null || !persist) hide();
    },
  };

  return { shown, pressing, shownAt, releasedAt, hiddenAt, padProps, hide };
}

/** Input is ignored this long after a hand-over, so a double tap cannot open the next card. */
export const HANDOVER_GUARD_MS = 450;
/** The pass button arms this long after the card appears … */
export const PASS_MIN_VIEW_MS = 600;
/** … and this long after the finger (or key) that opened it lifted. */
export const PASS_AFTER_RELEASE_MS = 200;
/** A tap on the pass button: shorter than this and moving less than TAP_SLOP_PX (no resting thumb, no drag). */
const TAP_MAX_MS = 700;
const TAP_SLOP_PX = 12;

/** Last input was a key: move focus to a button only for keyboard users. */
export function keyboardUser(): boolean {
  return keyboardFlag;
}
let keyboardFlag = false;
if (typeof window !== 'undefined') {
  window.addEventListener('keydown', () => (keyboardFlag = true), true);
  window.addEventListener('pointerdown', () => (keyboardFlag = false), true);
}

/**
 * «ПЕРЕДАТИ»: hides the card and hands over. Disarmed (outline, aria-disabled) until `armAt`;
 * then a keyboard/screen-reader click or a clean tap that STARTED after arming passes. The finger
 * that held the pad can never trigger it by lifting, and neither can a resting thumb.
 */
export function PassButton({ armAt, word, sub, aria, onPass }: { armAt: number | null; word: string; sub: string; aria: string; onPass: () => void }) {
  const [armed, setArmed] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);
  const down = useRef<{ id: number; t: number; x: number; y: number; moved: boolean } | null>(null);
  useEffect(() => {
    setArmed(false);
    if (armAt === null) return;
    const tm = setTimeout(() => {
      setArmed(true);
      if (keyboardFlag) ref.current?.focus({ preventScroll: true });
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


/**
 * The hold pad (classes in each game's CSS: .reveal-pad, .reveal-pad--strip, __fill, __word,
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
      <span class="reveal-pad__fill" aria-hidden="true" />
      <span class="reveal-pad__word">{word}</span>
      {label && <span class="reveal-pad__label">{label}</span>}
    </button>
  );
}
