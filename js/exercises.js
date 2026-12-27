// Every exercise: what to do, the mixer position to start from, the live
// prompts and how a finished run is judged. All timing is in deck A beats.
import { BLOCK, bassLevel, scoreFades, scoreGesture, scoreSwap, scoreSweep, segments, settledFrom } from "./scoring.js";
import { clock } from "./tracks.js";

const up = (d) => ({ key: `vol${d}`, ok: (v) => v > 0.85, preset: 1, text: `Lautstärke-Fader ${d} ganz hoch` });
const down = (d) => ({ key: `vol${d}`, ok: (v) => v < 0.04, preset: 0, text: `Lautstärke-Fader ${d} ganz runter` });
const flat = (d) => ({ key: `low${d}`, ok: (v) => v > 0.42 && v < 0.6, preset: 0.5, text: `LOW-Regler ${d} in die Mitte` });
const cut = (d) => ({ key: `low${d}`, ok: (v) => v < 0.06, preset: 0, text: `LOW-Regler ${d} ganz nach links` });
const centre = { key: "xfade", ok: (v) => v > 0.35 && v < 0.65, preset: 0.5, text: "Crossfader in die Mitte" };
const left = { key: "xfade", ok: (v) => v < 0.04, preset: 0, text: "Crossfader ganz nach links" };
const filterOff = { key: "filterA", ok: (v) => v > 0.44 && v < 0.56, preset: 0.5, text: "Filter-Regler (CFX) A in die Mitte" };

const EQ = { high: "HI", mid: "MID", low: "LOW" };
const open = (band, d) => ({ key: band + d, ok: (v) => v > 0.42 && v < 0.6, preset: 0.5, text: `${EQ[band]}-Regler ${d} in die Mitte` });
const shut = (band, d) => ({ key: band + d, ok: (v) => v < 0.06, preset: 0, text: `${EQ[band]}-Regler ${d} ganz nach links` });

const T = 32; // the block boundary most exercises aim for
const window = (run, from, to) => ({ initial: run.initial, log: run.log, from, to });
const part = (weight, result, tip) => ({ weight, points: result.points, texts: result.texts ?? [result.text], tip });
const bassLines = [
  { name: "Bass A", value: (s) => bassLevel(s, "A") },
  { name: "Bass B", value: (s) => bassLevel(s, "B"), dashed: true },
];

function judgeSwap(run, target, from, to, weight = 1) {
  const result = scoreSwap({ ...window(run, from, to), target, bpm: clock.bpm });
  return part(weight, result, result.done && result.overlap > 1
    ? "Dreh beide LOW-Regler gleichzeitig, mit jeder Hand einen."
    : "Leg die Hände schon einen Takt vorher an beide LOW-Regler.");
}

const cutToB = (run, weight) => part(weight, scoreGesture(window(run, 8, T + 12), {
  done: (s) => s.xfade > 0.9,
  begun: (s) => s.xfade > 0.1,
  target: T, bpm: clock.bpm, name: "Der Schnitt", missing: "Der Crossfader war am Ende nicht ganz rechts.",
}), "Zähl die letzten vier Schläge laut und zieh den Crossfader genau auf der Eins.");

// One quick gesture inside its own time window. If the control already stands
// at its goal when the window opens, the move never happened.
function hit(run, weight, { from, to, target, done, begun, name, missing, tip }) {
  const view = window(run, from, to);
  const already = done(segments(view.initial, view.log, from, to)[0].state);
  return part(weight, already ? { points: 0, text: missing } : scoreGesture(view, { done, begun, target, bpm: clock.bpm, name, missing }), tip);
}

// Trades one EQ band between the decks: A closes while B opens.
const tradeBand = (run, weight, band, target) => hit(run, weight, {
  from: target - 14, to: target + 12, target,
  done: (s) => s[`${band}A`] < 0.06 && s[`${band}B`] > 0.4,
  begun: (s) => s[`${band}A`] < 0.4 || s[`${band}B`] > 0.1,
  name: `Der ${EQ[band]}-Tausch`,
  missing: `${EQ[band]} wurde nicht ganz getauscht: A muss links stehen, B in der Mitte.`,
  tip: `Leg beide Hände einen Takt vorher an die ${EQ[band]}-Regler und dreh sie zusammen.`,
});

// Goals. A quick one happens on `beat`, a slow one runs from `beat` to `until`.
// `to` is where each control has to end up; `when` is the wording for the plan.
const quick = (beat, action, to, when, hint) => ({ beat, action, to, when, hint, controls: Object.keys(to) });
const slow = (beat, until, key, from, to, action, when, hint) => ({
  beat, until, action, when, hint, from, to: { [key]: to }, controls: [key],
});

// The guided version of a two-handed swap: A leaves one bar early, B enters on
// the block. One hand at a time, and a bar without bass even adds tension.
const handOver = (band, target, before, on) => [
  quick(target - 4, `${EQ[band]} A raus`, { [`${band}A`]: 0 }, before, `Linke Hand: ${EQ[band]} A ganz nach links.`),
  quick(target, `${EQ[band]} B rein`, { [`${band}B`]: 0.5 }, on, `Rechte Hand: ${EQ[band]} B in die Mitte.`),
];
const judgeHandOver = (run, weight, band, target) => [
  hit(run, weight / 2, { from: target - 14, to: target + 12, target: target - 4,
    done: (s) => s[`${band}A`] < 0.06, begun: (s) => s[`${band}A`] < 0.4,
    name: `${EQ[band]} A`, missing: `${EQ[band]} A war am Ende nicht ganz links.`,
    tip: `Dreh ${EQ[band]} A einen Takt vor dem neuen Block nach links.` }),
  hit(run, weight / 2, { from: target - 14, to: target + 12, target,
    done: (s) => s[`${band}B`] > 0.42, begun: (s) => s[`${band}B`] > 0.1,
    name: `${EQ[band]} B`, missing: `${EQ[band]} B war am Ende nicht in der Mitte.`,
    tip: `Leg die rechte Hand früh an ${EQ[band]} B und dreh genau auf der Eins.` }),
];
const BEFORE = "1 Takt vor dem neuen Block";
const ON = "Auf der Eins des neuen Blocks";

export const LEVELS = [
  { name: "Geführt", text: "Ein Griff nach dem anderen, mit Countdown und Marken am Mischpult." },
  { name: "Weniger Hilfe", text: "Beide Hände zusammen. Die Stellen siehst du nur noch in der Wellenform." },
  { name: "Ohne Hilfe", text: "Keine Ansagen, keine Zahlen, keine Marken. Du hörst selbst, wann es losgeht." },
];

export const GROUPS = ["Grundlagen", "Übergänge", "Effekte und Tricks", "Abschluss"];

export const EXERCISES = [
  {
    id: "start", group: 0, name: "Start auf die Eins",
    shape: { a: [[0, 1], [1, 1]], b: [[0.5, 0], [0.5, 1], [1, 1]] },
    short: "Deck B im richtigen Moment starten",
    detail: "Deck A läuft. Beginnt ein neuer Block, drückst du Play auf Deck B. Du hast vier Versuche.",
    steps: ["Zähl mit: Ein Block hat 8 Takte mit je 4 Schlägen.", "Leg den Finger auf Play von Deck B.", "Drück genau auf der ersten Eins des neuen Blocks."],
    setup: [up("A"), up("B"), flat("A"), cut("B"), centre],
    startBeat: 16, targets: [32, 64, 96, 128], repeats: true, endBeat: 138,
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
    setup: [up("A"), down("B"), flat("A"), cut("B"), centre],
    startBeat: 24, bRunning: true, endBeat: 68,
    prompts: [slow(32, 64, "volB", 0, 1, "Fader B langsam hoch", "Mit dem neuen Block, über 8 Takte", "Folge der Marke am Fader.")],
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
    setup: [up("A"), up("B"), flat("A"), cut("B"), centre],
    startBeat: 8, bRunning: true, endBeat: 48,
    prompts: [quick(T, "Bass tauschen", { lowA: 0, lowB: 0.5 }, ON, "Linke Hand an LOW A, rechte Hand an LOW B.")],
    guided: {
      detail: "Beide Decks laufen. Erst nimmst du A den Bass weg, einen Takt später bekommt ihn B.",
      prompts: handOver("low", T, BEFORE, ON),
      judge: (run) => ({ parts: judgeHandOver(run, 1, "low", T), chart: { from: 8, to: 48, target: T, lines: bassLines } }),
    },
    judge: (run) => ({ parts: [judgeSwap(run, T, 8, 48)], chart: { from: 8, to: 48, target: T, lines: bassLines } }),
  },
  {
    id: "bassbreak", group: 0, name: "Bass-Break",
    shape: { a: [[0, 1], [0.3, 1], [0.3, 0.35], [0.65, 0.35], [0.65, 1], [1, 1]], b: [[0, 0], [1, 0]] },
    short: "Vier Takte Spannung, dann kommt der Bass zurück",
    detail: "Nur Deck A. Fehlt der Bass kurz, wirkt er danach doppelt so stark. Den Trick kannst du in jedem Song benutzen.",
    setup: [up("A"), flat("A"), left],
    startBeat: 4, endBeat: 44,
    prompts: [
      quick(16, "Bass raus", { lowA: 0 }, "4 Takte vor dem neuen Block", "LOW A schnell ganz nach links."),
      quick(T, "Bass rein", { lowA: 0.5 }, ON, "LOW A zurück in die Mitte."),
    ],
    judge: (run) => ({
      parts: [
        hit(run, 0.5, { from: 4, to: 29, target: 16, done: (s) => s.lowA < 0.06, begun: (s) => s.lowA < 0.4,
          name: "Der Bass", missing: "Der Bass war nicht bis kurz vor dem neuen Block draußen.", tip: "Dreh LOW A in einem Zug ganz nach links und lass ihn dort." }),
        hit(run, 0.5, { from: 24, to: 44, target: T, done: (s) => s.lowA > 0.42, begun: (s) => s.lowA > 0.1,
          name: "Die Rückkehr", missing: "Der Bass kam nicht auf den neuen Block zurück.", tip: "Zähl die letzten vier Schläge laut und dreh genau auf der Eins zurück." }),
      ],
      chart: { from: 4, to: 44, target: T, lines: [bassLines[0]] },
    }),
  },
  {
    id: "hiswap", group: 0, name: "Höhen-Tausch",
    shape: { a: [[0, 1], [0.5, 1], [0.5, 0.7], [1, 0.7]], b: [[0, 0.2], [0.5, 0.2], [0.5, 0.5], [1, 0.5]] },
    short: "Erst die Hi-Hats wechseln, der Bass kommt später",
    detail: "Beide Decks laufen. Du tauschst nur die Höhen. So kündigt sich B an, ohne dass der Bass schon wechselt.",
    setup: [up("A"), up("B"), open("high", "A"), shut("high", "B"), cut("B"), centre],
    startBeat: 8, bRunning: true, endBeat: 48,
    prompts: [quick(T, "Höhen tauschen", { highA: 0, highB: 0.5 }, ON, "Linke Hand an HI A, rechte Hand an HI B.")],
    guided: {
      detail: "Beide Decks laufen. Du tauschst nur die Höhen: erst A raus, einen Takt später B rein. Achte auf die Hi-Hats, das helle Zischeln.",
      prompts: handOver("high", T, BEFORE, ON),
      judge(run) {
        return { parts: judgeHandOver(run, 1, "high", T), chart: EXERCISES.find((e) => e.id === "hiswap").judge(run).chart };
      },
    },
    judge: (run) => ({
      parts: [tradeBand(run, 1, "high", T)],
      chart: { from: 8, to: 48, target: T, lines: ["A", "B"].map((d) => ({ name: `Höhen ${d}`, value: (s) => Math.min(1, s[`high${d}`] * 2) })) },
    }),
  },
  {
    id: "full", group: 1, name: "Der lange Übergang",
    shape: { a: [[0, 1], [0.5, 1], [0.5, 0.75], [0.9, 0]], b: [[0.1, 0], [0.5, 0.75], [0.5, 1], [1, 1]] },
    short: "Start, Einblenden und Bass-Tausch zusammen",
    detail: "Der wichtigste Übergang für House. Er dauert 16 Takte, und keiner merkt, wo ein Song aufhört.",
    setup: [up("A"), down("B"), flat("A"), cut("B"), centre],
    startBeat: 16, targets: [32, 64], endBeat: 80,
    afterStart: (target) => ({
      endBeat: target + 2 * BLOCK,
      prompts: [
        slow(target, target + BLOCK, "volB", 0, 1, "Fader B langsam hoch", "Direkt danach, über 8 Takte", "Danach gehen beide Hände an die LOW-Regler."),
        quick(target + BLOCK, "Bass tauschen", { lowA: 0, lowB: 0.5 }, "Auf der Eins des nächsten Blocks", "Linke Hand an LOW A, rechte Hand an LOW B."),
        slow(target + BLOCK + 4, target + 2 * BLOCK, "volA", 1, 0, "Fader A langsam runter", "Danach, über 7 Takte", "Folge der Marke am Fader."),
      ],
    }),
    guided: {
      afterStart: (target) => ({
        endBeat: target + 2 * BLOCK,
        prompts: [
          slow(target + 4, target + 24, "volB", 0, 1, "Fader B langsam hoch", "1 Takt später, über 5 Takte", "Folge der Marke am Fader."),
          ...handOver("low", target + BLOCK, "1 Takt vor dem nächsten Block", "Auf der Eins des nächsten Blocks"),
          slow(target + BLOCK + 4, target + 2 * BLOCK - 4, "volA", 1, 0, "Fader A langsam runter", "1 Takt später, über 6 Takte", "Folge der Marke am Fader."),
        ],
      }),
      judge(run) {
        const [[start, press]] = run.starts;
        const swap = start + BLOCK;
        const end = swap + BLOCK;
        return {
          parts: [
            part(0.25, press, "Zähl vor dem Start laut mit und drück genau auf die Eins."),
            ...judgeHandOver(run, 0.45, "low", swap),
            part(0.3, scoreFades({ initial: run.initial, log: run.log, start, swap, end }), "Beweg die Fader langsam: B vor dem Bass-Tausch hoch, A danach runter."),
          ],
          chart: { from: start, to: end, target: swap, lines: bassLines },
        };
      },
    },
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
    detail: "Schnell und direkt. Klappt auch, wenn zwei Songs nicht lange zusammen klingen.",
    setup: [up("A"), up("B"), flat("A"), flat("B"), left],
    startBeat: 8, bRunning: true, endBeat: 44,
    prompts: [quick(T, "Crossfader rüber", { xfade: 1 }, ON, "In einem Zug ganz nach rechts.")],
    judge: (run) => ({
      parts: [cutToB(run, 1)],
      chart: { from: 8, to: 44, target: T, lines: [{ name: "Crossfader (oben ist B)", value: (s) => s.xfade }] },
    }),
  },
  {
    id: "blend", group: 1, name: "Crossfader-Blende",
    shape: { a: [[0, 1], [0.35, 1], [0.8, 0]], b: [[0.35, 0], [0.8, 1], [1, 1]] },
    short: "In vier Takten von links nach rechts gleiten",
    detail: "Der Mittelweg zwischen langem Übergang und hartem Schnitt. Beide Songs klingen nur kurz zusammen.",
    setup: [up("A"), up("B"), flat("A"), flat("B"), left],
    startBeat: 16, bRunning: true, endBeat: 54,
    caps: { xfade: "← →" },
    prompts: [slow(T, 48, "xfade", 0, 1, "Crossfader langsam nach rechts", "Mit dem neuen Block, über 4 Takte", "Folge der Marke, nicht stehen bleiben.")],
    judge: (run) => ({
      parts: [part(1, scoreSweep(run, { key: "xfade", from: T, to: 48, start: 0, end: 1, name: "Der Crossfader" }),
        "Zähl die Takte mit: nach jedem Takt ein Viertel des Weges.")],
      chart: { from: 24, to: 54, target: 48, lines: [{ name: "Crossfader (oben ist B)", value: (s) => s.xfade }], ideal: [[T, 0], [48, 1]] },
    }),
  },
  {
    id: "eq3", group: 1, name: "EQ in drei Stufen",
    shape: { a: [[0, 1], [0.25, 1], [0.25, 0.75], [0.5, 0.75], [0.5, 0.5], [0.75, 0.5], [0.75, 0]], b: [[0, 0.1], [0.25, 0.1], [0.25, 0.3], [0.5, 0.3], [0.5, 0.55], [0.75, 0.55], [0.75, 1], [1, 1]] },
    short: "Erst Höhen, dann Mitten, zuletzt der Bass",
    detail: "Du baust B Schicht für Schicht auf und A genauso ab. Sehr sauber, weil nie zwei gleiche Bereiche gegeneinander spielen.",
    setup: [up("A"), up("B"), open("high", "A"), open("mid", "A"), flat("A"), shut("high", "B"), shut("mid", "B"), cut("B"), centre],
    startBeat: 16, bRunning: true, endBeat: 78,
    prompts: [
      quick(T, "HI tauschen", { highA: 0, highB: 0.5 }, ON, "Beide Hände an die obersten EQ-Regler."),
      quick(48, "MID tauschen", { midA: 0, midB: 0.5 }, "4 Takte später", "Eine Reihe tiefer: beide Hände an MID."),
      quick(64, "LOW tauschen", { lowA: 0, lowB: 0.5 }, "Auf der Eins des nächsten Blocks", "Noch eine Reihe tiefer: beide Hände an LOW."),
    ],
    guided: {
      prompts: [
        ...handOver("high", T, BEFORE, ON),
        ...handOver("mid", 48, "3 Takte später", "1 Takt später"),
        ...handOver("low", 64, "3 Takte später", "Auf der Eins des nächsten Blocks"),
      ],
      judge(run) {
        return {
          parts: [...judgeHandOver(run, 0.3, "high", T), ...judgeHandOver(run, 0.3, "mid", 48), ...judgeHandOver(run, 0.4, "low", 64)],
          chart: EXERCISES.find((e) => e.id === "eq3").judge(run).chart,
        };
      },
    },
    judge: (run) => ({
      parts: [tradeBand(run, 0.3, "high", T), tradeBand(run, 0.3, "mid", 48), judgeSwap(run, 64, 50, 78, 0.4)],
      chart: { from: 24, to: 78, target: 64, lines: ["A", "B"].map((d) => ({ name: `Summe EQ ${d}`, value: (s) => (s[`high${d}`] + s[`mid${d}`] + s[`low${d}`]) / 1.5 })) },
    }),
  },
  {
    id: "filter", group: 2, name: "Filter und Schnitt",
    shape: { a: [[0, 1], [0.2, 1], [0.5, 0.25], [0.5, 0]], b: [[0.5, 0], [0.5, 1], [1, 1]] },
    short: "A mit dem Filter dünn drehen, dann umschalten",
    detail: "Der Filter nimmt A langsam den Bass weg. Das baut Spannung auf, bis B mit vollem Bass übernimmt.",
    setup: [up("A"), up("B"), flat("A"), flat("B"), left, filterOff],
    startBeat: 4, bRunning: true, endBeat: 44,
    prompts: [
      slow(16, T, "filterA", 0.5, 1, "Filter A langsam nach rechts", "4 Takte vor dem neuen Block", "Die andere Hand liegt schon am Crossfader."),
      quick(T, "Crossfader rüber", { xfade: 1 }, ON, "In einem Zug ganz nach rechts."),
    ],
    guided: {
      prompts: [
        slow(16, 28, "filterA", 0.5, 1, "Filter A langsam nach rechts", "4 Takte vor dem neuen Block, über 3 Takte", "Das ist der CFX-Regler. Folge der Marke."),
        quick(T, "Crossfader rüber", { xfade: 1 }, ON, "In einem Zug ganz nach rechts."),
      ],
      judge(run) {
        return {
          parts: [
            part(0.5, scoreSweep(run, { key: "filterA", from: 16, to: 28, start: 0.5, end: 1, name: "Der Filter" }), "Dreh den Filter über drei Takte, nicht am Anfang schon ganz auf."),
            cutToB(run, 0.5),
          ],
          chart: { ...EXERCISES.find((e) => e.id === "filter").judge(run).chart, ideal: [[16, 0], [28, 1]] },
        };
      },
    },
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
    id: "echo", group: 2, name: "Echo-Ausstieg", caps: { volA: "X" },
    shape: { a: [[0, 1], [0.5, 1], [0.5, 0.6], [0.58, 0], [0.62, 0], [0.62, 0.4], [0.7, 0], [0.74, 0], [0.74, 0.25], [0.82, 0]], b: [[0.5, 0], [0.5, 1], [1, 1]] },
    short: "A im Echo ausklingen lassen und B starten",
    detail: "Rettet dich immer: A verhallt im Echo, und B startet frisch. Das Tempo muss dafür kaum passen.",
    setup: [up("A"), up("B"), flat("A"), flat("B"), centre],
    startBeat: 8, targets: [T], bFrom: 32, endBeat: 46, startAction: "Fader A runter und Play B", startControls: ["volA", "playB"],
    prompts: [quick(24, "Beat FX einschalten", { fx: 1 }, "2 Takte vor dem neuen Block", "ON/OFF rechts am Mixer.")],
    startHint: "Eine Hand an den Fader von A, die andere auf Play von Deck B.", startTo: { volA: 0 },
    guided: {
      dropAt: 28, startAction: "Play auf Deck B", startControls: ["playB"], startHint: "Das Echo klingt noch, B startet frisch.", startTo: {},
      prompts: [
        quick(20, "Beat FX einschalten", { fx: 1 }, "3 Takte vor dem neuen Block", "ON/OFF rechts am Mixer."),
        quick(28, "Fader A runter", { volA: 0 }, BEFORE, "In einem Ruck. Das Echo klingt von allein weiter."),
      ],
    },
    dropAt: T,
    judge(run) {
      const view = window(run, 8, 46);
      const press = run.starts.get(T);
      const drop = scoreGesture(view, {
        done: (s) => s.volA < 0.05, begun: (s) => s.volA < 0.9,
        target: this.dropAt, bpm: clock.bpm, name: "Fader A", missing: "Der Fader von A war am Ende noch oben.",
      });
      const fxAt = run.log.find((e) => e.key === "fx" && e.value === 1)?.beat ?? null;
      const goneAt = settledFrom(view, (s) => s.volA < 0.05) ?? T;
      const fx = fxAt === null
        ? { points: 0, text: "Das Echo war nie an." }
        : fxAt > goneAt - 1
          ? { points: 30, text: "Das Echo kam zu spät, da war von A nichts mehr zu hören." }
          : fxAt < 15
            ? { points: 70, text: "Das Echo war zu früh an. Zwei bis drei Takte vorher reichen." }
            : { points: 100, text: "Das Echo war rechtzeitig an." };
      return {
        parts: [
          part(0.3, fx, "Schalt das Echo ein, wenn der Coach „Beat FX einschalten“ anzeigt."),
          part(0.35, drop, "Zieh den Fader von A in einem Ruck runter, genau auf der Eins."),
          part(0.35, press ?? { points: 0, text: "Deck B wurde nicht gestartet." }, "Leg den Finger früh auf Play und drück genau auf der Eins."),
        ],
        chart: { from: 8, to: 46, target: T, lines: [{ name: "Fader A", value: (s) => s.volA }, { name: "Echo", value: (s) => s.fx, dashed: true }] },
      };
    },
  },
  {
    id: "filterin", group: 2, name: "Filter-Einblende",
    shape: { a: [[0, 1], [0.75, 1], [0.75, 0.6], [1, 0.6]], b: [[0.15, 0.1], [0.75, 0.8], [0.75, 1], [1, 1]] },
    short: "B kommt dünn rein und wird immer voller",
    detail: "Der Filter von B steht ganz rechts, man hört nur das Zischeln. Drehst du ihn zur Mitte, wächst B langsam an.",
    setup: [up("A"), up("B"), flat("A"), flat("B"), centre, { key: "filterB", ok: (v) => v > 0.95, preset: 1, text: "Filter-Regler (CFX) B ganz nach rechts" }],
    startBeat: 24, bRunning: true, endBeat: 76,
    prompts: [
      slow(T, 64, "filterB", 1, 0.5, "Filter B langsam zur Mitte", "Mit dem neuen Block, über 8 Takte", "Die andere Hand liegt schon an LOW A."),
      quick(64, "LOW A raus", { lowA: 0 }, "Auf der Eins des nächsten Blocks", "LOW A ganz nach links."),
    ],
    guided: {
      prompts: [
        slow(T, 60, "filterB", 1, 0.5, "Filter B langsam zur Mitte", "Mit dem neuen Block, über 7 Takte", "Das ist der CFX-Regler. Folge der Marke."),
        quick(64, "LOW A raus", { lowA: 0 }, "Auf der Eins des nächsten Blocks", "LOW A ganz nach links."),
      ],
      judge(run) {
        const usual = EXERCISES.find((e) => e.id === "filterin").judge(run);
        return {
          parts: [
            part(0.6, scoreSweep(run, { key: "filterB", from: T, to: 60, start: 1, end: 0.5, name: "Der Filter" }), "Sieben Takte sind lang. Dreh pro Takt nur ein kleines Stück."),
            usual.parts[1],
          ],
          chart: { ...usual.chart, ideal: [[T, 1], [60, 0]] },
        };
      },
    },
    judge: (run) => ({
      parts: [
        part(0.6, scoreSweep(run, { key: "filterB", from: T, to: 64, start: 1, end: 0.5, name: "Der Filter" }),
          "Acht Takte sind lang. Dreh pro Takt nur ein kleines Stück."),
        hit(run, 0.4, { from: 48, to: 76, target: 64, done: (s) => s.lowA < 0.06, begun: (s) => s.lowA < 0.4,
          name: "Der Bass von A", missing: "Der Bass von A war am Ende noch offen.", tip: "Leg die linke Hand schon früh an LOW A und dreh auf der Eins zu." }),
      ],
      chart: { from: 24, to: 76, target: 64, ideal: [[T, 1], [64, 0]], lines: [
        { name: "Filter B", value: (s) => Math.max(0, s.filterB * 2 - 1) }, { name: "Bass A", value: (s) => bassLevel(s, "A") },
      ] },
    }),
  },
  {
    id: "tease", group: 2, name: "Teaser-Schnitt",
    shape: { a: [[0, 1], [0.45, 1], [0.45, 0], [0.55, 0], [0.55, 1], [0.65, 1], [0.65, 0]], b: [[0.45, 0], [0.45, 1], [0.55, 1], [0.55, 0], [0.65, 0], [0.65, 1], [1, 1]] },
    short: "B einen Takt lang zeigen, dann erst wechseln",
    detail: "Einen Takt lang ist B da, dann wieder weg. Alle merken, dass gleich etwas passiert, und dann kommt B richtig.",
    setup: [up("A"), up("B"), flat("A"), flat("B"), left],
    startBeat: 4, bRunning: true, endBeat: 44,
    prompts: [
      quick(24, "Crossfader rüber", { xfade: 1 }, "2 Takte vor dem neuen Block", "Ganz nach rechts, nur für einen Takt."),
      quick(28, "Crossfader zurück", { xfade: 0 }, "1 Takt später", "Wieder ganz nach links."),
      quick(T, "Crossfader rüber", { xfade: 1 }, ON, "Ganz nach rechts, und dort bleiben."),
    ],
    judge(run) {
      const right = { done: (s) => s.xfade > 0.9, begun: (s) => s.xfade > 0.1 };
      const back = { done: (s) => s.xfade < 0.1, begun: (s) => s.xfade < 0.9 };
      return {
        parts: [
          hit(run, 0.3, { ...right, from: 12, to: 26.5, target: 24, name: "Das Anteasern", missing: "B war nicht einen ganzen Takt lang da.", tip: "Zieh den Crossfader zwei Takte vor dem Block rüber und zähl bis vier." }),
          hit(run, 0.3, { ...back, from: 26, to: 30.5, target: 28, name: "Der Rückweg", missing: "Du warst nach einem Takt nicht zurück auf A.", tip: "Denk in Vierteln: vier Schläge B, vier Schläge A, dann der Schnitt." }),
          hit(run, 0.4, { ...right, from: 30, to: 44, target: T, name: "Der Schnitt", missing: "Am Ende muss der Crossfader ganz rechts bleiben.", tip: "Der letzte Zug zählt am meisten: genau auf die Eins." }),
        ],
        chart: { from: 8, to: 44, target: T, lines: [{ name: "Crossfader (oben ist B)", value: (s) => s.xfade }], ideal: [[8, 0], [24, 0], [24, 1], [28, 1], [28, 0], [32, 0], [32, 1], [44, 1]] },
      };
    },
  },
  {
    id: "final", group: 3, name: "Kompletter Übergang",
    shape: { a: [[0, 1], [0.45, 1], [0.45, 0.7], [0.65, 0.65], [0.88, 0.2], [0.88, 0]], b: [[0.1, 0], [0.45, 0.7], [0.45, 1], [1, 1]] },
    short: "Alles zusammen in 16 Takten",
    detail: "Starten, einblenden, Bass tauschen, A mit dem Filter dünn drehen und verschwinden lassen. Schaffst du das, kannst du ein Set spielen.",
    setup: [up("A"), down("B"), flat("A"), cut("B"), centre, filterOff],
    startBeat: 16, targets: [32, 64], endBeat: 80,
    caps: { volA: "X" },
    afterStart: (target) => ({
      endBeat: target + 2 * BLOCK + 8,
      prompts: [
        slow(target, target + BLOCK, "volB", 0, 1, "Fader B langsam hoch", "Direkt danach, über 8 Takte", "Danach gehen beide Hände an die LOW-Regler."),
        quick(target + BLOCK, "Bass tauschen", { lowA: 0, lowB: 0.5 }, "Auf der Eins des nächsten Blocks", "Linke Hand an LOW A, rechte Hand an LOW B."),
        slow(target + BLOCK + 16, target + 2 * BLOCK, "filterA", 0.5, 1, "Filter A langsam nach rechts", "4 Takte später, über 4 Takte", "Die andere Hand liegt schon an Fader A."),
        quick(target + 2 * BLOCK, "Fader A runter", { volA: 0 }, "Auf der Eins des Blocks danach", "In einem Ruck ganz runter."),
      ],
    }),
    guided: {
      afterStart: (target) => ({
        endBeat: target + 2 * BLOCK + 8,
        prompts: [
          slow(target + 4, target + 24, "volB", 0, 1, "Fader B langsam hoch", "1 Takt später, über 5 Takte", "Folge der Marke am Fader."),
          ...handOver("low", target + BLOCK, "1 Takt vor dem nächsten Block", "Auf der Eins des nächsten Blocks"),
          slow(target + BLOCK + 16, target + 2 * BLOCK - 4, "filterA", 0.5, 1, "Filter A langsam nach rechts", "4 Takte später, über 3 Takte", "Das ist der CFX-Regler. Folge der Marke."),
          quick(target + 2 * BLOCK, "Fader A runter", { volA: 0 }, "Auf der Eins des Blocks danach", "In einem Ruck ganz runter."),
        ],
      }),
      judge(run) {
        const [[start, press]] = run.starts;
        const swap = start + BLOCK;
        const out = swap + BLOCK;
        const usual = EXERCISES.find((e) => e.id === "final").judge(run);
        return {
          parts: [
            part(0.2, press, "Zähl vor dem Start laut mit und drück genau auf die Eins."),
            ...judgeHandOver(run, 0.35, "low", swap),
            part(0.2, scoreSweep(run, { key: "filterA", from: swap + 16, to: out - 4, start: 0.5, end: 1, name: "Der Filter" }), "Verteil den Filter auf drei volle Takte."),
            usual.parts.at(-1),
          ],
          chart: usual.chart,
        };
      },
    },
    judge(run) {
      const [[start, press]] = run.starts;
      const swap = start + BLOCK;
      const out = swap + BLOCK;
      return {
        parts: [
          part(0.2, press, "Zähl vor dem Start laut mit und drück genau auf die Eins."),
          judgeSwap(run, swap, start, out - 1, 0.35),
          part(0.2, scoreSweep(run, { key: "filterA", from: swap + 16, to: out, start: 0.5, end: 1, name: "Der Filter" }), "Verteil den Filter auf vier volle Takte."),
          hit(run, 0.25, { from: swap + 8, to: out + 8, target: out, done: (s) => s.volA < 0.05, begun: (s) => s.volA < 0.9,
            name: "Der Abgang von A", missing: "A lief am Ende noch.", tip: "Zieh den Fader von A mit dem letzten Block in einem Ruck runter." }),
        ],
        chart: { from: start, to: out + 8, target: swap, lines: bassLines },
      };
    },
  },
];

export const PASS = 80;

// The exercise as it is played on a level (1 to 3). Only level 1 is guided.
export const atLevel = (item, level) => (level === 1 && item.guided ? { ...item, ...item.guided } : item);

// Everything still to do. Starting deck B is a goal like any other.
export function goalsOf(item, prompts = item.prompts ?? [], starts = new Map()) {
  const open = item.targets && (item.repeats || !starts.size) ? item.targets.filter((t) => !starts.has(t)) : [];
  const start = (beat) => ({
    beat, when: ON, action: item.startAction ?? "Play auf Deck B", hint: item.startHint ?? "Finger auf Play von Deck B.",
    controls: item.startControls ?? ["playB"], to: item.startTo ?? {},
  });
  return [...prompts, ...open.map(start)].sort((a, b) => a.beat - b.beat);
}

// The whole plan from start to end, as if deck B was started at the first chance.
export function planOf(item) {
  const [first] = item.targets ?? [];
  const goals = goalsOf({ ...item, targets: item.repeats ? item.targets : item.targets && [first] });
  return [...goals, ...(item.afterStart?.(first).prompts ?? [])];
}

// The steps ahead as seen at `beat`. While deck B waits for its start, later
// chances to start it are left out and the steps after the start are included.
export function stepsAhead(item, prompts, starts, beat) {
  if (!item.targets || item.repeats || starts.size) return goalsOf(item, prompts, starts);
  const chance = item.targets.find((target) => beat < target + 2);
  if (chance === undefined) return prompts;
  return [...goalsOf({ ...item, targets: [chance] }, prompts), ...(item.afterStart?.(chance).prompts ?? [])];
}

// What to do at `beat`: `now` is being done, `next` comes after it.
export function cue(goals, beat) {
  const running = goals.filter((g) => g.beat <= beat && beat < (g.until ?? g.beat + 2));
  const now = running.findLast((g) => !g.until) ?? running.at(-1) ?? null;
  const coming = goals.filter((g) => g.beat > beat);
  return { now, next: coming[0] ?? null, later: coming[1] ?? null };
}

// Where a control should stand at `beat` while a goal is on.
export function ideal(goal, beat) {
  if (!goal.until) return goal.to;
  const [[key, end]] = Object.entries(goal.to);
  const share = Math.min(1, Math.max(0, (beat - goal.beat) / (goal.until - goal.beat)));
  return { [key]: goal.from + (end - goal.from) * share };
}

const CONTROL_NAMES = { vol: "Fader", low: "LOW", mid: "MID", high: "HI", filter: "CFX", play: "Play", xfade: "Crossfader", fx: "Beat FX" };

// Facts for the overview: which controls an exercise trains.
export const facts = (item) => ({
  controls: [...new Set(planOf(item).flatMap((goal) => goal.controls)
    .map((key) => CONTROL_NAMES[key] ?? CONTROL_NAMES[key.slice(0, -1)]))],
});
