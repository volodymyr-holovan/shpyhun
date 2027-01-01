/** Patch notes (src/core/news, src/core/state/news.ts) and the links to the two forms (src/core/platform/forms.ts). */
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { notes as uk } from '../../src/core/news/notes/uk';
import { notes as de } from '../../src/core/news/notes/de';
import { bootApp } from '../../src/boot';
import { flush, type Backend } from '../../src/core/state/storage';
import { newsSeen, newsWaits } from '../../src/core/state/news';
import { settings } from '../../src/core/state/settings';
import { currentVersion, isNewer } from '../../src/core/platform/update';
import { deviceLine, formLink } from '../../src/core/platform/forms';
import { GAMES } from '../../src/games/registry';

const version = (JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as { version: string }).version;

describe('the notes', () => {
  it('this version has them, in every language', () => {
    for (const list of [uk, de]) expect(list[0]!.version).toBe(version);
  });

  it('tell of the same versions and show the same pictures in both languages, newest first', () => {
    const shape = (list: typeof uk) => list.map((n) => [n.version, n.pages?.map((p) => p.scene), n.lines.length > 0]);
    expect(shape(de)).toEqual(shape(uk));
    for (let i = 1; i < uk.length; i++) expect(isNewer(uk[i - 1]!.version, uk[i]!.version)).toBe(true);
  });

  it('are spelled as the rest of the app', () => {
    const all = (list: typeof uk) => list.flatMap((n) => [n.title, ...n.lines, ...(n.pages ?? []).flatMap((p) => [p.title, p.text])]);
    for (const s of all(uk)) expect(s).not.toMatch(/['"ʼ`“”„]| - /);
    for (const s of all(de)) expect(s).not.toMatch(/['"ʼ`«»”]| - /);
    for (const s of [...all(uk), ...all(de)]) expect(s.length).toBeLessThanOrEqual(190);
  });
});

describe('whom they are shown to', () => {
  const backend = (from: Record<string, unknown>) => {
    const kept = new Map(Object.entries(from).map(([k, v]) => [k, JSON.stringify(v)]));
    const b: Backend = { readAll: async () => new Map(kept), write: async (k, v) => void kept.set(k, v), remove: async (k) => void kept.delete(k) };
    return { b, kept };
  };
  const languages = (list: string[]) => vi.spyOn(navigator, 'languages', 'get').mockReturnValue(list);
  beforeEach(() => void languages(['uk-UA']));
  afterEach(() => void vi.restoreAllMocks());

  it('nobody who opens the app for the first time', async () => {
    const { b, kept } = backend({});
    languages(['de-DE']);
    await bootApp(b);
    flush();
    expect(newsWaits.value).toBe(false);
    expect(settings.value.language).toBe('system');
    expect(JSON.parse(kept.get('news')!)).toEqual({ seen: currentVersion.value });
  });

  it('everybody who has played an older version, once', async () => {
    const { b, kept } = backend({ settings: { v: 1, sounds: false } });
    await bootApp(b);
    expect(newsWaits.value).toBe(isNewer(currentVersion.value, '1.11.0'));
    newsSeen();
    flush();
    expect(newsWaits.value).toBe(false);
    expect(JSON.parse(kept.get('news')!)).toEqual({ seen: currentVersion.value });
    await bootApp(b);
    expect(newsWaits.value).toBe(false);
  });

  it('a German phone that has always shown Ukrainian goes on in Ukrainian, and a choice is kept', async () => {
    languages(['de-DE', 'en']);
    await bootApp(backend({ settings: { v: 1 } }).b);
    expect(settings.value.language).toBe('uk');
    await bootApp(backend({ settings: { v: 1, language: 'de' } }).b);
    expect(settings.value.language).toBe('de');
    await bootApp(backend({ settings: { v: 1, language: 'system' }, news: { seen: '1.12.0' } }).b);
    expect(settings.value.language).toBe('system');
  });

  it('a damaged mark does no harm', async () => {
    await bootApp(backend({ settings: { v: 1 }, news: { seen: 'x'.repeat(50) } }).b);
    expect(typeof newsWaits.value).toBe('boolean');
  });
});

describe('the links to the forms', () => {
  beforeEach(() => void vi.stubGlobal('window', { innerWidth: 390, innerHeight: 844 }));
  afterEach(() => void vi.unstubAllGlobals());

  it('say the version and the device, and nothing else about the phone', () => {
    const android = 'Mozilla/5.0 (Linux; Android 14; SM-S911B Build/UP1A) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0.7499.1 Mobile Safari/537.36';
    const size = '390×844';
    expect(deviceLine(android, true)).toBe(`${currentVersion.value}, app, Android 14, ${size}`);
    expect(deviceLine(android, false)).toBe(`${currentVersion.value}, Chrome 143, Android 14, ${size}`);
    expect(deviceLine('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/144.0.0.0', false)).toBe(`${currentVersion.value}, Edg 144, Windows, ${size}`);
    expect(deviceLine('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1', false)).toBe(`${currentVersion.value}, Safari 18, iOS 18.1, ${size}`);
  });

  it('know every game', () => {
    const games = (kind: 'story' | 'bug', id?: string) => [...new URL(formLink(kind, id)).searchParams].length;
    for (const g of GAMES) for (const kind of ['story', 'bug'] as const) expect(games(kind, g.id)).toBe(3);
    expect([games('bug', 'room'), games('story', 'room'), games('bug'), games('bug', 'constructor')]).toEqual([3, 2, 2, 2]);
    expect(new URL(formLink('bug')).origin).toBe('https://docs.google.com');
  });
});
