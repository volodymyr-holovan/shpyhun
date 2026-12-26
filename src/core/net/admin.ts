/**
 * Admin rights as a signed chain (docs/concepts/07-online.md §5.2–§5.4).
 * Entry 0 names the creator and is signed by the creator; entry n is signed by the admin named
 * in entry n−1. Every device verifies the chain, so a host can never assign admin rights.
 */
import type { AdminEntry, Pid, RoomState, Signer, Verifier, View } from './types';
import type { Timing } from './timing';

/**
 * The signed text of one chain entry. The fixed domain tag keeps these signatures from ever being
 * valid for anything else signed with the same key (Nostr event ids hash a JSON array, not text).
 */
export const ADMIN_DOMAIN = 'shpyhun/admin/v1';

export function adminMessage(roomId: string, n: number, to: Pid): string {
  return `${ADMIN_DOMAIN}|${roomId}|${n}|${to}`;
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

/** The device in the admin's seat now: the chain head, or the one its player came back with (§18.2). */
export function adminSeat<G>(room: RoomState<G>): Pid {
  const head = chainHead(room.admin);
  let p = head;
  // A chain of moves is short, and never a circle; the bound is for a forged one.
  for (let i = 0; i < 16; i++) {
    const next = room.moved?.[p];
    if (next === undefined) break;
    p = next;
  }
  return p !== head && room.members.includes(p) && !room.kicked.includes(p) ? p : head;
}

/**
 * The acting admin (§5.3–§5.4): while the admin is unheard for `actingAdmin` ms, or at once when the
 * admin was the host lost at the last takeover, the first member in the host's succession (online
 * members, admin first, then join order; the host itself is not in it).
 *
 * Honest limit: it is computed from the host's view, which the host reports. A dishonest host can
 * claim the admin is away and so choose who acts for them; it still cannot extend the signed chain,
 * and an acting admin cannot transfer admin rights. The friendly trust model (owner's rule 4) accepts
 * this; every device computes the same result from the same snapshot.
 */
export function actingAdmin<G>(room: RoomState<G>, view: View | null, t: Timing): Pid | null {
  const head = chainHead(room.admin);
  if (head === room.host || !view) return null;
  // The admin came back with another device (§18.2): the chain cannot name its key, so it acts.
  const heir = adminSeat(room);
  if (heir !== head) {
    const age = heir === room.host ? 0 : view.ages[heir];
    if (age === undefined || age < t.actingAdmin) return heir;
    return view.succ.find((p) => p !== heir && !room.kicked.includes(p)) ?? null;
  }
  const headAge = view.ages[head];
  // A missing age means unknown, not away.
  const lost = room.lostHost === head || (headAge !== undefined && headAge >= t.actingAdmin);
  if (!lost) return null;
  return view.succ.find((p) => p !== head && !room.kicked.includes(p)) ?? null;
}

/** May `pid` use admin rights now? Transfers need the chain head itself. */
export function isAdmin<G>(room: RoomState<G>, view: View | null, pid: Pid, t: Timing): boolean {
  return chainHead(room.admin) === pid || actingAdmin(room, view, t) === pid;
}
