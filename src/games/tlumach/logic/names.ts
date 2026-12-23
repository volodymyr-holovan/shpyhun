/**
 * Team names (docs/concepts/11-tlumach.md §1.1): random from our own list, editable, always distinct,
 * because the shared last word asks «Хто вгадав?» with one button per team.
 */
import { cleanLine } from '../../../core/logic/text';
import { sample, type U32Source } from '../../../core/logic/random';

/** Longest team name: it must fit half of a 320 px screen. */
export const TEAM_NAME_MAX = 14;

/** Plural nouns, friendly and a little silly; at most 10 letters. */
export const TEAM_NAMES: readonly string[] = [
  'Їжаки', 'Комети', 'Бобри', 'Вареники', 'Пінгвіни', 'Бджоли', 'Дракони', 'Лінивці', 'Гарбузи', 'Акули',
  'Сови', 'Кактуси', 'Равлики', 'Хмари', 'Лами', 'Ананаси', 'Єноти', 'Піжами', 'Фікуси', 'Дельфіни',
  'Каштани', 'Чайники', 'Мамонти', 'Огірки', 'Хом’яки', 'Маяки', 'Восьминоги', 'Пончики', 'Зебри', 'Гноми',
  'Кавуни', 'Жирафи', 'Гітари', 'Панди', 'Валізи', 'Борсуки', 'Метелики', 'Самовари', 'Капці', 'Коали',
];

const lower = (s: string): string => s.toLocaleLowerCase('uk');

/** `n` distinct random names, avoiding `used`. */
export function randomNames(n: number, used: readonly string[] = [], rng?: U32Source): string[] {
  const taken = new Set(used.map(lower));
  return sample(TEAM_NAMES.filter((x) => !taken.has(lower(x))), n, rng);
}

const ours = (name: string): boolean => TEAM_NAMES.includes(name);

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
