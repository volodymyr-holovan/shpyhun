/** The pages of «Codenames» (docs/concepts/20-codenames.md §2–3), the same on one phone and in a room but for the band and the dock. */
import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { Stepper } from '../../../core/ui/components';
import { GuardedButton } from '../../../core/ui/deal';
import { formatClock, useNow } from '../../../core/ui/clock';
import { haptic, useClockSounds } from '../../../core/ui/device';
import { keepFitted } from '../../../core/ui/fit';
import { unitWidth } from '../../../core/ui/type';
import { t, tn, type TextKey } from '../../../core/i18n';
import { HareHead, Mark } from '../drawings';
import { BLACK, clueNow, COUNT_MAX, NOBODY, triesLeft, type Card, type Clue, type Owner, type Round, type Side } from '../logic/game';
import { LONG, WIDE } from '../logic/words';

const SIDES = ['blue', 'red'] as const;
/** A sentence about a side: `codenames.<key>.blue` or `.red`. */
export const sided = (key: string, s: Side, params?: Record<string, string>): string => t(`codenames.${key}.${SIDES[s]}` as TextKey, params);
const ownerKey = (o: Owner) => (o === BLACK ? 'black' : o === NOBODY ? 'nobody' : SIDES[o]);
export const quoted = (word: string): string => t('codenames.quoted', { word });

/* ─────────────────────────── The board ─────────────────────────── */

const SIZE_MAX = 34;
const SIZE_MIN = 11;
/** So many letters of names stand over a word. */
const WHO = 3;
/** What stands beside the letters in a tile. */
const TILE_PAD = 8;

/**
 * One size for the whole board: the largest at which every word fits its place. Where all places are alike
 * a long word is set smaller, not the other twenty-two.
 */
function useOneSize(words: readonly string[]) {
  const ref = useRef<HTMLUListElement>(null);
  const said = words.join('|');
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return;
    const fit = () => {
      const tiles = Array.from(box.children) as HTMLElement[];
      if (!tiles[0]?.clientWidth) return;
      const own = words.map((w, i) => (tiles[i]!.clientWidth - TILE_PAD) / unitWidth(w));
      const common = Math.min(SIZE_MAX, tiles[1]!.clientHeight * 0.52, ...own.filter((_, i) => words[i]!.length <= LONG));
      tiles.forEach((tile, i) => (tile.style.fontSize = `${Math.max(SIZE_MIN, Math.floor(Math.min(common, own[i]!) * 2) / 2)}px`));
    };
    const stop = keepFitted(box, fit);
    const fonts = document.fonts as FontFaceSet | undefined;
    fonts?.addEventListener?.('loadingdone', fit);
    return () => {
      stop();
      fonts?.removeEventListener?.('loadingdone', fit);
    };
  }, [said]);
  return ref;
}

/**
 * `table`: for everybody, a colour only on what is open. `key`: for a captain, what is open steps back.
 * `end`: the whole key, what was opened stands out.
 */
export type BoardMode = 'table' | 'key' | 'end';

export function Board({ cards, mode, point = -1, who, onTap, last = -1 }: { cards: readonly Card[]; mode: BoardMode; /** The word this phone has pointed at. */ point?: number; /** In a room: the names of those who point at a word. */ who?: (i: number) => readonly string[]; onTap?: (i: number) => void; /** Opened last. */ last?: number }) {
  const ref = useOneSize(cards.map((c) => c.text));
  return (
    <ul class={`cn-board cn-board--${mode}`} ref={ref}>
      {cards.map((c, i) => {
        const shown = c.open || mode !== 'table';
        const names = who?.(i) ?? [];
        const cls = ['cn-card', shown && `is-${ownerKey(c.owner)}`, c.open && 'is-open', i === point && 'is-point', i === last && 'is-last'].filter(Boolean).join(' ');
        const face = (
          <>
            <span class="cn-card__word" dir="auto">
              {c.text}
            </span>
            {shown && <Mark owner={c.owner} />}
            {names.length > 0 && (
              <span class="cn-card__who" aria-hidden="true">
                {(names.length > WHO ? names.slice(0, WHO - 1) : names).map((n, k) => (
                  <i key={k}>{Array.from(n)[0]}</i>
                ))}
                {names.length > WHO && <i>+{names.length - WHO + 1}</i>}
              </span>
            )}
          </>
        );
        const known = shown ? t(`codenames.card.${ownerKey(c.owner)}`, { word: c.text }) : c.text;
        const opened = c.open && mode !== 'table' ? t('codenames.card.opened', { card: known }) : known;
        const label = names.length ? t('codenames.card.pointed', { card: opened, names: names.join(', ') }) : opened;
        return (
          <li key={i} class={(WIDE as readonly number[]).includes(i) ? 'cn-place cn-place--wide' : 'cn-place'}>
            {onTap && !c.open ? (
              <button type="button" class={cls} aria-label={label} aria-pressed={i === point} onClick={() => onTap(i)}>
                {face}
              </button>
            ) : (
              <span class={cls} role="img" aria-label={label}>
                {face}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/* ─────────────────────────── What stands over it ─────────────────────────── */

/** Two hares, how many words each has left, and whose turn it is. */
export function Score({ left: n, turn, tries, mine = -1 }: { left: readonly [number, number]; turn: Side; /** How many words the team may still open. */ tries?: string; /** In a room: the side of this phone. */ mine?: Side | -1 }) {
  const team = (s: Side) => (
    <span class={`cn-team cn-team--${SIDES[s]}${turn === s ? ' is-on' : ''}`} aria-hidden="true">
      <HareHead side={s} />
      <b>{n[s]}</b>
    </span>
  );
  return (
    <div class="cn-score">
      {team(0)}
      <p class="cn-score__turn">
        <span>{mine < 0 ? sided('turn', turn) : t(turn === mine ? 'codenames.online.turnOwn' : 'codenames.online.turnTheirs')}</span>
        {tries && <small>{tries}</small>}
        <span class="visually-hidden">{t('codenames.score', { blue: n[0], red: n[1] })}</span>
      </p>
      {team(1)}
    </div>
  );
}

/** «звір, 3» in a room, «На 3 слова» where the word was said aloud. */
export const clueText = (c: Clue): string => (c.text ? `${c.text}, ${c.count}` : c.count ? tn('codenames.board.count', c.count) : t('codenames.board.zero'));
export function triesText(g: Round): string | undefined {
  if (g.phase !== 'board') return undefined;
  const n = triesLeft(g);
  return n === Infinity ? t('codenames.board.endless') : tn('codenames.board.tries', n);
}
/** What the word opened last turned out to be. */
export const lastText = (g: Pick<Round, 'cards' | 'last'>): string => {
  const c = g.cards[g.last];
  return c ? t(`codenames.was.${ownerKey(c.owner)}`, { word: quoted(c.text) }) : '';
};
export const sayOf = (g: Round): string => (g.phase === 'board' && clueNow(g) ? clueText(clueNow(g)!) : lastText(g));

/** One line that keeps its height, whatever is in it. */
export const SayLine = ({ children }: { children?: ComponentChildren }) => (
  <p class="cn-say" aria-live="polite">
    {children}
  </p>
);

/** What is left of a turn, in the band. `leftMs` is asked on every tick; without a limit there is no clock. */
export function TurnClock({ leftMs, running = true }: { leftMs: () => number; running?: boolean }) {
  useNow(running, 250);
  const ms = Math.max(0, leftMs());
  useClockSounds(ms, running);
  return (
    <span class="cn-clock" role="timer">
      {ms > 0 ? formatClock(ms) : t('codenames.board.timeUp')}
    </span>
  );
}

/* ─────────────────────────── The docks ─────────────────────────── */

export const CountStepper = ({ count, max, onCount }: { count: number; max: number; onCount: (n: number) => void }) => (
  <div class="cn-count">
    <span class="cn-count__label">{t('codenames.key.count')}</span>
    <Stepper label={t('codenames.key.count')} value={count} min={0} max={Math.min(COUNT_MAX, max)} onChange={onCount} />
  </div>
);

/** «Досить» and «Відкрити»: the second one says which word, and sleeps until one is pointed at. */
export function OpenDock({ word, mayStop, busy, onOpen, onStop }: { word?: string; mayStop: boolean; /** The room has not answered yet. */ busy?: boolean; onOpen: () => void; onStop: () => void }) {
  return (
    <div class="cn-pair">
      <GuardedButton armAt={mayStop && !busy ? 0 : null} class="btn btn--secondary" onTap={onStop}>
        {t('codenames.board.stop')}
      </GuardedButton>
      <GuardedButton
        armAt={word && !busy ? 0 : null}
        class="btn btn--primary cn-open"
        aria={word ? `${t('codenames.board.open')} ${quoted(word)}` : t('codenames.board.pick')}
        onTap={() => {
          haptic(12);
          onOpen();
        }}
      >
        {word ? (
          <>
            <span class="cn-open__do">{t('codenames.board.open')}</span>
            <span class="cn-open__word" dir="auto">
              {word}
            </span>
          </>
        ) : (
          <span>{t('codenames.board.pick')}</span>
        )}
      </GuardedButton>
    </div>
  );
}

/** Felt in the hand: whose word it was. */
export function feel(g: Pick<Round, 'cards' | 'last'>, turn: Side): void {
  const o = g.cards[g.last]?.owner;
  if (o === undefined) return;
  haptic(o === turn ? 14 : o === BLACK ? [350, 120, 700] : [60, 70, 60]);
}

/* ─────────────────────────── The end ─────────────────────────── */

export function EndPage({ band, g, mine = -1, children }: { band: ComponentChildren; /** In a room: the side of this phone. */ mine?: Side | -1; g: Pick<Round, 'cards' | 'turn' | 'won' | 'last' | 'phase'>; children: ComponentChildren }) {
  const won = g.won!;
  // The black word is opened by the side whose turn it was.
  const all = g.cards.every((c) => c.owner !== won || c.open);
  const why = g.cards[g.last]?.owner === BLACK ? sided('end.black', g.turn) : sided(all ? 'end.all' : 'end.less', won);
  return (
    <div class="play cn cn--end">
      {band}
      <div class={`cn-won cn-won--${SIDES[won]}`}>
        <HareHead side={won} />
        <div>
          <h1 class="cn-won__title">{sided('end', won)}</h1>
          <p class="cn-won__why">
            {mine >= 0 && <b>{sided('online.mine', mine as Side)}. </b>}
            {why}
          </p>
        </div>
      </div>
      <Board cards={g.cards} mode="end" last={g.last} />
      <div class="dock">{children}</div>
    </div>
  );
}
