/**
 * State of «Зіпсований телефон» (docs/concepts/16-broken-telephone.md §9): the setup, the chain in
 * progress, the unfinished work of whoever holds the phone, and the tasks played lately.
 */
import { batch, computed, effect, signal } from '@preact/signals';
import { randomId } from '../../../core/logic/random';
import { markUsed, packDeck, unpackDeck, type Deck } from '../../../core/logic/deck';
import { isInstalled } from '../../../core/platform/platform';
import { locale, perLangKey } from '../../../core/i18n';
import { flush, schedule } from '../../../core/state/storage';
import type { Reader } from '../../../core/state/data';
import { presentNames, roster } from '../../../core/state/roster';
import { seatNames, writeSeat } from '../../../core/state/seats';
import { playersFor, rememberPeople } from '../../../core/state/table';
import { createGame, MAX_PLAYERS, MIN_PLAYERS, renameSeat, type Game, type Task } from '../logic/chain';
import { DEFAULT_SETUP, EMPTY_DRAFT, KEYS, parseDraft, parseGame, parseSeen, parseSetup, type Draft, type Seen, type TelephoneSetup } from '../logic/persist';
import type { TaskLists } from '../logic/tasks';

export const setup = signal<TelephoneSetup>(DEFAULT_SETUP);
export const game = signal<Game | null>(null);
export const draft = signal<Draft>(EMPTY_DRAFT);
/** The same in a room: a phone that reloads goes on with its drawing. */
export const roomDraft = signal<Draft>(EMPTY_DRAFT);

/** Tasks played, per language, as they were stored; the decks open with the lists. */
let stored: Record<string, Seen> = {};
let decks: { key: string; who: Deck; what: Deck } | null = null;
let readSeen: Reader | null = null;
let remember = false;

let persisting = false;

export function bootTelephone(raw: ReadonlyMap<string, string>, read: Reader): void {
  // A visit in a browser leaves nothing behind but the setup and the game (as in «Alias»).
  remember = isInstalled();
  stored = {};
  decks = null;
  readSeen = read;
  if (!remember && raw.has(KEYS.seen)) schedule(KEYS.seen, () => undefined);
  /** An old, finished or damaged chain is dropped quietly: there is nothing in it to repair. */
  const quietly = <T>(key: string, parse: (v: unknown) => T | null): T | null => {
    try {
      const text = raw.get(key);
      return text ? parse(JSON.parse(text)) : null;
    } catch {
      return null;
    }
  };
  batch(() => {
    setup.value = read(KEYS.setup, parseSetup) ?? DEFAULT_SETUP;
    const g = quietly(KEYS.game, parseGame);
    game.value = g?.phase === 'end' ? null : g;
    const d = game.value && quietly(KEYS.draft, parseDraft);
    draft.value = d?.id === g?.id && d ? d : EMPTY_DRAFT;
    roomDraft.value = quietly(KEYS.room, parseDraft) ?? EMPTY_DRAFT;
  });
  if (persisting) return;
  persisting = true;
  effect(() => {
    const v = setup.value;
    schedule(KEYS.setup, () => v);
  });
  effect(() => {
    const v = game.value;
    schedule(KEYS.game, () => v ?? undefined, 0);
  });
  effect(() => {
    const v = draft.value;
    schedule(KEYS.draft, () => (v.id ? v : undefined));
  });
  effect(() => {
    const v = roomDraft.value;
    schedule(KEYS.room, () => (v.id ? v : undefined));
  });
}

export function resetTelephone(): void {
  stored = {};
  decks = null;
  batch(() => {
    setup.value = DEFAULT_SETUP;
    game.value = null;
    draft.value = EMPTY_DRAFT;
    roomDraft.value = EMPTY_DRAFT;
  });
}

/** A backup's setup (the same parser as at boot). */
export function restoreSetup(raw: unknown): void {
  const s = parseSetup(raw);
  if (s) setup.value = s;
}

/* ─────────────────────────── Setup ─────────────────────────── */

export function patchSetup(patch: Partial<TelephoneSetup>): void {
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

/* ─────────────────────────── The tasks ─────────────────────────── */

const seenKey = (): string => perLangKey(KEYS.seen, locale.peek());

/** What has been played of the lists in use. */
export function decksOf(l: TaskLists): { who: Deck; what: Deck } {
  const key = `${seenKey()}/${l.who.length}/${l.what.length}`;
  if (decks?.key !== key) {
    const packed = (stored[seenKey()] ??= (remember && readSeen?.(seenKey(), parseSeen)) || {});
    decks = { key, who: unpackDeck(packed.who, l.who.length), what: unpackDeck(packed.what, l.what.length) };
  }
  return decks;
}

/** The task has been drawn: only now is it used up. */
export function played(l: TaskLists, at: Task['at']): void {
  const d = decksOf(l);
  markUsed(d.who, at[0]);
  markUsed(d.what, at[1]);
  const key = seenKey();
  stored[key] = { who: packDeck(d.who), what: packDeck(d.what) };
  if (remember) schedule(key, () => stored[key]);
}

/* ─────────────────────────── The game ─────────────────────────── */

/** A new chain for tonight's players. False when there are too few of them. */
export function startGame(task: Task): boolean {
  const list = players.value;
  if (list.length < MIN_PLAYERS) return false;
  const { first, sec } = setup.value;
  batch(() => {
    game.value = createGame({ players: list, first, sec, task }, Date.now(), randomId('t'));
    draft.value = EMPTY_DRAFT;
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
  batch(() => {
    game.value = next;
    if (next.step !== g.step || next.task !== g.task) draft.value = EMPTY_DRAFT;
    // Next time somebody else begins.
    if (next.phase === 'end' && g.phase !== 'end') patchSetup({ first: (g.first + 1) % g.players.length });
  });
  return true;
}

/** The work of this turn so far; what belongs to another turn is nothing. */
export function draftOf(g: Game): Draft {
  const d = draft.value;
  return d.id === g.id && d.step === g.step ? d : { ...EMPTY_DRAFT, id: g.id, step: g.step };
}
export const patchDraft = (g: Game, patch: Partial<Pick<Draft, 'text' | 'used' | 'opened'>>): void => {
  draft.value = { ...draftOf(g), ...patch };
};

/** …and in a room, by the round and its step. */
export function roomDraftOf(v: { id: string; k: number }): Draft {
  const d = roomDraft.value;
  return d.id === v.id && d.step === v.k ? d : { ...EMPTY_DRAFT, id: v.id, step: v.k };
}
export const patchRoomDraft = (v: { id: string; k: number }, patch: Partial<Pick<Draft, 'text' | 'opened'>>): void => {
  roomDraft.value = { ...roomDraftOf(v), ...patch };
};

/** A name written on the cover: for this round and the next ones. */
export function nameSeat(i: number, name: string): void {
  if (step((g) => renameSeat(g, i, name))) writeSeat(i, game.value!.players[i]!);
}

export function endGame(): void {
  batch(() => {
    game.value = null;
    draft.value = EMPTY_DRAFT;
  });
  flush();
}

/** Marked on the menu and offered on the home screen. */
export const hasUnfinished = (): boolean => game.value !== null && game.value.phase !== 'end';
