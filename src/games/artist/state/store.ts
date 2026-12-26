/**
 * State of «Зайвий художник» (docs/concepts/13-artist.md §7): the setup, the game in progress and what
 * was drawn lately. The game is written at once on every step.
 */
import { batch, computed, effect, signal } from '@preact/signals';
import { markUsed, packDeck, unpackDeck, type Deck, type PackedDeck } from '../../../core/logic/deck';
import { isInstalled } from '../../../core/platform/platform';
import { flush, schedule } from '../../../core/state/storage';
import type { Reader } from '../../../core/state/data';
import { presentNames, roster } from '../../../core/state/roster';
import { seatNames, writeSeat } from '../../../core/state/seats';
import { playersFor, rememberPeople } from '../../../core/state/table';
import { autoLaps, autoOdd, clampOdd, createGame, EMPTY_HISTORY, MAX_PLAYERS, MIN_PLAYERS, renameSeat, type Game, type History, type Theme } from '../logic/engine';
import { DEFAULT_SETUP, KEYS, parseGame, parseHistory, parseSeen, parseSetup, type ArtistSetup } from '../logic/persist';

export const setup = signal<ArtistSetup>(DEFAULT_SETUP);
export const game = signal<Game | null>(null);
export const history = signal<History>(EMPTY_HISTORY);

/** What has been drawn, a deck per theme; `stored` are those not opened yet. */
let stored: Record<string, PackedDeck> = {};
let decks = new Map<string, Deck>();
let remember = false;

let persisting = false;

export function bootArtist(raw: ReadonlyMap<string, string>, read: Reader): void {
  // A visit in a browser leaves nothing behind but the setup and the game (as in «Alias»).
  remember = isInstalled();
  stored = (remember && read(KEYS.seen, parseSeen)) || {};
  decks = new Map();
  if (!remember && raw.has(KEYS.seen)) schedule(KEYS.seen, () => undefined);
  batch(() => {
    setup.value = read(KEYS.setup, parseSetup) ?? DEFAULT_SETUP;
    history.value = read(KEYS.history, parseHistory) ?? EMPTY_HISTORY;
    // An old, finished or damaged drawing is dropped quietly: there is nothing in it to repair.
    let g: Game | null = null;
    try {
      const text = raw.get(KEYS.game);
      g = text ? parseGame(JSON.parse(text)) : null;
    } catch {
      g = null;
    }
    game.value = g?.phase === 'end' ? null : g;
  });
  if (persisting) return;
  persisting = true;
  effect(() => {
    const v = setup.value;
    schedule(KEYS.setup, () => v);
  });
  effect(() => {
    const v = history.value;
    schedule(KEYS.history, () => v);
  });
  effect(() => {
    const v = game.value;
    schedule(KEYS.game, () => v ?? undefined, 0);
  });
}

export function resetArtist(): void {
  stored = {};
  decks = new Map();
  batch(() => {
    setup.value = DEFAULT_SETUP;
    history.value = EMPTY_HISTORY;
    game.value = null;
  });
}

/** A backup's setup (the same parser as at boot). */
export function restoreSetup(raw: unknown): void {
  const s = parseSetup(raw);
  if (s) setup.value = s;
}

/* ─────────────────────────── Setup ─────────────────────────── */

export function patchSetup(patch: Partial<ArtistSetup>): void {
  setup.value = parseSetup({ ...setup.value, ...patch })!;
}

export function setCount(count: number): void {
  patchSetup({ count });
  rememberPeople(setup.value.count);
}

/** A new game takes the number of people already in the room. */
export function seatTable(): void {
  const n = playersFor(MIN_PLAYERS, MAX_PLAYERS);
  if (n !== null) patchSetup({ count: n });
}

export const players = computed<string[]>(() => (setup.value.useNames ? presentNames(roster.value, MAX_PLAYERS) : seatNames(setup.value.count)));
const size = (): number => Math.max(MIN_PLAYERS, players.value.length);
export const oddNow = computed(() => (setup.value.odd ? clampOdd(setup.value.odd, size()) : autoOdd(size())));
export const lapsNow = computed(() => setup.value.laps || autoLaps(size()));

/* ─────────────────────────── The game ─────────────────────────── */

export function deckOf(id: string, size: number): Deck {
  let d = decks.get(id);
  if (d?.size !== size) decks.set(id, (d = unpackDeck(stored[id], size)));
  return d;
}

/** For tests. */
export const memory = (): ReadonlyMap<string, Deck> => decks;

/** Everybody has seen their card and the drawing begins: only now is the subject used up. */
export function played(g: Pick<Game, 'themeId' | 'of' | 'at'>): void {
  markUsed(deckOf(g.themeId, g.of), g.at);
  if (remember) schedule(KEYS.seen, () => ({ ...stored, ...Object.fromEntries([...decks].map(([id, d]) => [id, packDeck(d)])) }));
}

/** Deal a new subject to tonight's players. False when there are too few of them. */
export function startGame(themes: readonly Theme[]): boolean {
  if (players.value.length < MIN_PLAYERS) return false;
  const r = createGame({ players: players.value, odd: oddNow.value, laps: lapsNow.value, themes }, history.value, Date.now(), undefined, (x) => deckOf(x.id, x.words.length));
  batch(() => {
    history.value = r.history;
    game.value = r.game;
  });
  flush();
  return true;
}

/** One step of the game; false when it changed nothing. */
export function step(fn: (g: Game) => Game): boolean {
  const g = game.value;
  if (!g) return false;
  const next = fn(g);
  if (next === g) return false;
  game.value = next;
  if (g.phase === 'deal' && next.phase === 'draw') played(next);
  return true;
}

/** A name written on the cover: for this round and the next ones. */
export function nameSeat(i: number, name: string): void {
  const before = game.value?.players[i];
  if (!step((g) => renameSeat(g, i, name))) return;
  const after = game.value!.players[i]!;
  writeSeat(i, after);
  // The rounds this seat has played keep counting for the next deals.
  const same = (p: string) => (p === before ? after : p);
  const h = history.value;
  history.value = { ...h, oddRounds: h.oddRounds.map((r) => r.map(same)), lastFirst: h.lastFirst && same(h.lastFirst) };
}

export function endGame(): void {
  game.value = null;
  flush();
}

/** Marked on the menu and offered on the home screen. */
export const hasUnfinished = (): boolean => game.value !== null && game.value.phase !== 'end';
