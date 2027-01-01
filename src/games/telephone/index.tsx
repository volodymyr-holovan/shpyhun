/**
 * «Зіпсований телефон»: a chain of drawings and words, each made from the one before it.
 * Concept: docs/concepts/16-broken-telephone.md.
 */
import type { GameDefinition } from '../types';
import { WITH_GERMAN } from '../../i18n/languages';
import { lazyGame } from '../../core/ui/lazy-game';
import { ElephantTile } from './drawings';
import './styles/theme.css';

export const telephoneGame: GameDefinition = {
  id: 'telephone',
  languages: WITH_GERMAN,
  titleKey: 'telephone.title',
  descriptionKey: 'telephone.description',
  kind: 'draw',
  tags: ['quiet', 'kids', 'short'],
  home: { name: 'telephone/home' },
  online: { name: 'telephone/online' },
  players: [3, 12],
  tile: () => <ElephantTile />,
  ...lazyGame('telephone', { saved: 'telephone:game', state: () => import('./state'), screens: () => import('./screens') }),
  fetchOnline: () => import('./online/screens/Online'),
};
