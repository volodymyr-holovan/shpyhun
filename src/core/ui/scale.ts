/**
 * Tablets in the Android app: lay the page out at a smaller CSS width and let the
 * WebView scale it to fit, so a 10" screen gets bigger type and targets instead of a
 * narrow phone strip in the middle. Viewport units, media queries and touch
 * coordinates all stay consistent (unlike CSS zoom, which also scales vh).
 *
 * The size is the WebView's own, in dp, from the native side (updated on every resize),
 * because inside the page the layout width is the value we set ourselves.
 */

// Android only: no viewport-fit=cover, the native side keeps the page inside the safe area
// (scripts/android-postsync.mjs).
const BASE = 'initial-scale=1';

/** Scale by the window's shorter side: phones (and split-screen halves) stay 1:1. */
export function scaleFor(width: number, height: number): number {
  const short = Math.min(width, height);
  if (!(short > 0)) return 1;
  if (short < 600) return 1;
  if (short < 720) return 1.15;
  if (short < 840) return 1.25;
  return 1.35;
}

let last = '';

export interface WindowSize {
  /** WebView size in dp: shrinks with the keyboard, so it only sets the layout width. */
  width: number;
  height: number;
  /** Window size in dp: picks the scale, steady while typing. */
  classWidth?: number;
  classHeight?: number;
}

export function setScaleSource(w: WindowSize): void {
  const meta = document.querySelector('meta[name="viewport"]');
  if (!meta || !(w.width > 0)) return;
  const z = Math.min(scaleFor(w.classWidth ?? w.width, w.classHeight ?? w.height), scaleFor(w.width, w.classHeight ?? w.height));
  // initial-scale pins the zoom to fit; the WebView scales the fixed layout width to the screen.
  const content = z === 1 ? `width=device-width, ${BASE}` : `width=${Math.floor(w.width / z)}, initial-scale=${z}`;
  if (content === last) return;
  last = content;
  meta.setAttribute('content', content);
}
