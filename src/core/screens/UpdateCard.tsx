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
import { t } from '../i18n';

function percent(st: Extract<UpdateState, { kind: 'downloading' }>): number {
  return st.total > 0 ? Math.min(100, Math.floor((st.loaded / st.total) * 100)) : 0;
}

function Progress({ st }: { st: Extract<UpdateState, { kind: 'downloading' }> }) {
  const p = percent(st);
  return (
    <div class="upd__bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={p} aria-label={t('core.update.progressLabel')}>
      <span class="upd__fill" style={{ width: `${p}%` }} />
    </div>
  );
}

/** The one button that moves an update forward, with its label for the current state. */
function actionLabel(st: UpdateState): string | null {
  switch (st.kind) {
    case 'available':
      return t('core.update.update');
    case 'error':
      return t('core.update.retry');
    case 'permission':
      return t('core.update.allowAndInstall');
    case 'ready':
      return t('core.update.install');
    default:
      return null;
  }
}

function message(st: UpdateState): string {
  switch (st.kind) {
    case 'available':
      return st.release.size
        ? t('core.update.availableWithSize', { version: st.release.version, size: formatSize(st.release.size) })
        : t('core.update.available', { version: st.release.version });
    case 'downloading':
      return t('core.update.downloading', { version: st.release.version, percent: percent(st) });
    case 'permission':
      return t('core.update.permission');
    case 'ready':
      return t('core.update.ready', { version: st.release.version });
    case 'error':
      return t(st.messageKey);
    case 'checking':
      return t('core.update.checking');
    case 'latest':
      return t('core.update.latest');
    case 'offline':
      return t('core.update.offline');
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
      <h2 class="block__title">{t('core.update.title')}</h2>
      <p class="block__hint">{t('core.update.hint', { version: currentVersion.value })}</p>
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
            {t('core.update.check')}
          </Button>
        )}
      </div>
    </section>
  );
}
