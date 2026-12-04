import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { Screen, Sheet, TopBar } from '../../../core/ui/components';
import { t } from '../../../core/i18n';
import { OPTIONAL_ROLES, ROLES, ROLE_IDS, type RoleId } from '../logic/roles';
import { artUrl } from '../art';

/** Gallery and rules order: the core four, then the rest as the setup lists them. */
export const ROLE_ORDER: readonly RoleId[] = ['civilian', 'mafia', 'doctor', 'commissar', ...OPTIONAL_ROLES.filter((r) => r !== 'doctor' && r !== 'commissar')];

export function isRoleId(v: unknown): v is RoleId {
  return typeof v === 'string' && (ROLE_IDS as readonly string[]).includes(v);
}

/**
 * The card art in its brass frame. A missing or broken file leaves the dark plate with the name
 * (in the list) or no frame at all (in the sheet), never a broken image.
 */
function RoleArt({ id, large, children }: { id: RoleId; large?: boolean; children?: ComponentChildren }) {
  const src = artUrl(id, !large);
  const [failed, setFailed] = useState<string | null>(null);
  // The sheet has the name in its title: without art there is nothing to frame.
  if (large && (!src || failed === src)) return null;
  return (
    <span class={large ? 'mi-frame mi-frame--large' : 'mi-frame'}>
      <span class="mi-frame__plate">
        {src && failed !== src && <img class="mi-frame__img" src={src} alt="" decoding="async" loading={large ? undefined : 'lazy'} onError={() => setFailed(src)} />}
        {children}
      </span>
    </span>
  );
}

export function RolesScreen({ focus }: { focus?: string }) {
  const [open, setOpen] = useState<RoleId | null>(null);

  // Opened for one role (from the rules or the setup): bring its card into view and open it.
  useEffect(() => {
    if (!isRoleId(focus)) return;
    setOpen(focus);
    // After the app's own "new screen starts at the top" scroll, which runs after this effect.
    const raf = requestAnimationFrame(() => document.getElementById(`mi-role-${focus}`)?.scrollIntoView({ block: 'center' }));
    return () => cancelAnimationFrame(raf);
  }, [focus]);

  return (
    <Screen name="mafia-roles" game="mafia" dark>
      <TopBar title={t('mafia.home.linkRoles')} />
      <div class="mi-gallery-wrap">
        <ul class="mi-gallery">
          {ROLE_ORDER.map((id) => (
            <li key={id} class="mi-card" id={`mi-role-${id}`}>
              <button type="button" class="mi-card__btn" onClick={() => setOpen(id)}>
                <RoleArt id={id}>
                  <span class="mi-card__name">{t(`mafia.roles.${id}.name`)}</span>
                </RoleArt>
                <span class="mi-card__text">
                  <span class={`mi-team mi-team--${ROLES[id].team}`}>{t(`mafia.teams.${ROLES[id].team}`)}</span>
                  <span class="mi-card__short">{t(`mafia.roles.${id}.short`)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>

      <Sheet open={open !== null} onClose={() => setOpen(null)} title={open ? t(`mafia.roles.${open}.name`) : ''}>
        {open && (
          <div class="mi-sheet">
            <div class="mi-sheet__grid">
              <RoleArt id={open} large />
              <div class="mi-sheet__text">
                <p class={`mi-team mi-team--${ROLES[open].team}`}>{t(`mafia.teams.${ROLES[open].team}`)}</p>
                <p class="mi-sheet__full">{t(`mafia.roles.${open}.full`)}</p>
              </div>
            </div>
          </div>
        )}
      </Sheet>
    </Screen>
  );
}
