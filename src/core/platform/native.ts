/**
 * The Android app shell. Loaded with a dynamic import only inside Capacitor, so the
 * web build never downloads it. Everything here degrades to the web behaviour on error.
 */
import { effect } from '@preact/signals';
import { Capacitor, registerPlugin, SystemBars, SystemBarsStyle, type PluginListenerHandle } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Share } from '@capacitor/share';
import { decodeText, installNative, screenCaptured, type LinkState, type PickResult, type SaveResult } from './platform';
import { PUBLIC_ADDRESS } from './address';
import { parseAppLink } from './link';
import { route, systemBack } from '../ui/nav';
import { isSecretRoute } from '../../games/registry';
import { flush } from '../state/storage';
import { setScaleSource, type WindowSize } from '../ui/scale';
import { installUpdater, isNewer, onAppResume, type Release, type UpdaterBackend } from './update';

type WindowInfo = WindowSize;

interface DevicePlugin {
  setSecure(o: { on: boolean }): Promise<void>;
  setKeepAwake(o: { on: boolean }): Promise<void>;
  vibrate(o: { pattern: number[] }): Promise<void>;
  saveDocument(o: { name: string; data: string; mime: string }): Promise<{ status: SaveResult }>;
  openDocument(): Promise<{ status: 'ok' | 'cancelled' | 'too-big' | 'unreadable'; name?: string; base64?: string }>;
  getWindow(): Promise<WindowInfo>;
  /** `dark`: a dark ground, so the bars' icons are light (Android sets them here; iOS through SystemBars). */
  setWindowColor(o: { color: string; dark: boolean }): Promise<void>;
  linkState(): Promise<{ state: LinkState }>;
  openLinkSettings(): Promise<void>;
  addListener(event: 'window', fn: (w: WindowInfo) => void): Promise<PluginListenerHandle>;
  /** iOS only: screen recording / mirroring started or stopped. */
  addListener(event: 'captured', fn: (e: { on: boolean; screenshot?: boolean }) => void): Promise<PluginListenerHandle>;
}

const Device = registerPlugin<DevicePlugin>('Device');

interface UpdaterPlugin {
  current(): Promise<{ version: string; code: number }>;
  /** `test`: the newest test version instead of the newest release. */
  check(o?: { test: boolean }): Promise<{ status: 'ok' | 'none'; tag?: string; notes?: string; apkUrl?: string; apkSize?: number }>;
  download(o: { url: string }): Promise<{ status: 'ready' | 'failed' | 'busy' }>;
  install(o: { ask: boolean }): Promise<{ status: 'installing' | 'permission' | 'invalid' | 'missing' }>;
  cleanup(): Promise<void>;
  addListener(event: 'progress', fn: (p: { loaded: number; total: number }) => void): Promise<PluginListenerHandle>;
}

const Updater = registerPlugin<UpdaterPlugin>('Updater');

const updater: UpdaterBackend = {
  async current() {
    return (await Updater.current()).version;
  },
  async latest(test) {
    const ask = async (o: { test: boolean }): Promise<Release | null> => {
      const r = await Updater.check(o);
      if (r.status !== 'ok' || !r.tag || !r.apkUrl) return null;
      return { version: r.tag.replace(/^(?:v|test-)/, ''), url: r.apkUrl, size: r.apkSize ?? 0, notes: r.notes ?? '' };
    };
    if (!test) return ask({ test: false });
    // A tester gets whichever is newer: a release may have overtaken the test version.
    const [trial, release] = await Promise.all([ask({ test: true }), ask({ test: false }).catch(() => null)]);
    return trial && release ? (isNewer(release.version, trial.version) ? release : trial) : (trial ?? release);
  },
  async download(url, onProgress) {
    const h = await Updater.addListener('progress', (p) => onProgress(p.loaded, p.total));
    try {
      return (await Updater.download({ url })).status === 'ready';
    } finally {
      void h.remove();
    }
  },
  async install(ask) {
    return (await Updater.install({ ask })).status;
  },
  async cleanup() {
    await Updater.cleanup();
  },
};

function base64ToBuffer(b64: string): ArrayBuffer {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

const quiet = (p: Promise<unknown>) => void p.catch(() => {});

/** 'android' | 'ios'. */
const platform = Capacitor.getPlatform();

/** Hide any open role at once (leaving the app, screen recording). */
function hideSecrets(): void {
  document.documentElement.classList.remove('role-open');
  window.dispatchEvent(new Event('blur'));
}

export async function initNative(): Promise<void> {
  installNative({
    async shareText(title, text) {
      try {
        await Share.share({ title, text, dialogTitle: title });
        return 'shared';
      } catch (e) {
        // The plugin rejects with "Share canceled" when the sheet is dismissed.
        return /cancel/i.test(String((e as Error)?.message ?? e)) ? 'cancelled' : 'failed';
      }
    },
    async saveFile(name, data, mime) {
      const r = await Device.saveDocument({ name, data, mime });
      return r.status;
    },
    async pickFile(): Promise<PickResult> {
      const r = await Device.openDocument();
      if (r.status === 'ok' && typeof r.base64 === 'string') {
        return { ok: true, name: r.name ?? 'file', text: decodeText(base64ToBuffer(r.base64)) };
      }
      return { ok: false, reason: r.status === 'ok' ? 'unreadable' : r.status };
    },
    vibrate(pattern) {
      quiet(Device.vibrate({ pattern }));
    },
    setKeepAwake(on) {
      quiet(Device.setKeepAwake({ on }));
    },
    async linkState() {
      return (await Device.linkState()).state;
    },
    openLinkSettings() {
      quiet(Device.openLinkSettings());
    },
    async links(fn) {
      // The link the app was started with is reported twice: here and as the first event.
      let first = (await App.getLaunchUrl())?.url ?? null;
      quiet(
        App.addListener('appUrlOpen', ({ url }) => {
          if (url === first) {
            first = null;
            return;
          }
          first = null;
          const link = parseAppLink(url, PUBLIC_ADDRESS);
          if (link) fn(link);
        }),
      );
      return first ? parseAppLink(first, PUBLIC_ADDRESS) : null;
    },
  });

  // Hardware / gesture back: close a sheet, step back a screen, or ask before leaving a game.
  // On the home screen the app goes to the background, like every Android app's root screen.
  quiet(
    App.addListener('backButton', () => {
      if (!systemBack()) quiet(App.minimizeApp());
    }),
  );

  quiet(App.addListener('resume', () => onAppResume()));

  // Leaving the app: hide any open role at once and save. The recents preview is blank anyway (FLAG_SECURE below).
  quiet(
    App.addListener('pause', () => {
      hideSecrets();
      flush();
    }),
  );

  // iOS cannot block screen recording: hide the role while the screen is being captured.
  if (platform === 'ios') {
    quiet(
      Device.addListener('captured', (e) => {
        // While recording, every reveal is refused (useReveal checks screenCaptured), not just the open one hidden.
        // A screenshot can't be prevented on iOS; hiding right after it stops a second one.
        screenCaptured.value = e.on;
        if ((e.on || e.screenshot) && isSecretRoute(route.value)) hideSecrets();
      }),
    );
  }

  // Roles on screen must never end up in a screenshot, a screen recording or the recents preview.
  // (Android: FLAG_SECURE. iOS: the app-switcher snapshot is covered; see DevicePlugin.swift.)
  let secure: boolean | null = null;
  effect(() => {
    const on = isSecretRoute(route.value);
    if (on === secure) return;
    secure = on;
    quiet(Device.setSecure({ on }));
  });

  // The phone's bars take the colour of the screen; their icons are light except on a light ground (Bunker's sand).
  let barsDark: boolean | null = null;
  let barsColor = '';
  const syncBars = () => {
    const color = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
    if (!/^#[0-9a-f]{6}$/i.test(color) || color === barsColor) return;
    barsColor = color;
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)) as [number, number, number];
    const dark = r * 0.299 + g * 0.587 + b * 0.114 < 140;
    // On Android setStyle would also flash the theme's own colour, so the colour and the icons go in one call.
    if (platform === 'ios' && dark !== barsDark) {
      barsDark = dark;
      quiet(SystemBars.setStyle({ style: dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light }));
    }
    quiet(Device.setWindowColor({ color, dark }));
  };
  syncBars();
  new MutationObserver(syncBars).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

  // Updates from GitHub: only the app from there has the plugin; Google Play, the App Store and TestFlight update theirs.
  // Never blocks the start: the network runs in the background.
  if (platform === 'android' && Capacitor.isPluginAvailable('Updater')) void installUpdater(updater).catch(() => {});

  // A window left awake by a previous page load (reload mid-round) must not stay awake forever.
  quiet(Device.setKeepAwake({ on: false }));

  // Tablet scale via the viewport meta: verified on Android tablets. iPad (WKWebView) has the
  // native side ready (getWindow) but stays 1:1 until it is checked on a device (docs/IOS.md).
  if (platform !== 'android') return;
  try {
    // Never let a silent bridge hold the app on the splash screen.
    const w = await Promise.race([Device.getWindow(), new Promise<never>((_, no) => setTimeout(() => no(new Error('timeout')), 1500))]);
    setScaleSource(w);
    quiet(Device.addListener('window', (w) => setScaleSource(w)));
  } catch {
    /* phone layout at 1:1 */
  }
}
