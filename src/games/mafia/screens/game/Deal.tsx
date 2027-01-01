/** The secret deal, and later looks at one's own role: a full cover, a tap, the card, and one way out. */
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Button, IconButton } from '../../../../core/ui/components';
import { Course, roundOf } from '../../../../core/ui/course';
import { keyboardUser } from '../../../../core/ui/taps';
import { haptic } from '../../../../core/ui/device';
import { pushLayer } from '../../../../core/ui/nav';
import { GuardedButton, HANDOVER_GUARD_MS, PASS_AFTER_RELEASE_MS, PASS_MIN_VIEW_MS, PassButton, RevealPad, useReveal } from '../../../../core/ui/deal';
import { t } from '../../../../core/i18n';
import { alive, recordOpen, type MafiaGame } from '../../logic/engine';
import { takeOver } from '../../logic/story';
import { clearUndo, game, passCard, setGame } from '../../state/store';
import { unlockVoice } from '../../voice';
import { knownTo, RoleCover, RoleFace } from './Card';
import { gridClass, PickGrid } from './Picks';

const opened = (seat: number) => {
  const cur = game.value;
  if (cur) setGame(recordOpen(cur, seat));
};

const Face = ({ g, seat }: { g: MafiaGame; seat: number }) => <RoleFace who={g.players[seat]!.name} role={g.players[seat]!.role} known={knownTo(g, seat)} />;

/** The button that hides a card arms after a look at it, and never under the finger that opened it. */
const armAfter = (r: ReturnType<typeof useReveal>) => (r.shownAt !== null && r.releasedAt !== null ? Math.max(r.shownAt + PASS_MIN_VIEW_MS, r.releasedAt + PASS_AFTER_RELEASE_MS) : null);

export function Deal({ g, onMenu }: { g: MafiaGame; onMenu: () => void }) {
  const i = g.dealIdx;
  const n = g.players.length;
  const nextName = g.players[i + 1]?.name ?? '';
  const last = i === n - 1;
  // Keyed by player: this is the moment the phone reached this one.
  const [arrivedAt] = useState(() => performance.now());
  const r = useReveal({ persist: true, onShow: () => opened(i), disabledUntil: arrivedAt + HANDOVER_GUARD_MS });
  const seen = (g.opens[i] ?? 0) > 0;
  const cardRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!keyboardUser()) return;
    if (r.shown) cardRef.current?.focus({ preventScroll: true });
    else (document.querySelector('.deal__controls .reveal-pad') as HTMLElement | null)?.focus({ preventScroll: true });
  }, [r.shown]);

  const pass = () => {
    r.hide(); // synchronous: the class goes before the next frame
    haptic(8);
    if (g.voice && last) unlockVoice();
    passCard();
  };

  const toHost = g.host === 'host';
  const passButton = (
    <PassButton
      armAt={r.shown ? armAfter(r) : seen ? r.hiddenAt + HANDOVER_GUARD_MS : null}
      word={last ? t('mafia.game.deal.hideWord') : t('mafia.game.deal.passWord')}
      sub={last ? t(toHost ? 'mafia.game.deal.toHostSub' : 'mafia.game.deal.hideSub') : t('mafia.game.deal.passSub', { name: nextName })}
      aria={last ? t(toHost ? 'mafia.game.deal.toHostAria' : 'mafia.game.deal.hideAria') : t('mafia.game.deal.passAria', { name: nextName })}
      onPass={pass}
    />
  );
  const state = r.shown ? 'open' : seen ? 'seen' : 'cover';
  return (
    <div class={`play deal deal--${state}`}>
      <div class="band deal__top">
        <Course of={roundOf(g.players.map((p) => p.name), i)} said={t('mafia.game.deal.countLabel', { index: i + 1, total: n })} still={r.shown} />
        <IconButton
          icon="more"
          label={t('mafia.game.menu')}
          class="icon-btn--menu band__end"
          onClick={() => {
            r.hide();
            onMenu();
          }}
        />
      </div>
      <div class="deal__stage">
        {r.shown ? (
          <div class="deal__card" ref={cardRef} tabIndex={-1}>
            <Face g={g} seat={i} />
          </div>
        ) : (
          <RoleCover
            who={g.players[i]!.name}
            hint={seen ? t('mafia.game.deal.hintHidden') : i === 0 && g.seats ? t('mafia.game.deal.seatsHint') : t('mafia.game.deal.hintOthers')}
            lit={g.players.map((_, k) => k < i || (k === i && seen))}
          />
        )}
      </div>
      {/* One fixed-height zone in the thumb area for all three states: nothing moves when the card opens. */}
      <div class="deal__controls">
        {r.shown ? (
          passButton
        ) : seen ? (
          <>
            <RevealPad strip pad={r.padProps} shown={false} pressing={r.pressing} word={t('mafia.game.deal.again')} />
            {passButton}
          </>
        ) : (
          <RevealPad pad={r.padProps} shown={false} pressing={r.pressing} word={t('mafia.game.deal.open')} />
        )}
      </div>
    </div>
  );
}

/* ─────────────────────────── Private screens in the middle of a game ─────────────────────────── */

/** Lies over the whole game, which goes on under it (the day's clock does). Back closes it. */
export function Over({ label, onClose, children }: { label: string; onClose: () => void; children: ComponentChildren }) {
  const close = useRef(onClose);
  close.current = onClose;
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => pushLayer(() => (close.current(), true)), []);
  useEffect(() => ref.current?.focus({ preventScroll: true }), []);
  return (
    <div class="mg-over" role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} ref={ref}>
      {children}
    </div>
  );
}

function Who({ g, title, note, sel, blocked, onPick, onClose }: { g: MafiaGame; title: string; note?: string; sel?: readonly number[]; blocked?: (s: number) => boolean; onPick: (s: number) => void; onClose: () => void }) {
  return (
    <div class="play mg-who">
      <div class="band">
        <IconButton icon="back" label={t('core.common.back')} class="band__start" onClick={onClose} />
      </div>
      <div class="mg-body">
        <h1 class="big">{title}</h1>
        {note && <p class="note mg-pad">{note}</p>}
        <PickGrid g={g} sel={sel ?? []} blocked={blocked} label={title} onPick={onPick} />
      </div>
    </div>
  );
}

/** «Моя роль»: whose, then a cover that only they open; the count of looks is public. */
export function MyRole({ g, onClose }: { g: MafiaGame; onClose: () => void }) {
  const [who, setWho] = useState<number | null>(null);
  return (
    <Over label={t('mafia.game.more.myRole')} onClose={onClose}>
      {who === null ? <Who g={g} title={t('mafia.game.recheck.who')} note={t('mafia.game.recheck.note')} onPick={setWho} onClose={onClose} /> : <OneRole g={g} seat={who} onClose={onClose} />}
    </Over>
  );
}

function OneRole({ g, seat, onClose }: { g: MafiaGame; seat: number; onClose: () => void }) {
  const [arrivedAt] = useState(() => performance.now());
  const [looked, setLooked] = useState(false);
  const r = useReveal({
    persist: true,
    onShow: () => {
      if (!looked) opened(seat);
      setLooked(true);
    },
    disabledUntil: arrivedAt + HANDOVER_GUARD_MS,
  });
  const name = g.players[seat]!.name;
  return (
    <div class={`play deal deal--${r.shown ? 'open' : 'cover'}`}>
      <div class="band" />
      <div class="deal__stage">
        {r.shown ? (
          <div class="deal__card">
            <Face g={g} seat={seat} />
          </div>
        ) : (
          <RoleCover who={name} hint={looked ? t('mafia.game.deal.hintHidden') : t('mafia.game.recheck.hint', { name })} lit={g.players.map((p) => p.alive)} />
        )}
      </div>
      <div class="deal__controls">
        {r.shown ? (
          <GuardedButton armAt={armAfter(r)} class="pass" onTap={() => (r.hide(), onClose())}>
            <span class="pass__word">{t('mafia.game.recheck.hide')}</span>
          </GuardedButton>
        ) : (
          <>
            <Button block onClick={onClose}>
              {looked ? t('mafia.game.recheck.done') : t('mafia.game.recheck.cancel')}
            </Button>
            <RevealPad pad={r.padProps} shown={false} pressing={r.pressing} word={t('mafia.game.deal.open')} />
          </>
        )}
      </div>
    </div>
  );
}

/**
 * Somebody who is out leads from now on. Their cover first; the tap that opens it makes the phone the
 * host's notebook for good, and nothing before it can be undone.
 */
export function TakeOver({ g, onClose, onTaken }: { g: MafiaGame; onClose: () => void; onTaken: () => void }) {
  const out = g.players.flatMap((p, i) => (p.alive ? [] : [i]));
  const [who, setWho] = useState<number | null>(out.length === 1 ? out[0]! : null);
  const [since, setSince] = useState(() => performance.now());
  const name = who === null ? '' : g.players[who]!.name;
  const take = () => {
    const cur = game.value;
    if (!cur || who === null) return;
    clearUndo();
    setGame(takeOver(cur, who));
    onTaken();
  };
  return (
    <Over label={t('mafia.game.more.takeover')} onClose={onClose}>
      {who === null ? (
        <div class="play mg-who">
          <div class="band">
            <IconButton icon="back" label={t('core.common.back')} class="band__start" onClick={onClose} />
          </div>
          <div class="mg-body">
            <h1 class="big">{t('mafia.game.takeover.who')}</h1>
            <div class={gridClass(g, out.length)}>
              {out.map((s) => (
                <button key={s} type="button" class="pick" dir="auto" onClick={() => (setSince(performance.now()), setWho(s))}>
                  {g.players[s]!.name}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div class="play deal deal--cover">
          <div class="band" />
          <div class="deal__stage">
            <RoleCover who={name} hint={t('mafia.game.takeover.hint', { name })} lit={g.players.map((p) => p.alive)} />
          </div>
          <div class="deal__controls">
            <Button block onClick={onClose}>
              {t('mafia.game.takeover.cancel')}
            </Button>
            <GuardedButton key={who} armAt={since + HANDOVER_GUARD_MS} class="btn btn--primary btn--block" onTap={take}>
              {t('mafia.game.takeover.open')}
            </GuardedButton>
          </div>
        </div>
      )}
    </Over>
  );
}

export const canRecheck = (g: MafiaGame): boolean => alive(g).length > 0 && (g.phase === 'day' || g.phase === 'vote' || g.phase === 'morning');
