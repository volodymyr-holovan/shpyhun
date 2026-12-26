/** The way to the next scene of a room, and what stands in its place on the other phones. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { GuardedButton, HANDOVER_GUARD_MS } from '../../ui/deal';
import { haptic } from '../../ui/device';
import { t } from '../../i18n';

export const AdminLeads = () => <p class="note online__wait">{t('core.online.adminLeads')}</p>;

/** A lost or refused tap is offered again after this long. */
const RETRY_MS = 5000;

/**
 * It sleeps for a moment after every change of the scene (a double tap must not skip one), and once
 * tapped it waits for the room to move on. `step` names the scene.
 */
export function StepButton({ step, label, run, kind = 'primary' }: { step: number | string; label: string; run: () => void; kind?: 'primary' | 'secondary' }) {
  const [sent, setSent] = useState<number | string | null>(null);
  const arrived = useRef({ step, at: performance.now() });
  if (arrived.current.step !== step) arrived.current = { step, at: performance.now() };
  useEffect(() => {
    if (sent === null) return;
    const id = setTimeout(() => setSent(null), RETRY_MS);
    return () => clearTimeout(id);
  }, [sent]);
  return (
    <GuardedButton
      armAt={sent === step ? null : arrived.current.at + HANDOVER_GUARD_MS}
      class={`btn btn--${kind} btn--block`}
      onTap={() => {
        setSent(step);
        haptic(8);
        run();
      }}
    >
      <span class="btn__label">{label}</span>
    </GuardedButton>
  );
}
