/**
 * The online «Бункер» vote: the ballot on every phone, the counts, ties with the defence and the lot,
 * the exclusion with its undo window, and the shared finale (docs/concepts/09-bunker.md §3.2).
 */
import { useEffect, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { Button, toast } from '../../../../core/ui/components';
import { GuardedButton, HANDOVER_GUARD_MS } from '../../../../core/ui/deal';
import { haptic } from '../../../../core/ui/device';
import { t } from '../../../../core/i18n';
import { exclusionsLeft, finaleSteps, leader, roundsOf, voters, zeroBallots, type BunkerGame } from '../../logic/engine';
import { OpenDossier } from '../../screens/game/Table';
import { columnsFor, Confirm, voteLine } from '../../screens/game/Vote';
import { FinaleBody } from '../../screens/game/Finale';
import { coverName, publicProfession, seatNo, who } from '../../screens/game/parts';
import { ONLINE_MAX, ONLINE_MIN } from '../logic';
import { AdminLeads, roundMeta, SpeechLine, StepButton, type SceneProps } from './common';

/** «03, 05»: the voters on a candidate in an open ballot. */
const shortSeats = (seats: readonly number[]) => seats.map((x) => String(x + 1).padStart(2, '0')).join(', ');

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
  const missing = v.seats.filter((x) => !x.voted && can.includes(x.seat)).map((x) => coverName(s, x.seat));
  return (
    <div class="bk-screen bk-vote bko-vote">
      {p.band(roundMeta(g))}
      <div class="bk-body bk-vote__body">
        <h2 class="bk-title bk-title--vote">{t('bunker.vote.title')}</h2>
        <p class="bk-voteline is-vote">{voteLine(g)}</p>
        <div class={columnsFor(cand.length)} role="radiogroup" aria-label={t('bunker.vote.title')}>
          {cand.map((seat, i) => {
            const me = seat === v.mySeat;
            const by = vote.by?.[i];
            return (
              <button
                type="button"
                key={seat}
                role="radio"
                aria-checked={mine === seat}
                disabled={me || v.mySeat < 0}
                class={['bk-cand', mine === seat && 'is-on', me && 'is-me'].filter(Boolean).join(' ')}
                onClick={() => {
                  setPick(seat);
                  haptic(6);
                  b.vote(seat);
                }}
              >
                <span class="bk-cand__seat">{seatNo(seat)}</span>
                <span class="bk-cand__prof">{me ? t('bunker.online.vote.me') : (publicProfession(g, seat) ?? '')}</span>
                {by && by.length > 0 && <span class="bk-cand__by">{shortSeats(by)}</span>}
              </button>
            );
          })}
        </div>
      </div>
      <div class="bk-dock">
        <p class="note online__wait bko-voted" role="status">
          {t('bunker.online.vote.voted', { n: vote.voted, total: vote.total })}
          {mine === null && v.mySeat >= 0 && <span>{t('bunker.online.vote.hint')}</span>}
        </p>
        {p.tools}
        {p.admin &&
          (missing.length > 0 ? (
            <Button kind="secondary" size="lg" block onClick={() => setAsk(true)}>
              {t('bunker.online.vote.close')}
            </Button>
          ) : (
            <StepButton v={v} label={t('bunker.online.vote.close')} run={b.closeVote} />
          ))}
      </div>
      <Confirm
        open={ask}
        title={t('bunker.online.vote.closeTitle')}
        body={missing.length > 0 ? t('bunker.online.vote.closeBody', { names: missing.join(', ') }) : undefined}
        yes={t('bunker.online.vote.closeYes')}
        no={t('bunker.online.vote.closeNo')}
        onYes={b.closeVote}
        onClose={() => setAsk(false)}
      />
    </div>
  );
}

/* ─────────────────────────── The counts ─────────────────────────── */

/** The counts per candidate. `onPick`: nobody voted and the admin chooses. */
function Counts({ g, picked, onPick }: { g: BunkerGame; picked?: number | null; onPick?: (seat: number) => void }) {
  const { cand, tally } = g.vote!;
  const top = Math.max(0, ...(tally ?? []));
  return (
    <div class={columnsFor(cand.length)} role={onPick ? 'radiogroup' : 'list'} aria-label={t('bunker.online.vote.result')}>
      {cand.map((seat, i) => {
        const n = tally?.[i] ?? 0;
        const body = (
          <>
            <span class="bk-cand__seat">{seatNo(seat)}</span>
            <span class="bk-cand__prof">{publicProfession(g, seat) ?? ''}</span>
            <span class="bk-cand__hands">{n}</span>
          </>
        );
        const cls = ['bk-cand', n > 0 && n === top && 'is-top', picked === seat && 'is-on'].filter(Boolean).join(' ');
        return onPick ? (
          <button type="button" role="radio" aria-checked={picked === seat} class={cls} key={seat} onClick={() => onPick(seat)}>
            {body}
          </button>
        ) : (
          <div role="listitem" class={cls} key={seat}>
            {body}
          </div>
        );
      })}
    </div>
  );
}

/** «Вибуває · № 05» with its confirmation (the undo window follows). */
function ExcludeButton({ p, seat }: { p: SceneProps; seat: number | null }) {
  const [ask, setAsk] = useState(false);
  const [at] = useState(() => performance.now() + HANDOVER_GUARD_MS);
  return (
    <>
      <GuardedButton armAt={seat !== null ? at : null} class="pass bk-exclude" onTap={() => setAsk(true)}>
        <span class="pass__word">{seat !== null ? t('bunker.vote.exclude', { seat: seatNo(seat) }) : t('bunker.vote.pickNote')}</span>
      </GuardedButton>
      <Confirm
        open={ask && seat !== null}
        title={seat !== null ? t('bunker.vote.confirm', { who: who(p.s, seat, false) }) : ''}
        yes={t('bunker.vote.yes')}
        no={t('bunker.vote.no')}
        onYes={() => seat !== null && p.b.exclude(seat)}
        onClose={() => setAsk(false)}
      />
    </>
  );
}

export function Result({ p }: { p: SceneProps }) {
  const { b, g } = p;
  const zero = zeroBallots(g.vote);
  const [pick, setPick] = useState<number | null>(null);
  return (
    <div class="bk-screen bk-vote bko-vote">
      {p.band(roundMeta(g))}
      <div class="bk-body bk-vote__body">
        <h2 class="bk-title bk-title--vote">{zero ? t('bunker.vote.zeroTitle') : t('bunker.online.vote.result')}</h2>
        {zero && <p class="bk-voteline">{p.admin ? t('bunker.online.vote.zeroAdmin') : t('bunker.online.vote.zero')}</p>}
        <Counts g={g} picked={zero ? pick : leader(g.vote)} onPick={zero && p.admin ? setPick : undefined} />
      </div>
      <div class="bk-dock">
        {!p.admin && p.tools}
        {!p.admin && <AdminLeads />}
        {p.admin && zero && (
          <Button kind="ghost" block onClick={b.recount}>
            {t('bunker.online.vote.again')}
          </Button>
        )}
        {p.admin && <ExcludeButton p={p} seat={zero ? pick : leader(g.vote)} />}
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
  let dock: ComponentChildren;
  if (!p.admin) dock = <AdminLeads />;
  else if (vote.lot !== null) dock = <ExcludeButton p={p} seat={vote.lot} />;
  else if (again) dock = <StepButton v={v} label={t('bunker.tie.lot')} run={b.lot} />;
  else {
    const label = !defending ? t('bunker.tie.defence') : v.def + 1 < tied.length ? t('bunker.tie.next') : t('bunker.tie.again');
    dock = <StepButton v={v} label={label} run={b.next} />;
  }
  return (
    <div class="bk-screen bk-tie">
      {p.band(roundMeta(g))}
      <div class="bk-body">
        <h2 class="bk-title">{again ? t('bunker.tie.againTitle') : defending ? t('bunker.tie.defence') : t('bunker.tie.title')}</h2>
        {defending ? (
          <>
            <p class="bk-voteline">{t('bunker.tie.defenceOf', { n: v.def + 1, total: tied.length })}</p>
            <p class="bk-hero-who">{who(s, tied[v.def]!)}</p>
            <SpeechLine v={v} key={v.def} />
          </>
        ) : vote.lot !== null ? (
          <div class="bk-lot">
            <p class="bk-lot__k">{t('bunker.tie.lotResult', { seat: seatNo(vote.lot) })}</p>
            <p class="bk-hero-who">{who(s, vote.lot)}</p>
          </div>
        ) : (
          <>
            <Counts g={{ ...g, vote: { ...vote, cand: tied, tally: vote.cand.flatMap((c, i) => (tied.includes(c) ? [vote.tally?.[i] ?? 0] : [])) } }} />
            <p class="bk-voteline">{again ? t('bunker.online.tie.lotNote') : t('bunker.online.tie.defenceNote')}</p>
          </>
        )}
      </div>
      <div class="bk-dock">
        {p.tools}
        {dock}
      </div>
    </div>
  );
}

/* ─────────────────────────── Exclusion ─────────────────────────── */

export function Excluded({ p }: { p: SceneProps }) {
  const { b, v, g, s } = p;
  // Both buttons sit at the same place: the one under «Так» must not take the same tap.
  const [at, setAt] = useState(() => performance.now());
  useEffect(() => setAt(performance.now()), [v.step]);
  if (!v.excluded) return null;
  const { seat, left } = v.excluded;
  if (left > 0)
    return (
      <div class="bk-screen bk-excluded bk-excluded--pending">
        {p.band(roundMeta(g))}
        <div class="bk-body">
          <h2 class="bk-title">{t('bunker.excluded.pending', { seat: seatNo(seat) })}</h2>
          <p class="bk-hero-who bk-hero-who--quiet">{who(s, seat)}</p>
        </div>
        <div class="bk-dock">
          {p.admin ? (
            <Button kind="secondary" size="lg" block onClick={() => performance.now() - at > 300 && b.undo()}>
              {t('bunker.excluded.undo', { s: Math.ceil(left / 1000) })}
            </Button>
          ) : (
            <AdminLeads />
          )}
        </div>
      </div>
    );
  const ended = g.phase === 'finale';
  let label = t('bunker.excluded.nextRound');
  if (!ended && exclusionsLeft(g) > 0) label = t('bunker.excluded.nextVote', { n: exclusionsLeft(g) });
  else if (ended || g.round >= roundsOf(g)) label = t('bunker.excluded.toFinale');
  return (
    <div class="bk-screen bk-excluded">
      {p.band(roundMeta(g))}
      <div class="bk-body bk-excluded__body">
        <h2 class="bk-excluded__who">
          {seatNo(seat)}
          {s.names[seat] && <span class="bk-excluded__name">{s.names[seat]}</span>}
          <span class="bk-excluded__out">{g.out[seat]?.why === 'left' ? t('bunker.excluded.left') : t('bunker.excluded.out')}</span>
        </h2>
        <OpenDossier s={s} seat={seat} />
        {!ended && g.out[seat]?.why === 'vote' && <p class="bk-excluded__votes">{t('bunker.excluded.stillVotes')}</p>}
      </div>
      <div class="bk-dock">{p.admin ? <StepButton v={v} label={label} run={b.next} /> : <AdminLeads />}</div>
    </div>
  );
}

/* ─────────────────────────── Finale ─────────────────────────── */

/** The whole table goes through it together: the admin's «Далі» opens the next trait or threat everywhere. */
export function Finale({ p, onBoard }: { p: SceneProps; onBoard: () => void }) {
  const { b, v, g, s } = p;
  const step = g.finale!.step;
  const total = finaleSteps(g);
  const end = step >= total - 1;
  let dock: ComponentChildren;
  if (!p.admin) dock = <AdminLeads />;
  else if (!end) dock = <StepButton v={v} label={t('bunker.finale.next')} run={b.next} />;
  else if (b.canDeal.value) dock = <StepButton v={v} label={t('bunker.finale.again')} run={() => void (b.deal() || toast(t('bunker.setup.dealFailed')))} />;
  else dock = <p class="note online__wait">{t('bunker.online.lobby.needPlayers', { min: ONLINE_MIN, max: ONLINE_MAX })}</p>;
  return (
    <div class="bk-screen bk-finale">
      {p.band(`${t('bunker.finale.kicker')} · ${t('bunker.finale.step', { n: step + 1, total })}`)}
      <FinaleBody s={s} step={step} opened key={step} />
      <div class="bk-dock">
        {end && (
          <div class={p.admin ? 'bk-dock__pair' : 'bko-one'}>
            {p.admin && (
              <Button kind="ghost" onClick={b.toLobby}>
                {t('bunker.online.admin.toLobby')}
              </Button>
            )}
            <Button kind="ghost" onClick={onBoard}>
              {t('bunker.finale.allDossiers')}
            </Button>
          </div>
        )}
        {dock}
      </div>
    </div>
  );
}
