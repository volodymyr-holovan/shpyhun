import { useLayoutEffect } from 'preact/hooks';

/** The night has a darker palette than the day, and the bars of the phone follow it (styles/game.css). */
export function useNightfall(night: boolean): void {
  useLayoutEffect(() => {
    if (!night) return;
    const root = document.documentElement;
    const sync = () => document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(root).getPropertyValue('--bg').trim());
    root.classList.add('is-night');
    sync();
    return () => {
      root.classList.remove('is-night');
      sync();
    };
  }, [night]);
}
