/** Room links: building, parsing hostile fragments, and the address they start with. */
import { describe, expect, it } from 'vitest';
import { appIntent, cleanAddress, parseAppLink, parseRoomLink, roomLink } from '../../src/core/platform/link';

const CODE = 'A7K3M';
/** Rooms of versions before 1.6.1. */
const OLD = '482109375512';
const BAD = { game: null, code: null };

describe('parseRoomLink', () => {
  it('reads a link this app made, in either order', () => {
    expect(parseRoomLink(`#r=${CODE}&g=spy`)).toEqual({ game: 'spy', code: CODE });
    expect(parseRoomLink(`#g=bunker&r=${CODE}`)).toEqual({ game: 'bunker', code: CODE });
    expect(parseRoomLink(`#r=${OLD}&g=spy`)).toEqual({ game: 'spy', code: OLD });
    expect(parseRoomLink('#r=a7k3m&g=spy')).toEqual({ game: 'spy', code: CODE });
  });

  it('is not interested in other fragments', () => {
    for (const s of ['', '#', '#top', '#rr=1', '#x=1&r=482109375512&g=spy', `r=${CODE}&g=spy`]) expect(parseRoomLink(s)).toBeNull();
  });

  it('refuses malformed codes and keeps the game, so its join screen can show the error', () => {
    for (const c of ['', '1', 'A7K3', 'A7K3MMM', 'A7K3M9999', 'A7-K3M', 'QWERT', 'А7К3М' /* Cyrillic */, '48210', '48210937551', '4821093755123', '4821-0937-5512', '48210937551a', ' 48210937551', '%34821093755', '-82109375512', '4.2109375e11'])
      expect(parseRoomLink(`#r=${c}&g=spy`), c).toEqual({ game: 'spy', code: null });
  });

  it('refuses digits of other scripts', () => {
    for (const c of ['٤٨٢١٠٩٣٧٥٥١٢', '４８２１０９３７５５１２', '४८२१०९३७५५१२']) expect(parseRoomLink(`#r=${c}&g=spy`)).toEqual({ game: 'spy', code: null });
  });

  it('refuses malformed games', () => {
    for (const g of ['', 'SPY', 'spy/online', '../spy', '__proto__', 'spу' /* Cyrillic у */, 'a'.repeat(17), 'spy%20']) expect(parseRoomLink(`#r=${CODE}&g=${g}`)?.game, g).toBeNull();
    expect(parseRoomLink(`#r=${CODE}`)).toEqual({ game: null, code: CODE });
  });

  it('refuses repeated and unknown parts', () => {
    for (const s of [`#r=${CODE}&r=${CODE}&g=spy`, `#r=${CODE}&g=spy&g=mafia`, `#r=${CODE}&g=spy&x=1`, `#r=${CODE}&g=spy&`, `#r=${CODE}&&g=spy`]) expect(parseRoomLink(s), s).toEqual(BAD);
  });

  it('refuses oversized fragments without reading them', () => {
    expect(parseRoomLink(`#r=${CODE}&g=spy${' '.repeat(60)}`)).toEqual(BAD);
    const t0 = performance.now();
    expect(parseRoomLink('#r=' + '1'.repeat(5_000_000))).toEqual(BAD);
    expect(performance.now() - t0).toBeLessThan(200);
  });
});

describe('roomLink', () => {
  it('builds what parseRoomLink reads, with the code only in the fragment', () => {
    const link = roomLink('https://games.example/shpyhun/', 'spy', CODE)!;
    expect(link).toBe(`https://games.example/shpyhun/#r=${CODE}&g=spy`);
    const u = new URL(link);
    expect(u.pathname + u.search).toBe('/shpyhun/');
    expect(parseRoomLink(u.hash)).toEqual({ game: 'spy', code: CODE });
  });

  it('builds nothing without an address or from a malformed part', () => {
    expect(roomLink(null, 'spy', CODE)).toBeNull();
    expect(roomLink('https://games.example/', 'spy', '123')).toBeNull();
    expect(roomLink('https://games.example/', 'Spy!', CODE)).toBeNull();
  });
});

describe('cleanAddress', () => {
  it('accepts https addresses and ends them with a slash', () => {
    expect(cleanAddress('https://games.example')).toBe('https://games.example/');
    expect(cleanAddress(' https://games.example/shpyhun ')).toBe('https://games.example/shpyhun/');
    expect(cleanAddress('https://games.example/shpyhun/index.html')).toBe('https://games.example/shpyhun/');
    expect(cleanAddress('http://localhost:4174/')).toBe('http://localhost:4174/');
  });

  it('refuses everything else', () => {
    for (const s of [undefined, '', 'games.example', 'http://games.example/', 'javascript:alert(1)', 'https://u:p@games.example/', 'https://games.example/?a=1', 'https://games.example/#x', 'https://' + 'a'.repeat(300)]) expect(cleanAddress(s)).toBeNull();
  });
});

describe('links the phone hands to the installed app', () => {
  const HOME = 'https://games.example/shpyhun/';

  it('reads the web address of a room and the app\'s own scheme', () => {
    for (const u of [`${HOME}#r=${CODE}&g=mafia`, `https://games.example/shpyhun#r=${CODE}&g=mafia`, `shpyhun://join/#r=${CODE}&g=mafia`, `shpyhun://join#r=${CODE}&g=mafia`])
      expect(parseAppLink(u, HOME), u).toEqual({ game: 'mafia', code: CODE });
  });

  it('is not interested in anything else', () => {
    for (const u of ['', HOME, 'shpyhun://join', `https://evil.example/shpyhun/#r=${CODE}&g=spy`, `http://games.example/shpyhun/#r=${CODE}&g=spy`, `${HOME}?x=1#r=${CODE}&g=spy`, `shpyhun://settings/#r=${CODE}&g=spy`, `javascript:alert(1)#r=${CODE}&g=spy`, `${HOME}#top`, `${HOME}#r=${CODE}&g=spy${'x'.repeat(500)}`])
      expect(parseAppLink(u, HOME), u).toBeNull();
    expect(parseAppLink(`${HOME}#r=${CODE}&g=spy`, null)).toBeNull();
  });

  it('builds an intent whose data is such a link', () => {
    const [data, rest] = appIntent('bunker', CODE).split('#Intent;');
    expect(parseAppLink(data!.replace('intent://', 'shpyhun://'), null)).toEqual({ game: 'bunker', code: CODE });
    expect(rest).toMatch(/^scheme=shpyhun;package=com\.volodymyrholovan\.shpyhun;S\.browser_fallback_url=https%3A%2F%2F[^;]+;end$/);
  });
});
