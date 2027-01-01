/** The strip with the course of a game: who guessed and how it went, who guesses now and who will. */
import type { CourseOf } from '../../../core/ui/course';
import { t } from '../../../core/i18n';
import type { Past } from '../logic/game';

export const courseOf = ({ past, total, guesser, names }: { past: readonly Past[]; total: number; guesser: number; names: readonly string[] }, onFinish?: () => void): CourseOf => ({
  steps: [
    ...past.map((p) => ({ label: p.fate === 'gone' ? '–' : names[p.who]!, full: p.fate === 'gone' ? t('justone.end.gone') : undefined, more: p.word || undefined, mark: p.fate === 'won' ? ('good' as const) : ('bad' as const) })),
    ...Array.from({ length: total - past.length }, (_, k) => ({ label: k ? names[(guesser + k) % names.length]! : t('justone.guess.title', { name: names[guesser]! }) })),
  ],
  now: past.length,
  onFinish: past.length ? onFinish : undefined,
});
