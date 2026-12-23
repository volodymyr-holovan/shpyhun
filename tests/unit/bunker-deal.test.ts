/**
 * «Бункер» deal (src/games/bunker/logic/deal.ts): the pool and the policy filter, the 16+ module,
 * forms by sex, ages, and the balance property test (§6.2) on minimum-size and adversarial pools.
 */
import { describe, expect, it } from 'vitest';
import { MINIMUMS, TRAIT_CATS } from '../../src/games/bunker/content/lint';
import type { BunkerModule, Trait, Value } from '../../src/games/bunker/logic/content';
import { buildPool, deal, DealError, drawAge, healthCap, meetsTargets, RELAX, KEY_LETTERS, shortfall, unseen, type Pool } from '../../src/games/bunker/logic/deal';
import { HISTORY_GAMES, parseHistory, pushHistory, type BunkerHistory } from '../../src/games/bunker/logic/persist';
import { FEATURES_TOTAL, THREATS } from '../../src/games/bunker/logic/rules';
import { ADULT, BASE, body, seeded } from './bunker-helpers';

/** A synthetic module: `count(cat)` items per trait category with values from `v(i)` and health severities from `sev(i)`. */
function synthetic(count: (cat: string) => number, v: (cat: string, i: number) => Value, sev: (i: number) => number = (i) => i % 4): BunkerModule {
  const traits = (cat: string): Trait[] =>
    Array.from({ length: count(cat) }, (_, i) =>
      cat === 'profession'
        ? { m: `П${cat}${i}м`, f: `П${cat}${i}ж`, v: v(cat, i) }
        : { t: `Т ${cat} ${i}`, v: v(cat, i), ...(cat === 'health' ? { sev: sev(i) } : {}) },
    );
  return {
    id: 'syn',
    name: 'S',
    description: '',
    rating: 'base',
    profession: traits('profession'),
    body: traits('body'),
    health: traits('health'),
    hobby: traits('hobby'),
    baggage: traits('baggage'),
    fact: traits('fact'),
    catastrophe: [{ title: 'Кат', text: 'Текст', years: 2, tags: ['природа'] }],
    feature: Array.from({ length: FEATURES_TOTAL }, (_, i) => ({ t: `Ф ${i}` })),
    threat: Array.from({ length: THREATS }, (_, i) => ({ t: `З ${i}` })),
  };
}

const thirds = (_: string, i: number): Value => ((i % 3) - 1) as Value;
const MIN = synthetic((c) => MINIMUMS.base[c as keyof typeof MINIMUMS.base], thirds);

/** Checks every invariant that must hold whatever the pool. */
function checkDeal(pool: Pool, n: number, seed: number) {
  const r = deal({ n, kind: n <= 6 ? 'quick' : 'full', pool, body, rng: seeded(seed) });
  const g = r.game;
  // Plain checks with one assertion: expect() per text would dominate the run time of 10,000 deals.
  const complete = g.d.length === n && g.d.every((row) => row.length === 6 && row.every((t) => t.length > 0));
  // No item repeats across the deal, in any category.
  const unique = TRAIT_CATS.every((_, c) => new Set(r.picks.map((p) => p[c]!.key)).size === n);
  if (!complete || !unique) expect({ seed, n, complete, unique }).toEqual({ seed, n, complete: true, unique: true });
  return r;
}

describe('the deal on minimum-size pools (property)', () => {
  it('meets every target for 10,000 seeds across N = 4…16', () => {
    const pool = buildPool([MIN]);
    for (let seed = 0; seed < 10_000; seed++) {
      const n = 4 + (seed % 13);
      const r = checkDeal(pool, n, seed);
      const severe = r.picks.filter((p) => (p[2]!.sev ?? 1) >= 2).length;
      const ok = r.relax.every((l) => l === RELAX.strict) && r.picks.every((p) => meetsTargets(p.map((x) => x.v))) && severe <= healthCap(n);
      if (!ok) expect({ seed, n, relax: r.relax, severe }).toBe('every target met');
    }
  }, 60_000);

  it('meets every target on the built-in base module', () => {
    const pool = buildPool([BASE]);
    for (let seed = 0; seed < 1000; seed++) {
      const n = 4 + (seed % 13);
      const r = checkDeal(pool, n, seed);
      expect(r.relax.every((l) => l === RELAX.strict)).toBe(true);
    }
  });
});

describe('the deal on adversarial pools', () => {
  const N = 16;
  const cases: [string, BunkerModule, number][] = [
    // Satisfiable: professions all useful, everything else situational except weak hobbies.
    ['useful professions, weak hobbies', synthetic(() => N, (c) => (c === 'profession' ? 1 : c === 'hobby' ? -1 : 0), (i) => i % 2), RELAX.strict],
    // Half the health cards severe and exactly N of them: the health cap has to give way for 16 players.
    ['half the health severe', synthetic(() => N, (c) => (c === 'profession' ? 1 : c === 'hobby' ? -1 : 0)), RELAX.noHealthCap],
    // No −1 anywhere: the minimums must relax.
    ['nothing weak', synthetic(() => N, (_, i) => (i % 2 ? 1 : 0)), RELAX.any],
    // Everything useful: the +1 cap must relax too.
    ['everything useful', synthetic(() => N, () => 1), RELAX.any],
    // Everything weak: the −1 cap can only go at the last level.
    ['everything weak', synthetic(() => N, () => -1), RELAX.any],
    // Every health card severe: the health cap must relax.
    ['all health severe', synthetic(() => N, thirds, () => 3), RELAX.any],
    // Exactly N per category with lopsided values.
    ['exactly N, lopsided', synthetic(() => N, (c, i) => (i < 2 ? -1 : c === 'fact' ? 1 : 0)), RELAX.any],
  ];

  for (const [name, mod, worst] of cases) {
    it(`${name}: terminates, complete and unique; relaxes no further than needed`, () => {
      const pool = buildPool([mod]);
      for (let seed = 0; seed < 300; seed++) {
        const n = 4 + (seed % 13);
        const r = checkDeal(pool, n, seed);
        expect(Math.max(...r.relax)).toBeLessThanOrEqual(worst);
        // A dossier dealt strictly always meets the targets.
        r.picks.forEach((p, i) => {
          if (r.relax[i] === RELAX.strict) expect(meetsTargets(p.map((x) => x.v))).toBe(true);
        });
        if (worst === RELAX.strict) expect(r.relax.every((l) => l === RELAX.strict)).toBe(true);
      }
    });
  }

  it('the health cap holds unless it had to relax', () => {
    const pool = buildPool([synthetic(() => 20, thirds, (i) => (i < 10 ? 3 : 0))]);
    for (let seed = 0; seed < 300; seed++) {
      const n = 4 + (seed % 13);
      const r = checkDeal(pool, n, seed);
      const severe = r.picks.filter((p) => (p[2]!.sev ?? 1) >= 2).length;
      if (r.relax.every((l) => l < RELAX.noHealthCap)) expect(severe).toBeLessThanOrEqual(healthCap(n));
    }
  });
});

describe('pool, policy and forms', () => {
  it('names the shortfall and refuses to deal from a short pool', () => {
    const short = synthetic((c) => (c === 'baggage' ? 9 : 20), thirds);
    const pool = buildPool([short]);
    expect(shortfall(pool, 12)).toEqual([{ cat: 'baggage', have: 9, need: 12 }]);
    expect(() => deal({ n: 12, kind: 'full', pool, body, rng: seeded(1) })).toThrow(DealError);
    expect(() => deal({ n: 3, kind: 'full', pool, body })).toThrow(RangeError);
  });

  it('the base module always meets the deal requirement for 16 players', () => {
    expect(shortfall(buildPool([BASE]), 16)).toEqual([]);
  });

  it('filters war-tagged catastrophes while war is excluded, and brings them back when it is not', () => {
    const mod = { ...MIN, catastrophe: [...MIN.catastrophe, { title: 'Ворожий напад', text: 'Війна.', years: 3, tags: ['війна' as const] }] };
    expect(buildPool([mod]).catastrophe.map((c) => c.title)).toEqual(['Кат']);
    expect(buildPool([mod], []).catastrophe.map((c) => c.title)).toEqual(['Кат', 'Ворожий напад']);
  });

  it('drops war-adjacent traits from stored data while war is excluded', () => {
    const mod = { ...MIN, baggage: [...MIN.baggage, { t: 'Карта бомбосховищ', v: 0 as const }] };
    expect(buildPool([mod]).traits.baggage.some((x) => x.t === 'Карта бомбосховищ')).toBe(false);
  });

  it('deals 16+ items only when the module is on', () => {
    const adultKeys = new Set(buildPool([ADULT]).traits.profession.map((x) => x.key));
    const baseOnly = buildPool([BASE]);
    expect(baseOnly.traits.profession.some((x) => adultKeys.has(x.key))).toBe(false);
    const both = buildPool([BASE, ADULT]);
    expect(both.traits.profession.length).toBe(BASE.profession.length + ADULT.profession.length);
    let seen = false;
    for (let seed = 0; seed < 50 && !seen; seed++) {
      seen = deal({ n: 16, kind: 'full', pool: both, body, rng: seeded(seed) }).picks.some((p) => adultKeys.has(p[0]!.key));
    }
    expect(seen).toBe(true);
  });

  it('keeps one copy of an item that two modules share', () => {
    expect(buildPool([MIN, MIN]).traits.hobby).toHaveLength(MIN.hobby.length);
  });

  it('uses the form that matches the sex; common professions stay neutral', () => {
    const pool = buildPool([BASE]);
    for (let seed = 0; seed < 200; seed++) {
      const r = deal({ n: 8, kind: 'full', pool, body, rng: seeded(seed) });
      r.picks.forEach((p, s) => {
        const prof = p[0]!;
        const sex = r.game.sex[s]!;
        expect(r.game.d[s]![0]).toBe(prof.common ? prof.t : sex === 'm' ? prof.m : prof.f);
        expect(r.game.d[s]![1]!.startsWith(sex === 'm' ? 'Чоловік, ' : 'Жінка, ')).toBe(true);
      });
    }
  });

  it('draws ages 18–80, about 70 % in 22–60', () => {
    const rng = seeded(9);
    let mid = 0;
    for (let i = 0; i < 20_000; i++) {
      const a = drawAge(rng);
      expect(a).toBeGreaterThanOrEqual(18);
      expect(a).toBeLessThanOrEqual(80);
      if (a >= 22 && a <= 60) mid++;
    }
    expect(mid / 20_000).toBeGreaterThan(0.67);
    expect(mid / 20_000).toBeLessThan(0.73);
  });

  it('freezes every text into the game and starts at the briefing', () => {
    const r = deal({ n: 6, kind: 'quick', pool: buildPool([BASE]), body, rng: seeded(3) });
    expect(r.game).toMatchObject({ v: 1, n: 6, places: 3, plan: [0, 0, 1, 2], phase: 'briefing', featShown: 0, round: 0 });
    expect(r.game.feat).toHaveLength(FEATURES_TOTAL);
    expect(r.game.threat).toHaveLength(THREATS);
    expect(r.keys).toHaveLength((1 + FEATURES_TOTAL + THREATS + 6 * TRAIT_CATS.length) * KEY_LETTERS);
  });
});

describe('the cards of the last games stay in the box', () => {
  /** `games` deals in a row, each with the history the app would keep. */
  function evening(pool: Pool, n: number, games: number, seed: number) {
    let h: BunkerHistory = { games: [] };
    const rng = seeded(seed);
    return Array.from({ length: games }, () => {
      const r = deal({ n, kind: 'quick', pool, body, recent: h.games, rng });
      h = pushHistory(h, r.keys);
      return { cat: r.game.cat.title, feat: r.game.feat, threat: r.game.threat, traits: r.picks.flat().map((x) => x.key) };
    });
  }
  const common = (a: readonly string[], b: readonly string[]) => a.filter((x) => b.includes(x));

  it('six players never meet a card of the last three games', () => {
    const pool = buildPool([BASE]);
    for (let seed = 0; seed < 25; seed++) {
      const all = evening(pool, 6, 6, seed);
      all.forEach((g, i) => {
        for (const old of all.slice(Math.max(0, i - HISTORY_GAMES), i)) {
          expect(common(g.traits, old.traits)).toEqual([]);
          expect(common(g.feat, old.feat)).toEqual([]);
          expect(common(g.threat, old.threat)).toEqual([]);
          expect(g.cat).not.toBe(old.cat);
        }
      });
    }
  });

  it('the largest table never meets a card of the game before', () => {
    const pool = buildPool([BASE]);
    for (let seed = 0; seed < 10; seed++) {
      const all = evening(pool, 16, 4, seed);
      all.slice(1).forEach((g, i) => expect(common(g.traits, all[i]!.traits)).toEqual([]));
    }
  });

  it('a pool too small for that still deals, as many games back as it can', () => {
    const pool = buildPool([MIN]);
    for (let seed = 0; seed < 20; seed++) {
      // One catastrophe, five features, two threats: they simply come again.
      for (const g of evening(pool, 16, 5, seed)) expect(new Set(g.traits).size).toBe(16 * TRAIT_CATS.length);
    }
    const items = ['a', 'b', 'c', 'd', 'e'].map((hkey) => ({ hkey }));
    const keys = (recent: string[][], need: number) => unseen(items, recent, need).map((x) => x.hkey).join('');
    expect(keys([['a'], ['b'], ['c']], 2)).toBe('de');
    expect(keys([['a'], ['b'], ['c']], 3)).toBe('cde'); // the oldest game is forgotten first
    expect(keys([['a'], ['b'], ['c']], 4)).toBe('bcde');
    expect(keys([['a', 'b'], ['c']], 4)).toBe('abcde'); // not even the last game can be spared
  });

  it('keeps the balance while it avoids them', () => {
    const pool = buildPool([BASE]);
    let strict = 0;
    let total = 0;
    for (let seed = 0; seed < 40; seed++) {
      let h: BunkerHistory = { games: [] };
      const rng = seeded(seed);
      for (let i = 0; i < 4; i++) {
        const r = deal({ n: 9, kind: 'full', pool, body, recent: h.games, rng });
        h = pushHistory(h, r.keys);
        strict += r.relax.filter((x) => x === RELAX.strict).length;
        total += r.relax.length;
        expect(r.picks.map((d) => d[2]!).filter((x) => (x.sev ?? 1) >= 2).length).toBeLessThanOrEqual(healthCap(9));
      }
    }
    expect(strict / total).toBeGreaterThan(0.99);
  });

  it('a history without the traits (1.5.0) keeps its catastrophe away and deals', () => {
    const pool = buildPool([BASE]);
    const h = parseHistory({ games: [pool.catastrophe[0]!.hkey] })!;
    for (let seed = 0; seed < 300; seed++) expect(deal({ n: 4, kind: 'quick', pool, body, recent: h.games, rng: seeded(seed) }).game.cat.title).not.toBe(pool.catastrophe[0]!.title);
  });
});
