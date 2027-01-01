/** The strip with the course of a game: its rounds, who stayed outside in each, and the finale. */
import type { CourseOf } from '../../../../core/ui/course';
import { t } from '../../../../core/i18n';
import { finishNow, roundsOf } from '../../logic/engine';
import type { OfflineState } from '../../logic/offline';
import { actGame } from '../../state/store';
import { called } from './parts';

export function courseOf(s: OfflineState): CourseOf {
  const g = s.game;
  const total = roundsOf(g);
  const over = g.phase === 'finale';
  const lost = (r: number) => g.out.flatMap((o, seat) => (o?.r === r ? [called(s, seat)] : [])).join(', ') || undefined;
  return {
    steps: [
      ...Array.from({ length: total }, (_, k) => ({ label: k + 1 === g.round && !over ? t('bunker.round.title', { n: k + 1, total }) : String(k + 1), full: t('bunker.round.title', { n: k + 1, total }), note: lost(k + 1) })),
      { label: t('bunker.round.finale') },
    ],
    now: over ? total : g.round - 1,
    list: 'plain',
    onFinish: over ? undefined : () => actGame(finishNow),
    finishLabel: t('bunker.leave.finish'),
    finishNote: t('bunker.leave.finishBody'),
  };
}
