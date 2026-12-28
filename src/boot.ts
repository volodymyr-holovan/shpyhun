/**
 * App-wide boot and reset: storage is opened once, then the core settings and
 * every registered game read their own keys.
 */
import { flush, wipeAll, type Backend } from './core/state/storage';
import { makeReader, openData, storageIssue } from './core/state/data';
import { effect } from '@preact/signals';
import { bootSettings, resetSettings, settings } from './core/state/settings';
import { setLanguage } from './core/i18n';
import { bootRoster, resetRoster } from './core/state/roster';
import { bootTable, resetTable } from './core/state/table';
import { bootGames, resetGames } from './core/state/games';
import { bootDropped, dropped, K_SESSION } from './core/state/dropped';
import { GAMES } from './games/registry';

export async function bootApp(custom?: Backend): Promise<void> {
  const raw = await openData(custom);
  const { read, corrupt } = makeReader(raw);
  bootSettings(read);
  bootRoster(read);
  bootTable(read);
  bootGames(read);
  bootDropped(raw.get(K_SESSION));
  for (const g of GAMES) g.boot(raw, read);
  if (corrupt() && storageIssue.value === 'none') storageIssue.value = 'corrupt';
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
  flush();
}
