/** Dev-only test hook (src/main.tsx adds it to window.__shpyhun): the app's own modules of this game. */
import * as pstore from './state/store';
import * as pchain from './logic/chain';
import * as psketch from './logic/sketch';
import * as ptasks from './logic/tasks';

export const devHook = () => ({ pstore, pchain, psketch, ptasks });
