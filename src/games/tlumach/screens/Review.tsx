/**
 * After a turn (docs/concepts/11-tlumach.md §2.5, §2.6): the words everybody can correct, and the end.
 * Both are public. What can be tapped is guarded: it appears under a thumb that was just tapping.
 */
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { Button, FitText, IconButton, Sheet } from '../../../core/ui/components';
import { GuardedButton, HANDOVER_GUARD_MS } from '../../../core/ui/deal';
import { blip, haptic } from '../../../core/ui/device';
import { t, type TextKey } from '../../../core/i18n';
import { FreeArt } from '../drawings';
import { commit, inHat, lastTakers, NOBODY, teamNow, tied, turnTotal, unequal, winner, type Game, type Mark, type TurnWord } from '../logic/engine';
import { playAgain, reopenList, retryWords, wordsState } from '../state/store';
import { nameSize, Race, signed, useFontSize, type BandOf } from './parts';
import { FeedbackCorner } from '../../../core/ui/feedback';

const GUARD_MS = 700;

/** What a word is worth, as shown: «+1», «−1», «0» or «не встигли». */
function markText(g: Game, w: TurnWord): string {
  if (w.m === 'ok') return signed(1);
  if (w.m === 'skip') return signed(g.cfg.penalty ? -1 : 0);
  return w.late ? t('tlumach.review.late') : signed(0);
}

/** Back in the hat, and not said aloud yet: the other teams will play it, so the table does not read it here. */
const folded = (g: Game, w: TurnWord): boolean => g.hat !== null && w.m !== 'ok' && w.o !== 'ok';

/** A word as a slip of paper: guessed ones are paper, which says it; the rest carry their mark. A tap turns it over. */
function Slip({ m, word, mark, said, changed, folded, onTap }: { m: Mark; word: string; mark: string; said: boolean; changed: boolean; folded?: boolean; onTap?: (() => void) | null }) {
  const cls = `slip is-${m}${folded ? ' is-folded' : ''}`;
  const face = (
    <>
      <span class="slip__word">{word}</span>
      <span class={said ? 'slip__mark' : 'visually-hidden'} dir="auto">
        {mark}
      </span>
      {changed && <span class="slip__note">{t('tlumach.review.changed')}</span>}
    </>
  );
  return (
    <li>
      {onTap ? (
        <button type="button" class={cls} aria-label={t('tlumach.review.change', { word, mark })} onClick={onTap}>
          {face}
        </button>
      ) : (
        <div class={cls}>{face}</div>
      )}
    </li>
  );
}

/** The words of a turn in the order they were played. `guessed`: only those that count. */
export function Slips({ g, many, guessed, onWord, last }: { g: Game; many: boolean; guessed?: boolean; onWord?: ((i: number) => void) | null; last?: ComponentChildren }) {
  return (
    <ol class={many ? 'slips slips--many' : 'slips'}>
      {g.turn!.words.map((w, i) => {
        if (guessed && w.m !== 'ok') return null;
        const back = folded(g, w);
        return <Slip key={i} m={w.m} word={back ? t('tlumach.hat.back') : w.w} mark={markText(g, w)} said={w.m !== 'ok'} changed={w.o !== undefined} folded={back} onTap={onWord && (() => onWord(i))} />;
      })}
      {last}
    </ol>
  );
}

/** Three rising notes and three knocks: somebody has won. */
export function cheer(): void {
  for (const at of [0, 190, 380]) setTimeout(() => blip('yes'), at);
  haptic([60, 130, 60, 130, 320]);
}

export interface ReviewEdit {
  /** A tap on a word. */
  flip: (i: number) => boolean;
  /** Who guessed the last word. */
  last: (to: number) => boolean;
}

/** `edit` is null on a phone that only shows the list; `hint` says what can be done about a mistake. */
export function Review({ g, band, edit, hint, onNext, dock }: { g: Game; band: BandOf; edit: ReviewEdit | null; hint: string; onNext: () => boolean; dock?: ComponentChildren }) {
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
    if (onNext() && next.phase === 'end') cheer();
  };
  return (
    <div class="play tl-review">
      {band('')}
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
        <p class="note">{count ? hint : t('tlumach.review.empty')}</p>
        <Slips
          g={g}
          many={count > 7}
          onWord={edit && ((i) => live() && edit.flip(i) && haptic(8))}
          last={
            last && (
              <Slip
                m={lastTo === NOBODY ? 'none' : 'ok'}
                word={last.w}
                mark={lastMark}
                // The word went to a team by name; to the only one that could take it, it is a slip of paper like the rest.
                said={!alone || lastTo === NOBODY}
                changed={last.o !== undefined}
                onTap={
                  edit &&
                  (() => {
                    if (!live()) return;
                    if (!alone) setWho(true);
                    else if (edit.last(lastTo === NOBODY ? teamNow(g) : NOBODY)) haptic(8);
                  })
                }
              />
            )
          }
        />
      </div>
      <div class="dock">
        {dock ?? (
          <GuardedButton armAt={armAt} class="btn btn--primary btn--block" onTap={go}>
            <span class="btn__label">{next.phase === 'end' ? t('tlumach.review.result') : t('tlumach.review.next', { name: next.teams[teamNow(next)]! })}</span>
          </GuardedButton>
        )}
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
                edit?.last(i);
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
  return (
    <Finale
      g={g}
      band={
        <div class="band">
          <IconButton icon="back" label={t('tlumach.menu.toMenu')} class="band__start" onClick={onExit} />
          <FeedbackCorner game="tlumach" />
        </div>
      }
    >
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
    </Finale>
  );
}

/** Who has won, over the race that shows by how much; `children` is what can be done now. */
export function Finale({ g, band, mine, children }: { g: Game; band: ComponentChildren; /** In a room: the team of this phone. */ mine?: number; children: ComponentChildren }) {
  const win = winner(g);
  const size = useFontSize(nameSize);
  return (
    <div class={g.teams.length > 3 ? 'play tl-end is-many' : 'play tl-end'}>
      {band}
      <div class="tl-main">
        {win !== null && (
          <div class="tl-end__art">
            <FreeArt />
          </div>
        )}
        <div class="tl-end__say">
          {win === null ? (
            <h1 class="big">{t(tied(g) ? 'tlumach.end.tie' : 'tlumach.end.score')}</h1>
          ) : (
            <h1 class="tl-end__h">
              {t('tlumach.end.win')}{' '}
              <span class="tl-end__name">
                <FitText text={g.teams[win]!} max={size} min={34} />
              </span>
            </h1>
          )}
          {unequal(g) && <p class="lead">{t('tlumach.end.unequal')}</p>}
        </div>
        <Race g={g} won={win} mine={mine} />
      </div>
      <div class="dock">{children}</div>
    </div>
  );
}
