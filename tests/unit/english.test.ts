/** What the code does for English only (docs/concepts/26-english.md). */
import { beforeAll, describe, expect, it } from 'vitest';
import { inSentence, partsHere, setLanguage, t, tn } from '../../src/core/i18n';
import { alike, holds } from '../../src/games/justone/logic/alike';
import { repeats } from '../../src/games/telephone/logic/tasks';

beforeAll(async () => {
  await import('../../src/games/spy/i18n');
  await setLanguage('en');
  await partsHere();
});

describe('hints in Just One', () => {
  it.each([
    ['cat', 'cats'], ['cat', 'cat’s'], ['baby', 'babies'], ['run', 'running'], ['sun', 'sunny'], ['glass', 'glasses'], ['sing', 'singer'], ['box', 'boxes'], ['play', 'playing'], ['bake', 'baking'], ['ice cream', 'icecream'], ['loneliness', 'lonelyness'],
  ])('%s and %s', (a, b) => expect([alike(a, b), alike(b, a)]).toEqual([true, true]));
  it.each([['cat', 'hat'], ['sun', 'son'], ['ball', 'bell'], ['chess', 'check'], ['family', 'famous'], ['queen', 'quest'], ['house', 'horse'], ['book', 'boot'], ['forest', 'forty']])('%s and %s are two', (a, b) => expect(alike(a, b)).toBe(false));
  it('a hint must not hold the word itself', () => {
    for (const [hint, word] of [['sunny', 'Sun'], ['sunflower', 'Flower'], ['toothbrush', 'Brush'], ['towers', 'Tower'], ['fishing', 'Fish']]) expect([hint, holds(hint!, word!)]).toEqual([hint, true]);
    for (const [hint, word] of [['town', 'Tower'], ['service', 'Ice'], ['train', 'Rain'], ['light', 'Lighthouse'], ['star', 'Night']]) expect([hint, holds(hint!, word!)]).toEqual([hint, false]);
  });
});

it('a word inside a sentence starts small, an abbreviation does not', () => {
  expect([inSentence('Animals'), inSentence('DJ')]).toEqual(['animals', 'DJ']);
});

it('counts people', () => {
  expect([tn('core.units.player', 1), tn('core.units.player', 5)]).toEqual(['1 player', '5 players']);
  expect(t('spy.title')).toBe('Spy');
});

it('the same thing twice is no joke', () => {
  expect(repeats('A giraffe', 'takes a photo of a giraffe')).toBe(true);
  expect(repeats('A penguin with a hat', 'fries an egg')).toBe(false);
});
