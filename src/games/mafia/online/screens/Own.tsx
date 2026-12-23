/** This phone's own card: its cover, a tap, the card, «Сховати». */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { noteParts, roleOfCode, type MafiaSlice, type MafiaView } from '../logic';
import { Button } from '../../../../core/ui/components';
import { GuardedButton, HANDOVER_GUARD_MS, PASS_AFTER_RELEASE_MS, PASS_MIN_VIEW_MS, RevealPad, useReveal } from '../../../../core/ui/deal';
import { t } from '../../../../core/i18n';
import { RoleCover, RoleFace } from '../../screens/game/Card';
import { Over } from '../../screens/game/Deal';
import { checkLine, knownLine, seatName } from './said';

/** A card or a night form just appeared: a tap meant for the last screen must not open it. */
export function useOwnReveal(): ReturnType<typeof useReveal> {
  const [since] = useState(() => performance.now());
  return useReveal({ persist: true, onShow: () => {}, disabledUntil: since + HANDOVER_GUARD_MS });
}

/** The button that hides arms after a look, and never under the finger that opened. */
export const hideArmsAt = (r: ReturnType<typeof useReveal>): number | null => (r.shownAt !== null && r.releasedAt !== null ? Math.max(r.shownAt + PASS_MIN_VIEW_MS, r.releasedAt + PASS_AFTER_RELEASE_MS) : null);

/**
 * On one's own phone nobody waits for it, so there is no pass button. «Сховати» is guarded like one, and
 * the card hides when the app loses focus or after a minute untouched. The checks so far are part of the
 * card: under the cover nothing says that this player has any.
 */
export function OwnCard({ v, slice, band, note, onHidden, onClose }: { v: MafiaView; slice: MafiaSlice; band?: ComponentChildren; note?: string; onHidden?: () => void; onClose?: () => void }) {
  const r = useOwnReveal();
  const wasShown = useRef(false);
  useEffect(() => {
    if (r.shown) wasShown.current = true;
    else if (wasShown.current) onHidden?.();
  }, [r.shown]);
  const me = seatName(v, slice.seat);
  return (
    <div class={`play deal deal--${r.shown ? 'open' : 'cover'}`}>
      {band ?? <div class="band" />}
      <div class="deal__stage">
        {r.shown ? (
          <div class="deal__card">
            <RoleFace who={me} role={roleOfCode(slice.role) ?? 'civilian'} known={knownLine(v, slice)}>
              {slice.notes.length > 0 && <Notes v={v} slice={slice} />}
            </RoleFace>
          </div>
        ) : (
          <RoleCover who={me} hint={note ?? t('mafia.online.card.hint')} lit={v.seats.map((s) => s.alive)} />
        )}
      </div>
      <div class="deal__controls">
        {r.shown ? (
          <GuardedButton armAt={hideArmsAt(r)} class="btn btn--primary btn--block" onTap={() => (r.hide(), onClose?.())}>
            {t('mafia.game.recheck.hide')}
          </GuardedButton>
        ) : (
          <>
            {onClose && (
              <Button block onClick={onClose}>
                {t('mafia.online.card.close')}
              </Button>
            )}
            <RevealPad pad={r.padProps} shown={false} pressing={r.pressing} word={t('mafia.game.deal.open')} />
          </>
        )}
      </div>
    </div>
  );
}

function Notes({ v, slice }: { v: MafiaView; slice: MafiaSlice }) {
  return (
    <section class="mo-notes">
      <h3>{t('mafia.online.card.notes')}</h3>
      <ul>
        {slice.notes.map((n, i) => {
          const x = noteParts(n);
          return (
            <li key={i} dir="auto">
              {checkLine(v, x.a, x.b, x.res)}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** «Моя роль», over the game, which goes on under it. */
export function MyRole({ v, slice, onClose }: { v: MafiaView; slice: MafiaSlice; onClose: () => void }) {
  return (
    <Over label={t('mafia.online.card.myRole')} onClose={onClose}>
      <OwnCard v={v} slice={slice} onClose={onClose} />
    </Over>
  );
}
