/**
 * A game's online screens, loaded on demand: nothing in the offline path imports src/core/net or a
 * game's online folder. While the chunk is on its way the screen stands exactly as the entry will
 * (core/screens/online/Shared.tsx): the same frame, the same band, so nothing moves when it comes.
 */
import { useEffect, useState } from 'preact/hooks';
import type { ComponentType } from 'preact';
import { signal, type Signal } from '@preact/signals';
import { IconButton, Screen } from './components';
import { goBack } from './nav';
import { t } from '../i18n';

export interface LazyOnline {
  OnlineLazy: ComponentType;
  /** Dev tools only (scripts/layout-sweep.mjs): rendered instead of the real online screens. */
  onlinePreview: Signal<ComponentType | null>;
}

export function lazyOnline(game: string, fetch: () => Promise<ComponentType>): LazyOnline {
  const onlinePreview = signal<ComponentType | null>(null);
  let cached: ComponentType | null = null;

  function OnlineLazy() {
    const [C, setC] = useState<ComponentType | null>(() => cached);
    const [failed, setFailed] = useState(false);
    useEffect(() => {
      if (C) return;
      let live = true;
      fetch().then(
        (Comp) => {
          cached = Comp;
          if (live) setC(() => Comp);
        },
        () => live && setFailed(true),
      );
      return () => {
        live = false;
      };
    }, []);
    const P = onlinePreview.value;
    if (P) return <P />;
    if (C) return <C />;
    return (
      <Screen name="online" game={game}>
        <div class="play online-entry">
          <div class="band">
            <IconButton icon="back" label={t('core.common.back')} class="band__start" onClick={goBack} />
            <span class="band__meta">{t('core.online.title')}</span>
          </div>
          {/* The chunk is there in a blink: a word that only flashes is not shown. */}
          {failed && <p class="lead">{t('core.online.loadFailed')}</p>}
        </div>
      </Screen>
    );
  }
  return { OnlineLazy, onlinePreview };
}
