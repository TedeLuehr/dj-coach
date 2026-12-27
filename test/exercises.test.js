import assert from "node:assert/strict";
import { test } from "node:test";
import { EXERCISES, GROUPS } from "../js/exercises.js";
import { createDecoder } from "../js/midi.js";
import { PLAYLISTS } from "../js/playlists.js";
import { scoreStart } from "../js/scoring.js";

const DEFAULTS = {
  volA: 1, volB: 1, lowA: 0.5, lowB: 0.5, filterA: 0.5, filterB: 0.5, xfade: 0.5, fx: 0,
};
const at = (beat, key, value) => ({ beat, key, value });
const sweep = (key, from, to, a, b) =>
  Array.from({ length: 33 }, (_, i) => at(from + ((to - from) * i) / 32, key, a + ((b - a) * i) / 32));

function judge(id, log = [], presses = []) {
  const exercise = EXERCISES.find((e) => e.id === id);
  const initial = { ...DEFAULTS };
  for (const { key, preset, ok } of exercise.setup) {
    assert.ok(ok(preset), `${id}: preset of ${key} must satisfy its own check`);
    initial[key] = preset;
  }
  const starts = new Map(presses.map(([beat, target]) => [target, scoreStart(beat, target, 125)]));
  const { parts, chart } = exercise.judge({ initial, log, starts });
  assert.ok(Math.abs(parts.reduce((s, p) => s + p.weight, 0) - 1) < 1e-9, `${id}: weights`);
  if (chart) assert.ok(chart.target > chart.from && chart.target < chart.to);
  return { total: Math.round(parts.reduce((s, p) => s + p.weight * p.points, 0)), text: parts.flatMap((p) => p.texts).join(" ") };
}

const swapAt = (beat) => [at(beat, "lowA", 0), at(beat, "lowB", 0.5)];
const PERFECT = {
  start: [[], [[32, 32], [64, 64], [96, 96], [128, 128]]],
  fadein: [sweep("volB", 32, 64, 0, 1)],
  swap: [swapAt(32)],
  full: [[...sweep("volB", 34, 60, 0, 1), ...swapAt(64), ...sweep("volA", 68, 90, 1, 0)], [[32, 32]]],
  cut: [[at(32, "xfade", 1)]],
  filter: [[...sweep("filterA", 16, 32, 0.5, 1), at(32, "xfade", 1)]],
  echo: [[at(25, "fx", 1), at(32, "volA", 0)], [[32, 32]]],
};

test("every exercise gives 100 for a perfect run and little for doing nothing", () => {
  assert.deepEqual(Object.keys(PERFECT).sort(), EXERCISES.map((e) => e.id).sort());
  for (const exercise of EXERCISES) {
    assert.ok(GROUPS[exercise.group]);
    const perfect = judge(exercise.id, ...PERFECT[exercise.id]);
    assert.equal(perfect.total, 100, `${exercise.id}: ${perfect.text}`);
    if (exercise.id !== "full") assert.ok(judge(exercise.id).total <= 10, exercise.id);
  }
});

test("cut: late and slow cuts lose points and say why", () => {
  assert.match(judge("cut", [at(34, "xfade", 1)]).text, /2 Schläge zu spät/);
  const slow = judge("cut", sweep("xfade", 29, 35, 0, 1));
  assert.match(slow.text, /zu langsam/);
  assert.ok(slow.total < 100);
  assert.equal(judge("cut", [at(32, "xfade", 1), at(38, "xfade", 0)]).total, 0);
});

test("fade-in: rushing and a sudden jump are recognised", () => {
  assert.match(judge("fadein", sweep("volB", 32, 40, 0, 1)).text, /zu schnell/);
  assert.match(judge("fadein", [at(63, "volB", 1)]).text, /auf einen Schlag/);
});

test("echo: needs the effect before the fader drops", () => {
  assert.match(judge("echo", [at(32, "volA", 0)], [[32, 32]]).text, /nie an/);
  assert.match(judge("echo", [at(33, "fx", 1), at(32, "volA", 0)], [[32, 32]]).text, /zu spät/);
});

test("decoder maps filter knobs and the Beat FX button", () => {
  const decode = createDecoder();
  assert.equal(decode([0xb6, 0x17, 127]).key, "filterA");
  assert.equal(decode([0xb6, 0x18, 127]).key, "filterB");
  assert.deepEqual(decode([0x94, 0x47, 127]), { type: "button", key: "fx" });
  assert.deepEqual(decode([0x95, 0x47, 127]), { type: "button", key: "fx" });
  assert.equal(decode([0x94, 0x47, 0]), null);
});

test("playlists: unique links, ordered by tempo, pairs exist at equal tempo", () => {
  const urls = PLAYLISTS.flatMap((p) => p.songs.map((s) => s.url));
  assert.equal(new Set(urls).size, 24);
  for (const url of urls) assert.match(url, /\/track\/[A-Za-z0-9]{22}$/);
  for (const { songs, pair } of PLAYLISTS) {
    assert.deepEqual(songs.map((s) => s.bpm), songs.map((s) => s.bpm).sort((a, b) => a - b));
    const [a, b] = pair.slice(0, 2).map((title) => songs.find((s) => s.title === title));
    assert.equal(a.bpm, b.bpm);
  }
});
