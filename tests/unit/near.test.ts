/** «Схоже слово», a mode of «Шпигун» (docs/concepts/14-near-word.md). */
import { afterEach, describe, expect, it } from 'vitest';
import { callVote, cardFor, createGame, DEFAULT_RULES, EMPTY_HISTORY, GameError, type GameConfig, type History } from '../../src/games/spy/logic/engine';
import { DEFAULT_SETUP, parseGame, parseSetup, patchSetup, setup, startGame, timerSecondsFor } from '../../src/games/spy/state/store';
import { settingsFromSetup } from '../../src/games/spy/online/store';
import { NEAR_PAIRS } from '../../src/games/spy/content/near-uk';
import { NEAR_MAX, pairProblems, PAIRS_MIN } from '../../src/games/spy/content/near-lint';
import { LIMITS } from '../../src/games/spy/logic/modules';

const lcg = (seed: number) => {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return (s ^ (s >>> 15)) >>> 0;
  };
};
const cfg = (over: Partial<GameConfig> = {}): GameConfig => ({
  mode: 'near',
  players: ['А', 'Б', 'В', 'Г', 'Д'],
  spyCount: 1,
  pool: [],
  pairs: NEAR_PAIRS,
  moduleName: () => 'Класика',
  rules: { ...DEFAULT_RULES, spyKnowsTheme: true, spiesKnowEachOther: true, listSize: 24 },
  timerMs: 0,
  ...over,
});
const NOW = 1_800_000_000_000;
const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

describe('«Схоже слово»', () => {
  it('deals one pair: the spies hold one word, everybody else the other', () => {
    const rng = lcg(7);
    let h: History = EMPTY_HISTORY;
    const sides = new Set<number>();
    for (let k = 0; k < 300; k++) {
      const { game: g, history } = createGame(cfg({ players: Array.from({ length: 12 }, (_, i) => `Г${i}`), spyCount: 2 }), h, NOW, rng);
      h = history;
      const pair = NEAR_PAIRS.find((p) => p.includes(g.location))!;
      sides.add(pair[0] === g.location ? 0 : 1);
      expect(g.near).toBe(pair[pair[0] === g.location ? 1 : 0]);
      const words = g.players.map((_, i) => cardFor(g, i).title);
      expect(words.filter((w) => w === g.near)).toHaveLength(2);
      expect(words.filter((w) => w === g.location)).toHaveLength(10);
    }
    // Either word may be the spy's.
    expect(sides.size).toBe(2);
  });

  it('no card and no field of the public round says who the spy is', () => {
    const { game: g } = createGame(cfg({ players: ['А', 'Б', 'В', 'Г', 'Д', 'Е', 'Є'], spyCount: 2 }), EMPTY_HISTORY, NOW, lcg(3));
    const cards = g.players.map((_, i) => cardFor(g, i));
    expect(new Set(cards.map((c) => `${c.note}|${c.spy}`)).size).toBe(1);
    expect(cards[0]!.spy).toBe(false);
    // The agreements of the other modes do not reach this one; a list would hold both words.
    expect(g).toMatchObject({ list: null, themeHint: null, spiesKnowEachOther: false, moduleName: '', moduleIds: [] });
  });

  it('a pair rarely comes back soon, and the spy starts as often as anybody', () => {
    const rng = lcg(11);
    let h: History = EMPTY_HISTORY;
    let first = 0;
    const last: string[] = [];
    let soon = 0;
    const N = 3000;
    for (let k = 0; k < N; k++) {
      const { game: g, history } = createGame(cfg(), h, NOW, rng);
      h = history;
      if (g.spies.includes(g.starter)) first++;
      if (last.slice(-20).includes(g.locationKey)) soon++;
      last.push(g.locationKey);
    }
    expect(first / N).toBeGreaterThan(0.16);
    expect(first / N).toBeLessThan(0.24);
    expect(soon / N).toBeLessThan(0.05);
  });

  it('needs pairs', () => {
    expect(() => createGame(cfg({ pairs: [] }), EMPTY_HISTORY, NOW)).toThrow(GameError);
  });

  it('survives a reload at any phase; a damaged one is refused whole', () => {
    const { game: g } = createGame(cfg(), EMPTY_HISTORY, NOW, lcg(5));
    for (const x of [g, callVote({ ...g, phase: 'round' }, NOW)]) {
      const back = parseGame(copy(x), NOW)!;
      expect({ ...back, locationKey: '' }).toEqual({ ...x, locationKey: '' });
    }
    for (const bad of [{ near: undefined }, { near: '' }, { near: 5 }, { near: g.location }, { location: '' }]) expect(parseGame({ ...copy(g), ...bad }, NOW), JSON.stringify(bad)).toBeNull();
    // The other modes have no second word, whatever is stored.
    const { game: w } = createGame(cfg({ mode: 'words', pool: [{ key: 'а', text: 'А', moduleIds: ['x'] }, { key: 'б', text: 'Б', moduleIds: ['x'] }] }), EMPTY_HISTORY, NOW, lcg(5));
    expect(w.near).toBeNull();
    expect(parseGame({ ...copy(w), near: 'Чай' }, NOW)!.near).toBeNull();
    // A game from before 1.7 does not say.
    const { near: _, ...old } = copy(w);
    expect(parseGame(old, NOW)).toMatchObject({ near: null, location: w.location });
  });
});

describe('the setup', () => {
  afterEach(() => {
    setup.value = DEFAULT_SETUP;
  });

  it('keeps the mode, plays without any set, and shares the clock with associations', () => {
    expect(parseSetup({ mode: 'near' })!.mode).toBe('near');
    patchSetup({ mode: 'near', moduleIds: [], timerWords: 240, timerQuestions: 600 });
    expect(timerSecondsFor(setup.value, 5)).toBe(240);
    const g = startGame();
    expect(g.mode).toBe('near');
    expect(NEAR_PAIRS.some((p) => p.includes(g.location) && p.includes(g.near!))).toBe(true);
  });

  it('a room online plays it too, by the same clock', () => {
    patchSetup({ mode: 'near', timerWords: 240 });
    expect(settingsFromSetup()).toMatchObject({ mode: 'near', timer: 240 });
  });
});

describe('the pairs', () => {
  it('are enough, well written, and no word stands in two of them', () => {
    expect(NEAR_PAIRS.length).toBeGreaterThanOrEqual(PAIRS_MIN);
    expect(NEAR_PAIRS.flatMap((p) => pairProblems(p))).toEqual([]);
    const all = NEAR_PAIRS.flat().map((w) => w.toLocaleLowerCase('uk'));
    expect(new Set(all).size).toBe(all.length);
    expect(NEAR_MAX).toBeLessThanOrEqual(LIMITS.location);
  });

  it('the check finds what is wrong', () => {
    expect(pairProblems(['Кава'])).toHaveLength(1);
    expect(pairProblems(['Лист', 'Листівка'])).toEqual(['both words begin alike']);
    expect(pairProblems(["Хом'як", 'миша'])).toHaveLength(2);
    expect(pairProblems(['Мікрохвильовка', 'Плита'])).toHaveLength(1);
    expect(pairProblems(['Північне сяйво', 'Веселка'])).toEqual(['one word against two: the cards look different']);
  });
});
