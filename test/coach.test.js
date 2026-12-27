import assert from "node:assert/strict";
import { test } from "node:test";
import { createDecoder } from "../js/controllers.js";
import { nearest, scoreFades, scoreStart, scoreSwap } from "../js/scoring.js";
import { BLOCKS, BPM, renderTrack } from "../js/tracks.js";

const initial = { volA: 1, volB: 1, lowA: 0.5, lowB: 0, xfade: 0.5 };
const swap = (log) => scoreSwap({ initial, log, target: 32, from: 16, to: 48, bpm: 125 });
const at = (beat, key, value) => ({ beat, key, value });

test("decoder combines 14-bit controls and maps decks", () => {
  const decode = createDecoder();
  assert.equal(decode([0xb0, 0x33, 5]), null); // LSB alone is not a position
  assert.equal(decode([0xb0, 0x13, 127]).key, "volA");
  assert.deepEqual(decode([0xb0, 0x33, 127]), { type: "control", key: "volA", value: 1 });
  decode([0xb1, 0x0f, 64]);
  const low = decode([0xb1, 0x2f, 0]);
  assert.equal(low.key, "lowB");
  assert.ok(Math.abs(low.value - 0.5) < 0.001);
  assert.equal(decode([0xb6, 0x1f, 0]).key, "xfade");
});

test("decoder reports button presses but not releases", () => {
  const decode = createDecoder();
  assert.deepEqual(decode([0x91, 0x0b, 127]), { type: "button", key: "playB" });
  assert.equal(decode([0x91, 0x0b, 0]), null);
  assert.equal(decode([0xb0, 0x29, 65]), null); // jog wheel with SHIFT is ignored
});

test("start: on the one is perfect, two beats late is not", () => {
  assert.equal(scoreStart(32.05, 32, 125).points, 100);
  const late = scoreStart(34, 32, 125);
  assert.ok(late.points < 10);
  assert.match(late.text, /2 Schläge zu spät/);
  assert.match(scoreStart(31, 32, 125).text, /1 Schlag zu früh/);
  assert.match(scoreStart(32.25, 32, 125).text, /120 ms zu spät/);
  assert.equal(nearest(50, [32, 64, 96]), 64);
});

test("swap: clean swap on the block scores 100", () => {
  const result = swap([at(32, "lowA", 0), at(32.2, "lowB", 0.5)]);
  assert.equal(result.points, 100);
  assert.equal(result.texts.length, 1);
});

test("swap: overlap, gap and lateness are measured", () => {
  const overlap = swap([at(26, "lowB", 0.5), at(32, "lowA", 0)]);
  assert.ok(Math.abs(overlap.overlap - 6) < 1e-9);
  assert.match(overlap.texts.join(" "), /2,9 Sekunden gleichzeitig/);
  const gap = swap([at(30, "lowA", 0), at(34, "lowB", 0.5)]);
  assert.ok(Math.abs(gap.gap - 4) < 1e-9);
  assert.ok(Math.abs(gap.offset) < 1e-9);
  assert.match(swap([at(36, "lowA", 0), at(36, "lowB", 0.5)]).texts[0], /4 Schläge zu spät/);
});

test("swap: doing nothing or undoing it scores 0", () => {
  assert.equal(swap([]).points, 0);
  const undone = swap([at(32, "lowA", 0), at(32, "lowB", 0.5), at(40, "lowA", 0.5)]);
  assert.equal(undone.done, false);
});

test("fades: gradual in and timely out beats a hard cut", () => {
  const start = { ...initial, volB: 0 };
  const args = { initial: start, start: 32, swap: 64, end: 96 };
  const fadeIn = Array.from({ length: 17 }, (_, i) => at(40 + i, "volB", i / 16));
  const good = scoreFades({ ...args, log: [...fadeIn, at(80, "volA", 0)] });
  const cut = scoreFades({ ...args, log: [at(60, "volB", 1), at(80, "volA", 0)] });
  assert.equal(good.points, 100);
  assert.ok(cut.points < good.points);
  assert.match(cut.texts[0], /ruckartig/);
  assert.equal(scoreFades({ ...args, log: [] }).points, 0);
});

test("tracks have exact length, a kick on beat 0 and no clipping at source", () => {
  for (const name of ["A", "B"]) {
    const rate = 8000;
    const samples = renderTrack(name, rate);
    assert.equal(samples.length, Math.ceil((BLOCKS * 32 * 60 * rate) / BPM));
    let peak = 0;
    for (const s of samples) peak = Math.max(peak, Math.abs(s));
    assert.ok(peak > 0.3 && peak < 1.6, `${name} peak ${peak}`);
    assert.ok(samples.slice(0, 400).some((s) => Math.abs(s) > 0.2));
  }
});
