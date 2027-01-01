/**
 * «Бункер»: a catastrophe, a bunker with room for half the group, a secret dossier each. The phone
 * deals the dossiers, keeps the public record and helps run the votes; the table decides who gets
 * in. Concept: docs/concepts/09-bunker.md (offline on one phone, or online by a room code).
 */
import type { GameDefinition } from '../types';
import { WITH_GERMAN } from '../../i18n/languages';
import { lazyGame } from '../../core/ui/lazy-game';
import { BurrowTile } from './drawings';
import './styles/theme.css';

export const bunkerGame: GameDefinition = {
  id: 'bunker',
  languages: WITH_GERMAN,
  titleKey: 'bunker.title',
  descriptionKey: 'bunker.description',
  kind: 'talk',
  tags: ['hidden', 'long'],
  home: { name: 'bunker/home' },
  online: { name: 'bunker/online' },
  players: [4, 16],
  tile: () => <BurrowTile />,
  ...lazyGame('bunker', { saved: 'bunker:game', state: () => import('./state'), screens: () => import('./screens') }),
  fetchOnline: () => import('./online/screens/Online'),
};
