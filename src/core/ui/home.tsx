/**
 * The start screen of a game: its picture, its name, and the ways in. The parts are the same for every
 * game and the page is laid out by each game's own CSS (.home--<id>), around its own picture.
 * An unfinished game is offered here, never reopened straight onto a card.
 */
import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Button, Dialog, IconButton, Screen } from './components';
import { keepFitted, largestSize } from './fit';
import { navigate, resetTo } from './nav';
import { START_ROUTE } from '../../games/registry';
import { t } from '../i18n';

export interface HomeLink {
  label: string;
  onClick: () => void;
}

/**
 * The sizes in the CSS are made for the Ukrainian names. Another language may have one long word where
 * Ukrainian has two («Kunstfälscher»): it gets smaller until it keeps clear of the edge, and of the settings
 * where they stand in the same row (a phone on its side).
 */
function Name({ name }: { name: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const page = el?.parentElement;
    if (!el || !page) return;
    const words = document.createRange();
    const fits = () => {
      words.selectNodeContents(el);
      const at = words.getBoundingClientRect();
      const settings = page.querySelector('.home__top > :last-child')?.getBoundingClientRect();
      const sameRow = settings && settings.bottom > at.top + 8;
      return at.right <= (sameRow ? settings.left : page.getBoundingClientRect().right - 14);
    };
    return keepFitted(page, () => {
      el.style.fontSize = '';
      if (fits()) return;
      largestSize(28, parseFloat(getComputedStyle(el).fontSize), 1, (size) => {
        el.style.fontSize = `${size}px`;
        return fits();
      });
    });
  }, [name]);
  return (
    <h1 class="home__name" ref={ref}>
      {name}
    </h1>
  );
}

/** An open laptop with a phone beside it: the game's own colour on both screens, so it is one game. */
export function TwoDevices() {
  return (
    <svg class="btn--rooms__art" viewBox="0 0 60 40" aria-hidden="true" focusable="false">
      <path d="M10.2 2.6 41 1.4a3.2 3.2 0 0 1 3.3 3.1l.8 22.7-37 1.2L7 6A3.2 3.2 0 0 1 10.2 2.6Z" fill="currentColor" />
      <path d="m10.7 6.2 30-1.2.7 18.7-29.8 1.1Z" fill="var(--rooms-on)" />
      <path d="M1.2 29.4 44.6 28l.2 4.1a3 3 0 0 1-2.9 3.1L5.6 36.4a4 4 0 0 1-3.9-3.1Z" fill="currentColor" />
      <path d="m42.5 10.7 12.1 1.2a3 3 0 0 1 2.7 3.3l-2 20.6a3 3 0 0 1-3.3 2.7l-12.1-1.2a3 3 0 0 1-2.7-3.3l2-20.6a3 3 0 0 1 3.3-2.7Z" fill="currentColor" stroke="var(--rooms)" stroke-width="2.4" />
      <path d="m43 14.8 10.4 1-1.6 16.6-10.4-1Z" fill="var(--rooms-on)" />
    </svg>
  );
}

export function GameHome({
  game,
  name,
  art,
  links,
  online,
  unfinished,
  onNew,
  light,
}: {
  game: string;
  name: string;
  /** The picture (decorative: it says nothing the name does not). */
  art: ComponentChildren;
  /** «Правила», «Набори»: quiet, side by side. */
  links: readonly HomeLink[];
  /** The one door to online play: creating and joining are behind it. */
  online?: () => void;
  /** A game that waits: where it stopped, how to go on, and how to close it for a new one. */
  unfinished?: { state: string; onContinue: () => void; onDrop: () => void } | null;
  onNew: () => void;
  /** The game's bright ground is a light one: on a phone on its side the ways in stand on the deep one. */
  light?: boolean;
}) {
  const [ask, setAsk] = useState(false);
  /** A new game while one waits: it has to be asked about. */
  const other = <Button onClick={() => setAsk(true)}>{t('core.home.newGame')}</Button>;
  const row = links.length + (unfinished ? 1 : 0);
  return (
    <Screen name={game === 'spy' ? 'home' : `${game}-home`} class="screen--start" game={game} bright>
      <div class={`home home--${game}${light ? ' home--light' : ''}`}>
        <header class="home__top">
          <IconButton icon="back" label={t('core.home.toGames')} onClick={() => resetTo(START_ROUTE)} />
          <IconButton icon="sliders" label={t('core.menu.settings')} onClick={() => navigate({ name: 'settings' })} />
        </header>
        <Name name={name} />
        <div class="home__art">{art}</div>
        <div class="home__foot">
          {unfinished && (
            <p class="home__state">
              <b>{t('core.home.unfinished')}</b> {unfinished.state}
            </p>
          )}
          <nav class={row > 2 ? 'pair pair--three' : 'pair'} aria-label={t('core.home.sections')}>
            {links.map((l) => (
              <Button key={l.label} onClick={l.onClick}>
                {l.label}
              </Button>
            ))}
            {unfinished && other}
          </nav>
          {/* A round that waits on this phone does not close the door to a room. */}
          {online && (
            <button type="button" class="btn btn--block btn--rooms" onClick={online}>
              <TwoDevices />
              <span class="btn__label">{t('core.online.play')}</span>
            </button>
          )}
          <Button kind="primary" block onClick={unfinished ? unfinished.onContinue : onNew}>
            {unfinished ? t('core.home.continue') : t('core.home.newGame')}
          </Button>
        </div>
      </div>
      <Dialog
        open={ask}
        title={t('core.home.dropTitle')}
        onClose={() => setAsk(false)}
        actions={[
          {
            label: t('core.home.dropConfirm'),
            kind: 'primary',
            onClick: () => {
              setAsk(false);
              unfinished?.onDrop();
              onNew();
            },
          },
          { label: t('core.home.dropKeep'), kind: 'secondary', onClick: () => setAsk(false) },
        ]}
      >
        <p>{t('core.home.dropBody')}</p>
      </Dialog>
    </Screen>
  );
}
