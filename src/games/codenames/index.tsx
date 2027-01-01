/**
 * «Codenames»: two captains, one key, a clue for several words at once.
 * Concept: docs/concepts/20-codenames.md.
 */
import type { GameDefinition } from '../types';
import { WITH_GERMAN } from '../../i18n/languages';
import { lazyGame } from '../../core/ui/lazy-game';
import { HaresTile } from './drawings';
import './styles/theme.css';

export const codenamesGame: GameDefinition = {
  id: 'codenames',
  languages: WITH_GERMAN,
  titleKey: 'codenames.title',
  descriptionKey: 'codenames.description',
  kind: 'words',
  tags: ['teams', 'quiet', 'long'],
  home: { name: 'codenames/home' },
  online: { name: 'codenames/online' },
  players: [4, 16],
  tile: () => <HaresTile />,
  ...lazyGame('codenames', { saved: 'codenames:game', state: () => import('./state'), screens: () => import('./screens') }),
  fetchOnline: () => import('./online/screens/Online'),
};
