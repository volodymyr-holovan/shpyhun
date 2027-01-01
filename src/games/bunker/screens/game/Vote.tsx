/**
 * The open vote of «Бункер» (docs/concepts/12-redesign.md §7.4): the phone counts to three, the
 * table points, and whoever holds the phone taps the one most hands point at. A tie gets a word each
 * and a second vote, then the lot. A named player can be taken back until «Відкрити досьє». The app
 * records what the table decided; it never decides.
 */
import { useEffect, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { Button, Sheet } from '../../../../core/ui/components';
import { HANDOVER_GUARD_MS, NextButton } from '../../../../core/ui/deal';
import { haptic, primeAudio } from '../../../../core/ui/device';
import { t } from '../../../../core/i18n';
import { courseOf } from './course';
import {
  afterExclusion,
  backToTalk,
  committed,
  doneThisRound,
  drawLot,
  exclude,
  exclusionsLeft,
  inCount,
  pickLot,
  recordTally,
  revote,
  roundsOf,
  settle,
  undoExclude,
  type BunkerGame,
} from '../../logic/engine';
import type { OfflineState } from '../../logic/offline';
import { actGame, setup } from '../../state/store';
import { TableClock } from './clock';
import { Audit, Band, called, Fit, publicProfession, type TableState } from './parts';
import { OpenDossier, SeatLabel, SeatPicks } from './Table';

/** The vote that has been counted already: taking a named player back does not count to three again. */
const counted = signal('');
const voteKey = (g: BunkerGame) => `${g.round}.${doneThisRound(g)}.${g.vote!.k}.${g.vote!.cand.join('-')}`;

/** Back to the argument: the vote starts from the beginning when it is opened again. */
export function leaveVote(): void {
  counted.value = '';
  actGame(backToTalk);
}

const roundMeta = (g: BunkerGame) => t('bunker.round.title', { n: g.round, total: roundsOf(g) });

/** How the players stand on the screen: one, two or four to a row (two, when they are called by name). */
export function candClass(s: TableState, seats: readonly number[]): string {
  const n = seats.length;
  if (n <= 5) return ['bk-cands', n > 2 && 'bk-cands--three', n > 3 && 'bk-cands--four'].filter(Boolean).join(' ');
  return n <= 12 ? 'bk-cands bk-cands--two' : seats.some((x) => s.names[x]) ? 'bk-cands bk-cands--many bk-cands--named' : 'bk-cands bk-cands--many';
}

/* ─────────────────────────── Vote ─────────────────────────── */

export function Vote({ s, onMenu }: { s: OfflineState; onMenu: () => void }) {
  const g = s.game;
  const cand = g.vote!.cand;
  const key = voteKey(g);
  const [stage, setStage] = useState<'ask' | 'count' | 'pick'>(counted.value === key ? 'pick' : 'ask');
  const [num, setNum] = useState(1);
  const [tieOpen, setTieOpen] = useState(false);
  const [tied, setTied] = useState<number[]>([]);
  // The list comes up under a finger that may still be tapping.
  const [shownAt, setShownAt] = useState(() => performance.now());

  // One number a second; on «3» the table points, and the list of players takes the screen.
  useEffect(() => {
    if (stage !== 'count') return;
    haptic(num === 3 ? 40 : 12);
    const tm = setTimeout(() => {
      if (num < 3) return setNum(num + 1);
      counted.value = key;
      setShownAt(performance.now());
      setStage('pick');
    }, num < 3 ? 900 : 1300);
    return () => clearTimeout(tm);
  }, [stage, num]);

  const name = (seat: number) => {
    if (performance.now() < shownAt + HANDOVER_GUARD_MS) return;
    haptic(8);
    actGame((x) => exclude(x, seat));
  };
  const count = () => {
    setNum(1);
    setStage('count');
  };

  if (stage === 'count')
    return (
      <div class="play bk-vote">
        <Band course={courseOf(s)} meta={roundMeta(g)} onMenu={onMenu} />
        <div class="bk-main bk-main--wide">
          <div class="bk-count" aria-live="assertive">
            <span class="bk-count__n" key={num}>
              {num}
            </span>
          </div>
          <p class="bk-count__note">{t('bunker.vote.countNote')}</p>
        </div>
      </div>
    );

  const more = exclusionsLeft(g) > 1;
  return (
    <div class="play bk-vote">
      <Band course={courseOf(s)} meta={roundMeta(g)} onMenu={onMenu} />
      <div class="bk-main">
        <h1 class="big bk-vote__title">{stage === 'pick' ? t('bunker.vote.pick') : t('bunker.vote.title')}</h1>
        {stage === 'ask' && (g.vote!.k === 1 || more) && <p class="lead">{g.vote!.k === 1 ? t('bunker.vote.revote') : t('bunker.vote.more')}</p>}
        <div class="bk-scroll">
          {stage === 'pick' ? (
            <div class={candClass(s, cand)}>
              {cand.map((seat) => (
                <button type="button" class="pick bk-cand" key={seat} aria-label={t('bunker.vote.pickAria', { who: called(s, seat) })} onClick={() => name(seat)}>
                  <SeatLabel s={s} seat={seat} />
                </button>
              ))}
            </div>
          ) : (
            <ul class={candClass(s, cand)}>
              {cand.map((seat) => (
                <li class="bk-cand" key={seat}>
                  <SeatLabel s={s} seat={seat} />
                </li>
              ))}
            </ul>
          )}
          {stage === 'ask' && <Audit s={s} />}
        </div>
      </div>
      <div class="dock">
        {stage === 'pick' ? (
          <div class="pair pair--fit">
            <NextButton kind="secondary" onTap={count}>
              {t('bunker.vote.recount')}
            </NextButton>
            <NextButton
              kind="secondary"
              onTap={() => {
                setTied([]);
                setTieOpen(true);
              }}
            >
              {t('bunker.vote.even')}
            </NextButton>
          </div>
        ) : (
          <>
            <NextButton kind="secondary" onTap={leaveVote}>
              {t('bunker.vote.back')}
            </NextButton>
            <NextButton onTap={count}>{t('bunker.vote.count')}</NextButton>
          </>
        )}
      </div>

      <Sheet
        open={tieOpen}
        onClose={() => setTieOpen(false)}
        title={t('bunker.vote.evenTitle')}
        footer={
          <Button
            kind="primary"
            block
            disabled={tied.length < 2}
            onClick={() => {
              setTieOpen(false);
              primeAudio(); // the words of the tied may run on a clock
              actGame((x) => recordTally(x, x.vote!.cand.map((c) => (tied.includes(c) ? 1 : 0))));
            }}
          >
            {t('bunker.setup.done')}
          </Button>
        }
      >
        <SeatPicks s={s} seats={cand} on={(seat) => tied.includes(seat)} onPick={(seat) => setTied((p) => (p.includes(seat) ? p.filter((x) => x !== seat) : [...p, seat]))} />
      </Sheet>
    </div>
  );
}

/* ─────────────────────────── Tie ─────────────────────────── */

/** The tied players, large (offline and online). */
export function TiedList({ s, seats }: { s: TableState; seats: readonly number[] }) {
  return (
    <ul class={candClass(s, seats)}>
      {seats.map((seat) => (
        <li class="bk-cand" key={seat}>
          <SeatLabel s={s} seat={seat} />
        </li>
      ))}
    </ul>
  );
}

export function Tie({ s, onMenu }: { s: OfflineState; onMenu: () => void }) {
  const g = s.game;
  const v = g.vote!;
  const tied = v.tie ?? [];
  // -1: the list; then a word each, when the speeches run on a clock.
  const [step, setStep] = useState(-1);
  const speech = setup.value.speech;

  if (v.lot !== null) {
    // The lot was drawn and the exclusion taken back: the lot stands.
    const lot = v.lot;
    return (
      <div class="play bk-tie">
        <Band course={courseOf(s)} meta={roundMeta(g)} onMenu={onMenu} />
        <BigName s={s} seat={lot} head={t('bunker.tie.lotTitle')} />
        <div class="dock">
          <NextButton onTap={() => actGame((x) => exclude(x, lot))}>{t('bunker.vote.pickAria', { who: called(s, lot) })}</NextButton>
        </div>
      </div>
    );
  }
  if (step >= 0 && step < tied.length) {
    const seat = tied[step]!;
    const next = tied[step + 1];
    return (
      <div class="play bk-tie" key={step}>
        <Band clock={<TableClock scene={`x${g.round}.${doneThisRound(g)}.${step}`} seconds={speech} label={t('bunker.clock.speech')} />} onMenu={onMenu} />
        <BigName s={s} seat={seat} head={t('bunker.tie.speaks')} />
        <div class="dock">
          <NextButton onTap={() => (next === undefined ? actGame(revote) : setStep(step + 1))}>{next === undefined ? t('bunker.tie.again') : t('bunker.tie.next', { who: called(s, next) })}</NextButton>
        </div>
      </div>
    );
  }
  const last = v.k === 1;
  return (
    <div class="play bk-tie">
      <Band course={courseOf(s)} meta={roundMeta(g)} onMenu={onMenu} />
      <div class="bk-main">
        <h1 class="big">{last ? t('bunker.tie.againTitle') : t('bunker.tie.title')}</h1>
        <p class="lead">{last ? t('bunker.tie.againNote') : t('bunker.tie.note')}</p>
        <div class="bk-scroll">
          <TiedList s={s} seats={tied} />
        </div>
      </div>
      <div class="dock">
        {last ? (
          <NextButton
            onTap={() =>
              // Drawn and named in one step: written down before anybody sees it.
              actGame((x) => {
                const lot = pickLot(x);
                return lot === null ? x : exclude(drawLot(x, lot), lot);
              })
            }
          >
            {t('bunker.tie.lot')}
          </NextButton>
        ) : speech > 0 ? (
          <NextButton
            onTap={() => {
              primeAudio();
              setStep(0);
            }}
          >
            {t('bunker.tie.defence')}
          </NextButton>
        ) : (
          <NextButton onTap={() => actGame(revote)}>{t('bunker.tie.again')}</NextButton>
        )}
      </div>
    </div>
  );
}

/** One player for the whole table: a word of explanation, the name as a poster, the profession (offline and online). */
export function BigName({ s, seat, head, foot }: { s: TableState; seat: number; head?: string; foot?: string }) {
  const prof = publicProfession(s.game, seat);
  return (
    <div class="bk-name">
      {head && <p class="bk-name__head">{head}</p>}
      <div class="bk-name__who">
        <Fit text={called(s, seat)} max={132} min={40} />
      </div>
      {foot && <p class="bk-name__foot">{foot}</p>}
      {prof && <p class="lead">{prof}</p>}
    </div>
  );
}

/* ─────────────────────────── Exclusion ─────────────────────────── */

/** What follows the open dossier. */
export function afterOut(g: BunkerGame): string {
  if (exclusionsLeft(g) > 0 && inCount(g) > g.places) return t('bunker.excluded.nextVote');
  return g.round >= roundsOf(g) || inCount(g) <= g.places ? t('bunker.excluded.toFinale') : t('bunker.excluded.nextRound');
}

export function Excluded({ s, onMenu }: { s: OfflineState; onMenu: () => void }) {
  const g = s.game;
  const seat = g.vote!.pending!.seat;
  if (committed(g))
    return (
      <div class="play bk-excluded" key="open">
        <Band course={courseOf(s)} meta={roundMeta(g)} onMenu={onMenu} />
        <div class="bk-stage">
          <OutDossier s={s} seat={seat} />
        </div>
        <div class="dock">
          <NextButton onTap={() => actGame(afterExclusion)}>{afterOut(g)}</NextButton>
        </div>
      </div>
    );
  return (
    <div class="play bk-excluded" key="named">
      <Band course={courseOf(s)} meta={roundMeta(g)} onMenu={onMenu} />
      <BigName s={s} seat={seat} head={g.vote!.lot === seat ? t('bunker.excluded.byLot') : undefined} foot={t('bunker.excluded.goes')} />
      <div class="dock">
        {/* A lot stands: taking it back would only bring it up again. */}
        {g.vote!.lot !== seat && (
          <NextButton kind="secondary" onTap={() => actGame(undoExclude)}>
            {t('bunker.excluded.undo')}
          </NextButton>
        )}
        <NextButton
          onTap={() => {
            counted.value = '';
            actGame(settle);
          }}
        >
          {t('bunker.excluded.open')}
        </NextButton>
      </div>
    </div>
  );
}

/** «Оля. Поза бункером», and everything that was hidden (offline and online). */
export function OutDossier({ s, seat }: { s: TableState; seat: number }) {
  return (
    <>
      <h1 class="bk-outname" dir="auto">
        {called(s, seat)}
      </h1>
      <p class="bk-tell">
        {t('bunker.excluded.out')}. {t('bunker.excluded.stillVotes')}
      </p>
      <OpenDossier s={s} seat={seat} />
    </>
  );
}
