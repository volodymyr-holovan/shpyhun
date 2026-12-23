/**
 * «Поділити гравців»: people from the phone's list dealt into the teams at random. A squad is the names
 * of one team in the order they explain; names are distinct across the table (core's presentNames).
 */
import { randInt, shuffle, type U32Source } from '../../../core/logic/random';

/** One explains, one guesses. */
export const MIN_SQUAD = 2;
/** More than this and a turn comes round too rarely (the game's own range on the menu). */
export const MAX_PEOPLE = 30;

export type Squads = string[][];

export const headcount = (s: readonly (readonly string[])[]): number => s.reduce((n, x) => n + x.length, 0);

/** Every team can play. A move by hand may leave one short for a moment. */
export const playable = (s: readonly (readonly string[])[]): boolean => s.every((x) => x.length >= MIN_SQUAD);

/** The most teams this many people can make. */
export const teamsFor = (people: number): number => Math.floor(people / MIN_SQUAD);

/** Everybody into `teams` teams at random; sizes differ by one at most, and chance decides who gets the odd one. */
export function dealSquads(names: readonly string[], teams: number, rng?: U32Source): Squads {
  const out: Squads = Array.from({ length: teams }, () => []);
  const first = randInt(teams, rng);
  shuffle(names, rng).forEach((name, i) => out[(first + i) % teams]!.push(name));
  return out;
}

/**
 * The people have changed, the teams have not: those who left are gone, a newcomer joins the smallest
 * team, and a team left short takes somebody from the largest.
 */
export function reseat(squads: readonly (readonly string[])[], names: readonly string[]): Squads {
  const here = new Set(names);
  const out = squads.map((s) => s.filter((n) => here.has(n)));
  const smallest = () => out.reduce((a, b) => (b.length < a.length ? b : a));
  const seated = new Set(out.flat());
  for (const n of names) if (!seated.has(n)) smallest().push(n);
  if (names.length >= out.length * MIN_SQUAD) {
    while (!playable(out)) smallest().push(out.reduce((a, b) => (b.length > a.length ? b : a)).pop()!);
  }
  return out;
}

/** A person goes over to the next team. The last one stays: an empty team is not a team. */
export function moveOn(squads: readonly (readonly string[])[], name: string): Squads {
  const from = squads.findIndex((s) => s.includes(name));
  if (from < 0 || squads[from]!.length < 2) return squads.map((s) => s.slice());
  const to = (from + 1) % squads.length;
  return squads.map((s, i) => (i === from ? s.filter((n) => n !== name) : i === to ? [...s, name] : s.slice()));
}
