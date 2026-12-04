/** Screens of «Мафія». Names are namespaced `mafia/…` (see src/core/ui/nav.ts). */
export type MafiaRoute =
  | { name: 'mafia/home' }
  | { name: 'mafia/setup' }
  | { name: 'mafia/roles'; role?: string }
  | { name: 'mafia/rules' }
  | { name: 'mafia/game' };
