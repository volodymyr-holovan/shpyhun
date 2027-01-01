/**
 * «Відгук» (docs/concepts/25-clearer-play.md §7): two links to two forms, asked for from the settings, the ⋯ menu of
 * a game and its last page. One sheet for the whole app, drawn over whatever is open; its parts come with the first tap.
 */
import { signal } from '@preact/signals';
import type { ComponentType } from 'preact';
import { Button, toast } from './components';
import { t } from '../i18n';

/** The game it is about, '' for none; null while nobody asks. */
const about = signal<string | null>(null);
const view = signal<ComponentType<{ open: boolean; onClose: () => void; game?: string }> | null>(null);

export function askFeedback(game = ''): void {
  about.value = game;
  if (!view.peek())
    void import('../screens/FeedbackSheet')
      .then((m) => (view.value = m.FeedbackSheet))
      .catch(() => ((about.value = null), toast(t('core.online.loadFailed'))));
}
/** Once in the app, above every screen. */
export function FeedbackDoor() {
  const View = view.value;
  return View && <View open={about.value !== null} onClose={() => (about.value = null)} game={about.value || undefined} />;
}

/** In a ⋯ menu, which closes first. */
export const FeedbackItem = ({ game, onClose }: { game: string; onClose: () => void }) => (
  <Button
    block
    onClick={() => {
      onClose();
      askFeedback(game);
    }}
  >
    {t('core.feedback.button')}
  </Button>
);
/** In the corner of a game's last page. */
export const FeedbackCorner = ({ game }: { game: string }) => (
  <button type="button" class="band__say band__end" onClick={() => askFeedback(game)}>
    {t('core.feedback.button')}
  </button>
);
