/**
 * App updates from GitHub releases (Android app only). The native side does the network
 * and the install (src/native.ts → UpdaterPlugin.java); this file holds the state machine
 * the screens render, the version maths and the "how often to ask GitHub" policy.
 */
import { signal } from '@preact/signals';
import { t } from '../i18n';

export const RELEASES_URL = 'https://github.com/volodymyr-holovan/shpyhun/releases';

export interface Release {
  version: string;
  url: string;
  size: number;
  notes: string;
}

export interface UpdaterBackend {
  current(): Promise<string>;
  /** Latest published release, or null when there is none. Throws when offline. */
  latest(): Promise<Release | null>;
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

const CHECK_EVERY_MS = 6 * 60 * 60 * 1000;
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

let backend: UpdaterBackend | null = null;

function offer(release: Release | null): boolean {
  if (release && isNewer(release.version, currentVersion.value) && release.url) {
    appUpdate.value = { kind: 'available', release };
    return true;
  }
  return false;
}

/** Called once by the native shell. Shows a known update at once, checks GitHub at most every 6 h. */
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
  if (!cached || now - cached.at >= CHECK_EVERY_MS || now < cached.at) void checkForUpdate(false);
}

/** Ask GitHub now. `manual` reports "up to date" / "offline" to the settings screen. */
export async function checkForUpdate(manual = true): Promise<void> {
  if (!backend) return;
  const k = appUpdate.value.kind;
  if (k === 'checking' || k === 'downloading' || k === 'permission' || k === 'ready') return;
  if (manual) appUpdate.value = { kind: 'checking' };
  const mark = appUpdate.value;
  let release: Release | null;
  try {
    release = await backend.latest();
  } catch {
    if (appUpdate.value === mark && manual) appUpdate.value = { kind: 'offline' };
    return;
  }
  writeCache({ at: Date.now(), release });
  // The user may have started a download meanwhile: never overwrite what they are doing.
  if (appUpdate.value !== mark) return;
  if (!offer(release)) appUpdate.value = manual ? { kind: 'latest' } : { kind: 'idle' };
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

/** Back from the "allow installs" settings page: carry on with the install by itself. */
export function onAppResume(): void {
  const st = appUpdate.value;
  // Never reopen the settings page by itself: if the permission is still off, the button stays.
  if (st.kind === 'permission') void install(st.release, false);
}

export function formatSize(bytes: number): string {
  if (!(bytes > 0)) return '';
  return t('core.update.sizeMb', { size: (bytes / 1024 / 1024).toFixed(1).replace('.', ',') });
}
