/**
 * Finds the largest size of max, max − step, … min that fits. `fits` puts the size on the page and
 * measures. A size the browser has not drawn yet is dear (every letter is shaped anew), so the range is
 * halved each time: a long name costs six measures, not twenty. The answer (or `min`, when nothing fits)
 * is what was put on the page last. `guess` (asked for only when the largest does not fit) says where the
 * answer probably is; a good one leaves three measures of all. Returns whether it fits.
 */
export function largestSize(min: number, max: number, step: number, fits: (size: number) => boolean, guess?: () => number): boolean {
  if (fits(max)) return true;
  if (max <= min) return false;
  const smallest = Math.ceil((max - min) / step);
  const at = (k: number) => Math.max(min, max - k * step);
  let bad = 0;
  let good = smallest;
  let shown = 0;
  const probe = (k: number) => {
    shown = k;
    if (fits(at(k))) good = k;
    else bad = k;
  };
  const near = guess ? Math.ceil((max - guess()) / step) : NaN;
  // One step above the guess should not fit, the guess itself should.
  for (const k of [near - 1, near]) if (k > bad && k < good) probe(k);
  while (good - bad > 1) probe((good + bad) >> 1);
  // The smallest was only taken for granted until now.
  return good === shown || fits(at(good)) || good !== smallest;
}

/**
 * Fits now, and again whenever `box` gets another size. An observer also reports as soon as it is started
 * and after the fitting's own changes; neither is worth going through the sizes again.
 */
export function keepFitted(box: HTMLElement, fit: () => void): () => void {
  let w = -1;
  let h = -1;
  const run = () => {
    if (box.clientWidth === w && box.clientHeight === h) return;
    fit();
    w = box.clientWidth;
    h = box.clientHeight;
  };
  run();
  if (typeof ResizeObserver === 'undefined') return () => {};
  const ro = new ResizeObserver(run);
  ro.observe(box);
  return () => ro.disconnect();
}
