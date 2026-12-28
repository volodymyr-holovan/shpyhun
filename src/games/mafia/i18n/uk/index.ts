import { game } from './game';
import { home } from './home';
import { online } from './online';
import { roles } from './roles';
import { rules } from './rules';
import { setup } from './setup';
import { shell } from './shell';
import { voice } from './voice';

/** Ukrainian text of «Мафія» (namespace `mafia`). */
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
    town: 'Місто',
    mafia: 'Мафія',
    alone: 'Сам за себе',
  },
};
