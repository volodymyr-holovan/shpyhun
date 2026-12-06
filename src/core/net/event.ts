/**
 * Nostr events (NIP-01) for online play: one ephemeral kind, one `x` tag with the topic, the
 * encrypted envelope as content, a BIP-340 signature by the per-room key.
 */
import { fromHex, secp, sha256, toHex, utf8 } from './crypto';
import type { Identity } from './identity';

/** Ephemeral (20000–29999): relays forward and do not store it. Not in the NIPs kinds table. */
export const KIND = 25913;
/** Whole-event cap: relay.primal.net rejects ephemeral events over 32 768 bytes. */
export const MAX_EVENT_BYTES = 30_000;

export interface NostrEvent {
  id: string;
  pubkey: string;
  created_at: number;
  kind: number;
  tags: string[][];
  content: string;
  sig: string;
}

const HEX64 = /^[0-9a-f]{64}$/;
const HEX128 = /^[0-9a-f]{128}$/;

function eventId(pubkey: string, createdAt: number, kind: number, tags: string[][], content: string): Uint8Array {
  return sha256(utf8(JSON.stringify([0, pubkey, createdAt, kind, tags, content])));
}

export function signEvent(id: Identity, topic: string, content: string, createdAt: number): NostrEvent {
  const tags = [['x', topic]];
  const hash = eventId(id.pid, createdAt, KIND, tags, content);
  return { id: toHex(hash), pubkey: id.pid, created_at: createdAt, kind: KIND, tags, content, sig: toHex(secp.schnorr.sign(hash, id.secret)) };
}

/** The topic of one of our events, or null when the shape is wrong. */
export function topicOf(x: unknown): string | null {
  if (!x || typeof x !== 'object') return null;
  const e = x as Partial<NostrEvent>;
  if (e.kind !== KIND || !Array.isArray(e.tags) || e.tags.length !== 1) return null;
  const t = e.tags[0];
  return Array.isArray(t) && t.length === 2 && t[0] === 'x' && typeof t[1] === 'string' && /^[0-9a-f]{32}$/.test(t[1]) ? t[1] : null;
}

/** Shape, id and signature. */
export function verifyEvent(x: unknown): x is NostrEvent {
  if (!x || typeof x !== 'object') return false;
  const e = x as Partial<NostrEvent>;
  if (typeof e.id !== 'string' || !HEX64.test(e.id) || typeof e.pubkey !== 'string' || !HEX64.test(e.pubkey)) return false;
  if (typeof e.sig !== 'string' || !HEX128.test(e.sig) || typeof e.content !== 'string' || e.content.length > MAX_EVENT_BYTES) return false;
  if (!Number.isSafeInteger(e.created_at) || topicOf(e) === null) return false;
  const hash = eventId(e.pubkey, e.created_at!, e.kind!, e.tags!, e.content);
  if (toHex(hash) !== e.id) return false;
  try {
    return secp.schnorr.verify(fromHex(e.sig), hash, fromHex(e.pubkey));
  } catch {
    return false;
  }
}
