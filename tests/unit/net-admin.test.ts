/** The signed admin chain and the acting admin (src/core/net/admin.ts, docs/concepts/07-online.md §5). */
import { describe, expect, it } from 'vitest';
import { actingAdmin, chainExtends, genesis, transferEntry, verifyChain } from '../../src/core/net/admin';
import { FakeKeys } from '../../src/core/net/sim';
import { NET_TIMING } from '../../src/core/net/timing';
import type { RoomState, View } from '../../src/core/net/types';

const keys = new FakeKeys();
const sign = { a: keys.signer('a'), b: keys.signer('b'), c: keys.signer('c') };

describe('admin chain', () => {
  const g = genesis('r', 'a', sign.a);
  const e1 = transferEntry('r', [g], 'b', sign.a);
  const e2 = transferEntry('r', [g, e1], 'c', sign.b);

  it('verifies a genesis and a sequence of transfers', () => {
    expect(verifyChain([g], 'r', 'a', keys)).toBe(true);
    expect(verifyChain([g, e1, e2], 'r', 'a', keys)).toBe(true);
  });

  it('rejects a transfer not signed by the current admin, a wrong creator, another room, a gap', () => {
    expect(verifyChain([g, transferEntry('r', [g], 'c', sign.b)], 'r', 'a', keys)).toBe(false);
    expect(verifyChain([g], 'r', 'b', keys)).toBe(false);
    expect(verifyChain([g, e1], 'other', 'a', keys)).toBe(false);
    expect(verifyChain([g, { ...e2, n: 1 }], 'r', 'a', keys)).toBe(false);
    expect(verifyChain([], 'r', 'a', keys)).toBe(false);
  });

  it('only accepts chains that keep every known entry', () => {
    expect(chainExtends([g, e1], [g, e1, e2])).toBe(true);
    expect(chainExtends([g, e1], [g])).toBe(false);
    expect(chainExtends([g, e1], [g, transferEntry('r', [g], 'c', sign.a)])).toBe(false);
  });
});

describe('acting admin', () => {
  const base: RoomState<null> = {
    roomId: 'r', creator: 'a', epoch: 0, rev: 0, host: 'h', members: ['a', 'h', 'b', 'c'], kicked: [], open: false,
    kg: 0, admin: [genesis('r', 'a', sign.a)], acks: {}, lostHost: null, game: null,
  };
  /** The host's view: succession = online members except the host, admin first, then join order. */
  const view = (ages: Record<string, number>): View => ({
    succ: ['a', 'b', 'c'].filter((p) => ages[p]! < NET_TIMING.online),
    ages,
    stable: 0,
  });

  it('is nobody while the admin is heard', () => {
    expect(actingAdmin(base, view({ a: 1000, h: 0, b: 0, c: 0 }), NET_TIMING)).toBeNull();
  });

  it('is the first member of the succession once the admin is away for 2 minutes', () => {
    expect(actingAdmin(base, view({ a: 130_000, h: 0, b: 0, c: 0 }), NET_TIMING)).toBe('b');
    expect(actingAdmin(base, view({ a: 130_000, h: 0, b: 90_000, c: 0 }), NET_TIMING)).toBe('c');
    expect(actingAdmin(base, view({ a: 130_000, h: 0, b: 90_000, c: 90_000 }), NET_TIMING)).toBeNull();
  });

  it('starts at once when the admin was the lost host', () => {
    expect(actingAdmin({ ...base, lostHost: 'a' }, view({ a: 95_000, h: 0, b: 0, c: 0 }), NET_TIMING)).toBe('b');
  });

  it('treats a missing age as unknown, not away', () => {
    expect(actingAdmin(base, { succ: ['b', 'c'], ages: { h: 0, b: 0, c: 0 }, stable: 0 }, NET_TIMING)).toBeNull();
  });

  it('never applies when the admin is the host', () => {
    expect(actingAdmin({ ...base, host: 'a' }, view({ a: 0, h: 0, b: 0, c: 0 }), NET_TIMING)).toBeNull();
  });
});
