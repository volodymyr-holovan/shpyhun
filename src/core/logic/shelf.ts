/**
 * How many games are laid out (docs/concepts/17-many-games.md): the shelves of the page of games, and what
 * the chips above them leave. Pure; the page is core/screens/Games.tsx.
 */
import { KINDS, type Kind, type Tag } from '../../games/kinds';

/** Up to this many games the menu is the picture of all of them; from the next one on it is the page. */
export const FIELDS_MAX = 12;
/** The first shelf is a shortcut: never more than this, nor than a third of all there is. */
const YOURS_MAX = 6;

export interface Shelved {
  id: string;
  kind: Kind;
  tags: readonly Tag[];
  players: readonly [min: number, max: number];
}

/** A number of people, or what a text says about it: «5–6», «велика компанія» (8 and up: 99). */
export interface People {
  min: number;
  max: number;
}

export interface Filter {
  people: People | null;
  kind: Kind | null;
  /** All of them at once: «тихі» and «короткі». */
  tags: readonly Tag[];
  fav: boolean;
}

export const NO_FILTER: Filter = { people: null, kind: null, tags: [], fav: false };
export const isFiltered = (f: Filter): boolean => !!(f.people || f.kind || f.tags.length || f.fav);

/** With no upper end («велика компанія») a game is fine when it seats the least of them. */
export const seats = (g: Pick<Shelved, 'players'>, p: People): boolean => (p.max >= 99 ? g.players[1] >= p.min : p.min >= g.players[0] && p.max <= g.players[1]);

export function matches(g: Shelved, f: Filter, fav: readonly string[]): boolean {
  return (!f.people || seats(g, f.people)) && (!f.kind || g.kind === f.kind) && f.tags.every((t) => g.tags.includes(t)) && (!f.fav || fav.includes(g.id));
}

export interface Shelf<G> {
  id: 'yours' | Kind;
  games: G[];
}

/** `fav` and `last` hold ids, the newest first. */
export function shelves<G extends Shelved>(games: readonly G[], unfinished: (g: G) => boolean, fav: readonly string[], last: readonly string[]): Shelf<G>[] {
  const byId = (ids: readonly string[]) => ids.map((id) => games.find((g) => g.id === id)).filter((g) => g !== undefined);
  const yours = [...new Set([...games.filter(unfinished), ...byId(fav), ...byId(last)])].slice(0, Math.min(YOURS_MAX, Math.floor(games.length / 3)));
  const kinds: Shelf<G>[] = KINDS.map((kind) => ({ id: kind, games: games.filter((g) => g.kind === kind) }));
  return [{ id: 'yours' as const, games: yours }, ...kinds].filter((s) => s.games.length);
}

/** What is worth offering: the kinds there are, and the tags that some games have and others do not. */
export function offered(games: readonly Shelved[], tags: readonly Tag[]): { kinds: Kind[]; tags: Tag[] } {
  const has = (t: Tag) => games.filter((g) => g.tags.includes(t)).length;
  return { kinds: KINDS.filter((k) => games.some((g) => g.kind === k)), tags: tags.filter((t) => has(t) > 0 && has(t) < games.length) };
}
