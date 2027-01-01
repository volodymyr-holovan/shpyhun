/**
 * The public screens of «Бункер» that lie in the middle of the table: the briefing, the round start,
 * the discussion with a player to a page, the board and the re-check picker
 * (docs/concepts/09-bunker.md §2.3, §2.5, §2.7–§2.9).
 */
import { useEffect, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { IconButton, Sheet } from '../../../../core/ui/components';
import { NextButton } from '../../../../core/ui/deal';
import { haptic, primeAudio } from '../../../../core/ui/device';
import { t, tn } from '../../../../core/i18n';
import { courseOf } from './course';
import { doneThisRound, exclusionsLeft, hiddenCats, inCount, inSeats, isPublic, nextRound, openVote, roundsOf, startDeal, type BunkerGame } from '../../logic/engine';
import { exclusionsIn, featuresThrough, speakingOrder } from '../../logic/rules';
import { circleStart, type OfflineState } from '../../logic/offline';
import { TRAIT_CATS } from '../../content/lint';
import { act, actGame, setup } from '../../state/store';
import { Burrow } from '../../burrow';
import { TableClock } from './clock';
import { Audit, Band, called, Cards, catLabel, Fit, LookPair, publicCats, seatNo, told, useFitCards, who, type TableState } from './parts';

/* ─────────────────────────── Briefing ─────────────────────────── */

export function Briefing({ s, onMenu }: { s: OfflineState; onMenu: () => void }) {
  return (
    <div class="play bk-top bk-briefing">
      <Band meta={t('bunker.cats.catastrophe')} onMenu={onMenu} />
      <BriefingBody g={s.game} />
      <div class="dock">
        <NextButton onTap={() => actGame(startDeal)}>{t('bunker.briefing.deal')}</NextButton>
      </div>
    </div>
  );
}

/** What happened above, and how many places there are below (offline and online). */
export function BriefingBody({ g }: { g: BunkerGame }) {
  return (
    <div class="bk-main">
      <div class="bk-sky bk-sand">
        <h1 class="bk-cat">
          <Fit text={g.cat.title} max={76} min={26} />
        </h1>
        <p class="bk-tell">{g.cat.text}</p>
        <p class="bk-tell">
          <b>{t('bunker.briefing.years', { years: tn('bunker.briefing.yearsCount', g.cat.years) })}</b>
        </p>
      </div>
      <Burrow places={g.places} up={g.n} />
      <div class="bk-below">
        <PlacesLine g={g} />
        <p class="bk-tell bk-aim">{t('bunker.briefing.aim')}</p>
      </div>
    </div>
  );
}

/** «Місць 3, а вас 6.» */
export function PlacesLine({ g }: { g: BunkerGame }) {
  const n = inCount(g);
  return <p class="bk-places">{t(n > g.places ? 'bunker.briefing.places' : 'bunker.briefing.placesFull', { places: g.places, n })}</p>;
}

/* ─────────────────────────── Round start ─────────────────────────── */

export function RoundStart({ s, onMenu, onBoard, onMine }: { s: OfflineState; onMenu: () => void; onBoard: () => void; onMine: () => void }) {
  const g = s.game;
  return (
    <div class="play bk-top bk-roundstart">
      <Band course={courseOf(s)} meta={t('bunker.round.title', { n: g.round, total: roundsOf(g) })} onMenu={onMenu} />
      <RoundBody s={s}>
        <Audit s={s} />
      </RoundBody>
      <div class="dock">
        <LookPair onBoard={onBoard} onMine={onMine} />
        <NextButton
          onTap={() => {
            primeAudio(); // in round 1 the first speech clock starts with the next screen
            act(circleStart);
          }}
        >
          {t('bunker.round.start')}
        </NextButton>
      </div>
    </div>
  );
}

/** What the bunker turned out to have, who is still in, who begins (offline and online). */
export function RoundBody({ s, children }: { s: TableState; children?: ComponentChildren }) {
  const g = s.game;
  const fresh = g.feat.slice(featuresThrough(g.round - 1, roundsOf(g)), g.featShown);
  const out = exclusionsIn(g.plan, g.round);
  // The starter may have left the game at this very screen: the next one in begins.
  const first = speakingOrder(g.n, g.starter, (x) => g.out[x] === null)[0] ?? g.starter;
  return (
    <div class="bk-main">
      <div class="bk-sky bk-sand">
        {fresh.length > 0 && (
          <>
            <h1 class="bk-found">{t('bunker.round.found')}</h1>
            <ul class={fresh.length > 1 ? 'bk-feats bk-feats--two' : 'bk-feats'}>
              {fresh.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          </>
        )}
      </div>
      <Burrow places={g.places} up={inCount(g)} />
      <div class="bk-below">
        <PlacesLine g={g} />
        <p class="bk-tell">
          <b>{t('bunker.round.starts', { who: called(s, first) })}</b> {out > 0 ? tn('bunker.round.votes', out, { bare: true }) : t('bunker.round.noVote')}
        </p>
        {children}
      </div>
    </div>
  );
}

/* ─────────────────────────── Discussion ─────────────────────────── */

/** What the discussion leads to. */
function afterTalk(g: BunkerGame): { label: string; run: () => void } {
  if (exclusionsLeft(g) > 0) return { label: t('bunker.talk.vote'), run: () => actGame(openVote) };
  const last = g.round >= roundsOf(g) || inCount(g) <= g.places;
  return { label: last ? t('bunker.talk.toFinale') : t('bunker.talk.nextRound'), run: () => actGame(nextRound) };
}

/** Everybody has one open card, the profession: all of them at once, to compare. Later the pager. */
export function Pages(p: { s: TableState; start: number }) {
  const g = p.s.game;
  const ins = inSeats(g);
  if (ins.some((x) => publicCats(g, x).length > 1)) return <Pager {...p} />;
  return (
    <section class="bk-scroll bk-all">
      <ul class={ins.length > 5 ? 'bk-ins bk-ins--two' : 'bk-ins'}>
        {ins.map((x) => (
          <li key={x}>
            <SeatLabel s={p.s} seat={x} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Those still in, a player to a page, for the middle of the table: only what is open, and in words how
 * much is not. The halves of the card turn the page too, so nobody has to aim (offline and online).
 */
function Pager({ s, start }: { s: TableState; start: number }) {
  const g = s.game;
  const ins = inSeats(g);
  const [at, setAt] = useState(start);
  // Whoever was on the page may have left the game: the next one takes the place.
  const place = (seat: number) => Math.max(0, ins.indexOf(ins.find((x) => x >= seat) ?? ins[0] ?? 0));
  const i = place(at);
  const seat = ins[i] ?? 0;
  const move = (d: number) => {
    haptic(4);
    // From where it is now, not from where it was when this was drawn: a key may come before the next drawing is settled.
    setAt((now) => ins[(place(now) + d + ins.length) % ins.length] ?? 0);
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.documentElement.classList.contains('has-layer')) return;
      if (e.key === 'ArrowLeft') move(-1);
      if (e.key === 'ArrowRight') move(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ins.length]);
  const ref = useFitCards<HTMLElement>([seat, g], 34);
  const left = hiddenCats(g, seat).length;
  return (
    <div class="bk-pages">
      <div class="bk-pages__head">
        <IconButton icon="back" label={t('bunker.talk.prev')} class="icon-btn--tone" onClick={() => move(-1)} />
        <p class="bk-pages__who">
          <span class="bk-pages__name" dir="auto">
            {called(s, seat)}
          </span>
          <span class="bk-pages__count">{t('bunker.talk.count', { i: i + 1, n: ins.length })}</span>
        </p>
        <IconButton icon="back" label={t('bunker.talk.next')} class="icon-btn--tone bk-flip" onClick={() => move(1)} />
      </div>
      <section
        class="bk-card bk-pages__page"
        ref={ref}
        key={seat}
        aria-live="polite"
        onClick={(e) => {
          const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
          move(e.clientX < r.left + r.width / 2 ? -1 : 1);
        }}
      >
        <Cards g={g} seat={seat} cats={publicCats(g, seat)} />
        {left > 0 && <p class="bk-left">{t('bunker.talk.hiddenLeft', { n: left })}</p>}
      </section>
    </div>
  );
}

export function Talk({ s, onMenu, onBoard, onMine }: { s: OfflineState; onMenu: () => void; onBoard: () => void; onMine: () => void }) {
  const g = s.game;
  const next = afterTalk(g);
  const time = setup.value.discussion;
  return (
    <div class="play bk-talk">
      <Band
        course={courseOf(s)}
        meta={t('bunker.round.title', { n: g.round, total: roundsOf(g) })}
        clock={time > 0 && <TableClock scene={`d${g.round}.${doneThisRound(g)}`} seconds={time} label={t('bunker.clock.discussion')} />}
        onMenu={onMenu}
      />
      <div class="bk-main">
        <Pages s={s} start={g.starter} />
        <Audit s={s} />
      </div>
      <div class="dock">
        <LookPair onBoard={onBoard} onMine={onMine} />
        <NextButton onTap={next.run}>{next.label}</NextButton>
      </div>
    </div>
  );
}

/* ─────────────────────────── Board ─────────────────────────── */

/** Everything open so far, for a look back: those in, what the bunker has, those out. */
export function BoardSheet({ s, open, onClose, allOpen }: { s: TableState; open: boolean; onClose: () => void; allOpen?: boolean }) {
  const g = s.game;
  const feats = g.feat.slice(0, g.featShown);
  const outs = g.out.flatMap((o, seat) => (o ? [seat] : []));
  const person = (seat: number) => {
    const cats = TRAIT_CATS.map((_, c) => c).filter((c) => allOpen || isPublic(g, seat, c));
    const rest = cats.filter((c) => c > 1);
    const o = g.out[seat];
    return (
      <li key={seat} class="bk-person">
        <h4>{allOpen && !isPublic(g, seat, 0) ? called(s, seat) : who(s, seat)}</h4>
        {o && <p class="note">{t(o.why === 'vote' ? 'bunker.talk.out' : 'bunker.talk.left', { n: o.r })}</p>}
        {cats.includes(1) && <p>{g.d[seat]![1]}</p>}
        {rest.map((c) => (
          <p key={c}>
            <span>{catLabel(c)}:</span> {g.d[seat]![c]}
          </p>
        ))}
      </li>
    );
  };
  return (
    <Sheet open={open} onClose={onClose} title={allOpen ? t('bunker.board.allTitle') : t('bunker.board.title')} wide>
      <div class="bk-board">
        {feats.length > 0 && (
          <p class="bk-board__feats">
            <b>{t('bunker.board.features')}:</b> {told(feats)}
          </p>
        )}
        <ol class="bk-people">{inSeats(g).map(person)}</ol>
        {outs.length > 0 && (
          <>
            <h3 class="block__title">{t('bunker.board.out')}</h3>
            <ol class="bk-people">{outs.map(person)}</ol>
          </>
        )}
      </div>
    </Sheet>
  );
}

/** Seats to pick from: the name, and the profession once it is known. */
export function SeatPicks({ s, seats, on, onPick, class: cls }: { s: TableState; seats: readonly number[]; on?: (seat: number) => boolean; onPick: (seat: number) => void; class?: string }) {
  return (
    <div class={cls ? `pick-grid ${cls}` : 'pick-grid'}>
      {seats.map((seat) => (
        <button type="button" class={on?.(seat) ? 'pick is-on' : 'pick'} aria-pressed={on ? on(seat) : undefined} key={seat} onClick={() => onPick(seat)}>
          <SeatLabel s={s} seat={seat} />
        </button>
      ))}
    </div>
  );
}

export function SeatLabel({ s, seat }: { s: TableState; seat: number }) {
  const prof = isPublic(s.game, seat, 0) ? s.game.d[seat]![0] : null;
  return (
    <>
      <span class="bk-seat__name" dir="auto">
        {called(s, seat)}
      </span>
      {prof && <span class="bk-seat__prof">{prof}</span>}
    </>
  );
}

/** «Чиє досьє?» */
export function WhoSheet({ s, open, onClose, onPick }: { s: OfflineState; open: boolean; onClose: () => void; onPick: (seat: number) => void }) {
  return (
    <Sheet open={open} onClose={onClose} title={t('bunker.recheck.pick')}>
      <p class="note">{t('bunker.recheck.pickNote')}</p>
      <SeatPicks s={s} seats={s.game.d.map((_, seat) => seat)} onPick={onPick} />
    </Sheet>
  );
}

/** A dossier that is open to everybody: a player who went out. */
export function OpenDossier({ s, seat, children }: { s: TableState; seat: number; children?: ComponentChildren }) {
  const ref = useFitCards<HTMLElement>([s.game.d, seat], 34);
  return (
    <section class="bk-card bk-opened" ref={ref} aria-label={seatNo(seat)}>
      {children}
      <Cards g={s.game} seat={seat} />
    </section>
  );
}
