/**
 * «Шпигун» (Spy): everyone but the spy sees the same location; the spy has to blend in.
 */
import type { GameDefinition } from '../types';
import { onlineBack, onlineSecret } from '../../core/ui/online-flag';
import { bootSpy, resetSpy, game } from './state/store';
import { route } from '../../core/ui/nav';
import { lazyScreens } from '../../core/ui/lazy-game';
import { WireTile } from './drawings';
import './styles/theme.css';

const lazy = lazyScreens('spy', () => import('./screens'));

export const spyGame: GameDefinition = {
  id: 'spy',
  languages: ['uk'],
  titleKey: 'spy.title',
  descriptionKey: 'spy.description',
  kind: 'roles',
  tags: ['hidden', 'short'],
  home: { name: 'spy/home' },
  online: { name: 'spy/online' },
  players: [3, 99],
  tile: () => <WireTile />,

  hasUnfinished: () => {
    const g = game.value;
    return !!g && g.phase !== 'reveal';
  },
  render: lazy.render,
  load: lazy.load,
  fetchOnline: () => import('./online/screens/Online'),
  isSecret: (r) => r.name === 'spy/game' || (r.name === 'spy/online' && onlineSecret.value),
  boot: bootSpy,
  backGuard: () => (route.value.name === 'spy/online' ? onlineBack.handle?.() ?? true : lazy.backGuard()),
  reset: resetSpy,
};
