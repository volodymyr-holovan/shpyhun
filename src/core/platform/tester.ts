/**
 * The test version (docs/RELEASING.md, «The test version»): a build of the branch `test` that whoever has the
 * testers' code may switch to. One code for everybody, changed with `node scripts/tester-code.mjs`. The app and
 * its repository are public, so the code is a sign on a door and not a lock: nothing secret may stand behind it.
 *
 * The web version goes to a page of its own (`beta/`), the app from GitHub to the releases tagged `test-x.y.z`.
 * An app from a store may not update itself past the store: there the code will open the store's own page for
 * testers, and until one exists there is nothing to enter it into.
 */
import { spelled } from '../logic/room-code';
import { inNativeShell } from './platform';
import { canUpdate, checkForUpdate, currentVersion, forgetOffer, parseVersion } from './update';

/** PBKDF2 of the code, in base64. */
const CODE_HASH = '3Z4JjEjREDUDRsanF8EoRvqrZMIgOm8AfLpOIBm2YV8=';
const SALT = 'shpyhun/testers/v1';
const ROUNDS = 600_000;
export const TESTER_CODE_LENGTH = 10;

const KEY = 'shpyhun.channel';
const PAGE = './beta/';
const onTestPage = (): boolean => !inNativeShell() && location.pathname.endsWith('/beta/');

/** From 50 on the last number belongs to test versions: 1.13.50 is newer than 1.13.0 and older than 1.14.0. */
export const isTestVersion = (version: string): boolean => (parseVersion(version)?.[2] ?? 0) >= 50;
export const inTestVersion = (): boolean => isTestVersion(currentVersion.value);

/** This device was switched to the test version and has not been switched back. */
export function wantsTest(): boolean {
  try {
    return localStorage.getItem(KEY) === 'test';
  } catch {
    return false;
  }
}
export function setWantsTest(on: boolean): void {
  try {
    if (on) localStorage.setItem(KEY, 'test');
    else localStorage.removeItem(KEY);
  } catch {
    /* without storage the switch holds for this visit */
  }
}

/** How this copy of the app gets to the test version; null where it cannot. */
export const testerWay = (): 'page' | 'apk' | null => (!inNativeShell() ? 'page' : canUpdate.value ? 'apk' : null);

/** What stands in the field: known symbols in two groups of five. */
export const showTesterCode = (text: string): string => {
  const s = spelled(text.slice(0, 200)).slice(0, TESTER_CODE_LENGTH);
  return s.length > 5 ? `${s.slice(0, 5)}-${s.slice(5)}` : s;
};

export async function isTesterCode(text: string, hash = CODE_HASH): Promise<boolean> {
  const code = spelled(text.slice(0, 200));
  if (code.length !== TESTER_CODE_LENGTH || !hash) return false;
  const bytes = (s: string) => new TextEncoder().encode(s);
  const key = await crypto.subtle.importKey('raw', bytes(code), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes(SALT), iterations: ROUNDS }, key, 256);
  return btoa(String.fromCharCode(...new Uint8Array(bits))) === hash;
}

/** Is there a test version on the site now? Without a network: is there a copy of it on this device (src/sw.js)? */
async function pageThere(ms: number): Promise<boolean> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), ms);
  try {
    const r = await fetch(`${PAGE}version.json`, { cache: 'no-store', signal: stop.signal });
    return r.ok && typeof ((await r.json()) as { build?: unknown }).build === 'number';
  } catch {
    return typeof caches !== 'undefined' && (await caches.keys()).some((k) => k.startsWith('shpyhun-test-'));
  } finally {
    clearTimeout(timer);
  }
}

/** To the test page, if it is there. `hash`: the room link this page was opened with. */
export async function toTestPage(hash = '', ms = 5_000): Promise<boolean> {
  if (!(await pageThere(ms))) return false;
  // `?v`: a service worker older than the test version then asks the server instead of answering with its own page.
  location.replace(`${PAGE}?v=test${hash}`);
  return true;
}

/**
 * A start in the browser on the page that does not fit the device: a tester's goes to the test version, as
 * long as there is one, and the test page lets in nobody without the code. True: the page is being replaced.
 */
export async function otherPage(hash: string): Promise<boolean> {
  if (inNativeShell() || wantsTest() === onTestPage()) return false;
  if (!onTestPage()) return !inTestVersion() && toTestPage(hash, 1_500);
  location.replace('../' + hash);
  return true;
}

/** Out of the test version. The app stays in it until an ordinary version is newer: Android installs nothing older. */
export function leaveTest(): void {
  setWantsTest(false);
  if (!inNativeShell()) return location.replace(onTestPage() ? '../' : './');
  forgetOffer();
  void checkForUpdate(false);
}
