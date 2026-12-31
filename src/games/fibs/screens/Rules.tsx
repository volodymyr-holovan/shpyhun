/** «Правила» of «Брехалище», in the order a table meets them. */
import { Screen, TopBar } from '../../../core/ui/components';
import { t, type TextKey } from '../../../core/i18n';

const SECTIONS = ['gist', 'pick', 'write', 'vote', 'points', 'few', 'online'] as const;

export function RulesScreen() {
  return (
    <Screen name="fibs-rules" game="fibs">
      <TopBar title={t('fibs.rules.title')} />
      <article class="rules">
        {SECTIONS.map((k) => (
          <section key={k}>
            <h2>{t(`fibs.rules.sections.${k}.h` as TextKey)}</h2>
            <p>{t(`fibs.rules.sections.${k}.p` as TextKey)}</p>
          </section>
        ))}
      </article>
    </Screen>
  );
}
