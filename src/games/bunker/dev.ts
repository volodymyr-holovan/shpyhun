/**
 * Dev-only test hook (src/main.tsx adds it to window.__shpyhun on the dev server): the app's own
 * Bunker module instances for scripts/fit-check.mjs and scripts/sweep/bunker-states.mjs.
 */
import * as bstore from './state/store';
import * as bengine from './logic/engine';
import * as boffline from './logic/offline';

export const devHook = () => ({ bstore, bengine, boffline });
