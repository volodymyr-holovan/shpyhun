/**
 * After a turn (docs/concepts/11-tlumach.md §2.5, §2.6): the list everybody can correct, and the end.
 * Both are public. Their primary buttons are guarded: they appear under a thumb that was just tapping.
 */
import { useState } from 'preact/hooks';
import { FitText, IconButton, Sheet } from '../../../core/ui/components';
import { GuardedButton, HANDOVER_GUARD_MS } from '../../../core/ui/deal';
import { haptic } from '../../../core/ui/device';
import { t, type TextKey } from '../../../core/i18n';
import { commit, lastTakers, NOBODY, teamNow, turnTotal, unequal, winner, type Game, type TurnWord } from '../logic/engine';
import { flipWord, giveLast, nextTurn, playAgain, reopenList } from '../state/store';
import { Scores, signed } from './parts';

const GUARD_MS = 700;

/** What a listed word is worth, as shown: «+1», «−1», «0» or «не встигли». */
function markText(g: Game, w: TurnWord): string {
  if (w.m === 'ok') return signed(1);
  if (w.m === 'skip') return signed(g.cfg.penalty ? -1 : 0);
  return w.late ? t('tlumach.review.late') : signed(0);
}

export function Review({ g, onMenu }: { g: Game; onMenu: () => void }) {
  const [armAt, setArmAt] = useState(() => performance.now() + GUARD_MS);
  const [who, setWho] = useState(false);
  // The lines lie where the thumb was just tapping, so they wait for it like the button does.
  const live = () => performance.now() >= armAt;
  const closeWho = () => {
    setArmAt(performance.now() + HANDOVER_GUARD_MS);
    setWho(false);
  };
  const turn = g.turn!;
  const total = turnTotal(g);
  const next = commit(g);
  const last = turn.last;
  const lastTo = last?.to ?? NOBODY;
  const nothing = turn.words.length === 0 && !last;
  return (
    <div class="tl-screen tl-review">
      <div class="tl-band">
        <span class="tl-band__meta">{nothing ? '' : t('tlumach.review.hint')}</span>
        <IconButton icon="more" label={t('tlumach.menu.open')} class="tl-band__end" onClick={onMenu} />
      </div>
      <header class="tl-review__head">
        <h1 class="tl-review__name">
          <FitText text={g.teams[teamNow(g)]!} max={52} min={26} />
        </h1>
        <p class="tl-review__total" aria-live="polite" aria-label={t('tlumach.review.total', { n: signed(total) })}>
          {signed(total)}
        </p>
      </header>
      {nothing ? (
        <p class="tl-note tl-review__empty">{t('tlumach.review.empty')}</p>
      ) : (
        <ol class="tl-list">
          {turn.words.map((w, i) => (
            <li key={i}>
              <button
                type="button"
                class={`tl-list__row is-${w.m}`}
                aria-label={t('tlumach.review.change', { word: w.w, mark: markText(g, w) })}
                onClick={() => {
                  if (live() && flipWord(i)) haptic(8);
                }}
              >
                <span class="tl-list__word">{w.w}</span>
                {w.o !== undefined && <span class="tl-list__note">{t('tlumach.review.changed')}</span>}
                <span class="tl-list__mark">{markText(g, w)}</span>
              </button>
            </li>
          ))}
          {last && (
            <li>
              <button
                type="button"
                class={lastTo === NOBODY ? 'tl-list__row is-none' : 'tl-list__row is-ok'}
                aria-label={t('tlumach.review.change', { word: last.w, mark: lastTo === NOBODY ? t('tlumach.review.nobody') : g.teams[lastTo]! })}
                onClick={() => {
                  if (live()) setWho(true);
                }}
              >
                <span class="tl-list__word">{last.w}</span>
                <span class="tl-list__note">
                  {last.o !== undefined && <>{t('tlumach.review.changed')} · </>}
                  {lastTo === NOBODY || lastTo === teamNow(g) ? t('tlumach.review.lastWord') : <span dir="auto">{g.teams[lastTo]}</span>}
                </span>
                <span class="tl-list__mark">{lastTo === NOBODY ? signed(0) : signed(1)}</span>
              </button>
            </li>
          )}
        </ol>
      )}
      <div class="tl-dock">
        <GuardedButton armAt={armAt} class="btn btn--primary btn--lg btn--block" onTap={nextTurn}>
          <span class="btn__label">{next.phase === 'end' ? t('tlumach.review.result') : t('tlumach.review.next', { name: next.teams[teamNow(next)]! })}</span>
        </GuardedButton>
      </div>
      <Sheet open={who} onClose={closeWho} title={t('tlumach.last.who')}>
        <div class="tl-takers tl-takers--sheet">
          {[...lastTakers(g), NOBODY].map((i) => (
            <button
              type="button"
              key={i}
              class={['tl-taker', i === NOBODY && 'tl-taker--none', i === lastTo && 'is-own'].filter(Boolean).join(' ')}
              aria-pressed={i === lastTo}
              onClick={() => {
                giveLast(i);
                closeWho();
              }}
            >
              <span dir="auto">{i === NOBODY ? t('tlumach.last.nobody') : g.teams[i]}</span>
            </button>
          ))}
        </div>
      </Sheet>
    </div>
  );
}

export function End({ g, onExit }: { g: Game; onExit: () => void }) {
  const [armAt] = useState(() => performance.now() + GUARD_MS);
  const win = winner(g);
  const title: TextKey = win === null ? 'tlumach.end.score' : 'tlumach.end.win';
  return (
    <div class="tl-screen tl-end">
      <div class="tl-band" />
      <div class="tl-end__body">
        <div>
          {win === null ? (
            <h1 class="tl-big">{t(title)}</h1>
          ) : (
            <>
              <p class="tl-label">{t(title)}</p>
              <h1 class="tl-ready__name">
                <FitText text={g.teams[win]!} max={96} min={34} />
              </h1>
            </>
          )}
          {unequal(g) && <p class="tl-note">{t('tlumach.end.unequal')}</p>}
        </div>
        <Scores g={g} ranked />
      </div>
      <div class="tl-dock">
        <div class="tl-dock__pair">
          <button type="button" class="tl-link tl-link--center" onClick={onExit}>
            {t('tlumach.menu.exit')}
          </button>
          {g.back && (
            <button type="button" class="tl-link tl-link--center" onClick={reopenList}>
              {t('tlumach.end.list')}
            </button>
          )}
        </div>
        <GuardedButton armAt={armAt} class="btn btn--primary btn--lg btn--block" onTap={playAgain}>
          <span class="btn__label">{t('tlumach.end.again')}</span>
        </GuardedButton>
      </div>
    </div>
  );
}
