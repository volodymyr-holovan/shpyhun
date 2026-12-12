/**
 * The two things the offline shell needs to know about online play, without importing it
 * (the online code is a lazy chunk: docs/concepts/07-online-ui-contract.md, «Loading»).
 */
import { signal } from '@preact/signals';

/** The online screen may show a secret now (a card, the guess picker): no screenshots. */
export const onlineSecret = signal(false);

/** Set by the online screen: handles the system back button; false = handled (stay). */
export const onlineBack: { handle: (() => boolean) | null } = { handle: null };
