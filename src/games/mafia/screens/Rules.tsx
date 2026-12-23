import type { ComponentChildren } from 'preact';
import { Button, Screen, TopBar } from '../../../core/ui/components';
import { navigate } from '../../../core/ui/nav';
import { t } from '../../../core/i18n';
import { MAFIA_ONLINE } from './online-flag';

const STEPS = ['deal', 'day', 'vote', 'night', 'morning', 'end'] as const;
const WINS = ['town', 'mafia', 'maniac', 'draw', 'suicide'] as const;
const FAQ = [
  'mafiaWin',
  'firstNight',
  'nobody',
  'tie',
  'deadCalled',
  'doctor',
  'commissar',
  'don',
  'quiet',
  'courtesanTeam',
  'courtesanGuest',
  'loversMeet',
  'loversTeam',
  'maniac',
  'suicide',
  'own',
  'morning',
  'hints',
  'screen',
] as const;
const VARIANTS = ['firstNight', 'closed', 'noLastWord'] as const;

/** «День. Говоріть…»: the name of a thing, and the thing. */
const Told = ({ name, children }: { name: string; children: ComponentChildren }) => (
  <p>
    <b>{name}</b> {children}
  </p>
);

export function RulesScreen() {
  return (
    <Screen name="mafia-rules" game="mafia">
      <TopBar title={t('mafia.rules.title')} />
      <article class="rules">
        <section>
          <h2>{t('mafia.rules.howTitle')}</h2>
          {STEPS.map((k) => (
            <Told key={k} name={t(`mafia.rules.how.${k}`)}>
              {t(`mafia.rules.how.${k}Text`)}
            </Told>
          ))}
        </section>

        <section>
          <h2>{t('mafia.rules.winTitle')}</h2>
          <ul>
            {WINS.map((k) => (
              <li key={k}>{t(`mafia.rules.win.${k}`)}</li>
            ))}
          </ul>
          <Button class="mg-rules__roles" onClick={() => navigate({ name: 'mafia/roles' })}>
            {t('mafia.rules.rolesOpen')}
          </Button>
        </section>

        <section>
          <h2>{t('mafia.rules.hostTitle')}</h2>
          <Told name={t('mafia.rules.hostHostName')}>{t('mafia.rules.hostHost')}</Told>
          <Told name={t('mafia.rules.hostPhoneName')}>{t('mafia.rules.hostPhone')}</Told>
          <Told name={t('mafia.rules.hostTakeName')}>{t('mafia.rules.hostTake')}</Told>
        </section>

        {MAFIA_ONLINE && (
          <section>
            <h2>{t('mafia.rules.onlineTitle')}</h2>
            <p>{t('mafia.rules.online')}</p>
          </section>
        )}

        <section>
          <h2>{t('mafia.rules.variantsTitle')}</h2>
          {VARIANTS.map((k) => (
            <Told key={k} name={t(`mafia.rules.variants.${k}Name`)}>
              {t(`mafia.rules.variants.${k}`)}
            </Told>
          ))}
        </section>

        <section>
          <h2>{t('mafia.rules.faqTitle')}</h2>
          {FAQ.map((k) => (
            <Told key={k} name={t(`mafia.rules.faq.${k}Q`)}>
              {t(`mafia.rules.faq.${k}A`)}
            </Told>
          ))}
        </section>
      </article>
    </Screen>
  );
}
