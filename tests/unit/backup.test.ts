/** src/backup.ts: one file for every game, readable by versions that knew only «Шпигун», and safe to open. */
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { applyBackup, makeBackup, readBackup } from '../../src/backup';
import { bootApp, resetApp } from '../../src/boot';
import * as spy from '../../src/games/spy/state/store';
import * as mafia from '../../src/games/mafia/state/store';
import * as tlumach from '../../src/games/tlumach/state/store';
import { favourites } from '../../src/core/state/games';
import { GAMES, wakeAll } from '../../src/games/registry';

type Json = Record<string, unknown>;
const parsed = (): Json => JSON.parse(makeBackup()) as Json;
const games = (j: Json): Json => j['games'] as Json;

beforeAll(async () => {
  await bootApp();
  await wakeAll();
});
beforeEach(async () => resetApp());

describe('the backup of every game', () => {
  it('keeps Spy at the top level and every other game under `games`', () => {
    const j = parsed();
    expect(j['format']).toBe(spy.BACKUP_FORMAT);
    expect(j).toHaveProperty('setup');
    expect(Object.keys(games(j)).sort()).toEqual(GAMES.map((g) => g.id).filter((id) => id !== 'spy').sort());
  });

  it('round trip: setups come back after everything was reset, a running game does not travel', async () => {
    spy.patchSetup({ count: 17 });
    mafia.patchSetup({ count: 13 });
    mafia.startGame();
    const text = makeBackup();
    const want = { mafia: mafia.setup.value, tlumach: tlumach.setup.value };
    expect(text).not.toContain('"alive"');
    await resetApp();
    expect(mafia.setup.value.count).not.toBe(13);
    applyBackup(readBackup(text)!);
    expect(spy.setup.value.count).toBe(17);
    expect(mafia.setup.value).toEqual(want.mafia);
    expect(tlumach.setup.value).toEqual(want.tlumach);
    expect(mafia.game.value).toBeNull();
  });

  it('a file from before 1.6 has no `games`: Spy comes back, the rest is left alone', () => {
    spy.patchSetup({ count: 9 });
    const old = parsed();
    delete old['games'];
    mafia.patchSetup({ count: 21 });
    spy.patchSetup({ count: 4 });
    const b = readBackup(JSON.stringify(old))!;
    expect(b.games).toEqual({});
    applyBackup(b);
    expect(spy.setup.value.count).toBe(9);
    expect(mafia.setup.value.count).toBe(21);
  });

  it('damaged or hostile parts never throw and leave only usable setups', () => {
    mafia.patchSetup({ count: 11 });
    for (const bad of [null, 1, 'x', [], {}, { setup: 'x' }, { setup: { count: 1e9 } }, { setup: [] , modules: [{}] }]) {
      const j = parsed();
      j['games'] = { mafia: bad, bunker: bad, tlumach: bad, chess: { setup: {} }, __proto__x: bad };
      const b = readBackup(JSON.stringify(j))!;
      expect(b.games).not.toHaveProperty('chess');
      expect(() => applyBackup(b)).not.toThrow();
      expect(mafia.setup.value.count).toBeLessThanOrEqual(30);
      expect(tlumach.setup.value.teams.length).toBeGreaterThanOrEqual(2);
    }
    const j = JSON.stringify(parsed()).replace(/"games":\{/, '"games":{"__proto__":{"polluted":1},');
    applyBackup(readBackup(j)!);
    expect(({} as Json)['polluted']).toBeUndefined();
  });

  it('brings the favourites, and leaves them alone when the file knows none', () => {
    favourites.value = ['artist', 'spy'];
    const text = makeBackup();
    favourites.value = ['mafia'];
    applyBackup(readBackup(text)!);
    expect(favourites.value).toEqual(['artist', 'spy']);
    const old = JSON.parse(text) as Json;
    delete old['favourites'];
    applyBackup(readBackup(JSON.stringify(old))!);
    expect(favourites.value).toEqual(['artist', 'spy']);
    applyBackup(readBackup(JSON.stringify({ ...old, favourites: [1, '../x', 'bunker'] }))!);
    expect(favourites.value).toEqual(['bunker']);
  });

  it('a file that is not ours is refused', () => {
    for (const bad of ['', '{', 'null', '[]', '{"games":{}}']) expect(readBackup(bad)).toBeNull();
  });
});
