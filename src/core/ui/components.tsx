import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState, useCallback } from 'preact/hooks';
import { signal } from '@preact/signals';
import { Icon, type IconName } from './icons';
import { goBack, pushLayer } from './nav';
import { haptic } from './device';
import { t } from '../i18n';

/** Keep receiving this pointer's events; an unknown pointer (rare, synthetic) must not abort the handler. */
export function capturePointer(e: PointerEvent): void {
  try {
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  } catch {
    /* no capture: pointerup still arrives on the element in practice */
  }
}

/* ─────────────────────────── Buttons ─────────────────────────── */

type BtnKind = 'primary' | 'secondary' | 'ghost' | 'danger';

interface BtnProps extends Omit<JSX.ButtonHTMLAttributes<HTMLButtonElement>, 'icon' | 'size' | 'type'> {
  type?: 'button' | 'submit';
  kind?: BtnKind;
  block?: boolean;
  icon?: IconName;
  size?: 'md' | 'lg';
  children?: ComponentChildren;
}

export function Button({ kind = 'secondary', block, icon, size = 'md', children, class: cls, type, ...rest }: BtnProps) {
  return (
    <button
      type={type ?? 'button'}
      class={['btn', `btn--${kind}`, `btn--${size}`, block && 'btn--block', cls].filter(Boolean).join(' ')}
      {...rest}
    >
      {icon && <Icon name={icon} />}
      {children !== undefined && <span class="btn__label">{children}</span>}
    </button>
  );
}

export function IconButton({ icon, label, class: cls, ...rest }: Omit<JSX.ButtonHTMLAttributes<HTMLButtonElement>, 'icon' | 'type'> & { icon: IconName; label: string }) {
  return (
    <button type="button" class={['icon-btn', cls].filter(Boolean).join(' ')} aria-label={label} title={label} {...rest}>
      <Icon name={icon} />
    </button>
  );
}

/* ─────────────────────────── Screen frame ─────────────────────────── */

/** Night stock, used for the browser UI colour while a game screen is up (both themes). */
const STAGE_COLOR = '#17130F';

/**
 * One screen. `dark`: a game screen on night stock in both themes. `game`: the game whose look
 * the screen wears (its CSS scopes tokens under [data-game='<id>'] and :root.game-<id>, so the
 * wall around the column and the browser bar follow).
 */
export function Screen({ name, children, dark, game }: { name: string; children: ComponentChildren; dark?: boolean; game?: string }) {
  useLayoutEffect(() => {
    if (!game) return;
    const root = document.documentElement;
    root.classList.add(`game-${game}`);
    const meta = document.querySelector('meta[name="theme-color"]');
    const sync = () => {
      const bg = getComputedStyle(root).getPropertyValue('--bg').trim();
      if (meta && bg) meta.setAttribute('content', bg);
    };
    sync();
    return () => {
      root.classList.remove(`game-${game}`);
      sync();
    };
  }, [game]);
  // Game screens are always night stock: mark <html> so the wall around the column and the
  // browser bar go dark too (no :has() on the target browsers), and drop the grain layer.
  useLayoutEffect(() => {
    if (!dark) return;
    const root = document.documentElement;
    const meta = document.querySelector('meta[name="theme-color"]');
    const prev = meta?.getAttribute('content') ?? null;
    root.classList.add('stage-dark');
    // The game's own night colour when it has one (Mafia), else Spy's stage.
    meta?.setAttribute('content', getComputedStyle(root).getPropertyValue('--bg').trim() || STAGE_COLOR);
    return () => {
      root.classList.remove('stage-dark');
      const bg = getComputedStyle(root).getPropertyValue('--bg').trim();
      if (meta) meta.setAttribute('content', bg || prev || STAGE_COLOR);
    };
  }, [dark]);
  return (
    <main class={`screen screen--${name}`} data-stage={dark ? 'dark' : undefined} data-game={game} tabIndex={-1}>
      {children}
    </main>
  );
}

export function TopBar({ title, back = true, onBack, children }: { title?: ComponentChildren; back?: boolean; onBack?: () => void; children?: ComponentChildren }) {
  return (
    <header class="topbar">
      {back ? <IconButton icon="back" label={t('core.common.back')} class="topbar__back" onClick={onBack ?? goBack} /> : <span class="topbar__spacer" />}
      {title !== undefined && <h1 class="topbar__title">{title}</h1>}
      <div class="topbar__actions">{children}</div>
    </header>
  );
}

/** Sticky bottom area for the primary action(s). */
export function BottomBar({ children, note }: { children: ComponentChildren; note?: ComponentChildren }) {
  return (
    <div class="bottombar">
      {note && <p class="bottombar__note">{note}</p>}
      <div class="bottombar__row">{children}</div>
    </div>
  );
}

/* ─────────────────────────── Form controls ─────────────────────────── */

export function Stepper({
  value,
  min,
  max,
  onChange,
  label,
  format,
}: {
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  label: string;
  format?: (v: number) => string;
}) {
  const set = (v: number) => {
    const c = Math.min(max, Math.max(min, v));
    if (c !== value) {
      onChange(c);
      haptic(6);
    }
  };
  // Press-and-hold repeats, accelerating, so 3 → 40 is not 37 taps.
  const rep = useRef<{ t: ReturnType<typeof setTimeout> | null; v: number; repeated: boolean }>({ t: null, v: value, repeated: false });
  rep.current.v = value;
  const stop = () => {
    if (rep.current.t) clearTimeout(rep.current.t);
    rep.current.t = null;
  };
  useEffect(() => stop, []);
  const start = (d: number) => (e: PointerEvent) => {
    if (e.button !== 0) return;
    stop();
    rep.current.repeated = false;
    let delay = 420;
    const tick = () => {
      rep.current.repeated = true;
      const next = Math.min(max, Math.max(min, rep.current.v + d));
      if (next === rep.current.v) return stop();
      onChange(next);
      rep.current.v = next;
      delay = Math.max(60, delay * 0.78);
      rep.current.t = setTimeout(tick, delay);
    };
    rep.current.t = setTimeout(tick, delay);
  };
  return (
    <div class="stepper" role="group" aria-label={label}>
      <button
        type="button"
        class="stepper__btn"
        aria-label={t('core.common.decrease', { label })}
        disabled={value <= min}
        onClick={() => (rep.current.repeated ? (rep.current.repeated = false) : set(value - 1))}
        onPointerDown={start(-1)}
        onPointerUp={stop}
        onPointerLeave={stop}
        onPointerCancel={stop}
      >
        <Icon name="minus" />
      </button>
      <output class="stepper__value" aria-live="polite">
        {format ? format(value) : value}
      </output>
      <button
        type="button"
        class="stepper__btn"
        aria-label={t('core.common.increase', { label })}
        disabled={value >= max}
        onClick={() => (rep.current.repeated ? (rep.current.repeated = false) : set(value + 1))}
        onPointerDown={start(1)}
        onPointerUp={stop}
        onPointerLeave={stop}
        onPointerCancel={stop}
      >
        <Icon name="plus" />
      </button>
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  hint,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: ComponentChildren;
  hint?: ComponentChildren;
  disabled?: boolean;
}) {
  return (
    <label class={['toggle', disabled && 'is-disabled'].filter(Boolean).join(' ')}>
      <span class="toggle__text">
        <span class="toggle__label">{label}</span>
        {hint && <span class="toggle__hint">{hint}</span>}
      </span>
      <input
        type="checkbox"
        role="switch"
        class="toggle__input"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange((e.currentTarget as HTMLInputElement).checked)}
      />
      <span class="toggle__track" aria-hidden="true">
        <span class="toggle__thumb" />
      </span>
    </label>
  );
}

export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly { value: T; label: ComponentChildren }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div class="segmented" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          class={['segmented__opt', o.value === value && 'is-on'].filter(Boolean).join(' ')}
          onClick={() => {
            if (o.value !== value) {
              onChange(o.value);
              haptic(6);
            }
          }}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** A tappable summary row: "Гравці · 8 ›". */
export function Row({
  label,
  value,
  onClick,
  icon,
  warn,
}: {
  label: ComponentChildren;
  value?: ComponentChildren;
  onClick: () => void;
  icon?: IconName;
  warn?: ComponentChildren;
}) {
  return (
    <button type="button" class="row" onClick={onClick}>
      {icon && <Icon name={icon} class="row__icon" />}
      <span class="row__main">
        <span class="row__label">{label}</span>
        {warn && <span class="row__warn">{warn}</span>}
      </span>
      {value !== undefined && <span class="row__value">{value}</span>}
      <svg class="row__chev" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
        <path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </button>
  );
}

/* ─────────────────────────── Sheet & dialog ─────────────────────────── */

let openLayers = 0;

/** Registers an open sheet/dialog as a back-closable layer (Escape and system back close the top one). */
function useEscape(open: boolean, onClose: () => void) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  // Updated during render, so a back press between "closed" and the effect cleanup is not swallowed.
  const openRef = useRef(open);
  openRef.current = open;
  useEffect(() => {
    if (!open) return;
    const release = pushLayer(() => {
      if (!openRef.current) return false;
      closeRef.current();
      return true;
    });
    openLayers++;
    document.documentElement.classList.add('has-layer');
    return () => {
      release();
      openLayers--;
      if (openLayers <= 0) document.documentElement.classList.remove('has-layer');
    };
  }, [open]);
}

function useFocusOnOpen(open: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const el = ref.current;
    const first = el?.querySelector<HTMLElement>('[data-autofocus]') ?? el;
    first?.focus({ preventScroll: true });
    return () => prev?.focus?.({ preventScroll: true });
  }, [open]);
  return ref;
}

export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: ComponentChildren;
  children: ComponentChildren;
  footer?: ComponentChildren;
  wide?: boolean;
}) {
  useEscape(open, onClose);
  const ref = useFocusOnOpen(open);
  if (!open) return null;
  return (
    <div class="layer layer--sheet" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class={['sheet', wide && 'sheet--wide'].filter(Boolean).join(' ')} role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined} tabIndex={-1} ref={ref}>
        <div class="sheet__head">
          <h2 class="sheet__title">{title}</h2>
          <IconButton icon="close" label={t('core.common.close')} onClick={onClose} />
        </div>
        <div class="sheet__body">{children}</div>
        {footer && <div class="sheet__foot">{footer}</div>}
      </div>
    </div>
  );
}

export interface DialogAction {
  label: string;
  kind?: BtnKind;
  onClick: () => void;
}

export function Dialog({ open, title, children, actions, onClose }: { open: boolean; title: string; children?: ComponentChildren; actions: DialogAction[]; onClose: () => void }) {
  useEscape(open, onClose);
  const ref = useFocusOnOpen(open);
  if (!open) return null;
  return (
    <div class="layer layer--dialog" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="dialog" role="alertdialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
        <h2 class="dialog__title">{title}</h2>
        {children && <div class="dialog__body">{children}</div>}
        <div class="dialog__actions">
          {actions.map((a, i) => (
            <Button key={a.label} kind={a.kind ?? (i === 0 ? 'primary' : 'secondary')} block onClick={a.onClick} data-autofocus={i === 0 ? '' : undefined}>
              {a.label}
            </Button>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────── Toasts ─────────────────────────── */

interface ToastItem {
  id: number;
  text: string;
  action?: { label: string; run: () => void };
}

export const toasts = signal<ToastItem[]>([]);
let toastSeq = 0;

export function toast(text: string, action?: { label: string; run: () => void }, ms = action ? 8000 : 3200): void {
  const id = ++toastSeq;
  toasts.value = [...toasts.value.slice(-2), { id, text, ...(action ? { action } : {}) }];
  setTimeout(() => dismissToast(id), ms);
}

export function dismissToast(id: number): void {
  toasts.value = toasts.value.filter((t) => t.id !== id);
}

export function Toasts() {
  const list = toasts.value;
  return (
    <div class="toasts" role="status" aria-live="polite">
      {list.map((t) => (
        <div class="toast" key={t.id}>
          <span class="toast__text" onClick={() => dismissToast(t.id)}>
            {t.text}
          </span>
          {t.action && (
            <button
              type="button"
              class="toast__action"
              onClick={() => {
                t.action!.run();
                dismissToast(t.id);
              }}
            >
              {t.action.label}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

/* ─────────────────────────── Hold to confirm ─────────────────────────── */

/**
 * A button that fires only after being held for `ms` — for irreversible actions
 * (end the round, reset everything). Keyboard: hold Enter/Space.
 */
export function HoldButton({
  ms = 1000,
  onDone,
  children,
  kind = 'secondary',
  block,
  icon,
  hint = t('core.common.holdHint'),
  quiet = false,
}: {
  ms?: number;
  onDone: () => void;
  children: ComponentChildren;
  kind?: BtnKind;
  block?: boolean;
  icon?: IconName;
  hint?: string;
  /** No vibration when it fires (a phone lying on a table must not tell who confirmed). */
  quiet?: boolean;
}) {
  // The fill is a CSS transition (compositor-driven, smooth even when the page is busy);
  // a timer of the same length completes the action. Releasing early eases the fill back.
  const [holding, setHolding] = useState(false);
  const st = useRef<{ timer: ReturnType<typeof setTimeout> | null; active: boolean; pointer: number | null }>({ timer: null, active: false, pointer: null });
  const stop = useCallback(() => {
    if (st.current.timer) clearTimeout(st.current.timer);
    st.current.timer = null;
    st.current.active = false;
    st.current.pointer = null;
    setHolding(false);
  }, []);
  const begin = () => {
    if (st.current.active) return;
    st.current.active = true;
    setHolding(true);
    st.current.timer = setTimeout(() => {
      st.current.timer = null;
      st.current.active = false;
      if (!quiet) haptic(30);
      setHolding(false);
      onDone();
    }, ms);
  };
  useEffect(() => stop, [stop]);
  // Leaving the app (or the native pause handler's synthetic blur) cancels a hold in progress:
  // a confirmation must never complete in the background.
  useEffect(() => {
    const cancel = () => {
      if (st.current.active) stop();
    };
    const onVis = () => {
      if (document.visibilityState !== 'visible') cancel();
    };
    window.addEventListener('blur', cancel);
    window.addEventListener('pagehide', cancel);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('blur', cancel);
      window.removeEventListener('pagehide', cancel);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [stop]);
  return (
    <button
      type="button"
      class={['btn', `btn--${kind}`, 'btn--md', 'btn--hold', block && 'btn--block', holding && 'is-holding'].filter(Boolean).join(' ')}
      style={{ '--hold-ms': `${ms}ms` } as JSX.CSSProperties}
      onPointerDown={(e) => {
        if (e.button !== 0 || !e.isPrimary || st.current.active) return;
        capturePointer(e);
        begin();
        st.current.pointer = e.pointerId;
      }}
      onPointerMove={(e) => {
        // Sliding the finger off the button cancels: a scroll or a brush never confirms.
        if (!st.current.active || e.pointerId !== st.current.pointer) return;
        const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
        const slack = 16;
        if (e.clientX < r.left - slack || e.clientX > r.right + slack || e.clientY < r.top - slack || e.clientY > r.bottom + slack) stop();
      }}
      // Only the finger that started the hold can end it (a second finger lifting doesn't cancel).
      onPointerUp={(e) => {
        if (st.current.pointer === null || e.pointerId === st.current.pointer) stop();
      }}
      onPointerCancel={(e) => {
        if (st.current.pointer === null || e.pointerId === st.current.pointer) stop();
      }}
      onLostPointerCapture={(e) => {
        if (st.current.pointer === null || e.pointerId === st.current.pointer) stop();
      }}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) {
          e.preventDefault();
          begin();
        }
      }}
      onKeyUp={(e) => {
        if (e.key === 'Enter' || e.key === ' ') stop();
      }}
      onBlur={stop}
      aria-description={hint}
    >
      <span class="btn--hold__fill" aria-hidden="true" />
      {icon && <Icon name={icon} />}
      <span class="btn__label">{children}</span>
      <span class="btn--hold__hint">{holding ? t('core.common.holding') : hint}</span>
    </button>
  );
}

/* ─────────────────────────── Fit text ─────────────────────────── */

/** Shrinks a single word/phrase so it fits its box (min size, then wraps). */
export function FitText({ text, max = 96, min = 28, class: cls }: { text: string; max?: number; min?: number; class?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      const box = el.parentElement;
      if (!box) return;
      let size = max;
      el.style.fontSize = `${size}px`;
      const w = box.clientWidth;
      const h = box.clientHeight || Infinity;
      while (size > min && (el.scrollWidth > w + 1 || el.scrollHeight > h + 1)) {
        size -= 2;
        el.style.fontSize = `${size}px`;
      }
    };
    fit();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fit) : null;
    ro?.observe(el.parentElement!);
    return () => ro?.disconnect();
  }, [text, max, min]);
  return (
    <span ref={ref} class={['fit', cls].filter(Boolean).join(' ')} dir="auto">
      {text}
    </span>
  );
}

/* ─────────────────────────── Misc ─────────────────────────── */

export function Empty({ title, children }: { title: string; children?: ComponentChildren }) {
  return (
    <div class="empty">
      <p class="empty__title">{title}</p>
      {children && <div class="empty__body">{children}</div>}
    </div>
  );
}

export function SearchField({ value, onInput, placeholder }: { value: string; onInput: (v: string) => void; placeholder: string }) {
  return (
    <label class="search">
      <Icon name="search" class="search__icon" />
      <input
        class="search__input"
        type="search"
        value={value}
        placeholder={placeholder}
        autocomplete="off"
        autocapitalize="off"
        spellcheck={false}
        enterKeyHint="search"
        onInput={(e) => onInput((e.currentTarget as HTMLInputElement).value)}
        aria-label={placeholder}
      />
      {value && (
        <button type="button" class="search__clear" aria-label={t('core.common.clearSearch')} onClick={() => onInput('')}>
          <Icon name="close" size={18} />
        </button>
      )}
    </label>
  );
}
