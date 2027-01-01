/** The strip with the course of a bluffing game: its rounds, and under the whole list the points so far. */
import type { CourseOf } from '../ui/course';
import { table, type Bluff } from './logic';

export function bluffCourse(g: Pick<Bluff, 'no' | 'total' | 'points'> & { phase: string }, names: readonly string[], labelOf: (round: number) => string, onFinish?: () => void): CourseOf {
  const played = g.no > 0 || g.phase === 'score';
  return {
    steps: Array.from({ length: g.total }, (_, k) => ({ label: labelOf(k) })),
    now: g.no,
    list: 'now',
    // An unfinished round would not count: its points are given at the end of it.
    onFinish: played ? onFinish : undefined,
    more: played && (
      <ol class="course__points">
        {table(g.points).map(([, seat]) => (
          <li key={seat}>
            <span>{names[seat]}</span>
            <b>{g.points[seat]}</b>
          </li>
        ))}
      </ol>
    ),
  };
}
