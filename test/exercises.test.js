import assert from "node:assert/strict";
import { test } from "node:test";
import { atLevel, cue, EXERCISES, facts, GROUPS, planOf, stepsAhead } from "../js/exercises.js";
import { PARTS, PLAN } from "../js/learn.js";
import { createDecoder } from "../js/midi.js";
import { bridge, PLAYLISTS } from "../js/playlists.js";
import { scoreStart } from "../js/scoring.js";

const DEFAULTS = {
  volA: 1, volB: 1, lowA: 0.5, lowB: 0.5, midA: 0.5, midB: 0.5, highA: 0.5, highB: 0.5, filterA: 0.5, filterB: 0.5, xfade: 0.5, fx: 0,
};
const at = (beat, key, value) => ({ beat, key, value });
const sweep = (key, from, to, a, b) =>
  Array.from({ length: 33 }, (_, i) => at(from + ((to - from) * i) / 32, key, a + ((b - a) * i) / 32));

function judge(id, log = [], presses = [], level = 2) {
  const exercise = atLevel(EXERCISES.find((e) => e.id === id), level);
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
const trade = (band, beat) => [at(beat, `${band}A`, 0), at(beat, `${band}B`, 0.5)];
const PERFECT = {
  bassbreak: [[at(16, "lowA", 0), at(32, "lowA", 0.5)]],
  hiswap: [trade("high", 32)],
  blend: [sweep("xfade", 32, 48, 0, 1)],
  eq3: [[...trade("high", 32), ...trade("mid", 48), ...trade("low", 64)]],
  filterin: [[...sweep("filterB", 32, 64, 1, 0.5), at(64, "lowA", 0)]],
  tease: [[at(24, "xfade", 1), at(28, "xfade", 0), at(32, "xfade", 1)]],
  final: [[...sweep("volB", 34, 60, 0, 1), ...swapAt(64), ...sweep("filterA", 80, 96, 0.5, 1), at(96, "volA", 0)], [[32, 32]]],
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
    if (!exercise.afterStart) assert.ok(judge(exercise.id).total <= 10, exercise.id);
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

test("bass break: turning back early or never moving scores badly", () => {
  assert.match(judge("bassbreak", [at(16, "lowA", 0), at(24, "lowA", 0.5)]).text, /nicht bis kurz vor/);
  assert.equal(judge("tease").total, 0);
  assert.ok(judge("tease", [at(24, "xfade", 1)]).total <= 30);
});

test("bridges between songs always point to a real exercise", () => {
  for (const { songs, pair } of PLAYLISTS) {
    for (let i = 1; i < songs.length; i++) {
      assert.ok(EXERCISES.some((e) => e.id === bridge(songs[i - 1], songs[i], pair)));
    }
  }
});

test("plan and controller map only link to exercises that exist", () => {
  const ids = new Set(EXERCISES.map((item) => item.id));
  const linked = JSON.stringify([PLAN, PARTS]).matchAll(/"exercise":"([^"]+)"/g);
  const found = [...linked].map((match) => match[1]);
  assert.ok(found.length >= EXERCISES.length);
  for (const id of found) assert.ok(ids.has(id), id);
});

test("every exercise has controls for the overview", () => {
  for (const item of EXERCISES) {
    const { controls } = facts(item);
    assert.ok(controls.length > 0 && controls.every(Boolean), item.id);
  }
});

// Plays a plan exactly as announced.
function perform(id, level) {
  const plan = planOf(atLevel(EXERCISES.find((e) => e.id === id), level));
  const log = plan.flatMap((goal) => (goal.until
    ? sweep(goal.controls[0], goal.beat, goal.until, goal.from, goal.to[goal.controls[0]])
    : Object.entries(goal.to).map(([key, value]) => at(goal.beat, key, value))));
  const presses = plan.filter((g) => g.controls.includes("playB")).map((g) => [g.beat, g.beat]);
  return judge(id, log, presses, level);
}

test("doing exactly what the coach announces gives 100 on both plans", () => {
  for (const { id } of EXERCISES) {
    for (const level of [1, 2]) {
      const { total, text } = perform(id, level);
      assert.equal(total, 100, `${id} level ${level}: ${text}`);
    }
  }
});

test("guided runs never ask for two things at once", () => {
  for (const item of EXERCISES) {
    const plan = planOf(atLevel(item, 1));
    plan.forEach((goal, i) => {
      assert.equal(goal.controls.length, 1, `${item.id}: ${goal.action}`);
      const next = plan[i + 1];
      if (next) assert.ok(next.beat - (goal.until ?? goal.beat) >= 4, `${item.id}: ${goal.action} runs into ${next.action}`);
      assert.ok(goal.when && goal.hint, `${item.id}: ${goal.action}`);
    });
  }
});

test("cue: a slow move stays on until it ends, then the next goal counts", () => {
  const plan = planOf(atLevel(EXERCISES.find((e) => e.id === "filter"), 1));
  assert.equal(cue(plan, 10).now, null);
  assert.equal(cue(plan, 10).next.beat, 16);
  assert.equal(cue(plan, 20).now.beat, 16);
  assert.equal(cue(plan, 20).next.beat, 32);
  assert.equal(cue(plan, 29).now, null);
  assert.equal(cue(plan, 32.5).now.beat, 32);
});

test("steps ahead: a second chance to start deck B is not announced as the next step", () => {
  const full = atLevel(EXERCISES.find((e) => e.id === "full"), 1);
  const view = (beat) => cue(stepsAhead(full, [], new Map(), beat), beat);
  assert.equal(view(20).next.beat, 32);
  assert.match(view(20).later.action, /Fader B/);
  assert.equal(view(35).next.beat, 64); // missed the first chance
  assert.match(view(35).next.action, /Play/);
  assert.equal(view(70).next, null);
});
