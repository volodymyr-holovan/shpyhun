/** A file of its own: no other test may have switched languages before (src/core/i18n). */
import { expect, it, vi } from 'vitest';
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

it('takes along a game that came while the switch was being fetched', async () => {
  vi.resetModules();
  const i18n = await import('../../src/core/i18n');
  let free = () => {};
  const network = new Promise<void>((done) => (free = done));
  void i18n.perLanguage<string>({ uk: 'u', de: () => network.then(() => 'd') }, () => {}).load();
  const switching = i18n.setLanguage('de');
  const { words } = await import('../../src/games/codenames/logic/words');
  await import('../../src/games/codenames/i18n');
  const ukrainian = [words.value[0], i18n.t('codenames.home.rules')];
  free();
  await switching;
  expect(i18n.locale.value).toBe('de');
  expect([words.value[0], i18n.t('codenames.home.rules')]).not.toEqual(ukrainian);
  expect(words.value.join('')).not.toMatch(/[а-яіїєґ]/i);
});
