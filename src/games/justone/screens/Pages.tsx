/** The pages of a word (docs/concepts/19-just-one.md §2), the same on one phone and in a room but for the band and the dock. */
import type { ComponentChildren } from 'preact';
import { FitText } from '../../../core/ui/components';
import { WritePage } from '../../../core/ui/turn';
import { cleanLine } from '../../../core/logic/text';
import { t, tn } from '../../../core/i18n';
import { Bridge, type Plank } from '../drawings';
import { HINT_MAX, type Hint, type Past } from '../logic/game';

/** What a writer has so far, without empty lines and without the same hint twice. */
export const cleanHints = (lines: readonly string[]): string[] => [...new Set(lines.map((l) => cleanLine(l, HINT_MAX)).filter(Boolean))];

export function planksOf(past: readonly Past[], total: number, over = false): Plank[] {
  return Array.from({ length: total }, (_, i) => (past[i] ? (past[i].fate === 'won' ? 'won' : 'lost') : i === past.length && !over ? 'now' : 'left'));
}
export function BridgeOf({ past, total, over }: { past: readonly Past[]; total: number; over?: boolean }) {
  const won = past.filter((p) => p.fate === 'won').length;
  return <Bridge planks={planksOf(past, total, over)} label={t('justone.end.bridge', { won, lost: past.length - won, left: total - past.length })} />;
}

const Word = ({ text, max = 84 }: { text: string; max?: number }) => (
  <div class="jo-word">
    <FitText text={text} max={max} min={28} />
  </div>
);

/** One writes: the word, a line or two. */
export function Writing({ band, word, n, lines, onLines, onSwap, action }: { band: ComponentChildren; word: string; n: number; lines: readonly string[]; onLines: (lines: string[]) => void; onSwap?: () => void; action: ComponentChildren }) {
  return (
    <WritePage band={band} lines={lines} n={n} max={HINT_MAX} ask={[t('justone.write.ask'), t('justone.write.askSecond')]} onLines={onLines} action={action}>
      <Word text={word} max={104} />
      {onSwap && (
        <button type="button" class="link jo-swap" onClick={onSwap}>
          {t('justone.write.swap')}
        </button>
      )}
    </WritePage>
  );
}

/** Slips of paper; a hint that is out has lost its paper. `onTap`: it goes out or comes back. */
export function Hints({ list, nameOf, onTap }: { list: readonly Hint[]; nameOf?: (seat: number) => string; onTap?: (i: number) => void }) {
  return (
    <ul class={['jo-hints', list.length > 5 && 'jo-hints--two', list.length > 8 && 'jo-hints--many'].filter(Boolean).join(' ')}>
      {list.map((h, i) => {
        const face = (
          <>
            <span class="jo-hint__text" dir="auto">
              {h.text}
            </span>
            {nameOf && (
              <span class="jo-hint__by" dir="auto">
                {nameOf(h.by)}
              </span>
            )}
          </>
        );
        const cls = h.out ? 'jo-hint is-out' : 'jo-hint';
        return (
          <li key={i}>
            {onTap ? (
              <button type="button" class={cls} aria-label={h.out ? t('justone.check.out', { text: h.text }) : h.text} aria-pressed={!h.out} onClick={() => onTap(i)}>
                {face}
              </button>
            ) : (
              <div class={cls}>{face}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Everybody but the guesser: what is alike is out already, and the rest is theirs. */
export function CheckPage({ band, word, hints, nameOf, onTap, dock }: { band: ComponentChildren; word: string; hints: readonly Hint[]; nameOf: (seat: number) => string; onTap: (i: number) => void; dock: ComponentChildren }) {
  return (
    <div class="play jo">
      {band}
      <div class="jo__page">
        <Word text={word} max={64} />
        <p class="jo__note">{t('justone.check.how')}</p>
        <Hints list={hints} nameOf={nameOf} onTap={onTap} />
      </div>
      <div class="dock">{dock}</div>
    </div>
  );
}

/** The one who guesses sees what is left, and how many went out. */
export function GuessPage({ band, title, hints, out, dock }: { band: ComponentChildren; title: string; hints: readonly Hint[]; out: number; dock: ComponentChildren }) {
  return (
    <div class="play jo">
      {band}
      <div class="jo__page">
        <h1 class="jo-title" dir="auto">
          {title}
        </h1>
        <Hints list={hints} />
        {out > 0 && <p class="jo__note">{hints.length ? tn('justone.guess.out', out) : t('justone.guess.nothing')}</p>}
      </div>
      <div class="dock">{dock}</div>
    </div>
  );
}

/** The word, and everything that was written to it. */
export function AnswerPage({ band, word, hints, nameOf, note, dock }: { band: ComponentChildren; word: string; hints: readonly Hint[]; nameOf: (seat: number) => string; note?: string; dock: ComponentChildren }) {
  return (
    <div class="play jo">
      {band}
      <div class="jo__page">
        <Word text={word} />
        {note && <p class="jo__note jo__note--strong">{note}</p>}
        <Hints list={hints} nameOf={nameOf} />
      </div>
      <div class="dock">{dock}</div>
    </div>
  );
}

/** «9 із 13», the bridge as it stands, and the words. */
export function EndPage({ band, past, total, children }: { band: ComponentChildren; past: readonly Past[]; total: number; children: ComponentChildren }) {
  return (
    <div class="play jo">
      {band}
      <div class="jo__page">
        <h1 class="jo-end">
          <span class="jo-end__what">{t('justone.end.title')}</span>{' '}
          <span class="jo-end__score">{t('justone.end.score', { won: past.filter((p) => p.fate === 'won').length, total })}</span>
        </h1>
        <BridgeOf past={past} total={total} over />
        <ul class="jo-words">
          {past.filter((p) => p.word).map((p) => (
            <li key={p.word} class={p.fate === 'won' ? 'jo-said' : 'jo-said is-lost'}>
              {p.word}
            </li>
          ))}
        </ul>
      </div>
      <div class="dock">{children}</div>
    </div>
  );
}
