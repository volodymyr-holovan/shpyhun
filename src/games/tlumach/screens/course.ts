/** The strip with the course of a game: whose turns there were and with how many points, whose it is, who goes on. */
import type { CourseOf } from '../../../core/ui/course';
import { teamNow, type Game } from '../logic/engine';

const AHEAD = 4;

export function courseOf(g: Game, onFinish?: () => void, finishNote?: string): CourseOf {
  const n = g.order.length;
  return {
    steps: [
      ...g.done.map(([team, points]) => ({ label: g.teams[team] ?? '', note: String(points) })),
      { label: g.teams[teamNow(g)] ?? '' },
      // After this circle the next one, in the same order; who plays an extra circle is not known yet.
      ...Array.from({ length: g.extra ? n - 1 - g.pos : Math.max(AHEAD, n) }, (_, k) => ({ label: g.teams[g.order[(g.pos + 1 + k) % n]!] ?? '' })),
    ],
    now: g.done.length,
    onFinish: g.done.length || g.phase === 'review' ? onFinish : undefined,
    finishNote,
  };
}
