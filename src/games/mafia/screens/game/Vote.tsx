/**
 * The vote on one screen. Hands go up around the table and somebody taps the result: a name, or
 * «Ніхто». Counting the hands is there for whoever wants the phone to do the sums.
 */
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { Button, IconButton } from '../../../../core/ui/components';
import { NextButton } from '../../../../core/ui/deal';
import { t } from '../../../../core/i18n';
import { Days } from './course';
import { abstentions, alive, dayNumber, setCount, voteOutcome, type MafiaGame } from '../../logic/engine';
import { countHands, talkOn, verdict } from '../../logic/story';
import { queue } from '../../voice';
import { PickGrid } from './Picks';
import { speaks, Speech, step, update } from './Day';

export function Vote({ g, tools }: { g: MafiaGame; tools: ComponentChildren }) {
  const v = g.vote!;
  const [counting, setCounting] = useState(() => v.round === 2 || Object.values(v.counts).some((n) => n > 0));
  const [spoken, setSpoken] = useState(0);
  useEffect(() => {
    if (v.round !== 2) return;
    setCounting(true);
    setSpoken(0);
    if (speaks()) void queue(['vote_tie', 'vote_defense']);
  }, [v.round, v.tied.join(',')]);

  const day = t('mafia.game.day.title', { n: dayNumber(g) });
  if (v.round === 2 && spoken < v.tied.length)
    return (
      <Speech
        key={`${v.tied.join()}-${spoken}`}
        day={day}
        title={t('mafia.game.vote.defence')}
        name={g.players[v.tied[spoken]!]!.name}
        tools={tools}
        onDone={() => {
          setSpoken(spoken + 1);
          if (spoken + 1 === v.tied.length && speaks()) void queue(['vote_revote']);
        }}
      />
    );
  const band = (
    <div class="band">
      <IconButton icon="back" label={t('mafia.game.vote.back')} class="band__start" onClick={() => update(talkOn)} />
      <Days g={g} said={day} />
      {tools}
    </div>
  );
  return counting ? <Hands g={g} band={band} onQuick={v.round === 1 ? () => setCounting(false) : null} /> : <Quick g={g} band={band} onCount={() => setCounting(true)} />;
}

/** The alibi is said when somebody points at that player, and not before. */
const alibiText = (g: MafiaGame, seat: number) => t('mafia.game.vote.alibi', { name: g.players[seat]!.name });

function Quick({ g, band, onCount }: { g: MafiaGame; band: ComponentChildren; onCount: () => void }) {
  const [sel, setSel] = useState<number | null>(null);
  const alibi = sel !== null && sel === g.alibi;
  // Room for the alibi in every game that may have one: its height must not tell that there is one today.
  const room = g.players.some((p) => p.role === 'courtesan');
  const name = sel === null ? '' : g.players[sel]!.name;
  return (
    <div class="play mg-vote">
      {band}
      <div class="mg-body">
        <h1 class="big">{t('mafia.game.vote.title')}</h1>
        <PickGrid
          g={g}
          sel={sel === null ? [] : [sel]}
          label={t('mafia.game.vote.title')}
          onPick={(s) => {
            setSel(s === sel ? null : s);
            if (s !== sel && s === g.alibi && speaks()) void queue(['vote_alibi']);
          }}
        />
      </div>
      <div class="dock">
        <div class={room ? 'note mg-hands__down has-alibi' : 'note mg-hands__down'}>
          <p aria-live="polite">{alibi ? alibiText(g, sel) : t('mafia.game.vote.tieRule')}</p>
          <button type="button" class="chip" onClick={onCount}>
            {t('mafia.game.vote.count')}
          </button>
        </div>
        <div class="pair mg-verdict">
          <NextButton kind="secondary" onTap={() => step((x) => verdict(x, null))}>
            {t('mafia.game.vote.nobody')}
          </NextButton>
          <Button kind="primary" disabled={sel === null || alibi} onClick={() => sel !== null && step((x) => verdict(x, sel))}>
            {sel === null || alibi ? t('mafia.game.vote.outNobody') : t('mafia.game.vote.out', { name })}
          </Button>
        </div>
      </div>
    </div>
  );
}

function Hands({ g, band, onQuick }: { g: MafiaGame; band: ComponentChildren; onQuick: (() => void) | null }) {
  const v = g.vote!;
  /** Somebody has raised a hand against the one with the alibi: now it is said, and not before. */
  const [pointed, setPointed] = useState(false);
  const pool = v.round === 2 ? v.tied : alive(g);
  const down = abstentions(g);
  const o = voteOutcome(g);
  const word = o.kind === 'out' ? t('mafia.game.vote.out', { name: g.players[o.seats[0]!]!.name }) : o.kind === 'tie' ? t('mafia.game.vote.toDefence') : t('mafia.game.vote.nobodyOut');
  const add = (s: number, by: number) => {
    if (s !== g.alibi) return update((x) => setCount(x, s, (x.vote?.counts[s] ?? 0) + by));
    setPointed(true);
    if (speaks()) void queue(['vote_alibi']);
  };
  return (
    <div class="play mg-vote">
      {band}
      <div class="mg-body">
        <h1 class="big">{v.round === 2 ? t('mafia.game.vote.revote') : t('mafia.game.vote.countTitle')}</h1>
        <ul class="mg-hands">
          {pool.map((s) => {
            const name = g.players[s]!.name;
            const n = v.counts[s] ?? 0;
            const label = t('mafia.game.vote.hands', { name });
            return (
              <li key={s}>
                <span class="mg-hands__name" dir="auto">
                  {name}
                </span>
                {s === g.alibi && pointed ? (
                  <span class="mg-hands__alibi">{t('mafia.game.vote.alibiMark')}</span>
                ) : (
                  <>
                    <IconButton icon="minus" class="mg-hands__btn" label={t('core.common.decrease', { label })} disabled={n === 0} onClick={() => add(s, -1)} />
                    <b class="mg-hands__n" aria-live="polite">
                      {n}
                    </b>
                    <IconButton icon="plus" class="mg-hands__btn" label={t('core.common.increase', { label })} disabled={down === 0} onClick={() => add(s, 1)} />
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </div>
      <div class="dock">
        <p class="note mg-hands__down">
          {t('mafia.game.vote.down', { n: down })}
          {onQuick && (
            <button type="button" class="chip" onClick={onQuick}>
              {t('mafia.game.vote.pick')}
            </button>
          )}
        </p>
        <NextButton onTap={() => step(countHands)}>{word}</NextButton>
      </div>
    </div>
  );
}
