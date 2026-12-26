/**
 * Online Mafia is on; a build made with VITE_MAFIA_ONLINE=0 turns it off if a serious problem turns
 * up: no door on the home screen, nothing in the rules, and room links to it end in the normal join
 * error (covered by tests/e2e/web.spec.ts).
 */
export const MAFIA_ONLINE = import.meta.env.VITE_MAFIA_ONLINE !== '0';
