/** Pieces shared by the online «Бункер» scenes: the scene props, the step button, the room's clock. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { GuardedButton, HANDOVER_GUARD_MS } from '../../../../core/ui/deal';
import { haptic, useClockSounds } from '../../../../core/ui/device';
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

export const AdminLeads = () => <p class="note online__wait">{t('bunker.online.adminLeads')}</p>;

/** A lost or refused tap is offered again after this long. */
const RETRY_MS = 5000;

/**
 * A button to the next scene. It sleeps for a moment after every scene change (a double tap must not
 * skip one), and once tapped it waits for the room to move on.
 */
export function StepButton({ v, label, run, kind = 'primary' }: { v: BunkerView; label: string; run: () => void; kind?: 'primary' | 'secondary' }) {
  const [sent, setSent] = useState(-1);
  const arrived = useRef({ step: v.step, at: performance.now() });
  if (arrived.current.step !== v.step) arrived.current = { step: v.step, at: performance.now() };
  useEffect(() => {
    if (sent < 0) return;
    const id = setTimeout(() => setSent(-1), RETRY_MS);
    return () => clearTimeout(id);
  }, [sent]);
  return (
    <GuardedButton
      armAt={sent === v.step ? null : arrived.current.at + HANDOVER_GUARD_MS}
      class={`btn btn--${kind} btn--block`}
      onTap={() => {
        setSent(v.step);
        haptic(8);
        run();
      }}
    >
      <span class="btn__label">{label}</span>
    </GuardedButton>
  );
}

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
