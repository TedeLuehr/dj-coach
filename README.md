# DJ-Coach

Live-Coach für den Pioneer DDJ-FLX4: liest Regler, Fader und Play-Tasten mit und
bewertet, wie gut ein Übergang war. Läuft nur lokal, ohne Abhängigkeiten.

## Starten

`start.command` doppelklicken (öffnet Chrome auf http://localhost:8125).
rekordbox vorher schließen. Für Ton über den Controller in den
macOS-Toneinstellungen den DDJ-FLX4 als Ausgabe wählen.

## Aufbau

- `js/midi.js`: FLX4-Nachrichten lesen
- `js/tracks.js`: drei Beat-Pakete (House, Disco, Techno, je 125 BPM) berechnen
- `js/engine.js`: zwei Decks mit EQ und Fadern
- `js/exercises.js`: 14 Übungen mit Ansagen und Bewertung
- `js/scoring.js`: Auswertung (reine Funktionen)
- `js/playlists.js`: Start-Playlists mit Spotify-Links und passendem Übergang je Songpaar
- `js/learn.js`: Texte für Lernplan, Controller, Probleme und Begriffe
- `js/pages.js`: Seiten Lernplan, Wissen und Musik
- `js/controller-map.js`: anklickbares Bild des FLX4
- `js/waves.js`: laufende Wellenformen beider Decks
- `js/mixer.js`: Mischpult auf dem Bildschirm (Maus, Tastatur, spiegelt den Controller)
- `js/util.js`: kleine Helfer und Bestwerte
- `js/app.js`: Ablauf, Übersicht und Anzeige

Tests: `node --test`

## Gestaltung

Sachlich wie rekordbox: dunkelgraue Flächen, Tabelle statt Kacheln. Deck A ist
überall stahlblau, Deck B kupfer. Gelb heißt „jetzt“, „geschafft“ und markiert den
Hauptknopf. Alle Farben stehen oben in `style.css`. Schrift: Archivo, liegt in
`assets/fonts` (SIL Open Font License).

## Grenzen

- Play auf Deck B rastet auf den nächsten Schlag ein; gewertet wird der echte Tastendruck.
- Kein Vorhören im Kopfhörer, keine eigenen Songs, kein Duell.
- Jogwheel, Tempo-Regler und Pads werden ignoriert, Tempo nach Gehör fehlt also noch.
- Das Echo liegt immer auf Deck A, egal was am Beat-FX-Schalter gewählt ist.
