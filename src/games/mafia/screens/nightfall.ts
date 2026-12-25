import { useLayoutEffect } from 'preact/hooks';
import { syncBarColour } from '../../../core/ui/components';

/** The night has a darker palette than the day, and the bars of the phone follow it (styles/game.css). */
export function useNightfall(night: boolean): void {
  useLayoutEffect(() => {
    if (!night) return;
    const root = document.documentElement;
    root.classList.add('is-night');
    syncBarColour();
    return () => {
      root.classList.remove('is-night');
      syncBarColour();
    };
  }, [night]);
}
