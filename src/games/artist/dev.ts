/** Dev-only test hook (src/main.tsx adds it to window.__shpyhun): the app's own modules of this game. */
import * as astore from './state/store';
import * as aengine from './logic/engine';
import * as athemes from './logic/themes';

export const devHook = () => ({ astore, aengine, athemes });
