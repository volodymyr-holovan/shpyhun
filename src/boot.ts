/**
 * App-wide boot and reset: storage is opened once, then the core settings and
 * every registered game read their own keys.
 */
import { flush, wipeAll, type Backend } from './core/state/storage';
import { makeReader, openData, storageIssue } from './core/state/data';
import { bootSettings, resetSettings } from './core/state/settings';
import { GAMES } from './games/registry';

export async function bootApp(custom?: Backend): Promise<void> {
  const raw = await openData(custom);
  const { read, corrupt } = makeReader(raw);
  bootSettings(read);
  for (const g of GAMES) g.boot(raw, read);
  if (corrupt() && storageIssue.value === 'none') storageIssue.value = 'corrupt';
}

/** "Reset everything": every game and the settings back to defaults, all stored data removed. */
export async function resetApp(): Promise<void> {
  resetSettings();
  for (const g of GAMES) g.reset();
  await wipeAll();
  flush();
}
