// Renders the practice tracks as raw samples, so beat positions are exact.

export const BPM = 125;
// Tempo of whatever deck A is playing; own songs change it.
export const clock = { bpm: BPM };
export const BLOCKS = 6;
const BEATS_PER_BLOCK = 32;

const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

function random(seed) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2147483648 - 1;
  };
}

function voice(rate, seconds, fn) {
  const out = new Float32Array(Math.round(rate * seconds));
  const fade = Math.round(rate * 0.004);
  for (let i = 0; i < out.length; i++) {
    out[i] = fn(i / rate, i) * Math.min(1, (out.length - i) / fade);
  }
  return out;
}

function kick(rate) {
  let phase = 0;
  return voice(rate, 0.32, (t) => {
    phase += (2 * Math.PI * (47 + 130 * Math.exp(-t * 38))) / rate;
    return Math.sin(phase) * Math.exp(-t * 9) * 0.95;
  });
}

// High-passed noise: hats, claps and crashes differ in decay and colour.
function noise(rate, seconds, decay, colour, seed) {
  const next = random(seed);
  let low = 0;
  return voice(rate, seconds, (t) => {
    const n = next();
    low += colour * (n - low);
    return (n - low) * Math.exp(-t * decay);
  });
}

function bass(rate, note, seconds, bright) {
  const f = hz(note);
  let low = 0;
  return voice(rate, seconds, (t) => {
    const saw = 2 * ((t * f) % 1) - 1;
    low += bright * Math.exp(-t * 7) * (saw - low) + 0.01 * (saw - low);
    const attack = Math.min(1, t / 0.004);
    return (0.75 * Math.sin(2 * Math.PI * f * t) + 0.6 * low) * attack;
  });
}

function chord(rate, notes, seconds, decay) {
  return voice(rate, seconds, (t) => {
    let sum = 0;
    for (const note of notes) {
      const p = 2 * Math.PI * hz(note) * t;
      sum += Math.sin(p) + 0.45 * Math.sin(2 * p) + 0.2 * Math.sin(3 * p);
    }
    return (sum / notes.length) * Math.exp(-t * decay) * Math.min(1, t / 0.003);
  });
}

// Patterns are [sixteenth, midi note] inside a two-bar loop. Inside a pack both
// tracks share a key, so they always fit together. All packs share `parts`:
// the exercises rely on where bass and drums come in.
const PARTS = {
  A: ["kbhc", "kbhcs", "kbhcso", "kbhc", "kbh", "kh"],
  B: ["kho", "kbhco", "kbhcso", "kbhcso", "kbhcs", "kbh"],
};
const every = (step, from, notes) => Array.from({ length: 32 / step }, (_, i) => [from + i * step, notes[Math.floor((i * notes.length * step) / 32)]]);

export const PACKS = {
  house: {
    name: "House",
    A: {
      bass: [[2, 33], [6, 33], [10, 33], [14, 36], [18, 33], [22, 33], [26, 31], [30, 28]],
      bassLength: 0.17, bright: 0.25,
      stabs: [[3, [57, 60, 64]], [11, [57, 60, 64]], [19, [55, 59, 62]], [27, [55, 59, 62]]], stabDecay: 11,
    },
    B: {
      bass: [[2, 33], [3, 33], [7, 40], [10, 38], [15, 33], [18, 33], [19, 33], [23, 36], [26, 38], [30, 40]],
      bassLength: 0.11, bright: 0.5,
      stabs: [[0, [69]], [6, [72]], [12, [76]], [16, [74]], [22, [72]], [28, [67]]], stabDecay: 5,
    },
  },
  disco: {
    name: "Disco",
    // Octave bass and seventh chords in D minor.
    A: {
      bass: every(2, 0, [38, 38, 34, 36]).map(([step, note], i) => [step, note + (i % 2) * 12]),
      bassLength: 0.13, bright: 0.4,
      stabs: [[2, [62, 65, 69, 72]], [7, [62, 65, 69, 72]], [18, [58, 62, 65, 69]], [26, [60, 64, 67, 70]]], stabDecay: 8,
    },
    B: {
      bass: [[0, 38], [3, 38], [6, 50], [8, 45], [11, 45], [14, 48], [16, 43], [19, 43], [22, 55], [24, 45], [28, 48]],
      bassLength: 0.15, bright: 0.35,
      stabs: [[4, [74, 77]], [10, [72, 77]], [14, [69, 74]], [20, [70, 74]], [28, [72, 76]]], stabDecay: 6,
    },
  },
  techno: {
    name: "Techno",
    // Rolling single-note bass, dark and sparse, in E.
    A: {
      bass: every(1, 0, [28]).filter(([step]) => step % 4),
      bassLength: 0.08, bright: 0.2,
      stabs: [[6, [52, 55, 58]], [22, [52, 55, 58]]], stabDecay: 4,
    },
    B: {
      bass: every(2, 2, [28, 28, 31, 28]).filter(([step]) => step < 32),
      bassLength: 0.14, bright: 0.55,
      stabs: [[3, [64]], [6, [64]], [9, [67]], [19, [64]], [22, [70]], [25, [67]]], stabDecay: 9,
    },
  },
};

export function renderTrack(name, rate, pack = "house") {
  const spec = { ...PACKS[pack][name], parts: PARTS[name] };
  const spb = 60 / BPM;
  const totalBeats = BLOCKS * BEATS_PER_BLOCK;
  const out = new Float32Array(Math.ceil(totalBeats * spb * rate));
  const add = (sample, beat, gain) => {
    const start = Math.round(beat * spb * rate);
    const end = Math.min(sample.length, out.length - start);
    for (let i = 0; i < end; i++) out[start + i] += sample[i] * gain;
  };

  const seed = name === "A" ? 7 : 99;
  const k = kick(rate);
  const hat = noise(rate, 0.07, 70, 0.6, seed);
  const openHat = noise(rate, 0.22, 16, 0.6, seed + 1);
  const clap = noise(rate, 0.2, 22, 0.25, seed + 2);
  const crash = noise(rate, 1.8, 2.6, 0.5, seed + 3);
  const bassVoices = new Map(
    spec.bass.map(([, note]) => [note, bass(rate, note, spec.bassLength, spec.bright)]),
  );
  const stabs = spec.stabs.map(([step, notes]) => [step, chord(rate, notes, 0.5, spec.stabDecay)]);

  for (let beat = 0; beat < totalBeats; beat++) {
    const block = Math.floor(beat / BEATS_PER_BLOCK);
    const inBlock = beat % BEATS_PER_BLOCK;
    const has = (part) => spec.parts[block].includes(part);
    const fill = inBlock >= 30; // short break that announces the next block

    if (inBlock === 0) add(crash, beat, 0.22);
    if (has("k") && !fill) add(k, beat, 0.62);
    if (has("h")) add(hat, beat + 0.5, 0.2);
    if (has("o")) for (const x of [0.25, 0.75]) add(hat, beat + x, 0.1);
    if (has("h") && beat % 2 === 1) add(openHat, beat + 0.5, 0.08);
    if (has("c") && beat % 2 === 1) add(clap, beat, 0.26);
    if (fill) for (const x of [0, 0.25, 0.5, 0.75]) add(clap, beat + x, 0.1 + 0.06 * (x + inBlock - 30));
    if (beat % 8 === 0) {
      if (has("b")) {
        for (const [step, note] of spec.bass) {
          if (inBlock + step / 4 < 30) add(bassVoices.get(note), beat + step / 4, 0.34);
        }
      }
      if (has("s")) for (const [step, sample] of stabs) add(sample, beat + step / 4, 0.15);
    }
  }
  return out;
}
