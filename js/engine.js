// Two-deck player with a small mixer, driven by normalised 0..1 controls.
import { BPM, clock, renderTrack } from "./tracks.js";

export class Engine {
  constructor() {
    this.ctx = new AudioContext({ latencyHint: "interactive" });
    const limiter = new DynamicsCompressorNode(this.ctx, {
      threshold: -3, knee: 0, ratio: 20, attack: 0.002, release: 0.1,
    });
    this.master = new GainNode(this.ctx, { gain: 0.8 });
    this.master.connect(limiter).connect(this.ctx.destination);
    this.decks = {};
    for (const name of ["A", "B"]) {
      const low = new BiquadFilterNode(this.ctx, { type: "lowshelf", frequency: 220 });
      const mid = new BiquadFilterNode(this.ctx, { type: "peaking", frequency: 1000, Q: 0.7 });
      const high = new BiquadFilterNode(this.ctx, { type: "highshelf", frequency: 3500 });
      const highpass = new BiquadFilterNode(this.ctx, { type: "highpass", frequency: 10 });
      const lowpass = new BiquadFilterNode(this.ctx, { type: "lowpass", frequency: 20000 });
      const vol = new GainNode(this.ctx);
      const cross = new GainNode(this.ctx);
      low.connect(mid).connect(high).connect(highpass).connect(lowpass);
      lowpass.connect(vol).connect(cross).connect(this.master);
      this.decks[name] = { buffer: null, low, mid, high, highpass, lowpass, vol, cross, source: null };
    }
    // Echo on deck A, fed after the fader: the tail keeps ringing once A is down.
    this.echoSend = new GainNode(this.ctx, { gain: 0 });
    this.echoFeedback = new GainNode(this.ctx, { gain: 0 });
    this.delay = new DelayNode(this.ctx, { delayTime: 30 / BPM });
    const { delay } = this;
    this.decks.A.cross.connect(this.echoSend).connect(delay).connect(this.master);
    delay.connect(this.echoFeedback).connect(delay);
    this.aStart = null; // context time at which deck A's beat 0 lies
  }

  get spb() {
    return 60 / clock.bpm;
  }

  setTempo(bpm) {
    clock.bpm = bpm;
    this.delay.delayTime.value = 30 / bpm;
  }

  // Two own songs: { buffer, bpm, zero } each, `zero` being the second at which
  // the deck's beat 0 lies. Deck B is sped up or slowed down to deck A's tempo.
  loadSongs({ A, B }) {
    this.pack = null;
    this.setTempo(A.bpm);
    Object.assign(this.decks.A, A);
    Object.assign(this.decks.B, B);
  }

  // Renders both tracks of a beat pack; does nothing if it is already loaded.
  load(pack) {
    if (this.pack === pack) return;
    this.pack = pack;
    this.setTempo(BPM);
    for (const name of ["A", "B"]) {
      const samples = renderTrack(name, this.ctx.sampleRate, pack);
      const buffer = this.ctx.createBuffer(1, samples.length, this.ctx.sampleRate);
      buffer.copyToChannel(samples, 0);
      Object.assign(this.decks[name], { buffer, bpm: BPM, zero: 0 });
    }
  }

  resume() {
    return this.ctx.resume();
  }

  apply(state) {
    const now = this.ctx.currentTime;
    const set = (param, value) => param.setTargetAtTime(value, now, 0.008);
    const eq = (v) => (v < 0.5 ? Math.max(-40, 20 * Math.log10(Math.max(v / 0.5, 0.01))) : (v - 0.5) * 12);
    for (const name of ["A", "B"]) {
      const deck = this.decks[name];
      for (const band of ["low", "mid", "high"]) set(deck[band].gain, eq(state[band + name]));
      // Filter knob: right of centre cuts lows, left of centre cuts highs.
      const filter = Math.abs(state[`filter${name}`] - 0.5) < 0.03 ? 0 : state[`filter${name}`] * 2 - 1;
      set(deck.highpass.frequency, filter > 0 ? 20 * 300 ** filter : 10);
      set(deck.lowpass.frequency, filter < 0 ? 20000 * 0.008 ** -filter : 20000);
      set(deck.vol.gain, state[`vol${name}`] ** 1.5);
      const side = name === "A" ? 1 - state.xfade : state.xfade;
      set(deck.cross.gain, Math.min(1, side * 2)); // both decks full in the middle
    }
    set(this.echoSend.gain, state.fx ? 0.8 : 0);
  }

  // Plays a deck so that its `beat` sounds at context time `when`.
  playAt(name, when, beat) {
    this.stop(name);
    const deck = this.decks[name];
    const now = this.ctx.currentTime + 0.005;
    const rate = clock.bpm / deck.bpm;
    let offset = deck.zero + (beat * 60) / deck.bpm;
    let start = when;
    if (offset < 0) { // the song itself begins a little later
      start -= offset / rate;
      offset = 0;
    }
    const late = Math.max(0, now - start);
    deck.source = new AudioBufferSourceNode(this.ctx, { buffer: deck.buffer, playbackRate: rate });
    deck.source.connect(deck.low);
    deck.source.start(Math.max(start, now), offset + late * rate);
  }

  startA(fromBeat) {
    const when = this.ctx.currentTime + 0.1;
    this.aStart = when - fromBeat * this.spb;
    this.echoFeedback.gain.setValueAtTime(0.62, this.ctx.currentTime);
    this.playAt("A", when, fromBeat);
  }

  // Starts B so its beat `bBeat` falls exactly on beat `aBeat` of deck A.
  startB(aBeat, bBeat = 0) {
    this.playAt("B", this.aStart + aBeat * this.spb, bBeat);
  }

  stop(name) {
    const deck = this.decks[name];
    deck.source?.stop();
    deck.source?.disconnect();
    deck.source = null;
  }

  stopAll() {
    this.stop("A");
    this.stop("B");
    this.echoFeedback.gain.setValueAtTime(0, this.ctx.currentTime);
    this.echoSend.gain.setTargetAtTime(0, this.ctx.currentTime, 0.008);
    this.aStart = null;
  }

  // Beat of deck A that was audible at `time` (performance clock). Correcting
  // for output latency keeps the score fair to what the player heard.
  heardBeat(time = performance.now()) {
    const elapsed = (time - performance.now()) / 1000;
    const latency = this.ctx.outputLatency || this.ctx.baseLatency || 0;
    return (this.ctx.currentTime + elapsed - latency - this.aStart) / this.spb;
  }
}
