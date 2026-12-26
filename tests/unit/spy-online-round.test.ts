/**
 * A full online «Шпигун» round with four phones over local fake relays (never public relays):
 * create, join, deal, look, vote, results, the spy's guess, reveal, the next round, a player
 * dropping and coming back from its saved session, and a host takeover in the middle of a round.
 * Timings are shortened so a takeover takes seconds, not minutes.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { WebSocketServer, type WebSocket as WsSocket } from 'ws';
import type { AddressInfo } from 'node:net';
import { OnlineSession, type SavedSession } from '../../src/core/net/session';
import { newDeviceSecret } from '../../src/core/net/identity';
import { EMPTY_ROOM, createDeal, phaseOf, spyRules, viewFor, type SpyRoom, type SpySettings } from '../../src/games/spy/online/logic';
import { buildPool } from '../../src/games/spy/logic/pool';
import { BUILTIN_MODULES } from '../../src/games/spy/data/builtin';
import { DEFAULT_RULES } from '../../src/games/spy/logic/engine';
import type { Timing } from '../../src/core/net/timing';

async function fakeRelay(): Promise<{ url: string; close(): Promise<void> }> {
  const wss = new WebSocketServer({ port: 0, host: '127.0.0.1' });
  await new Promise<void>((r) => wss.once('listening', () => r()));
  const subs = new Map<WsSocket, Map<string, { '#x': string[] }>>();
  wss.on('connection', (ws) => {
    subs.set(ws, new Map());
    ws.on('close', () => subs.delete(ws));
    ws.on('message', (data) => {
      const m = JSON.parse(String(data)) as unknown[];
      if (m[0] === 'REQ') subs.get(ws)!.set(m[1] as string, m[2] as { '#x': string[] });
      else if (m[0] === 'EVENT') {
        const e = m[1] as { id: string; tags: string[][] };
        ws.send(JSON.stringify(['OK', e.id, true, '']));
        for (const [c, s] of subs) for (const [id, f] of s) if (f['#x'].includes(e.tags[0]![1]!)) c.send(JSON.stringify(['EVENT', id, e]));
      }
    });
  });
  return {
    url: `ws://127.0.0.1:${(wss.address() as AddressInfo).port}`,
    close: () =>
      new Promise((r) => {
        for (const c of wss.clients) c.terminate();
        wss.close(() => r());
      }),
  };
}

async function until(cond: () => boolean, ms: number, what: string): Promise<void> {
  const end = Date.now() + ms;
  while (!cond()) {
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`);
    await new Promise((r) => setTimeout(r, 25));
  }
}

/** Fast protocol timings for the test (same proportions as NET_TIMING). */
const timing: Partial<Timing> = {
  hostHb: 300,
  snapEvery: 1500,
  phb: 400,
  watchPhb: 150,
  watchAfter: 700,
  takeover: 2000,
  stagger: 300,
  claimWindow: 300,
  stickiness: 1400,
  healthy: 1000,
  online: 1500,
  actingAdmin: 3000,
  gap: 1500,
  listen: 150,
  resend: [300, 500, 800],
  needMinGap: 150,
  needRetry: 300,
  helloEvery: 300,
  claimForget: 1000,
  vetoBlock: 1000,
  handoverTimeout: 1000,
};

const settings: SpySettings = { mode: 'words', spies: 1, timer: 0, modules: ['Класика'], rules: DEFAULT_RULES, allowGuess: true };
const pool = buildPool(BUILTIN_MODULES.slice(0, 2).map((m) => ({ id: m.id, locations: m.locations })));

const cleanup: (() => unknown)[] = [];
afterEach(async () => {
  for (const f of cleanup.splice(0).reverse()) await f();
});

interface Phone {
  s: OnlineSession<SpyRoom>;
  secret: Uint8Array<ArrayBuffer>;
  saved: SavedSession<SpyRoom> | null;
}

describe('online «Шпигун» end to end', () => {
  it('plays a round, a next round, survives a drop and a host takeover', async () => {
    const relay = await fakeRelay();
    cleanup.push(() => relay.close());
    const code = '600700800900';
    const phones: Phone[] = [];
    const start = async (create: boolean, secret = newDeviceSecret(), restore?: SavedSession<SpyRoom>): Promise<Phone> => {
      const ph: Phone = { s: null as unknown as OnlineSession<SpyRoom>, secret, saved: null };
      ph.s = await OnlineSession.start<SpyRoom>({
        code,
        deviceSecret: secret,
        rules: spyRules,
        relays: [relay.url],
        create: create ? { game: EMPTY_ROOM } : undefined,
        restore,
        maxMembers: 16,
        iterations: 1000,
        tickMs: 40,
        timing,
        onPersist: (x) => (ph.saved = structuredClone(x)),
      });
      cleanup.push(() => ph.s.stop());
      return ph;
    };
    const host = await start(true);
    phones.push(host);
    for (let i = 0; i < 3; i++) phones.push(await start(false));
    const [a, b, c, d] = phones as [Phone, Phone, Phone, Phone];
    await until(() => phones.every((p) => p.s.node.joined), 20_000, 'joins');

    const room = (p: Phone) => p.s.node.room!.game;
    const members = (p: Phone) => p.s.node.room!.members.filter((x) => !p.s.node.room!.kicked.includes(x));
    const view = (p: Phone) => viewFor(room(p), p.s.pid, members(p), p.s.node.roomNow(p.s.clock()));

    // Names and settings; the admin deals with its own library.
    b.s.act('spy:name', { name: 'Іра' });
    a.s.act('spy:settings', { settings });
    await until(() => room(c).names[b.s.pid] === 'Іра' && !!room(c).settings, 20_000, 'names and settings');
    const deal = (admin: Phone) => {
      const seats = members(admin);
      const { game, history } = createDeal({ settings, seats, room: room(admin), members: seats, pool, moduleName: () => 'Класика', now: admin.s.node.roomNow(admin.s.clock()) });
      admin.s.act('spy:deal', { seats, game, history });
    };
    deal(a);
    await until(() => phones.every((p) => phaseOf(room(p)) === 'deal'), 20_000, 'deal');

    // Every phone sees only its own card; exactly one spy.
    const cards = phones.map((p) => view(p).card!);
    expect(cards.filter((x) => x.spy)).toHaveLength(1);
    const loc = room(a).game!.location;
    for (const x of cards) expect(x.spy ? x.title !== loc : x.title === loc).toBe(true);

    for (const p of phones) p.s.act('spy:ready');
    await until(() => phones.every((p) => phaseOf(room(p)) === 'round'), 20_000, 'round');

    // Vote: everyone picks; the tally appears only after the last ballot.
    a.s.act('spy:vote-open');
    await until(() => phones.every((p) => phaseOf(room(p)) === 'vote'), 20_000, 'vote open');
    const target = b.s.pid;
    for (const p of phones) p.s.act('spy:vote', { target: p === b ? a.s.pid : target });
    await until(() => phones.every((p) => phaseOf(room(p)) === 'results'), 20_000, 'results');
    expect(view(d).vote!.tally![0]).toMatchObject({ pid: target, votes: 3 });

    // The spy names a location: the round ends with the reveal on every phone.
    const spy = phones.find((p) => view(p).card!.spy)!;
    spy.s.act('spy:guess', { text: loc });
    await until(() => phones.every((p) => phaseOf(room(p)) === 'reveal'), 20_000, 'reveal');
    expect(view(c).guess).toMatchObject({ text: loc, ok: true });
    expect(view(c).reveal!.location).toBe(loc);

    // Next round.
    deal(a);
    await until(() => phones.every((p) => room(p).round === 2 && phaseOf(room(p)) === 'deal'), 20_000, 'round 2');
    for (const p of phones) p.s.act('spy:ready');
    await until(() => phones.every((p) => phaseOf(room(p)) === 'round'), 20_000, 'round 2 starts');

    // C's app is killed mid-round and comes back from its saved session: same seat, same card.
    const cardBefore = view(c).card;
    c.s.stop();
    const c2 = await start(false, c.secret, c.saved!);
    expect(c2.s.pid).toBe(c.s.pid);
    await until(() => !!c2.s.node.room && c2.s.node.joined && phaseOf(c2.s.node.room.game) === 'round', 20_000, 'C back');
    expect(view(c2).card).toEqual(cardBefore);
    phones[2] = c2;

    // The host disappears mid-round: another phone takes over, the round goes on.
    a.s.stop();
    const rest = [b, c2, d];
    await until(() => rest.filter((p) => p.s.node.isHost).length === 1 && rest.every((p) => p.s.node.room!.epoch >= 1), 20_000, 'takeover');
    const newHost = rest.find((p) => p.s.node.isHost)!;
    expect(phaseOf(room(newHost))).toBe('round');
    // The admin (the old host) is gone: an acting admin exists and can open the vote.
    const acting = rest.find((p) => p.s.node.actingAdmin() === p.s.pid)!;
    expect(acting).toBeDefined();
    acting.s.act('spy:vote-open');
    await until(() => rest.every((p) => phaseOf(room(p)) === 'vote'), 20_000, 'vote after takeover');
    for (const p of rest) p.s.act('spy:vote', { target: p === d ? b.s.pid : d.s.pid });
    acting.s.act('spy:vote-close');
    await until(() => rest.every((p) => phaseOf(room(p)) === 'results'), 20_000, 'results after takeover');
    expect(view(b).vote!.missing).toBe(1);
  }, 60_000);
});
