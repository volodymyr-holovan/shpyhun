/**
 * The night. The phone leads it from the middle of the table and only whoever wakes looks at it; or a
 * host holds it, reads the lines out (or lets the narrator) and marks what the woken ones point at.
 */
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Button, IconButton } from '../../../../core/ui/components';
import { haptic } from '../../../../core/ui/device';
import { GuardedButton, HANDOVER_GUARD_MS, NextButton } from '../../../../core/ui/deal';
import { t } from '../../../../core/i18n';
import { Days } from './course';
import { checkAnswer, choose, compareAnswer, isAlive, script, type Ask, type MafiaGame } from '../../logic/engine';
import { planStep, type StepPlan } from '../../logic/night';
import { dawn } from '../../logic/story';
import { commit, game, setGame } from '../../state/store';
import { lineText, type VoiceId } from '../../voice';
import { Town } from '../../town';
import { allowed, PickGrid, pickOf, picksFor, tapped } from './Picks';
import { useIdle } from './Table';
import { currentStep, useTimeline, type Timeline } from './timeline';

/** A host who stopped to think has a minute; then the roles leave the screen. */
const HOST_IDLE_MS = 60_000;
/** How long the answer of a check stays on the phone in the middle of the table. */
const ANSWER_MS = 3_000;

/** «Ніч 2», or «Ніч знайомства» for Cupid's night 0. */
export function nightTitle(g: MafiaGame): string {
  return g.night === 0 ? t('mafia.game.night.acquaintance') : t('mafia.game.night.title', { n: g.night });
}

function askText(ask: Ask): string {
  if (ask.kind === 'kill' && ask.role === 'maniac') return t('mafia.game.night.ask.killAlone');
  return t(`mafia.game.night.ask.${ask.kind}` as const);
}

/** The answer a check gives, as the words shown to the one who asked. */
function answerText(g: MafiaGame, ask: Ask, pick: number | [number, number]): string | null {
  if (ask.kind === 'check' && typeof pick === 'number') {
    const yes = checkAnswer(g, ask.role, pick);
    if (ask.role === 'commissar') return yes ? t('mafia.game.night.isMafia') : t('mafia.game.night.notMafia');
    return yes ? t('mafia.game.night.isCommissar') : t('mafia.game.night.notCommissar');
  }
  if (ask.kind === 'compare' && Array.isArray(pick)) return compareAnswer(g, pick[0], pick[1]) ? t('mafia.game.night.sameTeam') : t('mafia.game.night.diffTeam');
  return null;
}

const isCheck = (ask: Ask): boolean => ask.kind === 'check' || ask.kind === 'compare';

/** This step has its answer already (the step may be starting over after a pause). */
function hasPick(g: MafiaGame, plan: StepPlan): boolean {
  const c = g.choices;
  const ask = plan.ask;
  if (!ask) return false;
  switch (ask.kind) {
    case 'kill':
      return ask.role === 'maniac' ? c.maniac !== undefined : c.mafia[plan.actor] !== undefined;
    case 'check':
      return (ask.role === 'don' ? c.don : c.commissar) !== undefined;
    case 'heal':
      return c.doctor !== undefined;
    case 'guard':
      return c.bodyguard !== undefined;
    case 'visit':
      return c.courtesan !== undefined;
    case 'compare':
      return !!c.journalist;
    case 'link':
      return !!c.cupid;
    default:
      return false;
  }
}

export function Night({ g, tools }: { g: MafiaGame; tools: ComponentChildren }) {
  const timed = g.host === 'phone' || g.voice;
  const tl = useTimeline(g, timed);
  const phone = g.host === 'phone';
  // The app left the screen: nobody hears the narrator, so the night waits.
  useEffect(() => {
    if (tl.mode !== 'running') return;
    const onVis = () => document.visibilityState !== 'visible' && tl.pause();
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pagehide', tl.pause);
    // Between a host's fingers a lost focus only covers the roles; in the middle of the table it is a call.
    if (phone) window.addEventListener('blur', tl.pause);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pagehide', tl.pause);
      window.removeEventListener('blur', tl.pause);
    };
  }, [tl.mode, phone]);

  if (timed && tl.mode !== 'running') return <Waiting g={g} tl={tl} tools={tools} />;
  if (phone) return <PhoneNight key={`${g.step}-${tl.run}`} g={g} tl={tl} />;
  return <HostNight g={g} tl={timed ? tl : null} tools={tools} />;
}

/** Before the night, and while it stands: for everybody. */
function Waiting({ g, tl, tools }: { g: MafiaGame; tl: Timeline; tools: ComponentChildren }) {
  const paused = tl.mode === 'paused';
  return (
    <div class="play mg-night">
      <div class="band">
        <Days g={g} said={nightTitle(g)} />
        {tools}
      </div>
      <h1 class="big">{paused ? t('mafia.game.night.pausedTitle') : nightTitle(g)}</h1>
      <p class="lead">{paused ? t('mafia.game.night.pausedLead') : g.host === 'phone' ? t('mafia.game.night.placePhone') : t('mafia.game.night.hostTimed')}</p>
      <Town lit={g.players.map((p) => p.alive)} night />
      <div class="dock">
        <NextButton key={tl.mode} onTap={tl.start}>
          {paused ? t('mafia.game.night.resume') : t('mafia.game.night.begin')}
        </NextButton>
      </div>
    </div>
  );
}

/* ─────────────────────────── The phone in the middle of the table ─────────────────────────── */

/**
 * Black, with the line being said. In its window the woken player gets the list; after a pick it is black
 * again, and only «Змінити» is left, which opens a list with nothing marked in it. A check answers for
 * three seconds and is final. Nobody alive to answer: the same dark, as long.
 */
function PhoneNight({ g, tl }: { g: MafiaGame; tl: Timeline }) {
  const plan = currentStep(g);
  const [sel, setSel] = useState<number[]>([]);
  const [answer, setAnswer] = useState<string | null>(null);
  const [again, setAgain] = useState(false);
  const [mine, setMine] = useState(false);
  const [blackAt, setBlackAt] = useState(() => performance.now());
  const fade = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (fade.current && clearTimeout(fade.current)), []);

  const ask = plan && plan.actor !== -1 ? plan.ask : null;
  const done = !!plan && hasPick(g, plan);
  const listed = tl.open && ask && (!done || again);
  const confirm = () => {
    const cur = game.value;
    if (!cur || !plan || !ask) return;
    const pick = pickOf(sel, ask);
    if (pick === null) return;
    const said = answerText(cur, ask, pick);
    // No buzz: in the phone's own game it lies on the table, and the table would hear who chose.
    setGame(choose(cur, ask, plan.actor, pick));
    setSel([]);
    setAgain(false);
    setMine(true);
    setBlackAt(performance.now());
    if (said === null) return;
    setAnswer(said);
    fade.current = setTimeout(() => setAnswer(null), ANSWER_MS);
  };

  return (
    <div class="play mg-dark">
      <div class="band">
        <IconButton icon="pause" label={t('mafia.game.night.pause')} class="band__end mg-dark__pause" onClick={tl.pause} />
      </div>
      {listed ? (
        <>
          <div class="mg-body">
            <h1 class="mg-ask">{askText(ask)}</h1>
            <PickGrid g={g} sel={sel} many={picksFor(ask) === 2} blocked={(s) => !allowed(g, ask, plan!.actor).includes(s)} label={askText(ask)} onPick={(s) => setSel(tapped(sel, s, picksFor(ask)))} />
          </div>
          <div class="dock">
            <Button kind="primary" size="lg" block disabled={pickOf(sel, ask) === null} onClick={confirm}>
              {t('mafia.game.night.confirm')}
            </Button>
          </div>
        </>
      ) : (
        <>
          <div class="mg-dark__mid">
            {answer !== null ? <p class="mg-answer">{answer}</p> : tl.line ? <p class="mg-dark__line">{lineText(tl.line)}</p> : tl.open && ask && isCheck(ask) && !mine ? <p class="mg-dark__line">{t('mafia.game.night.checked')}</p> : null}
          </div>
          <div class="dock">
            {tl.open && ask && !isCheck(ask) && (
              // Where «Підтвердити» was: a double tap must not open the list again.
              <GuardedButton armAt={blackAt + HANDOVER_GUARD_MS} class="btn btn--ghost btn--block mg-dark__change" onTap={() => setAgain(true)}>
                {t('mafia.game.night.change')}
              </GuardedButton>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/* ─────────────────────────── The host's notebook ─────────────────────────── */

/**
 * `tl`: the narrator leads and a tap is written down at once; without it the host reads the lines, and
 * «Далі» writes the pick down and calls the next role. The cover hides every role after a minute and
 * whenever the phone is put away. Under it the night goes on. Without the narrator the night begins under
 * it too, and so it comes back to whoever taps «Продовжити»: the page before was for the whole table, and
 * the host has yet to say that all eyes close.
 */
function HostNight({ g, tl, tools }: { g: MafiaGame; tl: Timeline | null; tools: ComponentChildren }) {
  const [shown, setShown] = useState(!!tl);
  const [taps, setTaps] = useState<{ step: string; seats: number[] }>({ step: '', seats: [] });
  useIdle(shown, HOST_IDLE_MS, () => setShown(false));

  const plan = currentStep(g);
  const key = `${g.night}-${g.step}-${tl?.run ?? 0}`;
  const sel = taps.step === key ? taps.seats : [];
  const ask = plan && plan.actor !== -1 ? plan.ask : null;
  const pick = ask ? pickOf(sel, ask) : null;
  const answer = ask && pick !== null ? answerText(g, ask, pick) : null;

  if (!shown)
    return (
      <div class="play mg-night mg-cover">
        <div class="band">
          <Days g={g} said={nightTitle(g)} />
        </div>
        <div class="mg-dark__mid">
          <p class="big">{t('mafia.game.night.hiddenForHost')}</p>
          {tl ? tl.line && <p class="lead">{lineText(tl.line)}</p> : g.step === 0 && <p class="lead">{opening(g).map(lineText).join(' ')}</p>}
        </div>
        <div class="dock">
          <NextButton onTap={() => setShown(true)}>{t('mafia.game.night.showForHost')}</NextButton>
        </div>
      </div>
    );

  const tap = (seat: number) => {
    if (!ask || !plan) return;
    const seats = tapped(sel, seat, picksFor(ask));
    setTaps({ step: key, seats });
    const now = tl ? pickOf(seats, ask) : null;
    const cur = game.value;
    if (now !== null && cur) setGame(choose(cur, ask, plan.actor, now));
  };
  const next = () => {
    const cur = game.value;
    if (!cur) return;
    haptic(8);
    if (!plan) return commit(dawn(cur));
    const chosen = ask && pick !== null ? choose(cur, ask, plan.actor, pick) : cur;
    commit({ ...chosen, step: chosen.step + 1 });
  };
  const closed = !!tl && !tl.open;
  return (
    <div class="play mg-night">
      <div class="band">
        <Days g={g} said={nightTitle(g)} still />
        {tl && <IconButton icon="pause" label={t('mafia.game.night.pause')} onClick={tl.pause} />}
        {tools}
      </div>
      <div class="mg-body">
        <p class="mg-say">{tl ? (tl.line ? lineText(tl.line) : t('mafia.game.night.left', { n: tl.left })) : toRead(g, plan)}</p>
        {plan && <Woken g={g} plan={plan} />}
        {ask && <PickGrid g={g} sel={sel} many={picksFor(ask) === 2} blocked={(s) => closed || !allowed(g, ask, plan!.actor).includes(s)} label={askText(ask)} onPick={tap} />}
      </div>
      <div class="dock">
        {ask && isCheck(ask) && (
          <p class="mg-answer mg-answer--host" aria-live="polite">
            {answer}
          </p>
        )}
        {!tl && (
          <NextButton key={key} kind={!ask || pick !== null ? 'primary' : 'secondary'} class="mg-next" onTap={next}>
            {t('mafia.game.night.next')}
          </NextButton>
        )}
      </div>
    </div>
  );
}

/** Read out from the cover, before anything of the night is on the page. */
const opening = (g: MafiaGame): VoiceId[] => [g.night === 0 ? 'night_first_start' : 'night_start', 'night_closeEyes'];

/** What the host reads out now: the last role falls asleep, this one wakes. */
function toRead(g: MafiaGame, plan: StepPlan | null): string {
  const steps = script(g);
  const before = g.step > 0 && steps[g.step - 1] ? planStep(g, steps[g.step - 1]!).after : [];
  return [...before, ...(plan ? plan.before : (['day_start'] as VoiceId[]))].map(lineText).join(' ');
}

/** Whose turn it is and who that is. */
function Woken({ g, plan }: { g: MafiaGame; plan: StepPlan }) {
  const role = plan.step.role;
  const lovers = plan.step.kind === 'lovers';
  const holders = lovers
    ? (g.lovers ?? g.choices.cupid ?? [])
    : g.players.flatMap((p, i) => (p.role === role || (role === 'mafia' && p.role === 'don') || (role === 'commissar' && p.role === 'sergeant') ? [i] : []));
  const living = holders.filter((s) => isAlive(g, s));
  return (
    <p class="mg-woken" dir="auto">
      <b>{lovers ? t('mafia.game.night.lovers') : t(`mafia.roles.${role}.name`)}</b>{' '}
      <span>{living.length > 0 ? living.map((s) => g.players[s]!.name).join(', ') : t('mafia.game.night.deadRole')}</span>
    </p>
  );
}
