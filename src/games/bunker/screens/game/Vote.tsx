/**
 * The open vote of «Бункер» (docs/concepts/09-bunker.md §2.10, §2.11): «Рахую» with a 3-2-1
 * countdown, the candidates with optional hand counts, the guarded exclusion with a confirmation,
 * ties (defence → re-vote → the lot, written before it is shown), zero hands, the 5 s undo and the
 * public dossier of the excluded player. The app records what the table decided; it never decides.
 */
import { useEffect, useState } from 'preact/hooks';
import { Button, Dialog, Sheet } from '../../../../core/ui/components';
import { GuardedButton, HANDOVER_GUARD_MS } from '../../../../core/ui/deal';
import { haptic } from '../../../../core/ui/device';
import { t } from '../../../../core/i18n';
import {
  afterExclusion,
  committed,
  drawLot,
  exclude,
  exclusionsLeft,
  inCount,
  doneThisRound,
  pickLot,
  recordTally,
  recount,
  revote,
  roundsOf,
  tiedSeats,
  undoExclude,
  zeroBallots,
  type BunkerGame,
} from '../../logic/engine';
import type { OfflineState } from '../../logic/offline';
import { act, actGame, lastOut, setup, tick } from '../../state/store';
import { Audit, Band, publicProfession, seatNo, who } from './parts';
import { OpenDossier } from './Table';

const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A confirmation whose buttons ignore input for 300 ms after it opens (a double tap lands nowhere). */
export function Confirm({ open, title, body, yes, no, onYes, onClose }: { open: boolean; title: string; body?: string; yes: string; no: string; onYes: () => void; onClose: () => void }) {
  const [at, setAt] = useState(0);
  useEffect(() => {
    if (open) setAt(performance.now());
  }, [open]);
  const ready = () => performance.now() - at > 300;
  return (
    <Dialog
      open={open}
      title={title}
      onClose={onClose}
      actions={[
        { label: no, kind: 'secondary', onClick: () => ready() && onClose() },
        {
          label: yes,
          kind: 'primary',
          onClick: () => {
            if (!ready()) return;
            onClose();
            onYes();
          },
        },
      ]}
    >
      {body && <p>{body}</p>}
    </Dialog>
  );
}

export function columnsFor(n: number): string {
  return n > 12 ? 'bk-cands bk-cands--four' : n > 8 ? 'bk-cands bk-cands--three' : n > 5 ? 'bk-cands bk-cands--two' : 'bk-cands';
}

/** «У цьому раунді вибуває 1», «Вибуває ще 1», or the re-vote line. */
export function voteLine(g: BunkerGame): string {
  if (g.vote?.k === 1) return t('bunker.vote.revote');
  return doneThisRound(g) > 0 ? t('bunker.vote.more', { n: exclusionsLeft(g) }) : t('bunker.vote.left', { n: exclusionsLeft(g) });
}

/* ─────────────────────────── Vote ─────────────────────────── */

export function Vote({ s, onMenu }: { s: OfflineState; onMenu: () => void }) {
  const g = s.game;
  const v = g.vote!;
  const hands = s.hands && s.hands.length === v.cand.length ? s.hands : null;
  const counted = !!hands && hands.some((x) => x > 0);
  const zero = zeroBallots(v);
  const [stage, setStage] = useState<'intro' | 'count' | 'record'>(hands || v.tally ? 'record' : 'intro');
  const [num, setNum] = useState(3);
  const [sel, setSel] = useState<number | null>(null);
  const [ask, setAsk] = useState(false);
  const [tieOpen, setTieOpen] = useState(false);
  const [tiePicked, setTiePicked] = useState<number[]>([]);
  const [nobodyAsk, setNobodyAsk] = useState(false);
  const [recordAt, setRecordAt] = useState(() => performance.now());

  // «Рахую»: 3 → 2 → 1, one number a second; on «1» the table points.
  useEffect(() => {
    if (stage !== 'count') return;
    if (num <= 0) {
      setStage('record');
      setRecordAt(performance.now());
      return;
    }
    haptic(num === 1 ? 40 : 12);
    const tm = setTimeout(() => setNum((x) => x - 1), 1000);
    return () => clearTimeout(tm);
  }, [stage, num]);

  const top = hands ? Math.max(...hands) : 0;
  const tie = hands && counted ? tiedSeats(v.cand, hands) : null;
  const leaderSeat = counted && !tie ? v.cand[hands!.indexOf(top)]! : null;
  const target = leaderSeat ?? sel;

  const setHands = (i: number, d: number) => {
    const base = hands ?? v.cand.map(() => 0);
    const next = base.map((x, j) => (j === i ? Math.max(0, Math.min(99, x + d)) : x));
    act((x) => ({ ...x, hands: next }));
    haptic(6);
  };

  const doExclude = (seat: number) => {
    const now = Date.now();
    actGame((cur) => {
      const withTally = counted && cur.vote && !cur.vote.tally ? recordTally(cur, hands!) : cur;
      return exclude(withTally, seat, now);
    });
  };

  const startCount = () => {
    setNum(3);
    setStage('count');
  };

  return (
    <div class="bk-screen bk-vote">
      <Band meta={t('bunker.round.title', { n: g.round, total: roundsOf(g) })} onMenu={onMenu} />
      <div class="bk-body bk-vote__body">
        <h2 class="bk-title bk-title--vote">{zero ? t('bunker.vote.zeroTitle') : t('bunker.vote.title')}</h2>
        <p class="bk-voteline is-vote">{zero ? t('bunker.vote.zeroNote') : voteLine(g)}</p>
        <Audit s={s} />
        {stage === 'count' ? (
          <div class="bk-count" aria-live="assertive">
            <span class={reducedMotion() ? 'bk-count__n' : 'bk-count__n is-anim'} key={num}>
              {Math.max(1, num)}
            </span>
            <p class="bk-count__note">{t('bunker.vote.countNote')}</p>
          </div>
        ) : (
          <div class={[columnsFor(v.cand.length), stage === 'intro' && 'is-idle'].filter(Boolean).join(' ')} role={stage === 'record' ? 'radiogroup' : undefined} aria-label={t('bunker.vote.title')}>
            {v.cand.map((seat, i) => {
              const n = hands?.[i] ?? 0;
              const on = target === seat;
              return (
                <button
                  type="button"
                  key={seat}
                  role={stage === 'record' ? 'radio' : undefined}
                  aria-checked={stage === 'record' ? on : undefined}
                  disabled={stage !== 'record'}
                  class={['bk-cand', on && 'is-on', counted && n === top && n > 0 && 'is-top'].filter(Boolean).join(' ')}
                  onClick={() => {
                    setSel(seat);
                    haptic(6);
                  }}
                >
                  <span class="bk-cand__seat">{seatNo(seat)}</span>
                  <span class="bk-cand__prof">{publicProfession(g, seat) ?? ''}</span>
                  {n > 0 && <span class="bk-cand__hands">{n}</span>}
                </button>
              );
            })}
          </div>
        )}
        {stage === 'record' && sel !== null && !zero && (
          <div class="bk-hands" role="group" aria-label={t('bunker.vote.hands')}>
            <span class="bk-hands__k">
              {t('bunker.vote.hands')} · {who(s, sel, false)}
            </span>
            <button type="button" class="bk-hands__btn" aria-label={t('bunker.vote.minus', { who: seatNo(sel) })} onClick={() => setHands(v.cand.indexOf(sel), -1)}>
              −
            </button>
            <output class="bk-hands__n">{hands?.[v.cand.indexOf(sel)] ?? 0}</output>
            <button type="button" class="bk-hands__btn" aria-label={t('bunker.vote.plus', { who: seatNo(sel) })} onClick={() => setHands(v.cand.indexOf(sel), 1)}>
              +
            </button>
          </div>
        )}
      </div>

      <div class="bk-dock">
        {stage === 'intro' && (
          <Button kind="primary" size="lg" block onClick={startCount}>
            {t('bunker.vote.count')}
          </Button>
        )}
        {stage === 'record' && zero && (
          <>
            <Button kind="ghost" block onClick={() => (actGame(recount), setStage('intro'))}>
              {t('bunker.vote.recount')}
            </Button>
            <GuardedButton armAt={sel !== null ? recordAt + HANDOVER_GUARD_MS : null} class="pass bk-exclude" onTap={() => setAsk(true)}>
              <span class="pass__word">{sel !== null ? t('bunker.vote.exclude', { seat: seatNo(sel) }) : t('bunker.vote.pickNote')}</span>
            </GuardedButton>
          </>
        )}
        {stage === 'record' && !zero && (
          <>
            <div class="bk-dock__pair">
              {tie ? (
                <Button kind="secondary" onClick={() => actGame((cur) => recordTally(cur, hands!))}>
                  {t('bunker.vote.tie')}
                </Button>
              ) : (
                <Button kind="ghost" onClick={() => (setTiePicked([]), setTieOpen(true))}>
                  {t('bunker.vote.tie')}
                </Button>
              )}
              <Button kind="ghost" onClick={() => setNobodyAsk(true)} disabled={counted}>
                {t('bunker.vote.nobody')}
              </Button>
            </div>
            <GuardedButton armAt={target !== null && !tie ? recordAt + HANDOVER_GUARD_MS : null} class="pass bk-exclude" onTap={() => setAsk(true)}>
              <span class="pass__word">{target !== null && !tie ? t('bunker.vote.exclude', { seat: seatNo(target) }) : t('bunker.vote.pickNote')}</span>
            </GuardedButton>
          </>
        )}
      </div>

      <Confirm
        open={ask && target !== null}
        title={target !== null ? t('bunker.vote.confirm', { who: who(s, target, false) }) : ''}
        yes={t('bunker.vote.yes')}
        no={t('bunker.vote.no')}
        onClose={() => setAsk(false)}
        onYes={() => target !== null && doExclude(target)}
      />
      <Confirm
        open={nobodyAsk}
        title={t('bunker.vote.nobody')}
        yes={t('bunker.vote.yes')}
        no={t('bunker.vote.no')}
        onClose={() => setNobodyAsk(false)}
        onYes={() => {
          setSel(null);
          actGame((cur) => recordTally(cur, cur.vote!.cand.map(() => 0)));
        }}
      />
      <Sheet
        open={tieOpen}
        onClose={() => setTieOpen(false)}
        title={t('bunker.vote.tiePick')}
        footer={
          <Button
            kind="primary"
            block
            disabled={tiePicked.length < 2}
            onClick={() => {
              setTieOpen(false);
              actGame((cur) => recordTally(cur, cur.vote!.cand.map((c) => (tiePicked.includes(c) ? 1 : 0))));
            }}
          >
            {t('bunker.vote.tieNext')}
          </Button>
        }
      >
        <div class="bk-whogrid">
          {v.cand.map((seat) => (
            <button
              type="button"
              key={seat}
              class={['bk-who', tiePicked.includes(seat) && 'is-on'].filter(Boolean).join(' ')}
              aria-pressed={tiePicked.includes(seat)}
              onClick={() => setTiePicked((p) => (p.includes(seat) ? p.filter((x) => x !== seat) : [...p, seat]))}
            >
              {who(s, seat)}
            </button>
          ))}
        </div>
      </Sheet>
    </div>
  );
}

/* ─────────────────────────── Tie ─────────────────────────── */

export function Tie({ s, onMenu }: { s: OfflineState; onMenu: () => void }) {
  const g = s.game;
  const v = g.vote!;
  const tied = v.tie ?? [];
  const again = v.k === 1;
  // -1: the tied list; 0…n−1: defence speeches; n: «Ще раз».
  const [step, setStep] = useState(-1);
  const [ask, setAsk] = useState(false);
  const [arrivedAt] = useState(() => performance.now());
  const speech = setup.value.speech;
  const defending = !again && step >= 0 && step < tied.length;

  return (
    <div class="bk-screen bk-tie">
      <Band meta={t('bunker.round.title', { n: g.round, total: roundsOf(g) })} onMenu={onMenu} />
      <div class="bk-body">
        <h2 class="bk-title">{again ? t('bunker.tie.againTitle') : defending ? t('bunker.tie.defence') : t('bunker.tie.title')}</h2>
        {defending ? (
          <>
            <p class="bk-voteline">{t('bunker.tie.defenceOf', { n: step + 1, total: tied.length })}</p>
            <p class="bk-hero-who">{who(s, tied[step]!)}</p>
            {speech > 0 && <SpeechBar key={step} seconds={speech} />}
          </>
        ) : v.lot !== null ? (
          <div class="bk-lot">
            <p class="bk-lot__k">{t('bunker.tie.lotResult', { seat: seatNo(v.lot) })}</p>
            <p class="bk-hero-who">{who(s, v.lot)}</p>
          </div>
        ) : (
          <ul class={tied.length > 6 ? 'bk-seats bk-seats--two' : 'bk-seats'}>
            {tied.map((seat) => (
              <li key={seat}>{who(s, seat)}</li>
            ))}
          </ul>
        )}
        <Audit s={s} />
      </div>
      <div class="bk-dock">
        {again ? (
          v.lot === null ? (
            <Button kind="primary" size="lg" block onClick={() => actGame((cur) => drawLot(cur, pickLot(cur) ?? -1))}>
              {t('bunker.tie.lot')}
            </Button>
          ) : (
            <GuardedButton armAt={arrivedAt + HANDOVER_GUARD_MS} class="pass bk-exclude" onTap={() => setAsk(true)}>
              <span class="pass__word">{t('bunker.vote.exclude', { seat: seatNo(v.lot) })}</span>
            </GuardedButton>
          )
        ) : step < 0 ? (
          <Button kind="primary" size="lg" block onClick={() => setStep(0)}>
            {t('bunker.tie.defence')}
          </Button>
        ) : step < tied.length ? (
          <Button kind="primary" size="lg" block onClick={() => setStep(step + 1)}>
            {t('bunker.tie.next')}
          </Button>
        ) : (
          <Button kind="primary" size="lg" block onClick={() => actGame(revote)}>
            {t('bunker.tie.again')}
          </Button>
        )}
      </div>
      <Confirm
        open={ask && v.lot !== null}
        title={v.lot !== null ? t('bunker.vote.confirm', { who: who(s, v.lot, false) }) : ''}
        yes={t('bunker.vote.yes')}
        no={t('bunker.vote.no')}
        onClose={() => setAsk(false)}
        onYes={() => v.lot !== null && actGame((cur) => exclude(cur, v.lot!, Date.now()))}
      />
    </div>
  );
}

function SpeechBar({ seconds }: { seconds: number }) {
  const [frac, setFrac] = useState(0);
  useEffect(() => {
    const start = Date.now();
    const id = setInterval(() => {
      const f = Math.min(1, (Date.now() - start) / (seconds * 1000));
      setFrac(f);
      if (f >= 1) {
        haptic([120, 80, 120]);
        clearInterval(id);
      }
    }, 200);
    return () => clearInterval(id);
  }, [seconds]);
  return (
    <div class={['bk-speech', 'bk-speech--inline', frac >= 1 && 'is-over'].filter(Boolean).join(' ')} role="timer">
      <i style={{ transform: `scaleX(${1 - frac})` }} />
    </div>
  );
}

/* ─────────────────────────── Exclusion ─────────────────────────── */

export function Excluded({ s, onMenu, finale }: { s: OfflineState; onMenu: () => void; finale?: boolean }) {
  const g = s.game;
  const seat = finale ? lastOut.value! : g.vote!.pending!.seat;
  const pending = !finale && !committed(g);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!pending) return;
    const id = setInterval(() => {
      setNow(Date.now());
      tick();
    }, 250);
    return () => clearInterval(id);
  }, [pending]);
  const left = pending ? Math.max(0, Math.ceil((g.vote!.pending!.until - now) / 1000)) : 0;
  const o = g.out[seat];
  const last = finale || g.round >= roundsOf(g) || inCount(g) <= g.places;
  const nextLabel = !finale && exclusionsLeft(g) > 0 && inCount(g) > g.places ? t('bunker.excluded.nextVote', { n: exclusionsLeft(g) }) : last ? t('bunker.excluded.toFinale') : t('bunker.excluded.nextRound');

  if (pending) {
    return (
      <div class="bk-screen bk-excluded bk-excluded--pending">
        <Band meta={t('bunker.round.title', { n: g.round, total: roundsOf(g) })} onMenu={onMenu} />
        <div class="bk-body">
          <h2 class="bk-title">{t('bunker.excluded.pending', { seat: seatNo(seat) })}</h2>
          <p class="bk-hero-who bk-hero-who--quiet">{who(s, seat)}</p>
        </div>
        <div class="bk-dock">
          <Button kind="secondary" size="lg" block onClick={() => actGame((cur) => undoExclude(cur, Date.now()))}>
            {t('bunker.excluded.undo', { s: left })}
          </Button>
        </div>
      </div>
    );
  }
  return (
    <div class="bk-screen bk-excluded">
      <Band meta={t('bunker.round.title', { n: g.round, total: roundsOf(g) })} onMenu={finale ? undefined : onMenu} />
      <div class="bk-body bk-excluded__body">
        <h2 class="bk-excluded__who">
          {seatNo(seat)}
          {s.names[seat] && <span class="bk-excluded__name">{s.names[seat]}</span>}
          <span class="bk-excluded__out">{o?.why === 'left' ? t('bunker.excluded.left') : t('bunker.excluded.out')}</span>
        </h2>
        <OpenDossier s={s} seat={seat} />
        <p class="bk-excluded__votes">{t('bunker.excluded.stillVotes')}</p>
      </div>
      <div class="bk-dock">
        <Button kind="primary" size="lg" block onClick={() => (finale ? (lastOut.value = null) : actGame(afterExclusion))}>
          {nextLabel}
        </Button>
      </div>
    </div>
  );
}
