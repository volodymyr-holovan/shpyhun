/**
 * The night. Two runners over the same script (logic/night.ts):
 * - Timed: the narrator speaks each step on a fixed timeline (wake → window + jitter → sleep).
 *   «Телефон»: the phone lies in the middle, the woken player taps. «Ведучий» with voice: the
 *   host taps, the timeline runs by itself (critique M7).
 * - Manual: «Ведучий» without voice; the host reads the lines and moves on with «Далі».
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { Button, HoldButton } from '../../../../core/ui/components';
import { haptic } from '../../../../core/ui/device';
import { t } from '../../../../core/i18n';
import { applyDawn, checkAnswer, choose, compareAnswer, script, type Ask, type MafiaGame } from '../../logic/engine';
import { jitter, planStep, type StepPlan } from '../../logic/night';
import { commit, game, setGame } from '../../state/store';
import { lineText, say, setVoiceEnabled, unlockVoice, wait, type VoiceId } from '../../voice';
import { Picker } from './Picker';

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

/** «Ніч 2», or «Ніч знайомства» for Cupid's night 0. */
export function nightTitle(g: MafiaGame): string {
  return g.night === 0 ? t('mafia.game.night.acquaintance') : t('mafia.game.night.title', { n: g.night });
}

function askText(ask: Ask): string {
  if (ask.kind === 'kill' && ask.role === 'maniac') return t('mafia.game.night.ask.killAlone');
  return t(`mafia.game.night.ask.${ask.kind}` as const);
}

/** Hide the host's night (names, roles, answers) when the phone is put down: blur, or 15 s untouched (concept B3). */
function HostGuard({ children }: { children: preact.ComponentChildren }) {
  const [shown, setShown] = useState(true);
  useEffect(() => {
    if (!shown) return;
    let tm = setTimeout(() => setShown(false), 15_000);
    const touch = () => {
      clearTimeout(tm);
      tm = setTimeout(() => setShown(false), 15_000);
    };
    const hide = () => setShown(false);
    const onVis = () => document.visibilityState !== 'visible' && hide();
    window.addEventListener('pointerdown', touch, true);
    window.addEventListener('keydown', touch, true);
    window.addEventListener('blur', hide);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearTimeout(tm);
      window.removeEventListener('pointerdown', touch, true);
      window.removeEventListener('keydown', touch, true);
      window.removeEventListener('blur', hide);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [shown]);
  if (shown) return <>{children}</>;
  return (
    <div class="mg-stage mg-stage--center mg-night">
      <p class="mg-lead">{t('mafia.game.night.hiddenForHost')}</p>
      <div class="mg-actions">
        <HoldButton kind="primary" block quiet ms={600} onDone={() => setShown(true)}>
          {t('mafia.game.night.showForHost')}
        </HoldButton>
      </div>
    </div>
  );
}

function finishNight(): void {
  const cur = game.value;
  if (cur && cur.phase === 'night') commit(applyDawn(cur));
}

function record(plan: StepPlan, pick: number | [number, number]): string | null {
  const cur = game.value;
  if (!cur || !plan.ask) return null;
  const answer = answerText(cur, plan.ask, pick);
  setGame(choose(cur, plan.ask, plan.actor, pick));
  return answer;
}

export function Night({ g }: { g: MafiaGame }) {
  const timed = g.host === 'phone' || g.voice;
  const body = timed ? <TimedNight g={g} key={`${g.id}-${g.night}`} /> : <ManualNight g={g} />;
  return g.host === 'host' ? <HostGuard>{body}</HostGuard> : body;
}

/* ─────────────────────────── Timed (narrated) ─────────────────────────── */

type Stage = 'ready' | 'speaking' | 'window' | 'done';

function TimedNight({ g }: { g: MafiaGame }) {
  const steps = script(g);
  const phone = g.host === 'phone';
  const [started, setStarted] = useState(false);
  const [stage, setStage] = useState<Stage>('ready');
  const [subtitle, setSubtitle] = useState('');
  const [left, setLeft] = useState(0);
  const [picked, setPicked] = useState<{ answer: string | null } | null>(null);
  const plan = g.step < steps.length ? planStep(g, steps[g.step]!) : null;
  const ctrl = useRef<AbortController | null>(null);
  const fade = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      ctrl.current?.abort();
      if (fade.current) clearTimeout(fade.current);
    },
    [],
  );

  // One step of the timeline per g.step; a reload restarts the current step from its wake line.
  useEffect(() => {
    if (!started) return;
    const ac = new AbortController();
    ctrl.current = ac;
    const sig = ac.signal;
    const speak = async (ids: readonly VoiceId[]) => {
      for (const id of ids) {
        if (sig.aborted) return;
        setSubtitle(lineText(id));
        await say(id, sig);
        await wait(250, sig);
      }
    };
    void (async () => {
      setVoiceEnabled(g.voice);
      if (g.step === 0) {
        setStage('speaking');
        await speak(g.night === 0 ? ['night_first_start', 'night_closeEyes'] : ['night_start', 'night_closeEyes']);
        await wait(1500, sig);
      }
      if (sig.aborted) return;
      if (!plan) {
        setStage('done');
        await speak(['day_start']);
        if (!sig.aborted) finishNight();
        return;
      }
      setPicked(null);
      setStage('speaking');
      await speak(plan.before);
      if (sig.aborted) return;
      const ms = plan.windowMs + jitter();
      const end = performance.now() + ms;
      setStage('window');
      setSubtitle('');
      while (!sig.aborted && performance.now() < end) {
        setLeft(Math.ceil((end - performance.now()) / 1000));
        await wait(Math.min(250, end - performance.now()), sig);
      }
      if (sig.aborted) return;
      setStage('speaking');
      await speak(plan.after);
      await wait(1200, sig);
      if (sig.aborted) return;
      const cur = game.value;
      if (cur && cur.phase === 'night') setGame({ ...cur, step: cur.step + 1 });
    })();
    return () => ac.abort();
  }, [started, g.step]);

  if (!started) {
    return (
      <div class="mg-stage mg-night mg-night--start">
        <p class="mg-kicker">{nightTitle(g)}</p>
        <p class="mg-lead">{phone ? t('mafia.game.night.placePhone') : t('mafia.game.night.hostTimed')}</p>
        <div class="mg-actions">
          <HoldButton
            kind="primary"
            block
            quiet
            ms={600}
            onDone={() => {
              unlockVoice();
              setStarted(true);
            }}
          >
            {t('mafia.game.night.begin')}
          </HoldButton>
        </div>
      </div>
    );
  }

  const canPick = stage === 'window' && plan && plan.ask && plan.actor !== -1 && !picked;
  // «Телефон»: only the woken player looks; outside the window the screen stays black.
  if (phone) {
    return (
      <div class="mg-stage mg-night mg-night--dark" aria-live="off">
        {canPick ? (
          <div class="mg-window">
            <p class="mg-window__ask">{askText(plan!.ask!)}</p>
            <Picker
              g={g}
              ask={plan!.ask!}
              actor={plan!.actor}
              onConfirm={(pick) => {
                const answer = record(plan!, pick);
                setPicked({ answer });
                // The answer shows for 3 s, then the screen goes black again.
                if (fade.current) clearTimeout(fade.current);
                fade.current = setTimeout(() => setPicked((p) => (p ? { answer: null } : p)), 3000);
              }}
            />
          </div>
        ) : picked?.answer ? (
          <p class="mg-answer">{picked.answer}</p>
        ) : (
          <p class="mg-subtitle">{subtitle}</p>
        )}
      </div>
    );
  }

  // «Ведучий» with the voice: the host sees the step and taps; the timeline runs by itself.
  return (
    <div class="mg-stage mg-night">
      {plan ? <HostStep g={g} plan={plan} /> : null}
      <p class="mg-subtitle mg-subtitle--host">{subtitle || (stage === 'window' ? t('mafia.game.night.left', { n: left }) : '')}</p>
      {canPick && <Picker g={g} ask={plan!.ask!} actor={plan!.actor} onConfirm={(pick) => setPicked({ answer: record(plan!, pick) })} />}
      {picked && <p class="mg-answer mg-answer--host">{picked.answer ?? t('mafia.game.night.accepted')}</p>}
    </div>
  );
}

/** What the host sees about the current step: the role, who holds it, alive or not. */
function HostStep({ g, plan }: { g: MafiaGame; plan: StepPlan }) {
  const role = plan.step.role;
  const holders =
    plan.step.kind === 'lovers'
      ? (g.lovers ?? g.choices.cupid ?? []).map((s) => g.players[s]!)
      : g.players.filter((p) => (role === 'mafia' ? p.role === 'mafia' || p.role === 'don' : p.role === role || (role === 'commissar' && p.role === 'sergeant')));
  const allDead = holders.length > 0 && holders.every((p) => !p.alive);
  return (
    <div class="mg-hoststep">
      <p class="mg-kicker">{nightTitle(g)}</p>
      <h2 class="mg-hoststep__role">{plan.step.kind === 'lovers' ? t('mafia.game.night.lovers') : t(`mafia.roles.${role}.name`)}</h2>
      <p class="mg-hoststep__who">
        {holders.map((p, i) => (
          <span key={i} class={p.alive ? '' : 'is-dead'}>
            {p.name}
          </span>
        ))}
      </p>
      {allDead && <p class="mg-hoststep__note">{t('mafia.game.night.deadRole')}</p>}
    </div>
  );
}

/* ─────────────────────────── Manual (host reads) ─────────────────────────── */

function ManualNight({ g }: { g: MafiaGame }) {
  const steps = script(g);
  const plan = g.step < steps.length ? planStep(g, steps[g.step]!) : null;
  const [picked, setPicked] = useState<{ answer: string | null } | null>(null);
  useEffect(() => setPicked(null), [g.step]);
  const next = () => {
    haptic(8);
    const cur = game.value;
    if (cur) commit({ ...cur, step: cur.step + 1 });
  };
  if (!plan) {
    return (
      <div class="mg-stage mg-night">
        <p class="mg-kicker">{nightTitle(g)}</p>
        <p class="mg-say">{lineText('day_start')}</p>
        <div class="mg-actions">
          <Button kind="primary" size="lg" block onClick={finishNight}>
            {t('mafia.game.night.toMorning')}
          </Button>
        </div>
      </div>
    );
  }
  const intro = g.step === 0 ? [g.night === 0 ? 'night_first_start' : 'night_start', 'night_closeEyes'] : [];
  return (
    <div class="mg-stage mg-night">
      <HostStep g={g} plan={plan} />
      <p class="mg-say">{[...intro, ...plan.before].map((id) => lineText(id as VoiceId)).join(' ')}</p>
      {plan.ask && plan.actor !== -1 && !picked && <Picker g={g} ask={plan.ask} actor={plan.actor} onConfirm={(pick) => setPicked({ answer: record(plan, pick) })} />}
      {picked && <p class="mg-answer mg-answer--host">{picked.answer ?? t('mafia.game.night.accepted')}</p>}
      <div class="mg-actions">
        <Button kind={picked || !plan.ask || plan.actor === -1 ? 'primary' : 'secondary'} size="lg" block class="mg-next" onClick={next}>
          {t('mafia.game.night.next', { line: plan.after.map((id) => lineText(id)).join(' ') })}
        </Button>
      </div>
    </div>
  );
}

