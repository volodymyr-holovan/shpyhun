/**
 * What the seats are called when nobody has typed a list of names: «Гравець 1», or the name a player
 * wrote on the cover of their card. Written names stay for the evening, in every game, until the app is closed.
 */
import { signal } from '@preact/signals';
import { t } from '../i18n';

export const written = signal<readonly (string | undefined)[]>([]);

const key = (s: string): string => s.toLocaleLowerCase('uk');

/** Labels of the first `count` seats, every one different. */
export function seatNames(count: number): string[] {
  const taken = new Set<string>();
  return Array.from({ length: count }, (_, i) => {
    const own = written.value[i] ?? t('core.people.seat', { n: i + 1 });
    let name = own; // somebody may have written «Гравець 6» on seat 1
    for (let k = 2; taken.has(key(name)); k++) name = `${own} ${k}`;
    taken.add(key(name));
    return name;
  });
}

export function writeSeat(i: number, name: string): void {
  const next = written.value.slice();
  next[i] = name;
  written.value = next;
}
