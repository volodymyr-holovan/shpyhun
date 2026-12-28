import { afterEach, describe, expect, it, vi } from 'vitest';
import { pluralCategory, tn } from '../../src/core/i18n';

/** Counted words in Ukrainian (src/core/i18n/index.ts). */
describe('counted words', () => {
  it.each([
    [0, 'локацій'],
    [1, 'локація'],
    [2, 'локації'],
    [4, 'локації'],
    [5, 'локацій'],
    [11, 'локацій'],
    [12, 'локацій'],
    [14, 'локацій'],
    [21, 'локація'],
    [22, 'локації'],
    [101, 'локація'],
    [111, 'локацій'],
    [112, 'локацій'],
    [1000, 'локацій'],
    [1.5, 'локації'],
  ])('%s → %s', (n, form) => {
    expect(tn('core.units.location', n, { bare: true })).toBe(form);
    expect(tn('core.units.location', n)).toBe(`${n} ${form}`);
  });

  describe('in a browser without Intl.PluralRules', () => {
    afterEach(() => {
      vi.unstubAllGlobals();
      vi.resetModules();
    });
    it('the same for 0…1000', async () => {
      const wanted = Array.from({ length: 1001 }, (_, n) => pluralCategory(n));
      const bare = Object.create(Intl) as typeof Intl;
      Object.defineProperty(bare, 'PluralRules', { value: undefined });
      vi.stubGlobal('Intl', bare);
      vi.resetModules();
      const mod = await import('../../src/core/i18n');
      expect(Array.from({ length: 1001 }, (_, n) => mod.pluralCategory(n))).toEqual(wanted);
    });
  });
});
