import assert from "node:assert/strict";
import { test } from "node:test";
import { EXERCISES } from "../js/exercises.js";
import { excerpt, origins, suggestions } from "../js/songs.js";

const song = (more = {}) => ({
  bpm: 125, beats: 400, entry: 32, out: 256,
  outs: [32, 64, 96, 128, 160, 192, 224, 256, 288, 320].map((beat) => ({ beat, drop: beat === 256 ? 0.4 : beat === 128 ? -0.3 : 0 })),
  ...more,
});
const find = (id) => EXERCISES.find((item) => item.id === id);

test("suggestions: best places first in line, real and varied exercises", () => {
  const spots = suggestions(song(), song());
  assert.equal(spots.length, 4);
  assert.ok(spots.some((s) => s.beat === 256 && s.exercise === "full" && s.clear));
  assert.ok(spots.some((s) => s.beat === 128 && s.exercise === "cut"));
  assert.equal(new Set(spots.map((s) => s.exercise)).size, 4);
  for (const { exercise } of spots) assert.ok(find(exercise));
  assert.deepEqual(suggestions(song({ outs: [] }), song()), []);
});

test("suggestions: far apart tempos never overlap for long", () => {
  for (const { exercise } of suggestions(song(), song({ bpm: 140 }))) assert.ok(["echo", "filter", "cut"].includes(exercise));
});

test("origins: the block border of the exercise lands on the mix point", () => {
  assert.deepEqual(origins(find("cut"), song({ entry: 64 }), 256), { A: 224, B: 32 });
  assert.deepEqual(origins(find("full"), song(), 256), { A: 224, B: 0 });
  assert.deepEqual(origins(find("echo"), song({ entry: 64 }), 256), { A: 224, B: 32 });
  assert.equal(origins(find("cut"), song({ entry: 0 }), 256).B, 0);
});

test("excerpt pads outside the song with silence", () => {
  const samples = Float32Array.from([1, 2, 3, 4]);
  assert.deepEqual([...excerpt(samples, 1, -2, 4)], [0, 0, 1, 2]);
  assert.deepEqual([...excerpt(samples, 1, 3, 3)], [4, 0, 0]);
  assert.deepEqual([...excerpt(samples, 1, 9, 2)], [0, 0]);
  assert.deepEqual([...excerpt(samples, 1, -9, 2)], [0, 0]);
});
