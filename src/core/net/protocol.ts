/**
 * Message bodies on the wire (docs/concepts/07-online.md §6.2): the room messages of types.ts plus
 * the session's `welcome`, parsed defensively with size caps. Game state stays `unknown` here; the
 * game adapter validates it.
 */
import type { AdminEntry, Intent, Msg, Pid, RoomState, VaultHeader, View } from './types';

export const PROTOCOL = 1;
/** Plaintext cap: with AES-GCM, base64 and the event JSON this stays under MAX_EVENT_BYTES. */
export const MAX_BODY_BYTES = 21_000;
const MAX_MEMBERS = 100;
const MAX_KIND = 64;
/** Vault limits: a box (base64) and one sealed slice, the seats per slices message, a wrapped key. */
export const MAX_BOX_CHARS = 12_000;
export const MAX_SLICE_CHARS = 2_000;
const MAX_SEATS = 32;
const MAX_WRAP_CHARS = 400;
/** One file of the shelf (./shelf.ts), and how many one message may carry or ask for. */
export const MAX_FILE_CHARS = 6_500;
const MAX_FILES = 64;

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

/**
 * A joining device has to wait: for the admin (the room is closed; no `why`), while the host finds out
 * whether the player of that name is away (`seat`), or for a new host (`host`, from a member; §18.2).
 * `full`: there is nothing to wait for, every place is taken. (Apps before 1.10 do not know it and drop it.)
 */
export interface Wait {
  t: 'wait';
  from: Pid;
  to: Pid;
  why?: 'seat' | 'host' | 'full';
}

/** Whoever opens a room asks whether somebody plays under its code already; a host of such a room says so. (Apps before 1.13 drop both.) */
export interface Knock {
  t: 'knock';
  from: Pid;
}
export interface Taken {
  t: 'taken';
  from: Pid;
  to: Pid;
}

export type WireMsg = Msg<unknown> | Welcome | Gone | Wait | Knock | Taken;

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

const isGid = (x: unknown): x is string => typeof x === 'string' && /^[a-z0-9-]{1,32}$/.test(x);
const isNat = (x: unknown): x is number => isInt(x) && x >= 0;
/** Vault counters stay far below 2^53 (a forged huge revision could never be overtaken). */
const isCount = (x: unknown): x is number => isNat(x) && x <= 1e12;
const isSig = (x: unknown): x is string => typeof x === 'string' && /^[0-9a-f]{128}$/.test(x);
const isB64 = (x: unknown, max: number): x is string => typeof x === 'string' && x.length <= max && /^[A-Za-z0-9+/=]*$/.test(x);

export function isVaultHeader(x: unknown): x is VaultHeader {
  return (
    isObj(x) &&
    isGid(x.gid) &&
    isCount(x.gk) &&
    x.gk <= 32 &&
    isPid(x.gpk) &&
    isPid(x.gpk0) &&
    pids(x.holders) &&
    x.holders.length >= 1 &&
    x.holders.length <= MAX_SEATS &&
    isCount(x.vrev) &&
    isCount(x.srev) &&
    isCount(x.picks) &&
    isNat(x.dr) &&
    isB64(x.box, MAX_BOX_CHARS) &&
    isSig(x.sig) &&
    Array.isArray(x.rot) &&
    x.rot.length === x.gk &&
    x.rot.every((r: unknown) => isObj(r) && isCount(r.gk) && isPid(r.gpk) && isSig(r.sig))
  );
}

export function isRoomState(x: unknown): x is RoomState<unknown> {
  if (!isObj(x)) return false;
  if (typeof x.roomId !== 'string' || x.roomId.length > 64 || !isPid(x.creator) || !isPid(x.host)) return false;
  if (!isInt(x.epoch) || !isInt(x.rev) || !isInt(x.kg) || typeof x.open !== 'boolean') return false;
  if (!pids(x.members) || !pids(x.kicked) || !isAdmin(x.admin)) return false;
  if (!(x.lostHost === null || isPid(x.lostHost)) || !isObj(x.acks)) return false;
  // Seats that went on with another device (optional).
  if (x.moved !== undefined && !(isObj(x.moved) && Object.keys(x.moved).length <= MAX_MEMBERS && Object.entries(x.moved).every(([k, v]) => isPid(k) && isPid(v)))) return false;
  // The vault header is optional (older rooms have none) but, when present, must be well formed.
  if (x.vault !== undefined && x.vault !== null && !isVaultHeader(x.vault)) return false;
  const acks = Object.entries(x.acks);
  return acks.length <= MAX_MEMBERS && acks.every(([k, v]) => isPid(k) && isInt(v) && v >= 0) && 'game' in x;
}

/** Printable ASCII: a character is a byte, so the sizes above are what they say. */
export const isFile = (x: unknown): x is string => typeof x === 'string' && x.length > 0 && x.length <= MAX_FILE_CHARS && /^[!-~]*$/.test(x);

function isIntent(x: unknown): x is Intent {
  return isObj(x) && isPid(x.pid) && isInt(x.seq) && x.seq >= 1 && typeof x.kind === 'string' && x.kind.length <= MAX_KIND && 'data' in x && (x.file === undefined || isFile(x.file));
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
      ok = ep && rev && isInt(m.rank) && (m.h === undefined || typeof m.h === 'boolean');
      break;
    case 'vkey':
      ok = isPid(m.to) && isGid(m.gid) && isCount(m.gk) && isPid(m.gpk) && isB64(m.w, MAX_WRAP_CHARS);
      break;
    case 'vack':
      ok = isGid(m.gid) && isCount(m.gk) && isCount(m.vrev);
      break;
    case 'slices':
      ok = isGid(m.gid) && isCount(m.gk) && isPid(m.gpk) && isCount(m.srev) && Array.isArray(m.s) && m.s.length <= MAX_SEATS && m.s.every((x) => isB64(x, MAX_SLICE_CHARS));
      break;
    case 'files':
      ok = Array.isArray(m.f) && m.f.length <= MAX_FILES && m.f.every(isFile);
      break;
    case 'want':
      ok = Array.isArray(m.w) && m.w.length <= MAX_FILES && m.w.every((x) => typeof x === 'string' && x.length <= 32) && (m.any === undefined || typeof m.any === 'boolean');
      break;
    case 'veto':
      ok = ep;
      break;
    case 'handover':
      ok = ep && isPid(m.to);
      break;
    case 'knock':
      ok = true;
      break;
    case 'taken':
    case 'gone':
    case 'ping':
      ok = isPid(m.to);
      break;
    case 'wait':
      ok = isPid(m.to) && (m.why === undefined || m.why === 'seat' || m.why === 'host' || m.why === 'full');
      break;
    case 'bye':
      ok = m.left === undefined || typeof m.left === 'boolean';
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
