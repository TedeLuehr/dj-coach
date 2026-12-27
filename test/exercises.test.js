import assert from "node:assert/strict";
import { test } from "node:test";
import { asPlayed, cue, EXERCISES, facts, GROUPS, paceOf, planOf, stepsAhead } from "../js/exercises.js";
import { LOOP_SIZES, PARTS, PLAN, PROBLEMS } from "../js/learn.js";
import { tempoAdvice } from "../js/tempo-check.js";
import { createDecoder } from "../js/controllers.js";
import { checksFor, straysOf } from "../js/readiness.js";
import { bridge, PLAYLISTS } from "../js/playlists.js";
import { scoreStart } from "../js/scoring.js";
import { faderFor, phase, pitch, Transport } from "../js/transport.js";

const DEFAULTS = {
  volA: 1, volB: 1, lowA: 0.5, lowB: 0.5, midA: 0.5, midB: 0.5, highA: 0.5, highB: 0.5, filterA: 0.5, filterB: 0.5, xfade: 0.5, fx: 0,
  tempoA: 0.5, tempoB: 0.5, loopA: 0, loopB: 0, jumpA: 0, cue1A: 0, cue2A: 0, cue3A: 0, cue4A: 0, phaseB: 0,
};
const at = (beat, key, value) => ({ beat, key, value });
const sweep = (key, from, to, a, b) =>
  Array.from({ length: 33 }, (_, i) => at(from + ((to - from) * i) / 32, key, a + ((b - a) * i) / 32));

function judge(id, log = [], presses = [], level = 2) {
  const exercise = asPlayed(EXERCISES.find((e) => e.id === id), level > 1);
  const initial = { ...DEFAULTS, ...exercise.initial };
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
  cueset: [[at(32, "cue1A", 1), at(64, "cue2A", 1), at(96, "cue3A", 1)]],
  cuejump: [[at(32, "jumpA", 2), at(64, "jumpA", 3), at(96, "jumpA", 2)]],
  cuestart: [[at(28, "lowA", 0), ...sweep("volA", 36, 52, 1, 0)], [[32, 32]]],
  cueout: [[at(32, "jumpA", 4), ...sweep("volB", 68, 80, 0, 1), ...sweep("volA", 84, 94, 1, 0)], [[64, 64]]],
  loopset: [[at(32, "loopA", 4), at(64, "loopA", 0)]],
  looproll: [[at(32, "loopA", 4), at(48, "loopA", 2), at(56, "loopA", 1), at(64, "loopA", 0)]],
  loopmix: [[at(32, "loopA", 4), ...swapAt(96), ...sweep("volA", 100, 116, 1, 0)], [[64, 64]]],
  loophold: [[at(30, "loopB", 0), at(32, "volA", 0)]],
  tempoup: [sweep("tempoA", 32, 64, 0.5, 0.8)],
  tempomatch: [[at(20, "tempoB", faderFor(1 / 0.968))]],
  nudge: [[at(20, "phaseB", 0), at(40, "phaseB", 0.25), at(50, "phaseB", 0), at(72, "phaseB", -0.2), at(90, "phaseB", 0)]],
  beatmatch: [[at(20, "tempoB", faderFor(1 / 0.968)), at(44, "phaseB", -0.25), at(60, "phaseB", 0), at(68, "lowA", 0), at(72, "lowB", 0.5)]],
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
  for (const item of EXERCISES) assert.ok(PLAN.some((week) => week.tasks.some((task) => task.exercise === item.id)), item.id);
  for (const id of [...found, ...PROBLEMS.map((p) => p.exercise).filter(Boolean), ...LOOP_SIZES.map((row) => row[3])]) assert.ok(ids.has(id), id);
});

test("every exercise has controls for the overview", () => {
  for (const item of EXERCISES) {
    const { controls } = facts(item);
    assert.ok(controls.length > 0 && controls.every(Boolean), item.id);
  }
});

// Plays a plan exactly as announced.
function perform(id, level) {
  const plan = planOf(asPlayed(EXERCISES.find((e) => e.id === id), level > 1));
  const log = plan.flatMap((goal) => (goal.until
    ? sweep(Object.keys(goal.to)[0], goal.beat, goal.until, goal.from, Object.values(goal.to)[0])
    : Object.entries(goal.to).map(([key, value]) => at(goal.beat, key, value))));
  const presses = plan.filter((g) => g.start).map((g) => [g.beat, g.beat]);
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
    const plan = planOf(asPlayed(item, false));
    plan.forEach((goal, i) => {
      assert.equal(goal.controls.length, 1, `${item.id}: ${goal.action}`);
      const next = plan[i + 1];
      if (next) assert.ok(next.beat - (goal.until ?? goal.beat) >= 4, `${item.id}: ${goal.action} runs into ${next.action}`);
      assert.ok(goal.when && goal.hint, `${item.id}: ${goal.action}`);
    });
  }
});

test("cue: a slow move stays on until it ends, then the next goal counts", () => {
  const plan = planOf(asPlayed(EXERCISES.find((e) => e.id === "filter"), false));
  assert.equal(cue(plan, 10).now, null);
  assert.equal(cue(plan, 10).next.beat, 16);
  assert.equal(cue(plan, 20).now.beat, 16);
  assert.equal(cue(plan, 20).next.beat, 32);
  assert.equal(cue(plan, 29).now, null);
  assert.equal(cue(plan, 32.5).now.beat, 32);
});

test("steps ahead: a second chance to start deck B is not announced as the next step", () => {
  const full = asPlayed(EXERCISES.find((e) => e.id === "full"), false);
  const view = (beat) => cue(stepsAhead(full, [], new Map(), beat), beat);
  assert.equal(view(20).next.beat, 32);
  assert.match(view(20).later.action, /Fader B/);
  assert.equal(view(35).next.beat, 64); // missed the first chance
  assert.match(view(35).next.action, /Play/);
  assert.equal(view(70).next, null);
});

test("transport: a loop repeats, halves without losing the beat and lets go", () => {
  const deck = new Transport(20, 20);
  deck.loop(32, 4);
  assert.equal(deck.songAt(35), 35);
  assert.equal(deck.songAt(37), 33);
  deck.loop(48, 2);
  assert.equal(deck.songAt(49), 33);
  assert.equal(deck.songAt(50), 32);
  deck.loop(64, 0);
  assert.equal(deck.songAt(64), 32); // 8 bars in the loop: blocks fit again
  assert.equal(deck.songAt(70), 38);
  assert.equal(deck.songAt(37), 33); // the past stays as it was
});

test("transport: jumps, tempo and offset from the beat", () => {
  const deck = new Transport(0, 0, 0.96);
  assert.ok(Math.abs(phase(deck.songAt(5), 5) + 0.2) < 1e-9);
  deck.change(10, { from: 64, rate: 1 });
  assert.equal(deck.songAt(12), 66);
  assert.equal(phase(66, 12), 0);
  assert.ok(Math.abs(pitch(faderFor(1.03)) - 1.03) < 1e-12);
  assert.equal(pitch(1), 1.06);
});

test("decoder reads loop, pads, tempo and jog wheel", () => {
  const decode = createDecoder();
  assert.deepEqual(decode([0x90, 0x4d, 127]), { type: "button", key: "loopA" });
  assert.deepEqual(decode([0x91, 0x51, 127]), { type: "button", key: "halfB" });
  assert.deepEqual(decode([0x97, 0x01, 127]), { type: "button", key: "pad2A" });
  assert.deepEqual(decode([0x99, 0x03, 127]), { type: "button", key: "pad4B" });
  assert.deepEqual(decode([0x97, 0x64, 127]), { type: "beatloop", key: "loopA", value: 4 });
  assert.equal(decode([0x97, 0x20, 127]), null); // beat jump mode is not used
  assert.equal(decode([0x97, 0x01, 0]), null);
  assert.equal(decode([0xb1, 0x00, 127]).key, "tempoB");
  assert.deepEqual(decode([0xb1, 0x21, 66]), { type: "jog", key: "jogB", value: 2 });
});

test("tempo: every variant can be solved and is judged by its own values", () => {
  for (const id of ["tempomatch", "nudge", "beatmatch"]) {
    const item = EXERCISES.find((e) => e.id === id);
    for (let i = 0; i < 40; i++) {
      const played = { ...item, ...item.vary() };
      const log = planOf(played).flatMap((goal) => (goal.until
        ? sweep(Object.keys(goal.to)[0], goal.beat, goal.until, goal.from, Object.values(goal.to)[0])
        : Object.entries(goal.to).map(([key, value]) => at(goal.beat, key, value))));
      for (const { key, value } of log) if (key === "tempoB") assert.ok(value > 0.1 && value < 0.9);
      const initial = { ...DEFAULTS, ...Object.fromEntries(item.setup.map((s) => [s.key, s.preset])) };
      const total = played.judge({ initial, log, starts: new Map() }).parts.reduce((sum, p) => sum + p.weight * p.points, 0);
      assert.equal(Math.round(total), 100, id);
      assert.ok(played.judge({ initial, log: [], starts: new Map() }).parts.reduce((sum, p) => sum + p.weight * p.points, 0) < 20, id);
    }
  }
});

test("holding the drop: any beat of the last bar works, a bar early does not", () => {
  assert.equal(judge("loophold", [at(31.2, "loopB", 0), at(32, "volA", 0)]).total, 100);
  assert.match(judge("loophold", [at(25, "loopB", 0), at(32, "volA", 0)]).text, /1 Takt zu früh/);
});

test("tempo check: percent, direction, double time and limits", () => {
  const close = tempoAdvice(124, 126);
  assert.equal(close.fits, "gut");
  assert.match(close.text, /−1,6 %.*von dir weg/);
  assert.match(tempoAdvice(128, 124).text, /\+3,2 %.*zu dir/);
  assert.equal(tempoAdvice(174, 87).fits, "gut");
  assert.match(tempoAdvice(174, 87).text, /halb so schnell/);
  assert.equal(tempoAdvice(128, 118).fits, "kaum");
  assert.equal(tempoAdvice(128, 100).fits, "nicht");
  assert.equal(tempoAdvice(128, 0), null);
});

test("every audible control is checked before the start, once", () => {
  for (const item of EXERCISES) {
    const keys = checksFor(item).map(({ key }) => key);
    assert.equal(new Set(keys).size, keys.length, item.id);
    for (const key of ["volA", "lowA", "midA", "highA", "filterA", "xfade"]) assert.ok(keys.includes(key), `${item.id}: ${key}`);
    const hearsB = Boolean(item.bRunning || item.targets);
    assert.equal(keys.includes("filterB"), hearsB, item.id);
    for (const { preset, ok, text } of checksFor(item)) assert.ok(ok(preset) && text);
  }
});

test("a filter left open is reported, a control the exercise moves is not", () => {
  const swap = EXERCISES.find((e) => e.id === "swap");
  const start = { ...DEFAULTS, lowB: 0 };
  assert.deepEqual(straysOf(swap, start), []);
  assert.deepEqual(straysOf(swap, { ...start, lowA: 0, lowB: 0.5 }), []);
  assert.deepEqual(straysOf(swap, { ...start, filterA: 0.9, midB: 0 }).map(({ key }) => key), ["filterA", "midB"]);
});

test("every step says how it is done", () => {
  const paces = (id, together) => planOf(asPlayed(EXERCISES.find((e) => e.id === id), together)).map(paceOf);
  assert.deepEqual(paces("full", false), ["Drücken", "Langsam", "Schnell", "Schnell", "Langsam"]);
  assert.deepEqual(paces("swap", true), ["Beide Hände, schnell"]);
  assert.deepEqual(paces("nudge", false), ["Nach Gehör", "Nach Gehör", "Nach Gehör"]);
});
