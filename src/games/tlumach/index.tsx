/**
 * Alias: teams explain words against the clock. The phone draws the words, keeps the time and adds up
 * the table's own taps. Concept: docs/concepts/11-tlumach.md, online docs/concepts/15-online-all.md §4.
 */
import type { GameDefinition } from '../types';
import { WITH_GERMAN } from '../../i18n/languages';
import { lazyGame } from '../../core/ui/lazy-game';
import { PerchTile } from './drawings';
import './styles/theme.css';

export const tlumachGame: GameDefinition = {
  id: 'tlumach',
  languages: WITH_GERMAN,
  titleKey: 'tlumach.title',
  descriptionKey: 'tlumach.description',
  kind: 'words',
  tags: ['teams', 'loud', 'short'],
  home: { name: 'tlumach/home' },
  online: { name: 'tlumach/online' },
  players: [4, 30],
  tile: () => <PerchTile />,
  ...lazyGame('tlumach', { saved: 'tlumach:game', state: () => import('./state'), screens: () => import('./screens') }),
  fetchOnline: () => import('./online/screens/Online'),
};
