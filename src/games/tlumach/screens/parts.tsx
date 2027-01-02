/** Small pieces shared by the screens of Alias. */
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useState } from 'preact/hooks';
import { t } from '../../../core/i18n';
import { Runner } from '../drawings';
import { raceLength, standings, teamNow, type Game } from '../logic/engine';

/** The top of a screen of the game around what it says there: the menu on one phone, the code of a room online. */
export type BandOf = (meta: string) => ComponentChildren;

/** Signed points with a real minus: «+6», «−1», «0». */
export const signed = (n: number): string => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');

/** The largest a team's name is set: a quarter of the width, unless the screen is low. */
export const nameSize = () => Math.round(Math.max(60, Math.min(150, window.innerHeight * 0.13, window.innerWidth * 0.25)));

/** A size that depends on the screen, measured again when the phone is turned. */
export function useFontSize(measure: () => number): number {
  const [size, setSize] = useState(measure);
  useLayoutEffect(() => {
    const on = () => setSize(measure());
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return size;
}

/**
 * The score as a race: a lane per team, the leader on top, the goal at the end (there is none with a hat). The team whose turn it is
 * (`next`) or that has won (`won`) runs in paper; the bird stands where the longest bar ends. The bars
 * grow from where they were before the last turn.
 */
export function Race({ g, next, won, mine }: { g: Game; next?: boolean; won?: number | null; /** In a room: the team of this phone. */ mine?: number }) {
  const [grown, setGrown] = useState(!g.back);
  useEffect(() => {
    if (grown) return;
    // Two frames: the old lengths have to be painted once before they can grow.
    let id = requestAnimationFrame(() => (id = requestAnimationFrame(() => setGrown(true))));
    return () => cancelAnimationFrame(id);
  }, []);
  const at = grown ? g.scores : g.back!.scores;
  const length = raceLength(g);
  const part = (i: number) => Math.min(1, at[i]! / length);
  const list = standings(g);
  const lit = won ?? (next ? teamNow(g) : null);
  return (
    <div class={['race', list.length > 3 && 'race--many', won != null && 'race--over', g.hat && 'race--open'].filter(Boolean).join(' ')} style={{ '--n': list.length, '--head': Math.max(...list.map(part)) }}>
      {/* At the end the bird sits over the winner's name instead (Review.tsx). */}
      {won == null && (
        <div class="race__run" aria-hidden="true">
          <Runner />
        </div>
      )}
      <ol class="race__lanes" aria-label={t('tlumach.ready.scores')}>
        {list.map((i) => {
          const name = g.teams[i]!;
          const out = !!next && !g.order.includes(i);
          return (
            <li key={i} class={['lane', i === lit && 'is-lit', out && 'is-out'].filter(Boolean).join(' ')} style={{ '--p': part(i) }} aria-current={next && i === lit ? 'true' : undefined}>
              <span class="lane__name" dir="auto">
                {name}
              </span>
              {i === mine && <span class="lane__me">{t('tlumach.online.mineMark')}</span>}
              <span class="lane__n">{g.scores[i]}</span>
              {/* The same words once more in the other colour, seen where the bar has reached them. */}
              <span class="lane__bar" aria-hidden="true">
                <span class="lane__over">
                  <span class="lane__name" data-text={name} dir="auto" />
                  {i === mine && <span class="lane__me" data-text={t('tlumach.online.mineMark')} />}
                  <span class="lane__n" data-text={g.scores[i]} />
                </span>
              </span>
            </li>
          );
        })}
      </ol>
      {!g.hat && (
        <p class="race__goal" aria-label={t('tlumach.ready.goal', { n: g.cfg.target })}>
          {g.cfg.target}
        </p>
      )}
    </div>
  );
}
