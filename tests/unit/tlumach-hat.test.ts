/** «Капелюх» (docs/concepts/11-tlumach.md §14): the same words three times. */
import { beforeEach, describe, expect, it } from 'vitest';
import {
  answer,
  autoHat,
  commit,
  cover,
  createGame,
  finish,
  inHat,
  lastInHat,
  mark,
  raceLength,
  reached,
  rematch,
  start,
  takeLast,
  teamNow,
  tied,
  timeUp,
  turnTotal,
  uncommit,
  uncover,
  unequal,
  winner,
  type Config,
  type Game,
} from '../../src/games/tlumach/logic/engine';
import { parseGame, parseSetup } from '../../src/games/tlumach/logic/persist';
import * as store from '../../src/games/tlumach/state/store';

const CFG: Config = { sec: 60, target: 30, penalty: true, lastWord: 'all', levels: ['easy', 'normal'] };
const HAT = ['кавун', 'їжак', 'міст', 'сусід', 'ковдра'];
const first = (from: readonly string[] | null) => from![0]!;
const hat = (words: readonly string[] = HAT, n = 2, cfg: Partial<Config> = {}) => createGame(['А', 'Б', 'В', 'Г'].slice(0, n), { ...CFG, ...cfg }, 0, null, new Map(), words);
const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
/** `ok` guessed, then the time runs out. */
const round = (g: Game, ok: number): Game => {
  g = start(g, first);
  for (let i = 0; i < ok && g.phase === 'turn'; i++) g = answer(g, 'ok', 50_000 - i, first);
  return g.phase === 'turn' ? timeUp(g, 5000) : g;
};

describe('the hat', () => {
  it('a guessed word is out until the next stage, a skipped one goes back', () => {
    let g = start(hat(), first);
    expect(g.turn!.cur).toBe('кавун');
    g = answer(g, 'skip', 50_000, first);
    g = answer(g, 'ok', 49_000, first);
    expect(g.turn!.words).toEqual([{ w: 'кавун', m: 'skip' }, { w: 'їжак', m: 'ok' }]);
    expect(inHat(g)).toEqual(['кавун', 'міст', 'сусід', 'ковдра']);
    // The time runs out: no last word for everybody, the word on screen goes back.
    g = timeUp(g, 5000);
    expect(g.phase).toBe('review');
    expect(g.turn!.words.at(-1)).toEqual({ w: 'міст', m: 'none', late: true });
    expect(turnTotal(g)).toBe(0);
    g = commit(g);
    expect(g.hat).toEqual({ words: HAT, left: ['кавун', 'міст', 'сусід', 'ковдра'], stage: 0 });
    expect(teamNow(g)).toBe(1);
  });

  it('a skipped word comes up again only when nothing else is left, and counts once', () => {
    let g = start(hat(['а', 'б', 'в']), first);
    g = answer(g, 'skip', 50_000, first);
    expect(g.turn!.cur).toBe('б');
    g = answer(g, 'skip', 49_000, first);
    expect(g.turn!.cur).toBe('в');
    g = answer(g, 'ok', 48_000, first);
    // «б» has just been put back, so «а» comes; both were skipped.
    expect(g.turn!.cur).toBe('а');
    g = answer(g, 'ok', 47_000, first);
    expect(lastInHat(g)).toBe(true);
    // Nothing to skip it for.
    expect(answer(g, 'skip', 46_000, first)).toBe(g);
    g = answer(g, 'ok', 46_000, first);
    expect(g).toMatchObject({ phase: 'review', turn: { cur: '', left: 0 } });
    expect(g.turn!.words.map((w) => `${w.w} ${w.m}`)).toEqual(['в ok', 'а ok', 'б ok']);
    expect(turnTotal(g)).toBe(3);
  });

  it('an empty hat is filled again for the next team; after the third time the game is over', () => {
    let g = hat();
    for (const stage of [0, 1, 2]) {
      expect(g.hat).toMatchObject({ stage, left: HAT });
      g = commit(round(g, 5));
    }
    expect(g).toMatchObject({ phase: 'end', scores: [10, 5], order: [0] });
    expect([winner(g), tied(g), reached(g)]).toEqual([0, false, false]);
    expect(parseGame(copy(g))).toEqual(g);
  });

  it('a correction in the list puts a word back, and the stage goes on', () => {
    let g = round(hat(), 5);
    expect(commit(g).hat!.stage).toBe(1);
    g = mark(g, 2);
    expect(g.turn!.words[2]).toEqual({ w: 'міст', m: 'skip', o: 'ok' });
    let next = commit(g);
    expect(next.hat).toMatchObject({ stage: 0, left: ['міст'] });
    // The list can be reopened, and the hat is as it was.
    next = commit(mark(mark(uncommit(next), 2), 2));
    expect(next.hat).toMatchObject({ stage: 1, left: HAT });
  });

  it('called before the signal: the late word is taken out after all', () => {
    let g = round(hat(), 1);
    g = mark(g, 1);
    expect(turnTotal(g)).toBe(2);
    expect(commit(g).hat!.left).toEqual(['міст', 'сусід', 'ковдра']);
  });

  it('a word that had just appeared goes back in silence', () => {
    let g = start(hat(), first);
    g = timeUp(answer(g, 'ok', 100, first), 90);
    expect(g.turn!.words).toEqual([{ w: 'кавун', m: 'ok' }]);
    expect(commit(g).hat!.left).toHaveLength(4);
  });

  it('a shared lead is a draw, and an end by hand has a winner too', () => {
    let g = hat(['а', 'б']);
    for (let i = 0; i < 6; i++) g = commit(round(g, 1));
    expect(g).toMatchObject({ phase: 'end', scores: [3, 3], order: [0, 1], early: false });
    expect([winner(g), tied(g)]).toEqual([null, true]);
    expect(parseGame(copy(g))).toEqual(g);
    const e = finish(commit(round(hat(), 2)));
    expect([e.early, winner(e), tied(e), unequal(e)]).toEqual([true, 0, false, false]);
  });

  it('another game needs other words', () => {
    const e = finish(hat());
    expect(rematch(e)).toBe(e);
    expect(rematch(e, ['раз', 'два']).hat).toEqual({ words: ['раз', 'два'], left: ['раз', 'два'], stage: 0 });
    const usual = finish(createGame(['А', 'Б'], CFG, 0));
    expect(rematch(usual, HAT)).toBe(usual);
    expect(() => hat(['а', 'а'])).toThrow();
    expect(() => hat([])).toThrow();
  });

  it('every team gets to explain before the hat is empty; the bars never touch the end', () => {
    expect([2, 3, 4, 5, 6].map(autoHat)).toEqual([30, 30, 40, 50, 60]);
    expect(raceLength({ ...hat(), scores: [40, 3] })).toBeGreaterThan(40);
    expect(raceLength(createGame(['А', 'Б'], CFG, 0))).toBe(30);
  });
});

describe('random games with a hat', () => {
  it('every word is guessed three times, scores add up, any step can be reloaded', () => {
    for (let seed = 1; seed <= 150; seed++) {
      let s = seed;
      const pick = (n: number) => {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        return ((s ^ (s >>> 15)) >>> 0) % n;
      };
      const any = (from: readonly string[] | null) => from![pick(from!.length)]!;
      const words = Array.from({ length: 1 + pick(24) }, (_, i) => `слово ${i}`);
      let g = hat(words, 2 + pick(3), { penalty: pick(2) === 0 });
      const got = new Map<string, number>();
      let points = 0;
      let steps = 0;
      while (g.phase !== 'end') {
        expect(++steps).toBeLessThan(5000);
        expect(parseGame(copy(g))).toEqual(g);
        if (g.phase === 'ready') {
          if (g.back && pick(9) === 0) expect(commit(uncommit(g))).toEqual(g);
          g = start(g, any);
          expect(g.hat!.left).toContain(g.turn!.cur);
        } else if (g.phase === 'turn') {
          const r = pick(12);
          const was = g.turn!.cur;
          if (r === 0) g = uncover(cover(g, g.turn!.left - pick(3000)));
          else if (r === 1) g = timeUp(g, pick(4000));
          else {
            const before = g;
            g = answer(g, r < 9 ? 'ok' : 'skip', g.turn!.left - pick(9000), any, pick(4000));
            if (g !== before && g.phase === 'turn') expect(g.turn!.cur).not.toBe(was);
          }
        } else {
          expect(g.phase).toBe('review');
          expect(takeLast(g, 0)).toBe(g);
          if (g.turn!.words.length && pick(3) === 0) g = mark(g, pick(g.turn!.words.length));
          const total = turnTotal(g);
          for (const w of g.turn!.words) if (w.m === 'ok') got.set(w.w, (got.get(w.w) ?? 0) + 1);
          points += total;
          g = commit(g);
          expect(g.scores.reduce((a, b) => a + b, 0)).toBe(points);
        }
      }
      expect([...got.values()].every((n) => n === 3) && got.size === words.length).toBe(true);
      const best = Math.max(...g.scores);
      expect(g.order).toEqual(g.scores.flatMap((x, i) => (x === best ? [i] : [])));
    }
  }, 60_000);
});

describe('a stored hat', () => {
  it('a damaged one is refused whole; a game from before the hat is the usual one', () => {
    const run = answer(start(hat(), first), 'ok', 50_000, first);
    const list = timeUp(run, 5000);
    for (const g of [hat(), run, list]) expect(parseGame(copy(g))).toEqual(g);
    const h = run.hat!;
    const bad: unknown[] = [
      { ...run, hat: 'x' },
      { ...run, hat: { ...h, words: [] } },
      { ...run, hat: { ...h, left: [] } },
      { ...run, hat: { ...h, left: ['чуже'] } },
      { ...run, hat: { ...h, words: [...HAT, 'кавун'] } },
      { ...run, hat: { ...h, stage: 3 } },
      { ...run, hat: { ...h, words: Array.from({ length: 101 }, (_, i) => `с${i}`) } },
      { ...run, turn: { ...run.turn!, cur: 'чуже' } },
      { ...run, turn: { ...run.turn!, cur: 'кавун' } }, // guessed already
      { ...run, turn: { ...run.turn!, words: [...run.turn!.words, { w: 'кавун', m: 'skip' }] } },
      { ...run, extra: true },
      { ...list, turn: { ...list.turn!, last: { w: 'міст', to: 0 } } },
    ];
    bad.forEach((b, i) => expect(parseGame(copy(b)), `#${i}`).toBeNull());
    const { hat: _, ...old } = createGame(['А', 'Б'], CFG, 0);
    expect(parseGame(copy(old))).toMatchObject({ hat: null, phase: 'ready' });
  });

  it('the setup keeps the mode and the size of the hat', () => {
    expect(parseSetup({ hat: true, hatSize: 40 })).toMatchObject({ hat: true, hatSize: 40 });
    expect(parseSetup({ hat: 'так', hatSize: 7 })).toMatchObject({ hat: false, hatSize: 'auto' });
  });
});

describe('the hat in the store', () => {
  beforeEach(() => store.resetTlumach());

  it('is filled with new words of the chosen levels, and again for another game', async () => {
    store.patchSetup({ hat: true, levels: ['easy', 'hard'] });
    await store.loadWords();
    expect(store.newGame()).toBe(true);
    const a = store.play.value!.hat!.words;
    expect(a).toHaveLength(30);
    store.play.value = finish(store.play.value!);
    store.playAgain();
    const b = store.play.value!.hat!.words;
    expect(b).toHaveLength(30);
    // Nobody explained the words of the first hat, so they are still new; out of thousands hardly any comes up at once.
    expect(b.filter((w) => a.includes(w)).length).toBeLessThan(5);
    store.patchSetup({ hat: false });
    store.newGame();
    expect(store.play.value!.hat).toBeNull();
  });
});
