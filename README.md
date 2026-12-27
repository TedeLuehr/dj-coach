# DJ-Coach

Live-Coach für DJ-Controller, gebaut am Pioneer DDJ-FLX4: liest Regler, Fader, Pads, Loop-Tasten, Tempo-Regler und Jogwheel mit und
bewertet, wie gut ein Übergang war. Läuft nur lokal, ohne Abhängigkeiten.

## Online

https://tedeluehr.github.io/dj-coach/ (in Chrome öffnen). Veröffentlicht wird der Stand von
`main` über GitHub Pages; neue Versionen erscheinen dort nach dem Push von allein.

## Starten

`start.command` doppelklicken (öffnet Chrome auf http://localhost:8125).
rekordbox vorher schließen. Für Ton über den Controller in den
macOS-Toneinstellungen den DDJ-FLX4 als Ausgabe wählen.

## Aufbau

- `js/midi.js`: Controller finden und verbinden, angelernte Belegungen speichern
- `js/controllers.js`: bekannte Belegungen, Anlernen und Lesen der Nachrichten (reine Funktionen)
- `js/learn-page.js`: Anlernen auf der Seite „Controller“
- `js/readiness.js`: welche Regler vor und während der Übung wo stehen müssen (reine Funktionen)
- `js/analyse.js`: Tempo, Eins, Blöcke und Übergangsstellen eines Songs erkennen (reine Funktionen)
- `js/songs.js`: eigene Songs speichern (IndexedDB), dekodieren, Übergänge vorschlagen
- `js/song-page.js`: Seite „Eigene Songs“
- `js/tracks.js`: drei Beat-Pakete (House, Disco, Techno, je 125 BPM) berechnen
- `js/transport.js`: Position im Song bei Loops, Sprüngen und Tempowechseln (reine Funktionen)
- `js/engine.js`: zwei Decks mit EQ, Fadern, Loops und Tempo
- `js/exercises.js`: 26 Übungen mit Ansagen und Bewertung
- `js/scoring.js`: Auswertung (reine Funktionen)
- `js/playlists.js`: Start-Playlists mit Spotify-Links und passendem Übergang je Songpaar
- `js/learn.js`: Texte für Lernplan, Controller, Probleme und Begriffe
- `js/tempo-check.js`: prüft, ob zwei Tempos zusammenpassen (reine Funktion)
- `js/pages.js`: Seiten Lernplan, Wissen und Musik
- `js/controller-map.js`: anklickbares Bild des FLX4
- `js/waves.js`: laufende Wellenformen beider Decks
- `js/mixer.js`: Mischpult auf dem Bildschirm (Maus, Tastatur, spiegelt den Controller)
- `js/util.js`: kleine Helfer und Bestwerte
- `js/app.js`: Ablauf, Übersicht und Anzeige

Tests: `node --test`

## Schwierigkeit

1. **Geführt:** Countdown, „Danach“ und Marken am Mischpult.
2. **Weniger Hilfe:** nur die Ansage, was dran ist. Die Stellen stehen in der Wellenform.
3. **Ohne Hilfe:** keine Ansagen und Marken. Bei eigenen Songs läuft A vorher unterschiedlich lange.

Jede Stufe hat einen eigenen Bestwert. Unabhängig davon stellt „Zwei Griffe“ ein, ob zwei Regler
nacheinander (Standard) oder gleichzeitig bewegt werden.

## Controller

- Ohne Einrichtung: DDJ-FLX4, DDJ-400, DDJ-200, DDJ-SB, SB2, SB3 und SX. Ausprobiert ist nur der FLX4, die
  anderen folgen der offenen Mixxx-Belegung.
- Jeder andere MIDI-Controller wird unter Wissen, Controller einmal angelernt. Geräte, die kein MIDI senden
  (reines HID), kann ein Browser so nicht lesen.
- Vor dem Start müssen alle hörbaren Regler stimmen, auch die, die eine Übung nicht benutzt. Verrutscht
  einer unterwegs, warnt der Coach; Punkte kostet das nicht.

## Tempo, Loops und Hot Cues

- Loops und Sprünge rasten wie mit Quantize auf den nächsten Schlag ein; gewertet wird der echte Tastendruck.
- Die Tempo-Übungen rechnen mit ±6 %, der Grundeinstellung des Reglers. Bei „Tempo angleichen“ und
  „Beatmatching von Hand“ läuft B bei jedem Start anders.
- Loop-, Pad- und Tempo-Tasten wirken nur in Übungen, die sie brauchen. IN und OUT werden nur auf der
  Wissensseite angezeigt.
- Wie weit ein Stupser am Jogwheel schiebt, steht als `BEATS_PER_TICK` in `js/app.js`.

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
- Kein Master Tempo: Wird ein Song schneller, klingt er auch höher.
- Das Echo liegt immer auf Deck A, egal was am Beat-FX-Schalter gewählt ist.
