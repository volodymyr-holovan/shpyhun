import { once } from '../../../core/logic/once';
import { dedupeKey } from '../../../core/logic/text';
import { t } from '../../../core/i18n';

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

/**
 * Locations that can never be dealt: they would look exactly like the spy card.
 * The Ukrainian words stay literal so this guard cannot weaken whatever the catalog says;
 * the current language's spy title and role name are added on top.
 */
const RESERVED_UK = ['Ти шпигун', 'Шпигун', 'Ти — шпигун'];

/** Latin letters that look like Cyrillic ones: «Ти шпигyн» with a Latin y must not slip past the guard. */
const LOOKALIKES: Record<string, string> = { a: 'а', c: 'с', e: 'е', i: 'і', o: 'о', p: 'р', x: 'х', y: 'у', k: 'к', m: 'м', t: 'т', h: 'н', b: 'в', 3: 'з' };
const LOOKALIKE_RE = /[aceiopxykmthb3]/g;

/** Comparison key for the reserved-word guard: dedupe key with look-alike Latin folded to Cyrillic. */
export function reservedKey(s: string): string {
  return dedupeKey(s).toLowerCase().replace(LOOKALIKE_RE, (ch) => LOOKALIKES[ch] ?? ch);
}

function reservedKeys(): Set<string> {
  const keys = new Set(RESERVED_UK.map(reservedKey));
  for (const s of [t('spy.logic.card.spyTitle'), t('spy.logic.card.spyRole')]) {
    const k = reservedKey(s);
    if (k) keys.add(k);
  }
  return keys;
}

/** Union of the modules' locations, unique by key; remembers every module that has each one. */
export function buildPool(modules: readonly PoolModule[]): PoolItem[] {
  const byKey = new Map<string, PoolItem>();
  const pool: PoolItem[] = [];
  const reserved = reservedKeys(); // per call: follows the current language
  for (const m of modules) {
    for (const text of m.locations) {
      const key = dedupeKey(text);
      // A location that reads like the spy card would fake it for every civilian.
      if (!key || reserved.has(reservedKey(text)) || m.disabled?.has(key)) continue;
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

const collator = once(() => (typeof Intl !== 'undefined' ? new Intl.Collator('uk', { sensitivity: 'base', numeric: true }) : null));

/** Ukrainian alphabetical order (Є, І, Ї, Ґ in their proper places). */
export function sortUk(items: readonly string[]): string[] {
  const by = collator();
  return items.slice().sort((a, b) => (by ? by.compare(a, b) : a.localeCompare(b)));
}

/** Search-friendly key: like dedupeKey but also ignores apostrophes typed or not. */
export function searchKey(s: string): string {
  return dedupeKey(s).replace(/['`ʼ]/g, '');
}
