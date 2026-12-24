/** «Правила» of Alias, in the order a table meets them. */
import { Screen, TopBar } from '../../../core/ui/components';
import { t, type TextKey } from '../../../core/i18n';

const SECTIONS = ['turn', 'forbidden', 'counts', 'watch', 'points', 'last', 'people', 'end', 'hat'] as const;

export function RulesScreen() {
  return (
    <Screen name="tlumach-rules" game="tlumach">
      <TopBar title={t('tlumach.rules.title')} />
      <article class="rules">
        {SECTIONS.map((k) => (
          <section key={k}>
            <h2>{t(`tlumach.rules.sections.${k}.h` as TextKey)}</h2>
            <p>{t(`tlumach.rules.sections.${k}.p` as TextKey)}</p>
          </section>
        ))}
      </article>
    </Screen>
  );
}
