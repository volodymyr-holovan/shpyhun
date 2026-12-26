/**
 * One turn on the phone of whoever explains: the word on screen, the clock and the taps
 * (docs/concepts/11-tlumach.md §3). The same code runs the game on one phone and the explainer's phone in
 * a room; `play` is where the game is kept.
 *
 * The clock is performance.now(); the game itself only holds the milliseconds left at the last step.
 */
import type { Signal } from '@preact/signals';
import { randInt } from '../../../core/logic/random';
import { screenCaptured } from '../../../core/platform/platform';
import { answer, cover, start, takeLast, timeUp, turnWords, uncover, type Game } from '../logic/engine';

/** Where the words come from, and who remembers the played ones. */
export interface Lexicon {
  ready: () => boolean;
  /** A word nobody has seen, for the `k`-th place of this turn. */
  next: (g: Game, k: number) => string;
  played: (word: string) => void;
}

export interface Table {
  readonly play: Signal<Game | null>;
  /** Milliseconds left right now. Time the page was frozen for is not counted. */
  msLeft: () => number;
  /** A word may appear: the lists are here, the screen is not recorded, and somebody is looking at it. */
  canShow: () => boolean;
  startTurn: () => boolean;
  /** «Вгадали» / «Пропуск». Returns what happened, for the sound: nothing, the answer, or the end of the turn (no time, or no words in the hat). */
  give: (m: 'ok' | 'skip') => 'ignored' | 'done' | 'time';
  /** Called about ten times a second while the clock runs. True when the time has just run out. */
  tick: () => boolean;
  /** Pause, blur, a call, back, recording: the clock stops and the word is covered. True if it did something. */
  pause: () => boolean;
  resumeTurn: () => boolean;
  giveLast: (to: number) => boolean;
  /** The game was put in place from outside (the dev hook): start its clock now. */
  syncClock: () => void;
}

/** Two ticks further apart than this mean the page was frozen: that time is not charged. */
const FROZEN_MS = 1500;
/** Taps this soon after a new word are a bounce; after the start or a pause the hand is still arriving. */
export const WORD_GUARD_MS = 250;
export const OPEN_GUARD_MS = 450;

/** `most`: words a turn may have; more than anybody can say, so only a phone in a pocket gets there. */
export function createTable(play: Signal<Game | null>, words: Lexicon, most = Infinity): Table {
  /** performance.now() at which `turn.left` was true. */
  let base = 0;
  /** When the word was last uncovered, and how long taps are ignored after that. */
  let shownAt = 0;
  let guard = OPEN_GUARD_MS;
  /**
   * Milliseconds that were left when the word on screen first appeared: how long it was in play once the
   * time is out, pauses aside. A word that came back from storage counts as played.
   */
  let wordLeft = Infinity;
  let lastTick = 0;

  const now = (): number => performance.now();
  const running = (g: Game | null): boolean => !!g?.turn && !g.turn.hidden && (g.phase === 'turn' || g.phase === 'last');

  function rebase(open: boolean): void {
    base = shownAt = lastTick = now();
    guard = open ? OPEN_GUARD_MS : WORD_GUARD_MS;
  }

  function set(next: Game): boolean {
    if (next === play.value) return false;
    play.value = next;
    return true;
  }

  /** A word for the running turn: one of `from` (a hat), or a new one, when `k` words have been shown in it before. */
  const draw = (g: Game, k: number, from: readonly string[] | null): string => (from ? from[randInt(from.length)]! : words.next(g, k));

  const canShow = (): boolean => words.ready() && !screenCaptured.value && document.visibilityState !== 'hidden';

  function msLeft(): number {
    const g = play.value;
    if (!g?.turn) return 0;
    if (!running(g)) return g.turn.left;
    const at = now() - lastTick > FROZEN_MS ? lastTick : now();
    return Math.max(0, g.turn.left - (at - base));
  }

  /** The time ran out (of the turn, or of the shared last word). */
  function expire(): boolean {
    const g = play.value;
    if (!g || !running(g)) return false;
    const word = g.turn!.cur;
    const next = timeUp(g, wordLeft);
    if (next === g) return false;
    // Not one that was dropped as too fresh, and not one that goes back into the hat: they are still to be played.
    if (g.phase === 'turn' && !g.hat && turnWords(next).includes(word)) words.played(word);
    base = lastTick = now();
    return set(next);
  }

  const pause = (): boolean => {
    const g = play.value;
    return g && running(g) ? set(cover(g, msLeft())) : false;
  };

  return {
    play,
    msLeft,
    canShow,
    pause,
    startTurn() {
      const g = play.value;
      if (!g || !canShow()) return false;
      const next = start(g, (from) => draw(g, 0, from));
      if (next === g) return false;
      rebase(true);
      wordLeft = next.turn!.left;
      return set(next);
    },
    give(m) {
      const g = play.value;
      if (!g || !running(g) || g.phase !== 'turn' || !words.ready()) return 'ignored';
      if (now() - shownAt < guard || g.turn!.words.length >= most) return 'ignored';
      const left = msLeft();
      if (left <= 0) return expire() ? 'time' : 'ignored';
      if (!set(answer(g, m, left, (from) => draw(g, g.turn!.words.length + 1, from)))) return 'ignored';
      words.played(g.turn!.cur);
      if (play.value!.phase !== 'turn') return 'time';
      rebase(false);
      wordLeft = left;
      return 'done';
    },
    tick() {
      if (!running(play.value)) return false;
      if (now() - lastTick > FROZEN_MS) {
        pause();
        return false;
      }
      lastTick = now();
      return msLeft() <= 0 ? expire() : false;
    },
    resumeTurn() {
      const g = play.value;
      if (!g || !canShow()) return false;
      const next = uncover(g);
      if (next === g) return false;
      rebase(true);
      return set(next);
    },
    giveLast: (to) => (play.value ? set(takeLast(play.value, to)) : false),
    syncClock() {
      wordLeft = Infinity;
      rebase(true);
    },
  };
}
