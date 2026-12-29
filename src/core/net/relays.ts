/**
 * The relays online play uses (docs/research/relay-spike.md) and how a room picks its three:
 * rendezvous hashing, so every device ranks the same way and a list change moves only one slot.
 * An owner-run relay can be added at build time (`VITE_NET_EXTRA_RELAYS`, comma separated); it is
 * always ranked first. The CSP `connect-src` must list every URL here.
 */
import { sha256, toHex, utf8 } from './crypto';

/**
 * Passed the 10-minute probe (100 events/min from one IP, 44 KB events, idle hold), best p95 first.
 * relay.nostr.com and nostr.liberty.fans stopped answering on 29 December 2026 and left the list. Older
 * apps still try them first where they rank high, and then go on to the relays that this list gives.
 */
export const RELAYS: readonly string[] = [
  'wss://nostr.sathoarder.com',
  'wss://soloco.nl',
  'wss://relay.ditto.pub',
  'wss://bucket.coracle.social',
  'wss://relay.fundstr.me',
  'wss://relay.angor.io',
  'wss://nostr.data.haus',
];

/** Relays per room. */
export const ROOM_RELAYS = 3;

const RELAY_URL = /^wss:\/\/[a-z0-9.-]+(:\d+)?(\/[\w./-]*)?$/i;

/** Relays added at build time (`VITE_NET_EXTRA_RELAYS`); `raw` overrides the environment (vite.config.ts). */
export function extraRelays(raw?: string): string[] {
  const env = (import.meta as { env?: Record<string, string | undefined> }).env;
  const list = raw ?? env?.VITE_NET_EXTRA_RELAYS ?? '';
  return list.split(',').map((s) => s.trim()).filter((s) => RELAY_URL.test(s));
}

/** Every relay the app may connect to (for the CSP and the probe). */
export function allRelays(extraRaw?: string): string[] {
  return [...new Set([...extraRelays(extraRaw), ...RELAYS])];
}

/** The CSP `connect-src` value: the app itself and exactly these relays (security review I1). */
export function cspConnectSrc(extraRaw?: string): string {
  return ["'self'", ...allRelays(extraRaw)].join(' ');
}

/** The ranking for a room topic: extra relays first, then by SHA-256(topic ‖ url). */
export function rankRelays(topic: string, urls: readonly string[] = RELAYS, extra: readonly string[] = extraRelays()): string[] {
  const score = (u: string) => toHex(sha256(utf8(`${topic}|${u}`)));
  const ranked = urls.filter((u) => !extra.includes(u)).map((u) => [score(u), u] as const);
  ranked.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  return [...extra, ...ranked.map(([, u]) => u)];
}
