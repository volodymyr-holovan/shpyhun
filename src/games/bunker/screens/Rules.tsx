/** «Правила» of «Бункер»: the short rules, in the order a table meets them. */
import { Screen, TopBar } from '../../../core/ui/components';
import { t, type TextKey } from '../../../core/i18n';

const SECTIONS = ['core', 'start', 'rounds', 'vote', 'secret', 'finale'] as const;

export function RulesScreen() {
  return (
    <Screen name="bunker-rules" game="bunker" night>
      <TopBar title={t('bunker.rules.title')} />
      <div class="bk-rules">
        {SECTIONS.map((k) => (
          <section key={k} class="bk-rules__sec">
            <h2 class="bk-rules__h">{t(`bunker.rules.sections.${k}.h` as TextKey)}</h2>
            <p class="bk-rules__p">{t(`bunker.rules.sections.${k}.p` as TextKey)}</p>
          </section>
        ))}
      </div>
    </Screen>
  );
}
