/**
 * The staged finale (docs/concepts/09-bunker.md §2.12): who is in the bunker, each survivor's last
 * hidden trait one tap at a time, the threats with «Хто в бункері з цим упорається?», the players
 * outside, then the close. No verdict at any step.
 */
import { useState } from 'preact/hooks';
import { Button, toast } from '../../../../core/ui/components';
import { resetTo } from '../../../../core/ui/nav';
import { t } from '../../../../core/i18n';
import { finaleNext, finaleSteps, hiddenCats, inSeats, type BunkerGame } from '../../logic/engine';
import { THREATS } from '../../logic/rules';
import type { OfflineState } from '../../logic/offline';
import { actGame, endGame, newGame, SetupError } from '../../state/store';
import { Band, catLabel, DossierRows, Places, RecordCard, who, type TableState } from './parts';

export function Finale({ s, onBoard }: { s: OfflineState; onBoard: () => void }) {
  const g = s.game;
  const step = g.finale?.step ?? 0;
  const total = finaleSteps(g);
  return (
    <div class="bk-screen bk-finale">
      <Band meta={`${t('bunker.finale.kicker')} · ${t('bunker.finale.step', { n: step + 1, total })}`} />
      <FinaleStep s={s} g={g} step={step} key={step} onBoard={onBoard} />
    </div>
  );
}

/** One step of the finale; `opened`: its trait or threat is open (offline by a tap, online on arrival). */
export function FinaleBody({ s, step, opened }: { s: TableState; step: number; opened: boolean }) {
  const g = s.game;
  const ins = inSeats(g);
  const outs = g.out.flatMap((o, seat) => (o ? [seat] : []));
  const two = (n: number) => (n > 8 ? 'bk-seats bk-seats--two bk-seats--poster' : 'bk-seats bk-seats--poster');

  let body;
  if (step === 0) {
    body = (
      <>
        <h2 class="bk-title">{t('bunker.finale.inBunker')}</h2>
        <Places g={g} small />
        <ul class={two(ins.length)}>
          {/* A long list (the game ended early) goes without the typed names. */}
          {ins.map((seat) => (
            <li key={seat}>{who(s, seat, ins.length <= 8)}</li>
          ))}
        </ul>
      </>
    );
  } else if (step <= ins.length) {
    const seat = ins[step - 1]!;
    const cats = hiddenCats(g, seat);
    body = (
      <>
        <h2 class="bk-title bk-title--sm">{t('bunker.finale.lastTitle')}</h2>
        <RecordCard head={who(s, seat)} kind="public" class="bk-finalcard">
          {opened && cats.length > 2 ? (
            <div class="bk-fade">
              <DossierRows g={g} seat={seat} mode="open" only={cats} />
            </div>
          ) : opened ? (
            <div class="bk-public__pairs bk-fade">
              {cats.map((c) => (
                <div class="bk-public__pair" key={c}>
                  <p class="bk-public__label">{catLabel(c)}</p>
                  <p class="bk-final__value">{g.d[seat]![c]}</p>
                </div>
              ))}
            </div>
          ) : (
            <p class="bk-final__closed">{cats.map(catLabel).join(', ')}</p>
          )}
        </RecordCard>
      </>
    );
  } else if (step <= ins.length + THREATS) {
    const j = step - ins.length - 1;
    body = (
      <>
        <h2 class="bk-title bk-title--sm">{t('bunker.cats.threat')}</h2>
        <RecordCard head={`${t('bunker.cats.threat')} · ${j + 1}/${THREATS}`} kind="public" class="bk-finalcard">
          {opened ? (
            <div class="bk-fade">
              <p class="bk-threat">{g.threat[j]}</p>
              <p class="bk-prompt">{t('bunker.finale.threatPrompt')}</p>
            </div>
          ) : (
            <p class="bk-final__closed">{t('bunker.cats.threat')}</p>
          )}
        </RecordCard>
      </>
    );
  } else if (step === ins.length + THREATS + 1) {
    body = (
      <>
        <h2 class="bk-title">{t('bunker.finale.outside')}</h2>
        <ul class={two(outs.length)}>
          {outs.map((seat) => (
            <li key={seat}>{who(s, seat)}</li>
          ))}
        </ul>
        <p class="bk-prompt">{t('bunker.finale.outsidePrompt')}</p>
      </>
    );
  } else {
    body = (
      <>
        <Places g={g} />
        <p class="bk-close">{t('bunker.finale.close')}</p>
      </>
    );
  }
  return <div class="bk-body bk-finale__body">{body}</div>;
}

function FinaleStep({ s, g, step, onBoard }: { s: OfflineState; g: BunkerGame; step: number; onBoard: () => void }) {
  const ins = inSeats(g);
  const [opened, setOpenedRaw] = useState(false);
  const [arrivedAt, setArrivedAt] = useState(() => performance.now());
  const setOpened = (v: boolean) => {
    setOpenedRaw(v);
    setArrivedAt(performance.now());
  };
  // A double tap on «Відкрити» or the previous «Далі» must not skip a step.
  const next = () => performance.now() - arrivedAt > 400 && actGame(finaleNext);
  let dock;
  if (step > 0 && step <= ins.length) {
    dock = opened ? undefined : (
      <Button kind="primary" size="lg" block onClick={() => setOpened(true)}>
        {t('bunker.finale.open')}
      </Button>
    );
  } else if (step > 0 && step <= ins.length + THREATS) {
    dock = opened ? undefined : (
      <Button kind="primary" size="lg" block onClick={() => setOpened(true)}>
        {t('bunker.finale.threatOpen')}
      </Button>
    );
  } else if (step >= finaleSteps(g) - 1) {
    dock = (
      <>
        <div class="bk-dock__pair">
          <Button
            kind="ghost"
            onClick={() => {
              endGame();
              resetTo({ name: 'bunker/home' });
            }}
          >
            {t('bunker.finale.toHome')}
          </Button>
          <Button kind="ghost" onClick={onBoard}>
            {t('bunker.finale.allDossiers')}
          </Button>
        </div>
        <Button
          kind="primary"
          size="lg"
          block
          onClick={() => {
            try {
              newGame();
            } catch (e) {
              toast(e instanceof SetupError ? e.message : t('bunker.setup.dealFailed'));
              resetTo({ name: 'bunker/setup' });
            }
          }}
        >
          {t('bunker.finale.again')}
        </Button>
      </>
    );
  }
  return (
    <>
      <FinaleBody s={s} step={step} opened={opened} />
      <div class="bk-dock">
        {dock ?? (
          <Button kind="primary" size="lg" block onClick={next}>
            {t('bunker.finale.next')}
          </Button>
        )}
      </div>
    </>
  );
}
