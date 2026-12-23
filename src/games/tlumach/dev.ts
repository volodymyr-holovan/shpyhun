/** Dev-only test hook (src/main.tsx adds it to window.__shpyhun): the app's own Alias modules. */
import * as tstore from './state/store';
import * as tengine from './logic/engine';

export const devHook = () => ({ tstore, tengine });
