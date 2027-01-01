/** The setup screen: the game said in clauses ({value} opens a sheet), and the sheets. */
export const setup = {
  title: 'Neues Spiel',
  deal: 'Rollen austeilen',
  done: 'Fertig',
  blockerFew: 'Hakt mindestens {n} Leute an, die heute mitspielen.',

  /** Accusative: «Wir suchen zwei Mafiosi und einen Serienmörder». */
  sayMafia: 'Wir suchen {value}',
  mafia1: 'einen Mafioso',
  mafia2: 'zwei Mafiosi',
  mafia3: 'drei Mafiosi',
  mafia4: 'vier Mafiosi',
  mafiaMany: '{n} Mafiosi',
  andManiac: '{mafia} und einen Serienmörder',
  comfort: 'Mit mehr Leuten wird’s spannender.',

  sayRoles: 'Mit dabei: {value}',
  sayNoRolesValue: 'nur Mafia und Bürger',
  listJoin: ', ',
  listMore: '{names} und noch {n}',
  skipped: 'Kein Platz für: {names}',

  sayHost: 'Es leitet {value}, ohne Rolle',
  sayHostValue: 'jemand von euch',
  sayHostVoice: 'Nachts macht das Handy die Ansagen.',
  sayPhone: 'Es leitet {value}, alle spielen mit',
  sayPhoneValue: 'das Handy',
  bigGroup: 'In so großer Runde leitet besser ein Mensch.',

  sayTimer: 'Tagsüber reden wir {value}',
  sayNoTimerValue: 'ohne Timer',

  sayRules: 'Regeln {value}',
  sayRulesValue: 'wie üblich',
  sayFirstNight: 'Die Mafia schlägt {value} zu',
  sayFirstNightValue: 'schon in Nacht 1',
  sayClosed: 'Rollen bleiben {value}',
  sayClosedValue: 'bis zuletzt geheim',
  sayNoLastWord: 'Wer raus ist, geht {value}',
  sayNoLastWordValue: 'ohne letzte Worte',

  sayNames: 'Es spielen {value}',
  sayNoNames: 'Wir spielen {value}',
  sayNoNamesValue: 'ohne Namen',
  hostNotCounted: 'Zählt die Spielleitung nicht mit.',

  // Mafia
  mafiaTitle: 'Wie viele Mafiosi?',
  mafiaAuto: 'Üblich: {n}',
  mafiaManual: 'Selbst festlegen',
  mafiaStepper: 'Mafia',
  mafiaMost: 'Mehr geht nicht: Die Stadt hätte kaum eine Chance.',
  maniacSeat: 'Einer davon ist der Serienmörder.',

  // Roles
  rolesTitle: 'Rollen',
  why: {
    players: 'ab {min} Spielern',
    family: 'braucht zwei in der Mafia',
    maniacSeat: 'braucht mindestens zwei in der Mafia',
    needsCommissar: 'nur mit Kommissar',
    tooMany: 'zu viele Rollen für {n} Spieler',
  },
  notNow: 'Noch nicht dabei: {why}',

  // Host
  hostTitle: 'Wer leitet?',
  hostHost: 'Spielleitung',
  hostHostHint: 'Wer leitet, spielt nicht mit und sieht alle Rollen.',
  hostPhone: 'Handy',
  hostPhoneHint: 'Alle spielen mit. Das Handy liegt in der Mitte und sagt, wer aufwacht.',
  voice: 'Handy macht die Ansagen',
  voiceHint: 'Ihr tippt nur noch an, wer gewählt wurde.',

  // The day
  timerTitle: 'Wie lange reden wir am Tag?',
  timerOff: 'Ohne Timer',
  timerAuto: 'Üblich: {n}\u00a0Min.',
  timerManual: 'Eigene Zeit',
  timerStepper: 'Minuten',

  // Variants
  rulesTitle: 'Regeln',
  firstNightKill: 'Mord in der ersten Nacht',
  firstNightKillHint: 'Das Spiel beginnt nachts, und die Mafia schlägt gleich zu.',
  closed: 'Verdeckte Rollen',
  closedHint: 'Die Rollen der Toten bleiben bis zum Ende geheim.',
  lastWord: 'Letzte Worte',
  lastWordHint: 'Wer rausfliegt, hat noch eine halbe Minute.',
};
