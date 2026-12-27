import assert from "node:assert/strict";
import { test } from "node:test";
import { analyse, shiftGrid } from "../js/analyse.js";
import { renderTrack } from "../js/tracks.js";

const RATE = 22050;

// A practice beat with silence in front, played at another speed.
function song(deck, pack, speed, lead) {
  const track = renderTrack(deck, RATE, pack);
  const samples = new Float32Array(lead + track.length);
  samples.set(track, lead);
  return { result: analyse(samples, RATE * speed), start: lead / (RATE * speed) };
}

test("finds tempo and the first one of a block in every practice beat", () => {
  for (const pack of ["house", "disco", "techno"]) {
    for (const [deck, speed, lead] of [["A", 0.984, 8000], ["B", 1.04, 8000], ["A", 1, 117000]]) {
      const { result, start } = song(deck, pack, speed, lead);
      assert.ok(Math.abs(result.bpm - 125 * speed) < 0.03, `${pack} ${deck}: ${result.bpm}`);
      assert.ok(Math.abs(result.grid - start) < 0.03, `${pack} ${deck}: ${result.grid} instead of ${start}`);
      assert.ok(result.clarity > 4);
    }
  }
});

test("mix points leave room for the transition", () => {
  const { result } = song("A", "house", 1, 0);
  assert.ok(result.outs.some(({ beat }) => beat === result.out));
  assert.ok(result.outs.every(({ beat }) => beat % 32 === 0 && beat + 80 <= 192));
});

test("noise has no clear beat", () => {
  let seed = 1;
  const noise = Float32Array.from({ length: RATE * 60 }, () => ((seed = (seed * 16807) % 2147483647) / 1073741824) - 1);
  assert.ok(analyse(noise, RATE).clarity < 1.6);
});

test("moving the one stays inside the first block", () => {
  const base = { bpm: 120, grid: 0.5 };
  assert.equal(shiftGrid(base, 1).grid, 1);
  assert.equal(shiftGrid(base, -4).grid, 14.5);
});
