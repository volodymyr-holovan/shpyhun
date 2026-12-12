/**
 * The public screens of «Бункер» that lie in the middle of the table: the briefing, the round start,
 * the discussion pager, «Слово тим, хто поза бункером», the board and the re-check picker
 * (docs/concepts/09-bunker.md §2.3, §2.5, §2.7–§2.10).
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { Button, Sheet } from '../../../../core/ui/components';
import { haptic } from '../../../../core/ui/device';
import { t, tn } from '../../../../core/i18n';
import { exclusionsLeft, inCount, isPublic, openVote, openWord, nextRound, roundsOf, startDeal, votedOut, type BunkerGame } from '../../logic/engine';
import { exclusionsIn, featuresThrough, speakingOrder, voteRounds } from '../../logic/rules';
import { circleStart, type OfflineState } from '../../logic/offline';
import { TRAIT_CATS } from '../../content/lint';
import { act, actGame, modulesLine, setup } from '../../state/store';
import { Audit, Band, catLabel, clock, DossierRows, Places, RecordCard, seatNo, who, type TableState } from './parts';

/* ─────────────────────────── Briefing ─────────────────────────── */

export function Briefing({ s, onMenu }: { s: OfflineState; onMenu: () => void }) {
  return (
    <div class="bk-screen bk-briefing">
      <Band meta={t('bunker.cats.catastrophe')} onMenu={onMenu} />
      <BriefingBody g={s.game} modules={modulesLine()} />
      <div class="bk-dock">
        <Button kind="primary" size="lg" block onClick={() => actGame(startDeal)}>
          {t('bunker.briefing.deal')}
        </Button>
      </div>
    </div>
  );
}

/** The places, the catastrophe, the vote plan and the modules (offline and online). */
export function BriefingBody({ g, modules }: { g: BunkerGame; modules: string }) {
  const rounds = voteRounds(g.plan);
  return (
    <div class="bk-body">
      <Places g={g} />
      <RecordCard head={t('bunker.cats.catastrophe')} kind="public" class="bk-cat">
        <h2 class="bk-cat__title">{g.cat.title}</h2>
        <p class="bk-cat__text">{g.cat.text}</p>
        <p class="bk-cat__years">{t('bunker.logic.underground', { years: tn('bunker.logic.years', g.cat.years) })}</p>
      </RecordCard>
      <ul class="bk-facts">
        <li>{t('bunker.briefing.votes', { rounds: `${tn('bunker.briefing.roundWord', rounds.length, { bare: true })} ${rounds.join(', ')}` })}</li>
        <li>{modules}</li>
      </ul>
      <p class="bk-guide">{t('bunker.briefing.guide')}</p>
    </div>
  );
}

/* ─────────────────────────── Round start ─────────────────────────── */

export function RoundStart({ s, onMenu, onBoard, onMine }: { s: OfflineState; onMenu: () => void; onBoard: () => void; onMine: () => void }) {
  const g = s.game;
  const [arrivedAt] = useState(() => performance.now());
  return (
    <div class="bk-screen bk-roundstart">
      <Band meta={t('bunker.round.title', { n: g.round, total: roundsOf(g) })} onMenu={onMenu} />
      <RoundBody s={s}>
        <Audit s={s} />
      </RoundBody>
      <div class="bk-dock">
        <div class="bk-dock__pair">
          <Button kind="ghost" onClick={onBoard}>
            {t('bunker.round.board')}
          </Button>
          <Button kind="ghost" onClick={onMine}>
            {t('bunker.round.mine')}
          </Button>
        </div>
        <Button
          kind="primary"
          size="lg"
          block
          onClick={() => {
            // A double tap on the previous screen's button must not start the circle.
            if (performance.now() - arrivedAt < 450) return;
            act(circleStart);
          }}
        >
          {t('bunker.round.start')}
        </Button>
      </div>
    </div>
  );
}

/** The places, the new features, the vote plan and who begins (offline and online). */
export function RoundBody({ s, children }: { s: TableState; children?: ComponentChildren }) {
  const g = s.game;
  const fresh = g.feat.slice(featuresThrough(g.round - 1, roundsOf(g)), g.featShown);
  const out = exclusionsIn(g.plan, g.round);
  // The starter may have left the game at this very screen: the next one in begins.
  const first = speakingOrder(g.n, g.starter, (x) => g.out[x] === null)[0] ?? g.starter;
  return (
    <div class="bk-body">
      <Places g={g} />
      {fresh.length > 0 && (
        <section class="bk-found">
          <p class="bk-kicker">{t('bunker.round.found')}</p>
          <ul>
            {fresh.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </section>
      )}
      <p class={out > 0 ? 'bk-voteline is-vote' : 'bk-voteline'}>{out > 0 ? t('bunker.round.oneOut', { n: out }) : t('bunker.round.noVote')}</p>
      <p class="bk-starts">{t('bunker.round.starts', { who: who(s, first) })}</p>
      {children}
    </div>
  );
}

/* ─────────────────────────── Discussion pager ─────────────────────────── */

/** Shrink the page's values (a CSS variable) until the page fits its box: one player per screen, no scrolling. */
function useFitPage(deps: unknown[]) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      // Bigger on tablets and tall phones: the page is read from the middle of the table.
      let size = el.clientHeight > 620 ? 40 : el.clientHeight > 480 ? 32 : 28;
      el.style.setProperty('--bk-v', `${size}px`);
      while (size > 14 && el.scrollHeight > el.clientHeight + 1) {
        size -= 1;
        el.style.setProperty('--bk-v', `${size}px`);
      }
    };
    fit();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fit) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, deps);
  return ref;
}

function useCountdown(totalMs: number): number | null {
  const [left, setLeft] = useState(totalMs);
  useEffect(() => {
    if (totalMs <= 0) return;
    const end = Date.now() + totalMs;
    let buzzed = false;
    const id = setInterval(() => {
      const l = Math.max(0, end - Date.now());
      setLeft(l);
      if (l === 0 && !buzzed) {
        buzzed = true;
        haptic([200, 100, 200]);
        clearInterval(id);
      }
    }, 250);
    return () => clearInterval(id);
  }, [totalMs]);
  return totalMs > 0 ? left : null;
}

/** The dock action after the discussion: the word, the vote, the next round or the finale. */
function afterDiscussion(g: BunkerGame): { label: string; run: () => void } {
  if (exclusionsLeft(g) > 0) {
    if (votedOut(g).length > 0) return { label: t('bunker.pager.word'), run: () => actGame(openWord) };
    return { label: t('bunker.pager.vote'), run: () => actGame(openVote) };
  }
  const last = g.round >= roundsOf(g) || inCount(g) <= g.places;
  return { label: last ? t('bunker.pager.toFinale') : t('bunker.pager.nextRound'), run: () => actGame(nextRound) };
}

/** One player per screen; the left half goes back, the right half on (offline and online). */
export function PagerPage({ s, seat, move }: { s: TableState; seat: number; move: (d: number) => void }) {
  const g = s.game;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.documentElement.classList.contains('has-layer')) return;
      if (e.key === 'ArrowLeft') move(-1);
      if (e.key === 'ArrowRight') move(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [g.n]);
  const ref = useFitPage([seat, g]);
  const o = g.out[seat];
  const rest = TRAIT_CATS.map((_, c) => c).filter((c) => c !== 0);
  const name = s.names[seat];
  const prof = isPublic(g, seat, 0) ? g.d[seat]![0]! : t('bunker.pager.hidden');
  return (
    <div
      class={['bk-pager', o && 'is-out'].filter(Boolean).join(' ')}
      onClick={(e) => {
        const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
        move(e.clientX < r.left + r.width / 2 ? -1 : 1);
      }}
      aria-live="polite"
    >
      <button type="button" class="bk-pager__hit bk-pager__hit--prev" aria-label={t('bunker.pager.prev')} onClick={(e) => (e.stopPropagation(), move(-1))} />
      <button type="button" class="bk-pager__hit bk-pager__hit--next" aria-label={t('bunker.pager.next')} onClick={(e) => (e.stopPropagation(), move(1))} />
      <div class="bk-pager__page" ref={ref} key={seat}>
        <p class="bk-pager__seat">
          {seatNo(seat)}
          {name && <span class="bk-pager__name">{name}</span>}
        </p>
        <p class="bk-pager__prof">{prof}</p>
        {o && <p class="bk-pager__out">{o.why === 'vote' ? t('bunker.pager.out', { n: o.r }) : t('bunker.pager.left', { n: o.r })}</p>}
        <dl class="bk-pager__rows">
          {rest.map((c) => {
            const open = isPublic(g, seat, c);
            return (
              <div class={open ? 'bk-prow' : 'bk-prow is-hidden'} key={c}>
                <dt>{catLabel(c)}</dt>
                <dd>{open ? g.d[seat]![c] : t('bunker.pager.hidden')}</dd>
              </div>
            );
          })}
        </dl>
      </div>
    </div>
  );
}

export function Pager({ s, onMenu, onBoard, onMine }: { s: OfflineState; onMenu: () => void; onBoard: () => void; onMine: () => void }) {
  const g = s.game;
  const [i, setI] = useState(() => g.starter);
  const seat = ((i % g.n) + g.n) % g.n;
  const move = (d: number) => {
    setI((x) => (x + d + g.n) % g.n);
    haptic(4);
  };
  const left = useCountdown(setup.value.discussion * 1000);
  const next = afterDiscussion(g);
  return (
    <div class="bk-screen bk-pagerscreen">
      <Band meta={left !== null ? (left > 0 ? t('bunker.pager.timer', { time: clock(left) }) : t('bunker.pager.timeUp')) : t('bunker.pager.title')} onMenu={onMenu}>
        <span class="bk-band__count">{t('bunker.pager.count', { i: seat + 1, n: g.n })}</span>
      </Band>
      <PagerPage s={s} seat={seat} move={move} />
      <Audit s={s} />
      <div class="bk-dock">
        <div class="bk-dock__pair">
          <Button kind="ghost" onClick={onBoard}>
            {t('bunker.round.board')}
          </Button>
          <Button kind="ghost" onClick={onMine}>
            {t('bunker.round.mine')}
          </Button>
        </div>
        <Button kind="primary" size="lg" block onClick={next.run}>
          {next.label}
        </Button>
      </div>
    </div>
  );
}

/* ─────────────────────────── «Слово тим, хто поза бункером» ─────────────────────────── */

export function WordBody({ s }: { s: TableState }) {
  const out = votedOut(s.game);
  return (
    <div class="bk-body">
      <h2 class="bk-title">{t('bunker.word.title')}</h2>
      <p class="bk-lead">{t('bunker.word.note')}</p>
      <ul class={out.length > 6 ? 'bk-seats bk-seats--two' : 'bk-seats'}>
        {out.map((seat) => (
          <li key={seat}>{who(s, seat)}</li>
        ))}
      </ul>
    </div>
  );
}

export function Word({ s, onMenu }: { s: OfflineState; onMenu: () => void }) {
  const g = s.game;
  return (
    <div class="bk-screen bk-word">
      <Band meta={t('bunker.round.title', { n: g.round, total: roundsOf(g) })} onMenu={onMenu} />
      <WordBody s={s} />
      <div class="bk-dock">
        <Button kind="primary" size="lg" block onClick={() => actGame(openVote)}>
          {t('bunker.word.vote')}
        </Button>
      </div>
    </div>
  );
}

/* ─────────────────────────── Board ─────────────────────────── */

/** The reference sheet: the catastrophe, the bunker so far, every player's public traits. */
export function BoardSheet({ s, open, onClose, allOpen }: { s: TableState; open: boolean; onClose: () => void; allOpen?: boolean }) {
  const g = s.game;
  const feats = g.feat.slice(0, g.featShown);
  return (
    <Sheet open={open} onClose={onClose} title={t('bunker.board.title')} wide>
      <div class="bk-board">
        <div class="bk-board__head">
          <p class="bk-board__cat">{g.cat.title}</p>
          <p class="bk-board__places">{t('bunker.briefing.placesLine', { places: g.places, in: inCount(g) })}</p>
          <p class="bk-board__k">{t('bunker.board.features')}</p>
          {feats.length ? (
            <ul class="bk-board__feats">
              {feats.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          ) : (
            <p class="bk-board__none">{t('bunker.board.none')}</p>
          )}
        </div>
        <ol class="bk-board__list">
          {g.d.map((d, seat) => {
            const o = g.out[seat];
            return (
              <li key={seat} class={o ? 'bk-board__p is-out' : 'bk-board__p'}>
                <p class="bk-board__who">{who(s, seat)}</p>
                {o && <p class="bk-board__out">{o.why === 'vote' ? t('bunker.pager.out', { n: o.r }) : t('bunker.pager.left', { n: o.r })}</p>}
                <ul>
                  {d.map((v, c) =>
                    c > 0 && (allOpen || isPublic(g, seat, c)) ? (
                      <li key={c}>
                        <span>{catLabel(c)}:</span> {v}
                      </li>
                    ) : null,
                  )}
                </ul>
              </li>
            );
          })}
        </ol>
      </div>
    </Sheet>
  );
}

/** «Чиє досьє?»: seat numbers and professions. */
export function WhoSheet({ s, open, onClose, onPick }: { s: OfflineState; open: boolean; onClose: () => void; onPick: (seat: number) => void }) {
  return (
    <Sheet open={open} onClose={onClose} title={t('bunker.recheck.pick')}>
      <div class="bk-whogrid">
        {s.game.d.map((_, seat) => (
          <button type="button" class="bk-who" key={seat} onClick={() => onPick(seat)}>
            {who(s, seat)}
          </button>
        ))}
      </div>
    </Sheet>
  );
}

/** The excluded player's dossier, all open (also used by the finale's board). */
export function OpenDossier({ s, seat }: { s: TableState; seat: number }) {
  return (
    <RecordCard head={t('bunker.deal.card', { seat: seatNo(seat) })} class="bk-opencard">
      <DossierRows g={s.game} seat={seat} mode="open" />
    </RecordCard>
  );
}
