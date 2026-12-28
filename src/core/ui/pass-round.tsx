/**
 * The secret deal on one phone, whole (docs/concepts/05-deal-flow-v2.md): the cover with a player's
 * name, the card, «Передати», and the second look later on. A game gives the words and the pictures;
 * the guards, the focus and the fixed places are the same everywhere.
 */
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Button, FitText, IconButton, Sheet } from './components';
import { GuardedButton, HANDOVER_GUARD_MS, PASS_AFTER_RELEASE_MS, PASS_MIN_VIEW_MS, PassButton, RevealPad, useReveal } from './deal';
import { haptic } from './device';
import { RoleCard, RoleCardCover, useSlab, type CardFace } from './role-card';
import { keyboardUser } from './taps';
import { cleanLine } from '../logic/text';
import { NAME_MAX } from '../state/roster';
import { t } from '../i18n';

/** What a game calls its card: «роль», «картка». */
export interface DealWords {
  /** On the pad that opens it. */
  open: string;
  /** Seen and hidden again: what a second look means. */
  hidden: string;
  again: string;
  passAria: (name: string) => string;
  hideAria: string;
}

interface CardStock {
  /** The game's id: the size of the word is worked out once for all its cards. */
  round: string;
  /** Everything that might have been dealt, and the word of whoever does not know it. */
  texts: readonly string[];
  odd: string;
  room?: string;
  /** The picture on the back. */
  art?: ComponentChildren;
}

export interface PassRoundProps extends CardStock {
  players: readonly string[];
  /** Whose card it is. Mount one per player (`key`): that is the moment the phone reached them. */
  idx: number;
  /** This player has opened the card at least once (also across a reload). */
  seen: boolean;
  face: CardFace;
  words: DealWords;
  /** The drawing that counts the players, over the card. */
  count?: ComponentChildren;
  /** Seats without names: a player may write one before looking. */
  canName: boolean;
  onOpen: () => void;
  onPass: () => void;
  onName: (name: string) => void;
  onMenu: () => void;
}

export function PassRound({ players, idx: i, seen, face, words, count, canName, onOpen, onPass, onName, onMenu, ...stock }: PassRoundProps) {
  const name = players[i]!;
  const nextName = players[i + 1];
  const last = i === players.length - 1;
  const stageRef = useRef<HTMLDivElement>(null);
  const { spec, measure } = useSlab(stock.texts, stageRef, stock.round, stock.odd);
  const [guardUntil, setGuardUntil] = useState(() => performance.now() + HANDOVER_GUARD_MS);
  const [naming, setNaming] = useState(false);
  const r = useReveal({ persist: true, onShow: onOpen, disabledUntil: naming ? Infinity : guardUntil });
  // Keyboard / screen-reader users: the open button unmounts when the card opens; put focus on
  // the card, and on the new player's open button when the deal moves on.
  const cardRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!keyboardUser()) return;
    if (r.shown) cardRef.current?.focus({ preventScroll: true });
    else (document.querySelector('.deal__controls .reveal-pad') as HTMLElement | null)?.focus({ preventScroll: true });
  }, [r.shown]);
  // The ⋯ menu opens over the card: hide an open one first (the back button does the same).
  const menu = () => {
    r.hide();
    onMenu();
  };
  const pass = () => {
    r.hide(); // synchronous: the class goes before the next frame
    haptic(8);
    onPass();
  };
  const closeNaming = () => {
    setNaming(false);
    // The tap that closed the sheet must not open the card under it.
    setGuardUntil(performance.now() + HANDOVER_GUARD_MS);
  };

  let armAt: number | null = null;
  if (r.shown && r.shownAt !== null && r.releasedAt !== null) armAt = Math.max(r.shownAt + PASS_MIN_VIEW_MS, r.releasedAt + PASS_AFTER_RELEASE_MS);
  else if (!r.shown && seen) armAt = r.hiddenAt + HANDOVER_GUARD_MS;

  const passButton = (
    <PassButton
      armAt={armAt}
      word={last ? t('core.deal.hideWord') : t('core.deal.passWord')}
      sub={last ? t('core.deal.hideSub') : t('core.deal.passSub', { name: nextName ?? '' })}
      aria={last ? words.hideAria : words.passAria(nextName ?? '')}
      onPass={pass}
    />
  );

  return (
    <div class={`play deal deal--${r.shown ? 'open' : seen ? 'seen' : 'cover'}`}>
      <div class="band deal__top">
        <span class="band__meta deal__count" aria-label={t('core.deal.countLabel', { index: i + 1, total: players.length })}>
          {t('core.deal.count', { index: i + 1, total: players.length })}
        </span>
        <IconButton icon="more" label={t('core.deal.menu')} class="icon-btn--menu band__end" onClick={menu} />
      </div>

      {count}

      <div class="deal__stage" ref={stageRef}>
        {r.shown ? (
          <div class="deal__card" ref={cardRef} tabIndex={-1}>
            <RoleCard face={face} who={name} spec={spec} measure={measure} room={stock.room} />
          </div>
        ) : (
          <RoleCardCover art={stock.art} room={stock.room}>
            <div class="cover__name">
              <FitText text={name} max={88} min={34} />
            </div>
            <p class="cover__hint">{seen ? words.hidden : t('core.deal.hintOthers')}</p>
            {!seen && canName && (
              <button type="button" class="link cover__write" onClick={() => setNaming(true)}>
                {t('core.deal.writeName')}
              </button>
            )}
          </RoleCardCover>
        )}
      </div>

      {/* One fixed-height zone in the thumb area for all three states: nothing moves when the card opens. */}
      <div class="deal__controls">
        {r.shown ? (
          passButton
        ) : seen ? (
          <>
            <RevealPad strip pad={r.padProps} shown={false} pressing={r.pressing} word={words.again} />
            {passButton}
          </>
        ) : (
          <RevealPad pad={r.padProps} shown={false} pressing={r.pressing} word={words.open} />
        )}
      </div>

      <NameSheet
        open={naming}
        onClose={closeNaming}
        onSave={(text) => {
          const clean = cleanLine(text, NAME_MAX);
          if (clean) onName(clean);
          closeNaming();
        }}
      />
    </div>
  );
}

/** One field: who sits here. Opened from a cover before its secret. */
export function NameSheet({ open, onClose, onSave }: { open: boolean; onClose: () => void; onSave: (name: string) => void }) {
  const [text, setText] = useState('');
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('core.deal.nameTitle')}
      footer={
        <Button kind="primary" block disabled={!text.trim()} onClick={() => onSave(text)}>
          {t('core.deal.nameSave')}
        </Button>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) onSave(text);
        }}
      >
        <input
          class="field"
          value={text}
          maxLength={NAME_MAX}
          aria-label={t('core.deal.nameTitle')}
          autocomplete="off"
          autocapitalize="words"
          enterKeyHint="done"
          name="shp-seat-name"
          data-autofocus=""
          onInput={(e) => setText((e.currentTarget as HTMLInputElement).value)}
        />
      </form>
    </Sheet>
  );
}

/* ─────────────────────────── The second look ─────────────────────────── */

export interface RecheckProps extends CardStock {
  open: boolean;
  onClose: () => void;
  players: readonly string[];
  faceOf: (i: number) => CardFace;
  /** «Чия роль?» and, once somebody is chosen, «Моя роль». */
  title: string;
  mine: string;
  pad: string;
  /** Counted in public, once per look. */
  onCheck: (i: number) => void;
}

/** Whoever forgot their card picks their name and looks again. The game shows everybody that they did. */
export function RecheckSheet({ open, onClose, players, title, mine, ...view }: RecheckProps) {
  const [who, setWho] = useState<number | null>(null);
  const close = () => {
    setWho(null);
    onClose();
  };
  return (
    <Sheet open={open} onClose={close} title={who === null ? title : mine}>
      {who === null ? (
        <>
          <p class="muted">{t('core.deal.recheckNote')}</p>
          <div class="pick-grid">
            {players.map((p, idx) => (
              <button type="button" class="pick" key={p} onClick={() => setWho(idx)} dir="auto">
                {p}
              </button>
            ))}
          </div>
        </>
      ) : (
        <RecheckView {...view} who={players[who]!} idx={who} onDone={close} />
      )}
    </Sheet>
  );
}

function RecheckView({ who, idx, faceOf, pad, onCheck, onDone, ...stock }: Omit<RecheckProps, 'open' | 'onClose' | 'players' | 'title' | 'mine'> & { who: string; idx: number; onDone: () => void }) {
  const counted = useRef(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const { spec, measure } = useSlab(stock.texts, stageRef, stock.round, stock.odd);
  // Fixed at mount: a round with a clock re-renders four times a second, and a deadline
  // recomputed on each render would keep the button locked forever.
  const [guardUntil] = useState(() => performance.now() + 300);
  const r = useReveal({
    persist: true, // «Сховати» takes the pad's place, and a pad that leaves the page would hide the card
    onShow: () => {
      if (counted.current) return;
      counted.current = true;
      onCheck(idx);
    },
    disabledUntil: guardUntil,
  });
  const armAt = r.shownAt !== null && r.releasedAt !== null ? Math.max(r.shownAt + PASS_MIN_VIEW_MS, r.releasedAt + PASS_AFTER_RELEASE_MS) : null;
  return (
    <div class="recheck" data-stage="">
      <div class="recheck__stage deal__stage" ref={stageRef}>
        {r.shown ? (
          <RoleCard face={faceOf(idx)} who={who} spec={spec} measure={measure} room={stock.room} />
        ) : (
          <RoleCardCover art={stock.art} room={stock.room}>
            <div class="cover__name">
              <FitText text={who} max={80} min={30} />
            </div>
            <p class="cover__hint" dir="auto">
              {t('core.deal.recheckHint')}
            </p>
          </RoleCardCover>
        )}
      </div>
      {r.shown ? (
        <GuardedButton armAt={armAt} class="btn btn--primary btn--block" onTap={onDone}>
          {t('core.deal.hideWord')}
        </GuardedButton>
      ) : (
        <RevealPad pad={r.padProps} shown={false} pressing={r.pressing} word={pad} />
      )}
    </div>
  );
}

/** «Аня, Богдан ×3»: who looked at their card more than once, for everybody to see. */
export const auditList = (looks: readonly { name: string; count: number }[]): string =>
  looks.map((x) => t(x.count > 1 ? 'core.deal.auditItem' : 'core.deal.auditOnce', x)).join(t('core.deal.auditSeparator'));
