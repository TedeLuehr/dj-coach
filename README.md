# DJ-Coach

Live-Coach für den Pioneer DDJ-FLX4: liest Regler, Fader und Play-Tasten mit und
bewertet, wie gut ein Übergang war. Läuft nur lokal, ohne Abhängigkeiten.

## Online

https://tedeluehr.github.io/dj-coach/ (in Chrome öffnen). Veröffentlicht wird der Stand von
`main` über GitHub Pages; neue Versionen erscheinen dort nach dem Push von allein.

## Starten

`start.command` doppelklicken (öffnet Chrome auf http://localhost:8125).
rekordbox vorher schließen. Für Ton über den Controller in den
macOS-Toneinstellungen den DDJ-FLX4 als Ausgabe wählen.

## Aufbau

- `js/midi.js`: FLX4-Nachrichten lesen
- `js/analyse.js`: Tempo, Eins, Blöcke und Übergangsstellen eines Songs erkennen (reine Funktionen)
- `js/songs.js`: eigene Songs speichern (IndexedDB), dekodieren, Übergänge vorschlagen
- `js/song-page.js`: Seite „Eigene Songs“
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

## Schwierigkeit

1. **Geführt:** immer nur ein Griff, mit Countdown, „Danach“ und Marken am Mischpult.
2. **Weniger Hilfe:** Griffe mit beiden Händen, die Stellen stehen nur in der Wellenform.
3. **Ohne Hilfe:** keine Ansagen und Marken. Bei eigenen Songs läuft A vorher unterschiedlich lange.

Jede Stufe hat einen eigenen Bestwert.

## Eigene Songs

Unter „Musik“ MP3, M4A oder WAV laden. Sie bleiben im Browser und werden nirgends hochgeladen.
Die Erkennung geht von einem festen Tempo aus. Sitzt die Eins falsch, lässt sie sich verschieben;
„Mit Klick anhören“ macht das hörbar. Spotify-Songs gehen nicht, weil Spotify das Mischen in
anderen Programmen verbietet.

## Gestaltung

Sachlich wie rekordbox: dunkelgraue Flächen, Tabelle statt Kacheln. Deck A ist
überall stahlblau, Deck B kupfer. Gelb heißt „jetzt“, „geschafft“ und markiert den
Hauptknopf. Alle Farben stehen oben in `style.css`. Schrift: Archivo, liegt in
`assets/fonts` (SIL Open Font License).

## Grenzen

- Play auf Deck B rastet auf den nächsten Schlag ein; gewertet wird der echte Tastendruck.
- Kein Vorhören im Kopfhörer, kein Duell.
- Jogwheel, Tempo-Regler und Pads werden ignoriert, Tempo nach Gehör fehlt also noch.
- Das Echo liegt immer auf Deck A, egal was am Beat-FX-Schalter gewählt ist.
