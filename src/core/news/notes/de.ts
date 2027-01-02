import type { Note } from './types';

export const notes: readonly Note[] = [
  {
    version: '1.13.50',
    title: 'Testversion: Englisch',
    lines: [
      'Neun Spiele haben englische Wörter, Sets und Karten, und die Spielleitung in „Mafia“ spricht Englisch.',
      'Die Sprache wechselst du in den Einstellungen.',
      'Etwas stimmt nicht? Schreib uns über „Feedback“ in den Einstellungen.',
    ],
  },
  {
    version: '1.13.0',
    title: 'Dein Team auf einen Blick',
    lines: [
      'Codenames im Raum: Das ganze Handy hat die Farbe deines Teams, und über dem Feld steht, wer dran ist.',
      'In Alias steht „deins“ bei deinem Team, in „Kunstfälscher“ steht „du“ bei deinem Namen.',
      'Neue Raumcodes kommen ohne 0, 1 und 8 aus, die man leicht verwechselt. Alte Codes gelten weiter.',
      '„Alles löschen“ klappt erst, wenn du ein Wort eingetippt hast.',
      'Lange Namen auf den Karten laufen nicht mehr in die Zeichnung.',
      'Du hast einen Code für Tester? Gib ihn in den Einstellungen ein und sieh neue Funktionen als Erstes.',
    ],
  },
  {
    version: '1.12.0',
    title: 'Deutsch',
    pages: [
      {
        scene: 'dots',
        title: 'Die App spricht jetzt Deutsch',
        text: 'Neun Spiele haben deutsche Wörter, Sets und Karten, und die Spielleitung in „Mafia“ spricht Deutsch. „Lügenmärchen“ ist noch in Arbeit.',
      },
      {
        scene: 'course',
        title: 'Was war und was kommt',
        text: 'Der Streifen oben zeigt die letzten und die nächsten Runden. Wisch darüber, oder tipp ihn an, um das ganze Spiel zu sehen. Auch auf der verdeckten Karte stehen alle Mitspieler.',
      },
      {
        scene: 'phone',
        title: 'Das Handy verrät nichts',
        text: 'Bei Just One geht das Handy nach dem letzten Hinweis direkt an die Person, die rät. Gleiche Wörter streicht die App selbst.',
      },
      {
        scene: 'short',
        title: 'Kürzere Partien',
        text: '„Bunker“ und Just One haben weniger Runden. Längere Spiele stellt ihr unter „Neues Spiel“ ein. Ihr wollt früher Schluss machen? „Beenden und auswerten“ kürt die Sieger.',
      },
      {
        scene: 'room',
        title: 'Direkt vom Menü in den Raum',
        text: 'Tipp oben auf „Raum“ und gib den Code ein: Das richtige Spiel öffnet sich von selbst. Dort geht es auch zurück, wenn die Verbindung weg war.',
      },
      {
        scene: 'say',
        title: 'Sag, was nicht stimmt',
        text: 'Erzähl vom Spiel oder melde einen Fehler, gern mit Screenshot oder Video. „Feedback“ findest du in den Einstellungen und im Menü jedes Spiels.',
      },
    ],
    lines: [
      '„Neues Spiel“ fragt, ob ihr ein Handy habt oder jeder sein eigenes.',
      'Das Menü ist hell geworden.',
      'Bei Codenames und „Kunstfälscher“ lässt sich auch ein Spiel im Raum früher beenden.',
      'Leitet ein Mensch „Mafia“, ist sein Bildschirm nachts zuerst verdeckt.',
      '„Bunker“ hat jetzt für jede Gruppe drei Runden, fünf sind wählbar.',
      'Was in jeder Version neu ist, steht jetzt in den Einstellungen.',
    ],
  },
  {
    version: '1.11.0',
    title: '„Lügenmärchen“',
    lines: ['Neues Spiel, bisher nur auf Ukrainisch: eine unglaubliche Tatsache mit einer Lücke. Alle erfinden eine Lüge und suchen dann die Wahrheit.', 'Auf Tablets und kleinen Handys berühren sich Schrift und Bilder im Menü nicht mehr.'],
  },
  {
    version: '1.10.1',
    title: '„17\u00a0%“ hat einen eigenen Namen',
    lines: ['Das Spiel mit den erfundenen Bedeutungen heißt jetzt „17\u00a0%“. Gespeicherte Spiele bleiben erhalten.'],
  },
  {
    version: '1.10.0',
    title: 'Drei neue Spiele',
    lines: [
      'Just One: Alle außer einer Person kennen das Wort und schreiben je einen Hinweis. Gleiche fallen weg.',
      'Codenames: 25 Wörter, zwei Teams, zwei Kapitäne und ein schwarzes Wort.',
      '„17\u00a0%“: Erfindet die Bedeutung eines seltenen Wortes und findet die echte.',
      '„Zurück“ führt an die Stelle, an der du warst.',
      'Ist ein Raum voll, erfährst du es sofort.',
    ],
  },
  {
    version: '1.9.0',
    title: '„Stille Post“ und die Suche',
    lines: [
      'Neues Spiel: Eine Person zeichnet, die nächste beschreibt, die dritte zeichnet die Beschreibung. Am Ende seht ihr, was daraus geworden ist.',
      'Die Spielesuche versteht Tippfehler und Beschreibungen.',
      'Lieblingsspiele, zuletzt gespielte und eine Auswahl nach Personenzahl.',
      'Wer in den Raum zurückkommt, bekommt den alten Platz.',
    ],
  },
  {
    version: '1.8.0',
    title: 'Alle Spiele im Raum',
    lines: [
      'Auch Alias, „Kunstfälscher“ und „Ähnliches Wort“ gehen jetzt mit einem Handy pro Person.',
      'Der Code des Raums steht immer in der Ecke.',
      'Verbindung weg? Gleicher Name, gleicher Code, und du sitzt wieder auf deinem Platz.',
      'Der Bildschirm flackert im Energiesparmodus nicht mehr.',
    ],
  },
  {
    version: '1.7.0',
    title: '„Kunstfälscher“',
    lines: [
      'Neues Spiel: Alle zeichnen dasselbe, jede Person einen Strich, und eine weiß nicht, was.',
      '„Ähnliches Wort“ in „Spion“: Der Spion weiß selbst nicht, dass er es ist.',
      '„Hut“ in Alias: dreimal dieselben Wörter, jedes Mal schwerer.',
      'Die Wörter in Alias wiederholen sich erst, wenn alle dran waren.',
    ],
  },
  {
    version: '1.6.1',
    title: 'Kürzere Codes',
    lines: ['Der Code eines Raums hat fünf Zeichen, zum Beispiel A7K3M.', 'Links zu Räumen lassen sich in der App öffnen.', 'Der Bildschirm springt nach dem Tippen nicht mehr.'],
  },
  {
    version: '1.6.0',
    title: 'Neues Aussehen und Alias',
    lines: [
      'Jedes Spiel hat seine Farbe und sein Tier aus Papier.',
      'Neues Spiel Alias: Teams erklären Wörter gegen die Zeit.',
      'Ein echtes Finale in „Spion“: Alle zeigen gleichzeitig, dann deckt das Handy Spion und Ort auf.',
      'Ein versehentlicher Doppeltipp öffnet keine fremde Karte mehr.',
    ],
  },
  {
    version: '1.5.0',
    title: '„Bunker“',
    lines: ['Neues Spiel: Wer verdient einen Platz im Bunker?', '„Mafia“ im Raum: Rolle und Nachtaktionen auf dem eigenen Handy.'],
  },
  {
    version: '1.4.0',
    title: 'Spielen mit mehreren Handys',
    lines: ['„Spion“ im Raum mit Code und Abstimmung.', 'Rollen öffnen sich mit einem einfachen Tippen.'],
  },
  {
    version: '1.3.0',
    title: '„Mafia“',
    lines: ['Das zweite Spiel und ein Spielemenü.', '13 Rollen mit eigenen Porträts.', 'Das Handy führt mit Ansagen durch die Nacht.'],
  },
  {
    version: '1.2.0',
    title: 'Nach den ersten echten Runden',
    lines: ['Die Rolle bleibt offen, bis du auf „Weitergeben“ tippst.', 'Nichts verschwindet mehr unter der Kamera.', 'Sets haben einen Schwierigkeitsgrad.'],
  },
  {
    version: '1.1.0',
    title: 'Updates',
    lines: ['Von einer neuen Version erfahrt ihr jetzt in der App.'],
  },
];
