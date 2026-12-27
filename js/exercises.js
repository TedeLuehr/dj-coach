// Every exercise: what to do, the mixer position to start from, the live
// prompts and how a finished run is judged. All timing is in deck A beats.
import { BLOCK, bassLevel, ramp, scoreFades, scoreGesture, scoreSwap, scoreSweep, segments, settledFrom } from "./scoring.js";
import { clock } from "./tracks.js";
import { faderFor, pitch } from "./transport.js";

const up = (d) => ({ key: `vol${d}`, ok: (v) => v > 0.85, preset: 1, text: `Lautstärke-Fader ${d} ganz hoch` });
const down = (d) => ({ key: `vol${d}`, ok: (v) => v < 0.04, preset: 0, text: `Lautstärke-Fader ${d} ganz runter` });
const flat = (d) => ({ key: `low${d}`, ok: (v) => v > 0.42 && v < 0.6, preset: 0.5, text: `LOW-Regler ${d} in die Mitte` });
const cut = (d) => ({ key: `low${d}`, ok: (v) => v < 0.06, preset: 0, text: `LOW-Regler ${d} ganz nach links` });
const centre = { key: "xfade", ok: (v) => v > 0.35 && v < 0.65, preset: 0.5, text: "Crossfader in die Mitte" };
const left = { key: "xfade", ok: (v) => v < 0.04, preset: 0, text: "Crossfader ganz nach links" };
const filterOff = { key: "filterA", ok: (v) => v > 0.44 && v < 0.56, preset: 0.5, text: "Filter-Regler (CFX) A in die Mitte" };

const tempoCentre = (d) => ({ key: `tempo${d}`, ok: (v) => v > 0.47 && v < 0.53, preset: 0.5, text: `Tempo-Regler ${d} in die Mitte` });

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
// Buttons: the same kind of goal, but the button and the state it changes differ.
const push = (beat, button, action, to, when, hint) => ({ ...quick(beat, action, to, when, hint), controls: [button] });
const LOOP_KEY = "Am FLX4 die Taste 4 BEAT/EXIT über dem Jogwheel.";
const loopOn = (beat, when, hint = LOOP_KEY) => push(beat, "loopA", "Loop einschalten", { loopA: 4 }, when, hint);
const loopOff = (beat, when, hint = "Noch mal 4 BEAT/EXIT, dann läuft der Song weiter.") => push(beat, "loopA", "Loop ausschalten", { loopA: 0 }, when, hint);
const pad = (beat, number, action, to, when, hint) => push(beat, `pad${number}A`, action, to, when, hint);

const judgeLoop = (run, weight, length, target, name, tip) => hit(run, weight, {
  from: target - 7, to: target + 7, target, done: (s) => s.loopA === length, begun: (s) => s.loopA === length,
  name, missing: `${name} fehlte.`, tip,
});
const judgePad = (run, weight, key, value, target, name) => hit(run, weight, {
  from: target - 14, to: target + 14, target, done: (s) => s[key] === value, begun: (s) => s[key] === value,
  name, missing: `${name} fehlte.`, tip: "Leg den Finger früh auf das Pad und drück genau auf der Eins.",
});
const loopLine = { name: "Länge des Loops", value: (s) => s.loopA / 4 };

// Tempo. `ratio` is how fast deck B runs with its fader in the middle, compared
// to deck A; `kicks` are [beat, offset] pairs at which B gets out of step.
const percent = (x) => Math.abs(x * 100).toFixed(1).replace(".", ",");
const tempoError = (ratio, state) => ratio * pitch(state.tempoB) - 1;
const tempoHint = (ratio) => (state) => {
  const error = tempoError(ratio, state);
  if (Math.abs(error) < 0.0015) return "Passt. Lass den Regler genau so stehen.";
  return error < 0 ? `B ist ${percent(error)} % zu langsam. Regler zu dir ziehen.` : `B ist ${percent(error)} % zu schnell. Regler von dir wegschieben.`;
};
const phaseHint = (state) => {
  if (Math.abs(state.phaseB) < 0.035) return "Passt. Hände weg vom Jogwheel.";
  return state.phaseB < 0 ? "B hinkt hinterher. Schieb das Jogwheel am Rand nach vorn." : "B ist voraus. Brems das Jogwheel am Rand.";
};
const matchTempo = (from, until, ratio) => ({
  ...slow(from, until, "tempoB", 0.5, faderFor(1 / ratio), "Tempo B angleichen", "Sobald B läuft, über mehrere Takte", "Schieb den Tempo-Regler von B, bis beide gleich schnell laufen."),
  live: tempoHint(ratio),
});
const pushBeats = ([beat, offset], until, when) => ({
  ...slow(beat, until, "phaseB", offset, 0, "B auf den Beat schieben", when, "Jogwheel B am Rand anschieben oder bremsen."),
  controls: ["jogB"], live: phaseHint,
});

// Average of `measure` over a window, weighted by time.
const average = (initial, log, from, to, measure) => segments(initial, log, from, to)
  .reduce((sum, p) => sum + measure(p.state) * (p.to - p.from), 0) / (to - from);

function judgeTempo(run, weight, ratio, from, to) {
  const error = average(run.initial, run.log, from, to, (s) => Math.abs(tempoError(ratio, s)));
  const points = ramp(error, 0.002, 0.015);
  return part(weight, { points, text: points === 100 ? "Das Tempo von B stimmt."
    : `B lief am Ende noch ${percent(error)} % ${average(run.initial, run.log, from, to, (s) => tempoError(ratio, s)) > 0 ? "zu schnell" : "zu langsam"}.` },
  "Wird der Versatz mit jedem Takt größer, stimmt das Tempo noch nicht. Schieb in kleinen Schritten nach.");
}

function judgePhase(run, weight, [kick, offset], from, to, name) {
  const log = run.log.filter((e) => e.key === "phaseB" && e.beat >= kick);
  const beats = average({ phaseB: offset }, log, from, to, (s) => Math.abs(s.phaseB));
  const ms = Math.round((beats * 60000) / clock.bpm);
  return part(weight, { points: ramp(ms, 20, 80), text: ms <= 20 ? `${name}: Die Beats liegen genau aufeinander.` : `${name}: Die Beats lagen am Ende noch ${ms} ms auseinander.` },
    "Klingt die Kick doppelt, bist du daneben. Gib kleine Stupser und hör nach jedem hin.");
}
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const RATIOS = [0.962, 0.968, 0.976, 1.024, 1.031, 1.037];

const matching = (ratio) => ({ ratio, prompts: [matchTempo(12, 44, ratio)] });
const nudging = (kicks) => ({
  kicks,
  prompts: [
    pushBeats(kicks[0], 28, "Sobald B aus dem Takt gerät"),
    pushBeats(kicks[1], 60, "Mit dem nächsten Block"),
    pushBeats(kicks[2], 92, "Mit dem Block danach"),
  ],
});
const byHand = (ratio, offset) => ({
  ratio, kicks: [[44, offset]],
  prompts: [
    matchTempo(12, 40, ratio),
    pushBeats([44, offset], 62, "1 Takt später, über 4 Takte"),
    ...handOver("low", 72, "2 Takte später", "1 Takt später"),
  ],
});

const BEFORE = "1 Takt vor dem neuen Block";
const ON = "Auf der Eins des neuen Blocks";

export const LEVELS = [
  { name: "Geführt", text: "Mit Countdown, Ansagen und Marken am Mischpult." },
  { name: "Weniger Hilfe", text: "Der Coach sagt nur noch, was dran ist. Den Moment zählst du selbst." },
  { name: "Ohne Hilfe", text: "Keine Ansagen, keine Zahlen, keine Marken. Du hörst selbst, wann es losgeht." },
];

export const GROUPS = ["Grundlagen", "Übergänge", "Effekte und Tricks", "Cue-Punkte", "Loops", "Tempo", "Abschluss"];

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
    id: "cueset", group: 3, name: "Hot Cues setzen",
    shape: { a: [[0, 0.5], [0.3, 0.5], [0.3, 0.75], [0.6, 0.75], [0.6, 1], [0.85, 1], [0.85, 0.6], [1, 0.6]], b: [[0, 0], [1, 0]] },
    short: "Drei wichtige Stellen auf Pads speichern",
    detail: "Nur Deck A, Pad-Modus HOT CUE. Bei jedem neuen Block speicherst du die Stelle auf einem leeren Pad. Danach findest du sie immer mit einem Druck.",
    setup: [up("A"), flat("A"), left],
    startBeat: 16, endBeat: 106, pads: "set",
    prompts: [
      pad(32, 1, "Pad 1 drücken", { cue1A: 1 }, ON, "Damit speicherst du den Einstieg."),
      pad(64, 2, "Pad 2 drücken", { cue2A: 1 }, "Auf der Eins des nächsten Blocks", "Hier wird der Song am stärksten."),
      pad(96, 3, "Pad 3 drücken", { cue3A: 1 }, "Auf der Eins des Blocks danach", "Hier wird es wieder ruhiger, gut zum Aussteigen."),
    ],
    judge: (run) => ({
      parts: [
        judgePad(run, 0.34, "cue1A", 1, 32, "Cue 1"),
        judgePad(run, 0.33, "cue2A", 1, 64, "Cue 2"),
        judgePad(run, 0.33, "cue3A", 1, 96, "Cue 3"),
      ],
      chart: { from: 16, to: 106, target: 64, lines: [{ name: "Gespeicherte Cues", value: (s) => (s.cue1A + s.cue2A + s.cue3A) / 3 }],
        ideal: [[16, 0], [32, 0], [32, 1 / 3], [64, 1 / 3], [64, 2 / 3], [96, 2 / 3], [96, 1], [106, 1]] },
    }),
  },
  {
    id: "cuejump", group: 3, name: "Mit Hot Cues springen",
    shape: { a: [[0, 0.5], [0.2, 0.5], [0.2, 1], [0.5, 1], [0.5, 0.3], [0.8, 0.3], [0.8, 1], [1, 1]], b: [[0, 0], [1, 0]] },
    short: "Im Song vor und zurück, ohne aus dem Takt zu kommen",
    detail: "Auf Deck A sind schon zwei Hot Cues gesetzt: Pad 2 ist der stärkste Teil, Pad 3 ein ruhiger. Springst du auf der Eins, klingt es, als wäre der Song so gebaut.",
    setup: [up("A"), flat("A"), left],
    startBeat: 16, endBeat: 106, pads: "jump", cues: { A: { 2: 64, 3: 128 } },
    prompts: [
      pad(32, 2, "Pad 2: zum starken Teil", { jumpA: 2 }, ON, "Pad 2 auf Deck A, genau auf der Eins."),
      pad(64, 3, "Pad 3: zum ruhigen Teil", { jumpA: 3 }, "Auf der Eins des nächsten Blocks", "Pad 3 auf Deck A."),
      pad(96, 2, "Pad 2: wieder zum starken Teil", { jumpA: 2 }, "Auf der Eins des Blocks danach", "Noch einmal Pad 2."),
    ],
    judge: (run) => ({
      parts: [
        judgePad(run, 0.34, "jumpA", 2, 32, "Der erste Sprung"),
        judgePad(run, 0.33, "jumpA", 3, 64, "Der zweite Sprung"),
        judgePad(run, 0.33, "jumpA", 2, 96, "Der dritte Sprung"),
      ],
    }),
  },
  {
    id: "cuestart", group: 3, name: "Vom Hot Cue starten",
    shape: { a: [[0, 1], [0.4, 1], [0.4, 0.5], [0.6, 0.5], [0.85, 0]], b: [[0.5, 0], [0.5, 1], [1, 1]] },
    short: "B direkt mit dem starken Teil einsteigen lassen",
    detail: "B hat ein langes Intro, das du heute nicht brauchst. Auf Pad 2 liegt die Stelle, an der der Bass kommt. Von dort startest du B.",
    setup: [up("A"), up("B"), flat("A"), flat("B"), centre],
    startBeat: 8, targets: [T], bFrom: 32, endBeat: 56, cues: { B: { 2: 32 } },
    startAction: "Pad 2 auf Deck B", startControls: ["pad2B"], startHint: "B springt zum Hot Cue und läuft sofort los.",
    prompts: [
      quick(28, "LOW A raus", { lowA: 0 }, BEFORE, "Mach Platz für den Bass von B: LOW A ganz nach links."),
      slow(36, 52, "volA", 1, 0, "Fader A langsam runter", "1 Takt später, über 4 Takte", "Folge der Marke am Fader."),
    ],
    judge(run) {
      return {
        parts: [
          hit(run, 0.3, { from: 12, to: 34, target: 28, done: (s) => s.lowA < 0.06, begun: (s) => s.lowA < 0.4,
            name: "LOW A", missing: "Der Bass von A war beim Start von B noch offen.", tip: "Nimm A den Bass einen Takt vor dem Start weg." }),
          part(0.4, run.starts.get(T) ?? { points: 0, text: "Deck B wurde nicht gestartet." }, "Leg den Finger früh auf Pad 2 und drück genau auf der Eins."),
          part(0.3, scoreSweep(run, { key: "volA", from: 36, to: 52, start: 1, end: 0, name: "Fader A" }), "Vier Takte lang ein kleines Stück nach dem anderen."),
        ],
        chart: { from: 8, to: 56, target: T, lines: [bassLines[0], { name: "Fader A", value: (s) => s.volA, dashed: true }] },
      };
    },
  },
  {
    id: "cueout", group: 3, name: "Abkürzung ins Outro",
    shape: { a: [[0, 1], [0.25, 1], [0.25, 0.5], [0.7, 0.45], [0.95, 0]], b: [[0.5, 0], [0.7, 0.8], [1, 1]] },
    short: "Zum Ende von A springen und dort mischen",
    detail: "Der Song zieht sich und du willst weiter. Pad 4 bringt A zum Outro. Dort laufen fast nur Drums, und B passt gut dazu.",
    setup: [up("A"), down("B"), flat("A"), flat("B"), centre],
    startBeat: 16, targets: [64], startWhen: "Auf der Eins des nächsten Blocks", bIntro: true, endBeat: 100, pads: "jump", cues: { A: { 4: 128 } },
    prompts: [
      pad(32, 4, "Pad 4: ins Outro springen", { jumpA: 4 }, ON, "Pad 4 auf Deck A, genau auf der Eins."),
      slow(68, 80, "volB", 0, 1, "Fader B langsam hoch", "1 Takt später, über 3 Takte", "Folge der Marke am Fader."),
      slow(84, 94, "volA", 1, 0, "Fader A langsam runter", "1 Takt später, bis A zu Ende ist", "Folge der Marke am Fader."),
    ],
    judge: (run) => ({
      parts: [
        judgePad(run, 0.3, "jumpA", 4, 32, "Der Sprung ins Outro"),
        part(0.3, run.starts.get(64) ?? { points: 0, text: "Deck B wurde nicht gestartet." }, "Zähl nach dem Sprung acht Takte und starte B auf der Eins."),
        part(0.2, scoreSweep(run, { key: "volB", from: 68, to: 80, start: 0, end: 1, name: "Fader B" }), "Fang mit B an, sobald es läuft."),
        part(0.2, scoreSweep(run, { key: "volA", from: 84, to: 94, start: 1, end: 0, name: "Fader A" }), "A muss weg sein, bevor der Song zu Ende ist."),
      ],
      chart: { from: 16, to: 100, target: 64, lines: [{ name: "Fader A", value: (s) => s.volA }, { name: "Fader B", value: (s) => s.volB }],
        ideal: [[16, 0], [68, 0], [80, 1], [100, 1]] },
    }),
  },
  {
    id: "loopset", group: 4, name: "Loop an und aus",
    shape: { a: [[0, 1], [0.25, 1], [0.25, 0.7], [0.75, 0.7], [0.75, 1], [1, 1]], b: [[0, 0], [1, 0]] },
    short: "Einen Takt festhalten und wieder loslassen",
    detail: "Nur Deck A. Ein Loop wiederholt vier Schläge, bis du ihn ausschaltest. Halt ihn 8 Takte lang, dann stimmen danach auch die Blöcke wieder.",
    setup: [up("A"), flat("A"), left],
    startBeat: 16, endBeat: 76,
    prompts: [loopOn(T, ON), loopOff(64, "Genau 8 Takte später")],
    judge: (run) => ({
      parts: [
        judgeLoop(run, 0.5, 4, T, "Der Loop-Start", "Drück genau auf der Eins. Startet der Loop daneben, holpert jede Wiederholung."),
        judgeLoop(run, 0.5, 0, 64, "Der Ausstieg", "Zähl im Loop weiter: Jede Wiederholung ist ein Takt, nach acht drückst du."),
      ],
      chart: { from: 16, to: 76, target: 64, lines: [loopLine] },
    }),
  },
  {
    id: "looproll", group: 4, name: "Loop halbieren",
    shape: { a: [[0, 1], [0.2, 1], [0.2, 0.6], [0.45, 0.6], [0.45, 0.7], [0.65, 0.7], [0.65, 0.85], [0.8, 0.85], [0.8, 1], [1, 1]], b: [[0, 0], [1, 0]] },
    short: "Mit immer kürzeren Loops Spannung aufbauen",
    detail: "Nur Deck A. Aus vier Schlägen werden zwei, dann einer. Es wird immer hektischer, und auf der Eins lässt du los.",
    setup: [up("A"), flat("A"), left],
    startBeat: 20, endBeat: 76,
    prompts: [
      loopOn(T, ON),
      push(48, "halfA", "Loop halbieren", { loopA: 2 }, "4 Takte später", "Das ist CUE/LOOP CALL, die linke der beiden Tasten."),
      push(56, "halfA", "Noch mal halbieren", { loopA: 1 }, "2 Takte später", "Dieselbe Taste noch einmal."),
      loopOff(64, "Auf der Eins des nächsten Blocks", "4 BEAT/EXIT, genau auf der Eins."),
    ],
    judge: (run) => ({
      parts: [
        judgeLoop(run, 0.25, 4, T, "Der Loop-Start", "Der Loop muss genau auf der Eins beginnen."),
        judgeLoop(run, 0.2, 2, 48, "Das erste Halbieren", "Halbier nach vier Takten, also zur Hälfte des Blocks."),
        judgeLoop(run, 0.2, 1, 56, "Das zweite Halbieren", "Zwei Takte vor dem neuen Block halbierst du noch einmal."),
        judgeLoop(run, 0.35, 0, 64, "Das Loslassen", "Das Loslassen zählt am meisten: genau auf die Eins."),
      ],
      chart: { from: 20, to: 76, target: 64, lines: [loopLine], ideal: [[20, 0], [32, 0], [32, 1], [48, 1], [48, 0.5], [56, 0.5], [56, 0.25], [64, 0.25], [64, 0], [76, 0]] },
    }),
  },
  {
    id: "loopmix", group: 4, name: "Loop-Übergang",
    shape: { a: [[0, 1], [0.2, 1], [0.2, 0.7], [0.65, 0.7], [0.65, 0.45], [0.95, 0]], b: [[0.4, 0], [0.4, 0.5], [0.65, 0.5], [0.65, 1], [1, 1]] },
    short: "A im Loop festhalten, bis B übernommen hat",
    detail: "Song A ist fast zu Ende und B läuft noch nicht. Der Loop hält A fest. So hast du alle Zeit der Welt für den Übergang.",
    setup: [up("A"), up("B"), flat("A"), cut("B"), centre],
    startBeat: 16, targets: [64], startWhen: "Auf der Eins des nächsten Blocks", bIntro: true, endBeat: 122,
    prompts: [
      loopOn(T, ON),
      quick(96, "Bass tauschen", { lowA: 0, lowB: 0.5 }, "Auf der Eins des Blocks danach", "Linke Hand an LOW A, rechte Hand an LOW B."),
      slow(100, 116, "volA", 1, 0, "Fader A langsam runter", "1 Takt später, über 4 Takte", "A läuft weiter im Loop, bis der Fader unten ist."),
    ],
    guided: {
      prompts: [
        loopOn(T, ON),
        ...handOver("low", 96, "7 Takte später", "Auf der Eins des Blocks danach"),
        slow(100, 116, "volA", 1, 0, "Fader A langsam runter", "1 Takt später, über 4 Takte", "A läuft weiter im Loop, bis der Fader unten ist."),
      ],
      judge(run) {
        const usual = EXERCISES.find((e) => e.id === "loopmix").judge(run);
        const [loop, start, , fade] = usual.parts;
        return { ...usual, parts: [loop, start, ...judgeHandOver(run, 0.3, "low", 96), fade] };
      },
    },
    judge: (run) => ({
      parts: [
        judgeLoop(run, 0.25, 4, T, "Der Loop-Start", "Setz den Loop auf der Eins, sonst holpert er bis zum Schluss."),
        part(0.25, run.starts.get(64) ?? { points: 0, text: "Deck B wurde nicht gestartet." }, "Zähl im Loop acht Takte mit und starte B auf der Eins."),
        judgeSwap(run, 96, 70, 122, 0.3),
        part(0.2, scoreSweep(run, { key: "volA", from: 100, to: 116, start: 1, end: 0, name: "Fader A" }), "Lass dir beim Ausblenden vier Takte Zeit."),
      ],
      chart: { from: 60, to: 122, target: 96, lines: bassLines },
    }),
  },
  {
    id: "loophold", group: 4, name: "Den Drop festhalten",
    shape: { a: [[0, 1], [0.6, 1], [0.6, 0]], b: [[0, 0.35], [0.6, 0.35], [0.6, 1], [1, 1]] },
    short: "B wartet im Loop, bis du es loslässt",
    detail: "B hängt im letzten Takt vor seinem starken Teil fest. Schaltest du den Loop im letzten Takt des Blocks aus, kommt der Bass von B genau auf der Eins.",
    setup: [up("A"), up("B"), flat("A"), flat("B"), centre],
    startBeat: 8, bRunning: true, bLoop: { start: 28, length: 4 }, initial: { loopB: 4 }, endBeat: 48,
    prompts: [
      push(28, "loopB", "Loop B ausschalten", { loopB: 0 }, BEFORE, "4 BEAT/EXIT auf Deck B. Der Takt läuft noch zu Ende."),
      quick(T, "Fader A runter", { volA: 0 }, ON, "In einem Ruck, B übernimmt."),
    ],
    judge(run) {
      const out = run.log.find((e) => e.key === "loopB" && e.value === 0)?.beat ?? null;
      const drop = out === null ? null : 4 * Math.floor(Math.round(out) / 4) + 4; // the bar still plays to its end
      const release = drop === null ? { points: 0, text: "Der Loop von B lief bis zum Ende weiter." }
        : drop === T ? { points: 100, text: "Der Bass von B kam genau auf dem neuen Block." }
          : { points: ramp(Math.abs(drop - T), 0, 12), text: `Der Bass von B kam ${Math.abs(drop - T) / 4} ${Math.abs(drop - T) === 4 ? "Takt" : "Takte"} zu ${drop < T ? "früh" : "spät"}.` };
      return {
        parts: [
          part(0.6, release, "Drück im letzten Takt des Blocks, also sobald die gelben Zahlen kommen."),
          hit(run, 0.4, { from: 8, to: 48, target: T, done: (s) => s.volA < 0.05, begun: (s) => s.volA < 0.9,
            name: "Fader A", missing: "Der Fader von A war am Ende noch oben.", tip: "Zieh A in einem Ruck runter, sobald der Bass von B kommt." }),
        ],
        chart: { from: 8, to: 48, target: T, lines: [{ name: "Fader A", value: (s) => s.volA }, { name: "Loop B", value: (s) => s.loopB / 4 }] },
      };
    },
  },
  {
    id: "tempoup", group: 5, name: "Tempo langsam anziehen",
    shape: { a: [[0, 0.55], [0.2, 0.55], [0.8, 1], [1, 1]], b: [[0, 0], [1, 0]] },
    short: "Über 8 Takte schneller werden, ohne dass es auffällt",
    detail: "Nur Deck A. Ziehst du das Tempo langsam an, steigt die Energie, und keiner merkt, warum. Mit einem Ruck hört es jeder.",
    setup: [up("A"), flat("A"), left, tempoCentre("A")],
    startBeat: 24, endBeat: 70, exact: true,
    prompts: [slow(T, 64, "tempoA", 0.5, 0.8, "Tempo-Regler A langsam zu dir", "Mit dem neuen Block, über 8 Takte", "Ungefähr ein Drittel des Weges bis zum Anschlag. Zu dir heißt schneller.")],
    judge: (run) => ({
      parts: [part(1, scoreSweep(run, { key: "tempoA", from: T, to: 64, start: 0.5, end: 0.8, name: "Das Tempo" }),
        "Schieb in winzigen Schritten, jeden Takt ein bisschen, und hör vor dem Anschlag auf.")],
      chart: { from: 24, to: 70, target: 64, lines: [{ name: "Tempo A", value: (s) => (s.tempoA - 0.4) * 2 }], ideal: [[24, 0.2], [32, 0.2], [64, 0.8], [70, 0.8]] },
    }),
  },
  {
    id: "tempomatch", group: 5, name: "Tempo angleichen",
    shape: { a: [[0, 0.8], [1, 0.8]], b: [[0, 0.4], [0.15, 0.4], [0.7, 0.8], [1, 0.8]] },
    short: "Zwei verschieden schnelle Songs auf ein Tempo bringen",
    detail: "B läuft jedes Mal anders, mal zu schnell, mal zu langsam. Der Coach setzt B alle vier Takte neu auf den Beat. Läuft es danach wieder auseinander, stimmt das Tempo noch nicht.",
    setup: [up("A"), up("B"), flat("A"), cut("B"), centre, tempoCentre("B")],
    startBeat: 8, bRunning: true, endBeat: 64, exact: true, resync: [16, 56],
    ...matching(0.968), vary: () => matching(pick(RATIOS)),
    judge(run) {
      const found = settledFrom(window(run, 8, 62), (s) => Math.abs(tempoError(this.ratio, s)) < 0.005);
      return {
        parts: [
          judgeTempo(run, 0.75, this.ratio, 54, 62),
          part(0.25, found === null ? { points: 0, text: "Du warst am Ende noch nicht nah genug dran." }
            : { points: ramp(found - 46, 0, 14), text: found <= 46 ? "Du hast es schnell gefunden." : "Du hast lange gesucht." },
          "Schieb erst grob in die richtige Richtung, dann fein nach."),
        ],
        chart: { from: 8, to: 62, target: T, ideal: [[8, 0.5], [62, 0.5]],
          lines: [{ name: "Tempo B (Mitte heißt gleich schnell)", value: (s) => Math.max(0, 0.5 + tempoError(this.ratio, s) * 10) }] },
      };
    },
  },
  {
    id: "nudge", group: 5, name: "Mit dem Jogwheel nachschieben",
    shape: { a: [[0, 0.8], [1, 0.8]], b: [[0, 0.8], [0.1, 0.8], [0.1, 0.45], [0.3, 0.8], [0.4, 0.8], [0.4, 0.45], [0.6, 0.8], [0.7, 0.8], [0.7, 0.45], [0.9, 0.8], [1, 0.8]] },
    short: "Versetzte Beats wieder aufeinander legen",
    detail: "Beide Songs sind gleich schnell, aber B gerät dreimal aus dem Takt. Du hörst dann zwei Kicks kurz hintereinander. Schieb B am Rand des Jogwheels wieder auf den Beat.",
    setup: [up("A"), up("B"), flat("A"), cut("B"), centre],
    startBeat: 0, bRunning: true, endBeat: 104, exact: true, tracksPhase: true,
    ...nudging([[8, -0.3], [40, 0.25], [72, -0.2]]),
    vary: () => nudging([8, 40, 72].map((beat) => [beat, pick([-1, 1]) * (0.18 + 0.02 * pick([0, 1, 2, 3, 4, 5, 6, 7]))])),
    judge(run) {
      return {
        parts: this.kicks.map((kick, i) => judgePhase(run, [0.34, 0.33, 0.33][i], kick, kick[0] + 22, kick[0] + 31, `Versuch ${i + 1}`)),
        chart: { from: 0, to: 104, target: 64, lines: [{ name: "Versatz von B (Mitte heißt genau auf dem Beat)", value: (s) => Math.max(0, 0.5 + s.phaseB) }], ideal: [[0, 0.5], [104, 0.5]] },
      };
    },
  },
  {
    id: "beatmatch", group: 5, name: "Beatmatching von Hand",
    shape: { a: [[0, 0.8], [0.85, 0.8], [0.85, 0.4], [1, 0.4]], b: [[0, 0.3], [0.15, 0.3], [0.45, 0.6], [0.5, 0.45], [0.7, 0.6], [0.85, 0.6], [0.85, 1], [1, 1]] },
    short: "Tempo, Versatz und Bass-Tausch, alles ohne Sync",
    detail: "So haben DJs früher jeden Übergang gemacht: erst das Tempo angleichen, dann die Beats aufeinander schieben, dann mischen. Kannst du das, rettet es dich immer, wenn Sync danebenliegt.",
    setup: [up("A"), up("B"), flat("A"), cut("B"), centre, tempoCentre("B")],
    startBeat: 8, bRunning: true, endBeat: 84, exact: true, resync: [16, 40], tracksPhase: true,
    ...byHand(0.968, -0.25), vary: () => byHand(pick(RATIOS), pick([-0.3, -0.25, -0.2, 0.2, 0.25, 0.3])),
    judge(run) {
      const lows = judgeHandOver(run, 0.3, "low", 72);
      return {
        parts: [judgeTempo(run, 0.35, this.ratio, 58, 68), judgePhase(run, 0.35, this.kicks[0], 63, 68, "Versatz"), ...lows],
        chart: { from: 8, to: 84, target: 64, lines: [
          { name: "Tempo B (Mitte heißt gleich schnell)", value: (s) => Math.max(0, 0.5 + tempoError(this.ratio, s) * 10) },
          { name: "Versatz von B", value: (s) => Math.max(0, 0.5 + s.phaseB), dashed: true }], ideal: [[8, 0.5], [84, 0.5]] },
      };
    },
  },
  {
    id: "final", group: 6, name: "Kompletter Übergang",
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

// The exercise as it is played: one move after the other, or `together` with
// both hands at once as in a club. Only some exercises know the difference.
export const asPlayed = (item, together) => (!together && item.guided ? { ...item, ...item.guided } : item);

const BUTTON = /^(play|pad|loop|half|fx)/;
// How a step feels in the hands: a word for the badge.
export function paceOf(goal) {
  if (goal.live) return "Nach Gehör";
  if (goal.until) return "Langsam";
  if (goal.controls.every((key) => BUTTON.test(key))) return "Drücken";
  return goal.controls.length > 1 ? "Beide Hände, schnell" : "Schnell";
}

// Everything still to do. Starting deck B is a goal like any other.
export function goalsOf(item, prompts = item.prompts ?? [], starts = new Map()) {
  const open = item.targets && (item.repeats || !starts.size) ? item.targets.filter((t) => !starts.has(t)) : [];
  const start = (beat) => ({
    beat, when: item.startWhen ?? ON, action: item.startAction ?? "Play auf Deck B", hint: item.startHint ?? "Finger auf Play von Deck B.",
    controls: item.startControls ?? ["playB"], to: item.startTo ?? {}, start: true,
  });
  return [...prompts, ...open.map(start)].sort((a, b) => a.beat - b.beat);
}

// The whole plan from start to end, with deck B started at `first`.
export function planOf(item, first = item.targets?.[0]) {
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

const CONTROL_NAMES = {
  loop: "Loop", half: "Loop", pad: "Pads", tempo: "Tempo", jog: "Jogwheel",
  vol: "Fader", low: "LOW", mid: "MID", high: "HI", filter: "CFX", play: "Play", xfade: "Crossfader", fx: "Beat FX" };

// Facts for the overview: which controls an exercise trains.
export const facts = (item) => ({
  controls: [...new Set(planOf(item).flatMap((goal) => goal.controls)
    .map((key) => CONTROL_NAMES[key] ?? CONTROL_NAMES[key.replace(/\d?[AB]$/, "")]))],
});
