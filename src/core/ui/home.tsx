/**
 * The start screen of a game: its picture, its name, and the ways in. The parts are the same for every
 * game and the page is laid out by each game's own CSS (.home--<id>), around its own picture.
 * An unfinished game is offered here, never reopened straight onto a card.
 */
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { Button, Dialog, IconButton, Screen } from './components';
import { navigate, resetTo } from './nav';
import { START_ROUTE } from '../../games/registry';
import { t } from '../i18n';

export interface HomeLink {
  label: string;
  onClick: () => void;
}

export function GameHome({
  game,
  name,
  art,
  links,
  online,
  unfinished,
  onNew,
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
}) {
  const [ask, setAsk] = useState(false);
  /** A new game while one waits: it has to be asked about. */
  const other = <Button onClick={() => setAsk(true)}>{t('core.home.newGame')}</Button>;
  return (
    <Screen name={game === 'spy' ? 'home' : `${game}-home`} game={game} bright>
      <div class={`home home--${game}`}>
        <header class="home__top">
          <IconButton icon="back" label={t('core.home.toGames')} onClick={() => resetTo(START_ROUTE)} />
          <IconButton icon="sliders" label={t('core.menu.settings')} onClick={() => navigate({ name: 'settings' })} />
        </header>
        <h1 class="home__name">{name}</h1>
        <div class="home__art">{art}</div>
        <div class="home__foot">
          {unfinished && (
            <p class="home__state">
              <b>{t('core.home.unfinished')}</b> {unfinished.state}
            </p>
          )}
          <nav class="pair" aria-label={t('core.home.sections')}>
            {links.map((l) => (
              <Button key={l.label} onClick={l.onClick}>
                {l.label}
              </Button>
            ))}
            {unfinished && !online && other}
          </nav>
          {unfinished ? (
            <>
              {/* A round that waits on this phone does not close the door to a room. */}
              {online && (
                <div class="pair">
                  {other}
                  <Button onClick={online}>{t('core.online.title')}</Button>
                </div>
              )}
              <Button kind="primary" block onClick={unfinished.onContinue}>
                {t('core.home.continue')}
              </Button>
            </>
          ) : (
            <>
              {online && (
                <Button block onClick={online}>
                  {t('core.online.play')}
                </Button>
              )}
              <Button kind="primary" block onClick={onNew}>
                {t('core.home.newGame')}
              </Button>
            </>
          )}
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
