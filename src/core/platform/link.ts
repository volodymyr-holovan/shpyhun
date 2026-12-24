/**
 * Room links: `<address>/#r=A7K3M&g=spy`. Pure and small: the boot path, vite.config.ts and the
 * online screens share it, so it imports nothing but the code's spelling (least of all the lazy net chunk).
 *
 * The code sits in the fragment, which browsers never send to the web host.
 */

import { isRoomCode } from '../logic/room-code';

/** Longer fragments are not looked into. A real one is `#r=` + a room code + `&g=` + a short id. */
const MAX_FRAGMENT = 64;
const GAME_RE = /^[a-z]{1,16}$/;

/** A fragment that meant to be a room link; a part that failed validation is null. */
export interface RoomLink {
  game: string | null;
  code: string | null;
}

/** Null: the fragment is not a room link at all. */
export function parseRoomLink(fragment: string): RoomLink | null {
  if (!/^#[rg]=/.test(fragment)) return null;
  const bad: RoomLink = { game: null, code: null };
  if (fragment.length > MAX_FRAGMENT) return bad;
  const seen = new Map<string, string>();
  for (const part of fragment.slice(1).split('&')) {
    const eq = part.indexOf('=');
    const key = part.slice(0, eq);
    // An unknown or repeated part: not a link this app made.
    if (eq < 1 || (key !== 'r' && key !== 'g') || seen.has(key)) return bad;
    seen.set(key, part.slice(eq + 1));
  }
  const code = (seen.get('r') ?? '').slice(0, 12 + 1).toUpperCase();
  const game = seen.get('g') ?? '';
  return { game: GAME_RE.test(game) ? game : null, code: isRoomCode(code) ? code : null };
}

/** The link to a room, or null without an address or with a malformed part. */
export function roomLink(address: string | null, game: string, code: string): string | null {
  return address && GAME_RE.test(game) && isRoomCode(code) ? `${address}#r=${code}&g=${game}` : null;
}

const APP_ID = 'com.volodymyrholovan.shpyhun';
const APP_PAGE = 'https://github.com/volodymyr-holovan/shpyhun/releases/latest';

/**
 * The same room in the installed Android app, for a tap in a browser: Chrome, Firefox and Samsung's
 * browser hand an intent: address over; where the app is missing they open the page it is downloaded from.
 */
export function appIntent(game: string, code: string): string {
  return `intent://join/#r=${code}&g=${game}#Intent;scheme=shpyhun;package=${APP_ID};S.browser_fallback_url=${encodeURIComponent(APP_PAGE)};end`;
}

/** What the phone handed to the installed app: the web address of a room, or shpyhun://join/#…; null: neither. */
export function parseAppLink(url: string, address: string | null): RoomLink | null {
  if (url.length > 400) return null;
  const at = url.indexOf('#');
  if (at < 0) return null;
  const page = url.slice(0, at);
  if (!/^shpyhun:\/\/join\/?$/.test(page) && (!address || cleanAddress(page) !== address)) return null;
  return parseRoomLink(url.slice(at));
}

/**
 * A web address fit for sharing: https (http only on localhost), no credentials, query or fragment,
 * ending with a slash. Null when unset or malformed.
 */
export function cleanAddress(raw: string | undefined): string | null {
  const s = raw?.trim();
  if (!s || s.length > 200) return null;
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    return null;
  }
  const local = u.protocol === 'http:' && /^(localhost|127\.0\.0\.1|[a-z0-9-]+\.localhost)$/.test(u.hostname);
  if ((u.protocol !== 'https:' && !local) || u.username || u.password || u.search || u.hash) return null;
  return u.origin + u.pathname.replace(/\/?(index\.html)?$/, '/');
}
