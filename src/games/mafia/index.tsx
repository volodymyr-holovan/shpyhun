/**
 * «Мафія»: the town against the family. The phone deals the roles secretly and either serves as
 * the host's notebook or hosts the game itself. Concept: docs/concepts/06-mafia.md.
 */
import type { GameDefinition } from '../types';
import { WITH_GERMAN } from '../../i18n/languages';
import { MAFIA_ONLINE } from './screens/online-flag';
import { lazyGame } from '../../core/ui/lazy-game';
import { FlockTile } from './drawings';
import './styles/theme.css';

export const mafiaGame: GameDefinition = {
  id: 'mafia',
  languages: WITH_GERMAN,
  titleKey: 'mafia.title',
  descriptionKey: 'mafia.description',
  kind: 'roles',
  tags: ['hidden', 'host', 'long'],
  home: { name: 'mafia/home' },
  online: MAFIA_ONLINE ? { name: 'mafia/online' } : undefined,
  players: [5, 30],
  tile: () => <FlockTile />,
  ...lazyGame('mafia', { saved: 'mafia:game', state: () => import('./state'), screens: () => import('./screens') }),
  fetchOnline: () => import('./online/screens/Online'),
};
