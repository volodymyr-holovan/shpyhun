import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { appUpdate, checkForUpdate, currentVersion, installUpdater, isNewer, forgetOffer, onAppResume, parseVersion, startUpdate, type Release, type UpdaterBackend } from '../../src/core/platform/update';

const rel = (version: string): Release => ({ version, url: `https://github.com/volodymyr-holovan/shpyhun/releases/download/v${version}/Shpyhun-${version}.apk`, size: 1_000_000, notes: '' });

function fake(over: Partial<UpdaterBackend> = {}) {
  const calls: string[] = [];
  const b: UpdaterBackend = {
    current: async () => '1.1.0',
    latest: async () => rel('1.2.0'),
    download: async (_u, p) => {
      calls.push('download');
      p(500, 1000);
      p(1000, 1000);
      return true;
    },
    install: async (ask) => {
      calls.push(`install:${ask}`);
      return 'installing';
    },
    cleanup: async () => {
      calls.push('cleanup');
    },
    ...over,
  };
  return { b, calls };
}

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('version maths', () => {
  it('parses tags with or without v', () => {
    expect(parseVersion('v1.2.3')).toEqual([1, 2, 3]);
    expect(parseVersion('10.0.12')).toEqual([10, 0, 12]);
    expect(parseVersion('1.2')).toBeNull();
    expect(parseVersion('1.2.3-beta')).toBeNull();
    expect(parseVersion('')).toBeNull();
  });
  it('compares numerically, not as text', () => {
    expect(isNewer('1.10.0', '1.9.9')).toBe(true);
    expect(isNewer('v2.0.0', '1.99.99')).toBe(true);
    expect(isNewer('1.1.0', '1.1.0')).toBe(false);
    expect(isNewer('1.0.9', '1.1.0')).toBe(false);
    expect(isNewer('garbage', '1.0.0')).toBe(false);
  });
});

describe('update flow', () => {
  beforeEach(() => {
    appUpdate.value = { kind: 'idle' };
    currentVersion.value = '1.1.0';
  });

  it('offers a newer release found at start', async () => {
    const { b } = fake();
    await installUpdater(b);
    await tick();
    expect(appUpdate.value.kind).toBe('available');
  });

  it('says "latest" on a manual check when nothing newer is out', async () => {
    const { b } = fake({ latest: async () => rel('1.1.0') });
    await installUpdater(b);
    await checkForUpdate(true);
    expect(appUpdate.value.kind).toBe('latest');
  });

  it('reports offline only for manual checks', async () => {
    const { b } = fake({
      latest: async () => {
        throw new Error('offline');
      },
    });
    await installUpdater(b);
    await tick();
    expect(appUpdate.value.kind).toBe('idle');
    await checkForUpdate(true);
    expect(appUpdate.value.kind).toBe('offline');
  });

  it('downloads with progress, then hands over to the installer', async () => {
    const { b, calls } = fake();
    await installUpdater(b);
    await checkForUpdate(true);
    const seen: number[] = [];
    const stop = appUpdate.subscribe((s) => {
      if (s.kind === 'downloading') seen.push(s.loaded);
    });
    await startUpdate();
    stop();
    expect(seen).toContain(500);
    expect(calls).toContain('download');
    expect(calls).toContain('install:true');
    expect(appUpdate.value.kind).toBe('ready');
  });

  it('a slow background check never overwrites a download in progress', async () => {
    let release!: (r: Release) => void;
    const { b } = fake({ latest: () => new Promise<Release>((r) => (release = r)) });
    await installUpdater(b);
    appUpdate.value = { kind: 'available', release: rel('1.2.0') };
    const check = checkForUpdate(false);
    appUpdate.value = { kind: 'downloading', release: rel('1.2.0'), loaded: 10, total: 100 };
    release(rel('1.2.0'));
    await check;
    expect(appUpdate.value.kind).toBe('downloading');
  });

  it('failed download shows an error that can be retried', async () => {
    const { b } = fake({ download: async () => false });
    await installUpdater(b);
    await checkForUpdate(true);
    await startUpdate();
    expect(appUpdate.value.kind).toBe('error');
  });

  it('rejected APK (wrong key) is reported, not installed', async () => {
    const { b } = fake({ install: async () => 'invalid' });
    await installUpdater(b);
    await checkForUpdate(true);
    await startUpdate();
    expect(appUpdate.value.kind).toBe('error');
  });

  it('after the permission page, resuming retries without reopening it', async () => {
    let allowed = false;
    const { b, calls } = fake({
      install: async (ask) => {
        calls.push(`install:${ask}`);
        return allowed ? 'installing' : 'permission';
      },
    });
    await installUpdater(b);
    await checkForUpdate(true);
    await startUpdate();
    expect(appUpdate.value.kind).toBe('permission');
    onAppResume(); // still not allowed: stays, settings not reopened
    await tick();
    expect(calls.at(-1)).toBe('install:false');
    expect(appUpdate.value.kind).toBe('permission');
    allowed = true;
    onAppResume();
    await tick();
    expect(appUpdate.value.kind).toBe('ready');
  });
});

describe('asking by itself', () => {
  const MIN = 60_000;
  let store: Map<string, string>;
  beforeEach(() => {
    vi.useFakeTimers({ now: Date.UTC(2026, 11, 26, 12) });
    store = new Map();
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
    appUpdate.value = { kind: 'idle' };
    currentVersion.value = '1.1.0';
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  /** A phone whose GitHub answers `out` (an error: no answer). */
  function phone() {
    const net = { out: rel('1.1.0') as Release | Error, asked: 0 };
    const { b } = fake({
      latest: async () => {
        net.asked++;
        if (net.out instanceof Error) throw net.out;
        return net.out;
      },
    });
    return { b, net };
  }

  it('asks at every start, but not twice in ten minutes', async () => {
    const { b, net } = phone();
    await installUpdater(b);
    await vi.advanceTimersByTimeAsync(10);
    expect(net.asked).toBe(1);
    await vi.advanceTimersByTimeAsync(5 * MIN);
    await installUpdater(b);
    await vi.advanceTimersByTimeAsync(10);
    expect(net.asked).toBe(1);
    net.out = rel('1.2.0');
    await vi.advanceTimersByTimeAsync(6 * MIN);
    await installUpdater(b);
    await vi.advanceTimersByTimeAsync(10);
    expect(net.asked).toBe(2);
    expect(appUpdate.value).toMatchObject({ kind: 'available', release: { version: '1.2.0' } });
  });

  it('a tester is offered test versions, and no longer once back with the others', async () => {
    const asked: unknown[] = [];
    const { b } = fake({
      latest: async (test) => {
        asked.push(test);
        return rel(test ? '1.2.50' : '1.1.0');
      },
    });
    localStorage.setItem('shpyhun.channel', 'test');
    await installUpdater(b);
    await vi.advanceTimersByTimeAsync(10);
    expect(appUpdate.value).toMatchObject({ kind: 'available', release: { version: '1.2.50' } });
    localStorage.removeItem('shpyhun.channel');
    forgetOffer();
    expect(appUpdate.value.kind).toBe('idle');
    await installUpdater(b);
    await vi.advanceTimersByTimeAsync(10);
    expect(asked).toEqual([true, false]);
    expect(appUpdate.value.kind).toBe('idle');
  });

  it('an app that is never closed finds the new version when it is brought back', async () => {
    const { b, net } = phone();
    await installUpdater(b);
    await vi.advanceTimersByTimeAsync(20 * MIN);
    net.out = rel('1.2.0');
    onAppResume();
    await vi.advanceTimersByTimeAsync(10);
    expect(net.asked).toBe(1);
    await vi.advanceTimersByTimeAsync(45 * MIN);
    onAppResume();
    await vi.advanceTimersByTimeAsync(10);
    expect(net.asked).toBe(2);
    expect(appUpdate.value.kind).toBe('available');
  });

  it('no answer: it asks again in seconds, then in minutes, then waits for an occasion', async () => {
    const { b, net } = phone();
    net.out = new Error('http 403');
    await installUpdater(b);
    await vi.advanceTimersByTimeAsync(10);
    expect(net.asked).toBe(1);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(net.asked).toBe(2);
    await vi.advanceTimersByTimeAsync(2 * MIN);
    expect(net.asked).toBe(3);
    await vi.advanceTimersByTimeAsync(10 * MIN);
    expect(net.asked).toBe(4);
    await vi.advanceTimersByTimeAsync(300 * MIN);
    expect(net.asked).toBe(4);
    expect(appUpdate.value.kind).toBe('idle');
    net.out = rel('1.2.0');
    onAppResume();
    await vi.advanceTimersByTimeAsync(10);
    expect(appUpdate.value.kind).toBe('available');
  });

  it('a quiet check leaves the answer in Settings alone, and takes back an offer that is gone', async () => {
    const { b, net } = phone();
    await installUpdater(b);
    await checkForUpdate(true);
    expect(appUpdate.value.kind).toBe('latest');
    await checkForUpdate(false);
    expect(appUpdate.value.kind).toBe('latest');
    net.out = rel('1.2.0');
    await checkForUpdate(false);
    expect(appUpdate.value.kind).toBe('available');
    net.out = rel('1.1.0');
    await checkForUpdate(false);
    expect(appUpdate.value.kind).toBe('idle');
  });
});
