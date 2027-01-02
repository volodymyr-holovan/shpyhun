import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { Icon, type IconName } from './icons';
import { goBack, pushLayer, useKept } from './nav';
import { keepFitted, largestSize } from './fit';
import { isMashing } from './taps';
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

let barDue = false;

/**
 * The browser's and the phone's own bars take the colour of the screen (--bg of the palette in force).
 * Read once per change of screen, in the frame that draws it: asked between the old palette and the new
 * one, the browser would work out the styles of the whole page twice more.
 */
export function syncBarColour(): void {
  if (barDue) return;
  barDue = true;
  requestAnimationFrame(() => {
    barDue = false;
    const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta && bg && meta.getAttribute('content') !== bg) meta.setAttribute('content', bg);
  });
}

/**
 * One screen. `game`: whose colour it wears; the palette is scoped to :root.game-<id>
 * (src/games/<id>/styles/theme.css), so sheets, toasts and the browser bar follow. `bright`: the bright
 * ground, for screens that are for everybody and hold no secret. `stage`: a game in progress, where
 * nothing can be selected or dragged into view.
 */
export function Screen({ name, children, game, bright, stage, class: cls }: { name: string; children: ComponentChildren; game?: string; bright?: boolean; stage?: boolean; class?: string }) {
  useLayoutEffect(() => {
    const on = [game ? `game-${game}` : (name === 'menu' || name === 'games') && 'on-menu', bright && 'is-bright', stage && 'on-stage'].filter((c): c is string => !!c);
    const root = document.documentElement;
    root.classList.add(...on);
    syncBarColour();
    return () => {
      root.classList.remove(...on);
      syncBarColour();
    };
  }, [game, bright, stage]);
  return (
    <main class={['screen', `screen--${name}`, bright && 'screen--bright', cls].filter(Boolean).join(' ')} data-stage={stage ? '' : undefined} data-game={game} tabIndex={-1}>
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
  size,
}: {
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  label: string;
  format?: (v: number) => string;
  /** 'lg': the screen's one big number (the player count). */
  size?: 'lg';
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
  const click = (d: number) => (e: MouseEvent) => {
    // The click that ends a hold has already been counted; one from the keyboard never ends a hold.
    const held = rep.current.repeated && e.detail > 0;
    rep.current.repeated = false;
    if (!held) set(value + d);
  };
  return (
    <div class={size === 'lg' ? 'stepper stepper--lg' : 'stepper'} role="group" aria-label={label}>
      <button
        type="button"
        class="stepper__btn"
        aria-label={t('core.common.decrease', { label })}
        disabled={value <= min}
        onClick={click(-1)}
        onPointerDown={start(-1)}
        onPointerUp={stop}
        onPointerLeave={stop}
        onPointerCancel={stop}
      >
        <Icon name="minus" />
      </button>
      <div class="stepper__mid">
        <output class="stepper__value" aria-live="polite">
          {format ? format(value) : value}
        </output>
        {size === 'lg' && <TypedNumber value={value} label={label} onCommit={set} />}
      </div>
      <button
        type="button"
        class="stepper__btn"
        aria-label={t('core.common.increase', { label })}
        disabled={value >= max}
        onClick={click(1)}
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

/** The big number can be typed as well: a tap on it brings up the digits, for a group of 20. */
function TypedNumber({ value, label, onCommit }: { value: number; label: string; onCommit: (v: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    const n = parseInt(draft ?? '', 10);
    setDraft(null);
    if (Number.isFinite(n)) onCommit(n);
  };
  return (
    <input
      class="stepper__type"
      type="text"
      inputMode="numeric"
      autocomplete="off"
      enterKeyHint="done"
      maxLength={2}
      aria-label={t('core.common.typeNumber', { label })}
      value={draft ?? ''}
      onFocus={() => setDraft('')}
      onInput={(e) => setDraft((e.currentTarget as HTMLInputElement).value.replace(/\D/g, ''))}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
      }}
      placeholder={draft === null ? undefined : String(value)}
    />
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
    <div class={options.length >= 4 ? 'segmented segmented--wrap' : 'segmented'} role="radiogroup" aria-label={label}>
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
  href,
}: {
  label: ComponentChildren;
  value?: ComponentChildren;
  onClick?: () => void;
  icon?: IconName;
  warn?: ComponentChildren;
  /** A page in the browser instead. */
  href?: string;
}) {
  const inside = (
    <>
      {icon && <Icon name={icon} class="row__icon" />}
      <span class="row__main">
        <span class="row__label">{label}</span>
        {warn && <span class="row__warn">{warn}</span>}
      </span>
      {value !== undefined && <span class="row__value">{value}</span>}
      <svg class="row__chev" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
        <path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </>
  );
  return href ? (
    <a class="row" href={href} target="_blank" rel="noopener noreferrer">
      {inside}
    </a>
  ) : (
    <button type="button" class="row" onClick={onClick}>
      {inside}
    </button>
  );
}

/** A choice that needs a sentence to explain itself (a radio inside `.choices`). */
export function Choice({ on, title, hint, onPick }: { on: boolean; title: ComponentChildren; hint?: ComponentChildren; onPick: () => void }) {
  return (
    <button type="button" role="radio" aria-checked={on} class={`choice${hint ? ' choice--hint' : ''}${on ? ' is-on' : ''}`} onClick={onPick}>
      <span class="choice__text">
        <span class="choice__title">{title}</span>
        {hint && <span class="choice__hint">{hint}</span>}
      </span>
      {on && <Icon name="check" />}
    </button>
  );
}

/**
 * One clause of a setup screen (inside `.says`): «Серед нас {один шпигун}». The text comes from the
 * catalog with the changeable part in braces; the whole line opens `onClick`'s sheet.
 */
export function Say({ text, value, note, onClick }: { text: string; value: ComponentChildren; note?: ComponentChildren; onClick?: () => void }) {
  const [before, after = ''] = text.split('{value}');
  const body = (
    <>
      {before}
      <b dir="auto">{value}</b>
      {after}
      {note && <span class="say__note">{note}</span>}
    </>
  );
  // Without a sheet it is a plain sentence (a room's guest reads what the admin has chosen).
  if (!onClick) return <p class="say say--plain">{body}</p>;
  return (
    <button type="button" class="say" onClick={onClick}>
      {body}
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
  // Before the first paint: a back press that comes as soon as the sheet is seen must close the sheet, not the game.
  useLayoutEffect(() => {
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
    // This runs after the first paint: somebody quick is typing in a field of the sheet already.
    if (el?.contains(prev)) return;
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
  keep,
}: {
  open: boolean;
  onClose: () => void;
  title: ComponentChildren;
  children: ComponentChildren;
  footer?: ComponentChildren;
  wide?: boolean;
  /** A name for a sheet that leads to another screen: «back» finds its list where it was left (`useKept`). */
  keep?: string;
}) {
  useEscape(open, onClose);
  const ref = useFocusOnOpen(open);
  const body = useRef<HTMLDivElement>(null);
  const [place] = useKept(`sheet:${keep ?? ''}`, { y: 0 });
  useLayoutEffect(() => {
    if (!open) place.y = 0;
    else if (keep && place.y) body.current!.scrollTop = place.y;
  }, [open]);
  const scrolled = () => {
    if (body.current) place.y = body.current.scrollTop; // the last one may come when the sheet has gone
  };
  if (!open) return null;
  return (
    <div class="layer layer--sheet" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class={['sheet', wide && 'sheet--wide'].filter(Boolean).join(' ')} role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined} tabIndex={-1} ref={ref}>
        <div class="sheet__head">
          <h2 class="sheet__title">{title}</h2>
          <IconButton icon="close" label={t('core.common.close')} onClick={onClose} />
        </div>
        <div class="sheet__body" ref={body} onScroll={keep ? scrolled : undefined}>
          {children}
        </div>
        {footer && <div class="sheet__foot">{footer}</div>}
      </div>
    </div>
  );
}

export interface DialogAction {
  label: string;
  kind?: BtnKind;
  disabled?: boolean;
  onClick: () => void;
}

/** The second half of a double tap on what opened the dialog answers nothing. */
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
            <Button key={a.label} kind={a.kind ?? (i === 0 ? 'primary' : 'secondary')} block disabled={a.disabled} onClick={() => !isMashing() && a.onClick()} data-autofocus={i === 0 ? '' : undefined}>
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

/* ─────────────────────────── Fit text ─────────────────────────── */

/** Shrinks a single word/phrase so it fits its box (min size, then wraps). */
export function FitText({ text, max = 96, min = 28, class: cls }: { text: string; max?: number; min?: number; class?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const box = el?.parentElement;
    if (!el || !box) return;
    const fit = () => {
      // The box may be as high as its text lets it: it is measured with the largest one in it.
      el.style.fontSize = `${max}px`;
      const css = getComputedStyle(box);
      const w = box.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
      const h = box.clientHeight - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom) || Infinity;
      let over = 1;
      largestSize(
        min,
        max,
        2,
        (size) => {
          el.style.fontSize = `${size}px`;
          const tall = el.scrollHeight;
          const wide = el.scrollWidth;
          // One line grows with the size; lines that wrap grow both ways.
          if (size === max) over = Math.max((wide - 1) / w, Math.sqrt((tall - 1) / h));
          return wide <= w + 1 && tall <= h + 1;
        },
        () => max / over,
      );
    };
    const stop = keepFitted(box, fit);
    // The face may arrive after the first measure, and its letters are wider.
    const fonts = document.fonts as FontFaceSet | undefined;
    fonts?.addEventListener?.('loadingdone', fit);
    return () => {
      stop();
      fonts?.removeEventListener?.('loadingdone', fit);
    };
  }, [text, max, min]);
  return (
    <span ref={ref} class={['fit', cls].filter(Boolean).join(' ')} dir="auto">
      {/* «Гравець 3» never leaves its number alone on a line. */}
      {text.replace(/ (?=\d{1,2}$)/, '\u00a0')}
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

export function SearchField({ value, onInput, placeholder, max }: { value: string; onInput: (v: string) => void; placeholder: string; max?: number }) {
  return (
    <label class="search">
      <Icon name="search" class="search__icon" />
      <input
        class="search__input"
        type="search"
        value={value}
        placeholder={placeholder}
        maxLength={max}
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
