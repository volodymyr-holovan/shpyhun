/** Screens of «Бункер». Names are namespaced `bunker/…` (see src/core/ui/nav.ts). */
export type BunkerRoute =
  | { name: 'bunker/home' }
  | { name: 'bunker/setup' }
  /** The game in progress (secret as a whole, like spy/game). */
  | { name: 'bunker/game' }
  | { name: 'bunker/library' }
  | { name: 'bunker/rules' };
