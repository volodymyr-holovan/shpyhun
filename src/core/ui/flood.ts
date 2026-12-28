/**
 * The one large movement in the app: a field of the menu grows into its game. It is one flat field of
 * the game's colour, moved by a transform and nothing else: no picture of the page is taken (a view
 * transition took two of the whole screen and blended them on every frame, which without a graphics
 * card or on an old phone lost ten frames in a row, and swallowed the taps meanwhile). The game stands
 * under the field the moment it covers the screen. With reduced motion it is a cut.
 */
import { route } from './nav';

const GROW_MS = 150;

let going = false;

/**
 * `ready`: the game's screens are fetched (at once, except in the first moments after a cold start).
 * Whoever has gone somewhere else meanwhile (a room link, the settings, «back») is left there.
 */
export async function flood(from: HTMLElement, ready: () => Promise<void>, go: () => void): Promise<void> {
  if (going) return; // a second tap while the first one grows
  going = true;
  const start = route.value;
  let field: HTMLElement | null = null;
  try {
    const fetched = ready();
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const r = from.getBoundingClientRect();
      field = document.createElement('div');
      field.className = 'flood';
      field.style.backgroundColor = getComputedStyle(from).backgroundColor;
      document.body.append(field);
      const box = field.getBoundingClientRect();
      const small = `translate(${r.left}px, ${r.top}px) scale(${r.width / box.width}, ${r.height / box.height})`;
      const grown = field.animate([{ transform: small }, { transform: 'none' }], { duration: GROW_MS, easing: 'cubic-bezier(0.3, 0.6, 0.3, 1)' });
      // Never hang on an animation that the browser drops (a page put away meanwhile).
      await Promise.race([grown.finished.catch(() => {}), new Promise((ok) => setTimeout(ok, GROW_MS * 3))]);
    }
    await fetched;
    if (route.value !== start) return;
    go();
    // Preact renders in a microtask; the new screen is there on the next turn, in the same frame.
    if (field) await new Promise((ok) => setTimeout(ok, 0));
  } finally {
    going = false;
    field?.remove();
  }
}
