/** Dev-only test hook (src/main.tsx adds it to window.__shpyhun): the app's own modules of this game. */
import * as jstore from './state/store';
import * as jgame from './logic/game';
import * as jwords from './logic/words';

export const devHook = () => ({ jstore, jgame, jwords });
