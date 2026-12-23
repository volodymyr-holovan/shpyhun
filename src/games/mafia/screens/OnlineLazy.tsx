import { useEffect, useState } from 'preact/hooks';
import type { ComponentType } from 'preact';
import { signal } from '@preact/signals';
import { Screen } from '../../../core/ui/components';
import { t } from '../../../core/i18n';

type Loaded = ComponentType;

let cached: Loaded | null = null;

/** Dev tools only (scripts/layout-sweep.mjs): render this instead of the real online screens. */
export const onlinePreview = signal<Loaded | null>(null);

/**
 * The online screens, loaded on demand: nothing in the offline path imports src/core/net or
 * src/games/mafia/online, so the offline bundle stays as it was.
 */
export function OnlineLazy() {
  const [C, setC] = useState<Loaded | null>(() => cached);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (C) return;
    let live = true;
    import('../online/screens/Online')
      .then((m) => m.loadOnline())
      .then((Comp) => {
        cached = Comp;
        if (live) setC(() => Comp);
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, []);
  const P = onlinePreview.value;
  if (P) return <P />;
  if (C) return <C />;
  return (
    <Screen name="online" game="mafia" stage>
      <div class="play">
        <div class="band" />
        <p class="lead">{failed ? t('core.online.loadFailed') : t('core.online.loading')}</p>
      </div>
    </Screen>
  );
}
