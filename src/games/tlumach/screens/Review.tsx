/**
 * After a turn (docs/concepts/11-tlumach.md §2.5, §2.6): the words everybody can correct, and the end.
 * Both are public. What can be tapped is guarded: it appears under a thumb that was just tapping.
 */
import { useState } from 'preact/hooks';
import { Button, FitText, IconButton, Sheet } from '../../../core/ui/components';
import { GuardedButton, HANDOVER_GUARD_MS } from '../../../core/ui/deal';
import { blip, haptic } from '../../../core/ui/device';
import { t, type TextKey } from '../../../core/i18n';
import { FreeArt } from '../drawings';
import { commit, inHat, lastTakers, NOBODY, teamNow, tied, turnTotal, unequal, winner, type Game, type TurnWord } from '../logic/engine';
import { flipWord, giveLast, nextTurn, playAgain, reopenList, retryWords, wordsState } from '../state/store';
import { nameSize, Race, signed, useFontSize } from './parts';

const GUARD_MS = 700;

/** What a word is worth, as shown: «+1», «−1», «0» or «не встигли». */
function markText(g: Game, w: TurnWord): string {
  if (w.m === 'ok') return signed(1);
  if (w.m === 'skip') return signed(g.cfg.penalty ? -1 : 0);
  return w.late ? t('tlumach.review.late') : signed(0);
}

/** Back in the hat, and not said aloud yet: the other teams will play it, so the table does not read it here. */
const folded = (g: Game, w: TurnWord): boolean => g.hat !== null && w.m !== 'ok' && w.o !== 'ok';

/** Three rising notes and three knocks: somebody has won. */
function cheer(): void {
  for (const at of [0, 190, 380]) setTimeout(() => blip('yes'), at);
  haptic([60, 130, 60, 130, 320]);
}

export function Review({ g, onMenu }: { g: Game; onMenu: () => void }) {
  const [armAt, setArmAt] = useState(() => performance.now() + GUARD_MS);
  const [who, setWho] = useState(false);
  // The words lie where the thumb was just tapping, so they wait for it like the button does.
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
  // Only the team itself could take it: a tap turns it over like any other word, there is nobody to choose.
  const alone = g.cfg.lastWord === 'own';
  const lastMark = lastTo === NOBODY ? t(alone ? 'tlumach.review.late' : 'tlumach.review.nobody') : alone ? signed(1) : g.teams[lastTo]!;
  const count = turn.words.length + (last ? 1 : 0);
  const go = () => {
    if (nextTurn() && next.phase === 'end') cheer();
  };
  return (
    <div class="play tl-review">
      <div class="band">
        <span class="band__meta" />
        <IconButton icon="more" label={t('tlumach.menu.open')} class="band__end tl-band__end" onClick={onMenu} />
      </div>
      <header class="tl-review__head">
        <h1 class="tl-review__name">
          <FitText text={g.teams[teamNow(g)]!} max={56} min={24} />
        </h1>
        <p class="tl-review__total" aria-live="polite" aria-label={t('tlumach.review.total', { n: signed(total) })}>
          {signed(total)}
        </p>
      </header>
      <div class="tl-review__body">
        {g.hat && inHat(g).length === 0 && <p class="lead tl-review__hat">{t(`tlumach.hat.empty${g.hat.stage + 1}` as TextKey)}</p>}
        <p class="note">{t(count ? 'tlumach.review.hint' : 'tlumach.review.empty')}</p>
        <ol class={count > 7 ? 'slips slips--many' : 'slips'}>
          {turn.words.map((w, i) => {
            const mark = markText(g, w);
            const back = folded(g, w);
            return (
              <li key={i}>
                <button
                  type="button"
                  class={`slip is-${w.m}${back ? ' is-folded' : ''}`}
                  aria-label={t('tlumach.review.change', { word: back ? t('tlumach.hat.back') : w.w, mark })}
                  onClick={() => {
                    if (live() && flipWord(i)) haptic(8);
                  }}
                >
                  <span class="slip__word">{back ? t('tlumach.hat.back') : w.w}</span>
                  {/* A guessed word is a slip of paper, which says it; the rest carry their mark. */}
                  {w.m !== 'ok' && <span class="slip__mark">{mark}</span>}
                  {w.o !== undefined && <span class="slip__note">{t('tlumach.review.changed')}</span>}
                </button>
              </li>
            );
          })}
          {last && (
            <li>
              <button
                type="button"
                class={lastTo === NOBODY ? 'slip is-none' : 'slip is-ok'}
                aria-label={t('tlumach.review.change', { word: last.w, mark: lastMark })}
                onClick={() => {
                  if (!live()) return;
                  if (!alone) setWho(true);
                  else if (giveLast(lastTo === NOBODY ? teamNow(g) : NOBODY)) haptic(8);
                }}
              >
                <span class="slip__word">{last.w}</span>
                {(!alone || lastTo === NOBODY) && (
                  <span class="slip__mark" dir="auto">
                    {lastMark}
                  </span>
                )}
                {last.o !== undefined && <span class="slip__note">{t('tlumach.review.changed')}</span>}
              </button>
            </li>
          )}
        </ol>
      </div>
      <div class="dock">
        <GuardedButton armAt={armAt} class="btn btn--primary btn--block" onTap={go}>
          <span class="btn__label">{next.phase === 'end' ? t('tlumach.review.result') : t('tlumach.review.next', { name: next.teams[teamNow(next)]! })}</span>
        </GuardedButton>
      </div>
      <Sheet open={who} onClose={closeWho} title={t('tlumach.last.who')}>
        <div class="takers">
          {[...lastTakers(g), NOBODY].map((i) => (
            <button
              type="button"
              key={i}
              class={['taker', i === NOBODY && 'taker--none', i === lastTo && 'is-on'].filter(Boolean).join(' ')}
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

export function End({ g, onExit, onSetup }: { g: Game; onExit: () => void; onSetup: () => void }) {
  const [armAt] = useState(() => performance.now() + GUARD_MS);
  const win = winner(g);
  const size = useFontSize(nameSize);
  return (
    <div class={g.teams.length > 3 ? 'play tl-end is-many' : 'play tl-end'}>
      <div class="band">
        <IconButton icon="back" label={t('tlumach.menu.toMenu')} class="band__start" onClick={onExit} />
      </div>
      <div class="tl-main">
        {win === null ? (
          <h1 class="big">{t(tied(g) ? 'tlumach.end.tie' : 'tlumach.end.score')}</h1>
        ) : (
          <>
            <div class="tl-end__art">
              <FreeArt />
            </div>
            <h1 class="tl-end__h">
              {t('tlumach.end.win')}{' '}
              <span class="tl-end__name">
                <FitText text={g.teams[win]!} max={size} min={34} />
              </span>
            </h1>
          </>
        )}
        {unequal(g) && <p class="lead">{t('tlumach.end.unequal')}</p>}
        <Race g={g} won={win} />
      </div>
      <div class="dock">
        <div class="pair">
          {g.back && <Button onClick={reopenList}>{t('tlumach.end.list')}</Button>}
          <Button onClick={onSetup}>{t('tlumach.end.setup')}</Button>
        </div>
        {/* A new hat needs new words. */}
        {g.hat && wordsState.value === 'failed' ? (
          <>
            <p class="note">{t('tlumach.words.failed')}</p>
            <Button kind="primary" block onClick={retryWords}>
              {t('tlumach.words.retry')}
            </Button>
          </>
        ) : (
          <GuardedButton armAt={armAt} class="btn btn--primary btn--block" onTap={playAgain}>
            <span class="btn__label">{t('tlumach.end.again')}</span>
          </GuardedButton>
        )}
      </div>
    </div>
  );
}
