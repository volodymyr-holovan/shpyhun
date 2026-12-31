/**
 * «Брехалище»: a fact nobody can believe with a word left out, everybody makes one up, and one is true.
 * Concept: docs/concepts/22-fibs.md.
 */
import type { GameDefinition } from '../types';
import { lazyGame } from '../../core/ui/lazy-game';
import { PackTile } from './drawings';
import './styles/theme.css';

export const fibsGame: GameDefinition = {
  id: 'fibs',
  languages: ['uk'],
  titleKey: 'fibs.title',
  descriptionKey: 'fibs.description',
  kind: 'quiz',
  tags: ['quiet', 'long'],
  home: { name: 'fibs/home' },
  online: { name: 'fibs/online' },
  players: [3, 10],
  tile: () => <PackTile />,
  ...lazyGame('fibs', { saved: 'fibs:game', state: () => import('./state'), screens: () => import('./screens') }),
  fetchOnline: () => import('./online/screens/Online'),
};
