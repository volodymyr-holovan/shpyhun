/**
 * What the search over the games knows of German (core/logic/find.ts): which letters people mix up,
 * which words say nothing, numbers, and the words for every kind of game and tag. Never shown.
 */
import type { FindLanguage } from '../../logic/find';

export const language: FindLanguage = {
  // Without an umlaut on the keyboard: «Woerter», «Worter», «Strasse».
  same: { ä: 'a', ö: 'o', ü: 'u', ß: 'ss', é: 'e', è: 'e' },
  sounds: [['sch', 'š'], ['ch', 'č'], ['ck', 'k'], ['ph', 'f'], ['th', 't'], ['ae', 'a'], ['oe', 'o'], ['ue', 'u']],
  // «Zeichenspiel» is about drawing: what stands before «…spiel» is the word.
  endings:
    'spielchen spielen spieles spiels spiele spiel ierungen ierung ieren iert ungen ung heiten heit keiten keit lichen licher liches liche lich ischen ischer isches ische isch igen iger iges ige ig ' +
    'innen in enden ender endes ende end eten etes etem eter ete ten tes tet test te et est ern ere eres eren erem er en em es e n s t st chen lein',
  silent:
    'aber alle allen aller alles als also am an andere anderen anderer anderes auch auf aus bei beim bin bis bisschen bitte da dabei damit dann das dass dem den denn der deren des dessen dich die dies diese diesen dieser dieses dir doch dort du durch ' +
    'eigentlich ein eine einem einen einer eines einfach einmal er es etwas euch euer eure finde finden für gab ganz geben geht gern gerne gespielt gibt gleich hab habe haben hast hat hatte heißt heute ich ihm ihn ihnen ihr ihre im immer in ins ist irgendein irgendwas irgendwie ' +
    'ja je jede jedem jeden jeder jedes jemand jetzt kann kannst könnt können lass lasst man mal mein meine mich mir mit möchte möchten muss müssen nach name namen nämlich nenne nochmal nun nur ob oder rund schon sehr sein seine seinen sich sie sind so soll sollen sonst spiel spiele spielen spielt spieles such suche suchen ' +
    'über um und uns unser unter viel vom von vor vorschlag wann war waren warum was welche welcher welches wenn wer werden wie wieder will wir wird wo wollen wollte worin würde zeig zeige zu zum zur zusammen gesucht morgen gestern spielchen partyspiel gesellschaftsspiel runde abend',
  no: 'ohne nicht kein keine keinen keiner keinem nie niemals außer',
  kept: 'weiß wissen weiss kennt kennen sieht sehen sagt sagen verrät verraten nennen nennt darf dürfen ahnt',
  and: 'und oder noch weder auch',
  numbers: {
    zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, zwölf: 12, dreizehn: 13, vierzehn: 14, fünfzehn: 15, sechzehn: 16, siebzehn: 17, achtzehn: 18, neunzehn: 19, zwanzig: 20, dreißig: 30, vierzig: 40, sechzig: 60,
  },
  together: {
    zweit: 2, zweien: 2, dritt: 3, dreien: 3, viert: 4, vieren: 4, fünft: 5, fünfen: 5, sechst: 6, sechsen: 6, siebt: 7, siebent: 7, acht: 8, neunt: 9, zehnt: 10, elft: 11, zwölft: 12, zwanzigst: 20,
  },
  people: 'leute leuten personen person menschen mensch spieler spielern spielerinnen freunde freunden freundinnen gäste gästen mann köpfe teilnehmer wir uns für sind',
  minutes: 'minute minuten min minütig minütchen',
  hours: 'stunde stunden std h',
  elsewise: 'jahre jahren jahr jährige jährig teams team gruppen mannschaften wörter wörtern wort runden züge linien striche spione spionen',
  crowds: [
    { words: 'große gruppe', min: 8, max: 99 },
    { words: 'große runde', min: 8, max: 99 },
    { words: 'viele leute', min: 8, max: 99 },
    { words: 'viele personen', min: 8, max: 99 },
    { words: 'schulklasse', min: 15, max: 99 },
    { words: 'kleine gruppe', min: 3, max: 5 },
    { words: 'kleine runde', min: 3, max: 5 },
    { words: 'wenige leute', min: 3, max: 4 },
    { words: 'paar leute', min: 3, max: 5 },
  ],
  // The keyboard was still in English: «yeichnen», «K;nstler».
  keys: 'qwertzuiopü+asdfghjklöäyxcvbnm,.^',
  latin: [
    ['ae', 'ä'], ['oe', 'ö'], ['ue', 'ü'], ['dsch', 'j'], ['w', 'v'], ['k', 'c'],
  ],
  kinds: {
    roles: 'rollen rolle rollenspiel bluff bluffen blöffen lügen lügner lüge schwindeln täuschen verstellen verdächtigen verdacht entlarven enttarnen verräter detektiv deduktion verdeckt imposter',
    talk: 'streiten diskutieren diskussion debatte überzeugen überreden reden gespräch quatschen argumente begründen rechtfertigen',
    words: 'wörter wort wortspiel sprache assoziationen assoziation begriffe begriff erraten raten ratespiel',
    draw: 'zeichnen zeichnung malen bild bilder malspiel zeichenspiel künstler stift stifte buntstifte farben kritzeln skizze',
    quiz: 'wissen quiz fragen antworten antwort allgemeinwissen rätsel schlau fakten lexikon',
    moves: 'bewegung bewegen aktiv gesten pantomime zeigen vormachen tanzen springen körper',
    cards: 'karten kartenspiel würfel würfeln brettspiel',
  },
  tags: {
    teams: 'teams team gruppen mannschaft mannschaften gegeneinander wettkampf wettbewerb gegner',
    hidden: 'geheim geheimnis heimlich versteckt verräter maulwurf hochstapler imposter',
    host: 'spielleiter spielleitung moderator erzähler leiter',
    quiet: 'ruhig leise still entspannt gemütlich stumm schweigen',
    loud: 'laut lebhaft wild chaotisch lustig energie schreien action',
    short: 'kurz schnell fix flott zwischendurch',
    long: 'lang lange länger abendfüllend',
    kids: 'kinder kind kindern kids familie familienspiel kindergeburtstag jugendliche',
    adult: 'erwachsene erwachsen ab18 unanständig',
  },
};
