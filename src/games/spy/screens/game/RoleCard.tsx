import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { RefObject } from 'preact';
import { spyTitle, type Card } from '../../logic/engine';
import { haptic } from '../../../../core/ui/device';
import { t } from '../../../../core/i18n';
import { screenCaptured } from '../../../../core/platform/platform';
import { capturePointer, toast } from '../../../../core/ui/components';
import { fontReady, loadFont, slabLines, slabSpec, unitWidth, type SlabSpec } from '../../../../core/ui/slab';


/**
 * One size and line count for every card of a deal, measured against the stage width.
 * `texts` is the public location list (plus the spy title), so the size says nothing
 * about which location was dealt.
 */
export function useSlab(texts: readonly string[], ref: RefObject<HTMLElement>, key: string): { spec: SlabSpec; measure: number } {
  const [state, setState] = useState<{ spec: SlabSpec; measure: number }>({ spec: { size: 64, lines: 2 }, measure: 320 });
  const [fontOk, setFontOk] = useState(fontReady);
  useEffect(() => {
    if (fontOk) return;
    let live = true;
    void loadFont().then(() => live && setFontOk(true));
    return () => {
      live = false;
    };
  }, [fontOk]);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    let last = -1;
    let lastH = -1;
    const run = () => {
      const measure = Math.floor(el.clientWidth);
      const height = Math.floor(el.clientHeight);
      if (measure <= 0 || (measure === last && height === lastH)) return;
      last = measure;
      lastH = height;
      const spec = slabSpec(texts, measure, [spyTitle()]);
      // The card also carries a label row, the theme line and a two-line hint (about 190px);
      // the slab gets the rest of the stage height, so it never pushes the card off screen.
      if (height > 0) {
        const byHeight = Math.floor((height - 190) / (spec.lines * 0.98));
        if (byHeight < spec.size) spec.size = Math.max(28, byHeight);
      }
      setState({ spec, measure });
    };
    run();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(run) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
    // texts is memoised per deal by the caller; key changes with it.
  }, [key, fontOk]);
  return state;
}

/**
 * The one card template for every role. Spy and civilian cards share size, colours,
 * layout and line count: each line is a word followed by an ink bar to the edge, and a
 * line with no word is a full-width bar, so a glance from across the table shows the
 * same redacted slab either way.
 */
export function RoleCard({ card, who, spec, measure }: { card: Card; who: string; spec: SlabSpec; measure: number }) {
  const lines = slabLines(card.title, spec, measure);
  const spy = card.spy;
  return (
    <div class="role-card" aria-live="off" style={{ '--slab': `${spec.size}px` } as never}>
      <p class="role-card__label">
        <span class="role-card__secret">{t('spy.game.card.secret')}</span>
        <span class="role-card__who" dir="auto">
          {t('spy.game.card.forYou', { name: who })}
        </span>
      </p>
      <div class="role-card__title">
        {lines.map((l, i) => {
          const prev = lines[i - 1];
          const glue = i > 0 && l.text && prev && !prev.cut && !prev.text.endsWith('-') ? ' ' : '';
          const width = unitWidth(l.cut ? `${l.text}-` : l.text) * spec.size;
          const cls = !l.text ? 'slab__line slab__line--empty' : measure - width < 0.64 * spec.size ? 'slab__line slab__line--full' : 'slab__line';
          return (
            <span class={cls} key={i}>
              {glue}
              {l.text && (
                <span class={l.cut ? 'slab__word slab__word--cut' : 'slab__word'} dir="auto">
                  {l.text}
                </span>
              )}
              <span class="slab__bar" aria-hidden="true" />
            </span>
          );
        })}
      </div>
      <p class="role-card__note" dir="auto">
        {card.note}
      </p>
      <p class="role-card__hint">
        {spy ? t('spy.game.card.hintSpy') : t('spy.game.card.hintCivilian')}
      </p>
    </div>
  );
}

/** The hidden state with the card's footprint: the slab is shown as blank redaction bars. */
export function RoleCardCover({ children, spec }: { children?: preact.ComponentChildren; spec?: SlabSpec }) {
  return (
    <div class="role-card role-card--cover" style={spec ? ({ '--slab': `${spec.size}px` } as never) : undefined}>
      {children}
    </div>
  );
}

/** Redaction bars: the card's lines, blacked out. Decorative. */
export function Redacted({ lines = 3 }: { lines?: number }) {
  const widths = ['86%', '62%', '74%', '48%'];
  return (
    <div class="redacted" aria-hidden="true">
      {Array.from({ length: lines }, (_, i) => (
        <i key={i} style={{ width: widths[i % widths.length] }} />
      ))}
    </div>
  );
}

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

/** Hold pad. `strip`: the compact re-open control of the "seen, hidden" state. */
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
  word?: string;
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
      <span class="reveal-pad__word">{word ?? t('spy.game.card.padHold')}</span>
      {label && <span class="reveal-pad__label">{label}</span>}
    </button>
  );
}
