/**
 * What the offline shell needs to know about online play, without importing it
 * (the online code is a lazy chunk: docs/concepts/07-online-ui-contract.md, «Loading»).
 */
import { signal } from '@preact/signals';

/**
 * Online Mafia is on; a build made with VITE_MAFIA_ONLINE=0 turns it off if a serious problem turns
 * up: no door on the home screen, nothing in the rules, and room links to it end in the normal join
 * error (covered by tests/e2e/web.spec.ts).
 */
export const MAFIA_ONLINE = import.meta.env.VITE_MAFIA_ONLINE !== '0';

/** The online screen may show a secret now (a card, the guess picker): no screenshots. */
export const onlineSecret = signal(false);

/** Set by the online screen: handles the system back button; false = handled (stay). */
export const onlineBack: { handle: (() => boolean) | null } = { handle: null };
