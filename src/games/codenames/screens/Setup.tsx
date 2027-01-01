/** Before a game nothing is asked: who begins and the time are said, a clause to a line, and may be changed. */
import { useState } from 'preact/hooks';
import { BottomBar, Button, Choice, Say, Screen, Segmented, Sheet, TopBar } from '../../../core/ui/components';
import { NextButton } from '../../../core/ui/deal';
import { Ways } from '../../../core/ui/ways';
import { navigate } from '../../../core/ui/nav';
import { t, tn } from '../../../core/i18n';
import { BEGIN, TIMES } from '../logic/persist';
import { kit, setup, startGame } from '../state/store';

const BEGIN_KEY = { [-1]: 'any', 0: 'blue', 1: 'red' } as const;

export const TimeSaid = ({ time, onOpen }: { time: number; onOpen?: () => void }) => <Say text={t('codenames.setup.sayTime')} value={time ? tn('core.units.minutes', time / 60) : t('codenames.setup.noTime')} onClick={onOpen} />;

const Done = ({ onClose }: { onClose: () => void }) => (
  <Button kind="primary" block onClick={onClose}>
    {t('codenames.setup.done')}
  </Button>
);

export function TimeSheet({ open, onClose, time, onTime }: { open: boolean; onClose: () => void; time: number; onTime: (time: number) => void }) {
  return (
    <Sheet open={open} onClose={onClose} title={t('codenames.setup.timeTitle')} footer={<Done onClose={onClose} />}>
      <Segmented<number> label={t('codenames.setup.timeTitle')} value={time} onChange={onTime} options={TIMES.map((v) => ({ value: v, label: v ? `${v / 60}:00` : t('codenames.setup.timeOff') }))} />
      <p class="block__hint">{t('codenames.setup.timeHint')}</p>
    </Sheet>
  );
}

export function SetupScreen() {
  const [sheet, setSheet] = useState<'first' | 'time' | null>(null);
  const close = () => setSheet(null);
  const { first, time } = setup.value;
  return (
    <Screen name="codenames-setup" game="codenames" class="screen--setup">
      <TopBar title={t('codenames.setup.title')} />
      <div class="setup">
        <Ways game="codenames" />
        <p class="lead cn-seat">{t('codenames.setup.note')}</p>
        <div class="says">
          <Say text={t('codenames.setup.sayFirst')} value={t(`codenames.setup.first.${BEGIN_KEY[first]}`)} onClick={() => setSheet('first')} />
          <TimeSaid time={time} onOpen={() => setSheet('time')} />
        </div>
      </div>
      <BottomBar>
        {/* It comes up under the tap on «Нова гра». */}
        <NextButton
          quick
          onTap={() => {
            startGame();
            navigate({ name: 'codenames/game' });
          }}
        >
          {t('codenames.setup.start')}
        </NextButton>
      </BottomBar>
      <Sheet open={sheet === 'first'} onClose={close} title={t('codenames.setup.firstTitle')} footer={<Done onClose={close} />}>
        <div class="choices" role="radiogroup" aria-label={t('codenames.setup.firstTitle')}>
          {BEGIN.map((v) => (
            <Choice key={v} on={first === v} title={t(`codenames.setup.first.${BEGIN_KEY[v]}`)} onPick={() => kit.patchSetup({ first: v })} />
          ))}
        </div>
        <p class="block__hint">{t('codenames.setup.firstHint')}</p>
      </Sheet>
      <TimeSheet open={sheet === 'time'} onClose={close} time={time} onTime={(v) => kit.patchSetup({ time: v })} />
    </Screen>
  );
}
