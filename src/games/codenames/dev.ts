/** Dev-only test hook (src/main.tsx adds it to window.__shpyhun): the app's own modules of this game. */
import * as cstore from './state/store';
import * as cgame from './logic/game';
import * as cwords from './logic/words';

export const devHook = () => ({ cstore, cgame, cwords });
