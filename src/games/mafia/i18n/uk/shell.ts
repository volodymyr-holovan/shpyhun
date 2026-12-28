/**
 * What the menu and the game's own state say. The rest of the game's words come with its screens
 * (../index.ts), so the first page of the app stays light. tests/unit/texts.test.ts watches the border.
 */
export const shell = {
  title: 'Мафія',
  description: 'Місто проти мафії. Уночі мафія полює, удень місто голосує.',
  setup: {
    /** With a no-break space. */
    defaultName: '№\u00a0{n}',
    tooFew: 'Потрібно щонайменше {n} гравців.',
    tooMany: 'Не більше {n} гравців.',
    startFailed: 'Не вдалося роздати ролі.',
  },
};
