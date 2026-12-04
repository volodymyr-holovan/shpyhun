import { useEffect, useLayoutEffect, useState } from 'preact/hooks';
import type { RefObject } from 'preact';
import { spyTitle, type Card } from '../../logic/engine';
import { t } from '../../../../core/i18n';
import { useReveal, RevealPad as CoreRevealPad } from '../../../../core/ui/deal';
export { useReveal };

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

/** Spy's hold pad: the shared one with Spy's default wording. */
export function RevealPad(props: Omit<Parameters<typeof CoreRevealPad>[0], 'word'> & { word?: string }) {
  return <CoreRevealPad {...props} word={props.word ?? t('spy.game.card.padHold')} />;
}
