import { effect } from '@preact/signals';
import { settings } from '../../games/spy/state/store';

/** Mirrors the theme setting onto <html data-theme> and the browser UI colour. */
export function applyTheme(): void {
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const sync = () => {
    const t = settings.value.theme;
    const dark = t === 'dark' || (t === 'system' && media.matches);
    const root = document.documentElement;
    root.dataset['theme'] = dark ? 'dark' : 'light';
    root.style.colorScheme = dark ? 'dark' : 'light';
    const meta = document.querySelector('meta[name="theme-color"]');
    const bg = getComputedStyle(root).getPropertyValue('--bg').trim();
    if (meta && bg) meta.setAttribute('content', bg);
  };
  effect(sync);
  media.addEventListener('change', sync);
}
