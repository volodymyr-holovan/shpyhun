/** Every role: the portrait, what it does in a line, and the whole text after a tap. */
import { useEffect, useState } from 'preact/hooks';
import { Screen, Sheet, TopBar } from '../../../core/ui/components';
import { t } from '../../../core/i18n';
import { OPTIONAL_ROLES, ROLES, ROLE_IDS, type RoleId } from '../logic/roles';
import { artUrl } from '../art';

/** The core four, then the rest as the setup lists them. */
export const ROLE_ORDER: readonly RoleId[] = ['civilian', 'mafia', 'doctor', 'commissar', ...OPTIONAL_ROLES.filter((r) => r !== 'doctor' && r !== 'commissar')];

export function isRoleId(v: unknown): v is RoleId {
  return typeof v === 'string' && (ROLE_IDS as readonly string[]).includes(v);
}

export function RolesScreen({ focus }: { focus?: string }) {
  const [open, setOpen] = useState<RoleId | null>(null);

  // Opened for one role (from the rules): bring it into view and open it.
  useEffect(() => {
    if (!isRoleId(focus)) return;
    setOpen(focus);
    // After the app's own "new screen starts at the top" scroll, which runs after this effect.
    const raf = requestAnimationFrame(() => document.getElementById(`mg-role-${focus}`)?.scrollIntoView({ block: 'center' }));
    return () => cancelAnimationFrame(raf);
  }, [focus]);

  return (
    <Screen name="mafia-roles" game="mafia">
      <TopBar title={t('mafia.home.linkRoles')} />
      <ul class="mg-gallery">
        {ROLE_ORDER.map((id) => (
          <li key={id} id={`mg-role-${id}`}>
            <button type="button" class="mg-tile" onClick={() => setOpen(id)}>
              <img class="mg-tile__art" src={artUrl(id, true)} srcset={`${artUrl(id, true)} 240w, ${artUrl(id)} 900w`} sizes="(min-width: 700px) 220px, 45vw" alt="" decoding="async" loading="lazy" />
              <span class="mg-tile__name">{t(`mafia.roles.${id}.name`)}</span>
            </button>
          </li>
        ))}
      </ul>
      <RoleSheet role={open} onClose={() => setOpen(null)} />
    </Screen>
  );
}

export function RoleSheet({ role, onClose }: { role: RoleId | null; onClose: () => void }) {
  return (
    <Sheet open={role !== null} onClose={onClose} title={role ? t(`mafia.roles.${role}.name`) : ''} wide>
      {role && (
        <div class="mg-about">
          <img class="mg-about__art" src={artUrl(role)} alt="" />
          <div>
            <p class="mg-about__team">{t(`mafia.teams.${ROLES[role].team}`)}</p>
            <p>{t(`mafia.roles.${role}.full`)}</p>
          </div>
        </div>
      )}
    </Sheet>
  );
}
