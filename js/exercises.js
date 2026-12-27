// Every exercise: what to do, the mixer position to start from, the live
// prompts and how a finished run is judged. All timing is in deck A beats.
import { BLOCK, bassLevel, scoreFades, scoreGesture, scoreSwap, scoreSweep, settledFrom } from "./scoring.js";
import { BPM } from "./tracks.js";

const up = (d) => ({ key: `vol${d}`, ok: (v) => v > 0.85, preset: 1, text: `Lautstärke-Fader ${d} ganz hoch` });
const down = (d) => ({ key: `vol${d}`, ok: (v) => v < 0.04, preset: 0, text: `Lautstärke-Fader ${d} ganz runter` });
const flat = (d) => ({ key: `low${d}`, ok: (v) => v > 0.42 && v < 0.6, preset: 0.5, text: `LOW-Regler ${d} in die Mitte` });
const cut = (d) => ({ key: `low${d}`, ok: (v) => v < 0.06, preset: 0, text: `LOW-Regler ${d} ganz nach links` });
const centre = { key: "xfade", ok: (v) => v > 0.35 && v < 0.65, preset: 0.5, text: "Crossfader in die Mitte" };
const left = { key: "xfade", ok: (v) => v < 0.04, preset: 0, text: "Crossfader ganz nach links" };
const filterOff = { key: "filterA", ok: (v) => v > 0.44 && v < 0.56, preset: 0.5, text: "Filter-Regler (CFX) A in die Mitte" };

const T = 32; // the block boundary most exercises aim for
const window = (run, from, to) => ({ initial: run.initial, log: run.log, from, to });
const part = (weight, result, tip) => ({ weight, points: result.points, texts: result.texts ?? [result.text], tip });
const bassLines = [
  { name: "Bass A", value: (s) => bassLevel(s, "A") },
  { name: "Bass B", value: (s) => bassLevel(s, "B"), dashed: true },
];

function judgeSwap(run, target, from, to, weight = 1) {
  const result = scoreSwap({ ...window(run, from, to), target, bpm: BPM });
  return part(weight, result, result.done && result.overlap > 1
    ? "Dreh beide LOW-Regler gleichzeitig, mit jeder Hand einen."
    : "Leg die Hände schon einen Takt vorher an beide LOW-Regler.");
}

const cutToB = (run, weight) => part(weight, scoreGesture(window(run, 8, T + 12), {
  done: (s) => s.xfade > 0.9,
  begun: (s) => s.xfade > 0.1,
  target: T, bpm: BPM, name: "Der Schnitt", missing: "Der Crossfader war am Ende nicht ganz rechts.",
}), "Zähl die letzten vier Schläge laut und zieh den Crossfader genau auf der Eins.");

export const GROUPS = ["Grundlagen", "Übergänge", "Mit Effekt"];

export const EXERCISES = [
  {
    id: "start", group: 0, name: "Start auf die Eins",
    shape: { a: [[0, 1], [1, 1]], b: [[0.5, 0], [0.5, 1], [1, 1]] },
    short: "Deck B im richtigen Moment starten",
    detail: "Deck A läuft. Beginnt ein neuer Block, drückst du Play auf Deck B. Du hast vier Versuche.",
    steps: ["Zähl mit: Ein Block hat 8 Takte mit je 4 Schlägen.", "Leg den Finger auf Play von Deck B.", "Drück genau auf der ersten Eins des neuen Blocks."],
    setup: [up("A"), up("B"), flat("A"), cut("B"), centre],
    startBeat: 16, targets: [32, 64, 96, 128], repeats: true, endBeat: 138,
    keys: "B: Play auf Deck B",
    judge(run) {
      const results = this.targets.map((target) => run.starts.get(target));
      return { parts: results.map((r, i) => part(0.25, {
        points: r?.points ?? 0,
        text: `Versuch ${i + 1}: ${r ? r.text : "Play nicht gedrückt."}`,
      }, "Zähl laut mit. In den letzten vier Schlägen leuchten die Zahlen gelb, danach kommt die Eins.")) };
    },
  },
  {
    id: "fadein", group: 0, name: "Weich einblenden",
    shape: { a: [[0, 1], [1, 1]], b: [[0.15, 0], [0.8, 1], [1, 1]] },
    short: "Den Fader gleichmäßig über 8 Takte hochschieben",
    detail: "Beide Decks laufen. Schieb den Fader von B über einen ganzen Block von unten nach oben.",
    steps: ["Warte auf den neuen Block.", "Schieb den Fader von B langsam hoch, nach 4 Takten bist du in der Mitte.", "Mit dem nächsten Block ist B ganz oben."],
    setup: [up("A"), down("B"), flat("A"), cut("B"), centre],
    startBeat: 24, bRunning: true, endBeat: 68,
    prompts: [
      { beat: 32, action: "Fader B hochschieben", controls: ["volB"], hint: "Hand an den Fader von Deck B." },
      { beat: 64, action: "Fader B ganz oben", controls: ["volB"], hint: "Langsam und gleichmäßig weiter." },
    ],
    keys: "↑ ↓: Fader von B",
    judge: (run) => ({
      parts: [part(1, scoreSweep(run, { key: "volB", from: 32, to: 64, start: 0, end: 1, name: "Der Fader" }),
        "Teil den Weg auf: jeden Takt ein kleines Stück, nach vier Takten die Hälfte.")],
      chart: { from: 24, to: 68, target: 64, lines: [{ name: "Fader B", value: (s) => s.volB }], ideal: [[32, 0], [64, 1]] },
    }),
  },
  {
    id: "swap", group: 0, name: "Bass-Tausch",
    shape: { a: [[0, 1], [0.5, 1], [0.5, 0.4], [1, 0.4]], b: [[0, 0.4], [0.5, 0.4], [0.5, 1], [1, 1]] },
    short: "Beide LOW-Regler auf der Eins tauschen",
    detail: "Beide Decks laufen. Beginnt der neue Block, nimmst du den Bass von A raus und gibst B den Bass.",
    steps: ["Linke Hand an LOW A, rechte Hand an LOW B.", "Auf der Eins: LOW A nach links, LOW B in die Mitte.", "Nie beide Bässe gleichzeitig offen lassen, das klingt matschig."],
    setup: [up("A"), up("B"), flat("A"), cut("B"), centre],
    startBeat: 8, bRunning: true, endBeat: 48,
    prompts: [{ beat: T, action: "Bass tauschen", controls: ["lowA", "lowB"], hint: "Linke Hand an LOW A, rechte Hand an LOW B." }],
    keys: "1 und 2: Bass von A und B an oder aus",
    judge: (run) => ({ parts: [judgeSwap(run, T, 8, 48)], chart: { from: 8, to: 48, target: T, lines: bassLines } }),
  },
  {
    id: "full", group: 1, name: "Der lange Übergang",
    shape: { a: [[0, 1], [0.5, 1], [0.5, 0.75], [0.9, 0]], b: [[0.1, 0], [0.5, 0.75], [0.5, 1], [1, 1]] },
    short: "Start, Einblenden und Bass-Tausch zusammen",
    detail: "Der wichtigste Übergang für House. Er dauert 16 Takte, und keiner merkt, wo ein Song aufhört.",
    steps: ["Starte B auf einen neuen Block und schieb den Fader über 8 Takte hoch.", "Tausche mit dem nächsten Block den Bass.", "Schieb A in den 8 Takten danach langsam runter."],
    setup: [up("A"), down("B"), flat("A"), cut("B"), centre],
    startBeat: 16, targets: [32, 64], endBeat: 80,
    afterStart: (target) => ({
      endBeat: target + 2 * BLOCK,
      prompts: [
        { beat: target + BLOCK, action: "Bass tauschen", controls: ["lowA", "lowB"], hint: "Schieb den Fader von B langsam hoch, dann beide Hände an die LOW-Regler." },
        { beat: target + 2 * BLOCK, action: "A muss raus sein", controls: ["volA"], hint: "Schieb den Fader von A langsam runter." },
      ],
    }),
    keys: "B: Play auf Deck B, ↑ ↓: Fader von B, W S: Fader von A, 1 und 2: Bass von A und B",
    judge(run) {
      const [[start, press]] = run.starts;
      const swap = start + BLOCK;
      const end = swap + BLOCK;
      return {
        parts: [
          part(0.3, press, "Zähl vor dem Start laut mit und drück genau auf die Eins."),
          judgeSwap(run, swap, start, end, 0.45),
          part(0.25, scoreFades({ initial: run.initial, log: run.log, start, swap, end }),
            "Beweg die Fader langsam: B vor dem Bass-Tausch hoch, A danach runter."),
        ],
        chart: { from: start, to: end, target: swap, lines: bassLines },
      };
    },
  },
  {
    id: "cut", group: 1, name: "Der harte Schnitt",
    shape: { a: [[0, 1], [0.5, 1], [0.5, 0]], b: [[0.5, 0], [0.5, 1], [1, 1]] },
    short: "Mit dem Crossfader auf die Eins umschalten",
    detail: "Schnell und mit Wumms. Klappt auch, wenn zwei Songs nicht lange zusammen klingen.",
    steps: ["Der Crossfader steht links, du hörst nur A.", "Hand an den Crossfader, die letzten vier Schläge zählen.", "Auf der Eins in einem Zug ganz nach rechts."],
    setup: [up("A"), up("B"), flat("A"), flat("B"), left],
    startBeat: 8, bRunning: true, endBeat: 44,
    prompts: [{ beat: T, action: "Crossfader rüber", controls: ["xfade"], hint: "Hand an den Crossfader." }],
    keys: "C: Crossfader umschalten",
    judge: (run) => ({
      parts: [cutToB(run, 1)],
      chart: { from: 8, to: 44, target: T, lines: [{ name: "Crossfader (oben ist B)", value: (s) => s.xfade }] },
    }),
  },
  {
    id: "filter", group: 2, name: "Filter und Schnitt",
    shape: { a: [[0, 1], [0.2, 1], [0.5, 0.25], [0.5, 0]], b: [[0.5, 0], [0.5, 1], [1, 1]] },
    short: "A mit dem Filter dünn drehen, dann umschalten",
    detail: "Der Filter nimmt A langsam den Bass weg. Das baut Spannung auf, bis B voll einschlägt.",
    steps: ["4 Takte vor dem neuen Block: Dreh den Filter-Regler (CFX) von A langsam nach rechts.", "Zum Ende der 4 Takte ist er ganz rechts.", "Auf der Eins den Crossfader nach rechts ziehen."],
    setup: [up("A"), up("B"), flat("A"), flat("B"), left, filterOff],
    startBeat: 4, bRunning: true, endBeat: 44,
    prompts: [
      { beat: 16, action: "Filter A aufdrehen", controls: ["filterA"], hint: "Hand an den Filter-Regler (CFX) von Deck A." },
      { beat: T, action: "Crossfader rüber", controls: ["xfade"], hint: "Filter langsam weiter nach rechts, andere Hand an den Crossfader." },
    ],
    keys: "F gedrückt halten: Filter von A, C: Crossfader umschalten",
    judge: (run) => ({
      parts: [
        part(0.5, scoreSweep(run, { key: "filterA", from: 16, to: T, start: 0.5, end: 1, name: "Der Filter" }),
          "Dreh den Filter über alle vier Takte, nicht am Anfang schon ganz auf."),
        cutToB(run, 0.5),
      ],
      chart: {
        from: 4, to: 44, target: T, ideal: [[16, 0], [T, 1]],
        lines: [
          { name: "Filter A", value: (s) => Math.max(0, s.filterA * 2 - 1) },
          { name: "Crossfader", value: (s) => s.xfade, dashed: true },
        ],
      },
    }),
  },
  {
    id: "echo", group: 2, name: "Echo-Ausstieg",
    shape: { a: [[0, 1], [0.5, 1], [0.5, 0.6], [0.58, 0], [0.62, 0], [0.62, 0.4], [0.7, 0], [0.74, 0], [0.74, 0.25], [0.82, 0]], b: [[0.5, 0], [0.5, 1], [1, 1]] },
    short: "A im Echo ausklingen lassen und B starten",
    detail: "Rettet dich immer: A verhallt im Echo, und B startet frisch. Das Tempo muss dafür kaum passen.",
    steps: ["In den letzten 2 Takten: Beat FX einschalten (ON/OFF).", "Auf der Eins: Fader A runter und Play auf Deck B.", "Das Echo klingt von allein aus."],
    setup: [up("A"), up("B"), flat("A"), flat("B"), centre],
    startBeat: 8, targets: [T], bFrom: 32, endBeat: 46, startAction: "Fader A runter und Play B", startControls: ["volA", "playB"],
    prompts: [{ beat: 24, action: "Beat FX einschalten", controls: ["fx"], hint: "Finger auf ON/OFF bei Beat FX, rechts am Mixer." }],
    startHint: "Eine Hand an den Fader von A, die andere auf Play von Deck B.",
    keys: "E: Echo an oder aus, X: Fader A runter, B: Play auf Deck B",
    judge(run) {
      const view = window(run, 8, 46);
      const press = run.starts.get(T);
      const drop = scoreGesture(view, {
        done: (s) => s.volA < 0.05, begun: (s) => s.volA < 0.9,
        target: T, bpm: BPM, name: "Fader A", missing: "Der Fader von A war am Ende noch oben.",
      });
      const fxAt = run.log.find((e) => e.key === "fx" && e.value === 1)?.beat ?? null;
      const goneAt = settledFrom(view, (s) => s.volA < 0.05) ?? T;
      const fx = fxAt === null
        ? { points: 0, text: "Das Echo war nie an." }
        : fxAt > goneAt - 1
          ? { points: 30, text: "Das Echo kam zu spät, da war von A nichts mehr zu hören." }
          : fxAt < 20
            ? { points: 70, text: "Das Echo war zu früh an. Zwei Takte vorher reichen." }
            : { points: 100, text: "Das Echo war rechtzeitig an." };
      return {
        parts: [
          part(0.3, fx, "Schalt das Echo ein, wenn der Coach „Beat FX einschalten“ anzeigt."),
          part(0.35, drop, "Zieh den Fader von A in einem Ruck runter, genau auf der Eins."),
          part(0.35, press ?? { points: 0, text: "Deck B wurde nicht gestartet." }, "Fader A und Play B gehören zusammen: beides auf die Eins."),
        ],
        chart: { from: 8, to: 46, target: T, lines: [{ name: "Fader A", value: (s) => s.volA }, { name: "Echo", value: (s) => s.fx, dashed: true }] },
      };
    },
  },
];

export const PASS = 80;
