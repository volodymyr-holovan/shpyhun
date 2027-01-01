/**
 * store.ts is a module singleton: every test boots a fresh copy via
 * vi.resetModules() + dynamic import, with an in-memory backend. Built-in modules
 * are mocked (except in the content smoke test) so nothing depends on the real
 * content files.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { signal } from '@preact/signals';
import type { Backend } from '../../src/core/state/storage';
import type { BuiltinModule } from '../../src/games/spy/data/builtin';
import { autoSpies, autoTimerMinutes, clampSpies, maxSpies } from '../../src/games/spy/logic/engine';
import { LIMITS } from '../../src/games/spy/logic/modules';

type StoreMod = typeof import('../../src/games/spy/state/store');
type StorageMod = typeof import('../../src/core/state/storage');

const cp = (...codes: number[]): string => String.fromCodePoint(...codes);
const ZWSP = cp(0x200b);
const BOM = cp(0xfeff);
const HOUR = 60 * 60 * 1000;
const ID_RE = /^[a-z0-9-]{1,64}$/;

const FAKE_BUILTINS: BuiltinModule[] = [
  { id: 'places-classic', name: 'Класика', description: 'Класичні місця', tag: 'місця', difficulty: 1, locations: ['Банк', 'Лікарня', 'Школа', 'Пляж', 'Театр'] },
  { id: 'places-city', name: 'Місто', description: '', tag: 'місця', difficulty: 1, locations: ['Парк', 'Банк', 'Метро', 'Вокзал'] },
  { id: 'food', name: 'Їжа', description: 'Страви', tag: 'їжа', difficulty: 1, locations: ['Борщ', 'Вареники', 'Сало'] },
];

const freezeBuiltins = (list: readonly BuiltinModule[]): readonly BuiltinModule[] =>
  Object.freeze(list.map((m) => Object.freeze({ ...m, locations: Object.freeze(m.locations.slice()) })));

interface Booted {
  store: StoreMod;
  storage: StorageMod;
  backend: Backend;
  /** Flush pending writes and read the backend. */
  data: () => Promise<Map<string, string>>;
}

let current: Booted | null = null;

afterEach(() => {
  current?.storage.flush();
  current = null;
  vi.doUnmock('../../src/games/spy/data/builtin');
});

const tick = () => new Promise<void>((r) => setTimeout(r, 0));

function seedOf(entries: Record<string, unknown>): Map<string, string> {
  return new Map(Object.entries(entries).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)]));
}

async function boot(
  seed: Map<string, string> | Record<string, unknown> = new Map(),
  opts: { builtins?: readonly BuiltinModule[] | 'real'; backend?: Backend | 'none' } = {},
): Promise<Booted> {
  current?.storage.flush();
  vi.resetModules();
  const builtins = opts.builtins ?? FAKE_BUILTINS;
  if (builtins === 'real') vi.doUnmock('../../src/games/spy/data/builtin');
  else vi.doMock('../../src/games/spy/data/builtin', () => ({ builtins: signal(freezeBuiltins(builtins)), startWith: signal(['places-classic', 'places-city']), nearPairs: signal([]), foreignId: (id: string) => /^(de|en|ru)-/.test(id), builtinId: (id: string) => /^(de|en|ru)-/.test(id) || builtins.some((m) => m.id === id), OWN_TAG: 'свої' }));
  const storage = await import('../../src/core/state/storage');
  const store = await import('../../src/games/spy/state/store');
  const backend = opts.backend && opts.backend !== 'none' ? opts.backend : storage.memoryBackend(seed instanceof Map ? seed : seedOf(seed));
  await store.bootStore(opts.backend === 'none' ? undefined : backend);
  const data = async () => {
    storage.flush();
    await tick();
    return backend.readAll();
  };
  current = { store, storage, backend, data };
  return current;
}

const snapshot = (s: StoreMod) => ({
  settings: s.settings.value,
  setup: s.setup.value,
  roster: s.roster.value,
  userModules: s.userModules.value,
  builtinPrefs: s.builtinPrefs.value,
  history: s.history.value,
  game: s.game.value,
});

const keysOf = (m: Map<string, string>) => [...m.keys()].sort();
const json = (m: Map<string, string>, k: string): unknown => JSON.parse(m.get(k)!);

/** A stored game produced by the real code path, for corruption tests. */
async function storedGame(): Promise<Record<string, unknown>> {
  const { store, data } = await boot();
  store.startGame();
  return json(await data(), 'game') as Record<string, unknown>;
}

/* ───────────────────────────── Boot ───────────────────────────── */

describe('bootStore — defaults', () => {
  it('an empty backend gives the defaults and no storage issue', async () => {
    const { store } = await boot();
    expect(snapshot(store)).toEqual({
      settings: store.DEFAULT_SETTINGS,
      setup: store.defaultSetup(),
      roster: [],
      userModules: [],
      builtinPrefs: [],
      history: { recent: [], spyRounds: [], lastStarter: null },
      game: null,
    });
    expect(store.storageIssue.value).toBe('none');
    expect(store.ready.value).toBe(true);
    expect(store.library.value.map((m) => m.id)).toEqual(['places-classic', 'places-city', 'food']);
    expect(store.players.value).toEqual(['Гравець 1', 'Гравець 2', 'Гравець 3', 'Гравець 4', 'Гравець 5']);
    expect(store.effectiveSpies.value).toBe(autoSpies(5));
  });

  it('the default pool is the union of the default modules, shared locations remember both', async () => {
    const { store } = await boot();
    const pool = store.activePool.value;
    expect(pool.map((p) => p.text)).toEqual(['Банк', 'Лікарня', 'Школа', 'Пляж', 'Театр', 'Парк', 'Метро', 'Вокзал']);
    expect(pool[0]!.moduleIds).toEqual(['places-classic', 'places-city']);
  });

  it('without a backend in a non-browser environment it falls back to memory and reports "unavailable"', async () => {
    const { store } = await boot(undefined, { backend: 'none' });
    expect(store.ready.value).toBe(true);
    expect(store.storageIssue.value).toBe('unavailable');
  });
});

describe('bootStore — round trip', () => {
  it('everything written is read back identically', async () => {
    const a = await boot();
    const s = a.store;
    s.patchSettings({ theme: 'dark', sound: false });
    s.patchSetup({ mode: 'questions', count: 7, spies: 2, timerQuestions: 300 });
    s.patchRules({ spyKnowsTheme: true, listSize: 20 });
    s.addPerson('Оля');
    s.addPerson('Петро');
    s.addPerson('Іра');
    const id = s.createModule({ name: 'Космос', description: 'Про космос', locations: ['Місяць', 'Марс', 'Венера'] })!;
    s.toggleInGame(id, true);
    s.toggleBuiltinLocation('places-classic', 'Банк', false);
    s.deleteModule('food');
    s.patchSetup({ useNames: true });
    s.startGame();
    const saved = await a.data();
    expect(keysOf(saved)).toEqual(['builtinPrefs', 'game', 'history', `mod:${id}`, 'modules', 'roster', 'settings', 'setup']);

    const b = await boot(saved);
    expect(snapshot(b.store)).toEqual(snapshot(s));
    expect(b.store.storageIssue.value).toBe('none');
  });
});

describe('bootStore — corrupted storage', () => {
  it('garbage JSON → defaults, storageIssue "corrupt", a corrupt:* copy of each unreadable key', async () => {
    const raw = { settings: '{oops', setup: 'nope', roster: '[', builtinPrefs: '{"a":', history: 'undefined', modules: '["u-1"' };
    const { store, data } = await boot({ ...raw, game: '{' });
    expect(snapshot(store)).toEqual({
      settings: store.DEFAULT_SETTINGS,
      setup: store.defaultSetup(),
      roster: [],
      userModules: [],
      builtinPrefs: [],
      history: { recent: [], spyRounds: [], lastStarter: null },
      game: null,
    });
    expect(store.storageIssue.value).toBe('corrupt');
    const saved = await data();
    for (const [k, v] of Object.entries(raw)) {
      const copies = [...saved.keys()].filter((x) => x.startsWith(`corrupt:${k}:`));
      expect(copies, k).toHaveLength(1);
      expect(saved.get(copies[0]!)).toBe(v);
    }
    // A broken game is dropped quietly, not reported as corruption.
    expect([...saved.keys()].some((k) => k.startsWith('corrupt:game'))).toBe(false);
    expect(saved.has('game')).toBe(false);
    // The defaults replace the garbage.
    expect(json(saved, 'settings')).toEqual(store.DEFAULT_SETTINGS);
  });

  it.each(['[]', '42', '"str"', 'null', 'true'])('a wrong top-level type (%s) for settings/setup/history is corrupt', async (v) => {
    const { store } = await boot({ settings: v, setup: v, history: v });
    expect(store.settings.value).toEqual(store.DEFAULT_SETTINGS);
    expect(store.setup.value).toEqual(store.defaultSetup());
    expect(store.storageIssue.value).toBe('corrupt');
  });

  it('roster / builtinPrefs / modules that are not arrays are corrupt', async () => {
    const { store } = await boot({ roster: { a: 1 }, builtinPrefs: 'x', modules: { 0: 'u-1' } });
    expect(store.roster.value).toEqual([]);
    expect(store.builtinPrefs.value).toEqual([]);
    expect(store.userModules.value).toEqual([]);
    expect(store.storageIssue.value).toBe('corrupt');
  });

  it('wrong field types fall back per field (not reported as corrupt)', async () => {
    const { store } = await boot({ settings: { theme: 'neon', reveal: 5, haptics: 'yes', sound: null, keepAwake: false } });
    expect(store.settings.value).toEqual({ theme: 'system', reveal: 'hold', haptics: true, sound: true, keepAwake: false, language: 'system' });
    expect(store.storageIssue.value).toBe('none');
  });

  it('setup: negative / huge numbers are clamped, junk ids and rules are dropped', async () => {
    const { store } = await boot({
      setup: {
        count: -5,
        spies: -3,
        timerWords: -100,
        timerQuestions: 1e12,
        mode: 'chess',
        useNames: 'yes',
        moduleIds: ['places-classic', 'BAD ID', 5, '__proto__', 'x'.repeat(65), null],
        rules: { listSize: 25, spyKnowsTheme: 'yes', allowRecheck: false, spiesKnowEachOther: true },
      },
    });
    expect(store.setup.value).toEqual({
      mode: 'words',
      useNames: false,
      count: 3,
      spies: 0,
      moduleIds: ['places-classic'],
      timerWords: 0,
      timerQuestions: store.TIMER_MAX_SEC,
      rules: { spyKnowsTheme: false, spiesKnowEachOther: true, allowRecheck: false, listSize: 0 },
    });
  });

  it('setup: upper clamps, TIMER_AUTO kept, non-array moduleIds → default', async () => {
    const { store } = await boot({ setup: { count: 1e300, spies: 1e9, timerWords: -1, moduleIds: 'places-classic' } });
    expect(store.setup.value.count).toBe(99);
    expect(store.setup.value.spies).toBe(99);
    expect(store.setup.value.timerWords).toBe(store.TIMER_AUTO);
    expect(store.setup.value.moduleIds).toEqual(store.defaultSetup().moduleIds);
  });

  it('huge arrays are capped everywhere', async () => {
    const roster = Array.from({ length: 10_000 }, (_, i) => ({ id: `p-${i}`, name: `Гравець ${i} ${'я'.repeat(30)}`, present: true }));
    const index = Array.from({ length: 100_000 }, (_, i) => `u-${i}`);
    const mod = (i: number) => ({ id: `u-${i}`, name: `M${i}`, description: '', locations: ['a', 'b'] });
    const t0 = performance.now();
    const { store } = await boot({
      roster,
      modules: index,
      'mod:u-0': mod(0),
      'mod:u-1': mod(1),
      'mod:u-299': mod(299),
      'mod:u-300': mod(300),
      history: {
        recent: Array.from({ length: 10_000 }, (_, i) => (i === 0 ? 'x'.repeat(1000) : `k${i}`)),
        spyRounds: Array.from({ length: 10 }, () => Array.from({ length: 1000 }, (_, i) => `P${i}`)),
        lastStarter: 'x'.repeat(100),
      },
      builtinPrefs: [{ id: 'places-classic', hidden: 'yes', disabled: Array.from({ length: 10_000 }, (_, i) => `k${i}`) }],
      setup: { moduleIds: Array.from({ length: 100_000 }, (_, i) => `id-${i}`) },
    });
    expect(performance.now() - t0).toBeLessThan(1500);
    expect(store.roster.value).toHaveLength(198);
    for (const p of store.roster.value) expect(Array.from(p.name).length).toBeLessThanOrEqual(LIMITS.playerName);
    // Only the first LIMITS.modules index entries are read: u-300 is beyond the cap.
    expect(store.userModules.value.map((m) => m.id)).toEqual(['u-0', 'u-1', 'u-299']);
    expect(store.history.value.recent).toHaveLength(300);
    expect(store.history.value.recent[0]).toHaveLength(200);
    expect(store.history.value.spyRounds).toHaveLength(2);
    expect(store.history.value.spyRounds[0]).toHaveLength(99);
    expect(store.history.value.lastStarter).toHaveLength(64);
    expect(store.builtinPrefs.value[0]!.disabled).toHaveLength(2000);
    expect(store.builtinPrefs.value[0]!.hidden).toBe(false);
    expect(store.setup.value.moduleIds.length).toBeLessThanOrEqual(LIMITS.modules + 200);
  });

  it('roster entries with bad / duplicate ids or blank names are skipped; present defaults to true', async () => {
    const { store } = await boot({
      roster: [
        { id: 'p-1', name: 'Оля' },
        { id: 'p-1', name: 'Дубль' },
        { id: 'BAD', name: 'Петро' },
        { id: 'p-2', name: '   ' },
        { id: 'p-3', name: ZWSP },
        { id: 'p-4', name: 'Іра', present: false },
        null,
        'p-5',
        { name: 'Без id' },
      ],
    });
    expect(store.roster.value).toEqual([
      { id: 'p-1', name: 'Оля', present: true },
      { id: 'p-4', name: 'Іра', present: false },
    ]);
  });

  it('builtinPrefs: unknown and duplicate ids are skipped', async () => {
    const { store } = await boot({
      builtinPrefs: [
        { id: 'nope', hidden: true, disabled: [] },
        { id: 'food', hidden: true, disabled: ['борщ', 5] },
        { id: 'food', hidden: false, disabled: [] },
      ],
    });
    expect(store.builtinPrefs.value).toEqual([{ id: 'food', hidden: true, disabled: ['борщ'] }]);
    expect(store.library.value.map((m) => m.id)).toEqual(['places-classic', 'places-city']);
  });

  it('__proto__ / constructor payloads never pollute Object.prototype and are ignored', async () => {
    const { store } = await boot({
      settings: '{"__proto__":{"theme":"dark","polluted":1},"constructor":{"prototype":{"polluted2":1}}}',
      setup: '{"__proto__":{"count":50,"useNames":true}}',
      roster: '[{"__proto__":{"name":"x","id":"p-1"}},{"id":"p-2","name":"Оля","__proto__":{"present":false}}]',
      modules: '["u-1"]',
      'mod:u-1': '{"__proto__":{"locations":["a","b"]},"id":"u-1","name":"x"}',
      history: '{"__proto__":{"recent":["a"]},"lastStarter":"A"}',
    });
    expect(store.settings.value.theme).toBe('system');
    expect(store.setup.value.count).toBe(5);
    expect(store.setup.value.useNames).toBe(false);
    expect(store.roster.value).toEqual([{ id: 'p-2', name: 'Оля', present: true }]);
    expect(store.userModules.value).toEqual([]);
    expect(store.history.value).toEqual({ recent: [], spyRounds: [], lastStarter: 'A' });
    const probe = {} as Record<string, unknown>;
    expect(probe['polluted']).toBeUndefined();
    expect(probe['polluted2']).toBeUndefined();
    expect(probe['theme']).toBeUndefined();
    expect(probe['count']).toBeUndefined();
  });

  it('a user module whose id equals a built-in id is dropped (and reported)', async () => {
    const evil = { id: 'places-classic', name: 'Підробка', description: '', locations: ['a', 'b'] };
    const ok = { id: 'u-1', name: 'Мій', description: '', locations: ['a', 'b'] };
    const { store } = await boot({ modules: ['places-classic', 'u-1'], 'mod:places-classic': evil, 'mod:u-1': ok });
    expect(store.userModules.value.map((m) => m.id)).toEqual(['u-1']);
    const ids = store.library.value.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(store.getModule('places-classic')?.name).toBe('Класика');
    expect(store.storageIssue.value).toBe('corrupt');
  });

  it('duplicate ids in the "modules" index load the module once; mismatched / missing entries are skipped', async () => {
    const m = (id: string) => ({ id, name: id, description: '', locations: ['a', 'b'] });
    const { store } = await boot({
      modules: ['u-1', 'u-1', 'u-2', 'u-3', 'u-missing', 'u-1'],
      'mod:u-1': m('u-1'),
      'mod:u-2': m('u-2'),
      'mod:u-3': m('u-4'),
    });
    expect(store.userModules.value.map((x) => x.id)).toEqual(['u-1', 'u-2']);
  });

  it('a stored user module is re-cleaned on load (locations de-duplicated, names capped)', async () => {
    const { store } = await boot({
      modules: ['u-1'],
      'mod:u-1': { id: 'u-1', name: 'N'.repeat(100), description: 5, locations: ['Банк', 'банк', 7, '1. Пляж', ZWSP, 'Ліс;'], createdAt: -5, updatedAt: 'x' },
    });
    const m = store.userModules.value[0]!;
    expect(m.name).toHaveLength(LIMITS.moduleName);
    expect(m.description).toBe('');
    expect(m.locations).toEqual(['Банк', 'Пляж', 'Ліс']);
    expect(m.createdAt).toBe(0);
    expect(typeof m.updatedAt).toBe('number');
  });

  it('an expired game (older than 12 h) is dropped quietly and removed from storage', async () => {
    const g = await storedGame();
    const { store, data } = await boot({ game: { ...g, createdAt: Date.now() - 13 * HOUR } });
    expect(store.game.value).toBeNull();
    expect(store.storageIssue.value).toBe('none');
    expect((await data()).has('game')).toBe(false);
  });

  it('a recent game (1 h old) is restored', async () => {
    const g = await storedGame();
    const { store } = await boot({ game: { ...g, createdAt: Date.now() - HOUR } });
    expect(store.game.value?.location).toBe(g['location']);
  });

  it.each([
    ['no spies', { spies: [] }],
    ['spy out of range', { spies: [99] }],
    ['too many spies', { spies: [0, 1, 2] }],
    ['string spies', { spies: ['0'] }],
    ['spies not an array', { spies: 'x' }],
    ['wrong version', { v: 2 }],
    ['two players', { players: ['A', 'B'] }],
    ['blank player', { players: ['A', '', 'C', 'D', 'E'] }],
    ['blank location', { location: ZWSP }],
  ])('a game with %s is dropped', async (_label, patch) => {
    const g = await storedGame();
    const { store } = await boot({ game: { ...g, ...patch } });
    expect(store.game.value).toBeNull();
  });

  it('a game of 1.5.0 knows whether its clock was started; both answers open mean the end', async () => {
    const g = await storedGame();
    delete g['clockStarted'];
    const timer = { phase: 'round', timerTotal: 60_000, timerEndsAt: null };
    const read = async (patch: object) => (await boot({ game: { ...g, ...timer, ...patch } })).store.game.value!;
    expect((await read({ timerLeft: 60_000 })).clockStarted).toBe(false);
    expect((await read({ timerLeft: 41_000 })).clockStarted).toBe(true);
    expect((await read({ timerLeft: 60_000, timerEndsAt: Date.now() + 30_000 })).clockStarted).toBe(true);
    expect((await read({ phase: 'vote', shownSpy: true })).phase).toBe('vote');
    expect((await read({ phase: 'vote', shownSpy: true, shownPlace: true })).phase).toBe('reveal');
  });

  it('a stored game with out-of-range fields is clamped, not dropped', async () => {
    const g = await storedGame();
    const { store } = await boot({
      game: { ...g, starter: 99, dealIdx: -3, phase: 'bogus', opens: [1], checks: 'x', timerTotal: 60_000, timerLeft: 1e12, timerEndsAt: 'soon', mode: 'x', list: [5, 'Банк', ZWSP] },
    });
    const r = store.game.value!;
    expect(r.starter).toBe(4);
    expect(r.dealIdx).toBe(0);
    expect(r.phase).toBe('deal');
    expect(r.opens).toEqual([1, 0, 0, 0, 0]);
    expect(r.checks).toEqual([0, 0, 0, 0, 0]);
    expect(r.timerLeft).toBe(60_000);
    expect(r.timerEndsAt).toBeNull();
    expect(r.mode).toBe('words');
    expect(r.list).toContain('Банк');
    expect(r.list).toContain(r.location); // the answer is always put back
  });

  it('a failing write is reported as "quota"', async () => {
    const failing: Backend = {
      readAll: async () => new Map(),
      write: async () => {
        throw new Error('QuotaExceededError');
      },
      remove: async () => {},
    };
    const { store, storage } = await boot(undefined, { backend: failing });
    store.patchSettings({ theme: 'dark' });
    storage.flush();
    await tick();
    expect(store.storageIssue.value).toBe('quota');
  });

  it('a failing read still boots with defaults (never throws)', async () => {
    const flaky: Backend = {
      readAll: async () => {
        throw new Error('plugin not ready');
      },
      write: async () => {},
      remove: async () => {},
    };
    const { store } = await boot(undefined, { backend: flaky });
    expect(store.ready.value).toBe(true);
    expect(store.settings.value).toEqual(store.DEFAULT_SETTINGS);
  });

  it('a failed initial read must not overwrite the saved data with defaults', async () => {
    const writes: string[] = [];
    const flaky: Backend = {
      readAll: async () => {
        throw new Error('plugin not ready');
      },
      write: async (k) => {
        writes.push(k);
      },
      remove: async (k) => {
        writes.push(`remove ${k}`);
      },
    };
    const { storage } = await boot(undefined, { backend: flaky });
    storage.flush();
    await tick();
    // Today: settings, setup, roster, builtinPrefs, history and modules=[] are written and the game is removed.
    expect(writes).toEqual([]);
  });

  it('user modules survive a missing / corrupt "modules" index', async () => {
    const { store } = await boot({ 'mod:u-1': { id: 'u-1', name: 'Мій', description: '', locations: ['a', 'b'] } });
    expect(store.userModules.value.map((m) => m.id)).toEqual(['u-1']);
  });
});

/* ──────────────────────────── Setup ──────────────────────────── */

describe('patchSetup', () => {
  it('clamps the player count (NaN, 0, negative, fractional, too big)', async () => {
    const { store } = await boot();
    const count = (v: number) => {
      store.patchSetup({ count: v });
      return store.setup.value.count;
    };
    expect([Number.NaN, 0, -5, 7.6, 150, Number.POSITIVE_INFINITY].map(count)).toEqual([3, 3, 3, 8, 99, 99]);
  });

  it('clamps spies to ≥ 0 (0 = automatic)', async () => {
    const { store } = await boot();
    const spies = (v: number) => {
      store.patchSetup({ spies: v });
      return store.setup.value.spies;
    };
    expect([Number.NaN, -3, 2.6, 0].map(spies)).toEqual([0, 0, 3, 0]);
  });

  it('clamps timers: negative → 0 except TIMER_AUTO, NaN → 0, too long → TIMER_MAX_SEC', async () => {
    const { store } = await boot();
    const timer = (v: number) => {
      store.patchSetup({ timerWords: v, timerQuestions: v });
      return [store.setup.value.timerWords, store.setup.value.timerQuestions];
    };
    expect(timer(-5)).toEqual([0, 0]);
    expect(timer(store.TIMER_AUTO)).toEqual([store.TIMER_AUTO, store.TIMER_AUTO]);
    expect(timer(Number.NaN)).toEqual([0, 0]);
    expect(timer(1e9)).toEqual([store.TIMER_MAX_SEC, store.TIMER_MAX_SEC]);
    expect(timer(90.4)).toEqual([90, 90]);
  });

  it('keeps fields it was not asked to change', async () => {
    const { store } = await boot();
    store.patchSetup({ mode: 'questions' });
    store.patchSetup({ count: 8 });
    expect(store.setup.value.mode).toBe('questions');
    expect(store.setup.value.moduleIds).toEqual(store.defaultSetup().moduleIds);
  });
});

describe('players / effectiveSpies', () => {
  it('without names: "Гравець N" labels for the count', async () => {
    const { store } = await boot();
    store.patchSetup({ count: 3 });
    expect(store.players.value).toEqual(['Гравець 1', 'Гравець 2', 'Гравець 3']);
    expect(store.playerCount.value).toBe(3);
  });

  it('a name written on a cover never doubles a default one, and keeps its fairness history', async () => {
    const { store } = await boot();
    store.patchSetup({ count: 4 });
    store.startGame();
    const before = store.history.value.spyRounds;
    expect(before[0]!.some((p) => p.startsWith('Гравець'))).toBe(true);
    for (let i = 0; i < 4; i++) store.writeName(i, `Ім’я ${i}`);
    expect(store.history.value.spyRounds[0]).toEqual(before[0]!.map((p) => `Ім’я ${Number(p.split(' ')[1]) - 1}`));
    store.writeName(0, 'Гравець 6');
    store.patchSetup({ count: 6 });
    expect(new Set(store.players.value).size).toBe(6);
  });

  it('with names: present roster members in order, duplicates get a suffix', async () => {
    const { store } = await boot();
    for (const n of ['Оля', 'оля', 'Петро', 'Оля 2', 'Іра']) store.addPerson(n);
    store.patchSetup({ useNames: true });
    expect(store.players.value).toEqual(['Оля', 'оля 3', 'Петро', 'Оля 2', 'Іра']);
    const lower = store.players.value.map((p) => p.toLocaleLowerCase('uk'));
    expect(new Set(lower).size).toBe(lower.length);

    const petro = store.roster.value.find((p) => p.name === 'Петро')!;
    store.togglePerson(petro.id);
    expect(store.players.value).toEqual(['Оля', 'оля 3', 'Оля 2', 'Іра']);
    store.togglePerson(petro.id);
    expect(store.players.value).toContain('Петро');
  });

  it('addPerson cleans names, rejects blanks and caps the roster', async () => {
    const { store } = await boot();
    expect(store.addPerson('   ')).toBe(false);
    expect(store.addPerson(ZWSP)).toBe(false);
    expect(store.addPerson('Я'.repeat(40))).toBe(true);
    expect(store.roster.value[0]!.name).toHaveLength(LIMITS.playerName);
    expect(store.roster.value[0]!.id).toMatch(ID_RE);
    for (let i = 1; i < 198; i++) store.addPerson(`П${i}`);
    expect(store.roster.value).toHaveLength(198);
    expect(store.addPerson('Зайвий')).toBe(false);
    store.patchSetup({ useNames: true });
    expect(store.players.value).toHaveLength(99);
  });

  it('remove / restore / move / rename people', async () => {
    const { store } = await boot();
    ['A', 'B', 'C'].forEach((n) => store.addPerson(n));
    const a = store.roster.value[0]!;
    const b = store.roster.value[1]!;
    const snap = store.removePerson(b.id)!;
    expect(store.roster.value.map((p) => p.name)).toEqual(['A', 'C']);
    store.restorePerson(snap);
    store.restorePerson(snap);
    expect(store.roster.value.map((p) => p.name)).toEqual(['A', 'B', 'C']);
    store.movePerson(a.id, 1);
    expect(store.roster.value.map((p) => p.name)).toEqual(['B', 'A', 'C']);
    store.movePerson(store.roster.value[0]!.id, -1);
    expect(store.roster.value.map((p) => p.name)).toEqual(['B', 'A', 'C']);
    store.renamePerson(a.id, '  Аня ');
    store.renamePerson(a.id, '   ');
    expect(store.roster.value[1]!.name).toBe('Аня');
    expect(store.removePerson('nope')).toBeNull();
  });

  it('with names on and fewer than 3 present people, startGame throws GameError', async () => {
    const { store } = await boot();
    store.addPerson('Оля');
    store.addPerson('Петро');
    store.patchSetup({ useNames: true });
    expect(store.players.value).toHaveLength(2);
    expect(() => store.startGame()).toThrow(store.GameError);
    expect(store.game.value).toBeNull();
  });

  it('effectiveSpies: automatic by group size, manual values clamped', async () => {
    const { store } = await boot();
    for (const n of [3, 5, 9, 15, 23, 40, 99]) {
      store.patchSetup({ count: n, spies: 0 });
      expect(store.effectiveSpies.value, `auto n=${n}`).toBe(autoSpies(n));
    }
    for (const [n, s] of [[5, 3], [10, 3], [10, 5], [99, 50], [3, 1]] as const) {
      store.patchSetup({ count: n, spies: s });
      expect(store.effectiveSpies.value, `manual n=${n} s=${s}`).toBe(clampSpies(s, n));
      expect(store.effectiveSpies.value).toBeLessThanOrEqual(maxSpies(n));
    }
  });

  it('long duplicate names keep their suffix through a game save/load', async () => {
    const a = await boot();
    const long = 'Я'.repeat(LIMITS.playerName);
    for (let i = 0; i < 3; i++) a.store.addPerson(long);
    a.store.patchSetup({ useNames: true });
    const g = a.store.startGame();
    expect(new Set(g.players).size).toBe(3);
    const b = await boot(await a.data());
    expect(b.store.game.value?.players).toEqual(g.players);
  });
});

/* ──────────────────────────── Library ──────────────────────────── */

describe('user modules', () => {
  it('createModule cleans the data, picks a unique name and returns a valid id', async () => {
    const { store } = await boot();
    const id = store.createModule({ name: 'Класика', description: ' Мій ' + ZWSP, locations: ['1. Місяць', 'місяць', '«Марс»;', '', ZWSP] })!;
    expect(id).toMatch(/^u-[0-9a-z]{10}$/);
    const m = store.getModule(id)!;
    expect(m).toMatchObject({ name: 'Класика (2)', description: 'Мій', builtin: false, tag: 'свої', activeCount: 2 });
    expect(m.locations).toEqual(['Місяць', 'Марс']);
    expect(store.createModule({ name: '  ', description: '', locations: ['a'] })).not.toBeNull();
    expect(store.createModule({ name: '', description: '', locations: ['a'] })).not.toBeNull();
    expect(store.userModules.value.slice(1).map((x) => x.name)).toEqual(['Новий набір', 'Новий набір (2)']);
  });

  it(`refuses a module beyond ${LIMITS.modules}`, async () => {
    const { store } = await boot();
    for (let i = 0; i < LIMITS.modules; i++) expect(store.createModule({ name: `M${i}`, description: '', locations: ['a'] })).not.toBeNull();
    expect(store.createModule({ name: 'Зайвий', description: '', locations: ['a'] })).toBeNull();
    expect(store.userModules.value).toHaveLength(LIMITS.modules);
  });

  it(`respects the total of ${LIMITS.totalLocations} user locations`, async () => {
    const { store } = await boot();
    const locs = (p: string, n: number) => Array.from({ length: n }, (_, i) => `${p}${i}`);
    const per = LIMITS.locationsPerModule;
    for (let i = 0; i < LIMITS.totalLocations / per - 1; i++) store.createModule({ name: `M${i}`, description: '', locations: locs(`m${i}-`, per) });
    const partial = store.createModule({ name: 'Майже', description: '', locations: locs('x', per - 10) })!;
    const last = store.createModule({ name: 'Хвіст', description: '', locations: locs('y', 50) })!;
    expect(store.getUserModule(last)!.locations).toHaveLength(10);
    expect(store.totalUserLocations.value).toBe(LIMITS.totalLocations);
    expect(store.createModule({ name: 'Ніде', description: '', locations: ['z'] })).toBeNull();
    store.updateModule(partial, { locations: locs('w', per) });
    expect(store.getUserModule(partial)!.locations).toHaveLength(per - 10);
  });

  it('updateModule: unique rename, blank name keeps the old one, cleaned locations, createdAt kept', async () => {
    const { store } = await boot();
    const a = store.createModule({ name: 'Космос', description: '', locations: ['a'] })!;
    const b = store.createModule({ name: 'Море', description: '', locations: ['b'] })!;
    const before = store.getUserModule(b)!;
    store.updateModule(b, { name: 'космос' });
    expect(store.getUserModule(b)!.name).toBe('космос (2)');
    store.updateModule(b, { name: '   ' });
    expect(store.getUserModule(b)!.name).toBe('космос (2)');
    store.updateModule(a, { name: 'Космос' });
    expect(store.getUserModule(a)!.name).toBe('Космос');
    store.updateModule(b, { description: 'Опис' + ZWSP, locations: ['- Пляж', 'пляж', 'Пірс.'] });
    const after = store.getUserModule(b)!;
    expect(after).toMatchObject({ description: 'Опис', locations: ['Пляж', 'Пірс'], createdAt: before.createdAt });
    expect(after.updatedAt).toBeGreaterThanOrEqual(before.updatedAt);
  });

  it('updateModule ignores built-ins and unknown ids', async () => {
    const { store } = await boot();
    const lib = store.library.value;
    store.updateModule('places-classic', { name: 'Злам' });
    store.updateModule('nope', { name: 'Злам' });
    expect(store.library.value).toBe(lib);
  });

  it('deleteModule / undoDelete restore position and selection, and storage follows', async () => {
    const { store, data } = await boot();
    const ids = ['A', 'B', 'C'].map((n) => store.createModule({ name: n, description: '', locations: ['x', 'y'] })!);
    store.toggleInGame(ids[1]!, true);
    const snap = store.deleteModule(ids[1]!)!;
    expect(snap).toMatchObject({ kind: 'user', id: ids[1], index: 1, wasSelected: true });
    expect(store.userModules.value.map((m) => m.name)).toEqual(['A', 'C']);
    expect(store.setup.value.moduleIds).not.toContain(ids[1]);
    expect((await data()).has(`mod:${ids[1]}`)).toBe(false);

    store.undoDelete(snap);
    store.undoDelete(snap);
    expect(store.userModules.value.map((m) => m.name)).toEqual(['A', 'B', 'C']);
    expect(store.setup.value.moduleIds.filter((x) => x === ids[1])).toHaveLength(1);
    const saved = await data();
    expect(saved.has(`mod:${ids[1]}`)).toBe(true);
    expect(json(saved, 'modules')).toEqual(ids);
    expect(store.deleteModule('nope')).toBeNull();
  });
});

describe('built-in modules', () => {
  it('hide (delete) / undo / unhide', async () => {
    const { store } = await boot();
    const snap = store.deleteModule('places-classic')!;
    expect(snap).toMatchObject({ kind: 'builtin', id: 'places-classic', name: 'Класика', wasSelected: true });
    expect(store.library.value.map((m) => m.id)).toEqual(['places-city', 'food']);
    expect(store.hiddenBuiltins.value.map((m) => m.id)).toEqual(['places-classic']);
    expect(store.setup.value.moduleIds).toEqual(['places-city']);
    store.undoDelete(snap);
    expect(store.library.value.map((m) => m.id)).toEqual(['places-classic', 'places-city', 'food']);
    expect(store.setup.value.moduleIds).toEqual(['places-city', 'places-classic']);
    store.deleteModule('food');
    store.unhideBuiltin('food');
    expect(store.hiddenBuiltins.value).toEqual([]);
    expect(store.builtinPrefs.value).toEqual([]);
  });

  it('toggleBuiltinLocation updates activeCount and activePool; a key shared with another module survives', async () => {
    const { store } = await boot();
    const classic = () => store.getModule('places-classic')!;
    store.toggleBuiltinLocation('places-classic', 'Банк', false);
    expect(classic().activeCount).toBe(4);
    expect(classic().disabled.has('банк')).toBe(true);
    const bank = store.activePool.value.find((p) => p.key === 'банк')!;
    expect(bank.moduleIds).toEqual(['places-city']);

    store.toggleBuiltinLocation('places-city', 'банк!', false);
    expect(store.activePool.value.some((p) => p.key === 'банк')).toBe(false);

    store.toggleBuiltinLocation('places-classic', 'Банк', false); // idempotent
    expect(store.builtinPrefs.value.find((p) => p.id === 'places-classic')!.disabled).toEqual(['банк']);

    store.toggleBuiltinLocation('places-classic', 'Банк', true);
    store.toggleBuiltinLocation('places-city', 'Банк', true);
    expect(classic().activeCount).toBe(5);
    expect(store.builtinPrefs.value).toEqual([]);
  });

  it('a built-in with every location switched off drops out of the active modules', async () => {
    const { store } = await boot();
    store.toggleInGame('food', true);
    for (const l of ['Борщ', 'Вареники', 'Сало']) store.toggleBuiltinLocation('food', l, false);
    expect(store.getModule('food')!.activeCount).toBe(0);
    expect(store.activeModules.value.map((m) => m.id)).not.toContain('food');
    store.enableAllBuiltinLocations('food');
    expect(store.activeModules.value.map((m) => m.id)).toContain('food');
  });

  it('hiding keeps the disabled locations; unhiding brings them back as they were', async () => {
    const { store } = await boot();
    store.toggleBuiltinLocation('food', 'Сало', false);
    store.deleteModule('food');
    store.unhideBuiltin('food');
    expect(store.getModule('food')!.activeCount).toBe(2);
  });

  it('duplicateModule of a built-in copies only the enabled locations', async () => {
    const { store } = await boot();
    store.toggleBuiltinLocation('places-classic', 'Банк', false);
    store.toggleBuiltinLocation('places-classic', 'Театр', false);
    const id = store.duplicateModule('places-classic')!;
    expect(store.getModule(id)).toMatchObject({ name: 'Класика (копія)', description: 'Класичні місця', builtin: false, locations: ['Лікарня', 'Школа', 'Пляж'] });
    expect(store.getModule(store.duplicateModule('places-classic')!)!.name).toBe('Класика (копія) (2)');
    expect(store.getModule(store.duplicateModule(id)!)!.name).toBe('Класика (копія) (3)');
    expect(store.duplicateModule('nope')).toBeNull();
  });
});

describe('importModules / removeModules / restoreModules', () => {
  it('replace map overwrites an existing module, the rest are created; undo removes / restores', async () => {
    const { store } = await boot();
    const x = store.createModule({ name: 'Старий', description: 'old', locations: ['a', 'b'] })!;
    const before = store.getUserModule(x)!;
    const ids = store.importModules(
      [
        { name: 'Новий X', description: 'new', locations: ['c', 'd'] },
        { name: 'Ще один', description: '', locations: ['e', 'f'] },
      ],
      new Map([[0, x]]),
    );
    expect(ids[0]).toBe(x);
    expect(ids).toHaveLength(2);
    expect(store.getUserModule(x)).toMatchObject({ name: 'Новий X', description: 'new', locations: ['c', 'd'] });
    expect(store.getUserModule(ids[1]!)!.name).toBe('Ще один');

    store.toggleInGame(ids[1]!, true);
    store.removeModules([ids[1]!]);
    expect(store.getUserModule(ids[1]!)).toBeUndefined();
    expect(store.setup.value.moduleIds).not.toContain(ids[1]);
    store.restoreModules([before]);
    expect(store.getUserModule(x)).toEqual(before);
  });

  it('a replace target that no longer exists creates a new module', async () => {
    const { store } = await boot();
    const ids = store.importModules([{ name: 'A', description: '', locations: ['a'] }], new Map([[0, 'u-gone']]));
    expect(ids).toHaveLength(1);
    expect(ids[0]).not.toBe('u-gone');
  });
});

/* ──────────────────────────── Game ──────────────────────────── */

describe('startGame / endGame', () => {
  it('throws GameError with an empty pool and leaves state alone', async () => {
    const { store } = await boot();
    store.patchSetup({ moduleIds: [] });
    expect(() => store.startGame()).toThrow(store.GameError);
    expect(store.game.value).toBeNull();
    expect(store.history.value.recent).toEqual([]);
  });

  it('throws GameError when the pool has a single location', async () => {
    const { store } = await boot();
    const id = store.createModule({ name: 'Один', description: '', locations: ['Самотня'] })!;
    store.patchSetup({ moduleIds: [id] });
    expect(() => store.startGame()).toThrow(store.GameError);
  });

  it('creates a valid game, updates history, prunes stale module ids and saves at once', async () => {
    const { store, backend } = await boot();
    store.patchSetup({ moduleIds: ['ghost', 'places-classic', 'places-city'] });
    const g = store.startGame();
    expect(store.game.value).toBe(g);
    expect(g.players).toEqual(store.players.value);
    expect(g.spies).toHaveLength(store.effectiveSpies.value);
    expect(store.activePool.value.map((p) => p.text)).toContain(g.location);
    expect(g.phase).toBe('deal');
    expect(store.history.value.recent[0]).toBe(g.locationKey);
    expect(store.history.value.spyRounds[0]).toEqual(g.spies.map((i) => g.players[i]));
    expect(store.history.value.lastStarter).toBe(g.players[g.starter]);
    expect(store.setup.value.moduleIds).toEqual(['places-classic', 'places-city']);
    // Persisted synchronously by startGame (no flush, no timers).
    await Promise.resolve();
    const saved = await backend.readAll();
    expect(json(saved, 'game')).toEqual(JSON.parse(JSON.stringify(g)));
  });

  it('timer: words default off, questions automatic by group size, manual seconds', async () => {
    const { store } = await boot();
    expect(store.startGame().timerTotal).toBe(0);
    store.patchSetup({ mode: 'questions' });
    expect(store.startGame().timerTotal).toBe(autoTimerMinutes('questions', 5) * 60_000);
    store.patchSetup({ timerQuestions: 300 });
    expect(store.startGame().timerTotal).toBe(300_000);
    store.patchSetup({ mode: 'words', timerWords: store.TIMER_AUTO, count: 9 });
    expect(store.startGame().timerTotal).toBe(autoTimerMinutes('words', 9) * 60_000);
  });

  it('works with no built-in modules at all, using custom modules', async () => {
    const { store } = await boot(undefined, { builtins: [] });
    expect(store.library.value).toEqual([]);
    expect(() => store.startGame()).toThrow(store.GameError);
    const id = store.createModule({ name: 'Свій', description: '', locations: ['Банк', 'Пляж', 'Ліс', 'Парк'] })!;
    store.toggleInGame(id, true);
    const g = store.startGame();
    expect(['Банк', 'Пляж', 'Ліс', 'Парк']).toContain(g.location);
    expect(g.moduleName).toBe('Свій');
  });

  it('consecutive games keep history unique', async () => {
    const { store } = await boot();
    for (let i = 0; i < 30; i++) store.startGame();
    const r = store.history.value.recent;
    expect(new Set(r).size).toBe(r.length);
    expect(r.length).toBeLessThanOrEqual(store.activePool.value.length);
  });

  it('endGame clears the game and removes it from storage; setGame saves immediately', async () => {
    const { store, backend } = await boot();
    const g = store.startGame();
    store.setGame({ ...g, phase: 'ready' });
    await Promise.resolve();
    expect((json(await backend.readAll(), 'game') as { phase: string }).phase).toBe('ready');
    store.endGame();
    await Promise.resolve();
    expect(store.game.value).toBeNull();
    expect((await backend.readAll()).has('game')).toBe(false);
  });
});

/* ──────────────────────────── Backup & reset ──────────────────────────── */

describe('backup', () => {
  async function populated() {
    const a = await boot();
    const s = a.store;
    s.patchSettings({ theme: 'light', haptics: false });
    s.patchSetup({ count: 8, mode: 'questions' });
    s.addPerson('Оля');
    s.addPerson('Петро');
    s.createModule({ name: 'Космос', description: 'Про', locations: ['Місяць', 'Марс'] });
    s.toggleBuiltinLocation('food', 'Сало', false);
    s.startGame();
    return a;
  }
  const backupView = (s: StoreMod) => ({
    settings: s.settings.value,
    setup: s.setup.value,
    roster: s.roster.value,
    userModules: s.userModules.value,
    builtinPrefs: s.builtinPrefs.value,
  });

  it('makeBackup → readBackup → applyBackup round trip (history and game are not part of it)', async () => {
    const a = await populated();
    const text = a.store.makeBackup();
    const parsed = JSON.parse(text) as Record<string, unknown>;
    expect(parsed['format']).toBe(a.store.BACKUP_FORMAT);
    expect(parsed).not.toHaveProperty('history');
    expect(parsed).not.toHaveProperty('game');
    const expected = backupView(a.store);

    const b = await boot();
    const preview = b.store.readBackup(BOM + text)!;
    expect(preview).not.toBeNull();
    b.store.applyBackup(preview);
    expect(backupView(b.store)).toEqual(expected);
    expect(b.store.game.value).toBeNull();
    const saved = await b.data();
    expect(saved.has(`mod:${expected.userModules[0]!.id}`)).toBe(true);
  });

  it('readBackup rejects garbage and foreign files', async () => {
    const { store } = await boot();
    for (const bad of ['', '{', 'null', '[]', '{"format":"other"}', JSON.stringify({ format: 'shpyhun-modules', modules: [] })]) {
      expect(store.readBackup(bad), bad).toBeNull();
    }
  });

  it('readBackup drops modules that collide with built-in ids; applyBackup de-duplicates ids', async () => {
    const { store } = await boot();
    const m = (id: string, name: string) => ({ id, name, description: '', locations: ['a', 'b'] });
    const preview = store.readBackup(
      JSON.stringify({ format: store.BACKUP_FORMAT, v: 1, modules: [m('places-classic', 'Злам'), m('u-1', 'Перший'), m('u-1', 'Дубль')] }),
    )!;
    expect(preview.modules.map((x) => x.id)).toEqual(['u-1', 'u-1']);
    expect(preview.settings).toBeNull();
    store.applyBackup(preview);
    expect(store.userModules.value.map((x) => x.name)).toEqual(['Перший']);
    expect(store.settings.value).toEqual(store.DEFAULT_SETTINGS);
  });
});

describe('resetEverything', () => {
  it('restores defaults and wipes the app keys', async () => {
    const { store, data } = await boot({ 'corrupt:settings:1': '{x', unrelated: '"keep"' });
    store.patchSettings({ theme: 'dark' });
    store.addPerson('Оля');
    const id = store.createModule({ name: 'Космос', description: '', locations: ['a', 'b'] })!;
    store.startGame();
    expect((await data()).has(`mod:${id}`)).toBe(true);

    await store.resetEverything();
    expect(snapshot(store)).toEqual({
      settings: store.DEFAULT_SETTINGS,
      setup: store.defaultSetup(),
      roster: [],
      userModules: [],
      builtinPrefs: [],
      history: { recent: [], spyRounds: [], lastStarter: null },
      game: null,
    });
    const saved = await data();
    for (const k of ['roster', 'history', 'game', `mod:${id}`]) expect(saved.has(k), k).toBe(false);
    // Everything in the app's namespace goes, including corrupt:* copies.
    expect(saved.has('unrelated')).toBe(false);
    expect(saved.has('corrupt:settings:1')).toBe(false);

    const fresh = await boot(saved);
    expect(snapshot(fresh.store)).toEqual(snapshot(store));
  });
});

/* ──────────────────────────── Real content ──────────────────────────── */

describe('real built-in content (no assumptions about its contents)', () => {
  it('ids are valid and unique, every module is usable, and a default game starts', async () => {
    const { store } = await boot(undefined, { builtins: 'real' });
    const { builtins } = await import('../../src/games/spy/data/builtin');
    const ids = builtins.value.map((m) => m.id);
    expect(ids.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);
    for (const m of builtins.value) {
      expect(m.id, m.id).toMatch(ID_RE);
      expect(m.name.length, m.id).toBeGreaterThan(0);
      expect(m.locations.length, m.id).toBeGreaterThanOrEqual(2);
    }
    for (const id of store.defaultSetup().moduleIds) expect(ids).toContain(id);
    const g = store.startGame();
    expect(store.activePool.value.map((p) => p.text)).toContain(g.location);
  });
});

describe('module difficulty in the store', () => {
  it('built-ins carry theirs; user modules can be rated, re-rated and cleared, and it persists', async () => {
    const { store, data } = await boot();
    expect(store.library.value.find((m) => m.id === 'places-classic')?.difficulty).toBe(1);
    const id = store.createModule({ name: 'Мій', description: '', locations: ['Банк', 'Пляж'], difficulty: 3 })!;
    expect(store.getModule(id)?.difficulty).toBe(3);
    store.updateModule(id, { difficulty: 2 });
    expect(store.getUserModule(id)?.difficulty).toBe(2);
    store.updateModule(id, { name: 'Мій 2' }); // a patch without the key keeps the rating
    expect(store.getUserModule(id)?.difficulty).toBe(2);
    const saved = json(await data(), `mod:${id}`) as { difficulty?: number };
    expect(saved.difficulty).toBe(2);
    store.updateModule(id, { difficulty: undefined });
    expect(store.getUserModule(id)).not.toHaveProperty('difficulty');
    const copy = store.duplicateModule('places-classic')!;
    expect(store.getUserModule(copy)?.difficulty).toBe(1);
  });
  it('a stored module with a bad difficulty loads unrated, not corrupt', async () => {
    const { store } = await boot({ modules: ['u-x'], 'mod:u-x': { id: 'u-x', name: 'X', description: '', locations: ['Банк', 'Пляж'], difficulty: 9 } });
    expect(store.getUserModule('u-x')).toBeDefined();
    expect(store.getUserModule('u-x')).not.toHaveProperty('difficulty');
    expect(store.storageIssue.value).toBe('none');
  });
});
