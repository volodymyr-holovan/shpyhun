/**
 * The people who play on this phone, shared by every game (key `roster`, from the time Spy
 * was the only game). Each game decides how many of the present people it seats.
 */
import { effect, signal } from '@preact/signals';
import { schedule } from './storage';
import { bool, isObj, own, type Reader } from './data';
import { cleanLine } from '../logic/text';
import { randomId } from '../logic/random';

export interface Person {
  id: string;
  name: string;
  present: boolean;
}

/** Longest name, in characters. */
export const NAME_MAX = 24;
/** People kept in the list (twice the largest group, so absent friends can stay listed). */
export const ROSTER_MAX = 198;
const ID_RE = /^[a-z0-9-]{1,64}$/;

export function parseRoster(raw: unknown): Person[] | null {
  if (!Array.isArray(raw)) return null;
  const out: Person[] = [];
  const seen = new Set<string>();
  for (const p of raw.slice(0, ROSTER_MAX)) {
    if (!isObj(p)) continue;
    const name = cleanLine(own(p, 'name'), NAME_MAX);
    const id = own(p, 'id');
    if (!name || typeof id !== 'string' || !ID_RE.test(id) || seen.has(id)) continue;
    seen.add(id);
    out.push({ id, name, present: bool(own(p, 'present'), true) });
  }
  return out;
}

export const roster = signal<Person[]>([]);

let persisting = false;

/** Read the list and start saving it (called once at boot, before the games). */
export function bootRoster(read: Reader): void {
  roster.value = read('roster', parseRoster) ?? [];
  if (persisting) return;
  persisting = true;
  effect(() => {
    const v = roster.value;
    schedule('roster', () => v);
  });
}

export function resetRoster(): void {
  roster.value = [];
}

export function addPerson(name: string): boolean {
  const clean = cleanLine(name, NAME_MAX);
  if (!clean || roster.value.length >= ROSTER_MAX) return false;
  roster.value = [...roster.value, { id: randomId('p-'), name: clean, present: true }];
  return true;
}

export function renamePerson(id: string, name: string): void {
  const clean = cleanLine(name, NAME_MAX);
  if (!clean) return;
  roster.value = roster.value.map((p) => (p.id === id ? { ...p, name: clean } : p));
}

export function togglePerson(id: string): void {
  roster.value = roster.value.map((p) => (p.id === id ? { ...p, present: !p.present } : p));
}

export function removePerson(id: string): { person: Person; index: number } | null {
  const index = roster.value.findIndex((p) => p.id === id);
  if (index === -1) return null;
  const person = roster.value[index]!;
  roster.value = roster.value.filter((p) => p.id !== id);
  return { person, index };
}

export function restorePerson(snap: { person: Person; index: number }): void {
  if (roster.value.some((p) => p.id === snap.person.id)) return;
  const list = roster.value.slice();
  list.splice(Math.min(snap.index, list.length), 0, snap.person);
  roster.value = list;
}

export function movePerson(id: string, delta: -1 | 1): void {
  const list = roster.value.slice();
  const i = list.findIndex((p) => p.id === id);
  const j = i + delta;
  if (i === -1 || j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j]!, list[i]!];
  roster.value = list;
}

/** Names of the present people in seating order, made unique ("Оля", "Оля 2"), at most `max`. */
export function presentNames(list: readonly Person[], max: number): string[] {
  const out: string[] = [];
  const used = new Set<string>();
  const lower = (x: string) => x.toLocaleLowerCase('uk');
  // Real names are reserved, so a suffix never collides with someone's actual name.
  const real = new Set(list.filter((p) => p.present).map((p) => lower(p.name)));
  for (const p of list) {
    if (!p.present) continue;
    let name = p.name;
    if (used.has(lower(name))) {
      let k = 2;
      while (used.has(lower(`${name} ${k}`)) || real.has(lower(`${name} ${k}`))) k++;
      name = `${name} ${k}`;
    }
    used.add(lower(name));
    out.push(name);
    if (out.length >= max) break;
  }
  return out;
}
