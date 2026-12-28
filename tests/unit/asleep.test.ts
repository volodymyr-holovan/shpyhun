/** Games that come after the start (src/core/ui/lazy-game.tsx, src/boot.ts): what the shell may ask of one that is not here yet. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Backend } from '../../src/core/state/storage';
import { MAX_PLAYERS as ARTIST_MAX, MIN_PLAYERS as ARTIST_MIN } from '../../src/games/artist/logic/engine';
import { MAX_PLAYERS as PHONE_MAX, MIN_PLAYERS as PHONE_MIN } from '../../src/games/telephone/logic/chain';

/** Fresh modules each time: a game that has woken stays awake. */
async function start(saved: Record<string, unknown> = {}) {
  vi.resetModules();
  const data = new Map(Object.entries(saved).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)]));
  const backend: Backend = { readAll: async () => new Map(data), write: async (k, v) => void data.set(k, v), remove: async (k) => void data.delete(k) } as Backend;
  const { bootApp, resetApp } = await import('../../src/boot');
  const { GAMES, wakeAll, isSecretRoute } = await import('../../src/games/registry');
  const { storageIssue } = await import('../../src/core/state/data');
  await bootApp(backend);
  const { flush } = await import('../../src/core/state/storage');
  return { data, resetApp, GAMES, wakeAll, isSecretRoute, storageIssue, flush, game: (id: string) => GAMES.find((g) => g.id === id)! };
}
beforeEach(() => void vi.useRealTimers());

describe('a game that is asleep', () => {
  it('has nothing unfinished, shows no secret and refuses to be backed up half', async () => {
    const { GAMES, isSecretRoute } = await start();
    for (const g of GAMES) {
      expect(g.hasUnfinished()).toBe(false);
      expect(isSecretRoute(g.home)).toBe(false);
      expect(() => g.backup()).toThrow(/asleep/);
    }
  });
  it('gets what storage held when it wakes, and writes nothing before', async () => {
    const setup = { count: 9 };
    const { data, wakeAll, flush, game } = await start({ 'mafia:setup': setup });
    flush();
    expect(data.get('mafia:setup')).toBe(JSON.stringify(setup));
    await wakeAll();
    expect((game('mafia').backup() as { setup?: { count: number }; count?: number })).toMatchObject({});
    const { setup: now } = await import('../../src/games/mafia/state/store');
    expect(now.value.count).toBe(9);
  });
  it('is awake at the start when a game was left unfinished', async () => {
    const first = await start();
    await first.wakeAll();
    const mafia = await import('../../src/games/mafia/state/store');
    mafia.startGame();
    first.flush();
    const saved = Object.fromEntries(first.data);
    expect(saved).toHaveProperty('mafia:game');
    const { game, isSecretRoute } = await start(saved);
    expect(game('mafia').hasUnfinished()).toBe(true);
    expect(isSecretRoute({ name: 'mafia/game' })).toBe(true);
    expect(game('spy').hasUnfinished()).toBe(false);
  });
  it('does not bring back what was reset while it slept', async () => {
    const { resetApp, wakeAll } = await start({ 'mafia:setup': { count: 9 } });
    await resetApp();
    await wakeAll();
    const { setup } = await import('../../src/games/mafia/state/store');
    expect(setup.value.count).not.toBe(9);
  });
  it('reports damaged data when it finds it', async () => {
    const { storageIssue, wakeAll, data } = await start({ 'mafia:setup': '{oops' });
    expect(storageIssue.value).toBe('none');
    await wakeAll();
    expect(storageIssue.value).toBe('corrupt');
    expect([...data.keys()].some((k) => k.startsWith('corrupt:mafia:setup:'))).toBe(true);
  });
});

describe('the numbers on the menu', () => {
  it('are those of the rules, which the menu does not read', async () => {
    const { game } = await start();
    expect(game('artist').players).toEqual([ARTIST_MIN, ARTIST_MAX]);
    expect(game('telephone').players).toEqual([PHONE_MIN, PHONE_MAX]);
  });
});
