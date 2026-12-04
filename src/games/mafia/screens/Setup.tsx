/**
 * «Мафія» setup: one scroll, «Роздати ролі» always in the thumb zone. Only the player count is
 * needed; everything else has a working default (concept 06 §3, critique M13/M14).
 */
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { BottomBar, Button, IconButton, Screen, Segmented, Sheet, Stepper, Toggle, TopBar, toast, Dialog } from '../../../core/ui/components';
import { Icon } from '../../../core/ui/icons';
import { navigate } from '../../../core/ui/nav';
import { t, tn } from '../../../core/i18n';
import { roster, addPerson, renamePerson, togglePerson, removePerson, restorePerson, movePerson, NAME_MAX, ROSTER_MAX } from '../../../core/state/roster';
import { setup, patchSetup, toggleRole, players, table, startGame, SetupError, game, TIMER_AUTO, type MafiaSetup } from '../state/store';
import { autoDayMinutes, COMFORT_PLAYERS, lineup, mafiaFor, maxMafia, MAX_PLAYERS, MIN_PLAYERS, type Unavailable } from '../logic/setup';
import { OPTIONAL_ROLES, ROLES, type RoleId } from '../logic/roles';
import { artUrl } from '../art';

/** Above this many players, «Телефон» suggests a human host instead. */
const PHONE_COMFORT = 12;

function whyText(w: Unavailable, n: number): string {
  switch (w.why) {
    case 'players':
      return t('mafia.setup.why.players', { min: w.min });
    case 'tooMany':
      return t('mafia.setup.why.tooMany', { n });
    default:
      return t(`mafia.setup.why.${w.why}`);
  }
}

export function SetupScreen() {
  const s = setup.value;
  const present = players.value.length;
  const n = Math.max(MIN_PLAYERS, present);
  const [sheet, setSheet] = useState<RoleId | null>(null);

  const blocker = s.useNames && present < MIN_PLAYERS ? t('mafia.setup.blockerFew', { n: MIN_PLAYERS }) : '';

  const [replace, setReplace] = useState(false);
  const deal = (force = false) => {
    const cur = game.value;
    // Never silently replace a game waiting to be continued (review M9).
    if (!force && cur && cur.phase !== 'end') {
      setReplace(true);
      return;
    }
    setReplace(false);
    try {
      startGame();
      navigate({ name: 'mafia/game' });
    } catch (e) {
      toast(e instanceof SetupError ? e.message : t('mafia.setup.startFailed'));
    }
  };

  return (
    <Screen name="mafia-setup" game="mafia" dark>
      <TopBar title={t('mafia.setup.title')} />
      <div class="ms">
        <PlayersSection s={s} present={present} />
        <MafiaSection s={s} n={n} />
        <RolesSection s={s} n={n} onOpen={setSheet} />
        <HostSection s={s} n={n} />
        <TimerSection s={s} n={n} />
        <VariantsSection s={s} />
      </div>
      <BottomBar note={blocker || undefined}>
        <Button kind="primary" size="lg" block disabled={!!blocker} onClick={() => deal()}>
          {t('mafia.setup.deal')}
        </Button>
      </BottomBar>
      <RoleSheet role={sheet} onClose={() => setSheet(null)} />
      <Dialog
        open={replace}
        title={t('mafia.setup.replaceTitle')}
        onClose={() => setReplace(false)}
        actions={[
          { label: t('mafia.setup.replaceYes'), kind: 'primary', onClick: () => deal(true) },
          { label: t('mafia.setup.replaceNo'), kind: 'ghost', onClick: () => setReplace(false) },
        ]}
      >
        <p>{t('mafia.setup.replaceBody')}</p>
      </Dialog>
    </Screen>
  );
}

function SectionHead({ title, aside }: { title: string; aside?: string }) {
  return (
    <div class="ms-head">
      <h2 class="ms-head__title">{title}</h2>
      {aside && <span class="ms-head__aside">{aside}</span>}
    </div>
  );
}

/* ─────────────────────────── Players ─────────────────────────── */

function PlayersSection({ s, present }: { s: MafiaSetup; present: number }) {
  const host = s.host === 'host';
  const namesToggle = <Toggle checked={s.useNames} onChange={(useNames) => patchSetup({ useNames })} label={t('mafia.setup.useNames')} hint={t('mafia.setup.useNamesHint')} />;
  return (
    <section class="ms-sec ms-sec--players" aria-label={host ? t('mafia.setup.playersTitleHost') : t('mafia.setup.playersTitle')}>
      {/* With a host, the heading says outright that the host is not counted (critique M14). */}
      <SectionHead
        title={s.useNames ? t('mafia.setup.playersTitleCount', { n: present }) : t('mafia.setup.playersTitle')}
        aside={host ? t('mafia.setup.hostNotCounted') : undefined}
      />
      {s.useNames ? (
        <>
          {namesToggle}
          <RosterEditor present={present} />
        </>
      ) : (
        <>
          <div class="ms-count">
            <Stepper label={t('mafia.setup.playersStepper')} value={s.count} min={MIN_PLAYERS} max={MAX_PLAYERS} onChange={(count) => patchSetup({ count })} />
          </div>
          {s.count < COMFORT_PLAYERS && <p class="ms-note ms-note--ink">{t('mafia.setup.comfort', { n: COMFORT_PLAYERS })}</p>}
          <p class="ms-note">{t('mafia.setup.seatsNote')}</p>
          {namesToggle}
        </>
      )}
    </section>
  );
}

function RosterEditor({ present }: { present: number }) {
  const [name, setName] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [ordering, setOrdering] = useState(false);
  const list = roster.value;
  const marked = list.filter((p) => p.present).length;

  const add = () => {
    if (!name.trim()) return;
    if (list.length >= ROSTER_MAX) {
      toast(t('mafia.setup.rosterFull'));
      return;
    }
    if (addPerson(name)) setName('');
  };
  const remove = (id: string) => {
    const snap = removePerson(id);
    if (snap) toast(t('mafia.setup.personRemoved', { name: snap.person.name }), { label: t('mafia.setup.undo'), run: () => restorePerson(snap) });
  };
  const commit = (id: string) => {
    if (draft.trim()) renamePerson(id, draft);
    setEditing(null);
  };

  return (
    <div class="ms-roster">
      <form
        class="ms-roster__add"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <input
          class="field"
          value={name}
          maxLength={NAME_MAX}
          placeholder={t('mafia.setup.namePlaceholder')}
          aria-label={t('mafia.setup.newNameLabel')}
          autocomplete="off"
          autocapitalize="words"
          enterKeyHint="done"
          name="shp-mafia-new-player"
          onInput={(e) => setName((e.currentTarget as HTMLInputElement).value)}
        />
        <IconButton icon="plus" label={t('mafia.setup.addPlayer')} onClick={add} />
      </form>
      {list.length === 0 ? (
        <p class="ms-note">{t('mafia.setup.rosterEmpty')}</p>
      ) : (
        <>
          <p class="ms-note">{t('mafia.setup.rosterHint')}</p>
          <ol class="ms-people">
            {list.map((p, i) => (
              <li key={p.id} class={['ms-person', !p.present && 'is-off'].filter(Boolean).join(' ')}>
                <label class="ms-person__check">
                  <input type="checkbox" checked={p.present} onChange={() => togglePerson(p.id)} aria-label={t('mafia.setup.personPlays', { name: p.name })} />
                  <span class="ms-person__box" aria-hidden="true">
                    <Icon name="check" size={16} />
                  </span>
                </label>
                {editing === p.id ? (
                  <input
                    class="field ms-person__input"
                    value={draft}
                    maxLength={NAME_MAX}
                    autoFocus
                    autocomplete="off"
                    aria-label={t('mafia.setup.personRename')}
                    enterKeyHint="done"
                    onInput={(e) => setDraft((e.currentTarget as HTMLInputElement).value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commit(p.id);
                      if (e.key === 'Escape') setEditing(null);
                    }}
                    onBlur={() => commit(p.id)}
                  />
                ) : (
                  <button
                    type="button"
                    class="ms-person__name"
                    dir="auto"
                    onClick={() => {
                      setDraft(p.name);
                      setEditing(p.id);
                    }}
                  >
                    {p.name}
                  </button>
                )}
                <div class="ms-person__tools">
                  {ordering ? (
                    <>
                      <IconButton icon="up" label={t('mafia.setup.personUp', { name: p.name })} disabled={i === 0} onClick={() => movePerson(p.id, -1)} />
                      <IconButton icon="down" label={t('mafia.setup.personDown', { name: p.name })} disabled={i === list.length - 1} onClick={() => movePerson(p.id, 1)} />
                    </>
                  ) : (
                    <IconButton icon="trash" label={t('mafia.setup.personRemove', { name: p.name })} onClick={() => remove(p.id)} />
                  )}
                </div>
              </li>
            ))}
          </ol>
          {list.length > 1 && (
            <button type="button" class="ms-link" aria-pressed={ordering} onClick={() => setOrdering(!ordering)}>
              {ordering ? t('mafia.setup.orderDone') : t('mafia.setup.orderChange')}
            </button>
          )}
          {present < MIN_PLAYERS && <p class="ms-note ms-note--ink">{t('mafia.setup.presentTooFew', { players: tn('core.units.player', present), min: MIN_PLAYERS })}</p>}
          {present >= MIN_PLAYERS && present < COMFORT_PLAYERS && <p class="ms-note ms-note--ink">{t('mafia.setup.comfort', { n: COMFORT_PLAYERS })}</p>}
          {marked > MAX_PLAYERS && <p class="ms-note ms-note--ink">{t('mafia.setup.presentTooMany', { n: marked, max: MAX_PLAYERS })}</p>}
        </>
      )}
    </div>
  );
}

/* ─────────────────────────── Mafia ─────────────────────────── */

function MafiaSection({ s, n }: { s: MafiaSetup; n: number }) {
  const l = table.value;
  const seats = mafiaFor(n, s.mafia);
  const auto = mafiaFor(n, 0);
  const max = maxMafia(n);
  const maniac = l.active.includes('maniac');
  const town = n - seats;
  return (
    <section class="ms-sec" aria-label={t('mafia.setup.mafiaTitle')}>
      <SectionHead title={t('mafia.setup.mafiaTitle')} />
      <Segmented
        label={t('mafia.setup.mafiaCountLabel')}
        value={s.mafia === 0 ? 'auto' : 'manual'}
        onChange={(v) => patchSetup({ mafia: v === 'auto' ? 0 : auto })}
        options={[
          { value: 'auto', label: t('mafia.setup.mafiaAuto', { n: auto }) },
          { value: 'manual', label: t('mafia.setup.mafiaManual') },
        ]}
      />
      {s.mafia !== 0 && (
        <div class="ms-line">
          <span class="ms-line__label">{t('mafia.setup.mafiaCountLabel')}</span>
          <Stepper label={t('mafia.setup.mafiaStepper')} value={seats} min={1} max={max} onChange={(mafia) => patchSetup({ mafia })} />
        </div>
      )}
      <p class="ms-result" data-testid="mafia-result">
        {maniac
          ? t('mafia.setup.mafiaResultManiac', { mafia: l.mafia, town: tn('mafia.setup.town', town) })
          : t('mafia.setup.mafiaResult', { mafia: l.mafia, town: tn('mafia.setup.town', town) })}
      </p>
      {maniac && <p class="ms-note">{t('mafia.setup.maniacSeat')}</p>}
    </section>
  );
}

/* ─────────────────────────── Roles ─────────────────────────── */

function RolesSection({ s, n, onOpen }: { s: MafiaSetup; n: number; onOpen: (r: RoleId) => void }) {
  const l = table.value;
  const enabled = new Set(s.roles);
  const skipped = new Map(l.skipped.map((x) => [x.role, x.why] as const));
  return (
    <section class="ms-sec ms-sec--roles" aria-label={t('mafia.setup.rolesTitle')}>
      <SectionHead title={t('mafia.setup.rolesTitle')} />
      <ul class="ms-roles">
        {(['civilian', 'mafia'] as const).map((r) => (
          <RoleRow key={r} role={r} onOpen={onOpen}>
            <span class="ms-role__always">{t('mafia.setup.always')}</span>
          </RoleRow>
        ))}
        {OPTIONAL_ROLES.map((r) => {
          const on = enabled.has(r);
          const why = on ? skipped.get(r) : undefined;
          // An off role that would not fit says so up front, so nobody has to discover it by tapping.
          let would: Unavailable | undefined;
          if (!on) {
            const probe = lineup(n, new Set([...s.roles, r]), s.mafia);
            would = probe.skipped.find((x) => x.role === r)?.why;
          }
          const name = t(`mafia.roles.${r}.name`);
          return (
            <RoleRow
              key={r}
              role={r}
              onOpen={onOpen}
              state={why ? 'skipped' : on ? 'on' : 'off'}
              note={why ? t('mafia.setup.skipped', { why: whyText(why, n) }) : would ? whyText(would, n) : undefined}
            >
              <label class="toggle ms-role__switch">
                <input type="checkbox" role="switch" class="toggle__input" checked={on} aria-label={t('mafia.setup.roleSwitch', { name })} onChange={(e) => toggleRole(r, (e.currentTarget as HTMLInputElement).checked)} />
                <span class="toggle__track" aria-hidden="true">
                  <span class="toggle__thumb" />
                </span>
              </label>
            </RoleRow>
          );
        })}
      </ul>
    </section>
  );
}

function RoleRow({ role, onOpen, state = 'on', note, children }: { role: RoleId; onOpen: (r: RoleId) => void; state?: 'on' | 'off' | 'skipped'; note?: string; children: ComponentChildren }) {
  const name = t(`mafia.roles.${role}.name`);
  return (
    <li class={`ms-role is-${state}`} data-role={role}>
      <button type="button" class="ms-role__main" aria-label={t('mafia.setup.roleDetails', { name })} onClick={() => onOpen(role)}>
        <RoleArt role={role} small class="ms-role__art" />
        <span class="ms-role__name">{name}</span>
        <span class="ms-role__short">{t(`mafia.roles.${role}.short`)}</span>
        {note && <span class="ms-role__why">{note}</span>}
      </button>
      <span class="ms-role__ctl">{children}</span>
    </li>
  );
}

/** The card art, or an empty brass frame while a role has no drawing yet (never a broken image). */
function RoleArt({ role, small, class: cls }: { role: RoleId; small?: boolean; class: string }) {
  const src = artUrl(role, small);
  if (!src) return <span class={`${cls} is-blank`} aria-hidden="true" />;
  return <img class={cls} src={src} alt="" width={small ? 44 : 900} height={small ? 66 : 1350} decoding="async" loading={small ? 'lazy' : undefined} />;
}

function RoleSheet({ role, onClose }: { role: RoleId | null; onClose: () => void }) {
  return (
    <Sheet open={role !== null} onClose={onClose} title={role ? t(`mafia.roles.${role}.name`) : ''}>
      {role && (
        <div class="ms-sheet">
          <RoleArt role={role} class="ms-sheet__art" />
          <div class="ms-sheet__text">
            <p class="ms-sheet__team">{t(`mafia.teams.${ROLES[role].team}`)}</p>
            <p class="ms-sheet__full">{t(`mafia.roles.${role}.full`)}</p>
          </div>
        </div>
      )}
    </Sheet>
  );
}

/* ─────────────────────────── Host, timer, variants ─────────────────────────── */

function HostSection({ s, n }: { s: MafiaSetup; n: number }) {
  return (
    <section class="ms-sec" aria-label={t('mafia.setup.hostTitle')}>
      <SectionHead title={t('mafia.setup.hostTitle')} />
      <Segmented
        label={t('mafia.setup.hostLabel')}
        value={s.host}
        onChange={(host) => patchSetup({ host })}
        options={[
          { value: 'host', label: t('mafia.setup.hostHost') },
          { value: 'phone', label: t('mafia.setup.hostPhone') },
        ]}
      />
      <p class="ms-note">{s.host === 'host' ? t('mafia.setup.hostHostHint') : t('mafia.setup.hostPhoneHint')}</p>
      {s.host === 'phone' && n > PHONE_COMFORT && <p class="ms-note ms-note--ink">{t('mafia.setup.bigGroup')}</p>}
      {/* «Телефон» hosts an eyes-closed night: it always speaks. */}
      {s.host === 'host' && <Toggle checked={s.voiceHost} onChange={(v) => patchSetup({ voiceHost: v })} label={t('mafia.setup.voice')} />}
    </section>
  );
}

function TimerSection({ s, n }: { s: MafiaSetup; n: number }) {
  const auto = autoDayMinutes(n);
  const mode = s.timer === 0 ? 'off' : s.timer === TIMER_AUTO ? 'auto' : 'manual';
  const minutes = s.timer > 0 ? Math.max(1, Math.round(s.timer / 60)) : auto;
  return (
    <section class="ms-sec" aria-label={t('mafia.setup.timerTitle')}>
      <SectionHead title={t('mafia.setup.timerTitle')} />
      <Segmented
        label={t('mafia.setup.timerLabel')}
        value={mode}
        onChange={(v) => patchSetup({ timer: v === 'off' ? 0 : v === 'auto' ? TIMER_AUTO : auto * 60 })}
        options={[
          { value: 'off', label: t('mafia.setup.timerOff') },
          { value: 'auto', label: t('mafia.setup.timerAuto', { n: auto }) },
          { value: 'manual', label: t('mafia.setup.timerManual') },
        ]}
      />
      {mode === 'manual' && (
        <div class="ms-line">
          <span class="ms-line__label">{t('mafia.setup.timerMinutes')}</span>
          <Stepper label={t('mafia.setup.timerStepper')} value={minutes} min={1} max={30} onChange={(m) => patchSetup({ timer: m * 60 })} />
        </div>
      )}
    </section>
  );
}

type VariantKey = keyof MafiaSetup['rules'];
const VARIANT_DEFAULTS: Record<VariantKey, boolean> = { firstNightKill: false, closed: false, lastWord: true, raiseAll: false, suicideEnds: false };

function VariantsSection({ s }: { s: MafiaSetup }) {
  const [open, setOpen] = useState(false);
  const suicide = s.roles.includes('suicide');
  const keys: VariantKey[] = ['firstNightKill', 'closed', 'lastWord', 'raiseAll', ...(suicide ? (['suicideEnds'] as const) : [])];
  const changed = keys.filter((k) => s.rules[k] !== VARIANT_DEFAULTS[k]).length;
  const set = (k: VariantKey, v: boolean) => patchSetup({ rules: { ...s.rules, [k]: v } });
  return (
    <section class={['ms-sec', 'ms-sec--variants', open && 'is-open'].filter(Boolean).join(' ')}>
      <button type="button" class="ms-fold" aria-expanded={open} aria-controls="ms-variants" onClick={() => setOpen(!open)}>
        <span class="ms-head__title">{t('mafia.setup.variantsTitle')}</span>
        {changed > 0 && <span class="ms-head__aside">{t('mafia.setup.variantsChanged', { n: changed })}</span>}
        <Icon name="down" class="ms-fold__chev" />
      </button>
      {open && (
        <div class="ms-variants" id="ms-variants">
          {keys.map((k) => (
            <Toggle key={k} checked={s.rules[k]} onChange={(v) => set(k, v)} label={t(`mafia.setup.${k}`)} hint={t(`mafia.setup.${k}Hint`)} />
          ))}
        </div>
      )}
    </section>
  );
}
