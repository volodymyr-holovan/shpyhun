/**
 * What the menu and the game's own state say. The rest of the game's words come with its screens
 * (../index.ts), so the first page of the app stays light. tests/unit/texts.test.ts watches the border.
 */
import { logic } from './logic';

export const shell = {
  title: 'Spy',
  description: 'Everyone but the spy knows the location. The spy must not give themselves away.',
  logic,
};
