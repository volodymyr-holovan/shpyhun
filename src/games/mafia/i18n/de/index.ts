import { game } from './game';
import { home } from './home';
import { online } from './online';
import { roles } from './roles';
import { rules } from './rules';
import { setup } from './setup';
import { shell } from './shell';
import { voice } from './voice';

/** German text of „Mafia“ (namespace `mafia`). */
export const mafia = {
  ...shell,
  home,
  setup: { ...shell.setup, ...setup },
  roles,
  rules,
  game,
  online,
  voice,
  teams: {
    town: 'Stadt',
    mafia: 'Mafia',
    alone: 'Auf eigene Faust',
  },
};
