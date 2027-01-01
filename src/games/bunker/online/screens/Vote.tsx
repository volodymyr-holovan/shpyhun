/**
 * The online «Бункер» vote: the ballot on every phone, the counts, ties with a word each and the lot,
 * the exclusion that can be taken back until the dossier opens, and the shared finale
 * (docs/concepts/09-bunker.md §3.2, docs/concepts/12-redesign.md §7.4).
 */
import { useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { Dialog, toast } from '../../../../core/ui/components';
import { HANDOVER_GUARD_MS, NextButton } from '../../../../core/ui/deal';
import { haptic } from '../../../../core/ui/device';
import { t } from '../../../../core/i18n';
import { exclusionsLeft, finaleScene, leader, NOBODY, voters, zeroBallots } from '../../logic/engine';
import { BigName, OutDossier, afterOut, candClass, TiedList } from '../../screens/game/Vote';
import { FinaleBody, finaleDone, finaleMeta, finaleNextLabel } from '../../screens/game/Finale';
import { called, listed, who } from '../../screens/game/parts';
import { SeatLabel } from '../../screens/game/Table';
import { ONLINE_MAX, ONLINE_MIN } from '../logic';
import { AdminLeads, StepButton } from '../../../../core/screens/online/Step';
import { roomClock, roundMeta, type SceneProps } from './common';

/* ─────────────────────────── The ballot ─────────────────────────── */

export function Ballot({ p }: { p: SceneProps }) {
  const { b, v, g, s } = p;
  const vote = v.vote!;
  // Marked at once; the host confirms a moment later.
  const [pick, setPick] = useState<number | null>(null);
  const [ask, setAsk] = useState(false);
  const mine = pick ?? vote.mine;
  const cand = g.vote!.cand;
  const can = voters(g);
  const missing = v.seats.filter((x) => !x.voted && can.includes(x.seat)).map((x) => called(s, x.seat));
  const note = g.vote!.k === 1 ? t('bunker.vote.revote') : exclusionsLeft(g) > 1 ? t('bunker.vote.more') : '';
  return (
    <div class="play bk-vote bk-ballot">
      {p.band(roundMeta(g))}
      <div class="bk-main">
        <h1 class="big bk-vote__title">{t('bunker.vote.title')}</h1>
        {note && <p class="lead">{note}</p>}
        <div class="bk-scroll">
          <div class={candClass(s, cand)} role="radiogroup" aria-label={t('bunker.vote.title')}>
            {cand.map((seat, i) => {
              const me = seat === v.mySeat;
              const by = vote.by?.[i] ?? [];
              return (
                <button
                  type="button"
                  key={seat}
                  role="radio"
                  aria-checked={mine === seat}
                  disabled={me || v.mySeat < 0}
                  class={['pick bk-cand', mine === seat && 'is-on', me && 'is-me'].filter(Boolean).join(' ')}
                  onClick={() => {
                    setPick(seat);
                    haptic(6);
                    b.vote(seat);
                  }}
                >
                  {me ? <span class="bk-seat__name">{t('bunker.online.vote.me')}</span> : <SeatLabel s={s} seat={seat} />}
                  {by.length > 0 && <span class="bk-by">{t('bunker.online.vote.by', { names: listed(by.map((x) => called(s, x))) })}</span>}
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <div class="dock">
        <p class="online__wait bk-voted" role="status">
          <b>{t('bunker.online.vote.voted', { n: vote.voted, total: vote.total })}.</b> {mine === null && v.mySeat >= 0 && t('bunker.online.vote.hint')}
        </p>
        {p.tools}
        {p.admin &&
          (missing.length > 0 ? (
            <NextButton kind="secondary" onTap={() => setAsk(true)}>
              {t('bunker.online.vote.close')}
            </NextButton>
          ) : (
            <StepButton step={v.step} label={t('bunker.online.vote.close')} run={b.closeVote} />
          ))}
      </div>
      <Dialog
        open={ask}
        title={t('bunker.online.vote.closeTitle')}
        onClose={() => setAsk(false)}
        actions={[
          {
            label: t('bunker.online.vote.close'),
            kind: 'primary',
            onClick: () => {
              setAsk(false);
              b.closeVote();
            },
          },
          { label: t('bunker.online.vote.closeWait'), kind: 'secondary', onClick: () => setAsk(false) },
        ]}
      >
        {missing.length > 0 && <p>{t('bunker.online.vote.closeBody', { names: listed(missing) })}.</p>}
      </Dialog>
    </div>
  );
}

/* ─────────────────────────── The counts ─────────────────────────── */

/** Whoever got votes, most first. */
function Counts({ p }: { p: SceneProps }) {
  const { cand, tally } = p.g.vote!;
  const rows = cand.map((seat, i) => ({ seat, n: tally?.[i] ?? 0 })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n || a.seat - b.seat);
  const top = Math.max(1, rows[0]?.n ?? 1);
  return (
    <ul class="votes">
      {rows.map((x) => (
        <li key={x.seat} style={{ '--share': x.n / top } as never}>
          <span dir="auto">{who(p.s, x.seat)}</span>
          <b>{x.n}</b>
        </li>
      ))}
    </ul>
  );
}

export function Result({ p }: { p: SceneProps }) {
  const { b, g, s } = p;
  const [at] = useState(() => performance.now());
  const cand = g.vote!.cand;
  if (zeroBallots(g.vote))
    return (
      <div class="play bk-vote">
        {p.band(roundMeta(g))}
        <div class="bk-main">
          <h1 class="big bk-vote__title">{t('bunker.online.vote.zero')}</h1>
          <p class="lead">{p.admin ? t('bunker.online.vote.zeroAdmin') : t('bunker.online.vote.zeroNote')}</p>
          <div class="bk-scroll">
            {p.admin && (
              <div class={candClass(s, cand)}>
                {cand.map((seat) => (
                  <button type="button" class="pick bk-cand" key={seat} aria-label={t('bunker.vote.pickAria', { who: called(s, seat) })} onClick={() => performance.now() - at > HANDOVER_GUARD_MS && b.exclude(seat)}>
                    <SeatLabel s={s} seat={seat} />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
        <div class="dock">
          {p.admin ? (
            <>
              <NextButton kind="secondary" onTap={b.back}>
                {t('bunker.vote.back')}
              </NextButton>
              <StepButton step={p.v.step} label={t('bunker.online.vote.again')} run={b.recount} />
            </>
          ) : (
            <>
              {p.tools}
              <AdminLeads />
            </>
          )}
        </div>
      </div>
    );
  const top = leader(g.vote);
  return (
    <div class="play bk-vote">
      {p.band(roundMeta(g))}
      <div class="bk-main">
        <p class="bk-status">{t('bunker.online.vote.result')}</p>
        {top !== null && <h1 class="big">{called(s, top)}</h1>}
        <div class="bk-scroll">
          <Counts p={p} />
        </div>
      </div>
      <div class="dock">
        {p.admin && top !== null ? (
          <>
            <NextButton kind="secondary" onTap={b.back}>
                {t('bunker.vote.back')}
              </NextButton>
            <StepButton step={p.v.step} label={t('bunker.online.vote.goes', { who: called(s, top) })} run={() => b.exclude(top)} />
          </>
        ) : (
          <>
            {p.tools}
            <AdminLeads />
          </>
        )}
      </div>
    </div>
  );
}

/* ─────────────────────────── Ties ─────────────────────────── */

export function Tie({ p }: { p: SceneProps }) {
  const { b, v, g, s } = p;
  const vote = g.vote!;
  const tied = vote.tie ?? [];
  const again = vote.k === 1;
  const defending = !again && v.def >= 0 && v.def < tied.length;
  const step = (label: string, run: () => void) => (p.admin ? <StepButton step={v.step} label={label} run={run} /> : <AdminLeads />);
  if (vote.lot !== null) {
    const lot = vote.lot;
    return (
      <div class="play bk-tie">
        {p.band(roundMeta(g))}
        <BigName s={s} seat={lot} head={t('bunker.tie.lotTitle')} />
        <div class="dock">
          {p.tools}
          {step(t('bunker.online.vote.goes', { who: called(s, lot) }), () => b.exclude(lot))}
        </div>
      </div>
    );
  }
  if (defending) {
    const next = tied[v.def + 1];
    return (
      <div class="play bk-tie">
        {p.band(roundMeta(g), roomClock(p, t('bunker.clock.speech')))}
        <BigName s={s} seat={tied[v.def]!} head={t('bunker.tie.speaks')} />
        <div class="dock">
          {p.tools}
          {step(next === undefined ? t('bunker.tie.again') : t('bunker.tie.next', { who: called(s, next) }), b.next)}
        </div>
      </div>
    );
  }
  return (
    <div class="play bk-tie">
      {p.band(roundMeta(g))}
      <div class="bk-main">
        <h1 class="big">{again ? t('bunker.tie.againTitle') : t('bunker.tie.title')}</h1>
        <p class="lead">{again ? t('bunker.tie.againNote') : t('bunker.tie.note')}</p>
        <div class="bk-scroll">
          <TiedList s={s} seats={tied} />
        </div>
      </div>
      <div class="dock">
        {p.tools}
        {step(again ? t('bunker.tie.lot') : t('bunker.tie.defence'), again ? b.lot : b.next)}
      </div>
    </div>
  );
}

/* ─────────────────────────── Exclusion ─────────────────────────── */

export function Excluded({ p }: { p: SceneProps }) {
  const { b, v, g, s } = p;
  if (!v.excluded) return null;
  const { seat, open } = v.excluded;
  if (!open)
    return (
      <div class="play bk-excluded" key="named">
        {p.band(roundMeta(g))}
        <BigName s={s} seat={seat} head={g.vote?.lot === seat ? t('bunker.excluded.byLot') : undefined} foot={t('bunker.excluded.goes')} />
        <div class="dock">
          {p.admin ? (
            <>
              {g.vote?.lot !== seat && (
                <NextButton kind="secondary" onTap={b.undo}>
                  {t('bunker.excluded.undo')}
                </NextButton>
              )}
              <StepButton step={v.step} label={t('bunker.excluded.open')} run={b.open} />
            </>
          ) : (
            <AdminLeads />
          )}
        </div>
      </div>
    );
  return (
    <div class="play bk-excluded" key="open">
      {p.band(roundMeta(g))}
      <div class="bk-stage">
        <OutDossier s={s} seat={seat} />
      </div>
      <div class="dock">{p.admin ? <StepButton step={v.step} label={afterOut(g)} run={b.next} /> : <AdminLeads />}</div>
    </div>
  );
}

/* ─────────────────────────── Finale ─────────────────────────── */

/** The whole table goes through it together: the admin's «Далі» opens the next card or threat everywhere. */
export function Finale({ p, onBoard }: { p: SceneProps; onBoard: () => void }) {
  const { b, v, g, s } = p;
  const at = finaleScene(g);
  const end = finaleDone(g);
  // A survivor may step forward on their own phone; the admin writes down what the table says.
  const took = at.k === 'threat' ? g.finale!.took[at.i]! : null;
  const canTake = at.k === 'threat' && v.mySeat >= 0 && g.out[v.mySeat] === null;
  const me = v.mySeat;
  let dock: ComponentChildren;
  if (!p.admin) dock = end || (canTake && (took === null || took === NOBODY || took === me)) ? null : <AdminLeads />;
  else if (!end) dock = <StepButton step={v.step} label={finaleNextLabel(s)} run={b.next} />;
  else if (b.canDeal.value) dock = <StepButton step={v.step} label={t('bunker.finale.again')} run={() => void (b.deal() || toast(t('bunker.setup.dealFailed')))} />;
  else dock = <p class="note online__wait">{t('bunker.online.lobby.needPlayers', { min: ONLINE_MIN, max: ONLINE_MAX })}</p>;
  return (
    <div class={`play bk-finale bk-finale--${at.k} ${at.k === 'in' || at.k === 'story' ? 'bk-top' : ''}`} key={g.finale!.step}>
      {p.band(finaleMeta(g))}
      <FinaleBody s={s} onTake={p.admin ? b.took : undefined} />
      <div class="dock bk-earth">
        {end && (
          <div class="pair pair--rows">
            {p.admin && (
              <NextButton kind="secondary" onTap={b.toLobby}>
                {t('bunker.online.admin.toLobby')}
              </NextButton>
            )}
            <NextButton kind="secondary" onTap={onBoard}>
              {t('bunker.finale.allDossiers')}
            </NextButton>
          </div>
        )}
        {/* The two take each other's place. */}
        {!p.admin && canTake && (took === null || took === NOBODY) && (
          <NextButton kind="secondary" key="take" onTap={() => b.took(me)}>
            {t('bunker.online.finale.take')}
          </NextButton>
        )}
        {!p.admin && canTake && took === me && (
          <NextButton kind="secondary" key="back" onTap={() => b.took(null)}>
            {t('bunker.online.finale.takeBack')}
          </NextButton>
        )}
        {dock}
      </div>
    </div>
  );
}
