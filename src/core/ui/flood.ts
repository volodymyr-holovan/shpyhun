/**
 * The one large movement in the app: a field of the menu grows into its game. View transitions keep a
 * picture of the old page while they run, so they are used here and nowhere else: neither the menu nor
 * a game's start screen ever holds a secret. Without support, or with reduced motion, it is a cut.
 */
type Doc = Document & { startViewTransition?: (update: () => Promise<void>) => { finished: Promise<void> } };

const NAME = 'flood';
const mark = (el: HTMLElement | null, on: boolean) => el?.style.setProperty('view-transition-name', on ? NAME : '');

let going = false;

/** `ready`: the game's screens are fetched (at once, except in the first moments after a cold start). */
export async function flood(from: HTMLElement, ready: () => Promise<void>, go: () => void): Promise<void> {
  if (going) return; // a second tap while the first one waits
  going = true;
  try {
    await ready();
  } finally {
    going = false;
  }
  const doc = document as Doc;
  if (!doc.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return go();
  mark(from, true);
  let main: HTMLElement | null = null;
  const run = doc.startViewTransition(async () => {
    mark(from, false);
    go();
    // Preact renders in a microtask; the new screen is there on the next turn.
    await new Promise((r) => setTimeout(r, 0));
    window.scrollTo(0, 0);
    main = document.querySelector<HTMLElement>('main.screen');
    mark(main, true);
  });
  const done = () => mark(main, false);
  run.finished.then(done, done);
}
