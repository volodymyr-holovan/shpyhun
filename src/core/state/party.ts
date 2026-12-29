/** Who plays a game that asks for a number or for names: its setup has both, and the table remembers the number. */
import { computed, type ReadonlySignal } from '@preact/signals';
import type { PeopleProps } from '../ui/people';
import { bool, int, own } from './data';
import type { Kit } from './kit';
import { presentNames, roster, NAME_MAX } from './roster';
import { seatNames, writeSeat } from './seats';
import { playersFor, rememberPeople } from './table';
import { cleanLine } from '../logic/text';

export interface PartySetup {
  useNames: boolean;
  count: number;
  /** Whose turn it is to begin the next game. */
  first: number;
}
export const parseParty = (raw: Record<string, unknown>, d: PartySetup, min: number, max: number): PartySetup => ({
  useNames: bool(own(raw, 'useNames'), d.useNames),
  count: int(own(raw, 'count'), min, max, d.count),
  first: int(own(raw, 'first'), 0, 99, d.first),
});

/** «Оля 2»: a repeated name gets a number. */
const PERSON_MAX = NAME_MAX + 4;
/** The players of a stored game: enough of them, all named, no two alike. */
export function parsePlayers(raw: unknown, min: number, max: number): string[] | null {
  if (!Array.isArray(raw) || raw.length < min || raw.length > max) return null;
  const players = raw.map((p) => cleanLine(p, PERSON_MAX));
  return players.every(Boolean) && new Set(players).size === players.length ? players : null;
}
/** The same list with another name in seat `i`; no two are alike. Null: it changes nothing. */
export function renameSeat(players: readonly string[], i: number, raw: string): string[] | null {
  const name = cleanLine(raw, NAME_MAX);
  if (!name || !players[i] || players[i] === name) return null;
  const taken = new Set(players.filter((_, k) => k !== i).map((p) => p.toLowerCase()));
  let unique = name;
  for (let k = 2; taken.has(unique.toLowerCase()); k++) unique = `${name} ${k}`;
  return players.map((p, k) => (k === i ? unique : p));
}

export interface Party {
  players: ReadonlySignal<string[]>;
  /** For the count, its sheet and the change between rounds. */
  props(): PeopleProps;
  /** A new game takes the number of people already in the room. */
  seatTable(): void;
  /** A name written on the cover: for this game and the next ones. */
  nameSeat(i: number, name: string): void;
}

export function createParty<S extends PartySetup, G extends { id: string; players: string[] }>(kit: Kit<S, G>, min: number, max: number): Party {
  const patch = kit.patchSetup as (p: Partial<PartySetup>) => void;
  const players = computed(() => (kit.setup.value.useNames ? presentNames(roster.value, max) : seatNames(kit.setup.value.count)));
  return {
    players,
    props: () => ({
      useNames: kit.setup.value.useNames,
      onUseNames: (useNames) => patch({ useNames }),
      count: players.value.length,
      min,
      max,
      onCount(count) {
        patch({ count });
        rememberPeople(kit.setup.value.count);
      },
    }),
    seatTable() {
      const n = playersFor(min, max);
      if (n !== null) patch({ count: n });
    },
    nameSeat(i, name) {
      const changed = kit.step((g) => {
        const list = renameSeat(g.players, i, name);
        return list ? { ...g, players: list } : g;
      });
      if (changed) writeSeat(i, kit.game.value!.players[i]!);
    },
  };
}
