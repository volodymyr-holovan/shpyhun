/** The strip with the course of a bluffing game: its rounds, and under the whole list the points so far. */
import type { CourseOf } from '../ui/course';
import { table, type Bluff } from './logic';

export function bluffCourse(g: Pick<Bluff, 'no' | 'total'> & { phase: string }, /** What the table has seen: those of the round that is played only once its lines are open. */ points: readonly number[], names: readonly string[], labelOf: (round: number) => string, onFinish?: () => void): CourseOf {
  const played = g.no > 0 || g.phase === 'score';
  return {
    steps: Array.from({ length: g.total }, (_, k) => ({ label: labelOf(k) })),
    now: g.no,
    list: 'now',
    // An unfinished round would not count: its points are given at the end of it.
    onFinish: played ? onFinish : undefined,
    more: played && (
      <ol class="course__points">
        {table(points).map(([, seat]) => (
          <li key={seat}>
            <span>{names[seat]}</span>
            <b>{points[seat]}</b>
          </li>
        ))}
      </ol>
    ),
  };
}
