/** «Кімната» in the menu: a code without a game (src/room-link.ts), over a local fake relay. */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { fakeRelay, until } from './fake-relay';

const cleanup: (() => unknown)[] = [];
afterEach(async () => {
  for (const f of cleanup.splice(0).reverse()) await f();
});
beforeAll(() => {
  // The little of a browser that moving between screens asks for.
  const g = globalThis as Record<string, unknown>;
  g.window ??= { addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }) };
  g.document ??= { readyState: 'complete', documentElement: { lang: '', style: {}, classList: { remove() {}, add() {} } }, addEventListener() {} };
  g.history ??= { pushState() {}, replaceState() {}, back() {} };
});

const MINE = { game: 'mafia', code: 'B7K3M', stage: 'game', left: false } as const;
const found = (s: { state: { value: string } }) => until(() => !['searching', 'asking'].includes(s.state.value), 10_000, 'an answer');

async function table() {
  const r = await fakeRelay();
  cleanup.push(() => r.close());
  const session = { relays: [r.url], iterations: 1000, tickMs: 40 };
  const { openSpyOnline } = await import('../../src/games/spy/online/store');
  // Opened once for the whole file, as in the app: the first relay address stays.
  const { net } = await openSpyOnline({ memory: true, session, search: { noRelay: 1000, giveUp: 1500 } });
  return { session, net, ...(await import('../../src/room-link')), ...(await import('../../src/core/state/dropped')), ...(await import('../../src/core/ui/nav')) };
}

describe('a room by its code alone', () => {
  it('keeps the way back to the room this phone fell out of, and finds the game of another', async () => {
    const { session, net, joinByCode, dropped, hushed, route } = await table();
    dropped.value = MINE;
    hushed.value = MINE.code;
    const given = await joinByCode('C9K4M');
    given.cancel();
    await until(() => dropped.value !== null, 3000, 'the offer after «Скасувати»');
    expect([dropped.value, hushed.value, net.phase.value]).toEqual([MINE, MINE.code, 'idle']);

    const wrong = await joinByCode('C9K4M');
    await found(wrong);
    expect(wrong.state.value).toMatch(/^core\.online\.errors\./);
    expect([dropped.value, hushed.value]).toEqual([MINE, MINE.code]);

    const { createNetStore } = await import('../../src/core/net/store');
    const { justoneRules, EMPTY_ROOM } = await import('../../src/games/justone/online/logic');
    const host = await createNetStore({ gameId: 'justone', rules: justoneRules, parseGame: (x) => x as typeof EMPTY_ROOM, maxMembers: 9, memory: true, session });
    cleanup.push(() => host.leave());
    await host.create('C9K7M', EMPTY_ROOM);
    const other = await joinByCode('C9K7M');
    await found(other);
    expect(other.state.value).toBe('there');
    expect(route.value.name).toBe('justone/online');
    // «Шпигун» only asked: nothing of it stays in its own entry.
    expect([net.phase.value, net.error.value, net.code.value]).toEqual(['idle', null, null]);

    // The code of the phone's own room is the way back to its seat, not a new guest at the door.
    dropped.value = MINE;
    const back = await joinByCode(MINE.code);
    expect([back.state.value, route.value.name, net.phase.value]).toEqual(['there', 'mafia/online', 'idle']);
  }, 30_000);
});
