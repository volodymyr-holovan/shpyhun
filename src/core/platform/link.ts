/**
 * Room links: `<address>/#r=482109375512&g=spy`. Pure and small: the boot path, vite.config.ts and
 * the online screens share it, so it imports nothing (least of all the lazy net chunk).
 *
 * The code sits in the fragment, which browsers never send to the web host.
 */

/** Longer fragments are not looked into. A real one is `#r=` + 12 digits + `&g=` + a short id. */
const MAX_FRAGMENT = 64;
const CODE_RE = /^[0-9]{12}$/; // not \d with the u flag or a locale: ASCII digits only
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
  const code = seen.get('r') ?? '';
  const game = seen.get('g') ?? '';
  return { game: GAME_RE.test(game) ? game : null, code: CODE_RE.test(code) ? code : null };
}

/** The link to a room, or null without an address or with a malformed part. */
export function roomLink(address: string | null, game: string, code: string): string | null {
  return address && GAME_RE.test(game) && CODE_RE.test(code) ? `${address}#r=${code}&g=${game}` : null;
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
