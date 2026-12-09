/**
 * Message bodies on the wire (docs/concepts/07-online.md §6.2): the room messages of types.ts plus
 * the session's `welcome`, parsed defensively with size caps. Game state stays `unknown` here; the
 * game adapter validates it.
 */
import type { AdminEntry, Intent, Msg, Pid, RoomState, View } from './types';

export const PROTOCOL = 1;
/** Plaintext cap: with AES-GCM, base64 and the event JSON this stays under MAX_EVENT_BYTES. */
export const MAX_BODY_BYTES = 21_000;
const MAX_MEMBERS = 100;
const MAX_KIND = 64;

/** The room key, wrapped for one player (join topic). */
export interface Welcome {
  t: 'welcome';
  from: Pid;
  to: Pid;
  kg: number;
  key: string;
}

/** The host tells a removed device that it was removed (it can no longer read the room). */
export interface Gone {
  t: 'gone';
  from: Pid;
  to: Pid;
}

/** The host tells a joining device that the room is closed and the admin has to let it in. */
export interface Wait {
  t: 'wait';
  from: Pid;
  to: Pid;
}

export type WireMsg = Msg<unknown> | Welcome | Gone | Wait;

const isPid = (x: unknown): x is Pid => typeof x === 'string' && /^[0-9a-f]{64}$/.test(x);
const isInt = (x: unknown): x is number => Number.isSafeInteger(x);
const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const pids = (x: unknown): x is Pid[] => Array.isArray(x) && x.length <= MAX_MEMBERS && x.every(isPid);

function isView(x: unknown): x is View {
  if (!isObj(x) || !pids(x.succ) || !isNum(x.stable) || !isObj(x.ages)) return false;
  const ages = Object.entries(x.ages);
  return ages.length <= MAX_MEMBERS && ages.every(([k, v]) => isPid(k) && isNum(v));
}

function isAdmin(x: unknown): x is AdminEntry[] {
  return Array.isArray(x) && x.length >= 1 && x.length <= 1000 && x.every((e) => isObj(e) && isInt(e.n) && isPid(e.to) && typeof e.sig === 'string' && e.sig.length <= 256);
}

export function isRoomState(x: unknown): x is RoomState<unknown> {
  if (!isObj(x)) return false;
  if (typeof x.roomId !== 'string' || x.roomId.length > 64 || !isPid(x.creator) || !isPid(x.host)) return false;
  if (!isInt(x.epoch) || !isInt(x.rev) || !isInt(x.kg) || typeof x.open !== 'boolean') return false;
  if (!pids(x.members) || !pids(x.kicked) || !isAdmin(x.admin)) return false;
  if (!(x.lostHost === null || isPid(x.lostHost)) || !isObj(x.acks)) return false;
  const acks = Object.entries(x.acks);
  return acks.length <= MAX_MEMBERS && acks.every(([k, v]) => isPid(k) && isInt(v) && v >= 0) && 'game' in x;
}

function isIntent(x: unknown): x is Intent {
  return isObj(x) && isPid(x.pid) && isInt(x.seq) && x.seq >= 1 && typeof x.kind === 'string' && x.kind.length <= MAX_KIND && 'data' in x;
}

/** A validated message, or null. `p` (the protocol version) must match. */
export function parseMsg(raw: unknown): WireMsg | null {
  if (!isObj(raw) || raw.p !== PROTOCOL || !isPid(raw.from) || typeof raw.t !== 'string') return null;
  const m = raw;
  const ep = isInt(m.ep);
  const rev = isInt(m.rev);
  let ok = false;
  switch (m.t) {
    case 'hello':
      ok = ep && rev && (m.known === undefined || typeof m.known === 'boolean') && (m.n === undefined || (typeof m.n === 'string' && m.n.length <= 64));
      break;
    case 'need':
      ok = ep && rev;
      break;
    case 'snap':
      ok = ep && rev && isNum(m.hostNow) && isRoomState(m.state) && isView(m.view);
      break;
    case 'hb':
      ok = ep && rev && isNum(m.hostNow) && isView(m.view);
      break;
    case 'phb':
      ok = ep && rev && typeof m.watch === 'boolean' && isNum(m.seen);
      break;
    case 'intent':
      ok = isIntent(m.intent);
      break;
    case 'claim':
      ok = ep && rev && isInt(m.rank);
      break;
    case 'veto':
      ok = ep;
      break;
    case 'handover':
      ok = ep && isPid(m.to);
      break;
    case 'gone':
    case 'wait':
      ok = isPid(m.to);
      break;
    case 'welcome':
      ok = isPid(m.to) && isInt(m.kg) && m.kg >= 0 && typeof m.key === 'string' && m.key.length <= 200;
      break;
  }
  if (!ok) return null;
  const { p: _p, ...msg } = m;
  return msg as unknown as WireMsg;
}

/** The size of a message on the wire before encryption (UTF-8 bytes), to check against MAX_BODY_BYTES. */
export function bodySize(msg: WireMsg): number {
  return new TextEncoder().encode(JSON.stringify({ p: PROTOCOL, ...msg })).length;
}

/** Serialise with the protocol version; null when it exceeds the cap (the session reports it: never silent). */
export function encodeMsg(msg: WireMsg): Uint8Array<ArrayBuffer> | null {
  const text = JSON.stringify({ p: PROTOCOL, ...msg });
  const out = new TextEncoder().encode(text);
  if (out.length > MAX_BODY_BYTES) return null;
  const copy = new Uint8Array(out.length);
  copy.set(out);
  return copy;
}
