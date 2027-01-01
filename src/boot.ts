/**
 * App-wide boot and reset: storage is opened once; the core reads its keys at once, a game when its
 * state has come (core/ui/lazy-game.tsx).
 */
import { flush, starting, wipeAll, type Backend } from './core/state/storage';
import { makeReader, openData } from './core/state/data';
import { effect } from '@preact/signals';
import { bootSettings, resetSettings, settings } from './core/state/settings';
import { setLanguage } from './core/i18n';
import { bootRoster, resetRoster } from './core/state/roster';
import { bootTable, resetTable } from './core/state/table';
import { bootGames, resetGames } from './core/state/games';
import { bootDropped, bootHushed, dropped, K_SESSION } from './core/state/dropped';
import { bootNews, newsSeen } from './core/state/news';
import { GAMES } from './games/registry';

export async function bootApp(custom?: Backend): Promise<void> {
  const raw = await openData(custom);
  const read = makeReader(raw);
  starting(raw, () => {
    bootSettings(read);
    bootRoster(read);
    bootTable(read);
    bootGames(read);
    bootDropped(raw.get(K_SESSION));
    bootHushed(read);
    for (const g of GAMES) g.boot(raw, read);
  });
  bootNews(raw, read);
  // An unfinished game is marked on the menu from the first moment; the other games come after it.
  await Promise.all(GAMES.filter((g) => g.mayContinue(raw)).map((g) => g.wake().catch(() => {})));
  // The UI language follows the setting ('system' = the phone's language when supported).
  await setLanguage(settings.value.language);
  effect(() => {
    void setLanguage(settings.value.language);
  });
}

/** "Reset everything": every game and the settings back to defaults, all stored data removed. */
export async function resetApp(): Promise<void> {
  resetSettings();
  resetRoster();
  resetTable();
  resetGames();
  dropped.value = null;
  for (const g of GAMES) g.reset();
  await wipeAll();
  newsSeen();
  flush();
}
