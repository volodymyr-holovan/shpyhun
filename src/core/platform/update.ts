/**
 * App updates from GitHub releases (Android app only). The native side does the network
 * and the install (src/native.ts → UpdaterPlugin.java); this file holds the state machine
 * the screens render, the version maths and the "how often to ask GitHub" policy.
 */
import { signal } from '@preact/signals';
import { t } from '../i18n';

export interface Release {
  version: string;
  url: string;
  size: number;
  notes: string;
}

export interface UpdaterBackend {
  current(): Promise<string>;
  /** Latest published release, or null when there is none. Throws when offline. `test`: test versions too. */
  latest(test?: boolean): Promise<Release | null>;
  download(url: string, onProgress: (loaded: number, total: number) => void): Promise<boolean>;
  /** `ask`: open the "allow installs" settings page when the permission is missing. */
  install(ask: boolean): Promise<'installing' | 'permission' | 'invalid' | 'missing'>;
  cleanup(): Promise<void>;
}

export type UpdateState =
  | { kind: 'idle' }
  | { kind: 'checking' }
  | { kind: 'latest' }
  | { kind: 'offline' }
  | { kind: 'available'; release: Release }
  | { kind: 'downloading'; release: Release; loaded: number; total: number }
  | { kind: 'permission'; release: Release }
  | { kind: 'ready'; release: Release }
  | { kind: 'error'; release: Release; messageKey: 'core.update.downloadFailed' | 'core.update.invalidFile' };

export const appUpdate = signal<UpdateState>({ kind: 'idle' });
/** True inside the Android app (an updater is installed). */
export const canUpdate = signal(false);
export const currentVersion = signal<string>(typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '');

/** "v1.2.3" / "1.2.3" → [1, 2, 3]; anything else → null. */
export function parseVersion(v: string): [number, number, number] | null {
  const m = /^v?(\d{1,4})\.(\d{1,4})\.(\d{1,4})$/.exec(v.trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

export function isNewer(candidate: string, current: string): boolean {
  const a = parseVersion(candidate);
  const b = parseVersion(current);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) {
    if (a[i]! !== b[i]!) return a[i]! > b[i]!;
  }
  return false;
}

/**
 * How often to ask GitHub by itself: at every start (not twice within ten minutes), and once an hour when
 * the app is brought back or the network is. A question that got no answer is asked again soon, and
 * at the next occasion.
 */
const START_GAP_MS = 10 * 60_000;
const RETURN_GAP_MS = 60 * 60_000;
const RETRY_MS = [20_000, 2 * 60_000, 10 * 60_000];
const KEY = 'shpyhun.update';

interface Cached {
  at: number;
  release: Release | null;
}

function readCache(): Cached | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const c = JSON.parse(raw) as Cached;
    return typeof c?.at === 'number' ? c : null;
  } catch {
    return null;
  }
}

function writeCache(c: Cached): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(c));
  } catch {
    /* the next launch simply checks again */
  }
}

/** The device was switched to the test version (./tester.ts). */
function testing(): boolean {
  try {
    return localStorage.getItem('shpyhun.channel') === 'test';
  } catch {
    return false;
  }
}

let backend: UpdaterBackend | null = null;

function offer(release: Release | null): boolean {
  if (release && isNewer(release.version, currentVersion.value) && release.url) {
    appUpdate.value = { kind: 'available', release };
    return true;
  }
  return false;
}

let retryTimer: ReturnType<typeof setTimeout> | null = null;
let failures = 0;

/** Ask unless a recent answer is known. Quiet: it only ever adds the menu's notice. */
async function autoCheck(gap: number, now = Date.now()): Promise<void> {
  const cached = readCache();
  if (cached && now >= cached.at && now - cached.at < gap) return;
  if (retryTimer) clearTimeout(retryTimer);
  retryTimer = null;
  if (await checkForUpdate(false)) {
    failures = 0;
    return;
  }
  const wait = RETRY_MS[failures++];
  if (wait !== undefined) retryTimer = setTimeout(() => void autoCheck(START_GAP_MS), wait);
}

/** The network is back, or the app is: an occasion to ask. */
function onOccasion(): void {
  failures = 0;
  void autoCheck(RETURN_GAP_MS);
}

/** Called once by the native shell. Shows a known update at once, then asks GitHub. */
export async function installUpdater(b: UpdaterBackend, now = Date.now()): Promise<void> {
  backend = b;
  canUpdate.value = true;
  try {
    currentVersion.value = await b.current();
  } catch {
    /* keep the build-time version */
  }
  const cached = readCache();
  if (!offer(cached?.release ?? null)) void b.cleanup().catch(() => {}); // a finished update leaves its APK behind
  if (typeof window !== 'undefined') window.addEventListener('online', onOccasion);
  void autoCheck(START_GAP_MS, now);
}

/** Ask GitHub now. `manual` reports "up to date" / "offline" to the settings screen. False: no answer. */
export async function checkForUpdate(manual = true): Promise<boolean> {
  if (!backend) return true;
  const k = appUpdate.value.kind;
  if (k === 'checking' || k === 'downloading' || k === 'permission' || k === 'ready') return true;
  if (manual) appUpdate.value = { kind: 'checking' };
  const mark = appUpdate.value;
  let release: Release | null;
  try {
    release = await backend.latest(testing());
  } catch {
    if (appUpdate.value === mark && manual) appUpdate.value = { kind: 'offline' };
    return false;
  }
  writeCache({ at: Date.now(), release });
  // The user may have started a download meanwhile: never overwrite what they are doing.
  if (appUpdate.value !== mark) return true;
  if (offer(release)) return true;
  if (manual) appUpdate.value = { kind: 'latest' };
  // A quiet check takes back only an offer: the answer to a tap in Settings stays as it is.
  else if (mark.kind === 'available') appUpdate.value = { kind: 'idle' };
  return true;
}

/** The device went to other releases or back (./tester.ts): what was offered from the former ones is no longer offered. */
export function forgetOffer(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* nothing was kept */
  }
  if (appUpdate.value.kind === 'downloading') return;
  appUpdate.value = { kind: 'idle' };
}

/** Download (if needed) and hand the APK to the system installer. */
export async function startUpdate(): Promise<void> {
  const st = appUpdate.value;
  if (!backend) return;
  if (st.kind === 'permission' || st.kind === 'ready') {
    await install(st.release, true);
    return;
  }
  if (st.kind !== 'available' && st.kind !== 'error') return;
  const release = st.release;
  appUpdate.value = { kind: 'downloading', release, loaded: 0, total: release.size };
  let ok = false;
  try {
    ok = await backend.download(release.url, (loaded, total) => {
      const cur = appUpdate.value;
      if (cur.kind === 'downloading') appUpdate.value = { ...cur, loaded, total: total > 0 ? total : release.size };
    });
  } catch {
    ok = false;
  }
  if (!ok) {
    appUpdate.value = { kind: 'error', release, messageKey: 'core.update.downloadFailed' };
    return;
  }
  await install(release, true);
}

async function install(release: Release, ask: boolean): Promise<void> {
  if (!backend) return;
  let r: Awaited<ReturnType<UpdaterBackend['install']>>;
  try {
    r = await backend.install(ask);
  } catch {
    r = 'invalid';
  }
  if (r === 'installing') appUpdate.value = { kind: 'ready', release };
  else if (r === 'permission') appUpdate.value = { kind: 'permission', release };
  else if (r === 'missing') appUpdate.value = { kind: 'available', release };
  else appUpdate.value = { kind: 'error', release, messageKey: 'core.update.invalidFile' };
}

/** Back in the app: ask again if it has been a while; from the "allow installs" page: carry on with the install. */
export function onAppResume(): void {
  const st = appUpdate.value;
  // Never reopen the settings page by itself: if the permission is still off, the button stays.
  if (st.kind === 'permission') void install(st.release, false);
  else onOccasion();
}

export function formatSize(bytes: number): string {
  if (!(bytes > 0)) return '';
  return t('core.update.sizeMb', { size: (bytes / 1024 / 1024).toFixed(1).replace('.', ',') });
}
