/**
 * What the state of a game on one phone has whatever the game is: its setup, the game in progress, the
 * unfinished work of whoever holds the phone (and the same for a room), and what has been played of its
 * lists. A game adds its own steps (state/store.ts); every stored value goes through the game's parsers.
 */
import { batch, effect, signal, type Signal } from '@preact/signals';
import { packDeck, unpackDeck, markUsed, type Deck, type PackedDeck } from '../logic/deck';
import { cleanLine } from '../logic/text';
import { locale, perLangKey } from '../i18n';
import { isInstalled } from '../platform/platform';
import { bool, int, isObj, own, type Reader } from './data';
import { flush, schedule } from './storage';

/** The unfinished work of a turn; it waits under the cover. */
export interface Draft {
  /** The game and the turn it belongs to. */
  id: string;
  step: number;
  /** A line for each field. */
  text: readonly string[];
  /** The cover has been opened. */
  opened: boolean;
}
const EMPTY: Draft = { id: '', step: -1, text: [], opened: false };
const FIELDS_MAX = 4;

export function parseDraft(raw: unknown, max: number): Draft | null {
  if (!isObj(raw)) return null;
  const id = own(raw, 'id');
  const text = own(raw, 'text');
  if (typeof id !== 'string' || !id || !Array.isArray(text)) return null;
  return { id: id.slice(0, 40), step: int(own(raw, 'step'), 0, 1e9, 0), text: text.slice(0, FIELDS_MAX).map((x) => cleanLine(x, max)), opened: bool(own(raw, 'opened'), false) };
}

/** A game from this morning is not offered in the evening. */
const GAME_MAX_AGE_MS = 12 * 60 * 60 * 1000;
/** `createdAt` of a stored game, or null when it is too old, from the future or no time at all. */
export function startedAt(raw: unknown, now = Date.now()): number | null {
  return typeof raw === 'number' && Number.isInteger(raw) && raw >= 0 && now - raw <= GAME_MAX_AGE_MS && raw - now <= 5 * 60_000 ? raw : null;
}

export interface KitOptions<S, G> {
  /** The game's id: the prefix of its keys. */
  id: string;
  setup: S;
  parseSetup: (raw: unknown) => S | null;
  parseGame: (raw: unknown) => G | null;
  /** The game has nothing left to go on with. */
  isOver: (g: G) => boolean;
  /** What a draft belongs to: it grows with every turn. */
  turnOf: (g: G) => number;
  /** The longest line of a draft; 0: nobody writes anything. */
  draftMax: number;
}

export interface Kit<S, G> {
  setup: Signal<S>;
  game: Signal<G | null>;
  boot(raw: ReadonlyMap<string, string>, read: Reader): void;
  reset(): void;
  restore(raw: unknown): void;
  patchSetup(patch: Partial<S>): void;
  hasUnfinished(): boolean;
  begin(g: G): void;
  end(): void;
  /** One step of the game; false when it changed nothing. */
  step(fn: (g: G) => G): boolean;
  /** The work of this turn so far; what belongs to another turn is nothing. */
  draftOf(g: G): Draft;
  patchDraft(g: G, patch: Partial<Pick<Draft, 'text' | 'opened'>>): void;
  /** The same in a room, by the round and its step: a phone that reloads goes on with what it wrote. */
  roomDraftOf(at: { id: string; step: number }): Draft;
  patchRoomDraft(at: { id: string; step: number }, patch: Partial<Pick<Draft, 'text' | 'opened'>>): void;
  clearRoomDraft(): void;
  /** What has been played of a list; `size` is how many lines it has now. */
  deck(name: string, size: number): Deck;
  played(name: string, size: number, lines: readonly number[]): void;
}

export function createKit<S extends object, G extends { id: string }>(o: KitOptions<S, G>): Kit<S, G> {
  const key = (name: string) => `${o.id}:${name}`;
  const setup = signal<S>(o.setup);
  const game = signal<G | null>(null);
  const draft = signal<Draft>(EMPTY);
  const roomDraft = signal<Draft>(EMPTY);

  /** Lists played, per language, as they were stored; a deck opens with its list. */
  let stored: Record<string, Record<string, PackedDeck>> = {};
  let decks: Record<string, Deck> = {};
  let reader: Reader | null = null;
  let remember = false;
  let persisting = false;

  const seenKey = () => perLangKey(key('seen'), locale.peek());
  const parseSeen = (raw: unknown) => (isObj(raw) ? (raw as Record<string, PackedDeck>) : null);
  const forget = () => {
    stored = {};
    decks = {};
  };
  const mine = (d: Draft, id: string, step: number): Draft => (d.id === id && d.step === step ? d : { ...EMPTY, id, step });

  const kit: Kit<S, G> = {
    setup,
    game,
    boot(raw, read) {
      // A visit in a browser leaves nothing behind but the setup and the game (as in «Alias»).
      remember = isInstalled();
      forget();
      reader = read;
      if (!remember && raw.has(key('seen'))) schedule(key('seen'), () => undefined);
      /** An old, finished or damaged game is dropped quietly: there is nothing in it to repair. */
      const quietly = <T>(name: string, parse: (v: unknown) => T | null): T | null => {
        try {
          const text = raw.get(key(name));
          return text ? parse(JSON.parse(text)) : null;
        } catch {
          return null;
        }
      };
      batch(() => {
        setup.value = read(key('setup'), o.parseSetup) ?? o.setup;
        const g = quietly('game', o.parseGame);
        game.value = g && !o.isOver(g) ? g : null;
        draft.value = (game.value && quietly('draft', (v) => parseDraft(v, o.draftMax))) || EMPTY;
        roomDraft.value = quietly('room', (v) => parseDraft(v, o.draftMax)) ?? EMPTY;
      });
      if (persisting) return;
      persisting = true;
      effect(() => {
        const v = setup.value;
        schedule(key('setup'), () => v);
      });
      effect(() => {
        const v = game.value;
        schedule(key('game'), () => v ?? undefined, 0);
      });
      if (!o.draftMax) return;
      for (const [name, s] of [['draft', draft], ['room', roomDraft]] as const) {
        effect(() => {
          const v = s.value;
          schedule(key(name), () => (v.id ? v : undefined));
        });
      }
    },
    reset() {
      forget();
      batch(() => {
        setup.value = o.setup;
        game.value = null;
        draft.value = EMPTY;
        roomDraft.value = EMPTY;
      });
    },
    restore(raw) {
      const s = o.parseSetup(raw);
      if (s) setup.value = s;
    },
    patchSetup(patch) {
      setup.value = o.parseSetup({ ...setup.value, ...patch })!;
    },
    hasUnfinished: () => game.value !== null && !o.isOver(game.value),
    begin(g) {
      batch(() => {
        game.value = g;
        draft.value = EMPTY;
      });
      flush();
    },
    end() {
      batch(() => {
        game.value = null;
        draft.value = EMPTY;
      });
      flush();
    },
    step(fn) {
      const g = game.value;
      if (!g) return false;
      const next = fn(g);
      if (next === g) return false;
      batch(() => {
        game.value = next;
        if (o.turnOf(next) !== o.turnOf(g)) draft.value = EMPTY;
      });
      return true;
    },
    draftOf: (g) => mine(draft.value, g.id, o.turnOf(g)),
    patchDraft(g, patch) {
      draft.value = { ...mine(draft.value, g.id, o.turnOf(g)), ...patch };
    },
    roomDraftOf: ({ id, step }) => mine(roomDraft.value, id, step),
    patchRoomDraft({ id, step }, patch) {
      roomDraft.value = { ...mine(roomDraft.value, id, step), ...patch };
    },
    clearRoomDraft() {
      if (roomDraft.peek().id) roomDraft.value = EMPTY;
    },
    deck(name, size) {
      const at = `${seenKey()}/${name}/${size}`;
      if (!decks[at]) {
        const packed = (stored[seenKey()] ??= (remember && reader?.(seenKey(), parseSeen)) || {});
        decks[at] = unpackDeck(packed[name], size);
      }
      return decks[at];
    },
    played(name, size, lines) {
      const d = kit.deck(name, size);
      for (const i of lines) markUsed(d, i);
      const k = seenKey();
      (stored[k] ??= {})[name] = packDeck(d);
      if (remember) schedule(k, () => stored[k]);
    },
  };
  return kit;
}
