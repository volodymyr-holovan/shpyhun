/** The testers' code and the numbers of test versions (src/core/platform/tester.ts, scripts/tester-code.mjs). */
import { pbkdf2Sync } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { isTesterCode, isTestVersion, showTesterCode } from '../../src/core/platform/tester';
import { isNewer } from '../../src/core/platform/update';

const HASH = pbkdf2Sync('K7M2P9XT4A', 'shpyhun/testers/v1', 600_000, 32, 'sha256').toString('base64');

describe('the code', () => {
  it('opens however it is written', async () => {
    for (const s of ['K7M2P-9XT4A', 'k7m2p 9xt4a', 'к7м2р9хт4а']) expect(await isTesterCode(s, HASH), s).toBe(true);
  });
  it('nothing else does', async () => {
    for (const s of ['', 'K7M2P', 'K7M2P-9XT4C', 'K7M2P-9XT4A2']) expect(await isTesterCode(s, HASH), s).toBe(false);
    expect(await isTesterCode('K7M2P-9XT4A')).toBe(false);
    expect(await isTesterCode('K7M2P-9XT4A', '')).toBe(false);
  });
  it('stands in two groups and never grows past ten', () => {
    expect(showTesterCode('k7m2p')).toBe('K7M2P');
    expect(showTesterCode('k7m2p9')).toBe('K7M2P-9');
    expect(showTesterCode('K7M2P-9XT4A 777')).toBe('K7M2P-9XT4A');
  });
});

it('a test version is newer than its release and older than the next one', () => {
  expect(isTestVersion('1.13.50')).toBe(true);
  expect(isTestVersion('1.13.4')).toBe(false);
  expect(isNewer('1.13.50', '1.13.4')).toBe(true);
  expect(isNewer('1.14.0', '1.13.99')).toBe(true);
});
