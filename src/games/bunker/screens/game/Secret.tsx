/**
 * The secret moments of «Бункер»: the dossier deal (A → B → A′, docs/concepts/05-deal-flow-v2.md),
 * the turn (cover → private picker → public card) and the public re-check (§2.4, §2.6, §2.9).
 *
 * A private dossier is on screen only while <html> has .role-open (dropped synchronously on hide),
 * a cover always comes before it and a public card always after it.
 */
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Button } from '../../../../core/ui/components';
import { GuardedButton, HANDOVER_GUARD_MS, PASS_AFTER_RELEASE_MS, PASS_MIN_VIEW_MS, PassButton, RevealPad, keyboardUser, useReveal } from '../../../../core/ui/deal';
import { haptic } from '../../../../core/ui/device';
import { t } from '../../../../core/i18n';
import { CAT, hiddenCats, revealsDue, type BunkerGame } from '../../logic/engine';
import { nextSpeaker } from '../../logic/rules';
import { dealHide, dealOpen, dealPass, recheck, turnCommit, turnHide, turnNext, turnOpen, type OfflineState } from '../../logic/offline';
import { act, setup } from '../../state/store';
import { Band, catLabel, coverName, DossierRows, Fit, RecordCard, seatNo, useFitValues, who, type TableState } from './parts';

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
    else (document.querySelector('.bk-controls .reveal-pad') as HTMLElement | null)?.focus({ preventScroll: true });
  }, [shown]);
}

/* ─────────────────────────── Cover ─────────────────────────── */

export function Cover({ seat, head, lead, hero, note }: { seat: number; head: string; lead: string; hero: string; note: string }) {
  return (
    <RecordCard head={head} kind="cover" class="bk-cover">
      <p class="bk-cover__lead">{lead}</p>
      <div class="bk-cover__hero" data-seat={seat}>
        <Fit text={hero} max={112} min={36} />
      </div>
      <p class="bk-cover__note">{note}</p>
    </RecordCard>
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
  const nextWho = last ? '' : coverName(s, i + 1);

  const pass = () => {
    r.hide(); // synchronous: the class goes before the next frame
    haptic(8);
    act(dealPass);
  };
  const armAt = r.shown ? armAfterOpen(r) : seen ? r.hiddenAt + HANDOVER_GUARD_MS : null;
  const passButton = (
    <PassButton
      armAt={armAt}
      word={last ? t('bunker.deal.hideWord') : t('bunker.deal.passWord')}
      sub={last ? t('bunker.deal.lastSub') : t('bunker.deal.passSub', { who: nextWho })}
      aria={last ? t('bunker.deal.hideAria') : t('bunker.deal.passAria', { who: nextWho })}
      onPass={pass}
    />
  );
  const state = r.shown ? 'open' : seen ? 'seen' : 'cover';
  return (
    <div class={`bk-secretflow bk-deal bk-deal--${state}`}>
      <Band
        meta={t('bunker.deal.count', { index: i + 1, total: n })}
        aria={t('bunker.deal.countLabel', { index: i + 1, total: n })}
        onMenu={() => {
          r.hide();
          onMenu();
        }}
      />
      <div class="bk-stage">
        {r.shown ? (
          <div class="bk-secret" ref={cardRef} tabIndex={-1}>
            <RecordCard head={t('bunker.deal.card', { seat: seatNo(i) })}>
              <DossierRows g={g} seat={i} mode="private" />
            </RecordCard>
          </div>
        ) : (
          <Cover
            seat={i}
            head={t('bunker.deal.onlyFor', { seat: seatNo(i) })}
            lead={seen ? t('bunker.deal.hiddenLead') : i === 0 ? t('bunker.deal.leadFirst') : t('bunker.deal.leadNext')}
            hero={coverName(s, i)}
            note={seen ? t('bunker.deal.hiddenNote') : t('bunker.deal.note')}
          />
        )}
      </div>
      {/* One fixed-height zone in the thumb area for all three states: nothing moves when the card opens. */}
      <div class="bk-controls">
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
  const view = s.game.round === 1 ? 'public' : s.turnView;
  if (view === 'public') return <PublicCard s={s} onBoard={onBoard} onMenu={() => onMenu(false)} />;
  return <TurnPrivate s={s} onMenu={() => onMenu(true)} key={`${s.game.round}-${s.game.turn}`} />;
}

function TurnPrivate({ s, onMenu }: { s: OfflineState; onMenu: () => void }) {
  return (
    <TurnPicker
      g={s.game}
      name={s.names[s.game.turn] ?? ''}
      hidden={(shown) => s.turnView === 'hidden' || (s.turnView === 'private' && !shown)}
      hiddenNote={t('bunker.deal.hiddenNote')}
      band={(hide) => (
        <Band
          meta={t('bunker.round.title', { n: s.game.round, total: s.game.plan.length - 1 })}
          onMenu={() => {
            hide();
            onMenu();
          }}
        />
      )}
      onOpen={() => act(turnOpen)}
      onHide={() => act(turnHide)}
      onCommit={(cats) => act((x) => turnCommit(x, cats))}
      onNothing={() => act(turnNext)}
    />
  );
}

export interface TurnPickerProps {
  /** The game with the speaker's own dossier in it. */
  g: BunkerGame;
  name: string;
  /** Opened before and hidden again without a commit. */
  hidden: (shown: boolean) => boolean;
  /** The note under the hidden cover (offline: the next look is counted publicly). */
  hiddenNote: string;
  band: (hide: () => void) => ComponentChildren;
  onOpen?: () => void;
  onHide: () => void;
  onCommit: (cats: number[]) => void;
  onNothing: () => void;
}

/** The speaker's private moment: the cover, then the picker, then the commit (offline and online). */
export function TurnPicker({ g, name, hidden: hiddenWhen, hiddenNote, band, onOpen, onHide, onCommit, onNothing }: TurnPickerProps) {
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
  const hiddenNow = hiddenCats(g, seat);
  const pickRef = useFitValues<HTMLDivElement>([r.shown, seat, g.d]);
  const revealedNow = [0, 1, 2, 3, 4, 5].filter((c) => !hiddenNow.includes(c));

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
  const armAt = base !== null && completeAt !== null ? Math.max(base, completeAt) : null;
  const pickedLabel = [...picked]
    .sort((a, b) => a - b)
    .map(catLabel)
    .join(', ');

  return (
    <div class={`bk-secretflow bk-turn bk-turn--${r.shown ? 'open' : hidden ? 'seen' : 'cover'}`}>
      {band(r.hide)}
      <div class="bk-stage">
        {r.shown ? (
          <div class="bk-secret" ref={cardRef} tabIndex={-1}>
            <RecordCard head={t('bunker.deal.card', { seat: seatNo(seat) })} class="bk-picker">
              {revealedNow.length > 0 && <p class="bk-picker__done">{t('bunker.turn.already', { list: revealedNow.map(catLabel).join(', ') })}</p>}
              <p class="bk-picker__note">{t('bunker.turn.pick', { n: due })}</p>
              <div class="bk-picker__rows" role="group" aria-label={t('bunker.turn.pick', { n: due })} ref={pickRef}>
                {hiddenNow.map((c) => (
                  <button type="button" key={c} class={['bk-pick', picked.includes(c) && 'is-on'].filter(Boolean).join(' ')} aria-pressed={picked.includes(c)} onClick={() => toggle(c)}>
                    <span class="bk-pick__label">{catLabel(c)}</span>
                    <span class="bk-pick__value">
                      <span class="bk-row__text">{g.d[seat]![c]}</span>
                    </span>
                  </button>
                ))}
              </div>
            </RecordCard>
          </div>
        ) : (
          <Cover
            seat={seat}
            head={t('bunker.deal.onlyFor', { seat: seatNo(seat) })}
            lead={hidden ? t('bunker.turn.hiddenLead') : t('bunker.turn.coverLead', { n: g.round })}
            hero={name ? `${seatNo(seat)} · ${name}` : seatNo(seat)}
            note={hidden ? hiddenNote : t('bunker.deal.note')}
          />
        )}
      </div>
      <div class="bk-controls">
        {r.shown ? (
          <div class="bk-controls__pair">
            {/* Guarded too: the tap that opened the dossier lands here once the pad is gone. */}
            <GuardedButton armAt={base} class="bk-quiet" onTap={hide}>
              {t('bunker.turn.hide')}
            </GuardedButton>
            <GuardedButton armAt={armAt} class="pass bk-commit" onTap={commit} aria={picked.length ? t('bunker.turn.reveal', { cats: pickedLabel }) : t('bunker.turn.revealWord')}>
              <span class="pass__word">{t('bunker.turn.revealWord')}</span>
              {picked.length > 0 && <span class="pass__sub">{pickedLabel}</span>}
            </GuardedButton>
          </div>
        ) : due === 0 ? (
          <Button kind="primary" size="lg" block onClick={onNothing}>
            {t('bunker.turn.nothing')}
          </Button>
        ) : (
          <RevealPad pad={r.padProps} shown={false} pressing={r.pressing} word={hidden ? t('bunker.turn.reopen') : t('bunker.deal.open')} />
        )}
      </div>
    </div>
  );
}

/* ─────────────────────────── Public card ─────────────────────────── */

function useSpeechTimer(key: string): number | null {
  const total = setup.value.speech * 1000;
  const [frac, setFrac] = useState(total > 0 ? 0 : -1);
  useEffect(() => {
    if (total <= 0) return;
    const start = Date.now();
    let buzzed = false;
    const id = setInterval(() => {
      const f = Math.min(1, (Date.now() - start) / total);
      setFrac(f);
      if (f >= 1 && !buzzed) {
        buzzed = true;
        haptic([120, 80, 120]);
        clearInterval(id);
      }
    }, 200);
    return () => clearInterval(id);
  }, [key, total]);
  return frac < 0 ? null : frac;
}

/** What the speaker of this round has opened, in poster type (offline and online). */
export function PublicCardBody({ s }: { s: TableState }) {
  const g = s.game;
  const seat = g.turn;
  const round1 = g.round === 1;
  const cats = round1 ? [CAT.profession] : g.shown[seat]!.flatMap((r, c) => (r === g.round ? [c] : []));
  const first = round1 && seat === g.starter;
  return (
    <RecordCard head={who(s, seat)} kind="public">
      {cats.length === 1 ? (
        <div class="bk-public__one">
          <p class="bk-public__label">{catLabel(cats[0]!)}</p>
          <div class="bk-public__hero">
            <Fit text={g.d[seat]![cats[0]!]!} max={88} min={28} />
          </div>
        </div>
      ) : cats.length === 0 ? (
        <div class="bk-public__one">
          <p class="bk-public__label">{t('bunker.turn.nothing')}</p>
        </div>
      ) : (
        <div class="bk-public__pairs">
          {cats.map((c) => (
            <div class="bk-public__pair" key={c}>
              <p class="bk-public__label">{catLabel(c)}</p>
              <div class="bk-public__value">
                <Fit text={g.d[seat]![c]!} max={48} min={22} />
              </div>
            </div>
          ))}
        </div>
      )}
      {first && <p class="bk-public__first">{t('bunker.turn.firstCard')}</p>}
    </RecordCard>
  );
}

function PublicCard({ s, onBoard, onMenu }: { s: OfflineState; onBoard: () => void; onMenu: () => void }) {
  const g = s.game;
  const seat = g.turn;
  const next = nextSpeaker(g.n, g.starter, seat, (x) => g.out[x] === null);
  const timer = useSpeechTimer(`${g.round}-${seat}`);
  // A double tap on «Розкрити» or «Далі» must not skip the next card.
  const [arrivedAt] = useState(() => performance.now());
  const advance = () => {
    if (performance.now() - arrivedAt < HANDOVER_GUARD_MS) return;
    haptic(8);
    act(turnNext);
  };
  return (
    <div class="bk-screen bk-public" key={`${g.round}-${seat}`}>
      <Band meta={t('bunker.round.title', { n: g.round, total: g.plan.length - 1 })} onMenu={onMenu} />
      {timer !== null && (
        <div class={['bk-speech', timer >= 1 && 'is-over'].filter(Boolean).join(' ')} role="timer" aria-label={t('bunker.turn.timer')}>
          <i style={{ transform: `scaleX(${1 - timer})` }} />
        </div>
      )}
      <div class="bk-stage bk-public__stage">
        <PublicCardBody s={s} />
      </div>
      <div class="bk-dock">
        <Button kind="ghost" onClick={onBoard}>
          {t('bunker.round.board')}
        </Button>
        <Button kind="primary" size="lg" block onClick={advance}>
          {next === null ? t('bunker.turn.toDiscussion') : t('bunker.turn.next', { who: coverName(s, next) })}
        </Button>
      </div>
    </div>
  );
}

/* ─────────────────────────── Re-check ─────────────────────────── */

/** «Моє досьє» → this dossier's cover → «Відкрити досьє» (counted publicly) → read-only → «Сховати». */
export function Recheck({ s, seat, onDone }: { s: OfflineState; seat: number; onDone: () => void }) {
  const g: BunkerGame = s.game;
  const [arrivedAt] = useState(() => performance.now());
  const r = useReveal({ persist: true, onShow: () => act((x) => recheck(x, seat)), disabledUntil: arrivedAt + HANDOVER_GUARD_MS });
  const cardRef = useRef<HTMLDivElement>(null);
  useKeyboardFocus(r.shown, cardRef);
  const done = () => {
    r.hide();
    onDone();
  };
  return (
    <div class={`bk-secretflow bk-recheck bk-recheck--${r.shown ? 'open' : 'cover'}`}>
      <Band meta={t('bunker.recheck.title')} />
      <div class="bk-stage">
        {r.shown ? (
          <div class="bk-secret" ref={cardRef} tabIndex={-1}>
            <RecordCard head={t('bunker.deal.card', { seat: seatNo(seat) })}>
              <DossierRows g={g} seat={seat} mode="private" />
            </RecordCard>
          </div>
        ) : (
          <Cover seat={seat} head={t('bunker.recheck.title')} lead={t('bunker.deal.onlyFor', { seat: seatNo(seat) })} hero={seatNo(seat)} note={t('bunker.recheck.note')} />
        )}
      </div>
      <div class="bk-controls">
        {r.shown ? (
          <GuardedButton armAt={armAfterOpen(r)} class="pass bk-hidebtn" onTap={done}>
            <span class="pass__word">{t('bunker.recheck.hide')}</span>
          </GuardedButton>
        ) : (
          <>
            <RevealPad pad={r.padProps} shown={false} pressing={r.pressing} word={t('bunker.recheck.open')} />
            <Button kind="ghost" block onClick={done}>
              {t('core.common.back')}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
