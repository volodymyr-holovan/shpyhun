/** A file of its own: no other test may have switched languages before (src/core/i18n). */
import { expect, it } from 'vitest';
import { setLanguage, t } from '../../src/core/i18n';

it('gives a game without the other language all its Ukrainian words back after a switch there and back', async () => {
  await import('../../src/games/fibs/i18n');
  const said = () => [t('fibs.count', { n: 1, total: 3 }), t('fibs.home.rules'), t('spy.title')];
  const before = said();
  expect(before[0]).toMatch(/^Факт 1/);
  expect(await setLanguage('de')).toBe(true);
  expect(t('fibs.count', { n: 1, total: 3 })).toBe(before[0]); // no German yet: the Ukrainian is there
  await setLanguage('uk');
  expect(said()).toEqual(before);
});
