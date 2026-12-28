/**
 * What became of the task, for everybody (docs/concepts/16-broken-telephone.md §5): one step of the chain on
 * a page that never scrolls, then the first and the last words with all the drawings between them.
 */
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Button, Sheet } from '../../../core/ui/components';
import { GuardedButton } from '../../../core/ui/deal';
import { t } from '../../../core/i18n';
import { drawingsOf, lastWords, pageAt, type Link } from '../logic/chain';
import { Sketch, Slip } from './Paper';

/** A finger that has just asked for the next link must not ask for two. */
const BEAT_GUARD_MS = 450;

/** A chain with everything in it: `codeOf` gives the drawing a link stands for (in a room it may still be on its way). */
export interface Shown {
  task: string;
  links: readonly Link[];
  nameOf: (seat: number) => string;
  codeOf: (link: Link) => string;
}

const calm = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function ShowPage({ chain, shown, band, onNext, dock }: { chain: Shown; shown: number; band: ComponentChildren; onNext?: () => void; /** In a room: the admin's button, or who leads. */ dock?: ComponentChildren }) {
  const { asked, drawing, said } = pageAt(chain.task, chain.links, shown);
  const page = (shown - 1) >> 1;
  const top = useRef<HTMLDivElement>(null);
  const low = useRef<HTMLDivElement>(null);
  /** Where the words below lay; on the next page they go up to become what was asked. */
  const lay = useRef<{ page: number; box: DOMRect | null }>({ page, box: null });
  useLayoutEffect(() => {
    const before = lay.current;
    const box = top.current?.getBoundingClientRect();
    if (page === before.page + 1 && before.box && box && !calm()) {
      const from = `translate(${before.box.left - box.left}px, ${before.box.top - box.top}px)`;
      top.current!.animate?.([{ transform: from }, { transform: 'none' }], { duration: 250, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' });
    }
    lay.current = { page, box: (said && low.current?.getBoundingClientRect()) || null };
  }, [page, !!said]);
  const [armAt, setArmAt] = useState(() => performance.now() + BEAT_GUARD_MS);
  useEffect(() => setArmAt(performance.now() + BEAT_GUARD_MS), [shown]);

  return (
    <div class="play tel tel--show">
      {band}
      <div class="tel-show__slip" ref={top}>
        <Slip text={asked.text} by={asked.by === null ? t('telephone.show.task') : chain.nameOf(asked.by)} />
      </div>
      <div class="tel__stage">
        <Sketch key={page} code={chain.codeOf(drawing)} by={chain.nameOf(drawing.by)} play />
      </div>
      <div class="tel-show__slip" ref={low} aria-live="polite">
        {said && <Slip key={page} class="is-new" text={said.text} by={chain.nameOf(said.by)} />}
      </div>
      <div class="dock">
        {onNext && (
          <GuardedButton armAt={armAt} class="btn btn--primary btn--block" onTap={onNext}>
            {t('telephone.show.next')}
          </GuardedButton>
        )}
        {dock}
      </div>
    </div>
  );
}

/** The first and the last words, large, and every drawing small beside them. */
export function ShowEnd({ chain, band, children }: { chain: Shown; band: ComponentChildren; /** The buttons. */ children: ComponentChildren }) {
  const [open, setOpen] = useState<Link | null>(null);
  const last = lastWords(chain.links);
  const drawings = drawingsOf(chain.links);
  const wordsFor = (l: Link): string => {
    const i = chain.links.indexOf(l);
    return i > 0 ? chain.links[i - 1]!.text : chain.task;
  };
  return (
    <div class="play tel tel--end">
      {band}
      <div class="tel-end">
        <section class="tel-end__side">
          <h2>{t('telephone.show.was')}</h2>
          <Slip text={chain.task} max={40} />
        </section>
        {last && (
          <section class="tel-end__side">
            <h2>{t('telephone.show.became')}</h2>
            <Slip text={last.text} max={40} />
          </section>
        )}
        {drawings.length ? (
          <div class={['tel-end__row', drawings.length > 3 && 'tel-end__row--many', drawings.length === 4 && 'tel-end__row--four'].filter(Boolean).join(' ')}>
            {drawings.map((l) => (
              <button type="button" key={l.by} class="tel-thumb" aria-label={t('telephone.show.enlarge', { name: chain.nameOf(l.by), words: wordsFor(l) })} onClick={() => setOpen(l)}>
                <Sketch code={chain.codeOf(l)} by={drawings.length > 2 ? undefined : chain.nameOf(l.by)} />
              </button>
            ))}
          </div>
        ) : (
          <p class="big">{t('telephone.show.nothing')}</p>
        )}
      </div>
      <div class="dock">{children}</div>
      <Sheet open={!!open} onClose={() => setOpen(null)} title={open ? wordsFor(open) : ''} footer={<Button kind="primary" block class="tel-large__done" onClick={() => setOpen(null)}>{t('telephone.setup.done')}</Button>}>
        {open && (
          <div class="tel-large">
            <Sketch code={chain.codeOf(open)} by={chain.nameOf(open.by)} />
          </div>
        )}
      </Sheet>
    </div>
  );
}
