/** The built-in sets of the Ukrainian Spy, in the order the library shows them (docs/content/). */
import type { SpyContent } from '../../data/builtin';
import { NEAR_PAIRS } from './near';

// Bundled at build time; validated by scripts/check-content.mjs.
const files = import.meta.glob<SpyContent['modules'][number]>('./*.json', { eager: true, import: 'default' });

export const uk: SpyContent = {
  modules: Object.values(files),
  tags: ['місця', 'тварини', 'країни', 'їжа', 'інше'],
  order: [
    'places-classic',
    'places-city',
    'places-adventure',
    'places-ukraine',
    'animals-wild',
    'animals-home',
    'animals-sea',
    'animals-birds-insects',
    'countries-europe',
    'countries-world',
    'cities-world',
    'food-dishes',
    'food-ukrainian',
    'food-sweets',
    'jobs',
    'hobbies-sport',
    'fairy-tales',
    'space',
    'holidays-events',
    'transport',
  ],
  start: ['places-classic', 'places-city'],
  pairs: NEAR_PAIRS,
};
