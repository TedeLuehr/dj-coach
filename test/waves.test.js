import assert from "node:assert/strict";
import test from "node:test";
import { EXERCISES } from "../js/exercises.js";
import { audible, bandPeaks } from "../js/waves.js";
import { renderTrack } from "../js/tracks.js";

const FLAT = { volA: 1, volB: 1, lowA: 0.5, lowB: 0.5, midA: 0.5, midB: 0.5, highA: 0.5, highB: 0.5, filterA: 0.5, filterB: 0.5, xfade: 0.5 };

test("waveform follows bass, fader, crossfader and filter", () => {
  assert.deepEqual(audible(FLAT, "A"), { low: 1, high: 1 });
  assert.deepEqual(audible({ ...FLAT, lowA: 0 }, "A"), { low: 0, high: 1 });
  assert.deepEqual(audible({ ...FLAT, volB: 0 }, "B"), { low: 0, high: 0 });
  assert.equal(audible({ ...FLAT, xfade: 1 }, "A").high, 0);
  assert.equal(audible({ ...FLAT, filterA: 1 }, "A").low, 0);
});

test("peaks cover the whole track and stay within 0..1", () => {
  const { low, high } = bandPeaks(renderTrack("A", 22050), 22050);
  assert.ok(Math.abs(low.length - 192 * 24) <= 24);
  for (const band of [low, high]) assert.ok(band.every((v) => v >= 0 && v <= 1));
});

test("every exercise has a shape and names the controls for each prompt", () => {
  for (const { id, shape, prompts = [] } of EXERCISES) {
    assert.ok(shape.a.length && shape.b.length, id);
    for (const prompt of prompts) assert.ok(prompt.controls.length, id);
  }
});
