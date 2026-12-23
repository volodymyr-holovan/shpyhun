/** What the fingers have just been doing: shared by the guarded buttons (deal.tsx) and the dialogs. */

/** Quick taps on one spot (an impatient finger) are one tap: the rest must not open or pass the next card. */
const MASH_MS = 300;
const MASH_PX = 48;
let lastDown = { t: -Infinity, x: 0, y: 0 };
let mashing = false;
let keyboard = false;

/** The press going on now is the second half of a double tap: it was meant for what lay here before. */
export const isMashing = (): boolean => mashing;

/** Last input was a key: move focus to a button only for keyboard users. */
export const keyboardUser = (): boolean => keyboard;

if (typeof window !== 'undefined') {
  window.addEventListener(
    'keydown',
    () => {
      keyboard = true;
      mashing = false;
    },
    true,
  );
  window.addEventListener(
    'pointerdown',
    (e) => {
      keyboard = false;
      const t = performance.now();
      mashing = t - lastDown.t < MASH_MS && Math.hypot(e.clientX - lastDown.x, e.clientY - lastDown.y) < MASH_PX;
      lastDown = { t, x: e.clientX, y: e.clientY };
    },
    true,
  );
}
