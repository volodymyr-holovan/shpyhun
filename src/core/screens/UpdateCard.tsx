/**
 * Update UI for the Android app: a notice on the home screen when a new version is out,
 * and the «Оновлення» block in the settings.
 *
 * Class names (for the stylist):
 *   notice--update  – home notice (reuses .notice)
 *   upd__bar / upd__fill – download progress
 *   upd__state      – status line in settings
 */
import { appUpdate, canUpdate, checkForUpdate, currentVersion, formatSize, startUpdate, type UpdateState } from '../platform/update';
import { Button } from '../ui/components';

function percent(st: Extract<UpdateState, { kind: 'downloading' }>): number {
  return st.total > 0 ? Math.min(100, Math.floor((st.loaded / st.total) * 100)) : 0;
}

function Progress({ st }: { st: Extract<UpdateState, { kind: 'downloading' }> }) {
  const p = percent(st);
  return (
    <div class="upd__bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={p} aria-label="Завантаження оновлення">
      <span class="upd__fill" style={{ width: `${p}%` }} />
    </div>
  );
}

/** The one button that moves an update forward, with its label for the current state. */
function actionLabel(st: UpdateState): string | null {
  switch (st.kind) {
    case 'available':
      return 'Оновити';
    case 'error':
      return 'Спробувати ще раз';
    case 'permission':
      return 'Дозволити й встановити';
    case 'ready':
      return 'Встановити';
    default:
      return null;
  }
}

function message(st: UpdateState): string {
  switch (st.kind) {
    case 'available':
      return `Вийшла версія ${st.release.version}${st.release.size ? ` · ${formatSize(st.release.size)}` : ''}.`;
    case 'downloading':
      return `Завантаження версії ${st.release.version}… ${percent(st)}%`;
    case 'permission':
      return 'Android просить дозволити «Шпигуну» встановлювати оновлення. Увімкніть дозвіл і поверніться сюди.';
    case 'ready':
      return `Версію ${st.release.version} завантажено. Підтвердьте встановлення у вікні Android.`;
    case 'error':
      return st.message;
    case 'checking':
      return 'Перевіряємо…';
    case 'latest':
      return 'У вас остання версія.';
    case 'offline':
      return 'Не вдалося зв’язатися з GitHub. Перевірте інтернет.';
    default:
      return '';
  }
}

/** Home screen: shown only while there is something to do. */
export function UpdateNotice() {
  const st = appUpdate.value;
  if (!canUpdate.value || !['available', 'downloading', 'permission', 'ready', 'error'].includes(st.kind)) return null;
  const label = actionLabel(st);
  return (
    <div class="notice notice--update notice--app-update" role="status">
      <div class="upd">
        <p>{message(st)}</p>
        {st.kind === 'downloading' && <Progress st={st} />}
      </div>
      {label && (
        <Button kind="secondary" onClick={() => void startUpdate()}>
          {label}
        </Button>
      )}
    </div>
  );
}

/** Settings: version, status and a manual check. */
export function UpdateSettings() {
  if (!canUpdate.value) return null;
  const st = appUpdate.value;
  const label = actionLabel(st);
  const busy = st.kind === 'checking' || st.kind === 'downloading';
  return (
    <section class="block">
      <h2 class="block__title">Оновлення</h2>
      <p class="block__hint">
        Версія {currentVersion.value}. Застосунок сам перевіряє нові версії на GitHub і пропонує оновитися. Більше він нічого не надсилає.
      </p>
      {message(st) && (
        <p class="upd__state" role="status">
          {message(st)}
        </p>
      )}
      {st.kind === 'downloading' && <Progress st={st} />}
      <div class="block__buttons">
        {label ? (
          <Button kind="primary" onClick={() => void startUpdate()}>
            {label}
          </Button>
        ) : (
          <Button icon="download" disabled={busy} onClick={() => void checkForUpdate(true)}>
            Перевірити оновлення
          </Button>
        )}
      </div>
    </section>
  );
}
