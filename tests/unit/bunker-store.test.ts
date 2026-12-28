/**
 * The offline store of «Бункер» (src/games/bunker/state/store.ts): what goes into the backup file and
 * comes back out of it, the shared number of people, and a deal that remembers its cards.
 */
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { wakeAll } from '../../src/games/registry';
import { bootApp, resetApp } from '../../src/boot';
import { exportModule, LIMITS } from '../../src/games/bunker/logic/content';
import * as store from '../../src/games/bunker/state/store';
import { ADULT, BASE } from './bunker-helpers';

beforeAll(async () => {
  await bootApp();
  await wakeAll();
});
beforeEach(async () => {
  await resetApp();
  await store.loadBuiltins();
});

const own = (name: string, rating: 'base' | '16' = 'base') => exportModule({ ...BASE, id: 'x', name, rating });

describe('the backup', () => {
  it('brings the setup, the 16+ switch and the own sets back, but never a game in progress', async () => {
    store.setCount(8);
    store.patchSetup({ speech: 45, discussion: 120, plan: 'full' });
    store.setAdult(true);
    expect(store.importModuleText(own('Дача')).ok).toBe(true);
    expect(store.importModuleText(own('Нічна зміна', '16')).ok).toBe(true);
    store.newGame();
    const secret = store.play.value!.game.d[0]![1]!;
    const text = JSON.stringify(store.backupBunker());
    expect(text).not.toContain(secret);
    expect(text).not.toContain('"shown"');
    const want = [store.setup.value, store.prefs.value, store.userModules.value];

    await resetApp();
    expect(store.userModules.value).toEqual([]);
    store.restoreBunker(JSON.parse(text));
    expect([store.setup.value, store.prefs.value, store.userModules.value]).toEqual(want);
    expect(store.userModules.value.map((m) => m.entry.enabled)).toEqual([true, false]); // 16+ stays off
    expect(store.play.value).toBeNull();
  });

  it('replaces what was there, and reads nothing out of a damaged part', () => {
    store.importModuleText(own('Стара'));
    store.setCount(12);
    const before = [store.setup.value, store.userModules.value];
    for (const bad of [null, 'x', [], {}, { setup: 'x', prefs: 1, modules: 'x' }]) {
      store.restoreBunker(bad);
      expect([store.setup.value, store.userModules.value]).toEqual(before);
    }
    const good = { id: 'm-1', enabled: true, module: JSON.parse(own('Нова')) };
    store.restoreBunker({ modules: [{ ...good, id: 'base' }, { id: 'm-2', enabled: true, module: 'x' }, { id: 'm-3' }, good] });
    expect(store.userModules.value.map((m) => m.module.name)).toEqual(['Нова']);
  });

  it('keeps to the limits of the library', () => {
    const module = JSON.parse(own('Набір'));
    store.restoreBunker({ modules: Array.from({ length: LIMITS.modules + 30 }, (_, i) => ({ id: `m${i}`, enabled: true, module })) });
    expect(store.userModules.value.length).toBeGreaterThan(0);
    expect(store.userModules.value.length).toBeLessThanOrEqual(LIMITS.modules);
  });
});

describe('a new game', () => {
  it('keeps the cards of the last three games in the box', () => {
    store.setCount(5);
    const games = Array.from({ length: 8 }, () => {
      store.newGame();
      return store.play.value!.game;
    });
    games.forEach((g, i) => {
      for (const old of games.slice(Math.max(0, i - 3), i)) {
        expect(g.cat.title).not.toBe(old.cat.title);
        expect(g.feat.filter((x) => old.feat.includes(x))).toEqual([]);
        const texts = (x: typeof g) => x.d.flatMap((row) => row.filter((_, c) => c > 1));
        expect(texts(g).filter((x) => texts(old).includes(x))).toEqual([]);
      }
    });
    expect(store.history.value.games).toHaveLength(3);
  });

  it('says what is missing when the table is too small or a set too short, and leaves the old game alone', () => {
    store.setCount(4);
    store.newGame();
    const was = store.play.value;
    store.patchSetup({ names: true }); // nobody is on the list
    expect(() => store.newGame()).toThrow(store.SetupError);
    expect(store.play.value).toBe(was);
  });

  it('deals from the 16+ set only once it is switched on', () => {
    const adult = new Set(ADULT.fact.map((x) => x.t));
    store.setCount(16);
    for (let i = 0; i < 6; i++) {
      store.newGame();
      expect(store.play.value!.game.d.some((row) => adult.has(row[5]!))).toBe(false);
    }
    store.setAdult(true);
    let seen = false;
    for (let i = 0; i < 6; i++) {
      store.newGame();
      seen ||= store.play.value!.game.d.some((row) => adult.has(row[5]!));
    }
    expect(seen).toBe(true);
  });
});
