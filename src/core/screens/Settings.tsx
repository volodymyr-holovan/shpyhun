import { useState } from 'preact/hooks';
import { settings, patchSettings } from '../state/settings';
// Backups hold the spy game's data today; with more games each will add its own section.
import { makeBackup, readBackup, applyBackup, userModules, type BackupPreview } from '../../games/spy/state/store';
import { resetApp } from '../../boot';
import { START_ROUTE } from '../../games/registry';
import { Button, Dialog, HoldButton, Screen, Segmented, Toggle, TopBar, toast } from '../ui/components';
import { inNativeShell, pickTextFile, saveFile } from '../platform/platform';
import { countLabel, FORMS } from '../logic/text';
import { resetTo } from '../ui/nav';
import { UpdateSettings } from './UpdateCard';
import { currentVersion } from '../platform/update';


export function SettingsScreen() {
  const st = settings.value;
  const native = inNativeShell();
  const [restore, setRestore] = useState<BackupPreview | null>(null);

  const backup = () => {
    const date = new Date().toISOString().slice(0, 10);
    void saveFile(`shpyhun-backup-${date}.json`, makeBackup()).then((r) => {
      if (r === 'saved') toast(native ? 'Копію збережено.' : 'Копію збережено в завантаженнях.');
      else if (r === 'failed') toast('Не вдалося зберегти файл.');
    });
  };
  const pick = async () => {
    const r = await pickTextFile();
    if (!r.ok) {
      if (r.reason === 'too-big') toast('Файл завеликий для резервної копії.');
      else if (r.reason === 'unreadable') toast('Не вдалося прочитати файл.');
      return;
    }
    const b = readBackup(r.text);
    if (!b) toast('Це не резервна копія «Шпигуна».');
    else setRestore(b);
  };

  return (
    <Screen name="settings">
      <TopBar title="Налаштування" />
      <div class="settings">
        <section class="block">
          <h2 class="block__title">Тема меню</h2>
          <Segmented
            label="Тема"
            value={st.theme}
            onChange={(theme) => patchSettings({ theme })}
            options={[
              { value: 'system', label: 'Як у системі' },
              { value: 'light', label: 'Світла' },
              { value: 'dark', label: 'Темна' },
            ]}
          />
          <p class="block__hint">Екрани самої гри завжди темні: у напівтемряві світлий екран видно з іншого кінця кімнати.</p>
        </section>

        <section class="block">
          <h2 class="block__title">Як показувати роль</h2>
          <Segmented
            label="Показ ролі"
            value={st.reveal}
            onChange={(reveal) => patchSettings({ reveal })}
            options={[
              { value: 'hold', label: 'Утримуванням' },
              { value: 'tap', label: 'Дотиком' },
            ]}
          />
          <p class="block__hint">
            {st.reveal === 'hold'
              ? 'Роль видно, поки палець на екрані. Найнадійніше: передати телефон із відкритою роллю неможливо.'
              : 'Дотик відкриває роль, ще один — ховає. Через 8 секунд вона сховається сама.'}
          </p>
        </section>

        <section class="block">
          <Toggle checked={st.haptics} onChange={(haptics) => patchSettings({ haptics })} label="Вібрація" hint={native ? undefined : 'На iPhone у браузері вібрація не працює — там буде лише звук.'} />
          <Toggle checked={st.sound} onChange={(sound) => patchSettings({ sound })} label="Звук, коли час вийшов" />
          <Toggle checked={st.keepAwake} onChange={(keepAwake) => patchSettings({ keepAwake })} label="Не гасити екран під час гри" />
        </section>

        <section class="block">
          <h2 class="block__title">Резервна копія</h2>
          <p class="block__hint">
            {native
              ? 'Ваші модулі, список гравців і налаштування в одному файлі. Знадобиться, щоб перенести все на інший телефон або не втратити після перевстановлення.'
              : 'Ваші модулі, список гравців і налаштування в одному файлі. Браузер може стерти дані, якщо довго не відкривати застосунок, — копія про всяк випадок.'}
            {userModules.value.length > 0 && ` Зараз у вас ${countLabel(userModules.value.length, FORMS.module)}.`}
          </p>
          <div class="block__buttons">
            <Button icon="download" onClick={backup}>
              Зберегти копію
            </Button>
            <Button icon="upload" onClick={pick}>
              Відновити
            </Button>
          </div>
        </section>

        <UpdateSettings />

        <section class="block block--danger">
          <h2 class="block__title">Почати з чистого аркуша</h2>
          <p class="block__hint">Видалить ваші модулі, список гравців і всі налаштування. Повернути не вийде.</p>
          <HoldButton
            kind="danger"
            block
            ms={1500}
            hint="Утримуйте півтори секунди"
            onDone={() => {
              void resetApp().then(() => {
                toast('Усе скинуто до початкового стану.');
                resetTo(START_ROUTE);
              });
            }}
          >
            Скинути все
          </HoldButton>
        </section>

        <footer class="about">
          <p>Шпигун {currentVersion.value}</p>
          <p>Грає без інтернету. Без реклами, акаунтів і збору даних — усе зберігається лише на цьому пристрої.</p>
        </footer>
      </div>

      <Dialog
        open={restore !== null}
        title="Відновити з копії?"
        onClose={() => setRestore(null)}
        actions={[
          {
            label: 'Відновити',
            kind: 'primary',
            onClick: () => {
              if (restore) applyBackup(restore);
              setRestore(null);
              toast('Дані відновлено.');
            },
          },
          { label: 'Скасувати', kind: 'ghost', onClick: () => setRestore(null) },
        ]}
      >
        {restore && (
          <p>
            У копії: {countLabel(restore.modules.length, FORMS.module)}, {countLabel(restore.roster.length, FORMS.player)} у списку. Поточні власні модулі й список гравців буде замінено.
          </p>
        )}
      </Dialog>
    </Screen>
  );
}
