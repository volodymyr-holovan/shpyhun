import type { ComponentChildren } from 'preact';
import { Screen, TopBar } from '../../../core/ui/components';
import { navigate } from '../../../core/ui/nav';
import { t } from '../../../core/i18n';
import { ROLES } from '../logic/roles';
import { ROLE_ORDER } from './Roles';

/** Online Mafia is hidden in release builds until it ships (as on the home screen). */
const MAFIA_ONLINE = import.meta.env.DEV || import.meta.env.VITE_MAFIA_ONLINE === '1';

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
const VARIANTS = ['firstNight', 'closed', 'noLastWord', 'raiseAll', 'suicideEnds'] as const;

function Section({ no, title, children }: { no: number; title: string; children: ComponentChildren }) {
  const id = `mi-sec-${no}`;
  return (
    <section class="mi-sec" aria-labelledby={id}>
      <h2 class="mi-h2" id={id}>
        <span class="mi-h2__no" aria-hidden="true">
          {`§${no}`}
        </span>
        <span class="mi-h2__text">{title}</span>
      </h2>
      {children}
    </section>
  );
}

export function RulesScreen() {
  return (
    <Screen name="mafia-rules" game="mafia" dark>
      <TopBar title={t('mafia.rules.title')} />
      <article class="mi-doc">
        <Section no={1} title={t('mafia.rules.howTitle')}>
          <ol class="mi-steps">
            {STEPS.map((k) => (
              <li key={k} class="mi-step">
                <p>
                  <strong class="mi-step__name">{t(`mafia.rules.how.${k}`)}</strong> {t(`mafia.rules.how.${k}Text`)}
                </p>
              </li>
            ))}
          </ol>
          <h3 class="mi-h3">{t('mafia.rules.winTitle')}</h3>
          <ul class="mi-wins">
            {WINS.map((k) => (
              <li key={k}>{t(`mafia.rules.win.${k}`)}</li>
            ))}
          </ul>
        </Section>

        <Section no={2} title={t('mafia.rules.hostTitle')}>
          <dl class="mi-defs">
            <div class="mi-defs__item">
              <dt>{t('mafia.rules.hostHostName')}</dt>
              <dd>{t('mafia.rules.hostHost')}</dd>
            </div>
            <div class="mi-defs__item">
              <dt>{t('mafia.rules.hostPhoneName')}</dt>
              <dd>
                {t('mafia.rules.hostPhone')}
                <span class="mi-note">{t('mafia.rules.hostSecrecy')}</span>
              </dd>
            </div>
            {MAFIA_ONLINE && (
              <div class="mi-defs__item">
                <dt>{t('mafia.rules.onlineTitle')}</dt>
                <dd>{t('mafia.rules.online')}</dd>
              </div>
            )}
          </dl>
        </Section>

        <Section no={3} title={t('mafia.rules.rolesTitle')}>
          <div class="mi-roles">
            {ROLE_ORDER.map((id) => (
              <details key={id} class="mi-role">
                <summary class="mi-role__sum">
                  <span class="mi-role__head">
                    <span class="mi-role__name">{t(`mafia.roles.${id}.name`)}</span>
                    <span class="mi-role__short">{t(`mafia.roles.${id}.short`)}</span>
                  </span>
                  <svg class="mi-role__chev" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                    <path d="M3.5 6 8 10.5 12.5 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
                  </svg>
                </summary>
                <div class="mi-role__body">
                  <p class={`mi-team mi-team--${ROLES[id].team}`}>{t(`mafia.teams.${ROLES[id].team}`)}</p>
                  <p>{t(`mafia.roles.${id}.full`)}</p>
                  <button type="button" class="mi-role__card" onClick={() => navigate({ name: 'mafia/roles', role: id })}>
                    {t('mafia.rules.rolesOpenCard')}
                    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
                      <path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
                    </svg>
                  </button>
                </div>
              </details>
            ))}
          </div>
        </Section>

        <Section no={4} title={t('mafia.rules.faqTitle')}>
          <dl class="mi-faq">
            {FAQ.map((k) => (
              <div key={k} class="mi-faq__item">
                <dt>{t(`mafia.rules.faq.${k}Q`)}</dt>
                <dd>{t(`mafia.rules.faq.${k}A`)}</dd>
              </div>
            ))}
          </dl>
        </Section>

        <Section no={5} title={t('mafia.rules.variantsTitle')}>
          <dl class="mi-defs">
            {VARIANTS.map((k) => (
              <div key={k} class="mi-defs__item">
                <dt>{t(`mafia.rules.variants.${k}Name`)}</dt>
                <dd>{t(`mafia.rules.variants.${k}`)}</dd>
              </div>
            ))}
          </dl>
        </Section>
      </article>
    </Screen>
  );
}
