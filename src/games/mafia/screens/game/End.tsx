/** The winner, everybody's role, and «Як усе було»: what each night and day really was. */
import { FeedbackCorner } from '../../../../core/ui/feedback';
import { useState } from 'preact/hooks';
import { Button, IconButton, Sheet, toast } from '../../../../core/ui/components';
import { NextButton } from '../../../../core/ui/deal';
import { resetTo } from '../../../../core/ui/nav';
import { t } from '../../../../core/i18n';
import type { Chapter, Deed, MafiaGame, Winner } from '../../logic/engine';
import { endGame, SetupError, startGame } from '../../state/store';
import { Winners } from '../../town';
import { PlayersSheet } from '../Setup';
import { useLines } from './Day';
import { People } from './Table';
import type { VoiceId } from '../../voice';

export function End({ g }: { g: MafiaGame }) {
  const w: Winner = g.winner ?? 'draw';
  const [story, setStory] = useState(false);
  const [people, setPeople] = useState(false);
  useLines([`win_${w}` as VoiceId, 'end_roles'], `end-${g.id}`);
  const home = () => {
    endGame();
    resetTo({ name: 'mafia/home' });
  };
  const again = () => {
    try {
      startGame();
    } catch (e) {
      toast(e instanceof SetupError ? e.message : t('mafia.setup.startFailed'));
      resetTo({ name: 'mafia/setup' });
    }
  };
  return (
    <div class="play mg-end">
      <div class="band">
        <IconButton icon="back" label={t('mafia.game.toHome')} class="band__start" onClick={home} />
        <FeedbackCorner game="mafia" />
      </div>
      {/* One scroll: on a short phone the headline makes room for the roles. */}
      <div class="mg-end__scroll">
        <h1 class="big mg-end__title">{t(`mafia.game.end.${w}`)}</h1>
        <Winners who={w} />
        <div class="mg-end__roles">
          {g.suicideWon !== null && <p class="mg-end__also">{t('mafia.game.end.suicideToo', { name: g.players[g.suicideWon]!.name })}</p>}
          <People g={g} />
        </div>
      </div>
      <div class="dock">
        <div class="pair">
          <Button onClick={() => setPeople(true)}>{t('mafia.game.end.people')}</Button>
          {g.log && g.log.length > 0 && <Button onClick={() => setStory(true)}>{t('mafia.game.end.story')}</Button>}
        </div>
        <NextButton onTap={again}>{t('mafia.game.end.again')}</NextButton>
      </div>
      <Sheet open={story} onClose={() => setStory(false)} title={t('mafia.game.end.story')} wide>
        <Story g={g} />
      </Sheet>
      <PlayersSheet open={people} onClose={() => setPeople(false)} />
    </div>
  );
}

const ANSWERS: Partial<Record<Deed['role'], readonly [yes: 'isMafia' | 'isCommissar' | 'same', no: 'notMafia' | 'notCommissar' | 'differ']>> = {
  commissar: ['isMafia', 'notMafia'],
  sergeant: ['isMafia', 'notMafia'],
  don: ['isCommissar', 'notCommissar'],
  journalist: ['same', 'differ'],
};

type Told = 'cupid' | 'courtesan' | 'mafia' | 'don' | 'maniac' | 'doctor' | 'bodyguard' | 'commissar' | 'sergeant' | 'journalist';

function deedText(g: MafiaGame, d: Deed): string {
  const [a, b] = d.to.map((s) => g.players[s]?.name ?? '');
  const line = t(`mafia.game.story.${d.role as Told}`, { a: a ?? '', b: b ?? '' });
  const said = ANSWERS[d.role];
  return said && d.yes !== undefined ? t(`mafia.game.story.${said[d.yes ? 0 : 1]}`, { line }) : line;
}

function Story({ g }: { g: MafiaGame }) {
  const title = (c: Chapter) => (c.day ? t('mafia.game.day.title', { n: c.n }) : c.n === 0 ? t('mafia.game.night.acquaintance') : t('mafia.game.night.title', { n: c.n }));
  return (
    <ol class="mg-story">
      {(g.log ?? []).map((c, i) => (
        <li key={i}>
          <h3>{title(c)}</h3>
          {c.deeds.map((d, k) => (
            <p key={k} dir="auto">
              {deedText(g, d)}
            </p>
          ))}
          {c.out.map((o) => (
            <p key={`out-${o.seat}`} dir="auto">
              <b>{t(`mafia.game.story.out.${o.cause}`, { name: g.players[o.seat]!.name })}</b>
            </p>
          ))}
          {c.out.length === 0 && (c.day || c.n > 0) && (
            <p>
              <b>{t(c.day ? 'mafia.game.story.quietDay' : 'mafia.game.story.quietNight')}</b>
            </p>
          )}
        </li>
      ))}
    </ol>
  );
}
