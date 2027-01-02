/** The setup screen: the game said in clauses ({value} opens a sheet), and the sheets. */
export const setup = {
  title: 'New game',
  deal: 'Deal the roles',
  done: 'Done',
  blockerFew: 'Tick at least {n} players.',

  sayMafia: 'We’re after {value}',
  mafia1: 'one mafioso',
  mafia2: 'two mafiosi',
  mafia3: 'three mafiosi',
  mafia4: 'four mafiosi',
  mafiaMany: '{n} mafiosi',
  andManiac: '{mafia} and a serial killer',
  comfort: 'More players, more fun.',

  sayRoles: 'Roles: {value}',
  sayNoRolesValue: 'just mafia and citizens',
  listJoin: ', ',
  listMore: '{names} and {n} more',
  skipped: 'No room for: {names}',

  sayHost: 'Hosted by {value}, without a role',
  sayHostValue: 'one of you',
  sayHostVoice: 'At night the phone does the talking.',
  sayPhone: 'Hosted by {value}, everyone plays',
  sayPhoneValue: 'the phone',
  bigGroup: 'With so many of you, a person hosts better.',

  sayTimer: 'The day lasts {value}',
  sayNoTimerValue: 'until we vote',

  sayRules: 'Rules {value}',
  sayRulesValue: 'as usual',
  sayFirstNight: 'The mafia shoots {value}',
  sayFirstNightValue: 'on the first night',
  sayClosed: 'Roles stay {value}',
  sayClosedValue: 'secret to the end',
  sayNoLastWord: 'Players go {value}',
  sayNoLastWordValue: 'without last words',

  sayNames: 'Playing: {value}',
  sayNoNames: 'We play {value}',
  sayNoNamesValue: 'without names',
  hostNotCounted: 'Don’t count the host.',

  // Mafia
  mafiaTitle: 'How many mafiosi?',
  mafiaAuto: 'Suggested: {n}',
  mafiaManual: 'We decide',
  mafiaStepper: 'mafia',
  mafiaMost: 'No more: the town would lose almost at once.',
  maniacSeat: 'One of them is the serial killer.',

  // Roles
  rolesTitle: 'Roles',
  why: {
    players: 'from {min} players',
    family: 'needs two in the mafia',
    maniacSeat: 'needs at least two in the mafia',
    needsCommissar: 'needs a detective',
    tooMany: 'too many roles for {n} players',
  },
  notNow: 'Not yet: {why}',

  // Host
  hostTitle: 'Who hosts?',
  hostHost: 'A person',
  hostHostHint: 'The host doesn’t play, but sees all the roles.',
  hostPhone: 'The phone',
  hostPhoneHint: 'Everyone plays. The phone lies in the middle and says who wakes up.',
  voice: 'Phone does the talking',
  voiceHint: 'The host only marks who was chosen.',

  // The day
  timerTitle: 'How long do we talk by day?',
  timerOff: 'No timer',
  timerAuto: 'Suggested: {n}\u00a0min',
  timerManual: 'Our own time',
  timerStepper: 'minutes',

  // Variants
  rulesTitle: 'Rules',
  firstNightKill: 'First-night murder',
  firstNightKillHint: 'The game starts at night, and the mafia shoots right away.',
  closed: 'Closed game',
  closedHint: 'No role is revealed until the end.',
  lastWord: 'Last words',
  lastWordHint: 'Whoever is out has half a minute to speak.',
};
