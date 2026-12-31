/** What the shared pages (src/core/bluff/pages.tsx) say and show in «Брехалище», and the page on which a category is chosen. */
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { listed, Page, useArmed, type Shown } from '../../../core/bluff/pages';
import { toast } from '../../../core/ui/components';
import { GuardedButton } from '../../../core/ui/deal';
import { haptic } from '../../../core/ui/device';
import { WritePage } from '../../../core/ui/turn';
import { t, type TextKey } from '../../../core/i18n';
import { Pack } from '../drawings';
import { tooClose } from '../logic/close';
import { BLANK, drawFact, factsOf, type Fact } from '../logic/facts';
import { APP, believers, isReal, LIE_MAX, OFFER, offers, openingNow, type Line, type Round } from '../logic/game';
import { kit } from '../state/store';

/** A fact with its gap, or with what belongs there. */
export function FactText({ text, fill, small, tag: Tag = 'p' }: { text: string; fill?: string; small?: boolean; tag?: 'p' | 'h1' }) {
  const [before, after] = text.split(BLANK);
  const size = small ? 'fi-fact--small' : text.length > 105 ? 'fi-fact--long' : text.length > 70 ? 'fi-fact--middle' : '';
  return (
    <Tag class={`fi-fact ${size}`}>
      {before}
      {fill ? <b>{fill}</b> : <span class="fi-gap" role="img" aria-label={t('fibs.gap')} />}
      {after}
    </Tag>
  );
}

/** How many have written: a dog barks for each. */
export const PackOf = ({ n, given }: { n: number; given: number }) => <Pack n={n} given={given} label={t('bluff.online.ready', { n: given, total: n })} />;

/* ─────────────────────────── The category ─────────────────────────── */

const catName = (cat: string) => t(`fibs.cats.${cat}` as TextKey);

/** Six categories, then six others. The fact is fetched here, so the page is left only when there is one. */
export function PickPage({ band, title, g, onFact }: { band: ComponentChildren; title: string; g: Pick<Round, 'mix' | 'no' | 'cats'>; onFact: (fact: Fact) => void }) {
  const [page, setPage] = useState(0);
  const [taken, setTaken] = useState('');
  const armAt = useArmed();
  const all = offers(g);
  const from = (page * OFFER) % all.length;
  const shown = [...all, ...all].slice(from, from + OFFER);
  // The files of what is offered come before one of them is asked for.
  useEffect(() => {
    for (const cat of shown) factsOf(cat).catch(() => {});
  }, [page]);
  const take = async (cat: string) => {
    if (taken || performance.now() < armAt) return;
    haptic(8);
    setTaken(cat);
    try {
      onFact(await drawFact(cat, kit.deck));
    } catch {
      setTaken('');
      toast(t('fibs.pick.failed'));
    }
  };
  return (
    <Page
      band={band}
      dock={
        <GuardedButton armAt={taken ? null : armAt} class="btn btn--secondary btn--block" onTap={() => setPage(page + 1)}>
          {t('fibs.pick.other')}
        </GuardedButton>
      }
    >
      <h1 class="bl-title bl-title--big" dir="auto">
        {title}
      </h1>
      <ul class="fi-cats">
        {shown.map((cat) => (
          <li key={cat}>
            <button type="button" class={cat === taken ? 'fi-cat is-on' : 'fi-cat'} onClick={() => void take(cat)}>
              {catName(cat)}
            </button>
          </li>
        ))}
      </ul>
    </Page>
  );
}

/* ─────────────────────────── A lie ─────────────────────────── */

/** What was said too near the truth stays marked until it is changed. */
export function useLie(fact: Fact): { close: (text: string) => boolean; refuse: (text: string) => boolean } {
  const [refused, setRefused] = useState('');
  return {
    close: (text) => !!text && text === refused,
    refuse: (text) => {
      if (!tooClose(text, fact)) return false;
      haptic([20, 40, 20]);
      setRefused(text);
      return true;
    },
  };
}

export function Writing({ band, fact, text, close, onText, under, action }: { band: ComponentChildren; fact: Fact; text: string; close: boolean; onText: (text: string) => void; under?: ComponentChildren; action: ComponentChildren }) {
  return (
    <WritePage band={band} lines={[text]} max={LIE_MAX} rows={2} ask={[t('fibs.write.field')]} onLines={(l) => onText(l[0] ?? '')} note={close ? t('fibs.write.close') : ''} action={action}>
      <FactText text={fact.text} />
      {under}
    </WritePage>
  );
}

/* ─────────────────────────── The opening ─────────────────────────── */

/** A page of the opening with names instead of seats, on one phone and in a room. */
export function shownOf(g: Round, nameOf: (seat: number) => string): Shown {
  const o = openingNow(g);
  const whose = (l: Line) => (l.of === APP ? t('fibs.open.app') : t('bluff.open.by', { names: listed(l.by.map(nameOf)) }));
  if (o.at === 'rest') return { at: 'rest', lines: o.lines.map((i) => ({ text: g.lines[i]!.text, whose: whose(g.lines[i]!) })) };
  const l = g.lines[o.line]!;
  const believed = believers(g, o.line).map(nameOf);
  if (!isReal(g, o.line)) return { at: 'line', text: l.text, believed, told: o.at === 'line' && o.told, whose: whose(l) };
  return {
    at: 'real',
    believed,
    truth: (
      <>
        <h1 class="bl-title">{t('fibs.open.real')}</h1>
        <FactText text={g.fact!.text} fill={g.fact!.answer} />
      </>
    ),
  };
}
