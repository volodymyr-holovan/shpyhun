/**
 * A game's screens and their CSS are a chunk of their own: the menu needs only a name, a picture and
 * whether something is unfinished, and an old phone should not read four games to draw it. main.tsx
 * fetches the chunks one by one right after the first paint, so by the time a finger lands on a field
 * its game is there.
 */
import { signal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import type { Route } from './nav';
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
