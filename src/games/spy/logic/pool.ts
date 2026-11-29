import { dedupeKey } from '../../../core/logic/text';

export interface PoolItem {
  /** Display text, e.g. "Підводний човен". */
  text: string;
  /** Normalised key: duplicates, history, disabled built-in locations. */
  key: string;
  /** Every selected module that contains this location (first = first selected). */
  moduleIds: string[];
}

export interface PoolModule {
  id: string;
  locations: readonly string[];
  /** Keys switched off by the user (built-ins only). */
  disabled?: ReadonlySet<string>;
}

/** Union of the modules' locations, unique by key; remembers every module that has each one. */
/** Locations that can never be dealt: they would look exactly like the spy card. */
const RESERVED_KEYS = new Set([dedupeKey('Ти шпигун'), dedupeKey('Шпигун'), dedupeKey('Ти — шпигун')]);

export function buildPool(modules: readonly PoolModule[]): PoolItem[] {
  const byKey = new Map<string, PoolItem>();
  const pool: PoolItem[] = [];
  for (const m of modules) {
    for (const text of m.locations) {
      const key = dedupeKey(text);
      // A location that reads like the spy card would fake it for every civilian.
      if (!key || RESERVED_KEYS.has(key) || m.disabled?.has(key)) continue;
      const hit = byKey.get(key);
      if (hit) {
        if (!hit.moduleIds.includes(m.id)) hit.moduleIds.push(m.id);
        continue;
      }
      const item: PoolItem = { text, key, moduleIds: [m.id] };
      byKey.set(key, item);
      pool.push(item);
    }
  }
  return pool;
}

export type PoolHealth = 'empty' | 'tooSmall' | 'small' | 'ok' | 'large';

/** < 2 → no game; < 8 → the spy has it easy; > 40 → the spy has it hard. */
export function poolHealth(size: number): PoolHealth {
  if (size === 0) return 'empty';
  if (size < 2) return 'tooSmall';
  if (size < 8) return 'small';
  if (size > 40) return 'large';
  return 'ok';
}

const collator = typeof Intl !== 'undefined' ? new Intl.Collator('uk', { sensitivity: 'base', numeric: true }) : null;

/** Ukrainian alphabetical order (Є, І, Ї, Ґ in their proper places). */
export function sortUk(items: readonly string[]): string[] {
  return items.slice().sort((a, b) => (collator ? collator.compare(a, b) : a.localeCompare(b)));
}

/** Search-friendly key: like dedupeKey but also ignores apostrophes typed or not. */
export function searchKey(s: string): string {
  return dedupeKey(s).replace(/['`ʼ]/g, '');
}
