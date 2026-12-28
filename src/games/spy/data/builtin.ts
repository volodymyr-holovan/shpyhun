import { t, type TextKey } from '../../../core/i18n';
import type { Difficulty } from '../logic/modules';

export interface BuiltinModule {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly tag: string;
  /** 1 easy, 2 medium, 3 hard (validated by scripts/check-content.mjs). */
  readonly difficulty: Difficulty;
  readonly locations: readonly string[];
}

// Bundled at build time; validated by scripts/check-content.mjs.
const files = import.meta.glob<BuiltinModule>('../content/uk/*.json', { eager: true, import: 'default' });

/** Display order of groups; modules inside a group keep this file order. */
const TAG_ORDER = ['місця', 'тварини', 'країни', 'їжа', 'інше'];
export const PREFERRED = [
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
];

function rank(m: BuiltinModule): [number, number, string] {
  const t = TAG_ORDER.indexOf(m.tag);
  const p = PREFERRED.indexOf(m.id);
  return [t === -1 ? TAG_ORDER.length : t, p === -1 ? PREFERRED.length : p, m.name];
}

export const BUILTIN_MODULES: readonly BuiltinModule[] = Object.freeze(
  Object.values(files)
    .map((m) => Object.freeze({ ...m, locations: Object.freeze(m.locations.slice()) }))
    .sort((a, b) => {
      const ra = rank(a);
      const rb = rank(b);
      return ra[0] - rb[0] || ra[1] - rb[1] || ra[2].localeCompare(rb[2], 'uk');
    }),
);

/**
 * Content tag → message key. Tags ('місця', 'свої' …) are data ids stored in the content
 * files and in the library (not translated); only their labels come from the catalog.
 */
const TAG_KEYS = {
  місця: 'spy.logic.tags.places',
  тварини: 'spy.logic.tags.animals',
  країни: 'spy.logic.tags.countries',
  їжа: 'spy.logic.tags.food',
  інше: 'spy.logic.tags.other',
  свої: 'spy.logic.tags.own',
} satisfies Record<string, TextKey>;

/** Group title of a tag in the current language; an unknown tag shows as itself. */
export function tagLabel(tag: string): string {
  const key = (TAG_KEYS as Record<string, TextKey>)[tag];
  return key ? t(key) : tag;
}

/**
 * Tag → label. Each label is a getter, so reading TAG_LABELS[tag] always gives the current
 * language (and re-renders on a language change); Object.keys() still lists the tags in order.
 */
export const TAG_LABELS: Readonly<Record<string, string>> = Object.freeze(
  Object.defineProperties(
    Object.create(null) as Record<string, string>,
    Object.fromEntries(Object.keys(TAG_KEYS).map((tag) => [tag, { enumerable: true, get: () => tagLabel(tag) }])),
  ) as Record<string, string>,
);
