/**
 * The secret moments of «Бункер»: the dossier deal (A → B → A′, docs/concepts/05-deal-flow-v2.md),
 * the turn (cover → private picker → public card) and the public re-check (§2.4, §2.6, §2.9).
 *
 * A private dossier is on screen only while <html> has .role-open (dropped synchronously on hide),
 * a cover always comes before it and a public card always after it.
 */
import type { ComponentChildren } from 'preact';
import { keyboardUser } from '../../../../core/ui/taps';
import { useEffect, useRef, useState } from 'preact/hooks';
import { GuardedButton, HANDOVER_GUARD_MS, NextButton, PASS_AFTER_RELEASE_MS, PASS_MIN_VIEW_MS, PassButton, RevealPad, useReveal } from '../../../../core/ui/deal';
import { haptic, primeAudio } from '../../../../core/ui/device';
import { t, tn } from '../../../../core/i18n';
import { roundOf } from '../../../../core/ui/course';
import { CAT, hiddenCats, inCount, revealsDue, roundsOf, type BunkerGame } from '../../logic/engine';
import { nextSpeaker } from '../../logic/rules';
import { dealHide, dealOpen, dealPass, recheck, turnCommit, turnHide, turnNext, turnOpen, type OfflineState } from '../../logic/offline';
import { act, setup } from '../../state/store';
import { Asleep } from '../../drawings';
import { Burrow } from '../../burrow';
import { TableClock } from './clock';
import { Band, called, Cards, catLabel, Fit, listed, useFitCards, who, type TableState } from './parts';

/** Arm time of a pass/commit button: the card visible 600 ms and the opening finger lifted 200 ms. */
export function armAfterOpen(r: ReturnType<typeof useReveal>): number | null {
  if (!r.shown || r.shownAt === null || r.releasedAt === null) return null;
  return Math.max(r.shownAt + PASS_MIN_VIEW_MS, r.releasedAt + PASS_AFTER_RELEASE_MS);
}

/** Calls `onHidden` when an open card closes by itself (blur, idle, capture), not on mount. */
export function useOnHidden(shown: boolean, onHidden: () => void) {
  const was = useRef(false);
  useEffect(() => {
    if (shown) was.current = true;
    else if (was.current) {
      was.current = false;
      onHidden();
    }
  }, [shown]);
}

/** Keyboard users: focus follows the card and the next pad. */
export function useKeyboardFocus(shown: boolean, card: { current: HTMLElement | null }) {
  useEffect(() => {
    if (!keyboardUser()) return;
    if (shown) card.current?.focus({ preventScroll: true });
    else (document.querySelector('.deal__controls .reveal-pad') as HTMLElement | null)?.focus({ preventScroll: true });
  }, [shown]);
}

/* ─────────────────────────── The two faces ─────────────────────────── */

/** The back of a dossier: whose it is, and that nobody else looks. The sleeper is cut out of it. */
export function Cover({ name, hint }: { name: string; hint: string }) {
  return (
    <section class={name.length > 12 ? 'role-card role-card--cover bk-cover bk-cover--long' : 'role-card role-card--cover bk-cover'}>
      <svg class="bk-cover__art" viewBox="-54 -58 112 58" preserveAspectRatio="xMaxYMax meet" aria-hidden="true" style={{ '--paper': 'var(--ground)' } as never}>
        <Asleep x={0} y={0} cut="var(--card-back)" />
      </svg>
      <div class="cover__name">
        <Fit text={name} max={112} min={34} />
      </div>
      <p class="cover__hint">{hint}</p>
    </section>
  );
}

/** The whole dossier for its owner. Lives inside .deal__card, so it is gone with .role-open. */
export function OwnCards({ g, seat, name }: { g: BunkerGame; seat: number; name: string }) {
  const ref = useFitCards<HTMLElement>([g.d, seat]);
  return (
    <section class="role-card bk-dossier" ref={ref}>
      <p class="role-card__who">{t('bunker.deal.forYou', { who: name })}</p>
      <Cards g={g} seat={seat} />
    </section>
  );
}

/* ─────────────────────────── Deal ─────────────────────────── */

export function Deal({ s, onMenu }: { s: OfflineState; onMenu: () => void }) {
  const g = s.game;
  const i = s.dealIdx;
  const n = g.n;
  const last = i === n - 1;
  const [arrivedAt] = useState(() => performance.now());
  const r = useReveal({ persist: true, onShow: () => act(dealOpen), disabledUntil: arrivedAt + HANDOVER_GUARD_MS });
  useOnHidden(r.shown, () => act(dealHide));
  const cardRef = useRef<HTMLDivElement>(null);
  useKeyboardFocus(r.shown, cardRef);
  const seen = s.dealView !== 'cover';
  const next = last ? '' : called(s, i + 1);

  const pass = () => {
    r.hide(); // synchronous: the class goes before the next frame
    haptic(8);
    act(dealPass);
  };
  const passButton = (
    <PassButton
      armAt={r.shown ? armAfterOpen(r) : seen ? r.hiddenAt + HANDOVER_GUARD_MS : null}
      word={last ? t('bunker.deal.hideWord') : t('bunker.deal.passWord')}
      sub={last ? t('bunker.deal.hideSub') : t('bunker.deal.passSub', { who: next })}
      aria={last ? t('bunker.deal.hideAria') : t('bunker.deal.passAria', { who: next })}
      onPass={pass}
    />
  );
  return (
    <div class={`play bk-top deal deal--${r.shown ? 'open' : seen ? 'seen' : 'cover'}`}>
      <Band
        course={roundOf(Array.from({ length: n }, (_, k) => called(s, k)), i)}
        still={r.shown}
        meta={t('bunker.deal.count', { index: i + 1, total: n })}
        aria={t('bunker.deal.countLabel', { index: i + 1, total: n })}
        onMenu={() => {
          r.hide();
          onMenu();
        }}
      />
      {/* Somebody comes up to the holes with every dossier that has been read. */}
      <Burrow places={g.places} up={n} landed={i} />
      <div class="deal__stage">
        {r.shown ? (
          <div class="deal__card" ref={cardRef} tabIndex={-1}>
            <OwnCards g={g} seat={i} name={called(s, i)} />
          </div>
        ) : (
          <Cover name={called(s, i)} hint={seen ? t('bunker.deal.hintHidden') : t('bunker.deal.hintOthers')} />
        )}
      </div>
      {/* One fixed-height zone in the thumb area for all three states: nothing moves when the card opens. */}
      <div class="deal__controls">
        {r.shown ? (
          passButton
        ) : seen ? (
          <>
            <RevealPad strip pad={r.padProps} shown={false} pressing={r.pressing} word={t('bunker.deal.again')} />
            {passButton}
          </>
        ) : (
          <RevealPad pad={r.padProps} shown={false} pressing={r.pressing} word={t('bunker.deal.open')} />
        )}
      </div>
    </div>
  );
}

/* ─────────────────────────── Turn ─────────────────────────── */

/** The speaker's turn: round 1 is the public card only; later rounds go cover → private → public. */
export function Turn({ s, onMenu, onBoard }: { s: OfflineState; onMenu: (skip: boolean) => void; onBoard: () => void }) {
  const g = s.game;
  const view = g.round === 1 ? 'public' : s.turnView;
  const key = `${g.round}-${g.turn}`;
  if (view === 'public') return <PublicCard s={s} onBoard={onBoard} onMenu={() => onMenu(false)} key={`open-${key}`} />;
  return (
    <TurnPicker
      key={key}
      g={g}
      name={called(s, g.turn)}
      hidden={(shown) => s.turnView === 'hidden' || (s.turnView === 'private' && !shown)}
      hiddenHint={t('bunker.deal.hintHidden')}
      band={(hide) => (
        <Band
          meta={t('bunker.round.title', { n: g.round, total: roundsOf(g) })}
          onMenu={() => {
            hide();
            onMenu(true);
          }}
        />
      )}
      onOpen={() => act(turnOpen)}
      onHide={() => act(turnHide)}
      onCommit={(cats) => {
        primeAudio(); // the speech clock starts with the public card
        act((x) => turnCommit(x, cats));
      }}
      onNothing={() => act(turnNext)}
    />
  );
}

export interface TurnPickerProps {
  /** The game with the speaker's own dossier in it. */
  g: BunkerGame;
  /** What is written on the cover. */
  name: string;
  /** Opened before and hidden again without a commit. */
  hidden: (shown: boolean) => boolean;
  /** Under the name once it was hidden (offline: the next look is counted publicly). */
  hiddenHint: string;
  band: (hide: () => void) => ComponentChildren;
  onOpen?: () => void;
  onHide: () => void;
  onCommit: (cats: number[]) => void;
  onNothing: () => void;
}

/** The speaker's private moment: the cover, then the closed cards to pick from, then the commit (offline and online). */
export function TurnPicker({ g, name, hidden: hiddenWhen, hiddenHint, band, onOpen, onHide, onCommit, onNothing }: TurnPickerProps) {
  const seat = g.turn;
  const due = revealsDue(g, seat);
  const [arrivedAt] = useState(() => performance.now());
  const r = useReveal({ persist: true, onShow: () => onOpen?.(), disabledUntil: arrivedAt + HANDOVER_GUARD_MS });
  useOnHidden(r.shown, onHide);
  const [picked, setPicked] = useState<number[]>([]);
  const [completeAt, setCompleteAt] = useState<number | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  useKeyboardFocus(r.shown, cardRef);
  const hidden = hiddenWhen(r.shown);
  const closed = hiddenCats(g, seat);
  const fitRef = useFitCards<HTMLElement>([r.shown, seat, g.d]);

  const toggle = (c: number) => {
    const next = picked.includes(c) ? picked.filter((x) => x !== c) : picked.length < due ? [...picked, c] : due === 1 ? [c] : picked;
    setPicked(next);
    setCompleteAt(next.length === due ? performance.now() : null);
  };
  const hide = () => {
    r.hide();
    setPicked([]);
    setCompleteAt(null);
  };
  const commit = () => {
    const cats = [...picked].sort((a, b) => a - b);
    r.hide(); // the dossier leaves the screen before the public card renders
    haptic(8);
    onCommit(cats);
  };
  const base = armAfterOpen(r);
  const left = due - picked.length;

  return (
    <div class={`play deal bk-turn deal--${r.shown ? 'open' : hidden ? 'seen' : 'cover'}`}>
      {band(r.hide)}
      <div class="deal__stage">
        {r.shown ? (
          <div class="deal__card" ref={cardRef} tabIndex={-1}>
            <section class="role-card bk-dossier bk-picker" ref={fitRef} role="group" aria-label={tn('bunker.turn.pick', due, { bare: true })}>
              {closed.map((c) => (
                <button type="button" key={c} class={picked.includes(c) ? 'bk-trait bk-pick is-on' : 'bk-trait bk-pick'} aria-pressed={picked.includes(c)} onClick={() => toggle(c)}>
                  <span class="bk-pick__label">{catLabel(c)}</span>
                  <span class="bk-pick__value">{g.d[seat]![c]}</span>
                </button>
              ))}
            </section>
          </div>
        ) : (
          <Cover name={name} hint={hidden ? hiddenHint : t('bunker.deal.hintOthers')} />
        )}
      </div>
      <div class="deal__controls">
        {r.shown ? (
          <>
            {/* Guarded too: the tap that opened the dossier lands here once the pad is gone. */}
            <GuardedButton armAt={base} class="btn btn--block bk-hide" onTap={hide}>
              {t('bunker.turn.hide')}
            </GuardedButton>
            <GuardedButton
              armAt={base !== null && completeAt !== null ? Math.max(base, completeAt) : null}
              class="pass bk-commit"
              onTap={commit}
              aria={left ? tn('bunker.turn.pick', left, { bare: true }) : t('bunker.turn.reveal', { cats: listed([...picked].sort((a, b) => a - b).map(catLabel)) })}
            >
              <span class="pass__word">{left ? tn('bunker.turn.pick', left, { bare: true }) : t('bunker.turn.revealWord')}</span>
            </GuardedButton>
          </>
        ) : due === 0 ? (
          <NextButton onTap={onNothing}>{t('bunker.finale.next')}</NextButton>
        ) : (
          <RevealPad pad={r.padProps} shown={false} pressing={r.pressing} word={hidden ? t('bunker.deal.again') : t('bunker.deal.open')} />
        )}
      </div>
    </div>
  );
}

/* ─────────────────────────── Public card ─────────────────────────── */

/** What the speaker of this round has opened, as large as the table needs it (offline and online). */
export function PublicCardBody({ s }: { s: TableState }) {
  const g = s.game;
  const seat = g.turn;
  const cats = g.round === 1 ? [CAT.profession] : g.shown[seat]!.flatMap((r, c) => (r === g.round ? [c] : []));
  return (
    <section class="bk-card bk-open">
      {/* In round 1 the profession is the card itself, so the name stands alone. */}
      <p class="bk-open__who">{g.round === 1 ? called(s, seat) : who(s, seat)}</p>
      {cats.length === 0 && <p class="bk-open__none">{t('bunker.turn.nothing')}</p>}
      {cats.map((c) => (
        <div class="bk-open__card" key={c}>
          {g.round > 1 && <p class="bk-open__what">{catLabel(c)}</p>}
          <div class="bk-open__value">
            <Fit text={g.d[seat]![c]!} max={cats.length === 1 ? 92 : 58} min={20} />
          </div>
        </div>
      ))}
      {g.round === 1 && seat === g.starter && <p class="bk-open__first">{t('bunker.turn.first')}</p>}
    </section>
  );
}

function PublicCard({ s, onBoard, onMenu }: { s: OfflineState; onBoard: () => void; onMenu: () => void }) {
  const g = s.game;
  const seat = g.turn;
  const next = nextSpeaker(g.n, g.starter, seat, (x) => g.out[x] === null);
  const advance = () => {
    primeAudio();
    haptic(8);
    act(turnNext);
  };
  const speech = setup.value.speech;
  return (
    <div class="play bk-public">
      <Band
        meta={t('bunker.round.title', { n: g.round, total: roundsOf(g) })}
        clock={speech > 0 && <TableClock scene={`t${g.round}.${seat}`} seconds={speech} label={t('bunker.clock.speech')} />}
        onMenu={onMenu}
      />
      <div class="bk-stage">
        <PublicCardBody s={s} />
      </div>
      <div class="dock">
        {(g.round > 1 || inCount(g) < g.n) && (
          <NextButton kind="secondary" onTap={onBoard}>
            {t('bunker.round.board')}
          </NextButton>
        )}
        <NextButton onTap={advance}>{next === null ? t('bunker.turn.toDiscussion') : t('bunker.turn.next', { who: called(s, next) })}</NextButton>
      </div>
    </div>
  );
}

/* ─────────────────────────── Re-check ─────────────────────────── */

/** «Моє досьє» → this dossier's cover → «Відкрити досьє» (counted publicly) → read-only → «Сховати». */
export function Recheck({ s, seat, onDone }: { s: OfflineState; seat: number; onDone: () => void }) {
  const [arrivedAt] = useState(() => performance.now());
  const r = useReveal({ persist: true, onShow: () => act((x) => recheck(x, seat)), disabledUntil: arrivedAt + HANDOVER_GUARD_MS });
  const cardRef = useRef<HTMLDivElement>(null);
  useKeyboardFocus(r.shown, cardRef);
  const done = () => {
    r.hide();
    onDone();
  };
  return (
    <div class={`play deal bk-recheck deal--${r.shown ? 'open' : 'cover'}`}>
      <Band meta="" />
      <div class="deal__stage">
        {r.shown ? (
          <div class="deal__card" ref={cardRef} tabIndex={-1}>
            <OwnCards g={s.game} seat={seat} name={called(s, seat)} />
          </div>
        ) : (
          <Cover name={called(s, seat)} hint={t('bunker.recheck.hint', { who: called(s, seat) })} />
        )}
      </div>
      <div class="deal__controls">
        {r.shown ? (
          <GuardedButton armAt={armAfterOpen(r)} class="pass bk-hidebtn" onTap={done}>
            <span class="pass__word">{t('bunker.recheck.hide')}</span>
          </GuardedButton>
        ) : (
          <>
            <NextButton kind="secondary" onTap={done}>
              {t('core.common.back')}
            </NextButton>
            <RevealPad pad={r.padProps} shown={false} pressing={r.pressing} word={t('bunker.deal.open')} />
          </>
        )}
      </div>
    </div>
  );
}
