/** Pieces shared by the online «Бункер» scenes: the scene props, the admin's step button, the timer line. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { Button } from '../../../../core/ui/components';
import { HANDOVER_GUARD_MS } from '../../../../core/ui/deal';
import { haptic } from '../../../../core/ui/device';
import { t } from '../../../../core/i18n';
import { roundsOf, type BunkerGame } from '../../logic/engine';
import type { TableState } from '../../screens/game/parts';
import type { BunkerView } from '../logic';
import type { BunkerOnline } from '../store';

export interface SceneProps {
  b: BunkerOnline;
  v: BunkerView;
  /** The public record (`v.game`). */
  g: BunkerGame;
  s: TableState;
  admin: boolean;
  /** The band with a phase line and this phone's seat. */
  band: (meta: string) => ComponentChildren;
  /** «Дошка» and «Моє досьє». */
  tools: ComponentChildren;
}

export const roundMeta = (g: BunkerGame) => t('bunker.round.title', { n: g.round, total: roundsOf(g) });

export const AdminLeads = () => <p class="note online__wait">{t('bunker.online.adminLeads')}</p>;

/** A lost or refused tap is offered again after this long. */
const RETRY_MS = 5000;

/**
 * A button to the next scene. Taps right after a scene change are ignored (a double tap must not
 * skip one), and once tapped it waits for the room to move on.
 */
export function StepButton({ v, label, run, kind = 'primary', children }: { v: BunkerView; label: string; run: () => void; kind?: 'primary' | 'secondary'; children?: ComponentChildren }) {
  const arrived = useRef(performance.now());
  const [sent, setSent] = useState(-1);
  useEffect(() => {
    arrived.current = performance.now();
  }, [v.step]);
  useEffect(() => {
    if (sent < 0) return;
    const id = setTimeout(() => setSent(-1), RETRY_MS);
    return () => clearTimeout(id);
  }, [sent]);
  return (
    <Button
      kind={kind}
      size="lg"
      block
      disabled={sent === v.step}
      onClick={() => {
        if (performance.now() - arrived.current < HANDOVER_GUARD_MS) return;
        setSent(v.step);
        haptic(8);
        run();
      }}
    >
      {label}
      {children}
    </Button>
  );
}

/** The room's timer as a draining line (the app never cuts anyone off). */
export function SpeechLine({ v }: { v: BunkerView }) {
  const tm = v.timer;
  const over = !!tm && tm.left <= 0;
  useEffect(() => {
    if (over) haptic([120, 80, 120]);
  }, [over]);
  if (!tm) return null;
  return (
    <div class={['bk-speech', over && 'is-over'].filter(Boolean).join(' ')} role="timer" aria-label={t('bunker.turn.timer')}>
      <i style={{ transform: `scaleX(${tm.total > 0 ? tm.left / tm.total : 0})` }} />
    </div>
  );
}
