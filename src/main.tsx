import { render } from 'preact';
import { App } from './app';
import { initNav, setBackGuard } from './ui/nav';
import { gameBackGuard } from './screens/game/Game';
import { bootStore } from './state/store';
import { applyTheme } from './ui/theme';
import { registerServiceWorker } from './ui/sw-register';
import { inNativeShell, requestPersistence } from './platform';
import './styles/fonts.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/components.css';
import './styles/screens.css';
import './styles/game.css';
import './styles/library.css';

async function start(): Promise<void> {
  if (inNativeShell()) {
    // The Android shell: back button, files, vibration, tablet scale. Browsers never execute this chunk.
    await import('./native').then((m) => m.initNative()).catch(() => {});
  }
  await bootStore();
  applyTheme();
  // An unfinished game is offered on the home screen ("Продовжити"), never
  // reopened straight onto a card.
  initNav([{ name: 'home' }]);
  setBackGuard(gameBackGuard);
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
