/**
 * The vault with its real crypto (concept docs/concepts/10-mafia-online.md §2.4–§2.6, §14.1): round trips,
 * who can open what, the associated data, rewraps, key separation, equal sizes, fail-closed padding,
 * the worst-case wire sizes, and persistence (no plaintext secret, reopened before the node starts,
 * a corrupt saved session with a key is dropped). Real phones exchange messages in-process here;
 * the simulator properties are in mafia-online-sim.test.ts.
 */
import { describe, expect, it } from 'vitest';
import { genesis, transferEntry } from '../../src/core/net/admin';
import { derive, fromHex, openSync, randomBytes, sealSync, toHex, utf8, wrapKey } from '../../src/core/net/crypto';
import { roomIdentity, verifier, type Identity } from '../../src/core/net/identity';
import { RoomNode, type Persisted } from '../../src/core/net/node';
import { MAX_BODY_BYTES, bodySize, isVaultHeader, type WireMsg } from '../../src/core/net/protocol';
import type { GameSecret, Msg, Out, Pid, RoomState } from '../../src/core/net/types';
import { Vault, pad, unpad } from '../../src/core/net/vault';
import { realCipher } from '../../src/core/net/vault-cipher';
import { createNetStore } from '../../src/core/net/store';
import { flush, memoryBackend, openStorage } from '../../src/core/state/storage';
import { OPTIONAL_ROLES } from '../../src/games/mafia/logic/roles';
import {
  EMPTY_ROOM,
  MAFIA_ONLINE_V,
  PADS,
  mafiaRules,
  mafiaSecret,
  parseMafiaRoom,
  sliceFor,
  type MafiaOnlineSettings,
  type MafiaRoom,
} from '../../src/games/mafia/online/logic';

const ROOM = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
const ids = (n: number): Identity[] => Array.from({ length: n }, () => roomIdentity(randomBytes(32), ROOM));

const SETTINGS: MafiaOnlineSettings = {
  mafia: 0,
  roles: ['doctor', 'commissar', 'don'],
  rules: { firstNightKill: true, closed: false, lastWord: false, raiseAll: false, suicideEnds: false, daySeconds: 0 },
  nightSec: 60,
  voice: 'off',
};

/** Phones with real keys and vaults exchanging messages in-process (inbox: the host only). */
class Table {
  readonly ids: Identity[];
  readonly nodes: RoomNode<MafiaRoom>[];
  readonly saved = new Map<Pid, Persisted<MafiaRoom>>();
  now = 1_000;
  /** Every message sent (for the size checks). */
  readonly sent: Msg<MafiaRoom>[] = [];

  constructor(n: number, names?: string[]) {
    this.ids = ids(n);
    this.nodes = this.ids.map((who, i) => {
      const cfg = this.cfg(who);
      return i === 0 ? RoomNode.create(cfg, ROOM, EMPTY_ROOM, this.now) : new RoomNode(cfg, this.now);
    });
    this.run(8_000);
    this.ids.forEach((_, i) => this.act(i, 'mafia:name', { name: names?.[i] ?? `Гравець ${i}`, v: MAFIA_ONLINE_V }));
    this.run(4_000);
  }

  cfg(id: Identity) {
    return {
      me: id.pid,
      rules: mafiaRules,
      signer: id.signer,
      verifier,
      random: () => (Math.random() * 0x1_0000_0000) >>> 0,
      vault: new Vault<MafiaRoom>({ me: id.pid, sk: toHex(id.secret), roomId: ROOM, cipher: realCipher(), secret: mafiaSecret }),
      onPersist: (p: Persisted<MafiaRoom>) => this.saved.set(id.pid, structuredClone(p)),
    };
  }

  get host(): RoomNode<MafiaRoom> {
    return this.nodes.find((n) => n.isHost)!;
  }

  act(i: number, kind: string, data: unknown): void {
    this.deliver(this.nodes[i]!, this.nodes[i]!.act(kind, data, this.now));
  }

  deliver(from: RoomNode<MafiaRoom>, outs: Out<MafiaRoom>[]): void {
    const queue: [RoomNode<MafiaRoom>, Out<MafiaRoom>][] = outs.map((o) => [from, o]);
    while (queue.length) {
      const [src, o] = queue.shift()!;
      this.sent.push(o.msg);
      for (const n of this.nodes) {
        if (o.topic === 'inbox' && (n === src || !n.isHost)) continue;
        const msg = structuredClone(o.msg);
        for (const x of n.receive(msg, this.now)) queue.push([n, x]);
      }
    }
  }

  run(ms: number): void {
    for (const end = this.now + ms; this.now < end; ) {
      this.now += 250;
      for (const n of this.nodes) this.deliver(n, n.tick(this.now));
    }
  }

  deal(settings = SETTINGS): void {
    this.act(0, 'mafia:settings', { round: 0, settings });
    this.run(1_000);
    this.act(0, 'mafia:deal', { round: 0 });
    this.run(8_000);
  }
}

describe('the AEAD and the wraps', () => {
  it('round trips; a changed byte, key or associated data fails', () => {
    const k = randomBytes(32);
    const plain = utf8('{"секрет":1}');
    const box = sealSync(k, plain, utf8('a|1'));
    expect(new TextDecoder().decode(openSync(k, box, utf8('a|1'))!)).toBe('{"секрет":1}');
    expect(openSync(k, box, utf8('a|2'))).toBeNull();
    expect(openSync(randomBytes(32), box, utf8('a|1'))).toBeNull();
    const bad = box.slice();
    bad[20] = bad[20]! ^ 1;
    expect(openSync(k, bad, utf8('a|1'))).toBeNull();
    // A fresh nonce every time: the same plaintext seals differently.
    expect(toHex(sealSync(k, plain, utf8('a|1')))).not.toBe(toHex(box));
  });

  it('wrapKey purposes differ (a room-key wrap and a game-key wrap never share a key)', () => {
    const [a, b] = ids(2);
    const w = wrapKey(a!.secret, b!.pid, ROOM, a!.pid, b!.pid, 'welcome');
    const v = wrapKey(a!.secret, b!.pid, ROOM, a!.pid, b!.pid, 'vault');
    expect(toHex(w)).not.toBe(toHex(v));
    // Both sides derive the same key.
    expect(toHex(wrapKey(b!.secret, a!.pid, ROOM, b!.pid, a!.pid, 'vault'))).toBe(toHex(v));
  });

  it('padding is exact and fails closed', () => {
    const p = pad('{"a":"ї"}', 64)!;
    expect(p.length).toBe(64);
    expect(unpad(p)).toBe('{"a":"ї"}');
    expect(pad('x'.repeat(63), 64)).toBeNull();
  });
});

describe('the vault between real phones', () => {
  it('only the two holders can open the box; every phone opens only its own slice', () => {
    const tb = new Table(6);
    tb.deal();
    const h = tb.host.room!.vault!;
    expect(h.holders).toHaveLength(2);
    expect(h.holders[0]).toBe(tb.host.me);
    const roster = tb.host.room!.members;
    const full = tb.host.room!.game;
    for (const n of tb.nodes) {
      // Nobody but the host has the private part in its room; every phone has exactly its slice.
      if (!n.isHost) expect(n.room!.game.secret).toBeUndefined();
      const seat = full.seats.indexOf(roster.indexOf(n.me));
      expect(n.vaultSlice()?.data).toEqual(sliceFor(full, seat));
      const isHolder = h.holders.includes(n.me);
      expect((n.persist().vault as { keys: unknown[] }).keys.length > 0, n.me.slice(0, 6)).toBe(isHolder);
    }
    // A member's seat key does not open another seat's slice.
    const slices = [...tb.sent].reverse().find((m): m is Extract<Msg<MafiaRoom>, { t: 'slices' }> => m.t === 'slices')!;
    const c = realCipher();
    const member = tb.nodes.find((n) => !h.holders.includes(n.me))!;
    const id = tb.ids.find((x) => x.pid === member.me)!;
    const mySeat = full.seats.indexOf(roster.indexOf(member.me));
    const other = (mySeat + 1) % full.seats.length;
    const key = (seat: number) => c.derive(c.shared(toHex(id.secret), slices.gpk)!, `slice/${ROOM}/${slices.gid}/${slices.gk}/${seat}`);
    const aad = (seat: number, srev = slices.srev, gk = slices.gk) => `slice|${ROOM}|${slices.gid}|${gk}|${srev}|${seat}`;
    expect(c.open(key(mySeat), slices.s[mySeat]!, aad(mySeat))).not.toBeNull();
    expect(c.open(key(other), slices.s[other]!, aad(other))).toBeNull();
    // A wrong srev, gk or seat in the associated data fails.
    expect(c.open(key(mySeat), slices.s[mySeat]!, aad(mySeat, slices.srev + 1))).toBeNull();
    expect(c.open(key(mySeat), slices.s[mySeat]!, aad(mySeat, slices.srev, slices.gk + 1))).toBeNull();
    expect(c.open(key(mySeat), slices.s[mySeat]!, aad(other))).toBeNull();
  });

  it('a box with another vrev or gk in its associated data does not open; a holder keeps its secret', () => {
    const tb = new Table(5);
    tb.deal();
    const h = tb.host.room!.vault!;
    const standby = tb.nodes.find((n) => n !== tb.host && h.holders.includes(n.me))!;
    const v = (standby as unknown as { vault: Vault<MafiaRoom> }).vault;
    const room = standby.room!;
    const fresh = new Vault<MafiaRoom>({ me: standby.me, sk: toHex(tb.ids.find((x) => x.pid === standby.me)!.secret), roomId: ROOM, cipher: realCipher(), secret: mafiaSecret });
    fresh.restore(v.persist());
    // The real box opens (a restored holder that hosts gets its secret back).
    expect(fresh.reopen({ ...room, host: standby.me })!.game.secret).toBeDefined();
    for (const bad of [{ vrev: h.vrev + 1 }, { gk: h.gk + 1 }]) {
      const other = new Vault<MafiaRoom>({ me: standby.me, sk: toHex(tb.ids.find((x) => x.pid === standby.me)!.secret), roomId: ROOM, cipher: realCipher(), secret: mafiaSecret });
      other.restore(v.persist());
      expect(other.reopen({ ...room, host: standby.me, vault: { ...room.vault!, ...bad } })!.game.secret).toBeUndefined();
    }
    // A snapshot whose box this holder cannot read never takes its secret away.
    v.adopted({ ...room, vault: { ...room.vault!, box: room.vault!.box.slice(0, -8) + 'AAAAAAA=' } }, room, tb.now);
    expect(v.canHost(room)).toBe(true);
  });

  it('a rewrapped key is accepted only when it matches the public key', () => {
    const tb = new Table(5);
    tb.deal();
    const h = tb.host.room!.vault!;
    const member = tb.nodes.find((n) => !h.holders.includes(n.me))!;
    const hostId = tb.ids.find((x) => x.pid === tb.host.me)!;
    const c = realCipher();
    const fake = c.newKey();
    const wk = c.wrapKey(toHex(hostId.secret), member.me, ROOM, hostId.pid, member.me)!;
    // The wrapped key is a real key, but not the one of the header's gpk: refused.
    const w = c.seal(wk, fromHex(fake.sk), `vkey|${ROOM}|${member.me}|${h.gid}|${h.gk}|${h.gpk}`);
    member.receive({ t: 'vkey', from: hostId.pid, to: member.me, gid: h.gid, gk: h.gk, gpk: h.gpk, w }, tb.now);
    expect((member.persist().vault as { keys: unknown[] }).keys).toEqual([]);
    // From anyone but the host: refused even when it matches.
    const other = tb.ids.find((x) => x.pid !== hostId.pid && x.pid !== member.me)!;
    const wk2 = c.wrapKey(toHex(other.secret), member.me, ROOM, other.pid, member.me)!;
    const w2 = c.seal(wk2, fromHex(fake.sk), `vkey|${ROOM}|${member.me}|${h.gid}|${h.gk}|${fake.pk}`);
    member.receive({ t: 'vkey', from: other.pid, to: member.me, gid: h.gid, gk: h.gk, gpk: fake.pk, w: w2 }, tb.now);
    expect((member.persist().vault as { keys: unknown[] }).keys).toEqual([]);
  });

  it('a private intent is sealed at send time and only the host opens it; plaintext is refused', () => {
    const tb = new Table(6);
    tb.deal();
    for (let i = 0; i < 6; i++) tb.act(i, 'mafia:seen', { gid: tb.host.room!.game.gid, step: tb.host.room!.game.pub!.step });
    tb.run(3_000);
    const g = tb.host.room!.game;
    expect(g.pub!.phase).toBe('night');
    const i = tb.nodes.findIndex((n) => !n.isHost);
    const node = tb.nodes[i]!;
    const before = tb.sent.length;
    tb.act(i, 'mafia:form', { gid: g.gid, night: g.pub!.night, slot: 0, a: -1, b: -1 });
    const intent = tb.sent.slice(before).find((m): m is Extract<Msg<MafiaRoom>, { t: 'intent' }> => m.t === 'intent')!;
    // On the wire: only the key generation and ciphertext.
    expect(Object.keys(intent.intent.data as object).sort()).toEqual(['k', 's']);
    expect(JSON.stringify(intent)).not.toContain('"night"');
    const seat = g.seats.indexOf(tb.host.room!.members.indexOf(node.me));
    expect(tb.host.room!.game.secret!.forms[seat]).toEqual([0, -1, -1]);
    // A plaintext form (a modified app) is acked as a no-op.
    const forms = JSON.stringify(tb.host.room!.game.secret!.forms);
    tb.host.receive({ t: 'intent', from: node.me, intent: { pid: node.me, seq: (tb.host.room!.acks[node.me] ?? 0) + 1, kind: 'mafia:form', data: { gid: g.gid, night: g.pub!.night, slot: 1, a: 0, b: -1 } } }, tb.now);
    expect(JSON.stringify(tb.host.room!.game.secret!.forms)).toBe(forms);
  });
});

describe('sizes (concept §2.5, §2.6)', () => {
  /** A 16-player table with 24-character Cyrillic names, every optional role, the night of two questions. */
  function worstTable(): Table {
    const names = Array.from({ length: 16 }, (_, i) => `Щебетливий Жовтоцвіт${String(i).padStart(4, 'Ї')}`.slice(0, 24));
    const tb = new Table(16, names);
    tb.deal({ ...SETTINGS, mafia: 4, roles: [...OPTIONAL_ROLES] });
    return tb;
  }

  it('every slice, every box of a game and every private intent have one sealed length', () => {
    const tb = worstTable();
    const g = () => tb.host.room!.game;
    for (let i = 0; i < 16; i++) tb.act(i, 'mafia:seen', { gid: g().gid, step: g().pub!.step });
    tb.run(3_000);
    for (let i = 0; i < 16; i++) {
      const n = tb.nodes[i]!;
      const seat = g().seats.indexOf(tb.host.room!.members.indexOf(n.me));
      if (seat >= 0 && g().pub!.alive.includes(seat)) tb.act(i, 'mafia:form', { gid: g().gid, night: g().pub!.night, slot: 0, a: (seat + 1) % 16, b: (seat + 2) % 16 });
    }
    tb.run(70_000);
    const slices = tb.sent.filter((m): m is Extract<Msg<MafiaRoom>, { t: 'slices' }> => m.t === 'slices');
    const sliceLens = new Set(slices.flatMap((m) => m.s.map((x) => x.length)));
    expect(sliceLens.size).toBe(1);
    const boxes = new Set(tb.sent.flatMap((m) => (m.t === 'snap' && m.state.vault ? [m.state.vault.box.length] : [])));
    expect(boxes.size).toBe(1);
    const intents = new Set(tb.sent.flatMap((m) => (m.t === 'intent' && (m.intent.kind === 'mafia:form' || m.intent.kind === 'mafia:ballot') ? [JSON.stringify(m.intent.data).length] : [])));
    expect(intents.size).toBe(1);
    expect(slices.length).toBeGreaterThan(3);
  });

  it('the worst case fits: 16 players, 24-character names, a 15-entry admin chain, maximum notes', () => {
    const tb = worstTable();
    const host = tb.host;
    const room = host.room!;
    // A 15-entry admin chain, really signed.
    const admin = [genesis(ROOM, tb.ids[0]!.pid, tb.ids[0]!.signer)];
    for (let i = 1; i < 15; i++) admin.push(transferEntry(ROOM, admin, tb.ids[i]!.pid, tb.ids[i - 1]!.signer));
    // Maximum notes on every seat, every form, every ballot, results on every seat.
    const s = room.game.secret!;
    const n = room.game.seats.length;
    const all = Array.from({ length: n }, (_, i) => i);
    const worstSecret = {
      ...s,
      // Half the table out (with how they left), a vote with every count.
      game: {
        ...s.game,
        players: s.game.players.map((p, i) => (i % 2 ? { ...p, alive: false, out: { at: 99, day: true, cause: 'vote' as const } } : p)),
        vote: { round: 2 as const, nominees: all, tied: all.slice(0, 8), counts: Object.fromEntries(all.map((i) => [i, 15])), voters: 16 },
        dead: all.slice(0, 8),
      },
      notes: Object.fromEntries(all.map((i) => [i, Array.from({ length: 15 }, () => 8703)])),
      forms: Object.fromEntries(all.map((i) => [i, [3, 15, 14] as [number, number, number]])),
      results: Object.fromEntries(all.map((i) => [i, [9, 15, 3, 14, 5, 13]])),
      ballots: Object.fromEntries(all.map((i) => [i, 15])),
      nomBy: Object.fromEntries(all.map((i) => [i, 15])),
    };
    const worstRoom: RoomState<MafiaRoom> = { ...room, admin, game: { ...room.game, secret: worstSecret } };
    const vault = new Vault<MafiaRoom>({ me: host.me, sk: toHex(tb.ids.find((x) => x.pid === host.me)!.secret), roomId: ROOM, cipher: realCipher(), secret: mafiaSecret });
    vault.restore((host.persist().vault as object) ?? {});
    const synced = vault.hostSync(worstRoom, { now: tb.now, online: room.members, age: () => 0 });
    expect(vault.takeTooBig()).toBe(false);
    expect(synced.vault!.box.length).toBeGreaterThan(0);
    const view = { succ: room.members.slice(1), ages: Object.fromEntries(room.members.map((p) => [p, 99_999])), stable: 123_456 };
    const snap: WireMsg = { t: 'snap', from: host.me, ep: 99, rev: 99_999, hostNow: 1.7e12, state: vault.strip(synced), view };
    vault.hostTick(synced, { now: tb.now + 10_000, online: room.members, age: () => 0 });
    const slicesMsg = vault.drain().find((o) => o.msg.t === 'slices')!.msg as WireMsg;
    const snapBytes = bodySize(snap);
    const slicesBytes = bodySize(slicesMsg);
    console.log(`worst case: snapshot ${snapBytes} B, slices ${slicesBytes} B (limit ${MAX_BODY_BYTES}, target 19 000)`);
    expect(snapBytes).toBeLessThanOrEqual(19_000);
    expect(slicesBytes).toBeLessThanOrEqual(19_000);
    // The worst secret still fits its pad with room to spare.
    console.log(`worst secret ${new TextEncoder().encode(JSON.stringify(worstSecret)).length} B, pad ${PADS.box(16)} B`);
    expect(new TextEncoder().encode(JSON.stringify(worstSecret)).length + 2).toBeLessThan(PADS.box(16));
  });

  it('overflow fails closed: nothing is sealed, the host is told', () => {
    const tiny: GameSecret<MafiaRoom> = { ...mafiaSecret, pads: { box: () => 64, slice: 32, intent: 16 } };
    const tb = new Table(5);
    tb.deal();
    const host = tb.host;
    const v = new Vault<MafiaRoom>({ me: host.me, sk: toHex(tb.ids.find((x) => x.pid === host.me)!.secret), roomId: ROOM, cipher: realCipher(), secret: tiny });
    const room = { ...host.room!, vault: null };
    const out = v.hostSync(room, { now: tb.now, online: room.members, age: () => 0 });
    expect(v.takeTooBig()).toBe(true);
    expect(out.vault!.box).toBe('');
    expect(v.drain().filter((o) => o.msg.t === 'slices')).toEqual([]);
  });
});

describe('persistence (concept §2.4.3)', () => {
  it('no write-ahead copy holds the private part; the host gets it back before the node starts', () => {
    const tb = new Table(5);
    tb.deal();
    for (const [pid, p] of tb.saved) {
      expect(p.room?.game.secret, pid.slice(0, 6)).toBeUndefined();
      expect(JSON.stringify(p)).not.toMatch(/"role":"[a-z]+"/);
    }
    const host = tb.host;
    const p = tb.saved.get(host.me)!;
    expect(p.room!.vault).toBeTruthy();
    const id = tb.ids.find((x) => x.pid === host.me)!;
    const restored = new RoomNode<MafiaRoom>(tb.cfg(id), tb.now, structuredClone(p));
    // Before any tick: the stored box was reopened in the constructor.
    expect(restored.room!.game.secret).toEqual(host.room!.game.secret);
    // A non-holder restores without it.
    const member = tb.nodes.find((n) => !tb.host.room!.vault!.holders.includes(n.me))!;
    const mid = tb.ids.find((x) => x.pid === member.me)!;
    const m2 = new RoomNode<MafiaRoom>(tb.cfg(mid), tb.now, structuredClone(tb.saved.get(member.me)!));
    expect(m2.room!.game.secret).toBeUndefined();
    expect(parseMafiaRoom(JSON.parse(JSON.stringify(p.room!.game)))).not.toBeNull();
  });

  it('a corrupt saved session that may hold a game key is dropped, not kept aside', async () => {
    const seed = new Map([['net:session', '{"v":1,"game":"mafia","saved":{"node":{"vault":{"keys":[{"sk":"00"}]}},"broken']]);
    const backend = memoryBackend(seed);
    await openStorage(backend);
    await createNetStore<MafiaRoom>({ gameId: 'mafia', rules: mafiaRules, parseGame: parseMafiaRoom, maxMembers: 16 });
    flush();
    const all = await backend.readAll();
    expect(all.has('net:session')).toBe(false);
    expect([...all.keys()].some((k) => k.startsWith('corrupt:net:session'))).toBe(false);
  });
});

void derive;

describe('security review fixes (December 2026)', () => {
  it('a private choice is stored only as an empty marker; the game keys go when the game ends', () => {
    const tb = new Table(6);
    tb.deal();
    for (let i = 0; i < 6; i++) tb.act(i, 'mafia:seen', { gid: tb.host.room!.game.gid, step: tb.host.room!.game.pub!.step });
    tb.run(3_000);
    const g = tb.host.room!.game;
    const i = tb.nodes.findIndex((n) => !n.isHost);
    const node = tb.nodes[i]!;
    // Saved while the form is still pending (before the host's ack arrives).
    node.act('mafia:form', { gid: g.gid, night: g.pub!.night, slot: 0, a: 2, b: -1 }, tb.now);
    const saved = tb.saved.get(node.me)!;
    const forms = saved.pending.filter((x) => x.kind === 'mafia:form');
    expect(forms.length).toBeGreaterThan(0);
    for (const f of forms) expect(f.data).toBeNull();
    // Abandoned: back in the lobby, no phone keeps a game key or a pin.
    tb.act(0, 'mafia:abandon', { gid: g.gid });
    tb.run(4_000);
    for (const n of tb.nodes) expect(n.persist().vault, n.me.slice(0, 6)).toEqual({ keys: [], pin: null });
  });

  it('a key for a deal not seen yet never wipes the current deal’s keys', () => {
    const tb = new Table(5);
    tb.deal();
    const h = tb.host.room!.vault!;
    const standby = tb.nodes.find((n) => n !== tb.host && h.holders.includes(n.me))!;
    const hostId = tb.ids.find((x) => x.pid === tb.host.me)!;
    const c = realCipher();
    const other = c.newKey();
    const wk = c.wrapKey(toHex(hostId.secret), standby.me, ROOM, hostId.pid, standby.me)!;
    const w = c.seal(wk, fromHex(other.sk), `vkey|${ROOM}|${standby.me}|zz-next|0|${other.pk}`);
    standby.receive({ t: 'vkey', from: hostId.pid, to: standby.me, gid: 'zz-next', gk: 0, gpk: other.pk, w }, tb.now);
    const keys = (standby.persist().vault as { keys: { gid: string }[] }).keys.map((k) => k.gid);
    expect(keys).toContain(h.gid);
    expect(keys).toContain('zz-next');
    expect((standby as unknown as { vault: Vault<MafiaRoom> }).vault.canHost(standby.room!)).toBe(true);
  });

  it('the opened-box cache never skips the associated data', () => {
    const tb = new Table(5);
    tb.deal();
    const h = tb.host.room!.vault!;
    const standby = tb.nodes.find((n) => n !== tb.host && h.holders.includes(n.me))!;
    const v = (standby as unknown as { vault: { openBox(h: unknown, g: MafiaRoom): unknown } }).vault;
    const g = standby.room!.game;
    expect(v.openBox(h, g)).toBeDefined();
    // The same box under another vrev: opened again (and refused), not served from the cache.
    expect(v.openBox({ ...h, vrev: h.vrev + 1 }, g)).toBeUndefined();
    expect(v.openBox(h, g)).toBeDefined();
  });

  it('vault counters far beyond any game are refused on the wire', () => {
    const tb = new Table(5);
    tb.deal();
    const h = tb.host.room!.vault!;
    expect(isVaultHeader(h)).toBe(true);
    expect(isVaultHeader({ ...h, srev: 2 ** 52 })).toBe(false);
    expect(isVaultHeader({ ...h, vrev: 2 ** 52 })).toBe(false);
    expect(isVaultHeader({ ...h, sig: 'x' })).toBe(false);
  });
});
