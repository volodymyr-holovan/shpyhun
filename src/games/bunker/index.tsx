/**
 * «Бункер»: a catastrophe, a bunker with room for half the group, a secret dossier each. The phone
 * deals the dossiers, keeps the public record and helps run the votes; the table decides who gets
 * in. Concept: docs/concepts/09-bunker.md (offline on one phone, or online by a room code).
 */
import type { GameDefinition } from '../types';
import { onlineBack, onlineSecret } from '../../core/ui/online-flag';
import { backupBunker, bootBunker, hasUnfinished, resetBunker, restoreBunker } from './state/store';
import { route } from '../../core/ui/nav';
import { BurrowTile } from './drawings';
import { lazyScreens } from '../../core/ui/lazy-game';
import './styles/theme.css';

const lazy = lazyScreens('bunker', () => import('./screens'));

export const bunkerGame: GameDefinition = {
  id: 'bunker',
  languages: ['uk'],
  titleKey: 'bunker.title',
  descriptionKey: 'bunker.description',
  kind: 'talk',
  tags: ['hidden', 'long'],
  home: { name: 'bunker/home' },
  online: { name: 'bunker/online' },
  players: [4, 16],
  tile: () => <BurrowTile />,

  hasUnfinished,
  render: lazy.render,
  load: lazy.load,
  fetchOnline: () => import('./online/screens/Online'),
  isSecret: (r) => r.name === 'bunker/game' || (r.name === 'bunker/online' && onlineSecret.value),
  boot: bootBunker,
  backGuard: () => (route.value.name === 'bunker/online' ? (onlineBack.handle?.() ?? true) : lazy.backGuard()),
  reset: resetBunker,
  backup: backupBunker,
  restore: restoreBunker,
};
