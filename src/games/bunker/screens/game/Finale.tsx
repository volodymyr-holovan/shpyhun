/**
 * The staged finale (docs/concepts/12-redesign.md §7.4): who is in the bunker, the last card of each,
 * the threats with what the table has against them and who takes them on, and at the end everything
 * that was decided, as material for the story. No verdict at any step.
 */
import { FeedbackCorner } from '../../../../core/ui/feedback';
import type { ComponentChildren } from 'preact';
import { NextButton } from '../../../../core/ui/deal';
import { haptic } from '../../../../core/ui/device';
import { t, tn } from '../../../../core/i18n';
import { finaleNext, finaleScene, finaleSteps, hiddenCats, inCount, inSeats, NOBODY, takeThreat, type BunkerGame, type Took } from '../../logic/engine';
import { THREATS } from '../../logic/rules';
import type { OfflineState } from '../../logic/offline';
import { actGame } from '../../state/store';
import { Burrow } from '../../burrow';
import { Band, called, Cards, catLabel, Fit, stop, told, useFitCards, who, type TableState } from './parts';
import { SeatLabel } from './Table';

/** What the button under this step says: where it leads (offline and online). */
export function finaleNextLabel(s: TableState): string {
  const g = s.game;
  const at = finaleScene(g);
  const ins = inSeats(g);
  if (at.k === 'in') return ins.length ? t('bunker.finale.nextWho', { who: called(s, ins[0]!) }) : t('bunker.finale.toThreats');
  if (at.k === 'last') {
    const next = ins[ins.indexOf(at.seat) + 1];
    return next === undefined ? t('bunker.finale.toThreats') : t('bunker.finale.nextWho', { who: called(s, next) });
  }
  return at.k === 'threat' && at.i === THREATS - 1 ? t('bunker.finale.toStory') : t('bunker.finale.next');
}

/** What the band says about this step (offline and online). */
export function finaleMeta(g: BunkerGame): string {
  const at = finaleScene(g);
  return at.k === 'threat' ? t('bunker.finale.threat', { i: at.i + 1, n: THREATS }) : at.k === 'last' ? t('bunker.finale.last') : '';
}

export const finaleDone = (g: BunkerGame): boolean => !!g.finale && g.finale.step >= finaleSteps(g) - 1;

export function Finale({ s, onBoard, onPeople, onAgain, onHome }: { s: OfflineState; onBoard: () => void; onPeople: () => void; onAgain: () => void; onHome: () => void }) {
  const g = s.game;
  const at = finaleScene(g);
  const take = (x: Took) => {
    haptic(6);
    actGame((game) => takeThreat(game, x));
  };
  return (
    <div class={`play bk-finale bk-finale--${at.k} ${at.k === 'in' || at.k === 'story' ? 'bk-top' : ''}`} key={g.finale?.step ?? 0}>
      <Band meta={finaleMeta(g)} onBack={at.k === 'story' ? onHome : undefined} end={at.k === 'story' ? <FeedbackCorner game="bunker" /> : undefined} />
      <FinaleBody s={s} onTake={take} />
      <div class="dock bk-earth">
        {at.k === 'story' ? (
          <>
            <div class="pair pair--rows">
              <NextButton kind="secondary" onTap={onPeople}>
                {t('bunker.finale.people')}
              </NextButton>
              <NextButton kind="secondary" onTap={onBoard}>
                {t('bunker.finale.allDossiers')}
              </NextButton>
            </div>
            <NextButton onTap={onAgain}>{t('bunker.finale.again')}</NextButton>
          </>
        ) : (
          <NextButton onTap={() => actGame(finaleNext)}>{finaleNextLabel(s)}</NextButton>
        )}
      </div>
    </div>
  );
}

/**
 * One step of the finale (offline and online). `onTake`: this phone may say who takes the threat on;
 * without it the answer is only shown.
 */
export function FinaleBody({ s, onTake, children }: { s: TableState; onTake?: (x: Took) => void; children?: ComponentChildren }) {
  const g = s.game;
  const at = finaleScene(g);
  if (at.k === 'in') return <InBunker s={s} />;
  if (at.k === 'last') return <LastCards s={s} seat={at.seat} />;
  if (at.k === 'threat')
    return (
      <Threat s={s} i={at.i} onTake={onTake}>
        {children}
      </Threat>
    );
  return <Story s={s} />;
}

function InBunker({ s }: { s: TableState }) {
  const g = s.game;
  const ins = inSeats(g);
  return (
    <div class="bk-main">
      <div class="bk-sky bk-sand">
        <h1 class="big">{t('bunker.finale.inBunker')}</h1>
      </div>
      <Burrow places={g.places} up={g.n - ins.length} asleep={ins.length} />
      <div class="bk-below bk-scroll">
        <ul class={ins.length > 4 ? 'bk-ins bk-ins--two' : 'bk-ins'}>
          {ins.map((seat) => (
            <li key={seat}>
              <SeatLabel s={s} seat={seat} />
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function LastCards({ s, seat }: { s: TableState; seat: number }) {
  const g = s.game;
  const cats = hiddenCats(g, seat);
  const ref = useFitCards<HTMLElement>([g.d, seat], 34);
  // After an early finish there is more than a card or two left: then it is a dossier, not a poster.
  const many = cats.length > 2;
  return (
    <div class="bk-stage">
      <section class="bk-card bk-open" ref={ref} key={seat}>
        <p class="bk-open__who">{who(s, seat)}</p>
        {many && <Cards g={g} seat={seat} cats={cats} />}
        {(many ? [] : cats).map((c) => (
          <div class="bk-open__card" key={c}>
            <p class="bk-open__what">{catLabel(c)}</p>
            <div class="bk-open__value">
              <Fit text={g.d[seat]![c]!} max={cats.length === 1 ? 80 : 44} min={20} />
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}

function Threat({ s, i, onTake, children }: { s: TableState; i: number; onTake?: (x: Took) => void; children?: ComponentChildren }) {
  const g = s.game;
  const ins = inSeats(g);
  const took = g.finale!.took[i] ?? null;
  const picks: Took[] = [...ins, NOBODY];
  return (
    <div class="bk-main">
      <div class="bk-threat">
        <Fit text={g.threat[i]!} max={ins.length > 5 ? 48 : 64} min={24} />
      </div>
      <div class="bk-scroll bk-takers">
        <p class="note bk-have">{t('bunker.finale.have', { list: told(g.feat) })}</p>
        <h2 class="bk-ask">{t('bunker.finale.takes')}</h2>
        <div class={ins.length > 1 ? 'bk-cands bk-cands--two' : 'bk-cands'}>
          {picks.map((x) => {
            const label = x === NOBODY ? <span class="bk-seat__name">{t('bunker.finale.nobody')}</span> : <SeatLabel s={s} seat={x!} />;
            const on = took === x;
            if (onTake)
              return (
                <button type="button" key={x} class={on ? 'pick bk-cand is-on' : 'pick bk-cand'} aria-pressed={on} onClick={() => onTake(on ? null : x)}>
                  {label}
                </button>
              );
            // Nothing here to tap: a list, with the answer marked once there is one.
            return x === NOBODY && !on ? null : (
              <div key={x} class={on ? 'pick bk-cand is-on' : 'bk-cand bk-cand--said'}>
                {label}
              </div>
            );
          })}
        </div>
      </div>
      {children}
    </div>
  );
}

function Story({ s }: { s: TableState }) {
  const g = s.game;
  const outs = g.out.flatMap((o, seat) => (o ? [seat] : []));
  const n = inCount(g);
  return (
    <div class="bk-main">
      <div class="bk-sky bk-sand bk-story">
        <h1 class="big">{t('bunker.finale.story')}</h1>
        <p class="bk-tell">{t('bunker.finale.storyYears', { title: g.cat.title, years: tn('bunker.briefing.yearsCount', g.cat.years) })}</p>
        <ul class="bk-story__threats">
          {g.threat.map((text, i) => {
            const took = g.finale?.took[i] ?? null;
            return (
              <li key={i}>
                {stop(text)}
                {took !== null && <b>{took === NOBODY ? t('bunker.finale.tookNobody') : t('bunker.finale.tookOn', { who: who(s, took) })}</b>}
              </li>
            );
          })}
        </ul>
        {outs.length > 0 && <p class="bk-story__out">{t('bunker.finale.outside')}</p>}
      </div>
      <Burrow places={g.places} up={g.n - n} asleep={n} />
    </div>
  );
}
