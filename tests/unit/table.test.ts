/** The people at the table (src/core/state/table.ts): one number for every game, fitted but never rewritten. */
import { beforeEach, describe, expect, it } from 'vitest';
import { bootTable, people, playersFor, rememberPeople, resetTable } from '../../src/core/state/table';

const boot = (raw: unknown) => bootTable(<T,>(key: string, parse: (x: unknown) => T | null) => (key === 'core:table' ? parse(raw) : null) as never);

describe('people at the table', () => {
  beforeEach(() => resetTable());

  it('is unknown until somebody says it', () => {
    expect(playersFor(3, 99)).toBeNull();
  });

  it('fits into each game without being rewritten', () => {
    rememberPeople(5);
    expect(playersFor(3, 99)).toBe(5);
    expect(playersFor(7, 16)).toBe(7);
    expect(playersFor(2, 4)).toBe(4);
    expect(people.value).toBe(5);
  });

  it('counts a human host as a person, not as a player', () => {
    rememberPeople(8, 1);
    expect(people.value).toBe(9);
    expect(playersFor(5, 20, 1)).toBe(8);
    expect(playersFor(3, 99)).toBe(9);
  });

  it('ignores a broken value from storage', () => {
    for (const bad of [0, -3, 100, 4.5, '7', null, {}, NaN]) {
      boot(bad);
      expect(people.value).toBeNull();
    }
    boot(12);
    expect(people.value).toBe(12);
  });
});
