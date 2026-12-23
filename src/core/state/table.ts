/**
 * How many people are in the room tonight (key `core:table`): said once, remembered for every game.
 * A game fits the number into its own range when a new game is set up, and never writes the fitted
 * number back, so five people who look at «Мафія» are still five people in «Шпигун».
 */
import { effect, signal } from '@preact/signals';
import { schedule } from './storage';
import type { Reader } from './data';

export const PEOPLE_MAX = 99;
const KEY = 'core:table';

const parse = (raw: unknown): number | null => (typeof raw === 'number' && Number.isInteger(raw) && raw >= 1 && raw <= PEOPLE_MAX ? raw : null);

export const people = signal<number | null>(null);

let persisting = false;

export function bootTable(read: Reader): void {
  people.value = read(KEY, parse);
  if (persisting) return;
  persisting = true;
  effect(() => {
    const v = people.value;
    schedule(KEY, () => v ?? undefined);
  });
}

export function resetTable(): void {
  people.value = null;
}

/** Somebody set the number by hand. `host`: people at the table who are not dealt in (a human host). */
export function rememberPeople(players: number, host = 0): void {
  people.value = Math.min(PEOPLE_MAX, Math.max(1, Math.round(players) + host));
}

/** The number of players for a game with this range, or null when nobody has said a number yet. */
export function playersFor(min: number, max: number, host = 0): number | null {
  const n = people.value;
  return n === null ? null : Math.min(max, Math.max(min, n - host));
}
