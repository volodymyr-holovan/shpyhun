// Core styles first: every game's CSS (imported by its index) builds on them.
import './core/styles/fonts.css';
import './core/styles/tokens.css';
import './core/styles/base.css';
import './core/styles/components.css';
import { render } from 'preact';
import { App } from './app';
import { initNav, route, setBackGuard, setRootRoute } from './core/ui/nav';
import { backGuardFor, START_ROUTE } from './games/registry';
import { bootApp } from './boot';
import { applyTheme } from './core/ui/theme';
import { registerServiceWorker } from './core/ui/sw-register';
import { inNativeShell, requestPersistence } from './core/platform/platform';

async function start(): Promise<void> {
  if (inNativeShell()) {
    // The Android shell: back button, files, vibration, tablet scale. Browsers never execute this chunk.
    await import('./core/platform/native').then((m) => m.initNative()).catch(() => {});
  }
  await bootApp();
  applyTheme();
  // An unfinished game is offered on its home screen ("Продовжити"), never
  // reopened straight onto a card.
  setRootRoute(START_ROUTE);
  initNav([START_ROUTE]);
  setBackGuard(() => backGuardFor(route.value)?.() ?? true);
  render(<App />, document.getElementById('app')!);
  requestPersistence();
  registerServiceWorker();
}

/** Last resort: never leave a blank screen. Built with DOM APIs, no innerHTML. */
function showFatal(): void {
  const root = document.getElementById('app');
  if (!root) return;
  root.textContent = '';
  const box = document.createElement('div');
  box.className = 'fatal';
  const p = document.createElement('p');
  p.textContent = 'Щось пішло не так під час запуску. Спробуйте перезавантажити сторінку.';
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = 'Перезавантажити';
  b.addEventListener('click', () => location.reload());
  box.append(p, b);
  root.append(box);
}

start().catch(showFatal);
