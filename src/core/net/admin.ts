/**
 * Admin rights as a signed chain (docs/concepts/07-online.md §5.2–§5.4).
 * Entry 0 names the creator and is signed by the creator; entry n is signed by the admin named
 * in entry n−1. Every device verifies the chain, so a host can never assign admin rights.
 */
import type { AdminEntry, Pid, RoomState, Signer, Verifier, View } from './types';
import type { Timing } from './timing';

export function adminMessage(roomId: string, n: number, to: Pid): string {
  return `shpyhun/admin/v1|${roomId}|${n}|${to}`;
}

export function genesis(roomId: string, creator: Pid, signer: Signer): AdminEntry {
  return { n: 0, to: creator, sig: signer.sign(adminMessage(roomId, 0, creator)) };
}

/** The entry with which the current admin hands the rights to `to`. */
export function transferEntry(roomId: string, chain: readonly AdminEntry[], to: Pid, signer: Signer): AdminEntry {
  const n = chain.length;
  return { n, to, sig: signer.sign(adminMessage(roomId, n, to)) };
}

export function verifyChain(chain: readonly AdminEntry[], roomId: string, creator: Pid, v: Verifier): boolean {
  if (chain.length === 0 || chain.length > 1000) return false;
  for (let i = 0; i < chain.length; i++) {
    const e = chain[i]!;
    if (e.n !== i || typeof e.to !== 'string' || typeof e.sig !== 'string') return false;
    const signer = i === 0 ? creator : chain[i - 1]!.to;
    if (i === 0 && e.to !== creator) return false;
    if (!v.verify(signer, adminMessage(roomId, i, e.to), e.sig)) return false;
  }
  return true;
}

/** `next` keeps every entry of `known` unchanged (it may add more). */
export function chainExtends(known: readonly AdminEntry[], next: readonly AdminEntry[]): boolean {
  if (next.length < known.length) return false;
  return known.every((e, i) => next[i]!.n === e.n && next[i]!.to === e.to && next[i]!.sig === e.sig);
}

export function chainHead(chain: readonly AdminEntry[]): Pid {
  return chain[chain.length - 1]!.to;
}

/**
 * The acting admin: a pure function of replicated state and the host's view, so every device
 * computes the same one. It exists while the admin is unheard for `actingAdmin` ms, or at once
 * when the admin was the host lost at the last takeover. It is the first online member in join
 * order other than the admin.
 */
export function actingAdmin<G>(room: RoomState<G>, view: View | null, t: Timing): Pid | null {
  const head = chainHead(room.admin);
  const age = (p: Pid) => (p === room.host ? 0 : view?.ages[p]);
  const headAge = age(head);
  const lost = room.lostHost === head || headAge === undefined || headAge >= t.actingAdmin;
  if (!lost || head === room.host) return null;
  for (const p of room.members) {
    if (p === head || room.kicked.includes(p)) continue;
    const a = age(p);
    if (a !== undefined && a < t.online) return p;
  }
  return null;
}

/** May `pid` use admin rights now? Transfers need the chain head itself. */
export function isAdmin<G>(room: RoomState<G>, view: View | null, pid: Pid, t: Timing): boolean {
  return chainHead(room.admin) === pid || actingAdmin(room, view, t) === pid;
}
