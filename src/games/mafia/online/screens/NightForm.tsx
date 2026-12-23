/** The night on one's own phone (concept §5.2). */
import { useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import type { MafiaOnline } from '../store';
import { inMask, roleOfCode, type AskKind, type MafiaSlice, type MafiaView } from '../logic';
import { isMafia } from '../../logic/roles';
import { Button } from '../../../../core/ui/components';
import { GuardedButton, RevealPad } from '../../../../core/ui/deal';
import { t } from '../../../../core/i18n';
import { RoleCover } from '../../screens/game/Card';
import { hideArmsAt, useOwnReveal } from './Own';
import { phaseLine, seatName } from './said';

/** The opening tap lifts over the names: taps right after opening are not picks. */
const PICK_AFTER_MS = 400;

/** The question's words: the offline night's where the meaning is the same (concept §13). */
function askText(k: AskKind): string {
  switch (k) {
    case 'compare':
    case 'compare2':
    case 'link2':
    case 'trust':
      return t(`mafia.online.night.ask.${k}`);
    case 'checkDon':
      return t('mafia.game.night.ask.check');
    case 'suspect':
      return t('mafia.game.night.ask.cover');
    default:
      return t(`mafia.game.night.ask.${k}`);
  }
}

/** Polite announcements at 20 s and 10 s left (concept §5.2): the same words for every role. */
function leftAnnouncement(left: number): string {
  if (left <= 0) return '';
  if (left <= 10) return t('mafia.game.night.left', { n: 10 });
  if (left <= 20) return t('mafia.game.night.left', { n: 20 });
  return '';
}

/**
 * The night form is the same for every living player: covered until tapped, the same number of
 * questions, everybody alive on the list (nothing greyed out), the same refusal line in the same place
 * for every role, one question at a time, the shared line at the foot. Picks live in the store, so the
 * slots send them while the form is covered. Changing a tag or a class for one role gives it away
 * (tests/e2e/mafia-online.spec.ts compares the pages).
 */
export function NightForm({ m, v, slice, band }: { m: MafiaOnline; v: MafiaView; slice: MafiaSlice; band: ComponentChildren }) {
  const r = useOwnReveal();
  const [editing, setEditing] = useState<number | null>(null);
  const [refused, setRefused] = useState(0);
  const now = m.now.value;
  const sch = v.sched!;
  const asks = slice.asks!;
  const picks = m.picks.value;
  const locked = now >= sch.lockAt;
  const paused = !sch.running;
  const readOnly = locked || paused;
  const missing = asks.findIndex((_, i) => (picks[i] ?? -1) < 0);
  const open = readOnly ? null : (editing ?? (missing >= 0 ? missing : null));
  const left = Math.max(0, Math.ceil((sch.lockAt - now) / 1000));
  const living = v.seats.filter((x) => x.alive);
  const role = roleOfCode(slice.role);
  const chosen = asks.map((_, i) => picks[i] ?? -1).filter((x) => x >= 0);

  const armed = () => r.shownAt !== null && performance.now() - r.shownAt > PICK_AFTER_MS;
  const tap = (seat: number) => {
    if (!armed() || open === null) return;
    const [kind, mask] = asks[open]!;
    const ok = inMask(mask, seat) && !((kind === 'compare2' || kind === 'link2') && picks[0] === seat);
    if (!ok) {
      setRefused((n) => n + 1);
      return;
    }
    if (m.pick(open, seat)) {
      setRefused(0);
      setEditing(open + 1 < asks.length ? open + 1 : null);
    }
  };

  // The shared line: the countdown for everyone; for the family also the target and suggestions, only while the form is open.
  const shared: string[] = [paused ? t('mafia.online.paused') : locked ? t('mafia.online.night.locked') : t('mafia.game.night.left', { n: left })];
  if (r.shown && role && isMafia(role) && slice.sugg && slice.shooter !== undefined && slice.shooter >= 0) {
    const sh = slice.shooter;
    let target = sh === slice.seat ? (picks[0] ?? -1) : -1;
    for (let i = 0; i + 1 < slice.sugg.length; i += 2) if (slice.sugg[i] === sh && sh !== slice.seat) target = slice.sugg[i + 1]!;
    shared.push(target >= 0 ? t('mafia.online.night.target', { name: seatName(v, target) }) : t('mafia.online.night.noTarget'));
    const others = new Set<number>();
    for (let i = 0; i + 1 < slice.sugg.length; i += 2) if (slice.sugg[i] !== sh) others.add(slice.sugg[i + 1]!);
    if (others.size) shared.push(t('mafia.online.night.suggested', { names: [...others].map((s) => seatName(v, s)).join(', ') }));
  }
  // The no-break space makes a second refusal a new text for a screen reader.
  const refuseText = refused ? t('mafia.online.night.refused') + (refused % 2 ? '' : '\u00a0') : '';
  const mineText = t('mafia.online.night.mine', { names: chosen.length ? chosen.map((x) => seatName(v, x)).join(', ') : t('mafia.online.night.none') });
  const title = phaseLine(v);

  return (
    <div class="play mo-night">
      {band}
      {r.shown ? (
        // .role-card: an open form disappears together with every open card (core/styles/base.css).
        <section class="role-card mo-form" aria-label={title}>
          {open !== null ? (
            <>
              <h1 class="mg-ask">{askText(asks[open]![0])}</h1>
              {open > 0 && chosen.length > 0 && <p class="note mo-form__mine">{mineText}</p>}
              <div class="mg-picks" role="radiogroup" aria-label={askText(asks[open]![0])}>
                {living.map((x) => (
                  <button key={x.seat} type="button" role="radio" aria-checked={picks[open] === x.seat} class={picks[open] === x.seat ? 'pick is-on' : 'pick'} onClick={() => tap(x.seat)} dir="auto">
                    {x.name}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <h1 class="mg-ask" dir="auto">
                {locked ? t('mafia.online.night.locked') : paused ? t('mafia.online.paused') : mineText}
              </h1>
              {readOnly ? (
                <p class="lead" dir="auto">
                  {mineText}
                </p>
              ) : (
                <Button
                  class="mo-form__change"
                  onClick={() => {
                    if (!armed()) return;
                    setRefused(0);
                    setEditing(0);
                  }}
                >
                  {t('mafia.game.night.change')}
                </Button>
              )}
            </>
          )}
        </section>
      ) : (
        <div class="deal__stage">
          <RoleCover who={title} hint={t('mafia.online.night.intro')} lit={v.seats.map(() => false)} />
        </div>
      )}
      <div class={r.shown ? 'dock mo-night__dock is-open' : 'dock mo-night__dock'}>
        <div class="mo-night__said">
          <p class="mo-night__refused" aria-live="polite">
            {r.shown ? refuseText : ''}
          </p>
          <p class="mo-night__shared" dir="auto">
            {shared.join('\n')}
          </p>
        </div>
        {r.shown ? (
          <GuardedButton armAt={hideArmsAt(r)} class="btn btn--secondary mo-night__hide" onTap={() => r.hide()}>
            {t('mafia.game.recheck.hide')}
          </GuardedButton>
        ) : (
          <RevealPad pad={r.padProps} shown={false} pressing={r.pressing} word={t('mafia.online.night.cover')} />
        )}
        <p class="visually-hidden" aria-live="polite">
          {readOnly ? '' : leftAnnouncement(left)}
        </p>
      </div>
    </div>
  );
}
