// Where a deck is inside its song. Time runs in timeline beats, the beats the
// room hears; loops, jumps and tempo changes only bend the song position.
// Every change adds a segment, so the past can still be drawn.

const mod = (x, n) => ((x % n) + n) % n;

export const TEMPO_RANGE = 0.06; // the FLX4's default, plus and minus 6 %
// Tempo fader: 0 is the far end (slower), 1 the end next to you (faster).
export const pitch = (value) => 1 + (value - 0.5) * 2 * TEMPO_RANGE;
export const faderFor = (factor) => 0.5 + (factor - 1) / (2 * TEMPO_RANGE);

// Distance to the nearest beat, -0.5..0.5. Positive: ahead of the beat.
export const phase = (songBeat, beat) => mod(songBeat - beat + 0.5, 1) - 0.5;

export class Transport {
  constructor(at, from, rate = 1, loop = null) {
    this.segments = [{ at, from, rate, loop }];
  }

  segment(beat) {
    return this.segments.findLast((s) => s.at <= beat) ?? this.segments[0];
  }

  songAt(beat) {
    const { at, from, rate, loop } = this.segment(beat);
    const song = from + (beat - at) * rate;
    if (!loop || song < loop.start + loop.length) return song;
    return loop.start + mod(song - loop.start, loop.length);
  }

  // Applies `patch` ({ from, rate, loop }) at `beat` and forgets later plans.
  change(beat, patch) {
    const { rate, loop } = this.segment(beat);
    const next = { at: beat, from: this.songAt(beat), rate, loop, ...patch };
    this.segments = [...this.segments.filter((s) => s.at < beat), next];
    return next;
  }

  // A loop of `length` beats; 0 leaves the loop, a new length keeps its start.
  loop(beat, length) {
    if (!length) return this.change(beat, { loop: null });
    const start = this.segment(beat).loop?.start ?? this.songAt(beat);
    const song = start + mod(this.songAt(beat) - start, length);
    return this.change(beat, { from: song, loop: { start, length } });
  }
}
