/** The web version's address, for links that open on any phone. */
import { cleanAddress } from './link';
import { inNativeShell } from './platform';

/** VITE_PUBLIC_URL at build time (docs/RELEASING.md, "The web version"); null while there is none. */
export const PUBLIC_ADDRESS = cleanAddress(import.meta.env.VITE_PUBLIC_URL);

/**
 * The address room links start with: the configured one, else the page's own on the web. Null in
 * the installed app of a build without a public address: it then shares the code only.
 */
export function shareAddress(): string | null {
  return PUBLIC_ADDRESS ?? (inNativeShell() ? null : cleanAddress(location.origin + location.pathname));
}
