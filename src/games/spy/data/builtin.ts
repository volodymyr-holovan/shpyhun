import { signal } from '@preact/signals';
import { compareText, perLanguage, t, type TextKey } from '../../../core/i18n';
import { uk } from '../content/uk';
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

/** What one language brings to the game: its own sets and words, not translated ones (docs/I18N.md, «Content»). */
export interface SpyContent {
  /** Ids are for ever: players' choices and backups name them. Ukrainian ones are plain, others begin with `<lang>-`. */
  readonly modules: readonly BuiltinModule[];
  /** The groups of the library, in order. A tag without a message of its own (TAG_KEYS) is its own title. */
  readonly tags: readonly string[];
  /** The modules inside their groups, in order. */
  readonly order: readonly string[];
  /** What a new player starts with. */
  readonly start: readonly string[];
  /** «Схоже слово»: two words that share most of their associations. */
  readonly pairs: readonly (readonly [string, string])[];
}

function sorted(c: SpyContent): readonly BuiltinModule[] {
  const at = (list: readonly string[], x: string) => (list.includes(x) ? list.indexOf(x) : list.length);
  return Object.freeze(
    c.modules
      .map((m) => Object.freeze({ ...m, locations: Object.freeze(m.locations.slice()) }))
      .sort((a, b) => at(c.tags, a.tag) - at(c.tags, b.tag) || at(c.order, a.id) - at(c.order, b.id) || compareText(a.name, b.name)),
  );
}

/** The sets and words of the language in use. */
export const builtins = signal<readonly BuiltinModule[]>([]);
export const startWith = signal<readonly string[]>([]);
export const nearPairs = signal<SpyContent['pairs']>([]);

void perLanguage<SpyContent>({ uk, de: () => import('../content/de').then((m) => m.de), en: () => import('../content/en').then((m) => m.en) }, (c) => {
  builtins.value = sorted(c);
  startWith.value = c.start;
  nearPairs.value = c.pairs;
}, 'spy').load();

/** Ids of built-in sets in languages other than Ukrainian: kept in what is stored while their language is not in use. */
export const foreignId = (id: string): boolean => /^(?:de|en|ru)-/.test(id);

/** A set that came with the app, in whatever language: what is stored about it stays while another one is in use. */
export const builtinId = (id: string): boolean => foreignId(id) || uk.modules.some((m) => m.id === id);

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

/** The tag of the player's own sets. */
export const OWN_TAG = 'свої';
/** The groups in the order they are shown: the player's own first. */
export const tagOrder = (): string[] => [OWN_TAG, ...new Set(builtins.value.map((m) => m.tag))];
