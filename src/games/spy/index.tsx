/**
 * «Шпигун» (Spy): everyone but the spy sees the same location; the spy has to blend in.
 */
import type { GameDefinition } from '../types';
import { WITH_GERMAN } from '../../i18n/languages';
import { lazyGame } from '../../core/ui/lazy-game';
import { WireTile } from './drawings';
import './styles/theme.css';

export const spyGame: GameDefinition = {
  id: 'spy',
  languages: WITH_GERMAN,
  titleKey: 'spy.title',
  descriptionKey: 'spy.description',
  kind: 'roles',
  tags: ['hidden', 'short'],
  home: { name: 'spy/home' },
  online: { name: 'spy/online' },
  players: [3, 99],
  tile: () => <WireTile />,
  ...lazyGame('spy', { saved: 'game', state: () => import('./state'), screens: () => import('./screens') }),
  fetchOnline: () => import('./online/screens/Online'),
};
