// What different controllers send. Pioneer models with a known layout work at
// once, every other MIDI controller is learned control by control.

const DECK_CC = { 0x13: "vol", 0x0f: "low", 0x0b: "mid", 0x07: "high", 0x00: "tempo" };
const DECK_NOTES = {
  0x0b: "play", 0x0c: "cue", 0x10: "in", 0x11: "out", 0x4d: "loop", 0x51: "half", 0x53: "double", 0x58: "sync",
};
const JOG_CC = [0x21, 0x22, 0x23]; // side, platter with and without vinyl mode
const BEAT_LOOP_PADS = 0x60; // pads 1 to 8: loops of 1/4 to 32 beats
const MIXER_CHANNEL = 6;
const MIXER_CC = { 0x1f: "xfade", 0x17: "filterA", 0x18: "filterB" };
const BEAT_FX_ON = 0x47; // on channel 4 or 5, depending on the FX channel switch
const LSB_OFFSET = 0x20;

const PADS = { 7: "A", 9: "B" };
// Layouts cross-checked against the open Mixxx mappings. `query` asks for the
// current knob positions, `repeat` (ms) also serves as a keep-alive.
export const PROFILES = [
  { match: /DDJ-FLX4/i, pads: PADS, beatLoops: true, repeat: 200,
    query: [0xf0, 0x00, 0x40, 0x05, 0x00, 0x00, 0x04, 0x05, 0x00, 0x50, 0x02, 0xf7] },
  { match: /DDJ-400/i, pads: PADS,
    query: [0xf0, 0x00, 0x40, 0x05, 0x00, 0x00, 0x02, 0x06, 0x00, 0x03, 0x01, 0xf7] },
  { match: /DDJ-200/i, pads: PADS, lacks: /^(loop|half|fx)/ },
  { match: /DDJ-S(B[23]?|X)\b/i, pads: { 7: "A", 8: "B" }, lacks: /^(loop|half)/ },
];
export const profileFor = (name = "") => PROFILES.find(({ match }) => match.test(name)) ?? null;

// Returns {type:"control", key, value 0..1}, {type:"button", key},
// {type:"jog", key, value in ticks}, {type:"beatloop", key, value in beats} or null.
export function createDecoder(profile = PROFILES[0]) {
  const raw = new Map();
  const decode = ([status, number, value]) => {
    const kind = status & 0xf0;
    const channel = status & 0x0f;
    const deck = channel === 0 ? "A" : channel === 1 ? "B" : null;

    if (kind === 0x90 && deck && value > 0 && DECK_NOTES[number]) {
      return { type: "button", key: DECK_NOTES[number] + deck };
    }
    if (kind === 0x90 && (channel === 4 || channel === 5) && number === BEAT_FX_ON && value > 0) {
      return { type: "button", key: "fx" };
    }
    if (kind === 0x90 && profile.pads[channel] && value > 0) {
      const side = profile.pads[channel];
      if (number < 8) return { type: "button", key: `pad${number + 1}${side}` };
      const size = number - BEAT_LOOP_PADS;
      if (profile.beatLoops && size >= 0 && size < 8) return { type: "beatloop", key: `loop${side}`, value: 2 ** (size - 2) };
      return null;
    }
    if (kind !== 0xb0) return null;
    if (deck && JOG_CC.includes(number)) return { type: "jog", key: `jog${deck}`, value: value - 64 };

    const keyFor = (cc) => {
      if (deck && DECK_CC[cc]) return DECK_CC[cc] + deck;
      if (channel === MIXER_CHANNEL && MIXER_CC[cc]) return MIXER_CC[cc];
      return null;
    };
    const msbKey = keyFor(number);
    const key = msbKey ?? keyFor(number - LSB_OFFSET);
    if (!key) return null;

    const parts = raw.get(key) ?? { msb: null, lsb: 0 };
    if (msbKey) parts.msb = value;
    else parts.lsb = value;
    raw.set(key, parts);
    if (parts.msb === null) return null;
    return { type: "control", key, value: ((parts.msb << 7) | parts.lsb) / 16383 };
  };
  return (data) => {
    const event = decode(data);
    return event && profile.lacks?.test(event.key) ? null : event;
  };
}

/* ---------- learned controllers ---------- */

const TURN = (what) => `Dreh ${what} erst ganz nach links, dann ganz nach rechts.`;
const PRESS = "Drück die Taste einmal.";
const range = (key, name, how) => ({ key, name, how, type: "range" });
const button = (key, name, how = PRESS) => ({ key, name, how, type: "button" });

// Everything the exercises use. The first ones are enough for most of them.
export const LEARN_STEPS = [
  button("playA", "Play auf Deck A"),
  button("playB", "Play auf Deck B"),
  range("volA", "Lautstärke-Fader A", "Schieb ihn erst ganz runter, dann ganz hoch."),
  range("volB", "Lautstärke-Fader B", "Schieb ihn erst ganz runter, dann ganz hoch."),
  range("xfade", "Crossfader", "Schieb ihn erst ganz nach links, dann ganz nach rechts."),
  ...[["low", "LOW-Regler"], ["mid", "MID-Regler"], ["high", "HI-Regler"], ["filter", "Filter-Regler"]]
    .flatMap(([band, name]) => ["A", "B"].map((d) => range(band + d, `${name} ${d}`, TURN("ihn")))),
  range("tempoA", "Tempo-Regler A", "Schieb ihn erst ganz von dir weg, dann ganz zu dir."),
  range("tempoB", "Tempo-Regler B", "Schieb ihn erst ganz von dir weg, dann ganz zu dir."),
  button("loopA", "Loop über 4 Schläge auf Deck A", "Drück die Taste, die einen Loop an- und ausschaltet."),
  button("loopB", "Loop über 4 Schläge auf Deck B", "Drück die Taste, die einen Loop an- und ausschaltet."),
  button("halfA", "Loop halbieren auf Deck A"),
  ...[1, 2, 3, 4].map((n) => button(`pad${n}A`, `Pad ${n} auf Deck A`, "Stell die Pads auf Hot Cue und drück es einmal.")),
  button("pad2B", "Pad 2 auf Deck B", "Stell die Pads auf Hot Cue und drück es einmal."),
  { key: "jogB", name: "Jogwheel B", how: "Dreh es am Rand langsam nach vorn, im Uhrzeigersinn.", type: "jog" },
  button("fx", "Effekt an und aus"),
];
export const ESSENTIAL_STEPS = LEARN_STEPS.findIndex(({ key }) => key === "tempoA");

const idOf = (status, number) => ((status & 0xf0) === 0xe0 ? `${status}` : `${status}/${number}`);
export const idsOf = ({ status, number, lsb }) => [idOf(status, number), ...(lsb === undefined ? [] : [idOf(status, lsb)])];

// Finds out which message belongs to one control while the user moves it.
export class Learner {
  // taken: Map of message id -> name, for controls learned before.
  constructor(type, key, taken = new Map()) {
    this.type = type;
    this.tempo = key.startsWith("tempo");
    this.taken = taken;
    this.seen = new Map();
    this.pressed = null;
    this.duplicate = null; // name of the control whose button was pressed again
  }

  feed([status, number, value], time) {
    const kind = status & 0xf0;
    const id = idOf(status, number);
    if (kind === 0x90 && value > 0) {
      if (this.type !== "button") return;
      if (this.taken.has(id)) this.duplicate = this.taken.get(id);
      else this.pressed ??= { type: "button", status, number };
      return;
    }
    if ((kind !== 0xb0 && kind !== 0xe0) || this.taken.has(id)) return;
    const entry = this.seen.get(id) ?? { status, number, values: [] };
    entry.values.push(value); // for a pitch bend, the coarse half
    entry.time = time;
    this.seen.set(id, entry);
  }

  // The source once it is certain, otherwise null.
  result(now) {
    if (this.type === "button") return this.pressed ?? this.switchButton();
    return this.type === "jog" ? this.jog() : this.range(now);
  }

  // Some controllers send their buttons as a controller number, 127 and 0.
  switchButton() {
    const entry = [...this.seen.values()].find(({ values }) =>
      values.length > 1 && values.at(-1) === 0 && values.includes(127) && values.every((v) => v === 0 || v === 127));
    return entry ? { type: "button", status: entry.status, number: entry.number, switch: true } : null;
  }

  range(now) {
    const wide = [...this.seen.values()].filter(({ values }) =>
      new Set(values).size >= 8 && Math.max(...values) - Math.min(...values) >= 110);
    // With 14-bit controls the fine half also covers the whole span.
    const partner = ({ status, number }, offset) => ((status & 0xf0) === 0xb0 ? this.seen.get(idOf(status, number + offset)) : undefined);
    const coarse = wide.filter((entry) => !(entry.number >= LSB_OFFSET && entry.number < 64 && partner(entry, -LSB_OFFSET)));
    const entry = coarse.sort((a, b) => b.values.length - a.values.length)[0];
    if (!entry) return null;
    const last = entry.values.at(-1);
    if (last > 12 && last < 115) return null;
    // Ending low means the control counts backwards, or the user is only half way.
    const patience = this.tempo ? 1200 : last >= 115 ? 400 : 2500;
    if (now - entry.time < patience) return null;
    const { status, number } = entry;
    const fine = number < LSB_OFFSET && partner(entry, LSB_OFFSET);
    return { type: "range", status, number: (status & 0xf0) === 0xe0 ? 0 : number, ...(fine ? { lsb: number + LSB_OFFSET } : {}), invert: last <= 12 };
  }

  jog() {
    const entry = [...this.seen.values()].filter(({ values }) => values.length >= 16).sort((a, b) => b.values.length - a.values.length)[0];
    if (!entry) return null;
    const middle = [...entry.values].sort((a, b) => a - b)[Math.floor(entry.values.length / 2)];
    const centred = middle > 34 && middle < 94; // ticks around 64, otherwise 1 and 127
    return { type: "jog", status: entry.status, number: entry.number, centred, sign: (centred ? middle >= 64 : middle < 64) ? 1 : -1 };
  }
}

// keys: { key: source } as found by the Learner.
export function createLearnedDecoder(keys) {
  const sources = new Map();
  for (const [key, source] of Object.entries(keys)) {
    const entry = { key, source, msb: null, lsb: 0 };
    idsOf(source).forEach((id, i) => sources.set(id, { entry, fine: i === 1 }));
  }
  return ([status, number, value]) => {
    const found = sources.get(idOf(status, number));
    if (!found) return null;
    const { entry, fine } = found;
    const { key, source } = entry;
    if (source.type === "button") return value > 0 ? { type: "button", key } : null;
    if (source.type === "jog") {
      const ticks = source.centred ? value - 64 : value > 63 ? value - 128 : value;
      return { type: "jog", key, value: ticks * source.sign };
    }
    let position;
    if ((status & 0xf0) === 0xe0) position = ((value << 7) | number) / 16383;
    else {
      if (fine) entry.lsb = value;
      else entry.msb = value;
      if (entry.msb === null) return null;
      position = source.lsb === undefined ? entry.msb / 127 : ((entry.msb << 7) | entry.lsb) / 16383;
    }
    return { type: "control", key, value: source.invert ? 1 - position : position };
  };
}
