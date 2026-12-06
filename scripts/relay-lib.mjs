/**
 * Shared helpers for the relay probe and the relay spike (docs/concepts/07-online.md §2.4, §14).
 * Node 22: built-in WebSocket, fetch and WebCrypto; Schnorr signatures from @noble/secp256k1.
 * The content of every event is random bytes of the size the real protocol would send
 * (the game encrypts with AES-GCM, so random bytes are a faithful stand-in).
 */
import { schnorr } from '@noble/secp256k1';
import { randomBytes, createHash } from 'node:crypto';

/** The ephemeral kind proposed for the game (§6.2). */
export const KIND = 25913;

/** Candidate public relays: Trystero's default list plus well-known general relays. */
export const CANDIDATES = [
  'wss://relay.damus.io',
  'wss://nos.lol',
  'wss://relay.primal.net',
  'wss://relay.nostr.net',
  'wss://relay.snort.social',
  'wss://nostr.mom',
  'wss://offchain.pub',
  'wss://relay.nostr.band',
  'wss://nostr-pub.wellorder.net',
  'wss://relay.ditto.pub',
  'wss://nostr.oxtr.dev',
  'wss://nostr.bitcoiner.social',
  'wss://relay.nostr.bg',
  'wss://nostr.data.haus',
  'wss://yabu.me',
  'wss://relay.angor.io',
  'wss://nostr.azzamo.net',
  'wss://relay.nostrhub.fr',
  'wss://soloco.nl',
  'wss://nostr.einundzwanzig.space',
  'wss://relay.wavlake.com',
  'wss://bucket.coracle.social',
  'wss://relay.nostr.com',
  'wss://nostr.sathoarder.com',
  'wss://relay.fundstr.me',
  'wss://relay.mostro.network',
  'wss://nostr.liberty.fans',
  'wss://relay.minibolt.info',
];

export const hex = (b) => Buffer.from(b).toString('hex');
export const randHex = (n) => randomBytes(n).toString('hex');
export const randB64 = (n) => randomBytes(n).toString('base64');

export function keypair() {
  const secretKey = randomBytes(32);
  return { secretKey, pubkey: hex(schnorr.getPublicKey(secretKey)) };
}

/** NIP-01 event: id = sha256 of the canonical array, BIP-340 signature. */
export async function makeEvent(kp, topic, content, kind = KIND) {
  const created_at = Math.floor(Date.now() / 1000);
  const tags = [['x', topic]];
  const ser = JSON.stringify([0, kp.pubkey, created_at, kind, tags, content]);
  const id = createHash('sha256').update(ser).digest();
  const sig = await schnorr.signAsync(id, kp.secretKey);
  return { id: hex(id), pubkey: kp.pubkey, created_at, kind, tags, content, sig: hex(sig) };
}

/** NIP-11 relay information document (limitation fields). */
export async function nip11(url, timeoutMs = 6000) {
  const http = url.replace(/^wss:/, 'https:').replace(/^ws:/, 'http:');
  try {
    const res = await fetch(http, { headers: { Accept: 'application/nostr+json' }, signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) return { error: `HTTP ${res.status}` };
    const doc = await res.json();
    return { name: doc.name, software: doc.software, version: doc.version, limitation: doc.limitation ?? null, nips: doc.supported_nips ?? null };
  } catch (e) {
    return { error: String(e?.message ?? e) };
  }
}

/**
 * One relay connection with NIP-01 framing. Tracks OKs, notices, closes and incoming events.
 * onEvent(event, subId) is called for every EVENT message.
 */
export class RelayConn {
  constructor(url, { onEvent, label = '' } = {}) {
    this.url = url;
    this.label = label;
    this.onEvent = onEvent ?? (() => {});
    this.pendingOk = new Map();
    this.notices = [];
    this.closedSubs = [];
    this.okFalse = [];
    this.disconnects = 0;
    this.open = false;
    this.subs = new Map();
    this.wantOpen = true;
  }

  connect(timeoutMs = 8000) {
    const t0 = performance.now();
    return new Promise((resolve) => {
      let done = false;
      const finish = (ok, err) => {
        if (done) return;
        done = true;
        resolve({ ok, ms: Math.round(performance.now() - t0), err });
      };
      let ws;
      try {
        ws = new WebSocket(this.url);
      } catch (e) {
        finish(false, String(e?.message ?? e));
        if (this.wantOpen && this.autoReconnect) setTimeout(() => { if (this.wantOpen) void this.connect(); }, 1000 + Math.random() * 2000);
        return;
      }
      this.ws = ws;
      const timer = setTimeout(() => {
        finish(false, 'timeout');
        try { ws.close(); } catch { /* ignore */ }
      }, timeoutMs);
      ws.onopen = () => {
        clearTimeout(timer);
        this.open = true;
        for (const [id, filter] of this.subs) this.sendRaw(['REQ', id, filter]);
        finish(true);
      };
      ws.onerror = (e) => {
        clearTimeout(timer);
        finish(false, String(e?.message ?? 'error'));
      };
      ws.onclose = () => {
        clearTimeout(timer);
        if (this.open) this.disconnects++;
        this.open = false;
        for (const [, p] of this.pendingOk) p({ ok: false, msg: 'closed' });
        this.pendingOk.clear();
        finish(false, 'closed');
        if (this.wantOpen && this.autoReconnect) setTimeout(() => { if (this.wantOpen) void this.connect(); }, 1000 + Math.random() * 2000);
      };
      ws.onmessage = (m) => this.handle(m.data);
    });
  }

  handle(data) {
    let msg;
    try {
      msg = JSON.parse(typeof data === 'string' ? data : Buffer.from(data).toString('utf8'));
    } catch {
      return;
    }
    if (!Array.isArray(msg)) return;
    const [type] = msg;
    if (type === 'EVENT') this.onEvent(msg[2], msg[1]);
    else if (type === 'OK') {
      const p = this.pendingOk.get(msg[1]);
      if (!msg[2]) this.okFalse.push(String(msg[3] ?? ''));
      if (p) {
        this.pendingOk.delete(msg[1]);
        p({ ok: !!msg[2], msg: String(msg[3] ?? '') });
      }
    } else if (type === 'NOTICE') this.notices.push(String(msg[1] ?? ''));
    else if (type === 'CLOSED') this.closedSubs.push(String(msg[2] ?? ''));
  }

  sendRaw(arr) {
    if (!this.open) return false;
    try {
      this.ws.send(JSON.stringify(arr));
      return true;
    } catch {
      return false;
    }
  }

  subscribe(id, filter) {
    this.subs.set(id, filter);
    this.sendRaw(['REQ', id, filter]);
  }

  /** Publish and wait for OK (or timeout). */
  publish(event, timeoutMs = 8000) {
    return new Promise((resolve) => {
      if (!this.sendRaw(['EVENT', event])) {
        resolve({ ok: false, msg: 'not-open' });
        return;
      }
      const timer = setTimeout(() => {
        this.pendingOk.delete(event.id);
        resolve({ ok: false, msg: 'ok-timeout' });
      }, timeoutMs);
      this.pendingOk.set(event.id, (r) => {
        clearTimeout(timer);
        resolve(r);
      });
    });
  }

  close() {
    this.wantOpen = false;
    try { this.ws?.close(); } catch { /* ignore */ }
  }
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function percentile(values, p) {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  return Math.round(s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))]);
}

/** Is an OK/NOTICE/CLOSED message a rate-limit signal? */
export const isRateLimit = (m) => /rate.?limit|too (many|fast)|slow down|throttl/i.test(m);
