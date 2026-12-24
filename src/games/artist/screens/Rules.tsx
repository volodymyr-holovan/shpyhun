/** «Правила» of «Зайвий художник», in the order a table meets them. */
import { Screen, TopBar } from '../../../core/ui/components';
import { t, type TextKey } from '../../../core/i18n';

const SECTIONS = ['gist', 'deal', 'line', 'how', 'vote', 'win', 'two', 'forgot'] as const;

export function RulesScreen() {
  return (
    <Screen name="artist-rules" game="artist">
      <TopBar title={t('artist.rules.title')} />
      <article class="rules">
        {SECTIONS.map((k) => (
          <section key={k}>
            <h2>{t(`artist.rules.sections.${k}.h` as TextKey)}</h2>
            <p>{t(`artist.rules.sections.${k}.p` as TextKey)}</p>
          </section>
        ))}
      </article>
    </Screen>
  );
}
