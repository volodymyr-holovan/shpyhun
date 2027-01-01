/** The roles: the name on the card, its one line, and the full text (docs/research/mafia-rules.md §3.4). */
export const roles = {
  civilian: {
    name: 'Bürger',
    short: 'Finde die Mafia und stimm sie raus.',
    full: 'Du spielst für die Stadt. Nachts schläfst du, tagsüber redest du mit und stimmst ab. Nachts kannst du nichts tun, aber am Ende entscheiden die Stimmen der Bürger, wer gehen muss. Du gewinnst, sobald in der Stadt kein Mafioso mehr lebt (und auch kein Serienmörder, falls es einen gibt) – selbst wenn du das nicht mehr erlebst.',
  },
  mafia: {
    name: 'Mafia',
    short: 'Nachts wählt ihr zusammen ein Opfer. Tagsüber spielt ihr die Unschuld vom Lande.',
    full: 'Du spielst für die Mafia. Deine Komplizen kennst du, sie stehen auf deiner Karte. Jede Nacht wählt ihr zusammen ein Opfer. Darauf zeigt nur einer: der Pate oder, ohne Paten, der Erste der Mafia in der Sitzordnung; wer das ist, steht auf der Karte. Tagsüber lügst du, deckst deine Leute und lenkst den Verdacht auf andere. Die Mafia gewinnt, sobald sie mindestens so viele Leute hat wie alle anderen Lebenden zusammen (und der Serienmörder nicht mehr lebt).',
  },
  don: {
    name: 'Pate',
    short: 'Der Kopf der Mafia. Du hast das letzte Wort und suchst nachts den Kommissar.',
    full: 'Du gehörst zur Mafia und wachst mit ihr auf. Wer das Opfer wird, entscheidest am Ende du. Danach wachst du noch einmal allein auf und überprüfst jemanden: Du erfährst, ob das der Kommissar ist oder nicht. Überprüft der Kommissar dich, bist du Mafia. Du gewinnst mit der Mafia.',
  },
  doctor: {
    name: 'Arzt',
    short: 'Jede Nacht rettest du jemanden vor dem Tod.',
    full: 'Du spielst für die Stadt. Jede Nacht suchst du aus, wen du behandelst. Wird diese Person in derselben Nacht überfallen, ob von der Mafia oder vom Serienmörder, überlebt sie. Wen die Mafia gewählt hat, kannst du nur raten. Dieselbe Person darfst du nicht zwei Nächte hintereinander behandeln. Dich selbst nur einmal pro Spiel.',
  },
  commissar: {
    name: 'Kommissar',
    short: 'Jede Nacht überprüfst du jemanden: Mafia oder nicht?',
    full: 'Du spielst für die Stadt. Jede Nacht überprüfst du jemanden und erfährst: Mafia oder nicht. Der Pate ist auch Mafia. Serienmörder und Narr sind „nicht Mafia“. Tagsüber kannst du davon erzählen oder schweigen: Die Mafia hat es vor allem auf dich abgesehen, und jemand von ihr könnte sich als Kommissar ausgeben.',
  },
  courtesan: {
    name: 'Femme fatale',
    short: 'Jede Nacht lädst du jemanden ein: Der Gast entgeht jedem Überfall und hat am nächsten Tag ein Alibi.',
    full: 'Du spielst für die Stadt. Jede Nacht lädst du jemanden zu dir ein, aber nicht zweimal hintereinander dieselbe Person. Dein Gast ist in dieser Nacht nicht zu Hause, ein Überfall auf ihn geht schief. Schießen, behandeln oder beschützen kann er in dieser Nacht nicht, überprüfen schon. Gehört er zur Mafia, schießt sie in dieser Nacht gar nicht. Am nächsten Tag hat er ein Alibi: Die Stadt kann ihn nicht rauswerfen. Wirst aber du in dieser Nacht umgebracht, stirbt dein Gast mit – außer der Arzt rettet einen von euch.',
  },
  maniac: {
    name: 'Serienmörder',
    short: 'Du spielst nur für dich. Jede Nacht bringst du jemanden um.',
    full: 'Du gehörst weder zur Mafia noch zur Stadt. Jede Nacht suchst du dir ein Opfer, egal wen, auch aus der Mafia. Der Arzt kann es retten. Für den Kommissar bist du „nicht Mafia“. Du gewinnst, sobald außer dir höchstens noch eine Person lebt.',
  },
  suicide: {
    name: 'Narr',
    short: 'Dein Ziel: Die Stadt soll dich per Abstimmung rauswerfen.',
    full: 'Du spielst nur für dich und schläfst nachts. Tagsüber machst du dich verdächtig, aber nicht zu auffällig. Wirft dich die Stadt per Abstimmung raus, ist das dein ganz persönlicher Sieg, und die anderen spielen weiter. Wirst du nachts umgebracht oder erlebst du das Ende, hast du verloren. Für den Kommissar bist du „nicht Mafia“.',
  },
  cupid: {
    name: 'Amor',
    short: 'Am Anfang lässt du zwei sich verlieben: Stirbt einer, stirbt auch der andere.',
    full: 'Du spielst für die Stadt. Nur ein einziges Mal, am Anfang des Spiels, suchst du zwei Leute aus, gern auch dich selbst. Die Verliebten erfahren voneinander. Ist einer von ihnen raus, ob nachts oder durch die Abstimmung, geht der andere sofort mit, und kein Arzt kann das verhindern. Die Verliebten bleiben in ihren Teams und behalten ihre Ziele, aber gegen die eigene große Liebe stimmt man nicht. Danach spielst du als einfacher Bürger weiter.',
  },
  bodyguard: {
    name: 'Leibwächter',
    short: 'Jede Nacht beschützt du jemanden und stirbst notfalls an dessen Stelle.',
    full: 'Du spielst für die Stadt. Jede Nacht suchst du jemanden aus – nicht dich selbst und nicht zweimal hintereinander dieselbe Person. Wird diese Person überfallen, trifft es dich: Du stirbst, sie überlebt. Behandelt dich in dieser Nacht der Arzt, überlebt ihr beide.',
  },
  kamikaze: {
    name: 'Draufgänger',
    short: 'Wenn du gehst, nimmst du jemanden mit.',
    full: 'Du spielst für die Stadt und schläfst nachts. Sobald du raus bist, ob nachts oder durch die Abstimmung, nimmst du sofort jemanden von den Lebenden mit. Der Arzt kann da nichts machen. Nimm am besten jemanden von der Mafia.',
  },
  sergeant: {
    name: 'Wachtmeister',
    short: 'Die rechte Hand des Kommissars: Du siehst, was er erfährt. Ist er raus, übernimmst du.',
    full: 'Du spielst für die Stadt. Wer der Kommissar ist, steht auf deiner Karte, und er kennt dich auch. Jede Nacht wachst du mit ihm auf und siehst, wen er überprüft und was er erfährt. Ist der Kommissar raus, überprüfst du ab der nächsten Nacht selbst. Verrate ihn nicht, zusammen seid ihr stärker.',
  },
  journalist: {
    name: 'Reporter',
    short: 'Jede Nacht vergleichst du zwei Leute: ein Team oder zwei?',
    full: 'Du spielst für die Stadt. Jede Nacht suchst du zwei andere aus. Du erfährst, ob sie im selben Team sind (beide Mafia oder beide nicht Mafia) oder in verschiedenen. Serienmörder und Narr sind „nicht Mafia“. Wer von den beiden wer ist, erfährst du nicht.',
  },
};
