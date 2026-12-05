/**
 * The game screen: the secret deal, the hand-off to the host, then the night / morning / day /
 * vote / end flow. Concept: docs/concepts/06-mafia.md (§11 resolutions).
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { Button, Dialog, FitText, IconButton, Screen, Sheet } from '../../../../core/ui/components';
import { haptic, useWakeLock } from '../../../../core/ui/device';
import { resetTo, route } from '../../../../core/ui/nav';
import { HANDOVER_GUARD_MS, PASS_AFTER_RELEASE_MS, PASS_MIN_VIEW_MS, PassButton, RevealPad, keyboardUser, useReveal } from '../../../../core/ui/deal';
import { t } from '../../../../core/i18n';
import { dealNext, dayNumber, recordOpen, startFirst, type MafiaGame } from '../../logic/engine';
import { commit, endGame, game, setGame, undo, undoStack, clearUndo } from '../../state/store';
import { artUrl } from '../../art';
import { MafiaCard, MafiaCover, Rechecks } from './MafiaCard';
import { Night, nightTitle } from './Night';
import { DayView, End, Morning, Vote } from './Day';
import { stopVoice, unlockVoice } from '../../voice';

/* ─────────────────────────── Shell ─────────────────────────── */

const leaveAsk = signal(false);

/** Installed at boot: the back gesture during a game asks first (the game stays resumable). */
export function mafiaBackGuard(): boolean {
  const g = game.value;
  if (route.value.name !== 'mafia/game' || !g || g.phase === 'end') return true;
  document.documentElement.classList.remove('role-open');
  window.dispatchEvent(new Event('blur'));
  leaveAsk.value = true;
  return false;
}

export function GameScreen() {
  const g = game.value;
  useWakeLock(!!g && g.phase !== 'end');
  useEffect(
    () => () => {
      leaveAsk.value = false;
      stopVoice();
    },
    [],
  );

  if (!g) {
    return (
      <Screen name="mafia-game" game="mafia" dark>
        <div class="mg-stage mg-stage--center">
          <p class="mg-lead">{t('mafia.game.ended')}</p>
          <Button kind="primary" size="lg" block onClick={() => resetTo({ name: 'mafia/home' })}>
            {t('mafia.game.toHome')}
          </Button>
        </div>
      </Screen>
    );
  }

  // Night screens in «Телефон» mode stay black and bare; the bar would only get in the way.
  const bar = g.phase !== 'deal' && !(g.phase === 'night' && g.host === 'phone');
  const canUndo = undoStack.value.length > 0 && g.phase !== 'deal' && !(g.phase === 'night' && g.host === 'phone');

  return (
    <Screen name="mafia-game" game="mafia" dark>
      {bar && (
        <div class="mg-bar">
          <span class="mg-bar__day">{g.phase === 'night' ? nightTitle(g) : t('mafia.game.day.title', { n: dayNumber(g) })}</span>
          {canUndo && (
            <IconButton icon="undo" label={t('mafia.game.undo')} class="mg-bar__btn" onClick={undo} />
          )}
          {g.host === 'host' && g.phase === 'night' && <TableButton g={g} />}
          <IconButton icon="more" label={t('mafia.game.menu')} class="mg-bar__btn icon-btn--menu" onClick={() => (leaveAsk.value = true)} />
        </div>
      )}
      {g.phase === 'deal' && <Deal g={g} key={`${g.id}-${g.dealIdx}`} />}
      {g.phase === 'handoff' && <Handoff g={g} />}
      {g.phase === 'night' && <Night g={g} />}
      {g.phase === 'morning' && <Morning g={g} />}
      {g.phase === 'day' && <DayView g={g} key={`${g.id}-day-${g.night}`} />}
      {g.phase === 'vote' && g.vote && <Vote g={g} />}
      {g.phase === 'end' && <End g={g} />}
      <Dialog
        open={leaveAsk.value}
        title={t('mafia.game.leave.title')}
        onClose={() => (leaveAsk.value = false)}
        actions={[
          { label: t('mafia.game.leave.continue'), kind: 'primary', onClick: () => (leaveAsk.value = false) },
          {
            label: t('mafia.game.leave.pause'),
            kind: 'secondary',
            onClick: () => {
              leaveAsk.value = false;
              resetTo({ name: 'mafia/home' });
            },
          },
          {
            label: t('mafia.game.leave.quit'),
            kind: 'ghost',
            onClick: () => {
              leaveAsk.value = false;
              endGame();
              resetTo({ name: 'mafia/home' });
            },
          },
        ]}
      >
        <p>{t('mafia.game.leave.text')}</p>
      </Dialog>
    </Screen>
  );
}

/* ─────────────────────────── The host's table (secret) ─────────────────────────── */

/** «Стіл»: every role, behind a hold; it closes on blur and after 15 s untouched (critique B3). */
function TableButton({ g }: { g: MafiaGame }) {
  const [open, setOpen] = useState(false);
  const [ask, setAsk] = useState(false);
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    let tm = setTimeout(close, 15_000);
    // «Untouched» means untouched: a tap in the sheet restarts the 15 s.
    const touch = () => {
      clearTimeout(tm);
      tm = setTimeout(close, 15_000);
    };
    window.addEventListener('pointerdown', touch, true);
    window.addEventListener('blur', close);
    document.addEventListener('visibilitychange', close);
    return () => {
      clearTimeout(tm);
      window.removeEventListener('pointerdown', touch, true);
      window.removeEventListener('blur', close);
      document.removeEventListener('visibilitychange', close);
    };
  }, [open]);
  return (
    <>
      <Button kind="ghost" onClick={() => setAsk(true)}>
        {t('mafia.game.table.open')}
      </Button>
      <Dialog
        open={ask}
        title={t('mafia.game.table.ask')}
        onClose={() => setAsk(false)}
        actions={[
          { label: t('mafia.game.table.cancel'), kind: 'secondary', onClick: () => setAsk(false) },
          {
            label: t('mafia.game.table.show'),
            kind: 'primary',
            onClick: () => {
              setAsk(false);
              setOpen(true);
            },
          },
        ]}
      />
      <Sheet open={open} title={t('mafia.game.table.title')} onClose={() => setOpen(false)}>
        <ul class="mg-table">
          {g.players.map((p, i) => (
            <li key={i} class={p.alive ? '' : 'is-out'}>
              {artUrl(p.role, true) && <img class="mg-table__art" src={artUrl(p.role, true)} alt="" />}
              <span class="mg-table__name">{p.name}</span>
              <span class="mg-table__role">
                {t(`mafia.roles.${p.role}.name`)}
                {g.lovers?.includes(i) ? ` · ${t('mafia.game.table.lover')}` : ''}
                {g.alibi === i ? ` · ${t('mafia.game.table.alibi')}` : ''}
              </span>
            </li>
          ))}
        </ul>
      </Sheet>
    </>
  );
}

/* ─────────────────────────── Deal ─────────────────────────── */

function Deal({ g }: { g: MafiaGame }) {
  const i = g.dealIdx;
  const n = g.players.length;
  const name = g.players[i]!.name;
  const nextName = g.players[i + 1]?.name;
  const last = i === n - 1;
  const [arrivedAt] = useState(() => performance.now());
  const r = useReveal({
    persist: true,
    onShow: () => {
      const cur = game.value;
      if (cur) setGame(recordOpen(cur, i));
    },
    disabledUntil: arrivedAt + HANDOVER_GUARD_MS,
  });
  const seen = (g.opens[i] ?? 0) > 0;
  const cardRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!keyboardUser()) return;
    if (r.shown) cardRef.current?.focus({ preventScroll: true });
    else (document.querySelector('.mg-deal__controls .reveal-pad') as HTMLElement | null)?.focus({ preventScroll: true });
  }, [r.shown]);

  const pass = () => {
    const cur = game.value;
    if (!cur) return;
    r.hide();
    haptic(8);
    clearUndo();
    setGame(dealNext(cur));
  };

  let armAt: number | null = null;
  if (r.shown && r.shownAt !== null && r.releasedAt !== null) armAt = Math.max(r.shownAt + PASS_MIN_VIEW_MS, r.releasedAt + PASS_AFTER_RELEASE_MS);
  else if (!r.shown && seen) armAt = r.hiddenAt + HANDOVER_GUARD_MS;

  const toHost = last && g.host === 'host';
  const passButton = (
    <PassButton
      armAt={armAt}
      word={last ? t('mafia.game.deal.hideWord') : t('mafia.game.deal.passWord')}
      sub={last ? (toHost ? t('mafia.game.deal.toHostSub') : t('mafia.game.deal.lastSub')) : t('mafia.game.deal.passSub', { name: nextName ?? '' })}
      aria={last ? t('mafia.game.deal.hideAria') : t('mafia.game.deal.passAria', { name: nextName ?? '' })}
      onPass={pass}
    />
  );
  const seats = g.seats;
  const state = r.shown ? 'open' : seen ? 'seen' : 'cover';
  return (
    <div class={`mg-deal mg-deal--${state}`}>
      <div class="mg-deal__top">
        <span class="mg-deal__count" aria-label={t('mafia.game.deal.countLabel', { index: i + 1, total: n })}>
          <b>{i + 1}</b>/{n}
        </span>
        <IconButton
          icon="more"
          label={t('mafia.game.menu')}
          class="icon-btn--menu"
          onClick={() => {
            r.hide();
            leaveAsk.value = true;
          }}
        />
      </div>
      <div class="mg-deal__stage">
        {r.shown ? (
          <div class="mg-deal__card" ref={cardRef} tabIndex={-1}>
            <MafiaCard g={g} seat={i} />
          </div>
        ) : (
          <MafiaCover>
            <p class="mcard__lead">{seen ? t('mafia.game.deal.leadHidden') : i === 0 ? t('mafia.game.deal.leadFirst') : t('mafia.game.deal.leadNext')}</p>
            <div class="mcard__holder">
              <FitText text={name} max={110} min={34} />
            </div>
            <p class="mcard__hint">{seen ? t('mafia.game.deal.hintHidden') : i === 0 && seats ? t('mafia.game.deal.seatsHint') : t('mafia.game.deal.hintOthers')}</p>
          </MafiaCover>
        )}
      </div>
      <div class="mg-deal__controls">
        {r.shown ? (
          passButton
        ) : seen ? (
          <>
            <RevealPad strip pad={r.padProps} shown={false} pressing={r.pressing} word={t('mafia.game.deal.again')} />
            {passButton}
          </>
        ) : (
          <RevealPad pad={r.padProps} shown={false} pressing={r.pressing} word={t('mafia.game.deal.hold')} label={t('mafia.game.deal.holdLabel')} />
        )}
      </div>
    </div>
  );
}

/* ─────────────────────────── Hand-off to the host ─────────────────────────── */

function Handoff({ g }: { g: MafiaGame }) {
  return (
    <div class="mg-stage mg-stage--center mg-handoff">
      <p class="mg-kicker">{t('mafia.game.handoff.kicker')}</p>
      <h2 class="mg-title">{t('mafia.game.handoff.title')}</h2>
      <p class="mg-lead">{t('mafia.game.handoff.lead')}</p>
      <Rechecks g={g} />
      <div class="mg-actions">
        <Button
          kind="primary"
          block
          onClick={() => {
            unlockVoice();
            const cur = game.value;
            if (cur) commit(startFirst(cur));
          }}
        >
          {t('mafia.game.handoff.start')}
        </Button>
      </div>
    </div>
  );
}
