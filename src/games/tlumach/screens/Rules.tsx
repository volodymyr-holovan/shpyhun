/** «Правила» of «Тлумач», in the order a table meets them. */
import { Screen, TopBar } from '../../../core/ui/components';
import { t, type TextKey } from '../../../core/i18n';

const SECTIONS = ['turn', 'forbidden', 'counts', 'watch', 'points', 'last', 'end'] as const;

export function RulesScreen() {
  return (
    <Screen name="tlumach-rules" game="tlumach" night>
      <TopBar title={t('tlumach.rules.title')} />
      <dl class="tl-rules">
        {SECTIONS.map((k) => (
          <div key={k} class="tl-rules__sec">
            <dt class="tl-rules__h">{t(`tlumach.rules.sections.${k}.h` as TextKey)}</dt>
            <dd class="tl-rules__p">{t(`tlumach.rules.sections.${k}.p` as TextKey)}</dd>
          </div>
        ))}
      </dl>
    </Screen>
  );
}
