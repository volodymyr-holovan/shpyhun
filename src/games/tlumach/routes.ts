/** Screens of Alias. Names are namespaced `tlumach/…` (see src/core/ui/nav.ts). */
export type TlumachRoute =
  | { name: 'tlumach/home' }
  | { name: 'tlumach/setup' }
  /** The game in progress (secret until its end: a word may be on screen). */
  | { name: 'tlumach/game' }
  | { name: 'tlumach/rules' }
  /** Loaded on demand (online/screens). */
  | { name: 'tlumach/online' };
