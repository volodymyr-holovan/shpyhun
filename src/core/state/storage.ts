/**
 * Persistence with an asynchronous interface (Capacitor Preferences / Filesystem
 * are Promise-based; the web backend just wraps localStorage). Everything is
 * read once at boot; writes are debounced per key. Never throws.
 */

export interface Backend {
  readAll(): Promise<Map<string, string>>;
  write(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

const PREFIX = 'shpyhun.v1.';

let probeWriteFailed = false;

function localBackend(): Backend | null {
  // Reading must work even when writing does not (a full quota): otherwise saved data would vanish from view.
  try {
    void localStorage.length;
  } catch {
    return null;
  }
  try {
    const probe = PREFIX + '__probe';
    localStorage.setItem(probe, '1');
    localStorage.removeItem(probe);
  } catch {
    probeWriteFailed = true;
  }
  return {
    async readAll() {
      const out = new Map<string, string>();
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(PREFIX)) {
          const v = localStorage.getItem(k);
          if (v !== null) out.set(k.slice(PREFIX.length), v);
        }
      }
      return out;
    },
    async write(key, value) {
      localStorage.setItem(PREFIX + key, value); // may throw QuotaExceededError → caller
    },
    async remove(key) {
      localStorage.removeItem(PREFIX + key);
    },
  };
}

export function memoryBackend(seed?: Map<string, string>): Backend {
  const data = new Map(seed ?? []);
  return {
    async readAll() {
      return new Map(data);
    },
    async write(key, value) {
      data.set(key, value);
    },
    async remove(key) {
      data.delete(key);
    },
  };
}

export type StorageIssue = 'none' | 'unavailable' | 'quota';

let backend: Backend = memoryBackend();
let issueListener: ((i: StorageIssue) => void) | null = null;

export function onStorageIssue(fn: (i: StorageIssue) => void): void {
  issueListener = fn;
}

/**
 * Pick the backend and read everything. Returns null when the read itself failed:
 * the caller must then NOT write anything, or it would overwrite real data with defaults.
 */
export async function openStorage(custom?: Backend): Promise<Map<string, string> | null> {
  if (custom) backend = custom;
  else {
    const local = typeof window !== 'undefined' ? localBackend() : null;
    if (local) {
      backend = local;
      if (probeWriteFailed) issueListener?.('quota');
    }
    else {
      backend = memoryBackend();
      issueListener?.('unavailable');
    }
  }
  try {
    return await backend.readAll();
  } catch {
    backend = memoryBackend();
    issueListener?.('unavailable');
    return null;
  }
}

const pending = new Map<string, () => unknown>();
let timer: ReturnType<typeof setTimeout> | null = null;

function writeValue(key: string, value: unknown): void {
  if (value === undefined) {
    backend.remove(key).catch(() => {});
    return;
  }
  let json: string;
  try {
    json = JSON.stringify(value);
  } catch {
    return;
  }
  backend.write(key, json).catch(() => issueListener?.('quota'));
}

/** Write everything that is pending, now. */
export function flush(): void {
  if (timer !== null) {
    clearTimeout(timer);
    timer = null;
  }
  const items = [...pending];
  pending.clear();
  for (const [key, get] of items) {
    try {
      writeValue(key, get());
    } catch {
      issueListener?.('quota');
    }
  }
}

/** What a part of the app that is starting right now has read. */
let justRead: ReadonlyMap<string, string> | null = null;

/**
 * Start a part of the app from `raw`, what storage holds at this moment. From then on its state is saved
 * as it changes, but the start itself writes only what it had to repair: not what it has just read, and
 * not the defaults of what was never saved. Another window may be saving there already.
 */
export function starting(raw: ReadonlyMap<string, string>, boot: () => void): void {
  justRead = raw;
  try {
    boot();
  } finally {
    justRead = null;
  }
}

function nothingNew(raw: ReadonlyMap<string, string>, key: string, value: unknown): boolean {
  const was = raw.get(key);
  return was === undefined || (value !== undefined && JSON.stringify(value) === was);
}

/** Debounced write. `get` is evaluated at write time; returning undefined removes the key. */
export function schedule(key: string, get: () => unknown, delay = 300): void {
  if (justRead && nothingNew(justRead, key, get())) return;
  pending.set(key, get);
  if (delay <= 0) {
    flush();
    return;
  }
  if (timer !== null) clearTimeout(timer);
  timer = setTimeout(flush, delay);
}

/**
 * Read the keys with a prefix after boot (for modules loaded later, such as online play, whose keys
 * the boot-time readers do not handle). Values pending a debounced write are returned as pending.
 */
export async function readStored(prefix: string): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  try {
    for (const [k, v] of await backend.readAll()) if (k.startsWith(prefix)) out.set(k, v);
  } catch {
    /* unreadable storage: nothing saved */
  }
  for (const [k, get] of pending) {
    if (!k.startsWith(prefix)) continue;
    try {
      const v = get();
      if (v === undefined) out.delete(k);
      else out.set(k, JSON.stringify(v));
    } catch {
      /* ignore */
    }
  }
  return out;
}

/** Keep a copy of an unreadable value so nothing is silently lost. */
export function keepCorrupt(key: string, raw: string): void {
  backend.write(`corrupt:${key}:${Date.now()}`, raw.slice(0, 200_000)).catch(() => {});
}

/** Remove every key this app stored (including corrupt:* copies and orphans). */
export async function wipeAll(): Promise<void> {
  pending.clear();
  if (timer !== null) {
    clearTimeout(timer);
    timer = null;
  }
  try {
    const all = await backend.readAll();
    for (const k of all.keys()) await backend.remove(k).catch(() => {});
  } catch {
    /* nothing more we can do */
  }
}

if (typeof window !== 'undefined') {
  // Phones kill background tabs without warning: persist before that happens.
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush();
  });
}
