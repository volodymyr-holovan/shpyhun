/** The UI-facing online store (src/core/net/store.ts) over a local fake relay, without storage. */
import { afterEach, describe, expect, it } from 'vitest';
import { fakeRelay, until } from './fake-relay';
import { createNetStore, parseStoredSession, type NetStore, type NetStoreOptions } from '../../src/core/net/store';
import { openRoom } from '../../src/core/net/open';
import { EMPTY_ROOM, parseSpyRoom, spyRules, type SpyRoom } from '../../src/games/spy/online/logic';
import { bootDropped, bootHushed, dropped, hushDropped, hushed, parseDropped, SESSION_MAX_AGE } from '../../src/core/state/dropped';

const cleanup: (() => unknown)[] = [];
afterEach(async () => {
  for (const f of cleanup.splice(0).reverse()) await f();
});

async function store(url: string, kindOf?: NetStoreOptions<SpyRoom>['kindOf'], giveUp = 2000, stageOf?: NetStoreOptions<SpyRoom>['stageOf']): Promise<NetStore<SpyRoom>> {
  const s = await createNetStore<SpyRoom>({
    gameId: 'spy',
    rules: spyRules,
    parseGame: (g) => parseSpyRoom(g, Date.now()),
    ...(kindOf ? { kindOf } : {}),
    ...(stageOf ? { stageOf } : {}),
    maxMembers: 16,
    memory: true,
    session: { relays: [url], iterations: 1000, tickMs: 40 },
    search: { noRelay: 1000, giveUp },
  });
  cleanup.push(() => s.leave());
  return s;
}

describe('net store', () => {
  it('creates, joins, shows members and rights, and reports a kick', async () => {
    const r = await fakeRelay();
    cleanup.push(() => r.close());
    const a = await store(r.url);
    const b = await store(r.url);
    await a.create('123412341234', EMPTY_ROOM);
    expect(a.code.value).toBe('1234-1234-1234');
    expect(await b.join('Код: 1234 1234 1234')).toBe(true);
    expect(b.phase.value).toBe('searching');
    await until(() => b.phase.value === 'joined' && a.members.value.length === 2, 10_000, 'join');
    expect(a.amHost.value && a.amAdmin.value).toBe(true);
    expect(b.amHost.value || b.amAdmin.value).toBe(false);
    const mine = b.members.value.find((m) => m.me)!;
    expect(mine.presence).toBe('online');
    expect(b.members.value.find((m) => m.host)!.admin).toBe(true);
    a.kick(b.me.value!);
    await until(() => b.phase.value === 'failed', 5_000, 'kick');
    expect(b.error.value).toBe('kicked');
    expect(b.resumable.value).toBeNull();
  }, 20_000);

  it('a new room gives a code somebody plays under back, and nobody in the old one notices', async () => {
    const r = await fakeRelay();
    cleanup.push(() => r.close());
    const a = await store(r.url);
    const b = await store(r.url);
    const c = await store(r.url);
    await a.create('A7K3M', EMPTY_ROOM);
    await c.join('A7K3M');
    await until(() => a.members.value.length === 2, 10_000, 'two in the old room');
    let taken = 0;
    await b.create('A7K3M', EMPTY_ROOM, () => taken++);
    await until(() => taken === 1, 10_000, 'the answer of the old room');
    expect(b.members.value).toHaveLength(1);
    expect(a.members.value).toHaveLength(2);
    // Under a code of its own it is left alone.
    await b.create('B4K3M', EMPTY_ROOM, () => taken++);
    await new Promise((f) => setTimeout(f, 2000));
    expect(taken).toBe(1);
    expect(a.phase.value).toBe('joined');
  }, 30_000);

  it('a room is opened under a longer code when the short one is taken', async () => {
    const codes: string[] = [];
    let opened = 0;
    const net = {
      create: async (code: string, _game: unknown, onTaken?: () => void) => {
        codes.push(code);
        if (codes.length < 3) queueMicrotask(() => onTaken!());
      },
    };
    await openRoom(net as never, null, () => opened++);
    await until(() => codes.length === 3 && opened === 3, 2000, 'the third code');
    expect(codes.map((c) => c.length)).toEqual([5, 6, 7]);
    // The next room of this visit does not try the short ones again.
    await openRoom(net as never, null, () => {});
    expect(codes[3]).toHaveLength(7);
  });

  it('a phone that left and typed the code again is heard from its first action on', async () => {
    const r = await fakeRelay();
    cleanup.push(() => r.close());
    const a = await store(r.url);
    // The host answers one phone once in 3 s.
    const b = await store(r.url, undefined, 12_000);
    await a.create('A7K3M', EMPTY_ROOM);
    const named = (n: string) => Object.values(a.room.value!.game.names).includes(n);
    await b.join('A7K3M');
    b.act('spy:name', { name: 'Тарас' });
    await until(() => named('Тарас'), 10_000, 'the first name');
    b.act('spy:name', { name: 'Тарас Б.' });
    await until(() => named('Тарас Б.'), 10_000, 'the second name');
    await b.leave();
    await b.join('A7K3M');
    b.act('spy:name', { name: 'Богдан' });
    await until(() => named('Богдан'), 10_000, 'the name after coming back');
    b.act('spy:name', { name: 'Богдана' });
    await until(() => named('Богдана'), 10_000, 'the next one');
    expect(a.members.value).toHaveLength(2);
  }, 45_000);

  it('shows a change as soon as it arrives, not at the next refresh', { timeout: 30_000, retry: 2 }, async () => {
    const r = await fakeRelay();
    cleanup.push(() => r.close());
    const a = await store(r.url);
    const b = await store(r.url);
    const c = await store(r.url);
    await a.create('A7K3M', EMPTY_ROOM);
    await b.join('A7K3M');
    await c.join('A7K3M');
    await until(() => a.members.value.length === 3 && b.phase.value === 'joined' && c.phase.value === 'joined', 10_000, 'join');
    const waits: number[] = [];
    for (const name of ['Тарас', 'Олена', 'Іван', 'Марта']) {
      await new Promise((ok) => setTimeout(ok, 1100 + waits.length * 130));
      const from = performance.now();
      const seen = Promise.all([a, b, c].map((s) => new Promise<void>((ok) => {
        const stop = s.room.subscribe((room) => room && Object.values(room.game.names).includes(name) && setTimeout(() => (stop(), ok())));
      })));
      b.act('spy:name', { name });
      await seen;
      waits.push(performance.now() - from);
    }
    // The refresh runs once a second: bound to it, four changes would take two seconds.
    expect(waits.reduce((x, y) => x + y, 0)).toBeLessThan(1000);
  });

  // Real sockets and short patience: on a busy machine the search can give up first, hence the retries.
  it('a room of another version or game is left at once, with the reason', { timeout: 30_000, retry: 2 }, async () => {
    const r = await fakeRelay();
    cleanup.push(() => r.close());
    const a = await store(r.url);
    await a.create('A7K3M', EMPTY_ROOM);
    for (const [kind, error] of [['other-version', 'other-version'], ['other-game', 'wrong-game']] as const) {
      const b = await store(r.url, () => kind);
      await b.join('A7K3M');
      await until(() => b.phase.value === 'failed', 10_000, kind);
      expect(b.error.value).toBe(error);
      // The entry goes on to the game whose room it is; a state without a tag is of Spy.
      expect(b.strayed.value).toEqual(kind === 'other-game' ? { game: 'spy', code: 'A7K3M' } : null);
      expect(b.resumable.value).toBeNull();
      expect(b.room.value).toBeNull();
    }
  });

  it('leaving a running game keeps the way back; a wrong code tried meanwhile does not lose it', async () => {
    const r = await fakeRelay();
    cleanup.push(() => r.close());
    const a = await store(r.url);
    // The host answers one phone once in 3 s.
    const b = await store(r.url, undefined, 5000, () => 'game');
    await a.create('A7K3M', EMPTY_ROOM);
    await b.join('A7K3M');
    await until(() => b.phase.value === 'joined', 10_000, 'join');
    expect(b.code.value).toBe('A7K3M');
    await b.leave();
    expect(b.phase.value).toBe('idle');
    expect(b.resumable.value?.code).toBe('A7K3M');
    expect(dropped.value).toMatchObject({ game: 'spy', code: 'A7K3M', stage: 'game', left: true });
    await b.join('B8M4P');
    await until(() => b.phase.value === 'failed', 9_000, 'the wrong code');
    expect(b.error.value).toBe('not-found');
    // The code stays in the field to be corrected, the old room stays on offer.
    expect(b.code.value).toBe('B8M4P');
    expect(b.resumable.value?.code).toBe('A7K3M');
    await b.resume();
    await until(() => b.phase.value === 'joined', 10_000, 'coming back');
    expect(a.members.value).toHaveLength(2);
  }, 45_000);

  it('a room that waits in its lobby or is over makes no offer after «Вийти»; a kicked player gets none', async () => {
    const r = await fakeRelay();
    cleanup.push(() => r.close());
    const a = await store(r.url);
    // Longer than the 3 s after which the host answers the same phone again: a busy computer may miss the first answer.
    const b = await store(r.url, undefined, 5000, () => 'over');
    const c = await store(r.url, undefined, 5000, () => 'game');
    await a.create('A7K3M', EMPTY_ROOM);
    await b.join('A7K3M');
    await c.join('A7K3M');
    await until(() => b.phase.value === 'joined' && c.phase.value === 'joined', 10_000, 'join');
    await b.leave();
    expect(b.resumable.value).toBeNull();
    expect(dropped.value).toBeNull();
    a.kick(c.me.value!);
    await until(() => c.phase.value === 'failed', 8_000, 'kick');
    expect(c.error.value).toBe('kicked');
    expect(c.resumable.value).toBeNull();
    expect(dropped.value).toBeNull();
  }, 45_000);

  it('the menu reads its offer from the saved session, and only while it makes sense', () => {
    const now = Date.now();
    const raw = (x: object) => JSON.stringify({ v: 1, game: 'bunker', code: 'A7K3M', savedAt: now, stage: 'game', saved: {}, ...x });
    expect(parseDropped(raw({}), now)).toEqual({ game: 'bunker', code: 'A7K3M', stage: 'game', left: false });
    // Sessions of 1.7 say nothing of the stage.
    expect(parseDropped(raw({ stage: undefined }), now)!.stage).toBe('game');
    expect(parseDropped(raw({ savedAt: now - SESSION_MAX_AGE - 1 }), now)).toBeNull();
    for (const bad of [undefined, '', '{', '[]', 'null', raw({ code: 'нема' }), raw({ game: 5 }), raw({ savedAt: 'x' })]) expect(parseDropped(bad, now)).toBeNull();
    bootDropped(raw({ stage: 'over' }));
    expect(dropped.value).toBeNull();
    bootDropped(raw({ stage: 'lobby' }));
    expect(dropped.value?.stage).toBe('lobby');
    // «×» hides the notice, not the way: «Кімната» still leads back, until the phone is in a room again.
    hushDropped();
    expect([dropped.value?.code, hushed.value]).toEqual(['A7K3M', 'A7K3M']);
    dropped.value = null;
    expect(hushed.value).toBe('');
    bootDropped(raw({}));
    bootHushed((_, parse) => parse({ code: 'A7K3M' }));
    expect(hushed.value).toBe('A7K3M');
    bootHushed((_, parse) => parse({ code: 5 }));
    dropped.value = null;
  });

  it('rejects a malformed code and gives up on a room that does not exist', async () => {
    const r = await fakeRelay();
    cleanup.push(() => r.close());
    const c = await store(r.url);
    expect(await c.join('12345')).toBe(false);
    expect(await c.join('999988887777')).toBe(true);
    await until(() => c.phase.value === 'failed', 5_000, 'give up');
    expect(c.error.value).toBe('not-found');
  }, 15_000);

  it('reports no relay when none can be reached', async () => {
    const c = await store('ws://127.0.0.1:9');
    await c.join('999988887777');
    await until(() => c.phase.value === 'failed', 5_000, 'no relay');
    expect(c.error.value).toBe('no-relay');
  }, 10_000);

  it('validates a saved session and rejects stale or broken ones', () => {
    const now = Date.now();
    const ok = { v: 1, game: 'spy', code: '123412341234', savedAt: now, saved: { node: { room: null, nextSeq: 3, pending: [], view: null, viewAt: 0, admitted: false, offset: null, offsetSamples: [] }, key: null, kg: 0 } };
    expect(parseStoredSession(ok, (g) => parseSpyRoom(g, now), now)!.saved.node.nextSeq).toBe(3);
    expect(parseStoredSession({ ...ok, savedAt: now - 7 * 3600_000 }, (g) => parseSpyRoom(g, now), now)).toBeNull();
    expect(parseStoredSession({ ...ok, code: 'abc' }, (g) => parseSpyRoom(g, now), now)).toBeNull();
    expect(parseStoredSession({ ...ok, saved: { ...ok.saved, node: { ...ok.saved.node, room: { roomId: 'x' } } } }, (g) => parseSpyRoom(g, now), now)).toBeNull();
  });
});
