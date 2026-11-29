import { useState } from 'preact/hooks';
import { game, setup, players, effectiveSpies, activeModules, activePool, startGame, endGame, GameError, storageIssue, timerSecondsFor } from '../state/store';
import { timeLeft } from '../logic/engine';
import { Button, Dialog, Screen, toast } from '../../../core/ui/components';
import { Icon } from '../../../core/ui/icons';
import { navigate } from '../../../core/ui/nav';
import { updateReady, applyUpdate } from '../../../core/ui/sw-register';
import { countLabel, FORMS } from '../../../core/logic/text';
import { UpdateNotice } from '../../../core/screens/UpdateCard';

export function summaryLine(): string {
  const s = setup.value;
  const n = players.value.length;
  const mods = activeModules.value;
  const parts = [countLabel(n, FORMS.player), countLabel(effectiveSpies.value, FORMS.spy), s.mode === 'words' ? 'Асоціації' : 'Питання'];
  const t = timerSecondsFor(s, n);
  if (t > 0) parts.push(`${Math.round(t / 60)} хв`);
  const names = mods.slice(0, 2).map((m) => m.name);
  const more = mods.length > 2 ? ` та ще ${mods.length - 2}` : '';
  return `${parts.join(' · ')}\n${names.join(', ')}${more}`;
}

export function HomeScreen() {
  const g = game.value;
  const unfinished = g && g.phase !== 'reveal' ? g : null;
  const [confirmDrop, setConfirmDrop] = useState(false);
  const poolOk = activePool.value.length >= 2 && players.value.length >= 3;

  const [confirmQuick, setConfirmQuick] = useState(false);
  const quickStart = (force = false) => {
    // Never silently replace an unfinished game.
    if (unfinished && !force) {
      setConfirmQuick(true);
      return;
    }
    setConfirmQuick(false);
    try {
      startGame();
      navigate({ name: 'spy/game' });
    } catch (e) {
      toast(e instanceof GameError ? e.message : 'Не вдалося почати гру.');
      navigate({ name: 'spy/setup' });
    }
  };

  let resumeText = '';
  if (unfinished) {
    if (unfinished.phase === 'deal') resumeText = `Роздача: ${unfinished.dealIdx + 1}/${unfinished.players.length}`;
    else if (unfinished.phase === 'ready') resumeText = 'Ролі роздано, раунд не почався';
    else if (unfinished.timerTotal > 0) {
      const left = Math.ceil(timeLeft(unfinished, Date.now()) / 1000);
      resumeText = left > 0 ? `Раунд іде · лишилось ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'Раунд іде · час вийшов';
    } else resumeText = 'Раунд іде';
  }

  const [line1, line2] = summaryLine().split('\n');

  return (
    <Screen name="home">
      <div class="home">
        <header class="home__brand">
          <p class="home__kicker">Гра для компанії на одному телефоні</p>
          <h1 class="home__logo" aria-label="Шпигун">
            <span class="home__logo-line" aria-hidden="true">Шпи</span>
            <span class="home__logo-line" aria-hidden="true">гун</span>
            {/* The fly-poster "snipe": a strip pasted across the logo. */}
            <span class="snipe" aria-hidden="true">
              Хтось тут бреше
            </span>
          </h1>
          <p class="home__tag">Усі знають, де ви. Крім одного.</p>
        </header>

        {updateReady.value && !unfinished && (
          <div class="notice notice--update">
            <p>Є нова версія застосунку.</p>
            <Button kind="secondary" onClick={applyUpdate}>
              Оновити
            </Button>
          </div>
        )}
        {!unfinished && <UpdateNotice />}
        {storageIssue.value !== 'none' && (
          <div class="notice">
            <p>
              {storageIssue.value === 'unavailable'
                ? 'Браузер не дозволяє зберігати дані: налаштування й модулі зникнуть після закриття.'
                : storageIssue.value === 'quota'
                  ? 'Пам’ять для даних заповнена. Збережіть резервну копію й видаліть кілька власних модулів.'
                  : 'Частину збережених даних не вдалося прочитати — їх замінено стандартними.'}
            </p>
            <button type="button" class="notice__close" aria-label="Закрити" onClick={() => (storageIssue.value = 'none')}>
              <Icon name="close" size={18} />
            </button>
          </div>
        )}

        {unfinished && (
          <section class="resume" aria-label="Незавершений раунд">
            <p class="resume__title">Раунд не завершено</p>
            <p class="resume__state">{resumeText}</p>
            <div class="resume__actions">
              <Button kind="primary" icon="play" onClick={() => navigate({ name: 'spy/game' })}>
                Продовжити
              </Button>
              <Button kind="ghost" onClick={() => setConfirmDrop(true)}>
                Скинути
              </Button>
            </div>
          </section>
        )}

        <nav class="home__links" aria-label="Розділи">
          <button type="button" class="home-link" onClick={() => navigate({ name: 'spy/library' })}>
            <Icon name="stack" />
            <span>Модулі</span>
          </button>
          <button type="button" class="home-link" onClick={() => navigate({ name: 'spy/rules' })}>
            <Icon name="book" />
            <span>Правила</span>
          </button>
          <button type="button" class="home-link" onClick={() => navigate({ name: 'settings' })}>
            <Icon name="gear" />
            <span>Налаштування</span>
          </button>
        </nav>

        <nav class="home__main" aria-label="Почати">
          <Button kind="primary" size="lg" block onClick={() => navigate({ name: 'spy/setup' })}>
            Нова гра
          </Button>
          <button type="button" class="quick" onClick={() => quickStart()} disabled={!poolOk}>
            <span class="quick__label">Як минулого разу</span>
            <span class="quick__summary">{line1}</span>
            <span class="quick__summary quick__summary--mods">{poolOk ? line2 : 'Спершу виберіть модулі в «Новій грі»'}</span>
            <Icon name="play" class="quick__icon" />
          </button>
        </nav>

      </div>

      <Dialog
        open={confirmDrop}
        title="Скинути незавершений раунд?"
        onClose={() => setConfirmDrop(false)}
        actions={[
          {
            label: 'Скинути',
            kind: 'primary',
            onClick: () => {
              endGame();
              setConfirmDrop(false);
            },
          },
          { label: 'Ні, залишити', kind: 'ghost', onClick: () => setConfirmDrop(false) },
        ]}
      >
        <p>Ролі цього раунду зникнуть. Налаштування гри залишаться.</p>
      </Dialog>
      <Dialog
        open={confirmQuick}
        title="Почати нову гру?"
        onClose={() => setConfirmQuick(false)}
        actions={[
          { label: 'Так, роздати нові ролі', kind: 'primary', onClick: () => quickStart(true) },
          {
            label: 'Продовжити незавершену',
            kind: 'ghost',
            onClick: () => {
              setConfirmQuick(false);
              navigate({ name: 'spy/game' });
            },
          },
        ]}
      >
        <p>Незавершений раунд зникне.</p>
      </Dialog>
    </Screen>
  );
}
