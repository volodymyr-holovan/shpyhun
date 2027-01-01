/**
 * A game comes to the phone in its own time. The menu needs a name, a picture and whether something is
 * unfinished, and an old phone should not read thirty games to draw that. So the start brings only
 * src/games/<id>/index.tsx; the saved state is a chunk, the screens and their CSS are another, and
 * main.tsx fetches them game by game right after the first paint. By the time a finger lands on a field
 * its game is there. A game with something unfinished is the exception: its state comes before the menu
 * is drawn (boot.ts), so that nothing on it changes afterwards.
 */
import { signal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { route, type Route } from './nav';
import { onlineBack, onlineSecret } from './online-flag';
import { makeReader, type Reader } from '../state/data';
import { readStored, starting } from '../state/storage';
import { Button, Screen, TopBar } from './components';
import { partsHere, t } from '../i18n';

export interface GameScreens {
  render(route: Route): ComponentChildren | null;
  /** Back gesture guard (e.g. "leave the round?"). Return true to allow leaving. */
  backGuard?(): boolean;
}

export interface LazyScreens {
  /** Fetch the chunk; resolves when the screens can be drawn (or could not be fetched). */
  load(): Promise<void>;
  render(route: Route): ComponentChildren | null;
  backGuard(): boolean;
}

export function lazyScreens(game: string, fetch: () => Promise<{ screens: GameScreens }>): LazyScreens {
  const ready = signal<GameScreens | null>(null);
  const failed = signal(false);
  let pending: Promise<void> | null = null;
  const load = () =>
    (pending ??= fetch().then(
      async (m) => {
        await partsHere(); // the game's words, if they are not Ukrainian
        failed.value = false;
        ready.value = m.screens;
      },
      () => {
        pending = null;
        failed.value = true;
      },
    ));

  function Waiting() {
    void load();
    return (
      <Screen name="wait" game={game} bright>
        <TopBar />
        {failed.value && (
          <>
            <p class="lead">{t('core.common.loadFailed')}</p>
            <Button kind="primary" onClick={() => location.reload()}>{t('core.common.reload')}</Button>
          </>
        )}
      </Screen>
    );
  }

  return {
    load,
    render: (r) => (ready.value ? ready.value.render(r) : <Waiting />),
    backGuard: () => ready.value?.backGuard?.() ?? true,
  };
}

/* ─────────────────────────── A whole game ─────────────────────────── */

/** What the shell asks a game's saved state (src/games/<id>/state/index.ts). */
export interface GameState {
  /** Read this game's saved data and start persisting it; again with other data in tests. */
  boot(raw: ReadonlyMap<string, string>, read: Reader): void;
  /** A started game waits to be continued. */
  hasUnfinished(): boolean;
  /** Secret information is on this screen of the one-phone game now. Reads signals: it may change without a change of route. */
  isSecret(route: Route): boolean;
  /**
   * What a backup keeps of this game: its setup and the player's own sets, never a game in progress.
   * Spy has none here: its part stands at the top level of the file, where versions before 1.6 read it.
   */
  backup?(): unknown;
  /** Take a backup's part back. The value comes from a file: parse it as defensively as at boot. */
  restore?(raw: unknown): void;
  /** «Reset everything»: this game's state back to defaults (storage is wiped by the core). */
  reset(): void;
}

export interface LazyGame {
  boot(raw: ReadonlyMap<string, string>, read: Reader): void;
  mayContinue(raw: ReadonlyMap<string, string>): boolean;
  wake(): Promise<void>;
  hasUnfinished(): boolean;
  isSecret(route: Route): boolean;
  backup(): unknown;
  restore(raw: unknown): void;
  reset(): void;
  load(): Promise<void>;
  render(route: Route): ComponentChildren | null;
  backGuard(): boolean;
}

/** `saved`: the storage key of a game in progress. */
export function lazyGame(id: string, from: { saved: string; state: () => Promise<{ state: GameState }>; screens: () => Promise<{ screens: GameScreens }> }): LazyGame {
  const awake = signal<GameState | null>(null);
  let booted = false;
  let waking: Promise<void> | null = null;
  const wake = () =>
    (waking ??= from.state().then(
      async ({ state }) => {
        await partsHere(); // what is saved is checked against words and cards: those of the language in use
        if (booted) {
          // What is saved now, not what was there when the app started: it may have slept for hours.
          const raw = await readStored('');
          starting(raw, () => state.boot(raw, makeReader(raw)));
        }
        awake.value = state;
      },
      (e: unknown) => {
        waking = null; // no network: the next one who asks tries again
        throw e;
      },
    ));
  const here = (): GameState => {
    if (!awake.value) throw new Error(`${id} is asleep`);
    return awake.value;
  };
  const lazy = lazyScreens(id, async () => (await Promise.all([from.screens(), wake()]))[0]);
  const online = `${id}/online`;
  return {
    boot(raw, read) {
      const state = awake.peek();
      if (state) state.boot(raw, read);
      booted = true;
    },
    mayContinue: (raw) => raw.has(from.saved),
    wake,
    hasUnfinished: () => awake.value?.hasUnfinished() ?? false,
    // Asleep, it has no screen to show anything on.
    isSecret: (r) => (r.name === online ? onlineSecret.value : (awake.value?.isSecret(r) ?? false)),
    backup: () => here().backup?.(),
    restore: (raw) => here().restore?.(raw),
    // Asleep, it will find an empty storage when it wakes.
    reset: () => awake.peek()?.reset(),
    load: lazy.load,
    render: lazy.render,
    backGuard: () => (route.value.name === online ? (onlineBack.handle?.() ?? true) : lazy.backGuard()),
  };
}
