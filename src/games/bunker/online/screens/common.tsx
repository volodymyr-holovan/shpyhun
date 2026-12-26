/** Pieces shared by the online «Бункер» scenes: the scene props, the room's clock. */
import type { ComponentChildren } from 'preact';
import { useClockSounds } from '../../../../core/ui/device';
import { t } from '../../../../core/i18n';
import { roundsOf, type BunkerGame } from '../../logic/engine';
import { ClockFace, type TableState } from '../../screens/game/parts';
import type { BunkerView } from '../logic';
import type { BunkerOnline } from '../store';

export interface SceneProps {
  b: BunkerOnline;
  v: BunkerView;
  /** The public record (`v.game`). */
  g: BunkerGame;
  s: TableState;
  admin: boolean;
  /** The strip of sand: the round and this phone's seat, or the clock in their place. */
  band: (meta?: string, clock?: ComponentChildren) => ComponentChildren;
  /** «Що відкрито» and «Моє досьє». */
  tools: ComponentChildren;
}

export const roundMeta = (g: BunkerGame) => t('bunker.round.title', { n: g.round, total: roundsOf(g) });

/** The room's clock: every phone shows it, the admin holds it. Null when the room plays without one. */
export function roomClock(p: SceneProps, label: string): ComponentChildren {
  return p.v.timer ? <RoomClock p={p} label={label} /> : null;
}

function RoomClock({ p, label }: { p: SceneProps; label: string }) {
  const { b, admin } = p;
  const tm = p.v.timer;
  useClockSounds(tm?.left ?? 1, !!tm?.running);
  if (!tm) return null;
  return (
    <ClockFace
      left={tm.left}
      running={tm.running}
      label={label}
      onToggle={admin ? (tm.running ? b.pause : b.resume) : undefined}
      onMinute={admin && p.g.phase === 'discussion' ? b.minute : undefined}
    />
  );
}
