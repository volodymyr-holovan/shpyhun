/**
 * The deal in a room: this phone's own card first, then how many have looked at theirs. The table goes on
 * by itself when everybody has; the admin can go on without somebody.
 */
import { useMemo, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { Button } from '../../ui/components';
import { GuardedButton, HANDOVER_GUARD_MS } from '../../ui/deal';
import { t } from '../../i18n';

export interface DealRoomProps {
  band: ComponentChildren;
  /** The own card; `onHidden` when it is covered again. */
  card: (h: { onShown: () => void; onHidden: () => void }) => ComponentChildren;
  /** This phone has a card in this round. */
  seated: boolean;
  /** The room knows that it was looked at. */
  ready: boolean;
  onReady: () => void;
  /** Another look, counted for everybody to see; without it there is none. */
  onAgain?: () => void;
  again: string;
  title: string;
  /** Who still looks. */
  waiting: readonly string[];
  note?: string;
  art: ComponentChildren;
  /** The admin goes on without the others. */
  onStart?: () => void;
  start: string;
}

export function DealRoom({ band, card, seated, ready, onReady, onAgain, again, title, waiting, note, art, onStart, start }: DealRoomProps) {
  // Covered on this phone: it does not wait for the room to hear of it.
  const [done, setDone] = useState(ready);
  const [more, setMore] = useState(false);
  const looking = seated && (!(done || ready) || more);
  const since = useMemo(() => performance.now(), [looking]);
  if (looking) {
    return (
      <div class="play deal deal--online">
        {band}
        {card({
          onShown: () => {
            if (more) onAgain?.();
          },
          onHidden: () => {
            if (!more) onReady();
            setDone(true);
            setMore(false);
          },
        })}
      </div>
    );
  }
  return (
    <div class="play">
      {band}
      <div class="online__body online__body--center">
        <h1 class="big">{title}</h1>
        {waiting.length > 0 && <p class="lead">{t('core.online.waitingFor', { names: waiting.join(', ') })}</p>}
        {note && <p class="note">{note}</p>}
      </div>
      {art}
      <div class="dock">
        {seated && onAgain && (
          <Button block onClick={() => setMore(true)}>
            {again}
          </Button>
        )}
        {onStart && (
          // Appears where «Сховати» was: a second tap there must not start without the others.
          <GuardedButton armAt={since + HANDOVER_GUARD_MS} class="btn btn--secondary btn--block" onTap={onStart}>
            {start}
          </GuardedButton>
        )}
      </div>
    </div>
  );
}
