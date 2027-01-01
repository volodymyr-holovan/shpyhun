/**
 * «17%»: a word nobody knows, everybody makes up what it means, and one meaning is real.
 * Concept: docs/concepts/21-balderdash.md.
 */
import type { GameDefinition } from '../types';
import { WITH_GERMAN } from '../../i18n/languages';
import { lazyGame } from '../../core/ui/lazy-game';
import { DucksTile } from './drawings';
import './styles/theme.css';

export const balderdashGame: GameDefinition = {
  id: 'balderdash',
  languages: WITH_GERMAN,
  titleKey: 'balderdash.title',
  descriptionKey: 'balderdash.description',
  kind: 'words',
  tags: ['quiet', 'hidden'],
  home: { name: 'balderdash/home' },
  online: { name: 'balderdash/online' },
  players: [3, 10],
  tile: () => <DucksTile />,
  ...lazyGame('balderdash', { saved: 'balderdash:game', state: () => import('./state'), screens: () => import('./screens') }),
  fetchOnline: () => import('./online/screens/Online'),
};
