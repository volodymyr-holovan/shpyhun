/** Screens of the spy game. Names are namespaced `spy/…` (see src/core/ui/nav.ts). */
export type SpyRoute =
  | { name: 'spy/home' }
  | { name: 'spy/setup' }
  | { name: 'spy/game' }
  | { name: 'spy/library' }
  | { name: 'spy/module'; id: string }
  | { name: 'spy/rules' }
  /** Online play (loaded on demand: src/games/spy/online/screens). */
  | { name: 'spy/online' };
