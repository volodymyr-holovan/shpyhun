/** The room's state in the game's words: seats, phases, what a player knows, what their checks showed. */
import { RES, noteParts, roleOfCode, type MafiaSlice, type MafiaView } from '../logic';
import { isMafia } from '../../logic/roles';
import { t, type TextKey } from '../../../../core/i18n';

export function seatName(v: MafiaView, seat: number | null | undefined): string {
  return seat === null || seat === undefined ? '' : (v.seats[seat]?.name ?? '');
}

/** The band's line, and the night's name on its cover. */
export function phaseLine(v: MafiaView): string {
  switch (v.phase) {
    case 'lobby':
    case 'deal':
    case 'end':
      return '';
    case 'night':
      return v.night === 0 ? t('mafia.game.night.acquaintance') : t('mafia.game.night.title', { n: v.night });
    default:
      return t('mafia.game.day.title', { n: v.day });
  }
}

/** What this player knows from the start: the family (the Don marked) and who picks the kill, or the partner; later the other lover. */
export function knownLine(v: MafiaView, slice: MafiaSlice): string | null {
  const role = roleOfCode(slice.role);
  if (!role) return null;
  const love = slice.lover === undefined ? null : t('mafia.game.card.loverIs', { name: seatName(v, slice.lover) });
  let own: string | null = null;
  if (isMafia(role) && slice.fam) {
    const names = slice.fam.map((x) => (x < 0 ? t('mafia.game.card.donMark', { name: seatName(v, -x - 1) }) : seatName(v, x)));
    own = names.length ? t('mafia.game.card.family', { names: names.join(', ') }) : t('mafia.game.card.familyAlone');
    if (names.length && slice.shooter !== undefined && slice.shooter >= 0)
      own += ` ${slice.shooter === slice.seat ? t('mafia.game.card.shooterYou') : t('mafia.game.card.shooterIs', { name: seatName(v, slice.shooter) })}`;
  } else if (slice.partner !== undefined && (role === 'sergeant' || role === 'commissar'))
    own = t(role === 'sergeant' ? 'mafia.game.card.commissarIs' : 'mafia.game.card.sergeantIs', { name: seatName(v, slice.partner) });
  return [own, love].filter(Boolean).join(' ') || null;
}

/** A result word inside a line: «Тарас — мафія». */
const lower = (x: string) => x.toLocaleLowerCase('uk');

const RES_WORD: Record<number, TextKey> = {
  [RES.mafia]: 'mafia.game.night.isMafia',
  [RES.notMafia]: 'mafia.game.night.notMafia',
  [RES.commissar]: 'mafia.game.night.isCommissar',
  [RES.notCommissar]: 'mafia.game.night.notCommissar',
  [RES.same]: 'mafia.game.night.sameTeam',
  [RES.diff]: 'mafia.game.night.diffTeam',
};

/** One check as a line: «Тарас — мафія», «Тарас і Іра — одна команда». */
export function checkLine(v: MafiaView, a: number, b: number, res: number): string {
  const word = lower(t(RES_WORD[res] ?? 'mafia.game.night.accepted'));
  return b >= 0 ? t('mafia.online.result.two', { a: seatName(v, a), b: seatName(v, b), res: word }) : t('mafia.online.result.one', { name: seatName(v, a), res: word });
}

/** The private result of the last dawn, line by line (concept §5.5). */
export function resultLines(v: MafiaView, slice: MafiaSlice): string[] {
  const res = slice.res ?? [];
  const lines: string[] = [];
  for (let i = 0; i + 1 < res.length; i += 2) {
    const code = res[i]!;
    const seat = res[i + 1]!;
    if (code === RES.same || code === RES.diff) {
      // The journalist's pair is in the newest note.
      const n = [...slice.notes].reverse().map(noteParts).find((x) => x.res === code && x.a === seat);
      lines.push(checkLine(v, seat, n?.b ?? -1, code));
    } else if (RES_WORD[code]) lines.push(checkLine(v, seat, -1, code));
    else if (code === RES.sgtMafia || code === RES.sgtNot) lines.push(t('mafia.online.result.sergeant', { name: seatName(v, seat), res: lower(t(code === RES.sgtMafia ? 'mafia.game.night.isMafia' : 'mafia.game.night.notMafia')) }));
    else if (code === RES.pair) lines.push(t('mafia.online.result.pair', { name: seatName(v, seat) }));
    else if (code === RES.linked) lines.push(t('mafia.online.result.linked'));
    else if (code === RES.noTarget) lines.push(t('mafia.online.result.noTarget'));
    else lines.push(t('mafia.game.night.accepted'));
  }
  return lines;
}
