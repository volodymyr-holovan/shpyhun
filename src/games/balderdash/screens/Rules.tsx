/** «Правила» of «Balderdash», in the order a table meets them. */
import { Screen, TopBar } from '../../../core/ui/components';
import { t, type TextKey } from '../../../core/i18n';

const SECTIONS = ['gist', 'write', 'vote', 'points', 'few', 'online'] as const;

export function RulesScreen() {
  return (
    <Screen name="balderdash-rules" game="balderdash">
      <TopBar title={t('balderdash.rules.title')} />
      <article class="rules">
        {SECTIONS.map((k) => (
          <section key={k}>
            <h2>{t(`balderdash.rules.sections.${k}.h` as TextKey)}</h2>
            <p>{t(`balderdash.rules.sections.${k}.p` as TextKey)}</p>
          </section>
        ))}
      </article>
    </Screen>
  );
}
