/** Dev-only test hook (src/main.tsx adds it to window.__shpyhun): the app's own modules of this game. */
import * as wstore from './state/store';
import * as wgame from './logic/game';
import * as wwords from './logic/words';

export const devHook = () => ({ wstore, wgame, wwords });
