/**
 * The two things the shell needs to know about a game's online play without importing it (the online code
 * is a lazy chunk: docs/concepts/07-online-ui-contract.md, «Loading»). One online screen is open at a time.
 */
import { signal } from '@preact/signals';

/** The online screen may show a secret now: no screenshots. */
export const onlineSecret = signal(false);

/** Set by the online screen: handles the system back button; false = handled (stay). */
export const onlineBack: { handle: (() => boolean) | null } = { handle: null };
