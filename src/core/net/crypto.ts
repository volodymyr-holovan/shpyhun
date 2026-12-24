/**
 * Cryptography for online play (docs/concepts/07-online.md §3–§4, §6.2):
 * - the room code → PBKDF2 (WebCrypto) → HKDF → room id, join topic, join key;
 * - the random 256-bit room key → HKDF → room and inbox topics, the envelope key;
 * - AES-256-GCM envelopes (WebCrypto) with the topic and sender key as associated data;
 * - the room key wrapped for one player with secp256k1 ECDH → HKDF → AES-GCM (NIP-44 style).
 * SHA-256, HMAC and HKDF are synchronous (@noble/hashes) because signing must be synchronous.
 */
import { sha256 } from '@noble/hashes/sha2.js';
import { hmac } from '@noble/hashes/hmac.js';
import { hkdf } from '@noble/hashes/hkdf.js';
import * as secp from '@noble/secp256k1';

secp.hashes.sha256 = sha256;
secp.hashes.hmacSha256 = (key, msg) => hmac(sha256, key, msg);

export { sha256, hmac, secp };

/**
 * PBKDF2 cost for the join code (§4.1): it only slows scanning relays for join topics. A short code gets
 * more of it, as much as an old phone does not notice; an old 12-digit code keeps what its room used.
 */
const joinIterations = (code: string) => (code.length === 12 ? 100_000 : 300_000);
/**
 * The join salt carries the UTC day (the security review's I5): a precomputed table of all the
 * codes is then good for one day only, and a join topic seen on a relay stops pointing at the room
 * the next day. Devices listen on yesterday's, today's and tomorrow's topics (clock skew, midnight).
 */
const JOIN_SALT = 'shpyhun/join/v2/';

const enc = new TextEncoder();

/** A copy backed by a plain ArrayBuffer (what WebCrypto's types accept). */
export function bytes(x: Uint8Array): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(x.length);
  out.set(x);
  return out;
}

export const utf8 = (s: string): Uint8Array<ArrayBuffer> => bytes(enc.encode(s));

export function toHex(b: Uint8Array): string {
  let s = '';
  for (const x of b) s += x.toString(16).padStart(2, '0');
  return s;
}

export function fromHex(h: string): Uint8Array<ArrayBuffer> {
  if (h.length % 2 !== 0 || !/^[0-9a-f]*$/.test(h)) throw new Error('bad hex');
  const out = new Uint8Array(h.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(h.slice(2 * i, 2 * i + 2), 16);
  return out;
}

export function toB64(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}

export function fromB64(s: string): Uint8Array<ArrayBuffer> | null {
  try {
    const bin = atob(s);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

export function randomBytes(n: number): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(n);
  crypto.getRandomValues(out);
  return out;
}

/** HKDF-SHA256 with a text label. */
export function derive(ikm: Uint8Array, label: string, length = 32): Uint8Array<ArrayBuffer> {
  return bytes(hkdf(sha256, ikm, undefined, enc.encode(`shpyhun/${label}`), length));
}

export interface DayKeys {
  day: string;
  topicJoin: string;
  kJoin: Uint8Array<ArrayBuffer>;
}

/**
 * The room id: fixed for the room's life, binds the admin chain and per-room identities. It never
 * leaves the devices in clear (relays see only pids and topics), so a fast derivation is enough.
 */
export function roomIdOf(code: string): string {
  return toHex(derive(utf8(code), 'room-id/v2', 16));
}

/** The UTC day of a time, as in the join salt. */
export function utcDay(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** The code (in its one spelling, core/logic/room-code.ts) and a UTC day → the day's join topic and the key protecting `hello`/`welcome`. */
export async function dayKeys(code: string, day: string, iterations = joinIterations(code)): Promise<DayKeys> {
  const base = await crypto.subtle.importKey('raw', utf8(code), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: utf8(JOIN_SALT + day), iterations }, base, 256);
  const s = new Uint8Array(bits);
  return { day, topicJoin: toHex(derive(s, 'topic-join', 16)), kJoin: derive(s, 'k-join') };
}

export interface RoomKeys {
  /** Key generation: increases on every kick (rekey). */
  kg: number;
  key: Uint8Array<ArrayBuffer>;
  topicRoom: string;
  topicInbox: string;
  kEnc: Uint8Array<ArrayBuffer>;
}

export function roomKeys(key: Uint8Array, kg: number): RoomKeys {
  return {
    kg,
    key: bytes(key),
    topicRoom: toHex(derive(key, `topic-room/${kg}`, 16)),
    topicInbox: toHex(derive(key, `topic-inbox/${kg}`, 16)),
    kEnc: derive(key, `k-enc/${kg}`),
  };
}

async function aesKey(raw: Uint8Array<ArrayBuffer>, use: KeyUsage): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, [use]);
}

/** AES-256-GCM: iv(12) ‖ ciphertext+tag. */
export async function seal(key: Uint8Array<ArrayBuffer>, plain: Uint8Array<ArrayBuffer>, aad: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const iv = randomBytes(12);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad }, await aesKey(key, 'encrypt'), plain));
  const out = new Uint8Array(12 + ct.length);
  out.set(iv);
  out.set(ct, 12);
  return out;
}

/** Null when the data was tampered with, the key is wrong or the associated data differs. */
export async function open(key: Uint8Array<ArrayBuffer>, data: Uint8Array, aad: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer> | null> {
  if (data.length < 12 + 16) return null;
  try {
    const iv = bytes(data.subarray(0, 12));
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: aad }, await aesKey(key, 'decrypt'), bytes(data.subarray(12)));
    return new Uint8Array(pt);
  } catch {
    return null;
  }
}

/**
 * The key that wraps the room key for one player: ECDH between my secret key and the peer's
 * x-only public key (even y, as in NIP-04/44), HKDF with the room and both parties.
 */
export function wrapKey(mySecret: Uint8Array, peerPid: string, roomId: string, a: string, b: string, purpose: 'welcome' | 'vault' = 'welcome'): Uint8Array<ArrayBuffer> {
  const [x, y] = a < b ? [a, b] : [b, a];
  // The purpose is part of the label (key separation, concept 10 §2.4): a room-key wrap and a
  // game-key wrap between the same two devices never share a key.
  return derive(ecdhX(mySecret, peerPid), `${purpose}/${roomId}/${x}/${y}`);
}

/** ECDH with an x-only public key (lifted to even y): the shared point's x coordinate (the sign of y does not change it). */
export function ecdhX(mySecret: Uint8Array, peerX: string): Uint8Array<ArrayBuffer> {
  return bytes(secp.getSharedSecret(mySecret, fromHex(`02${peerX}`), true).subarray(1, 33));
}

/* ───────────── A synchronous AEAD for the vault ───────────── */

const NONCE = 16;
const TAG = 32;

function u32(n: number): Uint8Array {
  return new Uint8Array([(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff]);
}

function keystream(ke: Uint8Array, nonce: Uint8Array, n: number): Uint8Array {
  const out = new Uint8Array(n);
  for (let i = 0, off = 0; off < n; i++, off += 32) {
    const block = hmac(sha256, ke, concat(nonce, u32(i)));
    out.set(block.subarray(0, Math.min(32, n - off)), off);
  }
  return out;
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0));
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}

function macOf(km: Uint8Array, aad: Uint8Array, nonce: Uint8Array, ct: Uint8Array): Uint8Array {
  return hmac(sha256, km, concat(u32(aad.length), aad, nonce, ct));
}

/**
 * Authenticated encryption that runs synchronously (the vault seals inside the room logic's
 * synchronous steps; WebCrypto's AES-GCM is async only): encrypt-then-MAC with an HMAC-SHA256
 * counter-mode keystream and an HMAC-SHA256 tag over the associated data, the nonce and the
 * ciphertext; separate keys from HKDF. Output: nonce(16) ‖ ciphertext ‖ tag(32).
 */
export function sealSync(key: Uint8Array, plain: Uint8Array, aad: Uint8Array): Uint8Array<ArrayBuffer> {
  const nonce = randomBytes(NONCE);
  const ks = keystream(derive(key, 'aead/enc'), nonce, plain.length);
  const ct = new Uint8Array(plain.length);
  for (let i = 0; i < plain.length; i++) ct[i] = plain[i]! ^ ks[i]!;
  return bytes(concat(nonce, ct, macOf(derive(key, 'aead/mac'), aad, nonce, ct)));
}

/** Null when the data was tampered with, the key is wrong or the associated data differs. */
export function openSync(key: Uint8Array, data: Uint8Array, aad: Uint8Array): Uint8Array<ArrayBuffer> | null {
  if (data.length < NONCE + TAG) return null;
  const nonce = data.subarray(0, NONCE);
  const ct = data.subarray(NONCE, data.length - TAG);
  const tag = data.subarray(data.length - TAG);
  const want = macOf(derive(key, 'aead/mac'), aad, nonce, ct);
  let diff = 0;
  for (let i = 0; i < TAG; i++) diff |= want[i]! ^ tag[i]!;
  if (diff !== 0) return null;
  const ks = keystream(derive(key, 'aead/enc'), nonce, ct.length);
  const out = new Uint8Array(ct.length);
  for (let i = 0; i < ct.length; i++) out[i] = ct[i]! ^ ks[i]!;
  return out;
}
