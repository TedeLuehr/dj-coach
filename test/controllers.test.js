import assert from "node:assert/strict";
import { test } from "node:test";
import { createDecoder, createLearnedDecoder, ESSENTIAL_STEPS, idsOf, LEARN_STEPS, Learner, profileFor } from "../js/controllers.js";
import { EXERCISES, planOf } from "../js/exercises.js";
import { checksFor } from "../js/readiness.js";

const sweep = (from, to) => Array.from({ length: Math.abs(to - from) + 1 }, (_, i) => from + Math.sign(to - from) * i);
function learn(type, key, messages, { taken, rest = 5000 } = {}) {
  const learner = new Learner(type, key, taken);
  messages.forEach((data, i) => learner.feed(data, i * 5));
  return learner.result(messages.length * 5 + rest);
}

test("known controllers are recognised, others are not guessed", () => {
  for (const name of ["DDJ-FLX4", "Pioneer DDJ-400 MIDI 1", "DDJ-200", "DDJ-SB3", "DDJ-SX"]) assert.ok(profileFor(name), name);
  for (const name of ["DDJ-SX2", "DDJ-1000", "Mixtrack Pro FX", undefined]) assert.equal(profileFor(name), null);
});

test("models differ in pads and missing buttons", () => {
  const sb3 = createDecoder(profileFor("DDJ-SB3"));
  assert.equal(sb3([0x98, 1, 127]).key, "pad2B");
  assert.equal(sb3([0x90, 0x4d, 127]), null);
  assert.equal(createDecoder(profileFor("DDJ-FLX4"))([0x98, 1, 127]), null);
});

test("the steps cover every control the exercises use", () => {
  const keys = LEARN_STEPS.map(({ key }) => key);
  for (const item of EXERCISES) {
    for (const key of [...checksFor(item).map((c) => c.key), ...planOf(item).flatMap((g) => g.controls)]) assert.ok(keys.includes(key), `${item.id}: ${key}`);
  }
  assert.equal(ESSENTIAL_STEPS, 13);
});

test("learns a 7-bit fader and a backwards one", () => {
  const up = [...sweep(60, 0), ...sweep(0, 127)].map((v) => [0xb2, 70, v]);
  assert.deepEqual(learn("range", "volA", up), { type: "range", status: 0xb2, number: 70, invert: false });
  const back = [...sweep(60, 127), ...sweep(127, 0)].map((v) => [0xb0, 9, v]);
  const source = learn("range", "tempoA", back);
  assert.equal(source.invert, true);
  assert.deepEqual(createLearnedDecoder({ tempoA: source })([0xb0, 9, 0]), { type: "control", key: "tempoA", value: 1 });
});

test("half way through nothing is decided yet", () => {
  const down = sweep(127, 0).map((v) => [0xb0, 9, v]);
  assert.equal(learn("range", "volA", down, { rest: 1000 }), null);
  assert.equal(learn("range", "volA", sweep(0, 80).map((v) => [0xb0, 9, v])), null);
});

test("learns both halves of a 14-bit control", () => {
  const data = sweep(0, 127).flatMap((v) => [[0xb0, 0x13, v], [0xb0, 0x33, (v * 37) % 128]]);
  data.push([0xb0, 0x33, 127]);
  const source = learn("range", "volA", data);
  assert.deepEqual(source, { type: "range", status: 0xb0, number: 0x13, lsb: 0x33, invert: false });
  const decode = createLearnedDecoder({ volA: source });
  assert.equal(decode([0xb0, 0x33, 127]), null);
  decode([0xb0, 0x13, 127]);
  assert.equal(decode([0xb0, 0x33, 127]).value, 1);
});

test("learns a fader that sends pitch bend", () => {
  const source = learn("range", "tempoB", sweep(0, 127).map((v) => [0xe1, (v * 5) % 128, v]));
  const decode = createLearnedDecoder({ tempoB: source });
  assert.deepEqual(decode([0xe1, 127, 127]), { type: "control", key: "tempoB", value: 1 });
  assert.equal(decode([0xe1, 0, 0]).value, 0);
});

test("a control learned before is not taken twice", () => {
  const messages = sweep(0, 127).map((v) => [0xb0, 9, v]);
  const taken = new Map(idsOf({ status: 0xb0, number: 9 }).map((id) => [id, "Fader A"]));
  assert.equal(learn("range", "volB", messages, { taken }), null);
  const learner = new Learner("button", "playB", new Map([["144/11", "Play A"]]));
  learner.feed([0x90, 11, 127], 0);
  assert.equal(learner.result(0), null);
  assert.equal(learner.duplicate, "Play A");
});

test("learns buttons sent as notes or as controller numbers", () => {
  assert.deepEqual(learn("button", "playA", [[0x90, 11, 0], [0x90, 12, 127]]), { type: "button", status: 0x90, number: 12 });
  const source = learn("button", "playA", [[0xb0, 40, 127], [0xb0, 40, 0]]);
  const decode = createLearnedDecoder({ playA: source });
  assert.deepEqual(decode([0xb0, 40, 127]), { type: "button", key: "playA" });
  assert.equal(decode([0xb0, 40, 0]), null);
});

test("learns jog wheels of both kinds and in both directions", () => {
  for (const [forward, back] of [[65, 63], [63, 65], [1, 127], [127, 1]]) {
    const source = learn("jog", "jogB", Array.from({ length: 20 }, () => [0xb1, 6, forward]));
    const decode = createLearnedDecoder({ jogB: source });
    assert.equal(decode([0xb1, 6, forward]).value, 1, `forward ${forward}`);
    assert.equal(decode([0xb1, 6, back]).value, -1, `back ${back}`);
  }
});
