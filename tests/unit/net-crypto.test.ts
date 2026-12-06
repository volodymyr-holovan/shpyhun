/** Crypto, identity, events, codes, relay ranking and the envelope caps of src/core/net (no network). */
import { describe, expect, it } from 'vitest';
import { hkdfSync, pbkdf2Sync } from 'node:crypto';
import { dayKeys, derive, fromB64, open, randomBytes, roomIdOf, roomKeys, seal, toB64, toHex, utcDay, utf8, wrapKey } from '../../src/core/net/crypto';
import { roomIdentity, verifier } from '../../src/core/net/identity';
import { MAX_EVENT_BYTES, signEvent, verifyEvent } from '../../src/core/net/event';
import { formatCode, newCode, normaliseCode } from '../../src/core/net/code';
import { RELAYS, rankRelays } from '../../src/core/net/relays';
import { MAX_BODY_BYTES, encodeMsg, parseMsg } from '../../src/core/net/protocol';

const PID_A = 'a'.repeat(64);

describe('key derivation', () => {
  it('matches an independent PBKDF2 + HKDF computation (node:crypto), with the UTC day in the salt', async () => {
    const code = '482109375512';
    const k = await dayKeys(code, '2026-12-06', 1000);
    const base = pbkdf2Sync(code, 'shpyhun/join/v2/2026-12-06', 1000, 32, 'sha256');
    const h = (ikm: Buffer, label: string, n: number) => Buffer.from(hkdfSync('sha256', ikm, Buffer.alloc(0), `shpyhun/${label}`, n)).toString('hex');
    expect(k.topicJoin).toBe(h(base, 'topic-join', 16));
    expect(toHex(k.kJoin)).toBe(h(base, 'k-join', 32));
    expect(roomIdOf(code)).toBe(h(Buffer.from(code), 'room-id/v2', 16));
  });

  it('changes the join topic every UTC day but keeps the room id', async () => {
    const [a, b] = await Promise.all([dayKeys('000000000000', '2026-12-06', 1000), dayKeys('000000000000', '2026-12-07', 1000)]);
    expect(a.topicJoin).not.toBe(b.topicJoin);
    expect(roomIdOf('000000000000')).toBe(roomIdOf('000000000000'));
    expect(roomIdOf('000000000000')).not.toBe(roomIdOf('000000000001'));
    expect(utcDay(Date.UTC(2026, 11, 6, 23, 59))).toBe('2026-12-06');
  });

  it('gives different topics per key generation', () => {
    const key = randomBytes(32);
    expect(roomKeys(key, 0).topicRoom).not.toBe(roomKeys(key, 1).topicRoom);
    expect(roomKeys(key, 0).topicRoom).not.toBe(roomKeys(key, 0).topicInbox);
    expect(toHex(derive(key, 'x'))).toHaveLength(64);
  });
});

describe('AES-GCM envelopes', () => {
  it('round-trips and rejects a wrong key, wrong associated data and tampering', async () => {
    const key = randomBytes(32);
    const data = await seal(key, utf8('привіт'), utf8('topic|pk'));
    expect(new TextDecoder().decode((await open(key, data, utf8('topic|pk')))!)).toBe('привіт');
    expect(await open(randomBytes(32), data, utf8('topic|pk'))).toBeNull();
    expect(await open(key, data, utf8('other|pk'))).toBeNull();
    const bad = data.slice();
    bad[20]! ^= 1;
    expect(await open(key, bad, utf8('topic|pk'))).toBeNull();
    expect(await open(key, data.subarray(0, 10), utf8('topic|pk'))).toBeNull();
  });

  it('base64 round-trips and rejects garbage', () => {
    const b = randomBytes(1000);
    expect(fromB64(toB64(b))).toEqual(b);
    expect(fromB64('%%%')).toBeNull();
  });
});

describe('identity and signatures', () => {
  const secret = randomBytes(32);

  it('derives a stable pid per room, unlinkable across rooms', () => {
    expect(roomIdentity(secret, 'r1').pid).toBe(roomIdentity(secret, 'r1').pid);
    expect(roomIdentity(secret, 'r1').pid).not.toBe(roomIdentity(secret, 'r2').pid);
    expect(roomIdentity(secret, 'r1').pid).toMatch(/^[0-9a-f]{64}$/);
  });

  it('signs admin messages that only the key owner can produce', () => {
    const a = roomIdentity(secret, 'r1');
    const b = roomIdentity(randomBytes(32), 'r1');
    const sig = a.signer.sign('m');
    expect(verifier.verify(a.pid, 'm', sig)).toBe(true);
    expect(verifier.verify(b.pid, 'm', sig)).toBe(false);
    expect(verifier.verify(a.pid, 'm2', sig)).toBe(false);
    expect(verifier.verify(a.pid, 'm', 'zz')).toBe(false);
  });

  it('wraps the room key with ECDH symmetrically for the two parties', () => {
    const a = roomIdentity(randomBytes(32), 'r');
    const b = roomIdentity(randomBytes(32), 'r');
    expect(toHex(wrapKey(a.secret, b.pid, 'r', a.pid, b.pid))).toBe(toHex(wrapKey(b.secret, a.pid, 'r', b.pid, a.pid)));
    const c = roomIdentity(randomBytes(32), 'r');
    expect(toHex(wrapKey(c.secret, b.pid, 'r', c.pid, b.pid))).not.toBe(toHex(wrapKey(a.secret, b.pid, 'r', a.pid, b.pid)));
  });

  it('signs Nostr events that verify, and rejects tampering', () => {
    const id = roomIdentity(secret, 'r1');
    const e = signEvent(id, 'ab'.repeat(16), 'content', 1_765_000_000);
    expect(verifyEvent(e)).toBe(true);
    expect(verifyEvent({ ...e, content: 'other' })).toBe(false);
    expect(verifyEvent({ ...e, tags: [['x', 'cd'.repeat(16)]] })).toBe(false);
    expect(verifyEvent({ ...e, kind: 1 })).toBe(false);
    expect(verifyEvent(null)).toBe(false);
  });
});

describe('room codes', () => {
  it('generates 12 digits and formats them in groups of four', () => {
    for (let i = 0; i < 50; i++) expect(newCode()).toMatch(/^\d{12}$/);
    expect(formatCode('482109375512')).toBe('4821-0937-5512');
  });

  it('takes the digits out of typed or pasted text', () => {
    expect(normaliseCode('4821-0937-5512')).toBe('482109375512');
    expect(normaliseCode('Код: 4821 0937 5512')).toBe('482109375512');
    expect(normaliseCode('4821-0937-551')).toBeNull();
    expect(normaliseCode('4821-0937-55120')).toBeNull();
    expect(normaliseCode('1'.repeat(300))).toBeNull();
  });
});

describe('relay ranking', () => {
  it('is deterministic, starts with extra relays, and a removal moves only that relay', () => {
    const t = 'ab'.repeat(16);
    const r = rankRelays(t, RELAYS, []);
    expect(r).toEqual(rankRelays(t, RELAYS, []));
    expect([...r].sort()).toEqual([...RELAYS].sort());
    const removed = r[1]!;
    expect(rankRelays(t, RELAYS.filter((u) => u !== removed), [])).toEqual(r.filter((u) => u !== removed));
    expect(rankRelays(t, RELAYS, ['wss://own.example'])[0]).toBe('wss://own.example');
    expect(rankRelays('cd'.repeat(16), RELAYS, [])).not.toEqual(r);
  });
});

describe('protocol bodies', () => {
  it('caps the body so the whole event stays under the relay limit', async () => {
    const big = { t: 'intent' as const, from: PID_A, intent: { pid: PID_A, seq: 1, kind: 'g', data: 'x'.repeat(MAX_BODY_BYTES) } };
    expect(encodeMsg(big)).toBeNull();
    const fits = { ...big, intent: { ...big.intent, data: 'x'.repeat(MAX_BODY_BYTES - 400) } };
    const body = encodeMsg(fits)!;
    expect(body.length).toBeLessThanOrEqual(MAX_BODY_BYTES);
    // Sealed, prefixed with the key generation, base64, signed: the event JSON stays under 30 KB.
    const sealed = await seal(randomBytes(32), body, utf8('t'));
    const e = signEvent(roomIdentity(randomBytes(32), 'r'), 'ab'.repeat(16), toB64(new Uint8Array([0, ...sealed])), 1_765_000_000);
    expect(JSON.stringify(e).length).toBeLessThan(MAX_EVENT_BYTES);
  });

  it('parses valid messages and rejects malformed ones', () => {
    const msg = { t: 'phb' as const, from: PID_A, ep: 0, rev: 3, watch: false, seen: 1200 };
    const round = parseMsg(JSON.parse(new TextDecoder().decode(encodeMsg(msg)!)));
    expect(round).toEqual(msg);
    expect(parseMsg({ ...msg, p: 2 })).toBeNull();
    expect(parseMsg({ ...msg, p: 1, from: 'Олег' })).toBeNull();
    expect(parseMsg({ ...msg, p: 1, rev: 1.5 })).toBeNull();
    expect(parseMsg({ p: 1, t: 'nope', from: PID_A })).toBeNull();
    expect(parseMsg({ p: 1, t: 'snap', from: PID_A, ep: 0, rev: 0, hostNow: 1, state: { roomId: 'r' }, view: { succ: [], ages: {}, stable: 0 } })).toBeNull();
    expect(parseMsg({ p: 1, t: 'intent', from: PID_A, intent: { pid: PID_A, seq: 0, kind: 'g', data: null } })).toBeNull();
  });
});
