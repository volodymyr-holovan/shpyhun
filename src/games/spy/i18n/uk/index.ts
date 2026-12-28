import { game } from './game';
import { home } from './home';
import { library } from './library';
import { online } from './online';
import { rules } from './rules';
import { setup } from './setup';
import { shell } from './shell';

/** Ukrainian text of the spy game (namespace `spy`). */
export const spy = {
  ...shell,
  home,
  setup,
  game,
  library,
  rules,
  online,
};
