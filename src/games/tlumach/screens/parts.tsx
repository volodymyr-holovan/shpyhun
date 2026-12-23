/** Small pieces shared by the screens of «Тлумач». */
import type { ComponentChildren } from 'preact';
import { t } from '../../../core/i18n';
import { standings, teamNow, type Game } from '../logic/engine';

/** Signed points with a real minus: «+6», «−1», «0». */
export const signed = (n: number): string => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');

/** The dictionary entry that names the game: headword with its stress, part of speech, definition. */
export function Entry({ heading }: { heading?: boolean }) {
  const word = (
    <>
      тлум<span class="tl-acute">а</span>ч
    </>
  );
  return (
    <span class="tl-entry">
      {heading ? (
        <h1 class="tl-entry__word" aria-label={t('tlumach.title')}>
          {word}
        </h1>
      ) : (
        <span class="tl-entry__word">{word}</span>
      )}
      <span class="tl-entry__def">
        <i>{t('tlumach.entry.pos')}</i> {t('tlumach.entry.def')}
      </span>
    </span>
  );
}

export function Band({ children, end }: { children?: ComponentChildren; end?: ComponentChildren }) {
  return (
    <div class="tl-band">
      {children}
      {end}
    </div>
  );
}

/** The score set like a dictionary column: name, dotted leader, figure. */
export function Scores({ g, ranked, current }: { g: Game; ranked?: boolean; current?: boolean }) {
  const list = ranked ? standings(g) : g.teams.map((_, i) => i);
  const now = current ? teamNow(g) : -1;
  return (
    <ol class="tl-scores" aria-label={t('tlumach.ready.scores')}>
      {list.map((i) => (
        <li key={i} class={['tl-scores__row', i === now && 'is-now', current && !g.order.includes(i) && 'is-out'].filter(Boolean).join(' ')} aria-current={i === now ? 'true' : undefined}>
          <span class="tl-scores__name" dir="auto">
            {g.teams[i]}
          </span>
          <span class="tl-scores__dots" aria-hidden="true" />
          <span class="tl-scores__n">{g.scores[i]}</span>
        </li>
      ))}
    </ol>
  );
}
