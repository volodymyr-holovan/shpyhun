/**
 * «Just One»: everybody but one writes a hint, and hints that are alike go out.
 * Concept: docs/concepts/19-just-one.md.
 */
import type { GameDefinition } from '../types';
import { WITH_GERMAN } from '../../i18n/languages';
import { lazyGame } from '../../core/ui/lazy-game';
import { GoatsTile } from './drawings';
import './styles/theme.css';

export const justoneGame: GameDefinition = {
  id: 'justone',
  languages: WITH_GERMAN,
  titleKey: 'justone.title',
  descriptionKey: 'justone.description',
  kind: 'words',
  tags: ['quiet', 'kids', 'long'],
  home: { name: 'justone/home' },
  online: { name: 'justone/online' },
  players: [3, 12],
  tile: () => <GoatsTile />,
  ...lazyGame('justone', { saved: 'justone:game', state: () => import('./state'), screens: () => import('./screens') }),
  fetchOnline: () => import('./online/screens/Online'),
};
