/** What the shared pages (src/core/bluff/pages.tsx) say and show in «17%»: a word, and what it might mean. */
import type { ComponentChildren } from 'preact';
import { listed, type Shown } from '../../../core/bluff/pages';
import { FitText } from '../../../core/ui/components';
import { WritePage } from '../../../core/ui/turn';
import { t } from '../../../core/i18n';
import { Raft } from '../drawings';
import { believers, isReal, MEANING_MAX, openingNow, wordNow, type Line, type Round } from '../logic/game';

export const Word = ({ text, max = 104 }: { text: string; max?: number }) => (
  <div class="ba-word">
    <FitText text={text} max={max} min={28} />
  </div>
);

/** How many have written: a duck for each. */
export const RaftOf = ({ n, given }: { n: number; given: number }) => <Raft n={n} given={given} label={t('bluff.online.ready', { n: given, total: n })} />;

/** One makes up what the word means. */
export function Writing({ band, word, text, onText, under, action }: { band: ComponentChildren; word: string; text: string; onText: (text: string) => void; under?: ComponentChildren; action: ComponentChildren }) {
  return (
    <WritePage band={band} lines={[text]} max={MEANING_MAX} long ask={[t('balderdash.write.field')]} onLines={(l) => onText(l[0] ?? '')} action={action}>
      <Word text={word} />
      {under}
    </WritePage>
  );
}

/** A page of the opening with names instead of seats, on one phone and in a room. */
export function shownOf(g: Round, nameOf: (seat: number) => string): Shown {
  const o = openingNow(g);
  const whose = (l: Line) => (l.of ? t('balderdash.open.other', { word: l.of }) : t('bluff.open.by', { names: listed(l.by.map(nameOf)) }));
  if (o.at === 'rest') return { at: 'rest', lines: o.lines.map((i) => ({ text: g.lines[i]!.text, whose: whose(g.lines[i]!) })) };
  const l = g.lines[o.line]!;
  const believed = believers(g, o.line).map(nameOf);
  if (!isReal(g, o.line)) return { at: 'line', text: l.text, believed, told: o.at === 'line' && o.told, whose: whose(l) };
  return {
    at: 'real',
    believed,
    truth: (
      <>
        <h1 class="bl-title">{t('balderdash.open.real')}</h1>
        <Word text={wordNow(g).text} max={72} />
        <p class="bl-says" dir="auto">
          {l.text}
        </p>
      </>
    ),
  };
}
