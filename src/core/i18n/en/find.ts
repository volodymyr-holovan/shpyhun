/**
 * What the search over the games knows of English (core/logic/find.ts): which letters people mix up,
 * which words say nothing, numbers, and the words for every kind of game and tag. Never shown.
 */
import type { FindLanguage } from '../../logic/find';

export const language: FindLanguage = {
  // «story» and «stories», «spy» and «spies» are one word then.
  same: { y: 'i', é: 'e' },
  sounds: [['ck', 'k'], ['ph', 'f']],
  endings: 'ings ing ers er ors or ed es s est ment ments ations ation ating ated ates ate ful less ness al ic ly tion tions',
  silent:
    'a about after again all also am an and another any anybody anyone anything are around as ask at away be because been before being but by can come comes could did do does down each else end even every everybody everyone everything find for from ' +
    'game games gaming get gets give gives go goes going good got had has have having he her here him his how i if im in into is isnt it its itself just kind kinda know knows let lets like look looking looks lot made make makes many may me might mine more most much must my ' +
    'name named need next nice now of off ok on one ones only or other others our out over own party play played playing plays please put really same say see should show so some somebody someone something sort start still such suggest take than thanks that thats the their them themselves then there theres these they thing things think this those though ' +
    'through time to together too try turn up us very want was way we well were what whats when which while who whole whos whose why will with would you your youre tonight tomorrow evening round called remember hello hi hey dont doesnt didnt cant cannot wont isnt arent not',
  no: 'without no not except never dont doesnt cant cannot wont isnt non',
  kept: 'know knows knowing knew see sees seeing saying says say said tell tells telling show showing give giving allowed using mention mentioning',
  and: 'and or nor neither also',
  numbers: {
    two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, sixty: 60,
  },
  together: { foursome: 4 },
  people: 'people person persons folks players player friends friend guests guest kids adults us we were for',
  minutes: 'minute minutes min mins',
  hours: 'hour hours hrs hr h',
  elsewise: 'year years yo old teams team groups words word rounds round lines line turns spies spy cards',
  crowds: [
    { words: 'big group', min: 8, max: 99 },
    { words: 'large group', min: 8, max: 99 },
    { words: 'huge group', min: 12, max: 99 },
    { words: 'big crowd', min: 8, max: 99 },
    { words: 'big party', min: 8, max: 99 },
    { words: 'many people', min: 8, max: 99 },
    { words: 'lots people', min: 8, max: 99 },
    { words: 'whole class', min: 15, max: 99 },
    { words: 'classroom', min: 15, max: 99 },
    { words: 'small group', min: 3, max: 5 },
    { words: 'few people', min: 3, max: 5 },
    { words: 'few friends', min: 3, max: 5 },
  ],
  // The keyboard was still in Ukrainian: «ьфашф».
  keys: 'йцукенгшщзхїфівапролджєячсмитьбю’',
  latin: [
    ['ks', 'x'], ['kw', 'qu'], ['k', 'c'], ['z', 's'],
  ],
  kinds: {
    roles: 'role roles roleplay bluff bluffing lie lies lying liar deceive deception pretend pretending suspect suspicion suspicious accuse traitor detective deduction social imposter impostor betrayal',
    talk: 'argue arguing argument discuss discussion debate persuade persuading convince convincing talk talking conversation chat reasons defend',
    words: 'word words wordplay vocabulary language association associations guess guessing describe describing',
    draw: 'draw drawing paint painting picture pictures artist art pencil pencils pen colours colors sketch sketching doodle doodling',
    quiz: 'quiz trivia knowledge question questions answer answers riddle clever facts dictionary',
    moves: 'movement move moving active gestures charades mime miming act acting dance jump body',
    cards: 'card cards dice die board boardgame',
  },
  tags: {
    teams: 'team teams groups against compete competition competitive opponents versus',
    hidden: 'secret secrets secretly hidden traitor mole imposter impostor',
    host: 'host moderator narrator storyteller gamemaster leader',
    quiet: 'quiet quietly calm relaxed chill silent cosy cozy',
    loud: 'loud lively wild noisy chaotic energetic shouting',
    short: 'short quick fast brief',
    long: 'long longer',
    kids: 'kid kids child children family families birthday teenagers teens',
    adult: 'adult adults grownups drinking naughty dirty',
  },
};
