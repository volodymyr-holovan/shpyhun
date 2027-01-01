/** The pages from the reading to the points, the same in every bluffing game, on one phone and in a room but for the band and the dock. */
import type { ComponentChildren } from 'preact';
import { useRef, useState } from 'preact/hooks';
import { Button, IconButton } from '../ui/components';
import { GuardedButton, HANDOVER_GUARD_MS } from '../ui/deal';
import { haptic } from '../ui/device';
import { TableBand } from '../ui/turn';
import { t, tn } from '../i18n';
import { table, type Line } from './logic';
import './bluff.css';
import { FeedbackCorner } from '../ui/feedback';

/** The band, what one looks at, and the dock. */
export function Page({ band, children, dock }: { band: ComponentChildren; children: ComponentChildren; dock: ComponentChildren }) {
  return (
    <div class="play bl">
      {band}
      <div class="bl__page">{children}</div>
      <div class="dock">{dock}</div>
    </div>
  );
}

/** A page comes up under the finger that called it: its buttons wait a moment. */
export const useArmed = () => useState(() => performance.now() + HANDOVER_GUARD_MS)[0];

/** All lines under their numbers. `onPick`: one of them is chosen with a tap. */
export function Lines({ lines, picked = -1, own = -1, under, onPick }: { lines: readonly Line[]; picked?: number; /** One's own: it cannot be chosen. */ own?: number; /** Who points at it. */ under?: (i: number) => string; onPick?: (i: number) => void }) {
  return (
    <ol class={lines.length > 7 ? 'bl-lines bl-lines--many' : 'bl-lines'}>
      {lines.map((l, i) => {
        const note = i === own ? t('bluff.online.mine') : under?.(i);
        const face = (
          <>
            <span class="bl-line__no" aria-hidden="true">
              {i + 1}
            </span>
            <span class="bl-line__text" dir="auto">
              {l.text}
              {note && <small>{note}</small>}
            </span>
          </>
        );
        const cls = ['bl-line', i === picked && 'is-on', i === own && 'is-own'].filter(Boolean).join(' ');
        return (
          <li key={i}>
            {onPick ? (
              <button type="button" class={cls} disabled={i === own} aria-pressed={i === picked} aria-label={[t('bluff.vote.line', { n: i + 1, text: l.text }), note].filter(Boolean).join('. ')} onClick={() => onPick(i)}>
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

/* ─────────────────────────── Reading and voting on one phone ─────────────────────────── */

/** Two answers of one finger: the second one would be the next player's. */
export const TAP_GAP_MS = 350;

/** One list from the first reading to the last answer; only what is asked over it changes. */
export function TableVote({
  band,
  lines,
  voting,
  who,
  about,
  under,
  answers,
  onVote,
  onPick,
  onBack,
  onOpen,
}: {
  band: ComponentChildren;
  lines: readonly Line[];
  voting: boolean;
  /** The one who is asked; '' when all have answered. */
  who: string;
  /** The word or the fact it is about. */
  about: ComponentChildren;
  under: (i: number) => string;
  /** So many have answered. */
  answers: number;
  onVote: () => void;
  onPick: (i: number) => void;
  onBack: () => void;
  onOpen: () => void;
}) {
  const armAt = useArmed();
  const tapped = useRef(0);
  return (
    <Page
      band={band}
      dock={
        voting ? (
          <div class="pair bl-pair">
            <Button disabled={!answers} onClick={onBack}>
              {t('bluff.vote.back')}
            </Button>
            <Button kind="primary" disabled={!!who} onClick={onOpen}>
              {t('bluff.vote.open')}
            </Button>
          </div>
        ) : (
          <GuardedButton armAt={armAt} class="btn btn--primary btn--block" onTap={onVote}>
            {t('bluff.read.vote')}
          </GuardedButton>
        )
      }
    >
      <div class="bl-head">
        <h1 class="bl-title" aria-live="polite" dir="auto">
          {!voting ? t('bluff.read.title') : who ? t('bluff.vote.title', { name: who }) : t('bluff.vote.all')}
        </h1>
        {about}
      </div>
      <Lines
        lines={lines}
        under={voting ? under : undefined}
        onPick={
          voting && who
            ? (i) => {
                if (performance.now() - tapped.current < TAP_GAP_MS) return;
                tapped.current = performance.now();
                haptic(8);
                onPick(i);
              }
            : undefined
        }
      />
    </Page>
  );
}

/* ─────────────────────────── The opening ─────────────────────────── */

/** What a phone needs of one page of the opening: names instead of seats, and the page of the truth as the game tells it. */
export type Shown =
  | { at: 'line'; text: string; believed: string[]; told: boolean; whose: string }
  | { at: 'real'; truth: ComponentChildren; believed: string[] }
  | { at: 'rest'; lines: { text: string; whose: string }[] };

export const listed = (names: readonly string[]) => names.join(t('core.people.listJoin'));

export function OpenPage({ band, shown, lie, truth, dock }: { band: ComponentChildren; shown: Shown; /** The drawing over a lie, and over the truth. */ lie: ComponentChildren; truth: ComponentChildren; dock: ComponentChildren }) {
  if (shown.at === 'rest') {
    return (
      <Page band={band} dock={dock}>
        <h1 class="bl-title">{t('bluff.open.rest')}</h1>
        <ul class="bl-rest">
          {shown.lines.map((l) => (
            <li key={l.text}>
              <span dir="auto">{l.text}</span>
              <b dir="auto">{l.whose}</b>
            </li>
          ))}
        </ul>
      </Page>
    );
  }
  if (shown.at === 'real') {
    return (
      <Page band={band} dock={dock}>
        {truth}
        {shown.truth}
        <p class="bl-who">{shown.believed.length ? t('bluff.open.believed', { names: listed(shown.believed) }) : t('bluff.open.nobody')}</p>
      </Page>
    );
  }
  return (
    <Page band={band} dock={dock}>
      {lie}
      <p class="bl-says bl-says--slip" dir="auto">
        {shown.text}
      </p>
      <p class="bl-who">{t('bluff.open.believed', { names: listed(shown.believed) })}</p>
      {/* The row is there from the start: the name comes into it, and nothing moves. */}
      <p class={shown.told ? 'bl-by is-told' : 'bl-by'} aria-live="polite" dir="auto">
        {shown.told ? shown.whose : ''}
      </p>
    </Page>
  );
}

/** What the button under a page of the opening says. */
export const openLabel = (now: { at: string; told?: boolean }, last: boolean): string => (now.at === 'line' && !now.told ? t('bluff.open.whose') : last ? t('bluff.open.score') : t('bluff.open.next'));

/* ─────────────────────────── The points ─────────────────────────── */

/** The names of whoever has the most, or '' while nobody has anything. */
export function winners(points: readonly number[], nameOf: (seat: number) => string): string {
  const best = table(points).filter(([place]) => place === 1);
  if (!Math.max(...points)) return '';
  return best.length === 1 ? t('bluff.end.winner', { name: nameOf(best[0]![1]) }) : t('bluff.end.draw', { names: listed(best.map(([, s]) => nameOf(s))) });
}

/** A line for every player, from the most points down. */
export function ScorePage({ band, title, points, plus, nameOf, dock }: { band: ComponentChildren; title?: string; points: readonly number[]; plus: readonly number[]; nameOf: (seat: number) => string; dock: ComponentChildren }) {
  return (
    <Page band={band} dock={dock}>
      <h1 class="bl-title bl-title--big" dir="auto">
        {title || t('bluff.score.title')}
      </h1>
      <ol class="bl-table">
        {table(points).map(([place, s]) => (
          <li key={s} class={place === 1 && points[s] ? 'is-first' : undefined} aria-label={t('bluff.score.line', { name: nameOf(s), points: tn('bluff.points', points[s]!), plus: plus[s]! })}>
            <span class="bl-table__name" dir="auto">
              {nameOf(s)}
            </span>
            <span class="bl-table__plus">{plus[s] ? t('bluff.plus', { n: plus[s] }) : ''}</span>
            <b>{points[s]}</b>
          </li>
        ))}
      </ol>
    </Page>
  );
}

/** The last page on one phone. */
export function EndPage({ game, points, plus, nameOf, onHome, onPeople, onSetup, onAgain }: { game: string; points: readonly number[]; plus: readonly number[]; nameOf: (seat: number) => string; onHome: () => void; onPeople: () => void; onSetup: () => void; onAgain: () => void }) {
  const armAt = useArmed();
  return (
    <ScorePage
      title={winners(points, nameOf)}
      points={points}
      plus={plus}
      nameOf={nameOf}
      band={<TableBand start={<IconButton icon="back" label={t('core.deal.toHome')} class="band__start" onClick={onHome} />}>
          <FeedbackCorner game={game} />
        </TableBand>}
      dock={
        <>
          <div class="pair">
            <GuardedButton armAt={armAt} class="btn btn--secondary" onTap={onPeople}>
              {t('bluff.end.people')}
            </GuardedButton>
            <GuardedButton armAt={armAt} class="btn btn--secondary" onTap={onSetup}>
              {t('bluff.end.setup')}
            </GuardedButton>
          </div>
          <GuardedButton armAt={armAt} class="btn btn--primary btn--block" onTap={onAgain}>
            {t('bluff.end.again')}
          </GuardedButton>
        </>
      }
    />
  );
}
