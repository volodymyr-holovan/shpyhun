/** The strip with the course of a game: whose turn each one was, for how many words the clue, and who goes on. */
import type { CourseOf } from '../../../core/ui/course';
import { mayFinish, other, type Round, type Side } from '../logic/game';
import { sided } from './Pages';

export function courseOf(g: Pick<Round, 'cards' | 'clues' | 'phase' | 'turn'>, onFinish?: () => void): CourseOf {
  const thinking = g.phase === 'key';
  const past = thinking ? g.clues : g.clues.slice(0, -1);
  const clue = thinking ? undefined : g.clues[g.clues.length - 1];
  const next = other(g.turn);
  const step = (side: Side, note?: number) => ({ label: sided('side', side), note: note === undefined ? undefined : String(note) });
  return {
    steps: [...past.map((c) => step(c.side, c.count)), step(g.turn, clue?.count), ...[next, g.turn, next].map((s) => step(s))],
    now: past.length,
    onFinish: mayFinish(g) ? onFinish : undefined,
  };
}
