import type { ComponentChildren } from 'preact';
import { formLink } from '../platform/forms';
import { Sheet } from '../ui/components';
import { t } from '../i18n';

const Way = ({ href, title, hint, onGo }: { href: string; title: string; hint: ComponentChildren; onGo: () => void }) => (
  <a class="row row--way" href={href} target="_blank" rel="noopener noreferrer" onClick={onGo}>
    <span class="row__main">
      <span class="row__label">{title}</span>
      <span class="row__hint">{hint}</span>
    </span>
  </a>
);

export function FeedbackSheet({ open, onClose, game }: { open: boolean; onClose: () => void; game?: string }) {
  return (
    <Sheet open={open} onClose={onClose} title={t('core.feedback.title')}>
      <div class="ways-out">
        <Way href={formLink('story', game)} title={t('core.feedback.story')} hint={t('core.feedback.storyHint')} onGo={onClose} />
        <Way href={formLink('bug', game)} title={t('core.feedback.bug')} hint={t('core.feedback.bugHint')} onGo={onClose} />
      </div>
      <p class="block__hint ways-out__note">{t('core.feedback.note')}</p>
    </Sheet>
  );
}
