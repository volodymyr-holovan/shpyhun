import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { RefObject } from 'preact';
import { spyTitle, type Card } from '../../logic/engine';
import { haptic } from '../../../../core/ui/device';
import { settings } from '../../state/store';
import { t } from '../../../../core/i18n';
import { screenCaptured } from '../../../../core/platform/platform';
import { toast } from '../../../../core/ui/components';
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
const TAP_AUTOHIDE = 8000;

/**
 * Press-and-hold (or tap, per settings) surface that reveals a card.
 * - Reveal needs a deliberate hold (≥200 ms), so brushing the screen shows nothing; the pad fills
 *   smoothly over that time (`pressing`), and only for presses that count.
 * - Hides on release, pointercancel, lost capture, blur, tab hidden.
 * - `disabledUntil` swallows input right after a hand-over (double-tap guard).
 * Reports visible time so the caller can gate "Далі".
 */
export function useReveal(opts: { onShow: () => void; disabledUntil?: number; forceHold?: boolean; alreadySeen?: boolean }) {
  const [shown, setShown] = useState(false);
  const [pressing, setPressing] = useState(false);
  const viewed = useRef(0);
  // After a reload mid-deal the current player has already seen the card: don't force a second (publicly counted) look.
  const [viewedEnough, setViewedEnough] = useState(!!opts.alreadySeen);
  const since = useRef<number | null>(null);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoHide = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tapMode = !opts.forceHold && settings.value.reveal === 'tap';

  const clearTimers = () => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    if (autoHide.current) clearTimeout(autoHide.current);
    holdTimer.current = autoHide.current = null;
  };

  const show = () => {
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
    haptic(18);
    opts.onShow();
    if (tapMode) autoHide.current = setTimeout(hide, TAP_AUTOHIDE);
  };

  const hide = () => {
    clearTimers();
    setPressing(false);
    // Synchronous: drop the class before React re-renders, so an OS snapshot taken now shows nothing.
    document.documentElement.classList.remove('role-open');
    if (since.current !== null) {
      viewed.current += performance.now() - since.current;
      since.current = null;
      if (viewed.current >= 600) setViewedEnough(true);
    }
    setShown(false);
  };

  // While shown, track whether 600 ms total have passed (enable "Далі" without a release).
  useEffect(() => {
    if (!shown) return;
    const t = setTimeout(() => {
      if (since.current !== null && viewed.current + (performance.now() - since.current) >= 600) setViewedEnough(true);
    }, Math.max(0, 600 - viewed.current) + 20);
    return () => clearTimeout(t);
  }, [shown]);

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
      if (tapMode) return;
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
      clearTimers();
      setPressing(true);
      holdTimer.current = setTimeout(show, HOLD_DELAY);
    },
    onPointerUp: () => {
      if (!tapMode) hide();
    },
    onPointerCancel: hide,
    onLostPointerCapture: () => {
      if (!tapMode) hide();
    },
    onClick: () => {
      if (!tapMode || blocked()) return;
      if (since.current !== null) hide();
      else show();
    },
    onContextMenu: (e: Event) => e.preventDefault(),
    onKeyDown: (e: KeyboardEvent) => {
      if (e.repeat || blocked()) return;
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        if (tapMode) {
          if (since.current !== null) hide();
          else show();
        } else if (since.current === null && !holdTimer.current) {
          setPressing(true);
          holdTimer.current = setTimeout(show, HOLD_DELAY);
        }
      }
    },
    onKeyUp: (e: KeyboardEvent) => {
      if (!tapMode && (e.key === ' ' || e.key === 'Enter')) hide();
    },
    onBlur: hide,
  };

  const reset = () => {
    hide();
    viewed.current = 0;
    setViewedEnough(false);
  };

  return { shown, pressing, viewedEnough, padProps, reset, tapMode, hide };
}

export function RevealPad({ pad, tapMode, shown, pressing, label }: { pad: ReturnType<typeof useReveal>['padProps']; tapMode: boolean; shown: boolean; pressing?: boolean; label?: string }) {
  const word = tapMode ? t('spy.game.card.padTap') : shown ? t('spy.game.card.padRelease') : t('spy.game.card.padHold');
  const sub = label ?? (shown ? t('spy.game.card.padHides') : t('spy.game.card.padSee'));
  return (
    <button type="button" class={['reveal-pad', shown && 'is-active', pressing && !shown && 'is-pressing', tapMode && 'reveal-pad--tap'].filter(Boolean).join(' ')} {...pad}>
      <span class="reveal-pad__fill" aria-hidden="true" />
      <span class="reveal-pad__word">{word}</span>
      <span class="reveal-pad__label">{sub}</span>
    </button>
  );
}
