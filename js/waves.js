// Scrolling two-deck waveform. Heights come from the rendered practice tracks,
// scaled by what the mixer currently lets through.
import { BLOCK } from "./scoring.js";
import { BPM } from "./tracks.js";

const PER_BEAT = 24; // peak bins per beat
const PLAYHEAD = 0.28; // share of the width that lies in the past
const FLAGS = 26; // height of the lane that carries the goal labels

// Splits a track into bass and everything above it, as peaks per bin (0..1).
// `start` is the beat at which the samples begin.
export function bandPeaks(samples, rate, bpm = BPM, start = 0) {
  const size = (rate * 60) / bpm / PER_BEAT;
  const bins = Math.floor(samples.length / size);
  const low = new Float32Array(bins);
  const high = new Float32Array(bins);
  const k = 1 - Math.exp((-2 * Math.PI * 180) / rate);
  let first = 0;
  let second = 0;
  for (let i = 0; i < samples.length; i++) {
    first += k * (samples[i] - first);
    second += k * (first - second);
    const bin = Math.floor(i / size);
    if (bin >= bins) break;
    low[bin] = Math.max(low[bin], Math.abs(second));
    high[bin] = Math.max(high[bin], Math.abs(samples[i] - second));
  }
  for (const band of [low, high]) {
    const top = band.reduce((a, b) => Math.max(a, b), 0) || 1;
    for (let i = 0; i < bins; i++) band[i] /= top;
  }
  return { low, high, start };
}

// How much of a deck's bass and highs is audible, 0..1.
export function audible(state, deck) {
  const side = deck === "A" ? 1 - state.xfade : state.xfade;
  const level = state[`vol${deck}`] * Math.min(1, side * 2);
  const turn = state[`filter${deck}`] * 2 - 1;
  const knob = (v) => Math.min(1, v * 2);
  return {
    low: level * knob(state[`low${deck}`]) * Math.max(0, 1 - Math.max(0, turn) * 1.4),
    high: level * ((knob(state[`mid${deck}`]) + knob(state[`high${deck}`])) / 2) * Math.max(0, 1 + Math.min(0, turn)),
  };
}

export class Waves {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.peaks = null;
    this.view = null;
    const css = getComputedStyle(document.documentElement);
    this.colour = (name) => css.getPropertyValue(`--${name}`).trim();
    new ResizeObserver(() => this.draw()).observe(canvas);
  }

  // view: { beat, state, b, goals }. `b` is { at, from } once deck B runs
  // (its beat `from` lies on deck A's beat `at`), or { parked } before.
  // `plain` leaves out everything that gives the block border away.
  draw(view = this.view) {
    this.view = view;
    const { canvas, ctx, colour } = this;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!view || !width) return;
    const dpr = devicePixelRatio || 1;
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const scale = Math.max(22, width / 36); // pixels per beat
    const head = Math.round(width * PLAYHEAD);
    const lane = (height - FLAGS) / 2;
    const toX = (beat) => head + (beat - view.beat) * scale;
    const firstBeat = view.beat - head / scale;
    const lastBeat = view.beat + (width - head) / scale;

    ctx.font = "600 12px Archivo, sans-serif";
    ctx.textBaseline = "middle";
    for (let beat = Math.ceil(firstBeat); beat <= lastBeat; beat++) {
      if (beat < (this.peaks?.A.start ?? 0) || beat % 4) continue;
      const inBlock = ((beat % BLOCK) + BLOCK) % BLOCK;
      const block = inBlock === 0 && !view.plain;
      ctx.fillStyle = colour(block ? "grid-strong" : "grid");
      ctx.fillRect(Math.round(toX(beat)), block ? 0 : FLAGS, 1, height);
      if (!view.plain && !view.goals.some((goal) => goal.beat === beat)) {
        ctx.fillStyle = colour("text-soft");
        ctx.fillText(String(inBlock / 4 + 1), toX(beat) + 6, FLAGS / 2);
      }
    }

    if (this.peaks) {
      const offset = view.b.parked === undefined ? view.b.from - view.b.at : view.b.parked - view.beat;
      this.lane("A", FLAGS + lane / 2, lane / 2 - 7, width, scale, firstBeat, head, view.state);
      this.lane("B", FLAGS + lane * 1.5, lane / 2 - 7, width, scale, firstBeat + offset, head, view.state);
    }
    ctx.fillStyle = colour("panel");
    ctx.fillRect(0, FLAGS + lane - 1, width, 2);

    for (const goal of view.goals) {
      const x = Math.round(toX(goal.beat));
      const end = goal.until ? Math.round(toX(goal.until)) : x;
      if (Math.max(end, x + 260) < 0 || x > width) continue;
      ctx.fillStyle = colour("now");
      ctx.fillRect(x, FLAGS - 6, end - x, 2); // how long a slow move takes
      ctx.fillRect(x, 0, 2, height);
      const text = goal.action;
      ctx.fillRect(x, 0, ctx.measureText(text).width + 16, FLAGS - 4);
      ctx.fillStyle = colour("on-now");
      ctx.fillText(text, x + 8, (FLAGS - 4) / 2 + 1);
    }
    ctx.fillStyle = colour("text");
    ctx.fillRect(head - 1, FLAGS - 4, 2, height);
  }

  lane(deck, middle, half, width, scale, from, head, state) {
    const { ctx, colour } = this;
    const { low, high, start } = this.peaks[deck];
    const gain = audible(state, deck);
    const step = 2;
    const layers = [
      { band: high, gain: 1, size: 0.62, fill: colour(`${deck}-ghost`) },
      { band: low, gain: 1, size: 1, fill: colour(`${deck}-ghost`) },
      { band: low, gain: gain.low, size: 1, fill: colour(deck) },
      { band: high, gain: gain.high, size: 0.62, fill: colour(`${deck}-light`) },
    ];
    for (const layer of layers) {
      if (layer.gain < 0.01) continue;
      ctx.fillStyle = layer.fill;
      for (const past of [true, false]) {
        ctx.globalAlpha = past ? 0.45 : 1;
        ctx.beginPath();
        for (let x = past ? 0 : head - (head % step); x < (past ? head - (head % step) : width); x += step) {
          const a = Math.floor((from - start + x / scale) * PER_BEAT);
          const b = Math.max(a + 1, Math.floor((from - start + (x + step) / scale) * PER_BEAT));
          let peak = 0;
          for (let i = Math.max(0, a); i < b && i < layer.band.length; i++) peak = Math.max(peak, layer.band[i]);
          const tall = peak * layer.gain * layer.size * half;
          if (tall > 0.4) ctx.rect(x, middle - tall, step, tall * 2);
        }
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
}
