import { describe, expect, it } from 'vitest';
import {
  addMinute,
  autoSpies,
  autoTimerMinutes,
  AWAY_MS,
  backToTalk,
  callVote,
  cardFor,
  clampSpies,
  clockWaits,
  comeBack,
  countAbsence,
  createGame,
  dealNext,
  DEFAULT_RULES,
  EMPTY_HISTORY,
  extraOpens,
  GameError,
  goAway,
  isSpy,
  isTimerRunning,
  locationWeights,
  MAX_PLAYERS,
  maxSpies,
  MIN_PLAYERS,
  openAnswer,
  pauseTimer,
  RECENT_CAP,
  rechecks,
  recordCheck,
  recordOpen,
  renameSeat,
  resumeTimer,
  reveal,
  spyWeights,
  startRound,
  timeLeft,
  type Game,
  type GameConfig,
  type History,
  type Rules,
} from '../../src/games/spy/logic/engine';
import { sortWords, type PoolItem } from '../../src/games/spy/logic/pool';
import { dedupeKey } from '../../src/core/logic/text';
import type { U32Source } from '../../src/core/logic/random';

/** What a card says about the set in play. */
const setNote = (g: Game): string => (g.themeHint ? `Набір «${g.themeHint}»` : 'Набір невідомий');

function xorshift(seed = 0x1234567): U32Source {
  let x = seed | 0 || 1;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return x >>> 0;
  };
}
const rint = (rng: U32Source, lo: number, hi: number): number => lo + (rng() % (hi - lo + 1));

const item = (text: string, ...moduleIds: string[]): PoolItem => ({ text, key: dedupeKey(text), moduleIds: moduleIds.length ? moduleIds : ['m1'] });
const labels = (n: number): string[] => Array.from({ length: n }, (_, i) => `Гравець ${i + 1}`);
const NAMES: Record<string, string> = { m1: 'Місця', m2: 'Тварини', m3: 'Їжа', m4: '' };
const moduleName = (id: string): string => NAMES[id] ?? '';

const POOL = ['Банк', 'Лікарня', 'Школа', 'Пляж', 'Театр', 'Цирк', 'Метро', 'Парк', 'Вокзал', 'Музей'].map((t) => item(t));

function cfg(patch: Partial<GameConfig> = {}): GameConfig {
  return { mode: 'words', players: labels(5), spyCount: 1, pool: POOL, moduleName, rules: DEFAULT_RULES, timerMs: 0, ...patch };
}

function deepFreeze<T>(o: T): T {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) {
    Object.freeze(o);
    for (const v of Object.values(o as object)) deepFreeze(v);
  }
  return o;
}

const NOW = 1_700_000_000_000;

describe('autoSpies / maxSpies / clampSpies', () => {
  const bands: Array<[number, number, number]> = [
    [3, 8, 1],
    [9, 14, 2],
    [15, 22, 3],
    [23, 32, 4],
    [33, 42, 5],
    [43, 52, 6],
    [53, 62, 7],
    [63, 72, 8],
    [73, 82, 9],
    [83, 92, 10],
    [93, 99, 11],
  ];

  it('autoSpies follows the documented bands for n = 3..99', () => {
    for (const [lo, hi, s] of bands) for (let n = lo; n <= hi; n++) expect(autoSpies(n), `n=${n}`).toBe(s);
  });

  it('maxSpies = max(1, ⌊(n−1)/3⌋) and civilians are always at least twice the spies', () => {
    for (let n = MIN_PLAYERS; n <= MAX_PLAYERS; n++) {
      const m = maxSpies(n);
      expect(m, `n=${n}`).toBe(Math.max(1, Math.floor((n - 1) / 3)));
      expect(n - m, `n=${n}`).toBeGreaterThanOrEqual(2 * m);
    }
    expect([3, 4, 5, 6, 7, 9, 10, 12, 99].map(maxSpies)).toEqual([1, 1, 1, 1, 2, 2, 3, 3, 32]);
  });

  it('autoSpies never exceeds maxSpies', () => {
    for (let n = MIN_PLAYERS; n <= MAX_PLAYERS; n++) expect(autoSpies(n)).toBeLessThanOrEqual(maxSpies(n));
  });

  it('clampSpies(s, n) = min(max(1, round(s)), maxSpies(n)) for n = 3..99', () => {
    for (let n = MIN_PLAYERS; n <= MAX_PLAYERS; n++) {
      for (const s of [-3, 0, 0.4, 1, 1.6, 2, 3, 5, 10, 40, 99]) {
        expect(clampSpies(s, n), `s=${s} n=${n}`).toBe(Math.min(Math.max(1, Math.round(s)), maxSpies(n)));
      }
    }
  });

  it('clampSpies maps non-finite input to 1', () => {
    expect(clampSpies(Number.NaN, 20)).toBe(1);
    expect(clampSpies(Number.NEGATIVE_INFINITY, 20)).toBe(1);
    expect(clampSpies(Number.POSITIVE_INFINITY, 20)).toBe(1);
  });
});

describe('autoTimerMinutes', () => {
  it('questions: round(6 + (n−4)/2) clamped to 6…20', () => {
    for (let n = MIN_PLAYERS; n <= MAX_PLAYERS; n++) {
      expect(autoTimerMinutes('questions', n), `n=${n}`).toBe(Math.min(20, Math.max(6, Math.round(6 + (n - 4) / 2))));
    }
    expect([3, 4, 5, 6, 10, 20, 32, 33, 99].map((n) => autoTimerMinutes('questions', n))).toEqual([6, 6, 7, 7, 9, 14, 20, 20, 20]);
  });

  it('words: one minute per player, clamped to 3…15', () => {
    expect([1, 3, 5, 10, 15, 16, 99].map((n) => autoTimerMinutes('words', n))).toEqual([3, 3, 5, 10, 15, 15, 15]);
  });
});

describe('locationWeights / spyWeights', () => {
  it('the most recent ⌊pool/2⌋ in-pool keys get 15, the rest 100', () => {
    const pool = ['A', 'B', 'C', 'D'].map((t) => item(t));
    expect(locationWeights(pool, ['d', 'c', 'b', 'a'])).toEqual([100, 100, 15, 15]);
    expect(locationWeights(pool, ['x', 'y', 'a'])).toEqual([15, 100, 100, 100]);
    expect(locationWeights(pool, ['a', 'a', 'b'])).toEqual([15, 15, 100, 100]);
    expect(locationWeights(pool, [])).toEqual([100, 100, 100, 100]);
    expect(locationWeights([item('A')], ['a'])).toEqual([100]);
  });

  it('spy last round → 50, last two rounds → 25, only two rounds ago → 100', () => {
    const p = ['A', 'B', 'C', 'D'];
    expect(spyWeights(p, [['A', 'B'], ['B', 'C']])).toEqual([50, 25, 100, 100]);
    expect(spyWeights(p, [])).toEqual([100, 100, 100, 100]);
  });
});

describe('createGame — errors', () => {
  it.each([0, 1, 2, MAX_PLAYERS + 1])('throws GameError for %i players', (n) => {
    expect(() => createGame(cfg({ players: labels(n) }), EMPTY_HISTORY, NOW)).toThrow(GameError);
  });

  it.each([0, 1])('throws GameError for a pool of %i location(s)', (size) => {
    expect(() => createGame(cfg({ pool: POOL.slice(0, size) }), EMPTY_HISTORY, NOW)).toThrow(GameError);
    expect(() => createGame(cfg({ pool: POOL.slice(0, size) }), EMPTY_HISTORY, NOW)).toThrow(/локац/);
  });

  it('accepts the bounds: 3 and 99 players, a 2-location pool', () => {
    expect(createGame(cfg({ players: labels(3) }), EMPTY_HISTORY, NOW).game.players).toHaveLength(3);
    expect(createGame(cfg({ players: labels(99), spyCount: 999 }), EMPTY_HISTORY, NOW).game.spies).toHaveLength(maxSpies(99));
    expect(createGame(cfg({ pool: POOL.slice(0, 2) }), EMPTY_HISTORY, NOW).game.location).toMatch(/Банк|Лікарня/);
  });
});

describe('createGame — invariants over 3 000 seeded games', () => {
  it('holds for random configurations', () => {
    const rng = xorshift(2026);
    const modules = ['m1', 'm2', 'm3', 'm4'];
    for (let run = 0; run < 3000; run++) {
      const n = rint(rng, MIN_PLAYERS, run % 10 === 0 ? MAX_PLAYERS : 15);
      const players = labels(n);
      const poolSize = rint(rng, 2, 45);
      const pool: PoolItem[] = Array.from({ length: poolSize }, (_, i) => {
        const ids = modules.filter(() => rng() % 3 === 0);
        return item(`Локація ${i}`, ...(ids.length ? ids : [modules[rng() % modules.length]!]));
      });
      const rules: Rules = {
        spyKnowsTheme: rng() % 2 === 0,
        spiesKnowEachOther: rng() % 2 === 0,
        allowRecheck: rng() % 2 === 0,
        listSize: ([0, 20, 30] as const)[rng() % 3]!,
      };
      const spyCount = [rint(rng, -2, 40), Number.NaN, 0][rng() % 3]!;
      const history: History = {
        recent: Array.from({ length: rint(rng, 0, 30) }, (_, i) => `локація ${(i * 7) % (poolSize + 5)}`),
        spyRounds: [players.filter(() => rng() % 5 === 0), players.filter(() => rng() % 5 === 0)].slice(0, rng() % 3),
        lastStarter: rng() % 2 ? players[rng() % n]! : null,
      };
      const input = deepFreeze({ c: cfg({ players, pool, rules, spyCount, timerMs: rng() % 2 ? 0 : 480_000 }), h: history });
      const { game: g, history: h } = createGame(input.c, input.h, NOW, rng);

      const ok = (cond: boolean, what: string): void => {
        if (!cond) throw new Error(`run ${run}: ${what} — ${JSON.stringify({ n, spyCount, rules, spies: g.spies, list: g.list })}`);
      };
      const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
      // Spies
      ok(g.spies.length === clampSpies(spyCount, n), 'spy count clamped');
      ok(new Set(g.spies).size === g.spies.length, 'spies distinct');
      ok(same([...g.spies].sort((a, b) => a - b), g.spies), 'spies sorted');
      ok(g.spies.every((s) => Number.isInteger(s) && s >= 0 && s < n && isSpy(g, s)), 'spies in range');
      // Starter, location, module
      ok(Number.isInteger(g.starter) && g.starter >= 0 && g.starter < n, 'starter in range');
      const loc = pool.find((p) => p.text === g.location);
      ok(loc !== undefined && g.locationKey === loc.key, 'location from the pool');
      ok(loc!.moduleIds.map(moduleName).includes(g.moduleName), "moduleName from one of the location's modules");
      const poolModules = new Set(pool.flatMap((p) => p.moduleIds));
      ok(same([...new Set(g.moduleIds)].sort(), [...poolModules].sort()), 'moduleIds = modules in the pool');
      // Theme hint
      const hintExpected = g.moduleName !== '' && (poolModules.size === 1 || rules.spyKnowsTheme);
      ok(g.themeHint === (hintExpected ? g.moduleName : null), 'themeHint: always for a single-module pool, otherwise only with the rule');
      // Public list
      if (rules.listSize > 0 && poolSize > rules.listSize) {
        ok(g.list !== null && g.list.length === rules.listSize, 'list size');
        ok(g.list!.includes(g.location), 'list contains the answer');
        ok(new Set(g.list).size === g.list!.length, 'list has no duplicates');
        ok(same(g.list, sortWords(g.list!)), 'list sorted (uk collation)');
        ok(g.list!.every((t) => pool.some((p) => p.text === t)), 'list is a subset of the pool');
      } else {
        ok(same(g.list, sortWords(pool.map((p) => p.text))), 'whole pool is the frozen public list when no subset is drawn');
      }
      // Fresh state
      ok(g.v === 1 && g.createdAt === NOW && g.phase === 'deal' && g.dealIdx === 0 && g.timerEndsAt === null, 'fresh state');
      ok(/^g[0-9a-z]{10}$/.test(g.id), 'id format');
      ok(same(g.players, players) && g.players !== players, 'players copied');
      ok(g.opens.length === n && g.opens.every((x) => x === 0) && g.checks.length === n && g.checks.every((x) => x === 0), 'counters');
      ok(g.timerLeft === g.timerTotal, 'timer untouched');
      // History
      ok(h.recent[0] === g.locationKey && h.recent.filter((k) => k === g.locationKey).length === 1, 'recent: answer first, once');
      ok(h.recent.length <= RECENT_CAP && h.spyRounds.length <= 2, 'history caps');
      ok(same(h.spyRounds[0], g.spies.map((i) => players[i])), 'spyRounds[0] = this round');
      ok(same(h.spyRounds[1] ?? null, history.spyRounds[0] ?? null), 'spyRounds[1] = previous round');
      ok(h.lastStarter === players[g.starter], 'lastStarter');
      // Every card has the same shape
      for (let i = 0; i < n; i++) {
        const c = cardFor(g, i);
        ok(c.title.length > 0 && c.note.length > 0, `card ${i} has title and note`);
      }
    }
  });
});

describe('createGame — weighted randomness (20 000 seeded games)', () => {
  it('recent location ≈ 15/100, spy last round ≈ 50 %, spy twice ≈ 25 %, last starter ≈ 30 %', () => {
    const rng = xorshift(777);
    const players = ['A', 'B', 'C', 'D', 'E'];
    const recentKeys = POOL.slice(0, 5).map((p) => p.key); // exactly ⌊10/2⌋ → all five get W_RECENT
    const history: History = { recent: recentKeys, spyRounds: [['A', 'B'], ['B']], lastStarter: 'C' };
    const loc = new Map<string, number>();
    const spy = new Map<string, number>();
    const start = new Map<string, number>();
    const N = 20_000;
    for (let i = 0; i < N; i++) {
      const { game: g } = createGame(cfg({ players, spyCount: 1 }), history, NOW, rng);
      loc.set(g.locationKey, (loc.get(g.locationKey) ?? 0) + 1);
      const s = players[g.spies[0]!]!;
      spy.set(s, (spy.get(s) ?? 0) + 1);
      start.set(players[g.starter]!, (start.get(players[g.starter]!) ?? 0) + 1);
    }
    const avg = (keys: string[], m: Map<string, number>) => keys.reduce((a, k) => a + (m.get(k) ?? 0), 0) / keys.length;
    const recentRatio = avg(recentKeys, loc) / avg(POOL.slice(5).map((p) => p.key), loc);
    expect(recentRatio).toBeGreaterThan(0.12);
    expect(recentRatio).toBeLessThan(0.18);

    const fresh = avg(['C', 'D', 'E'], spy);
    expect(spy.get('A')! / fresh).toBeGreaterThan(0.45);
    expect(spy.get('A')! / fresh).toBeLessThan(0.55);
    expect(spy.get('B')! / fresh).toBeGreaterThan(0.21);
    expect(spy.get('B')! / fresh).toBeLessThan(0.29);

    const otherStarters = avg(['A', 'B', 'D', 'E'], start);
    expect(start.get('C')! / otherStarters).toBeGreaterThan(0.26);
    expect(start.get('C')! / otherStarters).toBeLessThan(0.34);
  });

  it('associations: a spy starts about half as often as a civilian; questions: as often', () => {
    const rate = (mode: 'words' | 'questions') => {
      const rng = xorshift(91);
      const players = ['A', 'B', 'C', 'D', 'E'];
      let spy = 0;
      const N = 20_000;
      for (let i = 0; i < N; i++) {
        const { game: g } = createGame(cfg({ players, spyCount: 1, mode }), EMPTY_HISTORY, NOW, rng);
        if (g.spies.includes(g.starter)) spy++;
      }
      return spy / N;
    };
    expect(rate('words')).toBeCloseTo(0.5 / 4.5, 1.7); // ±0.01
    expect(rate('questions')).toBeCloseTo(1 / 5, 1.7);
  });

  it('a soft-weighted location can still come up (never fully excluded)', () => {
    const rng = xorshift(3);
    const pool = POOL.slice(0, 2);
    let repeats = 0;
    for (let i = 0; i < 2000; i++) {
      const { game } = createGame(cfg({ pool }), { ...EMPTY_HISTORY, recent: [pool[0]!.key] }, NOW, rng);
      if (game.locationKey === pool[0]!.key) repeats++;
    }
    // 15 / 115 ≈ 13 %
    expect(repeats).toBeGreaterThan(180);
    expect(repeats).toBeLessThan(340);
  });

  it('history threads through consecutive games: recent stays unique and capped, two spy rounds kept', () => {
    const rng = xorshift(9);
    let h: History = EMPTY_HISTORY;
    const big = Array.from({ length: 400 }, (_, i) => item(`Місце ${i}`));
    for (let i = 0; i < 700; i++) {
      h = createGame(cfg({ pool: big, players: labels(9), spyCount: 2 }), h, NOW + i, rng).history;
      expect(new Set(h.recent).size).toBe(h.recent.length);
      expect(h.recent.length).toBeLessThanOrEqual(RECENT_CAP);
      expect(h.spyRounds.length).toBeLessThanOrEqual(2);
      expect(h.spyRounds[0]).toHaveLength(2);
    }
    expect(h.recent).toHaveLength(RECENT_CAP);
  });
});

describe('cardFor', () => {
  const make = (patch: Partial<GameConfig>, spyRules: Partial<Rules> = {}): Game =>
    createGame(cfg({ ...patch, rules: { ...DEFAULT_RULES, ...spyRules } }), EMPTY_HISTORY, NOW, xorshift(11)).game;
  const multiModulePool = [item('Банк', 'm1'), item('Лев', 'm2'), item('Борщ', 'm3')];

  it('civilian sees the location and "Тема: <module>" (or "Тема: невідома" when it has no name)', () => {
    const g = make({});
    const civ = [0, 1, 2, 3, 4].find((i) => !isSpy(g, i))!;
    expect(cardFor(g, civ)).toEqual({ title: g.location, note: 'Набір «Місця»', spy: false });
    expect(cardFor({ ...g, moduleName: '' }, civ)).toEqual({ title: g.location, note: 'Набір невідомий', spy: false });
  });

  it('spy card never shows the location', () => {
    const g = make({ players: labels(10), spyCount: 3 }, { spiesKnowEachOther: true, spyKnowsTheme: true });
    for (const s of g.spies) {
      const c = cardFor(g, s);
      expect(c.title).toBe('Ти шпигун');
      expect(c.note).not.toContain(g.location);
    }
  });

  it('spiesKnowEachOther lists the OTHER spies only', () => {
    const g = make({ players: labels(10), spyCount: 3 }, { spiesKnowEachOther: true });
    expect(g.spies).toHaveLength(3);
    for (const s of g.spies) {
      const note = cardFor(g, s).note;
      expect(note.startsWith(`${setNote(g)}. Інші шпигуни: `)).toBe(true);
      for (const o of g.spies) {
        if (o === s) expect(note).not.toContain(g.players[o]!);
        else expect(note).toContain(g.players[o]!);
      }
    }
    const two = make({ players: labels(9), spyCount: 2 }, { spiesKnowEachOther: true });
    const [a, b] = two.spies as [number, number];
    expect(cardFor(two, a).note).toBe(`${setNote(two)}. Ще один шпигун: ${two.players[b]}`);
  });

  it('a lone spy with spiesKnowEachOther gets the normal spy note', () => {
    const g = make({}, { spiesKnowEachOther: true });
    expect(cardFor(g, g.spies[0]!)).toEqual({ title: 'Ти шпигун', note: setNote(g), spy: true });
  });

  it('several modules: the spy sees the theme only with spyKnowsTheme; one module: always (it is public)', () => {
    const g = make({ pool: multiModulePool }, { spyKnowsTheme: true });
    expect(cardFor(g, g.spies[0]!)).toEqual({ title: 'Ти шпигун', note: `Набір «${g.moduleName}»`, spy: true });
    const hidden = make({ pool: multiModulePool }, { spyKnowsTheme: false });
    expect(hidden.themeHint).toBeNull();
    expect(cardFor(hidden, hidden.spies[0]!).note).toBe('Набір невідомий');
    const single = make({}, { spyKnowsTheme: false });
    expect(single.themeHint).toBe(single.moduleName);
    // Same wording as the civilians' card: nothing to tell the spy apart by.
    const civ = single.players.findIndex((_, i) => !isSpy(single, i));
    expect(cardFor(single, single.spies[0]!).note).toBe(cardFor(single, civ).note);
  });

  it('the theme hint is shown even when spies also know each other', () => {
    const g = make({ pool: multiModulePool, players: labels(10), spyCount: 2 }, { spyKnowsTheme: true, spiesKnowEachOther: true });
    expect(g.themeHint).not.toBeNull();
    expect(cardFor(g, g.spies[0]!).note).toBe(`Набір «${g.themeHint}». Ще один шпигун: ${g.players[g.spies[1]!]}`);
  });
});

describe('transitions', () => {
  const fresh = (timerMs = 0, rules: Partial<Rules> = {}): Game =>
    deepFreeze(createGame(cfg({ players: labels(3), timerMs, rules: { ...DEFAULT_RULES, ...rules } }), EMPTY_HISTORY, NOW, xorshift(5)).game);
  const dealAll = (g: Game): Game => {
    let x = g;
    for (let i = 0; i < x.players.length; i++) x = dealNext(recordOpen(x, i));
    return x;
  };
  /** Online: everybody has looked, the clock starts by itself. */
  const begin = (g: Game, now: number): Game => startRound({ ...dealAll(g), phase: 'ready' }, now);

  it('recordOpen counts only the current card during the deal', () => {
    const g = fresh();
    expect(recordOpen(g, 1)).toBe(g);
    const once = recordOpen(g, 0);
    expect(once.opens).toEqual([1, 0, 0]);
    expect(recordOpen(once, 0).opens).toEqual([2, 0, 0]);
    expect(g.opens).toEqual([0, 0, 0]);
  });

  it('dealNext refuses while the current card was never opened', () => {
    const g = fresh();
    expect(dealNext(g)).toBe(g);
    const next = dealNext(recordOpen(g, 0));
    expect(next.dealIdx).toBe(1);
    expect(dealNext(next)).toBe(next);
  });

  it('after the last card the round is open at once, its clock waiting for a tap', () => {
    const r = dealAll(fresh(60_000));
    expect(r.phase).toBe('round');
    expect(clockWaits(r)).toBe(true);
    expect(timeLeft(r, NOW + 500_000)).toBe(60_000);
    expect(clockWaits(resumeTimer(r, NOW))).toBe(false);
    expect(clockWaits(dealAll(fresh(0)))).toBe(false);
    expect(r.dealIdx).toBe(2);
    expect(dealNext(r)).toBe(r);
    expect(recordOpen(r, 2)).toBe(r);
  });

  it('a clock that was started stays started, even paused with a full minute added', () => {
    const paused = pauseTimer(resumeTimer(dealAll(fresh(60_000)), NOW), NOW);
    expect(clockWaits(paused)).toBe(false);
    expect(clockWaits(addMinute(paused, NOW))).toBe(false);
    // A minute added before the start does not start it.
    expect(clockWaits(addMinute(dealAll(fresh(60_000)), NOW))).toBe(true);
  });

  it('a phone clock set back never shows more time than the round has', () => {
    const r = resumeTimer(dealAll(fresh(60_000)), NOW);
    expect(timeLeft(r, NOW - 3_600_000)).toBe(60_000);
  });

  it('extraOpens lists cards opened more than once', () => {
    const g = recordOpen(recordOpen(fresh(), 0), 0);
    expect(extraOpens(g)).toEqual([{ name: 'Гравець 1', count: 2 }]);
  });

  it('startRound only from "ready"; sets timerEndsAt only with a timer', () => {
    const r1 = begin(fresh(0), NOW);
    expect(r1.phase).toBe('round');
    expect(r1.timerEndsAt).toBeNull();
    expect(timeLeft(r1, NOW + 5000)).toBe(0);
    expect(isTimerRunning(r1)).toBe(false);

    const r2 = begin(fresh(60_000), NOW);
    expect(r2.timerEndsAt).toBe(NOW + 60_000);
    expect(isTimerRunning(r2)).toBe(true);

    const deal = fresh(60_000);
    expect(startRound(deal, NOW)).toBe(deal);
    expect(startRound(r2, NOW)).toBe(r2);
  });

  it('timeLeft / pause / resume / addMinute with an injected clock', () => {
    const r = begin(fresh(120_000), NOW);
    expect(timeLeft(r, NOW + 20_000)).toBe(100_000);
    expect(timeLeft(r, NOW + 500_000)).toBe(0);

    const paused = pauseTimer(r, NOW + 20_000);
    expect(paused.timerEndsAt).toBeNull();
    expect(paused.timerLeft).toBe(100_000);
    expect(isTimerRunning(paused)).toBe(false);
    expect(timeLeft(paused, NOW + 999_999)).toBe(100_000);
    expect(pauseTimer(paused, NOW + 30_000)).toBe(paused);

    const resumed = resumeTimer(paused, NOW + 50_000);
    expect(resumed.timerEndsAt).toBe(NOW + 150_000);
    expect(resumeTimer(resumed, NOW + 60_000)).toBe(resumed);

    const plus = addMinute(resumed, NOW + 50_000);
    expect(timeLeft(plus, NOW + 50_000)).toBe(160_000);
    expect(isTimerRunning(plus)).toBe(true);
    expect(plus.timerTotal).toBe(160_000);

    const plusPaused = addMinute(paused, NOW + 50_000);
    expect(plusPaused.timerEndsAt).toBeNull();
    expect(plusPaused.timerLeft).toBe(160_000);
  });

  it('addMinute after the timer ran out restarts it; resume of an exhausted timer is a no-op', () => {
    const r = begin(fresh(60_000), NOW);
    const late = NOW + 90_000;
    const more = addMinute(r, late);
    expect(more.timerEndsAt).toBe(late + 60_000);
    expect(timeLeft(more, late)).toBe(60_000);
    const exhausted = pauseTimer(r, late);
    expect(exhausted.timerLeft).toBe(0);
    expect(resumeTimer(exhausted, late)).toBe(exhausted);
  });

  it('timer actions are no-ops without a timer or outside the round', () => {
    const noTimer = begin(fresh(0), NOW);
    expect(addMinute(noTimer, NOW)).toBe(noTimer);
    expect(pauseTimer(noTimer, NOW)).toBe(noTimer);
    expect(resumeTimer(noTimer, NOW)).toBe(noTimer);
    const deal = fresh(60_000);
    expect(addMinute(deal, NOW)).toBe(deal);
    expect(pauseTimer(deal, NOW)).toBe(deal);
    expect(resumeTimer(deal, NOW)).toBe(deal);
  });

  it('recordCheck respects allowRecheck, the phase and the index range', () => {
    const allowed = dealAll(fresh(0, { allowRecheck: true }));
    const checked = recordCheck(recordCheck(allowed, 2), 2);
    expect(checked.checks).toEqual([0, 0, 2]);
    expect(rechecks(checked)).toEqual([{ name: 'Гравець 3', count: 2 }]);
    expect(recordCheck(allowed, -1)).toBe(allowed);
    expect(recordCheck(allowed, 3)).toBe(allowed);

    const denied = dealAll(fresh(0, { allowRecheck: false }));
    expect(recordCheck(denied, 0)).toBe(denied);
    const deal = fresh(0, { allowRecheck: true });
    expect(recordCheck(deal, 0)).toBe(deal);
  });

  it('reveal works after the deal only and freezes the timer', () => {
    const round = begin(fresh(120_000), NOW);
    const shown = reveal(round, NOW + 30_000);
    expect(shown.phase).toBe('reveal');
    expect(shown.timerEndsAt).toBeNull();
    expect(shown.timerLeft).toBe(90_000);
    expect(reveal(shown, NOW + 60_000)).toBe(shown);

    const ready = dealAll(fresh(0));
    expect(reveal(ready, NOW).phase).toBe('reveal');
    const deal = fresh(0);
    expect(reveal(deal, NOW)).toBe(deal);
  });

  it('a short glance away changes nothing; a long absence stops the clock where it was left', () => {
    const r = begin(fresh(120_000), NOW);
    const left = goAway(r, NOW + 10_000);
    expect(goAway(left, NOW + 15_000)).toBe(left);
    const glance = comeBack(left, NOW + 10_000 + AWAY_MS - 1);
    expect(timeLeft(glance, NOW + 40_000)).toBe(80_000);
    expect(isTimerRunning(glance)).toBe(true);

    const back = comeBack(left, NOW + 70_000);
    expect(isTimerRunning(back)).toBe(false);
    expect(timeLeft(back, NOW + 70_000)).toBe(110_000);
    expect(clockWaits(back)).toBe(false);
    // «Продовжити»: from where it was left. «Час ішов»: as if it had never stopped.
    expect(timeLeft(resumeTimer(back, NOW + 70_000), NOW + 70_000)).toBe(110_000);
    const counted = countAbsence(back, NOW + 70_000);
    expect(isTimerRunning(counted)).toBe(true);
    expect(timeLeft(counted, NOW + 70_000)).toBe(50_000);
    const late = countAbsence(back, NOW + 900_000);
    expect(timeLeft(late, NOW + 900_000)).toBe(0);
    expect(isTimerRunning(late)).toBe(false);
    // Nothing runs: leaving and coming back leave no trace.
    const still = begin(fresh(0), NOW);
    expect(goAway(still, NOW)).toBe(still);
    expect(comeBack(still, NOW + 99_000)).toBe(still);
  });

  it('the vote holds two closed answers; talking on is possible until one of them is open', () => {
    const r = begin(fresh(120_000), NOW);
    const v = callVote(r, NOW + 20_000);
    expect(v.phase).toBe('vote');
    expect([v.shownSpy, v.shownPlace]).toEqual([false, false]);
    expect(isTimerRunning(v)).toBe(false);
    const talk = backToTalk(v, NOW + 60_000);
    expect(talk.phase).toBe('round');
    expect(timeLeft(talk, NOW + 60_000)).toBe(100_000);
    // A paused clock stays paused.
    expect(isTimerRunning(backToTalk(callVote(pauseTimer(r, NOW + 20_000), NOW + 30_000), NOW + 40_000))).toBe(false);

    const spyShown = openAnswer(v, 'spy');
    expect(spyShown.phase).toBe('vote');
    expect(backToTalk(spyShown, NOW + 60_000)).toBe(spyShown);
    expect(openAnswer(spyShown, 'place').phase).toBe('reveal');
    expect(openAnswer(openAnswer(v, 'place'), 'spy').phase).toBe('reveal');
    expect(openAnswer(r, 'spy')).toBe(r);
    expect(callVote(v, NOW)).toBe(v);
  });

  it('a name can be written on the cover only before the card is opened, and stays unique', () => {
    const g = dealNext(recordOpen(renameSeat(fresh(), 0, 'Оля'), 0));
    expect(g.players[0]).toBe('Оля');
    expect(renameSeat(g, 0, 'Іра')).toBe(g);
    expect(renameSeat(g, 1, '')).toBe(g);
    expect(renameSeat(g, 1, 'оля').players[1]).toBe('оля 2');
    const opened = recordOpen(g, 1);
    expect(renameSeat(opened, 1, 'Іра')).toBe(opened);
  });

  it('transitions never mutate their input (every intermediate state is deep-frozen)', () => {
    const g = fresh(60_000);
    const f = <T,>(x: T): T => deepFreeze(x);
    expect(() => {
      let x = g;
      for (let i = 0; i < 3; i++) x = f(dealNext(f(recordOpen(f(recordOpen(x, i)), i))));
      x = f(resumeTimer(x, NOW));
      x = f(comeBack(f(goAway(x, NOW)), NOW + 1));
      x = f(pauseTimer(x, NOW + 1));
      x = f(resumeTimer(x, NOW + 2));
      x = f(addMinute(x, NOW + 3));
      x = f(recordCheck(x, 0));
      x = f(backToTalk(f(callVote(x, NOW + 4)), NOW + 5));
      x = f(openAnswer(f(openAnswer(f(callVote(x, NOW + 6)), 'spy')), 'place'));
      expect(x.phase).toBe('reveal');
    }).not.toThrow();
    expect(g.phase).toBe('deal');
    expect(g.opens).toEqual([0, 0, 0]);
  });
});
