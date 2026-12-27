// Pure scoring logic. All positions are beats on deck A's timeline.

export const BLOCK = 32; // 8 bars of 4 beats

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

// 100 points up to `perfect`, falling linearly to 0 at `worst`.
export function ramp(value, perfect, worst) {
  return Math.round(100 * clamp((worst - value) / (worst - perfect), 0, 1));
}

export const nearest = (beat, targets) =>
  targets.reduce((a, b) => (Math.abs(b - beat) < Math.abs(a - beat) ? b : a));

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const decimal = (x) => x.toFixed(1).replace(".", ",");

export function describeOffset(offsetBeats, bpm) {
  const side = offsetBeats > 0 ? "zu spät" : "zu früh";
  const size = Math.abs(offsetBeats);
  if (size < 0.75) return `${Math.round((size * 60000) / bpm)} ms ${side}`;
  return `${plural(Math.round(size), "Schlag", "Schläge")} ${side}`;
}

export function scoreStart(beat, target, bpm) {
  const offset = beat - target;
  const ms = (Math.abs(offset) * 60000) / bpm;
  const points = ramp(ms, 60, 1000);
  const text =
    ms <= 60 ? "Deck B kam genau auf die Eins." : `Deck B kam ${describeOffset(offset, bpm)}.`;
  return { offset, points, text };
}

// Replays the control log and returns piecewise-constant segments.
export function segments(initial, log, from, to) {
  const state = { ...initial };
  const result = [];
  let start = from;
  for (const entry of [...log].sort((a, b) => a.beat - b.beat)) {
    if (entry.beat >= to) break;
    if (entry.beat > start) {
      result.push({ from: start, to: entry.beat, state: { ...state } });
      start = entry.beat;
    }
    state[entry.key] = entry.value;
  }
  result.push({ from: start, to, state: { ...state } });
  return result;
}

// Audible bass of a deck, 0..1: LOW knob (centre = full) times channel fader.
export const bassLevel = (state, deck) =>
  Math.min(1, state[`low${deck}`] / 0.5) * state[`vol${deck}`];

export function scoreSwap({ initial, log, target, from, to, bpm }) {
  const parts = segments(initial, log, from, to);
  const open = (part, deck) => bassLevel(part.state, deck) > 0.5;
  let overlap = 0;
  let gap = 0;
  let closedA = from; // when A's bass went away for good
  let openedB = from; // when B's bass came in for good
  for (const part of parts) {
    const a = open(part, "A");
    const b = open(part, "B");
    if (a && b) overlap += part.to - part.from;
    if (!a && !b) gap += part.to - part.from;
    if (a) closedA = part.to;
    if (!b) openedB = part.to;
  }

  const last = parts.at(-1);
  if (open(last, "A") || !open(last, "B")) {
    const missing = [
      open(last, "A") && "Der Bass von A war am Ende noch offen.",
      !open(last, "B") && "Der Bass von B war am Ende noch zu.",
    ].filter(Boolean);
    return { points: 0, done: false, overlap, gap, offset: null, texts: missing };
  }

  const offset = (closedA + openedB) / 2 - target;
  const points = Math.round(
    0.5 * ramp(Math.abs(offset), 0.5, 8) + 0.25 * ramp(overlap, 1, 8) + 0.25 * ramp(gap, 1, 8),
  );
  const texts = [
    Math.abs(offset) <= 0.5
      ? "Der Bass-Tausch saß genau auf dem neuen Block."
      : `Der Bass-Tausch kam ${describeOffset(offset, bpm)}.`,
  ];
  const seconds = (beats) => decimal((beats * 60) / bpm);
  if (overlap > 1) texts.push(`Beide Bässe waren ${seconds(overlap)} Sekunden gleichzeitig offen.`);
  if (gap > 1) texts.push(`${seconds(gap)} Sekunden lang war gar kein Bass da.`);
  return { points, done: true, overlap, gap, offset, texts };
}

export function scoreFades({ initial, log, start, swap, end }) {
  const parts = segments(initial, log, start, end);
  const texts = [];
  let points = 0;

  const firstAudible = parts.find((p) => p.state.volB > 0.05)?.from ?? null;
  const fullyIn = parts.find((p) => p.state.volB >= 0.8)?.from ?? null;
  if (fullyIn === null) texts.push("Der Fader von B war nie richtig oben.");
  else {
    const inTime = ramp(fullyIn - swap, 0, 16);
    const duration = fullyIn - firstAudible;
    const smooth = ramp(-duration, -8, 0);
    points += 0.3 * inTime + 0.2 * smooth;
    if (fullyIn > swap) texts.push("B war erst nach dem Bass-Tausch ganz oben. Fang früher an.");
    else if (duration < 4) texts.push("B kam ruckartig rein. Schieb den Fader über mehrere Takte.");
    else texts.push("B kam schön weich rein.");
  }

  const lastOpenA = parts.findLast((p) => p.state.volA > 0.05);
  const outAt = lastOpenA ? lastOpenA.to : start;
  if (outAt >= end) texts.push("A lief am Ende noch.");
  else if (outAt < swap) texts.push("A war schon vor dem Bass-Tausch weg.");
  else {
    points += 50;
    texts.push("A ist rechtzeitig verschwunden.");
  }
  return { points: Math.round(points), texts };
}

// Beat from which `test` holds until the end of the window, or null.
export function settledFrom({ initial, log, from, to }, test) {
  let since = null;
  for (const part of segments(initial, log, from, to)) {
    if (!test(part.state)) since = null;
    else since ??= part.from;
  }
  return since;
}

// One quick gesture (cut, fader drop) that should land on `target`.
export function scoreGesture(window, { done, begun, target, bpm, name, missing }) {
  const finished = settledFrom(window, done);
  if (finished === null) return { points: 0, text: missing };
  const notBegun = segments(window.initial, window.log, window.from, window.to)
    .findLast((part) => part.from < finished && !begun(part.state));
  const started = notBegun ? notBegun.to : finished;
  const offset = (started + finished) / 2 - target;
  const length = finished - started;
  const points = Math.round(0.8 * ramp(Math.abs(offset), 0.35, 4) + 0.2 * ramp(length, 1, 4));
  if (Math.abs(offset) > 0.35) return { points, offset, text: `${name} kam ${describeOffset(offset, bpm)}.` };
  if (length > 1) return { points, offset, text: `${name} war pünktlich, aber zu langsam.` };
  return { points, offset, text: `${name} saß genau auf der Eins.` };
}

// A slow movement judged by its average distance from a straight ramp.
export function scoreSweep({ initial, log }, { key, from, to, start, end, name }) {
  const ideal = (beat) => start + ((end - start) * (beat - from)) / (to - from);
  let error = 0;
  let signed = 0;
  let steps = 0;
  for (const part of segments(initial, log, from, to)) {
    for (let beat = Math.ceil(part.from * 8) / 8; beat < part.to; beat += 0.125) {
      const diff = (part.state[key] - ideal(beat)) / (end - start);
      error += Math.abs(diff);
      signed += diff;
      steps++;
    }
  }
  error /= steps;
  signed /= steps;
  const last = segments(initial, log, from, to + 1).at(-1).state[key];
  const reached = Math.abs(last - end) < 0.12 * Math.abs(end - start);
  const points = Math.round(ramp(error, 0.08, 0.45) * (reached ? 1 : 0.6));
  let text = `${name} lief schön gleichmäßig.`;
  if (error > 0.45) text = `${name} hat sich kaum bewegt oder kam auf einen Schlag.`;
  else if (error > 0.08) text = signed > 0 ? `${name} war zu schnell. Lass dir mehr Zeit.` : `${name} war zu langsam. Fang früher an.`;
  if (!reached) text += " Am Ende war der Weg nicht ganz geschafft.";
  return { points, text };
}
