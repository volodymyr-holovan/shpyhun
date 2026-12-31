/** Dev-only test hook (src/main.tsx adds it to window.__shpyhun): the app's own modules of this game. */
import * as fstore from './state/store';
import * as fgame from './logic/game';
import * as ffacts from './logic/facts';

export const devHook = () => ({ fstore, fgame, ffacts });
