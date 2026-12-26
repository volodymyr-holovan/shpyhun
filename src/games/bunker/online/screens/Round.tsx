/**
 * The online «Бункер» scenes around the dossiers: the briefing, this phone's own dossier, the round
 * start, the turns (private picker on the speaker's phone, public card everywhere) and the discussion
 * (docs/concepts/09-bunker.md §3.2). The public parts are the offline ones.
 */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { Button } from '../../../../core/ui/components';
import { GuardedButton, HANDOVER_GUARD_MS, NextButton, RevealPad, useReveal } from '../../../../core/ui/deal';
import { haptic } from '../../../../core/ui/device';
import { t } from '../../../../core/i18n';
import { exclusionsLeft, inCount, roundsOf, type BunkerGame } from '../../logic/engine';
import { nextSpeaker } from '../../logic/rules';
import { armAfterOpen, Cover, OwnCards, PublicCardBody, TurnPicker, useKeyboardFocus, useOnHidden } from '../../screens/game/Secret';
import { BriefingBody, Pages, RoundBody } from '../../screens/game/Table';
import { called, listed } from '../../screens/game/parts';
import { Burrow } from '../../drawings';
import type { BunkerView } from '../logic';
import { AdminLeads, StepButton } from '../../../../core/screens/online/Step';
import { roomClock, roundMeta, type SceneProps } from './common';

/* ─────────────────────────── The own dossier ─────────────────────────── */

/** The public game with this phone's own dossier written in: only the secret surfaces get it. */
function useOwnGame(v: BunkerView): BunkerGame {
  return useMemo(() => ({ ...v.game!, d: v.game!.d.map((row, seat) => (seat === v.mySeat && v.mine ? v.mine : row)) }), [v.game, v.mySeat, v.mine?.join('|')]);
}

/**
 * This phone's dossier: the cover, then the card with «Сховати». It starts covered on every mount
 * and hides on blur, pagehide, capture or after a minute (useReveal).
 */
export function OwnDossier({ v, band, onHidden, onBack }: { v: BunkerView; band: ComponentChildren; onHidden: () => void; onBack?: () => void }) {
  const g = useOwnGame(v);
  const name = called({ game: g, names: v.names }, v.mySeat);
  const [arrivedAt] = useState(() => performance.now());
  const r = useReveal({ persist: true, onShow: () => {}, disabledUntil: arrivedAt + HANDOVER_GUARD_MS });
  useOnHidden(r.shown, onHidden);
  const cardRef = useRef<HTMLDivElement>(null);
  useKeyboardFocus(r.shown, cardRef);
  return (
    <div class={`play deal bk-recheck deal--${r.shown ? 'open' : 'cover'}`}>
      {band}
      <div class="deal__stage">
        {r.shown ? (
          <div class="deal__card" ref={cardRef} tabIndex={-1}>
            <OwnCards g={g} seat={v.mySeat} name={name} />
          </div>
        ) : (
          <Cover name={name} hint={t('bunker.online.deal.note')} />
        )}
      </div>
      <div class="deal__controls">
        {r.shown ? (
          // Guarded like «Передати»: the tap that opened the dossier lands here on a touchscreen.
          <GuardedButton armAt={armAfterOpen(r)} class="pass bk-hidebtn" onTap={() => r.hide()}>
            <span class="pass__word">{t('bunker.recheck.hide')}</span>
          </GuardedButton>
        ) : (
          <>
            {onBack && (
              <NextButton kind="secondary" onTap={onBack}>
                {t('core.common.back')}
              </NextButton>
            )}
            <RevealPad pad={r.padProps} shown={false} pressing={r.pressing} word={t('bunker.deal.open')} />
          </>
        )}
      </div>
    </div>
  );
}

/* ─────────────────────────── Briefing, deal, round start ─────────────────────────── */

export function Briefing({ p }: { p: SceneProps }) {
  return (
    <div class="play bk-top bk-briefing">
      {p.band(t('bunker.cats.catastrophe'))}
      <BriefingBody g={p.g} />
      <div class="dock">{p.admin ? <StepButton step={p.v.step} label={t('bunker.briefing.deal')} run={p.b.next} /> : <AdminLeads />}</div>
    </div>
  );
}

export function Deal({ p }: { p: SceneProps }) {
  const { b, v, s } = p;
  const me = v.seats[v.mySeat];
  // Between «Сховати» and the host's answer this phone counts as ready already.
  const [seen, setSeen] = useState(false);
  const [again, setAgain] = useState(false);
  if (me && (again || !(seen || me.ready)))
    return (
      <OwnDossier
        v={v}
        band={p.band()}
        onHidden={() => {
          if (!me.ready && !seen) b.ready();
          setSeen(true);
          setAgain(false);
        }}
        onBack={again ? () => setAgain(false) : undefined}
      />
    );
  const left = v.seats.filter((x) => !x.ready && !(x.seat === v.mySeat && seen)).map((x) => called(s, x.seat));
  const ready = v.seats.length - left.length;
  return (
    <div class="play bk-top bk-ready">
      {p.band()}
      <div class="bk-main">
        <div class="bk-sky bk-sand">
          <h1 class="big">{t('bunker.online.deal.ready', { ready, total: v.seats.length })}</h1>
        </div>
        <Burrow places={p.g.places} up={p.g.n} landed={ready} />
        <div class="bk-below">{left.length > 0 && <p class="bk-tell">{t('bunker.online.deal.waiting', { names: listed(left) })}</p>}</div>
      </div>
      <div class="dock">
        {/* It comes up where «Сховати» was. */}
        {me && (
          <NextButton kind="secondary" onTap={() => setAgain(true)}>
            {t('bunker.round.mine')}
          </NextButton>
        )}
        {/* Round 1 starts by itself when everybody has looked; this is for a phone that went quiet. */}
        {p.admin && <StepButton step={v.step} kind="secondary" label={t('bunker.online.deal.start')} run={b.next} />}
      </div>
    </div>
  );
}

export function RoundStart({ p }: { p: SceneProps }) {
  return (
    <div class="play bk-top bk-roundstart">
      {p.band(roundMeta(p.g))}
      <RoundBody s={p.s} />
      <div class="dock">
        {p.tools}
        {p.admin ? <StepButton step={p.v.step} label={t('bunker.round.start')} run={p.b.next} /> : <AdminLeads />}
      </div>
    </div>
  );
}

/* ─────────────────────────── Turns ─────────────────────────── */

/** A reveal that got no answer is offered again after this long (the picker comes back covered). */
const REVEAL_RETRY_MS = 15_000;

/** The speaker picks in private on their own phone; everyone else sees what is open so far, then the card. */
export function Turn({ p }: { p: SceneProps }) {
  const { b, v, g, s } = p;
  const mine = g.turn === v.mySeat;
  const [sent, setSent] = useState(false);
  const [looked, setLooked] = useState(false);
  const own = useOwnGame(v);
  useEffect(() => {
    if (mine) haptic([30, 60, 30]);
  }, []);
  useEffect(() => {
    if (!sent || v.spoken) return;
    const id = setTimeout(() => setSent(false), REVEAL_RETRY_MS);
    return () => clearTimeout(id);
  }, [sent, v.spoken]);

  if (mine && !v.spoken && !sent)
    return (
      <TurnPicker
        g={own}
        name={t('bunker.online.turn.yours')}
        hidden={(shown) => looked && !shown}
        hiddenHint={t('bunker.online.turn.hidden')}
        band={() => p.band(roundMeta(g))}
        onHide={() => setLooked(true)}
        onCommit={(cats) => {
          setSent(true);
          b.reveal(cats);
        }}
        onNothing={b.done}
      />
    );

  if (v.spoken) {
    const next = nextSpeaker(g.n, g.starter, g.turn, (x) => g.out[x] === null);
    return (
      <div class="play bk-public">
        {p.band(roundMeta(g), roomClock(p, t('bunker.clock.speech')))}
        <div class="bk-stage">
          <PublicCardBody s={s} />
        </div>
        <div class="dock">
          {p.tools}
          {mine ? (
            <StepButton step={v.step} label={t('bunker.online.turn.done')} run={b.done} />
          ) : (
            p.admin && <StepButton step={v.step} kind="secondary" label={next === null ? t('bunker.turn.toDiscussion') : t('bunker.turn.next', { who: called(s, next) })} run={b.next} />
          )}
        </div>
      </div>
    );
  }
  return (
    <div class="play bk-talk">
      {p.band(roundMeta(g))}
      <div class="bk-main">
        <p class="bk-status" role="status">
          {sent ? (
            t('bunker.online.turn.sending')
          ) : (
            <>
              <b dir="auto">{called(s, g.turn)}</b> {t('bunker.online.turn.picking')}
            </>
          )}
        </p>
        <Pages s={s} start={g.turn} />
      </div>
      <div class="dock">{p.tools}</div>
    </div>
  );
}

/* ─────────────────────────── Discussion, waiting ─────────────────────────── */

export function Discussion({ p }: { p: SceneProps }) {
  const { v, g, s } = p;
  let label = t('bunker.talk.nextRound');
  if (exclusionsLeft(g) > 0) label = t('bunker.talk.vote');
  else if (g.round >= roundsOf(g) || inCount(g) <= g.places) label = t('bunker.talk.toFinale');
  return (
    <div class="play bk-talk">
      {p.band(roundMeta(g), roomClock(p, t('bunker.clock.discussion')))}
      <Pages s={s} start={g.starter} />
      <div class="dock">
        {p.tools}
        {p.admin ? <StepButton step={v.step} label={label} run={p.b.next} /> : <AdminLeads />}
      </div>
    </div>
  );
}

/** A device that joined during a game: it plays in the next one. */
export function Waiting({ p, onBoard, onLeave }: { p: SceneProps; onBoard: () => void; onLeave: () => void }) {
  const started = p.g.round > 0;
  return (
    <div class="play">
      {p.band(started ? roundMeta(p.g) : '')}
      <div class="bk-name">
        <h1 class="big">{t('bunker.online.waiting.title')}</h1>
        <p class="lead">{t('bunker.online.waiting.body')}</p>
      </div>
      <div class="dock">
        {started && <Button onClick={onBoard}>{t('bunker.round.board')}</Button>}
        <Button onClick={onLeave}>{t('core.online.leave')}</Button>
      </div>
    </div>
  );
}
