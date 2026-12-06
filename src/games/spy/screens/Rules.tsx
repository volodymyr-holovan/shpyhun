import { Screen, TopBar } from '../../../core/ui/components';
import { t } from '../../../core/i18n';

export function RulesScreen() {
  return (
    <Screen name="rules" night>
      <TopBar title={t('spy.rules.title')} />
      <article class="rules">
        <section>
          <h2>{t('spy.rules.gistTitle')}</h2>
          <p>{t('spy.rules.gist1')}</p>
          <p>{t('spy.rules.gist2')}</p>
        </section>

        <section>
          <h2>{t('spy.rules.dealTitle')}</h2>
          <p>{t('spy.rules.deal1')}</p>
        </section>

        <section>
          <h2>{t('spy.rules.wordsTitle')}</h2>
          <ol>
            <li>{t('spy.rules.words1')}</li>
            <li>{t('spy.rules.words2')}</li>
            <li>{t('spy.rules.words3')}</li>
          </ol>
        </section>

        <section>
          <h2>{t('spy.rules.questionsTitle')}</h2>
          <ol>
            <li>{t('spy.rules.questions1')}</li>
            <li>{t('spy.rules.questions2')}</li>
            <li>{t('spy.rules.questions3')}</li>
          </ol>
        </section>

        <section>
          <h2>{t('spy.rules.winTitle')}</h2>
          <ul>
            <li>{t('spy.rules.win1')}</li>
            <li>{t('spy.rules.win2')}</li>
            <li>{t('spy.rules.win3')}</li>
          </ul>
          <p>{t('spy.rules.winList')}</p>
        </section>

        <section>
          <h2>{t('spy.rules.fairnessTitle')}</h2>
          <p>{t('spy.rules.fairness1')}</p>
          <p>{t('spy.rules.fairness2')}</p>
        </section>

        <section>
          <h2>{t('spy.rules.bigGroupTitle')}</h2>
          <p>{t('spy.rules.bigGroup1')}</p>
          <p>{t('spy.rules.bigGroup2')}</p>
        </section>
      </article>
    </Screen>
  );
}
