/** The pages of a word (docs/concepts/21-balderdash.md §2), the same on one phone and in a room but for the band and the dock. */
import type { ComponentChildren } from 'preact';
import { FitText } from '../../../core/ui/components';
import { WritePage } from '../../../core/ui/turn';
import { t, tn } from '../../../core/i18n';
import { OneDuck, Raft } from '../drawings';
import { MEANING_MAX, table, type Line } from '../logic/game';

export const Word = ({ text, max = 104 }: { text: string; max?: number }) => (
  <div class="ba-word">
    <FitText text={text} max={max} min={28} />
  </div>
);

/** How many have written: a duck for each. */
export const RaftOf = ({ n, given }: { n: number; given: number }) => <Raft n={n} given={given} label={t('balderdash.online.ready', { n: given, total: n })} />;

/** The band, what one looks at, and the dock. */
export function Page({ band, children, dock }: { band: ComponentChildren; children: ComponentChildren; dock: ComponentChildren }) {
  return (
    <div class="play ba">
      {band}
      <div class="ba__page">{children}</div>
      <div class="dock">{dock}</div>
    </div>
  );
}

/** One makes up what the word means. */
export function Writing({ band, word, text, onText, under, action }: { band: ComponentChildren; word: string; text: string; onText: (text: string) => void; under?: ComponentChildren; action: ComponentChildren }) {
  return (
    <WritePage band={band} lines={[text]} max={MEANING_MAX} long ask={[t('balderdash.write.field')]} onLines={(l) => onText(l[0] ?? '')} action={action}>
      <Word text={word} />
      {under}
    </WritePage>
  );
}

/** All meanings under their numbers. `onPick`: one of them is chosen with a tap. */
export function Lines({ lines, picked = -1, own = -1, under, onPick }: { lines: readonly Line[]; picked?: number; /** One's own: it cannot be chosen. */ own?: number; /** Who points at it. */ under?: (i: number) => string; onPick?: (i: number) => void }) {
  return (
    <ol class={lines.length > 7 ? 'ba-lines ba-lines--many' : 'ba-lines'}>
      {lines.map((l, i) => {
        const note = i === own ? t('balderdash.online.mine') : under?.(i);
        const face = (
          <>
            <span class="ba-line__no" aria-hidden="true">
              {i + 1}
            </span>
            <span class="ba-line__text" dir="auto">
              {l.text}
              {note && <small>{note}</small>}
            </span>
          </>
        );
        const cls = ['ba-line', i === picked && 'is-on', i === own && 'is-own'].filter(Boolean).join(' ');
        return (
          <li key={i}>
            {onPick ? (
              <button type="button" class={cls} disabled={i === own} aria-pressed={i === picked} aria-label={[t('balderdash.vote.line', { n: i + 1, text: l.text }), note].filter(Boolean).join('. ')} onClick={() => onPick(i)}>
                {face}
              </button>
            ) : (
              <div class={cls}>{face}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/* ─────────────────────────── The opening ─────────────────────────── */

/** What a phone needs of one page of the opening: names instead of seats. */
export type Shown =
  | { at: 'line'; text: string; believed: string[]; told: boolean; by: string[]; of: string }
  | { at: 'real'; word: string; text: string; believed: string[] }
  | { at: 'rest'; lines: { text: string; by: string[]; of: string }[] };

const list = (names: readonly string[]) => names.join(t('core.people.listJoin'));
const whose = (l: { by: readonly string[]; of: string }) => (l.of ? t('balderdash.open.other', { word: l.of }) : t('balderdash.open.by', { names: list(l.by) }));

export function OpenPage({ band, shown, dock }: { band: ComponentChildren; shown: Shown; dock: ComponentChildren }) {
  if (shown.at === 'rest') {
    return (
      <Page band={band} dock={dock}>
        <h1 class="ba-title">{t('balderdash.open.rest')}</h1>
        <ul class="ba-rest">
          {shown.lines.map((l) => (
            <li key={l.text}>
              <span dir="auto">{l.text}</span>
              <b dir="auto">{whose(l)}</b>
            </li>
          ))}
        </ul>
      </Page>
    );
  }
  if (shown.at === 'real') {
    return (
      <Page band={band} dock={dock}>
        <OneDuck alive />
        <h1 class="ba-title">{t('balderdash.open.real')}</h1>
        <Word text={shown.word} max={72} />
        <p class="ba-means" dir="auto">
          {shown.text}
        </p>
        <p class="ba-who">{shown.believed.length ? t('balderdash.open.believed', { names: list(shown.believed) }) : t('balderdash.open.nobody')}</p>
      </Page>
    );
  }
  return (
    <Page band={band} dock={dock}>
      <OneDuck />
      <p class="ba-means ba-means--slip" dir="auto">
        {shown.text}
      </p>
      <p class="ba-who">{t('balderdash.open.believed', { names: list(shown.believed) })}</p>
      {/* The row is there from the start: the name comes into it, and nothing moves. */}
      <p class={shown.told ? 'ba-by is-told' : 'ba-by'} aria-live="polite" dir="auto">
        {shown.told ? whose(shown) : ''}
      </p>
    </Page>
  );
}

/** The names of whoever has the most, or '' while nobody has anything. */
export function winners(points: readonly number[], nameOf: (seat: number) => string): string {
  const best = table(points).filter(([place]) => place === 1);
  if (!Math.max(...points)) return '';
  return best.length === 1 ? t('balderdash.end.winner', { name: nameOf(best[0]![1]) }) : t('balderdash.end.draw', { names: list(best.map(([, s]) => nameOf(s))) });
}

/** A line for every player, from the most points down. */
export function ScorePage({ band, title, points, plus, nameOf, dock }: { band: ComponentChildren; title: string; points: readonly number[]; plus: readonly number[]; nameOf: (seat: number) => string; dock: ComponentChildren }) {
  return (
    <Page band={band} dock={dock}>
      <h1 class="ba-title ba-title--big" dir="auto">
        {title}
      </h1>
      <ol class="ba-table">
        {table(points).map(([place, s]) => (
          <li key={s} class={place === 1 && points[s] ? 'is-first' : undefined} aria-label={t('balderdash.score.line', { name: nameOf(s), points: tn('balderdash.points', points[s]!), plus: plus[s]! })}>
            <span class="ba-table__name" dir="auto">
              {nameOf(s)}
            </span>
            <span class="ba-table__plus">{plus[s] ? t('balderdash.plus', { n: plus[s] }) : ''}</span>
            <b>{points[s]}</b>
          </li>
        ))}
      </ol>
    </Page>
  );
}
