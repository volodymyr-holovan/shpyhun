/**
 * «Зайвий художник»: one drawing for the whole table, a line each, and one player does not know what is
 * being drawn. Concept: docs/concepts/13-artist.md, online docs/concepts/15-online-all.md §3.
 */
import type { GameDefinition } from '../types';
import { WITH_GERMAN } from '../../i18n/languages';
import { lazyGame } from '../../core/ui/lazy-game';
import { HenTile } from './drawings';
import './styles/theme.css';

export const artistGame: GameDefinition = {
  id: 'artist',
  languages: WITH_GERMAN,
  titleKey: 'artist.title',
  descriptionKey: 'artist.description',
  kind: 'draw',
  tags: ['hidden', 'quiet', 'short'],
  home: { name: 'artist/home' },
  online: { name: 'artist/online' },
  players: [3, 12],
  tile: () => <HenTile />,
  ...lazyGame('artist', { saved: 'artist:game', state: () => import('./state'), screens: () => import('./screens') }),
  fetchOnline: () => import('./online/screens/Online'),
};
