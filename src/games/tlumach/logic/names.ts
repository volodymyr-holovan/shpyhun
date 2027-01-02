/**
 * Team names (docs/concepts/11-tlumach.md §1.1): random from our own list, editable, always distinct,
 * because the shared last word asks «Хто вгадав?» with one button per team.
 */
import { perLanguage } from '../../../core/i18n';
import { cleanLine } from '../../../core/logic/text';
import { sample, type U32Source } from '../../../core/logic/random';
import { TEAMS as uk } from '../content/uk/teams';

/** Longest team name: it must fit half of a 320 px screen. */
export const TEAM_NAME_MAX = 14;

/** The names we give, in the language in use (until those have come, the Ukrainian ones: the state is made with some at once and again at boot). */
let teamNames: readonly string[] = uk;
void perLanguage<readonly string[]>({ uk, de: () => import('../content/de/teams').then((m) => m.TEAMS), en: () => import('../content/en/teams').then((m) => m.TEAMS) }, (list) => void (teamNames = list), 'tlumach').load();

const lower = (s: string): string => s.toLowerCase();

/** `n` distinct random names, avoiding `used`. */
export function randomNames(n: number, used: readonly string[] = [], rng?: U32Source): string[] {
  const taken = new Set(used.map(lower));
  return sample(teamNames.filter((x) => !taken.has(lower(x))), n, rng);
}

const ours = (name: string): boolean => teamNames.includes(name);

/** Is there a name of ours to change for another one? */
export const canRedraw = (names: readonly string[]): boolean => names.some(ours);

/** «Інші назви»: new names for the ones we gave. A name somebody typed stays. */
export function redrawNames(names: readonly string[], rng?: U32Source): string[] {
  const fresh = randomNames(names.filter(ours).length, names, rng);
  return names.map((x) => (ours(x) ? fresh.pop()! : x));
}

/**
 * Rename team `i`. An empty name becomes a random one; a name another team has gets a number,
 * shortened so that it still fits.
 */
export function renameTeam(names: readonly string[], i: number, raw: string, rng?: U32Source): string[] {
  const others = names.filter((_, k) => k !== i);
  const taken = new Set(others.map(lower));
  let name = cleanLine(raw, TEAM_NAME_MAX);
  if (!name) name = randomNames(1, others, rng)[0]!;
  if (taken.has(lower(name))) {
    for (let k = 2; ; k++) {
      const next = `${[...name].slice(0, TEAM_NAME_MAX - 2).join('').trimEnd()} ${k}`;
      if (!taken.has(lower(next))) {
        name = next;
        break;
      }
    }
  }
  return names.map((x, k) => (k === i ? name : x));
}

/** Grow or shrink the list of names to `n` teams. */
export const resizeTeams = (names: readonly string[], n: number, rng?: U32Source): string[] =>
  names.length >= n ? names.slice(0, n) : [...names, ...randomNames(n - names.length, names, rng)];
