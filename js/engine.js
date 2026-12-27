// Two-deck player with a small mixer, driven by normalised 0..1 controls.
import { BPM, clock, renderTrack } from "./tracks.js";
import { Transport } from "./transport.js";

const FADE = 0.003; // seconds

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
    this.base = BPM; // tempo of deck A with its tempo fader in the middle
    this.anchor = null; // { time, beat }: a context time and its timeline beat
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
    this.base = A.bpm;
    this.setTempo(this.base);
    Object.assign(this.decks.A, A);
    Object.assign(this.decks.B, B);
  }

  // Renders both tracks of a beat pack; does nothing if it is already loaded.
  load(pack) {
    if (this.pack === pack) return;
    this.pack = pack;
    this.base = BPM;
    this.setTempo(this.base);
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

  get beat() { // timeline beat being computed right now, ahead of what is heard
    return this.anchor.beat + (this.ctx.currentTime - this.anchor.time) / this.spb;
  }

  timeOf(beat) {
    return this.anchor.time + (beat - this.anchor.beat) * this.spb;
  }

  // Lets the sound follow the deck's transport from `beat` on. Both sources get
  // a tiny fade, so an unchanged position passes over without a click.
  follow(name, beat) {
    const deck = this.decks[name];
    const at = Math.max(beat, this.beat + 0.02);
    const when = this.timeOf(at);
    this.release(deck, when);
    const { loop, rate } = deck.track.segment(at);
    const speed = (clock.bpm / deck.bpm) * rate;
    const toSeconds = (song) => deck.zero + (song * 60) / deck.bpm;
    let offset = toSeconds(deck.track.songAt(at));
    let start = when;
    if (offset < 0) { // the song itself begins a little later
      start -= offset / speed;
      offset = 0;
    }
    const source = new AudioBufferSourceNode(this.ctx, { buffer: deck.buffer, playbackRate: speed });
    if (loop) {
      source.loop = true;
      source.loopStart = Math.max(0, toSeconds(loop.start));
      source.loopEnd = toSeconds(loop.start + loop.length);
    }
    const fade = new GainNode(this.ctx, { gain: 0 });
    fade.gain.setValueAtTime(0, start);
    fade.gain.linearRampToValueAtTime(1, start + FADE);
    source.connect(fade).connect(deck.low);
    source.start(start, offset);
    deck.source = source;
    deck.fade = fade;
    deck.rate = deck.track.segments.at(-1).rate;
    deck.startsAt = start;
  }

  release(deck, when) {
    const { source, fade } = deck;
    if (!source) return;
    if (when <= deck.startsAt) source.disconnect(); // was planned, never heard
    else {
      fade.gain.setValueAtTime(1, Math.max(when, deck.startsAt + FADE));
      fade.gain.linearRampToValueAtTime(0, Math.max(when, deck.startsAt + FADE) + FADE);
    }
    source.stop(Math.max(when, deck.startsAt) + 3 * FADE);
    source.onended = () => fade.disconnect();
    deck.source = null;
  }

  startA(fromBeat) {
    this.setTempo(this.base);
    this.anchor = { time: this.ctx.currentTime + 0.1, beat: fromBeat };
    this.echoFeedback.gain.setValueAtTime(0.62, this.ctx.currentTime);
    this.decks.A.track = new Transport(fromBeat, fromBeat);
    this.follow("A", fromBeat);
    return this.decks.A.track;
  }

  // Starts B so its beat `bBeat` falls exactly on timeline beat `beat`.
  startB(beat, bBeat = 0, { rate = 1, loop = null } = {}) {
    this.decks.B.track = new Transport(beat, bBeat, rate, loop);
    this.follow("B", beat);
    return this.decks.B.track;
  }

  loop(name, beat, length) {
    this.decks[name].track.loop(beat, length);
    this.follow(name, beat);
  }

  // Jumps so that song beat `song` sounds on timeline beat `beat`.
  jump(name, beat, song) {
    this.decks[name].track.change(beat, { from: song, loop: null, rate: this.decks[name].rate });
    this.follow(name, beat);
  }

  // Tempo of deck B relative to deck A, without restarting the sound.
  setRate(rate) {
    const deck = this.decks.B;
    deck.rate = rate;
    deck.track.change(this.beat, { rate });
    deck.source.playbackRate.cancelScheduledValues(0);
    deck.source.playbackRate.setValueAtTime((clock.bpm / deck.bpm) * rate, this.ctx.currentTime);
  }

  // Pushes deck B by `beats`, like a hand on the jog wheel: it runs a bit
  // faster or slower for a moment. Pushes that are still under way add up.
  nudge(beats) {
    const deck = this.decks.B;
    const { track } = deck;
    const now = this.beat;
    const base = deck.rate;
    const planned = track.segments.at(-1);
    const left = planned.at > now ? (planned.at - now) * (track.segment(now).rate - base) : 0;
    const shift = left + beats;
    const length = Math.max(0.25, Math.abs(shift) / 0.5);
    const rate = base + shift / length;
    track.change(now, { rate });
    track.segments.push({ at: now + length, from: track.songAt(now + length), rate: base, loop: null });
    const param = deck.source.playbackRate;
    const speed = clock.bpm / deck.bpm;
    param.cancelScheduledValues(0);
    param.setValueAtTime(speed * rate, this.ctx.currentTime);
    param.setValueAtTime(speed * base, this.timeOf(now + length));
  }

  // Changes the tempo of deck A and with it the timeline.
  setMaster(factor) {
    this.anchor = { beat: this.beat, time: this.ctx.currentTime };
    this.setTempo(this.base * factor);
    const { source, bpm } = this.decks.A;
    source.playbackRate.setValueAtTime(clock.bpm / bpm, this.ctx.currentTime);
  }

  stop(name) {
    this.release(this.decks[name], this.ctx.currentTime);
  }

  stopAll() {
    this.stop("A");
    this.stop("B");
    this.echoFeedback.gain.setValueAtTime(0, this.ctx.currentTime);
    this.echoSend.gain.setTargetAtTime(0, this.ctx.currentTime, 0.008);
    this.anchor = null;
  }

  // Timeline beat that was audible at `time` (performance clock). Correcting
  // for output latency keeps the score fair to what the player heard.
  heardBeat(time = performance.now()) {
    const elapsed = (time - performance.now()) / 1000;
    const latency = this.ctx.outputLatency || this.ctx.baseLatency || 0;
    return this.anchor.beat + (this.ctx.currentTime + elapsed - latency - this.anchor.time) / this.spb;
  }
}
