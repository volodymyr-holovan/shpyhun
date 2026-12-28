/**
 * «Зіпсований телефон»: a chain of drawings and words, each made from the one before it.
 * Concept: docs/concepts/16-broken-telephone.md.
 */
import type { GameDefinition } from '../types';
import { route } from '../../core/ui/nav';
import { onlineBack, onlineSecret } from '../../core/ui/online-flag';
import { bootTelephone, game, hasUnfinished, resetTelephone, restoreSetup, setup } from './state/store';
import { MAX_PLAYERS, MIN_PLAYERS } from './logic/chain';
import { ElephantTile } from './drawings';
import { lazyScreens } from '../../core/ui/lazy-game';
import './styles/theme.css';

const lazy = lazyScreens('telephone', () => import('./screens'));

export const telephoneGame: GameDefinition = {
  id: 'telephone',
  languages: ['uk'],
  titleKey: 'telephone.title',
  descriptionKey: 'telephone.description',
  kind: 'draw',
  tags: ['quiet', 'kids', 'short'],
  home: { name: 'telephone/home' },
  online: { name: 'telephone/online' },
  players: [MIN_PLAYERS, MAX_PLAYERS],
  tile: () => <ElephantTile />,

  hasUnfinished,
  render: lazy.render,
  load: lazy.load,
  fetchOnline: () => import('./online/screens/Online'),
  // While the phone goes round. The show is for everybody, and people photograph it.
  isSecret: (r) => (r.name === 'telephone/game' && game.value?.phase === 'turn') || (r.name === 'telephone/online' && onlineSecret.value),
  boot: bootTelephone,
  backGuard: () => (route.value.name === 'telephone/online' ? (onlineBack.handle?.() ?? true) : lazy.backGuard()),
  backup: () => setup.value,
  restore: restoreSetup,
  reset: resetTelephone,
};
