/**
 * Parsers for every stored value of «Зайвий художник» (docs/concepts/13-artist.md §7). Each returns a
 * clean value built only from own, known fields, or null when it is unusable. A game is never half-loaded.
 */
import { bool, int, isObj, oneOf, own, strArr } from '../../../core/state/data';
import { cleanLine } from '../../../core/logic/text';
import { NAME_MAX } from '../../../core/state/roster';
import type { PackedDeck } from '../../../core/logic/deck';
import { LAPS, MAX_PLAYERS, maxOdd, MIN_PLAYERS, type Game, type History, type Line, type Phase } from './engine';
import { MAX_POINTS, SIDE, type Points } from '../../../core/logic/line';

export const KEYS = { setup: 'artist:setup', game: 'artist:game', history: 'artist:history', seen: 'artist:seen' } as const;

/** A drawing from this morning is not offered in the evening. */
const GAME_MAX_AGE_MS = 12 * 60 * 60 * 1000;
const WORD_MAX = 40;
const THEME_ID = /^[a-z-]{1,24}$/;
const MAX_THEMES = 60;
/** «Оля 2»: a repeated name gets a number. */
const PERSON_MAX = NAME_MAX + 4;

export interface ArtistSetup {
  useNames: boolean;
  count: number;
  /** Odd ones; 0 = by the number of players. */
  odd: number;
  /** Lines each; 0 = by the number of players. */
  laps: number;
  /** Themes that are switched off. */
  off: string[];
}

export const DEFAULT_SETUP: ArtistSetup = { useNames: false, count: 5, odd: 0, laps: 0, off: [] };

export function parseSetup(raw: unknown): ArtistSetup | null {
  if (!isObj(raw)) return null;
  const d = DEFAULT_SETUP;
  return {
    useNames: bool(own(raw, 'useNames'), d.useNames),
    count: int(own(raw, 'count'), MIN_PLAYERS, MAX_PLAYERS, d.count),
    odd: int(own(raw, 'odd'), 0, maxOdd(MAX_PLAYERS), d.odd),
    laps: int(own(raw, 'laps'), 0, LAPS.length, d.laps),
    off: strArr(own(raw, 'off'), MAX_THEMES).filter((x) => THEME_ID.test(x)),
  };
}

/** What has been drawn of each theme. The decks themselves are checked when they are opened (`unpackDeck`). */
export function parseSeen(raw: unknown): Record<string, PackedDeck> | null {
  if (!isObj(raw)) return null;
  const known = Object.entries(raw).filter(([id, v]) => THEME_ID.test(id) && isObj(v));
  return Object.fromEntries(known.slice(0, MAX_THEMES)) as Record<string, PackedDeck>;
}

export function parseHistory(raw: unknown): History | null {
  if (!isObj(raw)) return null;
  const rounds = own(raw, 'oddRounds');
  const last = own(raw, 'lastFirst');
  return {
    oddRounds: Array.isArray(rounds) ? rounds.slice(0, 2).map((r) => strArr(r, MAX_PLAYERS).map((p) => cleanLine(p, PERSON_MAX))) : [],
    lastFirst: typeof last === 'string' ? cleanLine(last, PERSON_MAX) || null : null,
  };
}

const isInt = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;

/** A list of exactly `n` whole numbers in a range, or null. */
const ints = (raw: unknown, n: number, max: number): number[] | null => (Array.isArray(raw) && raw.length === n && raw.every((v) => isInt(v, 0, max)) ? (raw as number[]).slice() : null);

/** A line: pairs of coordinates on the sheet; an empty one is a skipped turn. */
const lineFrom = (raw: unknown): Points | null => (Array.isArray(raw) && raw.length <= MAX_POINTS * 2 && raw.length % 2 === 0 && raw.every((v) => isInt(v, 0, SIDE)) ? raw.slice() : null);

const PHASES: readonly Phase[] = ['deal', 'draw', 'talk', 'vote', 'end'];

/** Null also for a game that is too old or finished: it is dropped quietly (state/store.ts). */
export const parseGame = (raw: unknown, now = Date.now()): Game | null => parseGameOf(raw, now, lineFrom);

/** `lineOf` reads one line of the drawing, however it is written down; null when it is damaged. */
export function parseGameOf<L extends Line>(raw: unknown, now: number, lineOf: (raw: unknown) => L | null): Game<L> | null {
  if (!isObj(raw) || own(raw, 'v') !== 1) return null;
  const list = own(raw, 'players');
  if (!Array.isArray(list)) return null;
  const players = list.map((p) => cleanLine(p, PERSON_MAX));
  const n = players.length;
  if (n < MIN_PLAYERS || n > MAX_PLAYERS || players.some((p) => !p) || new Set(players).size !== n) return null;

  const createdAt = own(raw, 'createdAt');
  if (!isInt(createdAt, 0, Number.MAX_SAFE_INTEGER) || now - createdAt > GAME_MAX_AGE_MS || createdAt - now > 5 * 60_000) return null;

  const odd = own(raw, 'odd');
  if (!Array.isArray(odd) || odd.length < 1 || odd.length > maxOdd(n) || new Set(odd).size !== odd.length || !odd.every((i) => isInt(i, 0, n - 1))) return null;
  const word = cleanLine(own(raw, 'word'), WORD_MAX);
  const theme = cleanLine(own(raw, 'theme'), WORD_MAX);
  const texts = strArr(own(raw, 'texts'), 200).map((w) => cleanLine(w, WORD_MAX)).filter(Boolean);
  const themeId = own(raw, 'themeId');
  const at = own(raw, 'at');
  const of = own(raw, 'of');
  if (!word || !theme || !texts.length || typeof themeId !== 'string' || !THEME_ID.test(themeId) || !isInt(of, 1, 5000) || !isInt(at, 0, of - 1)) return null;

  const laps = own(raw, 'laps');
  const first = own(raw, 'first');
  const dealIdx = own(raw, 'dealIdx');
  const opens = ints(own(raw, 'opens'), n, 9999);
  const checks = ints(own(raw, 'checks'), n, 9999);
  const lines = own(raw, 'lines');
  if (!isInt(laps, 1, LAPS.length) || !isInt(first, 0, n - 1) || !isInt(dealIdx, 0, n - 1) || !opens || !checks) return null;
  if (!Array.isArray(lines) || lines.length > n * laps) return null;
  const drawing = lines.map(lineOf);
  if (drawing.includes(null)) return null;

  const phase = oneOf<Phase | ''>(own(raw, 'phase'), PHASES, '');
  // The phase has to agree with the drawing.
  const drawn = lines.length === n * laps;
  if (!phase || (phase === 'deal' ? lines.length > 0 : phase === 'draw' ? drawn : lines.length < n)) return null;
  const id = own(raw, 'id');
  const shownOdd = bool(own(raw, 'shownOdd'), false);
  const shownWord = bool(own(raw, 'shownWord'), false);
  return {
    v: 1,
    id: typeof id === 'string' && id ? id.slice(0, 40) : 'a',
    createdAt,
    players,
    odd: (odd as number[]).slice().sort((a, b) => a - b),
    theme,
    word,
    themeId,
    at,
    of,
    texts,
    laps,
    first,
    // Both answers open is the end, whatever is stored.
    phase: phase === 'vote' && shownOdd && shownWord ? 'end' : phase,
    dealIdx,
    opens,
    checks,
    lines: drawing as L[],
    shownOdd,
    shownWord,
  };
}
