/**
 * Boot-time data access shared by the core and every game: one read of storage,
 * a reader that remembers corruption, and the storage problems the UI reports.
 */
import { signal } from '@preact/signals';
import { keepCorrupt, onStorageIssue, openStorage, type Backend, type StorageIssue } from './storage';

/** Storage problems the UI should mention (once). */
export const storageIssue = signal<StorageIssue | 'corrupt'>('none');

onStorageIssue((i) => {
  if (storageIssue.value === 'none' || i === 'unavailable') storageIssue.value = i;
});

/** Parse one stored key; a value that fails to parse is kept aside and reported, never silently lost. */
export type Reader = <T>(key: string, parse: (v: unknown) => T | null) => T | null;

export function makeReader(raw: ReadonlyMap<string, string>): { read: Reader; corrupt: () => boolean } {
  let corrupt = false;
  const read: Reader = (key, parse) => {
    const s = raw.get(key);
    if (s === undefined) return null;
    try {
      const v = parse(JSON.parse(s));
      if (v === null) {
        corrupt = true;
        keepCorrupt(key, s);
      }
      return v;
    } catch {
      corrupt = true;
      keepCorrupt(key, s);
      return null;
    }
  };
  return { read, corrupt: () => corrupt };
}

/** Open storage once and read everything. A failed read gives an empty map (storage is then memory-only). */
export async function openData(custom?: Backend): Promise<Map<string, string>> {
  return (await openStorage(custom)) ?? new Map<string, string>();
}

/* Small defensive parsers shared by every game's state module. */
export const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
export const own = (o: Record<string, unknown>, k: string): unknown => (Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined);
export const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);
export const oneOf = <T extends string | number>(v: unknown, opts: readonly T[], d: T): T => (opts.includes(v as T) ? (v as T) : d);
export const int = (v: unknown, min: number, max: number, d: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : d;
export const strArr = (v: unknown, max: number): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, max) : [];
