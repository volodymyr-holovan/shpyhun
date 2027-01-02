/**
 * Online “Mafia”: every phone shows only its own role, so the phone speaks to one person. What is the
 * same on one phone (the card, the night's questions, the vote) is in game.ts and setup.ts.
 */
export const online = {
  /** Default name by join order. */
  player: 'Player {n}',
  /** Share-sheet text; {code} is a code such as «A7K3M». */
  shareText: 'Room code for “Mafia”: {code}',
  lobby: {
    needPlayers: 'We deal as soon as there are {min} of you.',
    /** Enough people, but some phones have not said yet which version they run. */
    connecting: 'Connecting devices…',
    outdated: 'Please update the app: {names}',
    sayNight: 'The night lasts {value}',
    nightSeconds: '{n} seconds',
    nightTitle: 'How long the night lasts',
    nightShort: '{n}\u00a0s',
    nightHint: 'More players, longer night.',
    sayVoice: 'The narrator speaks {value}',
    sayNoVoice: 'The narrator {value}',
    /** Where all the roles are during a game: said before anybody plays. */
    holders: 'During the game all the roles are kept on two devices only: the one that runs the game and one spare.',
  },
  /** The recorded host. */
  voice: {
    title: 'Where the narrator speaks',
    all: 'On every device',
    admin: 'Only on the admin’s device',
    off: 'Nowhere',
    saidAll: 'on every device',
    saidAdmin: 'only on the admin’s device',
    saidOff: 'is silent',
    /** This phone's own mute, not the room's setting. */
    local: 'The narrator speaks on this device',
  },
  /** The game is locked: the phones that hold it are gone. */
  lock: {
    title: 'The game waits',
    waiting: 'It goes on as soon as {names} is back.',
    or: ' or ',
    abandon: 'End the game',
    abandonConfirm: 'End the game?',
    abandonBody: 'Everyone goes back to the room. The roles stay secret.',
  },
  card: {
    myRole: 'My role',
    hint: 'Keep the screen to yourself.',
    close: 'Close',
    /** Everybody looks at their own phone. */
    seenCount: '{seen}\u00a0of\u00a0{total} have looked',
    waitingFor: 'Waiting for: {names}',
    start: 'Start anyway',
    reDealt: 'New roles were dealt. Look at yours.',
    /** Until the deal is safe on two phones. */
    dealing: 'Dealing roles…',
    /** What the checks have shown so far. */
    notes: 'What you know',
  },
  night: {
    /** The cover: the same on every phone, whatever its role. */
    cover: 'Take my turn',
    intro: 'Everyone chooses, even citizens. Keep the screen to yourself.',
    ask: {
      compare: 'Who do you compare?',
      compare2: 'With whom?',
      link2: 'And with whom?',
      trust: 'And who do you trust?',
    },
    refused: 'You can’t choose this player',
    mine: 'Your choice: {names}',
    none: 'nobody',
    locked: 'Your choice is set',
    /** For the family: whom the shooter has picked, and what the others think. */
    target: 'Target: {name}',
    noTarget: 'No target yet',
    suggested: 'Suggested: {names}',
  },
  /** The morning opens with what the own night has shown, on every living phone. */
  result: {
    /** The cover: the same on every phone, whether the night has shown anything or not. */
    cover: 'What the night brought',
    open: 'Reveal',
    lead: 'Only you can see this.',
    /** A check: «Mara: mafia», «Mara and Jan: one team» (the result in lower case). */
    one: '{name}: {res}',
    two: '{a} and {b}: {res}',
    linked: 'The two are in love',
    pair: 'Your love: {name}',
    sergeant: 'The detective checks {name}: {res}',
    noTarget: 'No target chosen, nobody dies',
  },
  out: 'You’re out',
  outLead: 'Not a word until the end.',
  spectator: 'You’re watching',
  spectatorLead: 'You join in the next game.',
  lastWordMine: 'Your last words',
  defenceMine: 'Your defence',
  morning: {
    kamikazeMine: 'Who do you take\u00a0along?',
    kamikazeOther: '{name} is choosing who to take\u00a0along',
    toNight: 'Night in {n}\u00a0s',
  },
  day: {
    title: 'Who do you accuse?',
    lead: 'We only vote on the accused.',
    /** Next to the name of somebody who will be on the vote. */
    named: 'accused',
    /** For those who are out. */
    nominees: 'Accused: {names}',
    noNominees: 'Nobody is accused yet.',
  },
  vote: {
    change: 'You can change your vote until the count.',
    cast: '{n}\u00a0of\u00a0{total} have voted',
    close: 'Count the votes',
    closeMissingTitle: 'Count the votes?',
    closeMissing: { one: '{n} player is offline and doesn’t vote.', other: '{n} players are offline and don’t vote.' },
    ballots: 'Who chose whom',
    offline: 'Offline: {names}',
  },
  admin: {
    title: 'Controls',
    pause: 'Pause',
    resume: 'Resume',
    minute: '+1\u00a0min',
    next: 'Next',
    skip: 'Skip',
    endGame: 'End the game',
    endConfirm: 'End the game?',
    endBody: 'The town hasn’t found everyone, so the ones it was hunting win. All the roles will be revealed.',
    remove: 'Remove from game',
    removeConfirm: 'Is {name} leaving the game?',
    removeBody: 'Their device stays in the room to watch.',
    /** The host moves to this phone (in a game: only to a phone that holds the roles). */
    makeHost: 'Move the game to this device',
    /** A spectator's phone takes the seat of a player who is not there. */
    reseat: 'Give them a seat',
    reseatTitle: 'Whose seat does {name} take?',
    reseatNone: 'All players are online.',
  },
  paused: 'Paused',
  stopped: 'Game over',
};
