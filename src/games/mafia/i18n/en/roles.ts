/** The roles: the name on the card, its one line, and the full text (docs/research/mafia-rules.md §3.4). */
export const roles = {
  civilian: {
    name: 'Citizen',
    short: 'Find the mafia and vote them out.',
    full: 'You play for the town. At night you sleep, by day you talk and vote. You can’t do anything at night, but it’s the citizens’ votes that decide who has to go. You win when there is no mafia left in town (and no serial killer, if there is one), even if you don’t live to see it.',
  },
  mafia: {
    name: 'Mafia',
    short: 'At night you choose a victim together. By day you all play innocent.',
    full: 'You play for the mafia. You know your partners: they are on your card. Every night the mafia chooses one player to kill. Only one of you points at the victim: the godfather or, without one, the first of the mafia in the seating order. Your card says who that is. By day, lie, cover for your own and turn suspicion on others. The mafia wins as soon as there are at least as many of you as all the other living players together (and the serial killer is gone).',
  },
  don: {
    name: 'Godfather',
    short: 'The head of the mafia. You have the last word and hunt the detective at night.',
    full: 'You are mafia and wake up with the mafia. Who becomes the victim is up to you in the end. Then you wake up once more, alone, and check one player: you learn whether they are the detective or not. To the detective you are mafia. You win with the mafia.',
  },
  doctor: {
    name: 'Doctor',
    short: 'Every night you save one player from death.',
    full: 'You play for the town. Every night you choose who to treat. If the mafia or the serial killer tries to kill that player the same night, they survive. You don’t know who the mafia has chosen, you can only guess. You can’t treat the same player two nights in a row. You can treat yourself only once per game.',
  },
  commissar: {
    name: 'Detective',
    short: 'Every night you check one player: mafia or not?',
    full: 'You play for the town. Every night you choose one player and learn whether they are mafia. The godfather is mafia too. The serial killer and the jester are “not mafia”. By day you can tell the others what you know or keep quiet: you are the one the mafia is after, and one of them may claim to be the detective.',
  },
  courtesan: {
    name: 'Femme fatale',
    short: 'Every night you invite somebody: no attack can reach them, and the next day they have an alibi.',
    full: 'You play for the town. Every night you invite one player: not yourself, and not the same one two nights in a row. Your guest is not at home that night, so any attack on them fails. Your guest can’t shoot, treat or protect anyone that night, but checks still work. If your guest is mafia, the mafia doesn’t shoot at all that night. The next day your guest has an alibi: they can’t be voted out. But if you are killed that night, your guest dies too, unless the doctor saves one of you.',
  },
  maniac: {
    name: 'Serial killer',
    short: 'You play for yourself. Every night you kill one player.',
    full: 'You belong neither to the mafia nor to the town. Every night you choose a victim: anyone, the mafia included. The doctor can save them. To the detective you are “not mafia”. You win when you are alive and at most one other player is.',
  },
  suicide: {
    name: 'Jester',
    short: 'Your goal: get the town to vote you out.',
    full: 'You play for yourself and sleep at night. By day, act so that people suspect you, but don’t make it too obvious. If the town votes you out, that is your own personal win, and the others play on. If you are killed at night or live to the end, you lose. To the detective you are “not mafia”.',
  },
  cupid: {
    name: 'Cupid',
    short: 'At the start you make two players fall in love. If one dies, both do.',
    full: 'You play for the town. Just once, at the start of the game, you choose two players, and one of them can be you. The lovers learn about each other. If one of them is out, at night or by vote, the other follows at once, and no doctor can stop that. The lovers keep their teams and their goals, but they can’t vote against each other. From then on you play as a citizen.',
  },
  bodyguard: {
    name: 'Bodyguard',
    short: 'Every night you protect one player and, if need be, die for them.',
    full: 'You play for the town. Every night you choose one player: not yourself, and not the same one two nights in a row. If they are attacked, you take the blow: you die and they survive. If the doctor treats you that night, you both survive.',
  },
  kamikaze: {
    name: 'Daredevil',
    short: 'When you go, you take somebody with you.',
    full: 'You play for the town and sleep at night. The moment you are out, at night or by vote, you choose anyone who is still alive, and they are out with you. The doctor can’t save them. Aim for the mafia.',
  },
  sergeant: {
    name: 'Sergeant',
    short: 'The detective’s right hand: you see every check and take over when the detective is out.',
    full: 'You play for the town. Your card says who the detective is, and the detective knows you. Every night you wake up together, and you see who is checked and what comes of it. If the detective is out, you do the checking from the next night on. Don’t give them away: together you are stronger.',
  },
  journalist: {
    name: 'Reporter',
    short: 'Every night you compare two players: one team or two?',
    full: 'You play for the town. Every night you choose two other players. You learn whether they play for the same team (both mafia or both not mafia) or for different ones. The serial killer and the jester are “not mafia”. You don’t learn which of the two is which.',
  },
};
