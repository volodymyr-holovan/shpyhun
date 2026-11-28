export interface BuiltinModule {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly tag: string;
  readonly locations: readonly string[];
}

// Bundled at build time; validated by scripts/check-content.mjs.
const files = import.meta.glob<BuiltinModule>('../../content/modules/*.json', { eager: true, import: 'default' });

/** Display order of groups; modules inside a group keep this file order. */
const TAG_ORDER = ['місця', 'тварини', 'країни', 'їжа', 'інше'];
const PREFERRED = [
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

export const TAG_LABELS: Record<string, string> = {
  місця: 'Місця',
  тварини: 'Тварини',
  країни: 'Країни й міста',
  їжа: 'Їжа',
  інше: 'Різне',
  свої: 'Ваші модулі',
};
