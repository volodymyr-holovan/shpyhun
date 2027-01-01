/**
 * Patch notes (docs/concepts/25-clearer-play.md §8): the story of the newest version, page by page, and the list of
 * all versions in the settings. What they say is in notes/<language>.ts.
 */
import { signal } from '@preact/signals';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { locale, perLanguage, setLanguage, t } from '../i18n';
import { patchSettings } from '../state/settings';
import { newsSeen } from '../state/news';
import { Button, IconButton, Screen, toast, TopBar } from '../ui/components';
import { askFeedback } from '../ui/feedback';
import { goBack, type Route } from '../ui/nav';
import type { GameScreens } from '../ui/lazy-game';
import type { Note, Page } from './notes/types';
import { SCENES } from './scenes';
import { NewestField, short } from './strip';
import './news.css';

const notes = signal<readonly Note[]>([]);
void perLanguage<readonly Note[]>({ uk: () => import('./notes/uk').then((m) => m.notes), de: () => import('./notes/de').then((m) => m.notes) }, (v) => (notes.value = v))
  .load()
  .catch(() => {});

const still = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The whole app changes at once, this page too. */
function speak(language: string): void {
  void setLanguage(language).then((ok) => (ok ? patchSettings({ language }) : toast(t('core.settings.languageFailed'))));
}

/** What can be done about it at once. */
function Deed({ page }: { page: Page | undefined }) {
  if (page?.scene === 'dots') {
    const german = locale.value === 'de';
    return <Button onClick={() => speak(german ? 'uk' : 'de')}>{t(german ? 'core.news.toUkrainian' : 'core.news.toGerman')}</Button>;
  }
  return page?.scene === 'say' ? <Button onClick={() => askFeedback()}>{t('core.feedback.button')}</Button> : null;
}

function Story({ note }: { note: Note }) {
  const pages = note.pages ?? [];
  const total = pages.length + 1;
  const [at, setAt] = useState(0);
  const track = useRef<HTMLDivElement>(null);
  useEffect(newsSeen, []);

  const show = (i: number, smooth = !still()) => {
    const el = track.current;
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: smooth ? 'smooth' : 'auto' });
  };
  // A phone that is turned keeps its page.
  const now = useRef(0);
  now.current = at;
  useLayoutEffect(() => {
    const keep = () => show(now.current, false);
    window.addEventListener('resize', keep);
    const key = (e: KeyboardEvent) => {
      const way = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (way) show(Math.max(0, Math.min(total - 1, now.current + way)));
    };
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('resize', keep);
      window.removeEventListener('keydown', key);
    };
  }, []);

  const last = at === total - 1;
  const deed = Deed({ page: pages[at] });
  return (
    <div class="news">
      <header class="news__top">
        <span class="news__dots" role="img" aria-label={t('core.news.count', { n: at + 1, total })}>
          {Array.from({ length: total }, (_, i) => (
            <i key={i} class={i === at ? 'is-on' : undefined} />
          ))}
        </span>
        <IconButton icon="close" label={t('core.common.close')} onClick={goBack} />
      </header>
      <div
        class="news__track"
        ref={track}
        data-scrolls=""
        onScroll={(e) => {
          const el = e.currentTarget as HTMLElement;
          setAt(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
        }}
      >
        {pages.map((p, i) => {
          const Scene = SCENES[p.scene];
          return (
            <section key={p.scene} class={i === at ? 'news__page is-here' : 'news__page'} aria-hidden={i !== at}>
              <div class="news__pic">
                <Scene />
              </div>
              <div class="news__words">
                <h1>{p.title}</h1>
                <p>{p.text}</p>
              </div>
            </section>
          );
        })}
        <section class="news__page" aria-hidden={!last}>
          <div class="news__more">
            <h1>{t('core.news.also')}</h1>
            <Lines of={note.lines} />
          </div>
        </section>
      </div>
      <div class="news__dock">
        <div class="pair">
          {deed}
          <Button kind="primary" onClick={() => (last ? goBack() : show(at + 1))}>
            {t(last ? 'core.news.done' : 'core.news.next')}
          </Button>
        </div>
      </div>
    </div>
  );
}

const Lines = ({ of }: { of: readonly string[] }) => (
  <ul class="news__list">
    {of.map((l) => (
      <li key={l}>{l}</li>
    ))}
  </ul>
);

/** All of them, for whoever missed one. */
function Versions() {
  const [newest, ...older] = notes.value;
  return (
    <Screen name="versions">
      <TopBar title={t('core.news.title')} />
      <div class="versions">
        {newest && <NewestField label={`${short(newest.version)}. ${newest.title}`} />}
        {older.map((n) => (
          <section key={n.version} class="versions__one">
            <h2>
              <span>{short(n.version)}</span> {n.title}
            </h2>
            <Lines of={n.lines} />
          </section>
        ))}
      </div>
    </Screen>
  );
}

const render = (r: Route) =>
  r.name === 'versions' ? (
    <Versions />
  ) : (
    <Screen name="news" game="news">
      {notes.value[0] && <Story note={notes.value[0]} />}
    </Screen>
  );
export const screens: GameScreens = { render };
