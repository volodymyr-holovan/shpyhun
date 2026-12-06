import { game } from './game';
import { home } from './home';
import { library } from './library';
import { logic } from './logic';
import { online } from './online';
import { rules } from './rules';
import { setup } from './setup';

/** Ukrainian text of the spy game (namespace `spy`). */
export const spy = {
  title: 'Шпигун',
  description: 'Усі, крім шпигуна, знають локацію. Шпигун має не видати себе.',
  home,
  setup,
  game,
  library,
  rules,
  logic,
  online,
};
