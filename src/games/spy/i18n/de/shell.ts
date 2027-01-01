/**
 * What the menu and the game's own state say. The rest of the game's words come with its screens
 * (../index.ts), so the first page of the app stays light. tests/unit/texts.test.ts watches the border.
 */
import { logic } from './logic';

export const shell = {
  title: 'Spion',
  description: 'Alle kennen den Ort, nur der Spion nicht. Er darf sich bloß nicht verraten.',
  logic,
};
