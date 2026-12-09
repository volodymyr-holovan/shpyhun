import { game } from './game';
import { home } from './home';
import { online } from './online';
import { roles } from './roles';
import { rules } from './rules';
import { setup } from './setup';
import { voice } from './voice';

/** Ukrainian text of «Мафія» (namespace `mafia`). */
export const mafia = {
  title: 'Мафія',
  description: 'Місто проти мафії. Уночі мафія полює, удень місто голосує.',
  home,
  setup,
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
