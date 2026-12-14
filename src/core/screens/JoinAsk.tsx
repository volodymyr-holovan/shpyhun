/** A room link opened while something is unfinished: ask before leaving it (src/room-link.ts). */
import { Dialog } from '../ui/components';
import { joinAsk } from '../state/join';
import { t } from '../i18n';

export function JoinAsk() {
  const a = joinAsk.value;
  if (!a) return null;
  const game = t(a.title);
  return (
    <Dialog
      open
      title={t('core.online.linkAsk')}
      onClose={() => (joinAsk.value = null)}
      actions={[
        { label: t('core.online.join'), kind: 'primary', onClick: a.join },
        { label: t('core.online.linkStay'), kind: 'secondary', onClick: a.stay },
      ]}
    >
      {/* The word joiners keep the code on one line. */}
      <p>{a.room === null ? t('core.online.linkAskGame', { game }) : t('core.online.linkAskRoom', { code: a.room.replace(/-/g, '-\u2060'), game })}</p>
    </Dialog>
  );
}
