import { signal } from '@preact/signals';
import type { RoomLink } from './link';
/**
 * Everything that differs between a browser and a future Capacitor build lives
 * here. The web implementation feature-detects and falls back gracefully.
 */

export type ShareResult = 'shared' | 'copied' | 'downloaded' | 'cancelled' | 'failed';
export type SaveResult = 'saved' | 'cancelled' | 'failed';
export type LinkState = 'on' | 'off' | 'none';

/** Native replacements, installed at boot by src/native.ts inside the Android app. */
export interface NativeApi {
  shareText(title: string, text: string): Promise<'shared' | 'cancelled' | 'failed'>;
  saveFile(name: string, data: string, mime: string): Promise<SaveResult>;
  pickFile(): Promise<PickResult>;
  vibrate(pattern: number[]): void;
  setKeepAwake(on: boolean): void;
  /** Whether room links open in the installed app; 'none' where there is nothing to set. */
  linkState(): Promise<LinkState>;
  openLinkSettings(): void;
  /** Room links the phone hands to the app: the one it was started with, and `fn` for every later one. */
  links(fn: (link: RoomLink) => void): Promise<RoomLink | null>;
}

let native: NativeApi | null = null;

/** iOS: the screen is being recorded or mirrored. Secret content must not be revealed meanwhile. */
export const screenCaptured = signal(false);

export function installNative(api: NativeApi): void {
  native = api;
}

export function nativeApi(): NativeApi | null {
  return native;
}

/** True inside the installed app (Capacitor injects window.Capacitor before our scripts run). */
export function inNativeShell(): boolean {
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return !!cap?.isNativePlatform?.();
}

/** The installed app: the native one, or the web version from the home screen. A tab of a browser is a visit. */
export function isInstalled(): boolean {
  if (typeof window === 'undefined') return false;
  return inNativeShell() || matchMedia('(display-mode: standalone)').matches || !!(navigator as { standalone?: boolean }).standalone;
}

/**
 * The phone browser the app runs in, when it is not on the home screen yet; null in the installed
 * app (native or web) and on computers.
 */
export function phoneBrowser(): 'ios' | 'android' | null {
  if (isInstalled()) return null;
  const ua = navigator.userAgent;
  // iPadOS calls itself a Mac; no Mac has a touchscreen.
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
  return /Android/.test(ua) ? 'android' : null;
}

/** Copy text; falls back to a hidden textarea for old WebViews / insecure contexts. */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

/** Save a file: the system "save as" picker in the app, a download in browsers. */
export async function saveFile(name: string, data: string, mime = 'application/json'): Promise<SaveResult> {
  if (native) {
    try {
      return await native.saveFile(name, data, mime);
    } catch {
      return 'failed';
    }
  }
  return downloadFile(name, data, mime) ? 'saved' : 'failed';
}

function downloadFile(name: string, data: string, mime: string): boolean {
  try {
    const blob = new Blob([data], { type: `${mime};charset=utf-8` });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return true;
  } catch {
    return false;
  }
}

export function canShare(): boolean {
  return !!native || typeof navigator.share === 'function';
}

/**
 * Share text through the system share sheet. Must be called synchronously from a
 * tap (no awaits before it), or Safari drops the user activation.
 */
export async function shareText(title: string, text: string): Promise<ShareResult> {
  if (native) {
    try {
      const r = await native.shareText(title, text);
      if (r !== 'failed') return r;
    } catch {
      /* fall back to copying */
    }
  } else if (canShare()) {
    try {
      await navigator.share({ title, text });
      return 'shared';
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled';
    }
  }
  return (await copyText(text)) ? 'copied' : 'failed';
}

// A backup with every library at its limits: Spy's is ~1.8 MB, Bunker's and Mafia's add to it.
export const MAX_FILE_BYTES = 8_000_000;

export type PickResult = { ok: true; name: string; text: string } | { ok: false; reason: 'cancelled' | 'too-big' | 'unreadable' };

/** Let the user pick a text/JSON file. Validation happens on content, not extension. */
export function pickTextFile(): Promise<PickResult> {
  if (native) return native.pickFile().catch((): PickResult => ({ ok: false, reason: 'unreadable' }));
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    // Messengers save JSON as octet-stream; a strict accept would grey those out.
    input.accept = '.json,.txt,application/json,text/plain,application/octet-stream';
    input.style.display = 'none';
    let settled = false;
    const done = (r: PickResult) => {
      if (settled) return;
      settled = true;
      input.remove();
      resolve(r);
    };
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      if (!file) return done({ ok: false, reason: 'cancelled' });
      if (file.size > MAX_FILE_BYTES) return done({ ok: false, reason: 'too-big' });
      file
        .arrayBuffer()
        .then((buf) => done({ ok: true, name: file.name, text: decodeText(buf) }))
        .catch(() => done({ ok: false, reason: 'unreadable' }));
    });
    input.addEventListener('cancel', () => done({ ok: false, reason: 'cancelled' }));
    document.body.appendChild(input);
    input.click();
  });
}

/** UTF-8 first; old Windows tools often save Cyrillic as windows-1251. */
export function decodeText(buf: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf);
  } catch {
    try {
      return new TextDecoder('windows-1251').decode(buf);
    } catch {
      return new TextDecoder('utf-8').decode(buf);
    }
  }
}

/** Ask the browser not to evict our data (Safari deletes idle site data after 7 days). */
export function requestPersistence(): void {
  if (native) return; // app data is never evicted
  try {
    void navigator.storage?.persist?.().catch(() => {});
  } catch {
    /* not supported */
  }
}
