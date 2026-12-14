/**
 * The app never runs inside another page: that page could cover it with its own buttons
 * (clickjacking) or pass itself off as the game. `frame-ancestors` works only as an HTTP header, which static hosting cannot
 * set, so the boot checks it.
 */
import { t } from '../i18n';

export function inFrame(): boolean {
  return window.top !== window.self;
}

/** Instead of the app: one link that opens it (with a room link's fragment, if any) on its own. */
export function showFramed(): void {
  const root = document.getElementById('app');
  if (!root) return;
  root.textContent = '';
  const box = document.createElement('div');
  box.className = 'fatal';
  const a = document.createElement('a');
  a.href = location.href;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.textContent = t('core.common.openAlone');
  box.append(a);
  root.append(box);
}
