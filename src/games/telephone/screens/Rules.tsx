/** «Правила» of «Зіпсований телефон», in the order a table meets them. */
import { Screen, TopBar } from '../../../core/ui/components';
import { t, type TextKey } from '../../../core/i18n';

const SECTIONS = ['gist', 'turn', 'draw', 'say', 'time', 'show', 'online'] as const;

export function RulesScreen() {
  return (
    <Screen name="telephone-rules" game="telephone">
      <TopBar title={t('telephone.rules.title')} />
      <article class="rules">
        {SECTIONS.map((k) => (
          <section key={k}>
            <h2>{t(`telephone.rules.sections.${k}.h` as TextKey)}</h2>
            <p>{t(`telephone.rules.sections.${k}.p` as TextKey)}</p>
          </section>
        ))}
      </article>
    </Screen>
  );
}
