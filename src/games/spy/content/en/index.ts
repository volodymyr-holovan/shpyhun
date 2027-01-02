/** The built-in sets of the English Spy, in the order the library shows them: made for an international table, not translated. */
import type { SpyContent } from '../../data/builtin';
import { NEAR_PAIRS } from './near';

// Bundled at build time; validated by scripts/check-content.mjs.
const files = import.meta.glob<SpyContent['modules'][number]>('./*.json', { eager: true, import: 'default' });

export const en: SpyContent = {
  modules: Object.values(files),
  // Ids: their English titles are spy.logic.tags (TAG_KEYS in data/builtin.ts).
  tags: ['місця', 'тварини', 'країни', 'їжа', 'інше'],
  order: [
    'en-places-classic',
    'en-places-city',
    'en-places-around',
    'en-places-adventure',
    'en-places-world',
    'en-places-islands',
    'en-animals-wild',
    'en-animals-farm',
    'en-animals-sea',
    'en-animals-small',
    'en-countries-europe',
    'en-countries-world',
    'en-cities-world',
    'en-food-world',
    'en-food-street',
    'en-food-sweet',
    'en-jobs',
    'en-sport-hobby',
    'en-tales',
    'en-space',
    'en-celebrations',
    'en-transport',
    'en-films',
    'en-things-home',
  ],
  start: ['en-places-classic', 'en-places-city'],
  pairs: NEAR_PAIRS,
};
