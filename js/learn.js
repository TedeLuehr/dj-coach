// Learning content: the four-week plan, first aid, glossary and what every
// part of the FLX4 does. `exercise` points to an id in exercises.js.

export const PLAN = [
  {
    name: "Woche 1", goal: "Zählen und auf die Eins starten",
    tasks: [
      { id: "w1-count", text: "Drei Songs anhören und die 8er-Blöcke laut mitzählen" },
      { id: "w1-start", exercise: "start" },
      { id: "w1-fade", exercise: "fadein" },
      { id: "w1-cue", text: "In rekordbox bei vier Songs einen Hot Cue auf die erste Eins setzen" },
    ],
  },
  {
    name: "Woche 2", goal: "Den Bass im Griff haben",
    tasks: [
      { id: "w2-break", exercise: "bassbreak" },
      { id: "w2-swap", exercise: "swap" },
      { id: "w2-full", exercise: "full" },
      { id: "w2-pair", text: "Denselben langen Übergang mit „Losing It“ und „Ferrari“ in rekordbox machen" },
    ],
  },
  {
    name: "Woche 3", goal: "Mehr als eine Art zu wechseln",
    tasks: [
      { id: "w3-cut", exercise: "cut" },
      { id: "w3-blend", exercise: "blend" },
      { id: "w3-hi", exercise: "hiswap" },
      { id: "w3-eq", exercise: "eq3" },
      { id: "w3-four", text: "Vier Songs am Stück mischen, jeder Übergang anders" },
    ],
  },
  {
    name: "Woche 4", goal: "Effekte und das erste kleine Set",
    tasks: [
      { id: "w4-filter", exercise: "filter" },
      { id: "w4-filterin", exercise: "filterin" },
      { id: "w4-tease", exercise: "tease" },
      { id: "w4-echo", exercise: "echo" },
      { id: "w4-final", exercise: "final" },
      { id: "w4-set", text: "Alle acht Songs einer Playlist durchspielen, mit dem Handy mitschneiden und anhören" },
    ],
  },
];

export const PROBLEMS = [
  { sound: "Es klingt matschig und dröhnt", why: "Zwei Bässe laufen gleichzeitig.", fix: "Bei einem Deck LOW ganz nach links. Welcher Bass bleiben darf, entscheidest du auf der Eins.", exercise: "swap" },
  { sound: "Die Beats laufen auseinander", why: "Die Songs laufen nicht gleich schnell oder leicht versetzt.", fix: "BEAT SYNC drücken. Ist Sync schon an, stimmt oft das Beatgrid in rekordbox nicht.", exercise: "start" },
  { sound: "Alles stimmt, und es passt trotzdem nicht", why: "Der neue Song startet mitten im Block.", fix: "Zurück zum Hot Cue und auf die Eins eines neuen Blocks warten.", exercise: "start" },
  { sound: "Beim Wechsel fällt die Stimmung ab", why: "Der alte Song war raus, bevor der neue Druck hatte.", fix: "Warte, bis der neue Song Bass und Drums hat. Erst dann den alten runter.", exercise: "full" },
  { sound: "Zwei Stimmen singen durcheinander", why: "Beide Songs haben gerade Gesang.", fix: "Im instrumentalen Anfang oder Ende mischen, oder kurz und hart schneiden.", exercise: "cut" },
  { sound: "Die Melodien beißen sich", why: "Die Tonarten passen nicht zusammen.", fix: "Übergang kurz halten oder mit Echo aussteigen. Nächstes Mal auf die Tonart achten.", exercise: "echo" },
  { sound: "Der neue Song ist plötzlich leiser", why: "Songs sind verschieden laut abgemischt.", fix: "Mit TRIM ausgleichen, solange du im Kopfhörer vorhörst.", part: "trim" },
  { sound: "Der Song ist gleich zu Ende und nichts ist vorbereitet", why: "Zu spät nach dem nächsten Song gesucht.", fix: "Vier Schläge loopen, oder Echo an, Fader runter und den neuen Song von vorn starten.", exercise: "echo" },
];

export const TERMS = [
  ["Beat", "Ein Schlag. Das, wozu du mit dem Fuß wippst."],
  ["Takt", "Vier Schläge: 1, 2, 3, 4."],
  ["Block", "Acht Takte, also 32 Schläge. Danach passiert im Song fast immer etwas Neues. Heißt auch Phrase."],
  ["Die Eins", "Der erste Schlag eines Taktes. Am wichtigsten ist die erste Eins eines neuen Blocks."],
  ["BPM", "Schläge pro Minute, also das Tempo. House liegt meist zwischen 120 und 128."],
  ["Beatmatching", "Zwei Songs auf dasselbe Tempo bringen und Schlag auf Schlag legen. Sync macht das für dich."],
  ["Beatgrid", "Das Raster, das rekordbox über den Song legt. Sitzt es schief, liegt auch Sync daneben."],
  ["Intro und Outro", "Anfang und Ende eines Songs, oft nur Drums. Ideal zum Mischen."],
  ["Breakdown", "Der ruhige Teil ohne Bass und Kick."],
  ["Build-up", "Der Teil, der die Spannung hochzieht, kurz vor dem Drop."],
  ["Drop", "Der Moment, in dem Bass und Drums mit voller Kraft zurückkommen."],
  ["Cue-Punkt", "Eine Stelle im Song, zu der du sofort springen kannst."],
  ["Hot Cue", "Ein Cue-Punkt auf einem Pad. Bis zu acht pro Song."],
  ["Loop", "Ein Stück, das sich endlos wiederholt, zum Beispiel vier Schläge. Verschafft dir Zeit."],
  ["EQ", "Drei Regler für Höhen, Mitten und Bass. Damit machst du Platz für den anderen Song."],
  ["Filter", "Nimmt nach rechts den Bass weg und nach links die Höhen."],
  ["Tonart", "Welche Töne ein Song benutzt. rekordbox zeigt sie zum Beispiel als 8A. Gleiche Zahl oder eine daneben passt meistens."],
  ["Extended Mix", "Eine lange Fassung mit Drums am Anfang und Ende. Für DJs gemacht."],
  ["Radio Edit", "Die kurze Fassung, oft ohne Intro. Da musst du schneller wechseln."],
  ["Vorhören", "Den nächsten Song nur im Kopfhörer abspielen, bevor ihn alle hören."],
  ["Set", "Mehrere Songs hintereinander, die zusammen einen Bogen ergeben."],
  ["Übersteuern", "Zu laut für die Technik, es kratzt. Bleibt die Anzeige im roten Bereich, dreh TRIM runter."],
];

// How a typical club track is built; `bars` drives the drawing.
export const SONG = [
  { name: "Intro", bars: 16, level: 0.45, text: "Nur Drums. Hier blendest du den neuen Song ein." },
  { name: "Erster Teil", bars: 16, level: 0.7, text: "Bass und Melodie kommen dazu. Der alte Song sollte jetzt gehen." },
  { name: "Breakdown", bars: 16, level: 0.3, text: "Kein Bass, keine Kick. Lass den Song hier allein laufen." },
  { name: "Drop", bars: 32, level: 1, text: "Der stärkste Teil. Nicht reinmischen, wirken lassen." },
  { name: "Outro", bars: 16, level: 0.45, text: "Wieder fast nur Drums. Hier startest du den nächsten Song." },
];

// Parts of the controller. `keys` are the events from midi.js that light them up.
export const PARTS = {
  jog: { name: "Jogwheel", text: "Das große Rad. Am Rand leicht anschieben oder bremsen, wenn die Beats auseinanderlaufen. Oben auflegen und drehen zum Scratchen.", tip: "Mit Sync brauchst du es am Anfang kaum." },
  tempo: { name: "Tempo-Regler", text: "Macht den Song schneller oder langsamer.", tip: "Zum Üben ohne Sync: erst das Tempo hier angleichen, dann mit dem Jogwheel nachschieben." },
  sync: { name: "BEAT SYNC", text: "Gleicht Tempo und Schläge automatisch an das andere Deck an.", tip: "Benutz es ruhig. Erst wenn die Übergänge sitzen, lohnt sich das Üben ohne." },
  loop: { name: "Loop", text: "Wiederholt ein Stück des Songs, bis du es wieder ausschaltest.", tip: "Song gleich zu Ende? Vier Schläge loopen und in Ruhe den nächsten starten." },
  pads: { name: "Performance-Pads", text: "Acht Tasten für Hot Cues, Effekte, Sprünge und Samples. Darüber wählst du, was sie tun.", tip: "Leg auf Pad 1 immer die erste Eins, auf Pad 2 den Drop." },
  play: { name: "PLAY/PAUSE", keys: ["playA", "playB"], text: "Startet und stoppt das Deck.", tip: "Drück genau auf den Schlag, nicht danach.", exercise: "start" },
  cue: { name: "CUE", keys: ["cueA", "cueB"], text: "Springt zum Cue-Punkt zurück. Gedrückt gehalten spielt der Song von dort, solange du drückst.", tip: "Gut, um den Startpunkt im Kopfhörer zu prüfen." },
  trim: { name: "TRIM", text: "Grundlautstärke des Songs, bevor er in EQ und Fader geht.", tip: "Stell ihn so ein, dass beide Songs gleich laut sind. Danach nicht mehr anfassen." },
  high: { name: "HI", keys: ["highA", "highB"], text: "Die Höhen: Hi-Hats, Zischeln, Glanz.", tip: "Zwei offene Hi-Hats klingen schnell scharf. Nimm eine davon weg.", exercise: "hiswap" },
  mid: { name: "MID", keys: ["midA", "midB"], text: "Die Mitten: Stimmen, Melodien, Clap.", tip: "Ein Viertel nach links reicht oft, damit zwei Melodien nebeneinander passen.", exercise: "eq3" },
  low: { name: "LOW", keys: ["lowA", "lowB"], text: "Bass und Kick. Der wichtigste Regler beim Übergang.", tip: "Es darf immer nur ein Bass offen sein.", exercise: "swap" },
  filter: { name: "CFX", keys: ["filterA", "filterB"], text: "Der Filter. Nach rechts verschwindet der Bass, nach links verschwinden die Höhen. In der Mitte ist er aus.", tip: "Nach dem Übergang immer zurück in die Mitte.", exercise: "filter" },
  phones: { name: "Kopfhörer-Taste", text: "Schickt dieses Deck auf deinen Kopfhörer, egal wie der Fader steht.", tip: "Vor jedem Übergang an, danach wieder aus." },
  vol: { name: "Lautstärke-Fader", keys: ["volA", "volB"], text: "Wie laut das Deck zu hören ist. Unten ist es stumm.", tip: "Weich schieben heißt: über acht Takte, nicht über acht Schläge.", exercise: "fadein" },
  xfade: { name: "Crossfader", keys: ["xfade"], text: "Blendet zwischen den Decks. Links nur 1, rechts nur 2, in der Mitte beide.", tip: "Für harte Schnitte. Bei langen Übergängen bleibt er in der Mitte.", exercise: "cut" },
  fx: { name: "BEAT FX", keys: ["fx"], text: "Effekte im Takt, zum Beispiel Echo. Oben wählst du den Effekt, mit ON/OFF schaltest du ihn ein.", tip: "Ein Effekt pro Übergang reicht.", exercise: "echo" },
  browse: { name: "Auswahl-Knopf", text: "Drehen blättert durch die Songliste in rekordbox, die LOAD-Tasten legen den Song auf ein Deck.", tip: "Such den nächsten Song, sobald der aktuelle läuft. Nicht erst am Ende." },
};
