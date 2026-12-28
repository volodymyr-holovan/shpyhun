/**
 * This phone's own card in a room: a cover, then the card with «Сховати». There is nobody to pass the
 * phone to; the card still hides when the app loses focus or after a minute untouched.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { FitText } from '../../ui/components';
import { GuardedButton, PASS_AFTER_RELEASE_MS, PASS_MIN_VIEW_MS, RevealPad, useReveal } from '../../ui/deal';
import { primeAudio } from '../../ui/device';
import { pushLayer } from '../../ui/nav';
import { RoleCard, RoleCardCover, useSlab, type CardFace } from '../../ui/role-card';
import { t } from '../../i18n';

/** «Моя картка» over the table: «back» closes it first. */
export function useOwnLayer(): { open: boolean; show: () => void; close: () => void } {
  const [open, setOpen] = useState(false);
  // Read by the back button, which may come before the next render.
  const up = useRef(false);
  const close = () => {
    document.documentElement.classList.remove('role-open');
    up.current = false;
    setOpen(false);
  };
  useLayoutEffect(() => {
    if (!open) return;
    up.current = true;
    return pushLayer(() => {
      if (!up.current) return false;
      close();
      return true;
    });
  }, [open]);
  return { open, show: () => setOpen(true), close };
}

export interface OwnCardProps {
  who: string;
  face: CardFace;
  /** Everything that might have been dealt, and the word of whoever does not know it: they set the size of the type. */
  texts: readonly string[];
  odd: string;
  /** Names the deal: a new one is measured anew. */
  round: string;
  /** The picture on the back. */
  art: ComponentChildren;
  /** The longest line any card of this game may need. */
  room?: string;
  open: string;
  onShown?: () => void;
  onHidden?: () => void;
  /** More to do with the open card; `hide` covers it. */
  extra?: (hide: () => void) => ComponentChildren;
}

export function OwnCard({ who, face, texts, odd, round, art, room, open, onShown, onHidden, extra }: OwnCardProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [guardUntil] = useState(() => performance.now() + 300);
  const r = useReveal({
    persist: true,
    onShow: () => {
      primeAudio(); // iOS: this tap lets the clock sound later
      onShown?.();
    },
    disabledUntil: guardUntil,
  });
  const { spec, measure } = useSlab(texts, stageRef, round, odd);
  const wasShown = useRef(false);
  useEffect(() => {
    if (r.shown) wasShown.current = true;
    else if (wasShown.current) onHidden?.();
  }, [r.shown]);
  return (
    <>
      <div class="deal__stage" ref={stageRef}>
        {r.shown ? (
          <div class="deal__card">
            <RoleCard face={face} who={who} spec={spec} measure={measure} room={room} />
          </div>
        ) : (
          <RoleCardCover art={art} room={room}>
            <div class="cover__name">
              <FitText text={who} max={88} min={34} />
            </div>
            <p class="cover__hint">{t('core.deal.hintOthers')}</p>
          </RoleCardCover>
        )}
      </div>
      <div class="deal__controls">
        {r.shown ? (
          <>
            {extra?.(r.hide)}
            {/* Guarded like «Передати»: the tap that opened the card lands here on a touchscreen. */}
            <GuardedButton
              armAt={r.shownAt !== null && r.releasedAt !== null ? Math.max(r.shownAt + PASS_MIN_VIEW_MS, r.releasedAt + PASS_AFTER_RELEASE_MS) : null}
              class="btn btn--primary btn--block"
              onTap={() => r.hide()}
            >
              {t('core.online.hideCard')}
            </GuardedButton>
          </>
        ) : (
          <RevealPad pad={r.padProps} shown={false} pressing={r.pressing} word={open} />
        )}
      </div>
    </>
  );
}
