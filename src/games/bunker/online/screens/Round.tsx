/**
 * The online «Бункер» scenes around the dossiers: the briefing, this phone's own dossier, the round
 * start, the turns (private picker on the speaker's phone, public card everywhere), the discussion
 * and the word (docs/concepts/09-bunker.md §3.2).
 */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { Button } from '../../../../core/ui/components';
import { GuardedButton, HANDOVER_GUARD_MS, RevealPad, useReveal } from '../../../../core/ui/deal';
import { haptic } from '../../../../core/ui/device';
import { t } from '../../../../core/i18n';
import { exclusionsLeft, inCount, roundsOf, votedOut, type BunkerGame } from '../../logic/engine';
import { nextSpeaker } from '../../logic/rules';
import { armAfterOpen, Cover, PublicCardBody, TurnPicker, useKeyboardFocus, useOnHidden } from '../../screens/game/Secret';
import { BriefingBody, PagerPage, RoundBody, WordBody } from '../../screens/game/Table';
import { Confirm } from '../../screens/game/Vote';
import { clock, coverName, DossierRows, RecordCard, seatNo } from '../../screens/game/parts';
import type { BunkerView } from '../logic';
import { AdminLeads, roundMeta, SpeechLine, StepButton, type SceneProps } from './common';

/* ─────────────────────────── The own dossier ─────────────────────────── */

/** The public game with this phone's own dossier written in: only the secret surfaces get it. */
function useOwnGame(v: BunkerView): BunkerGame {
  return useMemo(() => ({ ...v.game!, d: v.game!.d.map((row, seat) => (seat === v.mySeat && v.mine ? v.mine : row)) }), [v.game, v.mySeat, v.mine?.join('|')]);
}

/**
 * This phone's dossier: the cover with «Показати», then the card with «Сховати». It starts covered
 * on every mount and hides on blur, pagehide, capture or after a minute (useReveal).
 */
export function OwnDossier({ v, band, lead, onHidden, onBack }: { v: BunkerView; band: ComponentChildren; lead?: string; onHidden: () => void; onBack?: () => void }) {
  const seat = v.mySeat;
  const g = useOwnGame(v);
  const [arrivedAt] = useState(() => performance.now());
  const r = useReveal({ persist: true, onShow: () => {}, disabledUntil: arrivedAt + HANDOVER_GUARD_MS });
  useOnHidden(r.shown, onHidden);
  const cardRef = useRef<HTMLDivElement>(null);
  useKeyboardFocus(r.shown, cardRef);
  return (
    <div class={`bk-secretflow bko-own bko-own--${r.shown ? 'open' : 'cover'}`}>
      {band}
      <div class="bk-stage">
        {r.shown ? (
          <div class="bk-secret" ref={cardRef} tabIndex={-1}>
            <RecordCard head={t('bunker.deal.card', { seat: seatNo(seat) })}>
              <DossierRows g={g} seat={seat} mode="private" />
            </RecordCard>
          </div>
        ) : (
          <Cover seat={seat} head={t('bunker.deal.onlyFor', { seat: seatNo(seat) })} lead={lead ?? t('bunker.round.mine')} hero={coverName({ game: g, names: v.names }, seat)} note={t('bunker.deal.note')} />
        )}
      </div>
      <div class="bk-controls">
        {r.shown ? (
          // Guarded like «Передати»: the tap that opened the dossier lands here on a touchscreen.
          <GuardedButton armAt={armAfterOpen(r)} class="pass bk-hidebtn" onTap={() => r.hide()}>
            <span class="pass__word">{t('bunker.recheck.hide')}</span>
          </GuardedButton>
        ) : (
          <>
            <RevealPad pad={r.padProps} shown={false} pressing={r.pressing} word={t('bunker.online.deal.show')} />
            {onBack && (
              <Button kind="ghost" block onClick={onBack}>
                {t('core.common.back')}
              </Button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/* ─────────────────────────── Briefing, deal, round start ─────────────────────────── */

export function Briefing({ p }: { p: SceneProps }) {
  return (
    <div class="bk-screen bk-briefing">
      {p.band(t('bunker.cats.catastrophe'))}
      <BriefingBody g={p.g} modules={p.v.settings?.modules ?? ''} />
      <div class="bk-dock">{p.admin ? <StepButton v={p.v} label={t('bunker.briefing.deal')} run={p.b.next} /> : <AdminLeads />}</div>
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
        band={p.band(t('bunker.online.deal.title'))}
        onHidden={() => {
          if (!me.ready && !seen) b.ready();
          setSeen(true);
          setAgain(false);
        }}
        onBack={again ? () => setAgain(false) : undefined}
      />
    );
  const left = v.seats.filter((x) => !x.ready && !(x.seat === v.mySeat && seen)).map((x) => coverName(s, x.seat));
  return (
    <div class="bk-screen bko-ready">
      {p.band(t('bunker.online.deal.title'))}
      <div class="bk-body">
        <p class="online-count">{t('bunker.online.deal.ready', { ready: v.seats.length - left.length, total: v.seats.length })}</p>
        {left.length > 0 && <p class="bk-lead">{t('bunker.online.deal.waiting', { names: left.join(', ') })}</p>}
      </div>
      <div class="bk-dock">
        {me && (
          <Button kind="ghost" icon="eye" block onClick={() => setAgain(true)}>
            {t('bunker.round.mine')}
          </Button>
        )}
        {p.admin && <StepButton v={v} label={t('bunker.online.deal.start')} run={b.next} />}
      </div>
    </div>
  );
}

export function RoundStart({ p }: { p: SceneProps }) {
  return (
    <div class="bk-screen bk-roundstart">
      {p.band(roundMeta(p.g))}
      <RoundBody s={p.s} />
      <div class="bk-dock">
        {p.tools}
        {p.admin ? <StepButton v={p.v} label={t('bunker.round.start')} run={p.b.next} /> : <AdminLeads />}
      </div>
    </div>
  );
}

/* ─────────────────────────── Turns ─────────────────────────── */

function usePage(g: BunkerGame, start: number): [number, (d: number) => void] {
  const [seat, setSeat] = useState(start);
  return [
    seat,
    (d) => {
      setSeat((x) => (x + d + g.n) % g.n);
      haptic(4);
    },
  ];
}

/** A reveal that got no answer is offered again after this long (the picker comes back covered). */
const REVEAL_RETRY_MS = 15_000;

/** The speaker picks in private on their own phone; everyone else sees the pager on them, then the card. */
export function Turn({ p }: { p: SceneProps }) {
  const { b, v, g, s } = p;
  const mine = g.turn === v.mySeat;
  const [page, move] = usePage(g, g.turn);
  const [sent, setSent] = useState(false);
  const [looked, setLooked] = useState(false);
  const [skipAsk, setSkipAsk] = useState(false);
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
        name={v.names[v.mySeat] ?? ''}
        hidden={(shown) => looked && !shown}
        hiddenNote={t('bunker.deal.note')}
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
      <div class="bk-screen bk-public">
        {p.band(roundMeta(g))}
        <SpeechLine v={v} />
        <div class="bk-stage bk-public__stage">
          <PublicCardBody s={s} />
        </div>
        <div class="bk-dock">
          {p.tools}
          {mine ? (
            <StepButton v={v} label={t('bunker.online.turn.done')} run={b.done} />
          ) : p.admin ? (
            <StepButton v={v} kind="secondary" label={next === null ? t('bunker.turn.toDiscussion') : t('bunker.turn.next', { who: coverName(s, next) })} run={b.next} />
          ) : (
            <p class="note online__wait">{t('bunker.online.turn.speaks', { who: coverName(s, g.turn) })}</p>
          )}
        </div>
      </div>
    );
  }
  return (
    <div class="bk-screen bk-pagerscreen">
      {p.band(roundMeta(g))}
      <PagerPage s={s} seat={page} move={move} />
      <div class="bk-dock">
        <p class="note online__wait" role="status">
          {sent ? t('bunker.online.turn.sending') : t('bunker.online.turn.picking', { who: coverName(s, g.turn) })}
        </p>
        {p.tools}
        {p.admin && !mine && (
          <Button kind="ghost" block onClick={() => setSkipAsk(true)}>
            {t('bunker.turn.skip')}
          </Button>
        )}
      </div>
      <Confirm
        open={skipAsk}
        title={t('bunker.turn.skipTitle')}
        body={t('bunker.turn.skipBody')}
        yes={t('bunker.turn.skipYes')}
        no={t('bunker.turn.skipNo')}
        onYes={b.skip}
        onClose={() => setSkipAsk(false)}
      />
    </div>
  );
}

/* ─────────────────────────── Discussion, the word, waiting ─────────────────────────── */

export function Discussion({ p }: { p: SceneProps }) {
  const { v, g, s } = p;
  const [page, move] = usePage(g, g.starter);
  const tm = v.timer;
  const over = !!tm && tm.left <= 0;
  useEffect(() => {
    if (over) haptic([200, 100, 200]);
  }, [over]);
  let meta = t('bunker.pager.title');
  if (over) meta = t('bunker.pager.timeUp');
  else if (tm) meta = tm.running ? t('bunker.online.timer.running', { time: clock(tm.left) }) : t('bunker.online.timer.paused', { time: clock(tm.left) });
  let label = t('bunker.pager.nextRound');
  if (exclusionsLeft(g) > 0) label = votedOut(g).length > 0 ? t('bunker.pager.word') : t('bunker.pager.vote');
  else if (g.round >= roundsOf(g) || inCount(g) <= g.places) label = t('bunker.pager.toFinale');
  return (
    <div class="bk-screen bk-pagerscreen">
      {p.band(meta)}
      <PagerPage s={s} seat={page} move={move} />
      <div class="bk-dock">
        {p.tools}
        {p.admin ? <StepButton v={v} label={label} run={p.b.next} /> : <AdminLeads />}
      </div>
    </div>
  );
}

export function Word({ p }: { p: SceneProps }) {
  return (
    <div class="bk-screen bk-word">
      {p.band(roundMeta(p.g))}
      <WordBody s={p.s} />
      <div class="bk-dock">
        {p.tools}
        {p.admin ? <StepButton v={p.v} label={t('bunker.word.vote')} run={p.b.next} /> : <AdminLeads />}
      </div>
    </div>
  );
}

/** A device that joined during a game: it plays in the next one. */
export function Waiting({ p, onBoard, onLeave }: { p: SceneProps; onBoard: () => void; onLeave: () => void }) {
  const started = p.g.round > 0;
  return (
    <div class="bk-screen bko-waiting">
      {p.band(started ? roundMeta(p.g) : t('bunker.online.deal.title'))}
      <div class="bk-body">
        <h2 class="bk-title">{t('bunker.online.waiting.title')}</h2>
        <p class="bk-lead">{t('bunker.online.waiting.body')}</p>
      </div>
      <div class="bk-dock">
        {started && (
          <Button kind="ghost" block onClick={onBoard}>
            {t('bunker.round.board')}
          </Button>
        )}
        <Button kind="secondary" size="lg" block onClick={onLeave}>
          {t('core.online.leave')}
        </Button>
      </div>
    </div>
  );
}
