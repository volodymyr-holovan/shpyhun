/** «Правила» of «Just One», in the order a table meets them. */
import { Screen, TopBar } from '../../../core/ui/components';
import { t, type TextKey } from '../../../core/i18n';

const SECTIONS = ['gist', 'hint', 'alike', 'check', 'guess', 'three', 'online'] as const;

export function RulesScreen() {
  return (
    <Screen name="justone-rules" game="justone">
      <TopBar title={t('justone.rules.title')} />
      <article class="rules">
        {SECTIONS.map((k) => (
          <section key={k}>
            <h2>{t(`justone.rules.sections.${k}.h` as TextKey)}</h2>
            <p>{t(`justone.rules.sections.${k}.p` as TextKey)}</p>
          </section>
        ))}
      </article>
    </Screen>
  );
}
