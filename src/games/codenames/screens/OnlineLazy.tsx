import { lazyOnline } from '../../../core/ui/lazy-online';

/** The online screens (core/ui/lazy-online.tsx): never part of the offline bundle. */
export const { OnlineLazy, onlinePreview } = lazyOnline('codenames', () => import('../online/screens/Online').then((m) => m.loadOnline()));
