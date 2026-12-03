/**
 * Module difficulty as three short bars (the redaction-bar motif): one filled = easy,
 * three = hard. Optionally followed by the word. Unrated modules show nothing.
 *
 * Class names: diff, diff__bars, diff__bar (is-on), diff__word
 */
import { t, type TextKey } from '../../../../core/i18n';
import type { Difficulty } from '../../logic/modules';

const WORD: Record<Difficulty, TextKey> = {
  1: 'spy.library.difficulty.easy',
  2: 'spy.library.difficulty.medium',
  3: 'spy.library.difficulty.hard',
};

export function difficultyWord(d: Difficulty): string {
  return t(WORD[d]);
}

export function DifficultyMark({ level, word = false }: { level?: Difficulty; word?: boolean }) {
  if (!level) return null;
  const text = difficultyWord(level);
  return (
    <span class={`diff diff--${level}`} role="img" aria-label={t('spy.library.difficulty.aria', { level: text })} title={text}>
      <span class="diff__bars" aria-hidden="true">
        {[1, 2, 3].map((i) => (
          <span key={i} class={i <= level ? 'diff__bar is-on' : 'diff__bar'} />
        ))}
      </span>
      {word && (
        <span class="diff__word" aria-hidden="true">
          {text}
        </span>
      )}
    </span>
  );
}
