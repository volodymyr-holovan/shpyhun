/**
 * «Мафія»: the town against the family. The phone deals the roles secretly and either serves as
 * the host's notebook or hosts the game itself. Concept: docs/concepts/06-mafia.md.
 */
import type { GameDefinition } from '../types';
import { backupMafia, bootMafia, game, isOver, resetMafia, restoreMafia } from './state/store';
import { MAFIA_ONLINE } from './screens/online-flag';
import { onlineBack, onlineSecret } from '../../core/ui/online-flag';
import { route } from '../../core/ui/nav';
import { FlockTile } from './drawings';
import { lazyScreens } from '../../core/ui/lazy-game';
import './styles/theme.css';

const lazy = lazyScreens('mafia', () => import('./screens'));

export const mafiaGame: GameDefinition = {
  id: 'mafia',
  languages: ['uk'],
  titleKey: 'mafia.title',
  descriptionKey: 'mafia.description',
  kind: 'roles',
  tags: ['hidden', 'host', 'long'],
  home: { name: 'mafia/home' },
  online: MAFIA_ONLINE ? { name: 'mafia/online' } : undefined,
  players: [5, 30],
  tile: () => <FlockTile />,

  hasUnfinished: () => {
    const g = game.value;
    return !!g && !isOver(g);
  },
  render: lazy.render,
  load: lazy.load,
  fetchOnline: () => import('./online/screens/Online'),
  isSecret: (r) => r.name === 'mafia/game' || (r.name === 'mafia/online' && onlineSecret.value),
  boot: bootMafia,
  backGuard: () => (route.value.name === 'mafia/online' ? (onlineBack.handle?.() ?? true) : lazy.backGuard()),
  backup: backupMafia,
  restore: restoreMafia,
  reset: resetMafia,
};
