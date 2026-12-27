// Learning content: the seven-week plan, first aid, glossary and what every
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
    name: "Woche 4", goal: "Effekte, sparsam eingesetzt",
    tasks: [
      { id: "w4-filter", exercise: "filter" },
      { id: "w4-filterin", exercise: "filterin" },
      { id: "w4-tease", exercise: "tease" },
      { id: "w4-echo", exercise: "echo" },
      { id: "w4-two", text: "Zwei Übergänge mit Effekt und zwei ohne mischen und vergleichen, was besser klingt" },
    ],
  },
  {
    name: "Woche 5", goal: "Songs vorbereiten und schnell zur richtigen Stelle kommen",
    tasks: [
      { id: "w5-set", exercise: "cueset" },
      { id: "w5-prepare", text: "Acht Songs in rekordbox vorbereiten: vier Hot Cues nach demselben Muster" },
      { id: "w5-jump", exercise: "cuejump" },
      { id: "w5-start", exercise: "cuestart" },
      { id: "w5-out", exercise: "cueout" },
    ],
  },
  {
    name: "Woche 6", goal: "Mit Loops Zeit gewinnen und Spannung aufbauen",
    tasks: [
      { id: "w6-set", exercise: "loopset" },
      { id: "w6-roll", exercise: "looproll" },
      { id: "w6-mix", exercise: "loopmix" },
      { id: "w6-hold", exercise: "loophold" },
      { id: "w6-save", text: "Bei drei Songs mit kurzem Ende einen Loop im Outro speichern" },
    ],
  },
  {
    name: "Woche 7", goal: "Tempo von Hand und das erste kleine Set",
    tasks: [
      { id: "w7-up", exercise: "tempoup" },
      { id: "w7-match", exercise: "tempomatch" },
      { id: "w7-nudge", exercise: "nudge" },
      { id: "w7-beatmatch", exercise: "beatmatch" },
      { id: "w4-final", exercise: "final" },
      { id: "w4-set", text: "Alle acht Songs einer Playlist durchspielen, mit dem Handy mitschneiden und anhören" },
    ],
  },
];

export const PROBLEMS = [
  { sound: "Es klingt matschig und dröhnt", why: "Zwei Bässe laufen gleichzeitig.", fix: "Bei einem Deck LOW ganz nach links. Welcher Bass bleiben darf, entscheidest du auf der Eins.", exercise: "swap" },
  { sound: "Die Beats laufen auseinander", why: "Die Songs laufen nicht gleich schnell oder leicht versetzt.", fix: "Klingt die Kick kurz doppelt, schieb am Jogwheel nach. Wird es immer schlimmer, stimmt das Tempo nicht. Ist Sync an, sitzt oft das Beatgrid in rekordbox schief.", exercise: "nudge" },
  { sound: "Alles stimmt, und es passt trotzdem nicht", why: "Der neue Song startet mitten im Block.", fix: "Zurück zum Hot Cue und auf die Eins eines neuen Blocks warten.", exercise: "start" },
  { sound: "Beim Wechsel fällt die Stimmung ab", why: "Der alte Song war raus, bevor der neue Druck hatte.", fix: "Warte, bis der neue Song Bass und Drums hat. Erst dann den alten runter.", exercise: "full" },
  { sound: "Zwei Stimmen singen durcheinander", why: "Beide Songs haben gerade Gesang.", fix: "Im instrumentalen Anfang oder Ende mischen, oder kurz und hart schneiden.", exercise: "cut" },
  { sound: "Die Melodien beißen sich", why: "Die Tonarten passen nicht zusammen.", fix: "Übergang kurz halten oder mit Echo aussteigen. Nächstes Mal auf die Tonart achten.", exercise: "echo" },
  { sound: "Der neue Song ist plötzlich leiser", why: "Songs sind verschieden laut abgemischt.", fix: "Mit TRIM ausgleichen, solange du im Kopfhörer vorhörst.", part: "trim" },
  { sound: "Der Song ist gleich zu Ende und nichts ist vorbereitet", why: "Zu spät nach dem nächsten Song gesucht.", fix: "4 BEAT/EXIT drücken, solange noch Drums laufen. Der Loop hält den Song fest, bis der neue bereit ist.", exercise: "loopmix" },
  { sound: "Der Loop holpert", why: "Er hat nicht auf einem Schlag begonnen.", fix: "Schalte in rekordbox Quantize ein (Q) und drück auf der Eins. Holpert es weiter, sitzt das Beatgrid schief.", exercise: "loopset" },
  { sound: "Nach dem Loop passen die Blöcke nicht mehr", why: "Du warst eine krumme Zahl von Takten im Loop.", fix: "Bleib 8 oder 16 Takte im Loop. Dann beginnt danach alles wieder gemeinsam.", exercise: "loopset" },
  { sound: "Der Sprung zum Hot Cue klingt wie ein Stolperer", why: "Der Cue sitzt neben der Eins, oder du hast mitten im Takt gedrückt.", fix: "Setz den Cue mit Quantize neu und drück immer auf einer Eins.", exercise: "cuejump" },
  { sound: "Stimmen klingen wie Micky Maus", why: "Der Song läuft viel schneller als normal.", fix: "MASTER TEMPO in rekordbox einschalten. Dann bleibt die Tonhöhe, auch wenn sich das Tempo ändert.", exercise: "tempoup" },
  { sound: "Beim Druck auf das Pad passiert etwas anderes", why: "Die Pads stehen in einem anderen Modus.", fix: "Drück die Taste HOT CUE über den Pads und versuch es noch mal.", exercise: "cueset" },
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
  ["Hot Cue", "Ein Cue-Punkt auf einem Pad. Ein Druck, und der Song spielt von dort."],
  ["Memory Cue", "Ein Cue-Punkt in einer Liste statt auf einem Pad. Gut als Erinnerung, zum Beispiel: Hier Song B starten."],
  ["Quantize", "Rückt Hot Cues, Loops und Sprünge auf den nächsten Schlag. Am Anfang immer anlassen."],
  ["Beat Jump", "Springt eine feste Zahl von Schlägen vor oder zurück, ohne den Takt zu verlieren."],
  ["Outro-Loop", "Ein Loop am Ende eines Songs. Hält ihn am Laufen, bis der nächste übernommen hat."],
  ["Loop Roll", "Ein sehr kurzer Loop, der immer kürzer wird. Baut Spannung vor dem Drop auf."],
  ["Pitch Bend", "Den Song kurz schneller oder langsamer machen, zum Beispiel mit dem Rand des Jogwheels. Danach läuft er normal weiter."],
  ["Master Tempo", "Hält die Tonhöhe fest, wenn du das Tempo änderst. Heißt anderswo Key Lock."],
  ["Drift", "Zwei Songs laufen langsam auseinander, weil ihr Tempo nicht genau gleich ist."],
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
  { name: "Intro", bars: 16, level: 0.45, cue: 1, text: "Nur Drums. Hier blendest du den neuen Song ein." },
  { name: "Erster Teil", bars: 16, level: 0.7, text: "Bass und Melodie kommen dazu. Der alte Song sollte jetzt gehen." },
  { name: "Breakdown", bars: 16, level: 0.3, cue: 3, text: "Kein Bass, keine Kick. Lass den Song hier allein laufen." },
  { name: "Drop", bars: 32, level: 1, cue: 2, text: "Der stärkste Teil. Nicht reinmischen, wirken lassen." },
  { name: "Outro", bars: 16, level: 0.45, cue: 4, text: "Wieder fast nur Drums. Hier startest du den nächsten Song." },
];

export const CUE_PLAN = [
  [1, "Die erste Eins", "Von hier startest du den Song. Sitzt der Cue genau, sitzt auch dein Übergang."],
  [2, "Der Drop", "Zum direkten Einstieg, wenn du das Intro nicht brauchst, oder um ihn noch einmal zu spielen."],
  [3, "Der Breakdown", "Hier wird es ruhig. Gut, um Luft zu holen oder einen Effekt zu setzen."],
  [4, "Der Anfang vom Outro", "Hier startest du spätestens den nächsten Song. Oder du springst hin, wenn du früher weg willst."],
];

export const CUE_KINDS = [
  ["Hot Cue", "Liegt auf einem Pad. Du drückst, und der Song spielt sofort von dort.", "Stellen, die du beim Auflegen wirklich anspringst"],
  ["Memory Cue", "Steht in einer Liste, wird in rekordbox als Marke in der Wellenform angezeigt.", "Hinweise an dich selbst, etwa: Hier Song B starten"],
  ["Gespeicherter Loop", "Ein Loop, der auf einem Pad liegt und sofort läuft.", "Songs mit kurzem Intro oder Outro"],
];

export const PREPARE = [
  "Song analysieren lassen und das Beatgrid prüfen. Der erste Strich muss genau auf der ersten Kick liegen.",
  "Quantize einschalten, damit alle Punkte auf einem Schlag landen.",
  "Einmal ganz anhören und auf die Blöcke achten: Wo kommt der Bass, wo geht er weg, wo singt jemand?",
  "Die vier Hot Cues setzen und für jede Nummer immer dieselbe Farbe nehmen.",
  "Ist das Outro kürzer als 16 Takte, dort einen Loop über vier Takte ohne Gesang speichern.",
  "Einen Memory Cue 16 Takte vor das Outro setzen. Er erinnert dich, den nächsten Song zu laden.",
  "In den Kommentar schreiben, was gut dazu passt, zum Beispiel der Titel eines anderen Songs.",
];

export const LOOP_SIZES = [
  ["16 oder 32", "Wie der normale Song", "Ein kurzes Intro oder Outro länger machen", "loopmix"],
  ["4", "Ein Takt, der sich wiederholt", "Zeit gewinnen, einen Song festhalten", "loopset"],
  ["2 und 1", "Drängend, wie kurz vor dem Drop", "Spannung aufbauen, höchstens 4 Takte lang", "looproll"],
  ["1/2 und kürzer", "Wie ein Trommelwirbel", "Nur die letzten ein, zwei Schläge vor der Eins", "looproll"],
];
export const LOOP_RULES = [
  "Loop nur Stellen ohne Gesang. Ein halbes Wort, das sich wiederholt, hört jeder.",
  "Drück auf der Eins und bleib 8 oder 16 Takte drin, dann passen die Blöcke danach wieder.",
  "Nach etwa 8 Takten wird ein Loop langweilig. Dreh dann am Filter oder bring den nächsten Song rein.",
  "Vor dem Laden eines neuen Songs prüfen, ob der Loop aus ist.",
];

export const MATCH_STEPS = [
  "Schau auf die BPM beider Decks und schieb den Tempo-Regler des neuen Songs grob hin.",
  "Starte den neuen Song im Kopfhörer genau auf einer Eins.",
  "Hör auf die Kicks. Klingt es wie ein Schlag, passt es. Klingt es doppelt, liegt einer daneben.",
  "Schieb am Rand des Jogwheels, bis es wieder ein Schlag ist.",
  "Läuft es nach ein paar Takten wieder auseinander, stimmt das Tempo nicht. Musst du immer anschieben, ist der Song zu langsam. Musst du immer bremsen, ist er zu schnell.",
  "Regler ein kleines Stück nachstellen und von vorn hören, bis es 8 Takte lang hält.",
];
export const TEMPO_RULES = [
  "Fang ruhiger an und werde über den Abend schneller. Zwei bis drei BPM pro halbe Stunde merkt keiner.",
  "Änder das Tempo nur, wenn ein Song allein läuft, und zieh langsam über mindestens 8 Takte.",
  "Nach dem Übergang den neuen Song langsam in sein eigenes Tempo zurückführen. So klingt er, wie er gedacht ist.",
  "Willst du das Tempo stark wechseln, nimm einen Breakdown oder ein Echo. Dort läuft kein Beat, der stolpern kann.",
];

// Parts of the controller. `keys` are the events from midi.js that light them up.
export const PARTS = {
  jog: { name: "Jogwheel", keys: ["jogA", "jogB"], text: "Das große Rad. Am Rand leicht anschieben oder bremsen, wenn die Beats auseinanderlaufen. Oben auflegen und drehen zum Scratchen.", tip: "Mit Sync brauchst du es am Anfang kaum.", exercise: "nudge" },
  tempo: { name: "Tempo-Regler", keys: ["tempoA", "tempoB"], text: "Zu dir gezogen wird der Song schneller, von dir weg langsamer. Mit SHIFT und BEAT SYNC änderst du, wie weit der Regler reicht.", tip: "Zum Üben ohne Sync: erst das Tempo hier angleichen, dann mit dem Jogwheel nachschieben.", exercise: "tempomatch" },
  sync: { name: "BEAT SYNC", keys: ["syncA", "syncB"], text: "Gleicht Tempo und Schläge automatisch an das andere Deck an.", tip: "Benutz es ruhig. Erst wenn die Übergänge sitzen, lohnt sich das Üben ohne." },
  loop: { name: "Loop-Tasten", keys: ["inA", "inB", "outA", "outB", "loopA", "loopB", "halfA", "halfB", "doubleA", "doubleB"], text: "4 BEAT/EXIT startet einen Loop über vier Schläge und beendet ihn wieder. Mit IN und OUT legst du Anfang und Ende selbst fest. CUE/LOOP CALL macht den Loop halb oder doppelt so lang.", tip: "Song gleich zu Ende? 4 BEAT/EXIT drücken und in Ruhe den nächsten starten.", exercise: "loopset" },
  pads: { name: "Performance-Pads", keys: [1, 2, 3, 4, 5, 6, 7, 8].flatMap((n) => [`pad${n}A`, `pad${n}B`]), text: "Acht Tasten für Hot Cues, Effekte, Sprünge und Samples. Darüber wählst du, was sie tun. Leeres Pad drücken speichert einen Hot Cue, noch mal drücken springt hin, SHIFT und Pad löscht ihn.", tip: "Leg auf Pad 1 immer die erste Eins, auf Pad 2 den Drop.", exercise: "cueset" },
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
