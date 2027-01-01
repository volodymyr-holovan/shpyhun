/** The built-in sets of the German Spy, in the order the library shows them: made for Germans, not translated. */
import type { SpyContent } from '../../data/builtin';
import { NEAR_PAIRS } from './near';

// Bundled at build time; validated by scripts/check-content.mjs.
const files = import.meta.glob<SpyContent['modules'][number]>('./*.json', { eager: true, import: 'default' });

export const de: SpyContent = {
  modules: Object.values(files),
  // Ids: their German titles are spy.logic.tags (TAG_KEYS in data/builtin.ts).
  tags: ['місця', 'тварини', 'країни', 'їжа', 'інше'],
  order: [
    'de-orte-klassisch',
    'de-orte-stadt',
    'de-orte-abenteuer',
    'de-orte-alltag',
    'de-orte-deutschland',
    'de-orte-europa',
    'de-tiere-wild',
    'de-tiere-hof',
    'de-tiere-wasser',
    'de-tiere-klein',
    'de-laender-europa',
    'de-laender-welt',
    'de-staedte-deutschland',
    'de-staedte-welt',
    'de-essen-deutsch',
    'de-essen-welt',
    'de-essen-suess',
    'de-typisch-deutsch',
    'de-berufe',
    'de-sport-hobby',
    'de-maerchen',
    'de-weltall',
    'de-feste',
    'de-verkehr',
  ],
  start: ['de-orte-klassisch', 'de-orte-stadt'],
  pairs: NEAR_PAIRS,
};
