// Finds tempo, beat grid, eight-bar blocks and good mix points in a song.
// Works on plain mono samples, so it runs in the browser and in tests.
// Assumes a steady tempo, which holds for nearly all electronic dance music.

const FRAMES = 200; // envelope frames per second
const BLOCK = 32;
const ROOM = 80; // beats a transition needs after its mix point

// Loudness per frame of the bass, and of everything above it.
function envelopes(samples, rate) {
  const size = rate / FRAMES;
  const count = Math.floor(samples.length / size);
  const low = new Float32Array(count);
  const high = new Float32Array(count);
  const k = 1 - Math.exp((-2 * Math.PI * 150) / rate);
  let one = 0;
  let two = 0;
  for (let frame = 0; frame < count; frame++) {
    let sumLow = 0;
    let sumHigh = 0;
    const start = Math.floor(frame * size);
    const end = Math.floor((frame + 1) * size);
    for (let i = start; i < end; i++) {
      one += k * (samples[i] - one);
      two += k * (one - two);
      sumLow += two * two;
      sumHigh += (samples[i] - two) ** 2;
    }
    low[frame] = Math.sqrt(sumLow / (end - start));
    high[frame] = Math.sqrt(sumHigh / (end - start));
  }
  return { low, high };
}

// How much louder each frame is than the moment before it.
function onsets(envelope) {
  const out = new Float32Array(envelope.length);
  for (let i = 3; i < out.length; i++) {
    out[i] = Math.max(0, envelope[i] - Math.min(envelope[i - 1], envelope[i - 2], envelope[i - 3]));
  }
  return out;
}

// Strength of a periodic pulse at `bpm`.
function pulse(signal, bpm) {
  let total = 0;
  for (const [harmonic, weight] of [[1, 1], [2, 0.5], [4, 0.25]]) {
    const step = (2 * Math.PI * bpm * harmonic) / 60 / FRAMES;
    const cos = Math.cos(step);
    const sin = Math.sin(step);
    let c = 1;
    let s = 0;
    let re = 0;
    let im = 0;
    for (let i = 0; i < signal.length; i++) {
      re += signal[i] * c;
      im += signal[i] * s;
      const next = c * cos - s * sin;
      s = s * cos + c * sin;
      c = next;
    }
    total += weight * Math.hypot(re, im);
  }
  return total;
}

function argmax(list, value) {
  let best = list[0];
  let top = -Infinity;
  for (const item of list) {
    const score = value(item);
    if (score > top) [best, top] = [item, score];
  }
  return best;
}
const range = (from, to, step) => Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step);
const mean = (list) => list.reduce((a, b) => a + b, 0) / (list.length || 1);

function findTempo(signal) {
  const part = signal.subarray(0, Math.min(signal.length, FRAMES * 100));
  const rough = argmax(range(86, 172, 0.2), (bpm) => pulse(part, bpm));
  // Only the exact tempo stacks all hits of a whole song on the same spot.
  const sharp = (bpm) => findPhase(signal, bpm).clarity;
  let best = argmax(range(rough - 0.6, rough + 0.6, 0.02), sharp);
  best = argmax(range(best - 0.02, best + 0.02, 0.002), sharp);
  const whole = Math.round(best);
  return Math.abs(best - whole) < 0.03 ? whole : best;
}

// Folds the signal onto one beat; the peak is where the kick lands.
function findPhase(signal, bpm) {
  const period = (60 / bpm) * FRAMES;
  const bins = new Float32Array(100);
  for (let i = 0; i < signal.length; i++) bins[Math.floor(((i % period) / period) * 100) % 100] += signal[i];
  const at = argmax([...bins.keys()], (i) => bins[i] + 0.5 * (bins[(i + 1) % 100] + bins[(i + 99) % 100]));
  // A beat found just before the end of the cycle really starts the next one.
  const share = at > 85 ? at / 100 - 1 : at / 100;
  return { offset: (share * period) / FRAMES, clarity: bins[at] / mean(bins) };
}

// `known` is a tempo typed in by hand; it replaces the estimate.
export function analyse(samples, rate, known = null) {
  const { low, high } = envelopes(samples, rate);
  // Bass hits alone can sit beside the beat, so drums and highs count too.
  const hits = [low, high].map(onsets).map((list) => {
    const average = mean(list) || 1;
    return list.map((v) => v / average);
  });
  const both = hits[0].map((v, i) => v + hits[1][i]);
  const bpm = known ?? findTempo(both);
  const { offset, clarity } = findPhase(both, bpm);
  return { ...structure(low, high, bpm, offset), bpm, clarity, seconds: samples.length / rate };
}

// Blocks and mix points. `grid` is the time of the song's first counted "one".
function structure(low, high, bpm, offset) {
  const spb = 60 / bpm;
  const beats = Math.floor((low.length / FRAMES - offset) / spb);
  const level = (envelope) => {
    const values = Array.from({ length: beats }, (_, b) => {
      const from = Math.max(0, Math.round((offset + b * spb) * FRAMES));
      return mean(envelope.subarray(from, Math.round(from + spb * FRAMES)));
    });
    const loud = [...values].sort((a, b) => a - b)[Math.floor(values.length * 0.9)] || 1;
    return values.map((v) => Math.min(1.2, v / loud));
  };
  const bass = level(low);
  const rest = level(high);

  // Silence around the song must not look like a change inside it.
  const loud = (_, b) => bass[b] + rest[b] > 0.2;
  const first = Math.max(0, bass.findIndex(loud));
  const end = bass.findLastIndex(loud) + 1 || beats;

  // Songs change on block borders, so the borders are where changes pile up.
  // Comparing four whole bars on each side cancels out fills that repeat.
  const change = bass.map((_, b) => {
    if (b < first + 16 || b > end - 16) return 0;
    const jump = (list) => {
      const diff = mean(list.slice(b, b + 16)) - mean(list.slice(b - 16, b));
      return Math.abs(diff) + Math.max(0, diff); // power coming back marks a border best
    };
    return jump(bass) + jump(rest);
  });
  const votes = range(0, BLOCK - 1, 1).map((p) => {
    let sum = 0;
    for (let b = p; b < beats; b += BLOCK) sum += change[b] ** 1.5;
    return sum;
  });
  // Files for DJs nearly always begin on a "one", so that gets a head start.
  votes[first % BLOCK] += 0.6 * Math.max(...votes) || 1;
  const phase = argmax(range(0, BLOCK - 1, 1), (p) => votes[p]);
  return points(bass, rest, phase, offset, spb);
}

const short = (v) => Math.round(v * 100) / 100;

function points(bass, rest, phase, offset, spb) {
  const blocks = [];
  for (let b = phase; b + BLOCK / 2 <= bass.length; b += BLOCK) {
    blocks.push({ beat: b - phase, bass: mean(bass.slice(b, b + BLOCK)), rest: mean(rest.slice(b, b + BLOCK)) });
  }
  const energy = ({ bass: x, rest: y }) => (x + y) / 2;
  const last = bass.length - phase;

  // Ways out: something falls away and enough of the song is left.
  const possible = blocks.filter((block, i) => i > 0 && block.beat + ROOM <= last);
  const drop = (block) => energy(blocks[blocks.indexOf(block) - 1]) - energy(block);
  const late = possible.filter((block) => block.beat > last * 0.4);
  const out = (late.length ? late : possible);
  const bestOut = out.length ? argmax(out, (b) => drop(b) + 0.4 * (b.beat / last)) : null;
  // Way in for quick changes: the first block with full power.
  const entry = blocks.find((b) => b.bass > 0.7 && b.rest > 0.6) ?? blocks[0];
  return {
    grid: offset + phase * spb,
    blocks,
    // `drop` above zero: the song loses power there, below: more comes in.
    outs: possible.map((b) => ({ beat: b.beat, drop: drop(b) })),
    out: bestOut?.beat ?? null,
    beats: last,
    levels: { phase, bass: bass.map(short), rest: rest.map(short) },
    entry: entry?.beat ?? 0,
  };
}

// Moves the counted "one" by whole beats when the guess was wrong.
export function shiftGrid(song, beats) {
  const spb = 60 / song.bpm;
  let grid = song.grid + beats * spb;
  if (grid < -spb / 2) grid += BLOCK * spb;
  if (grid >= BLOCK * spb) grid -= BLOCK * spb;
  return { ...song, grid };
}
