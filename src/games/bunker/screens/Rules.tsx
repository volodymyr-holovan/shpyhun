/** «Правила» of «Бункер»: the short rules, in the order a table meets them. */
import { Screen, TopBar } from '../../../core/ui/components';
import { t, type TextKey } from '../../../core/i18n';

/** Sections and how many paragraphs each has. */
const SECTIONS = { core: 2, deal: 2, rounds: 2, vote: 3, finale: 2, fair: 2 } as const;

export function RulesScreen() {
  return (
    <Screen name="rules" game="bunker">
      <TopBar title={t('bunker.rules.title')} />
      <article class="rules">
        {Object.entries(SECTIONS).map(([k, n]) => (
          <section key={k}>
            <h2>{t(`bunker.rules.sections.${k}.h` as TextKey)}</h2>
            {Array.from({ length: n }, (_, i) => (
              <p key={i}>{t(`bunker.rules.sections.${k}.p${i + 1}` as TextKey)}</p>
            ))}
          </section>
        ))}
      </article>
    </Screen>
  );
}
