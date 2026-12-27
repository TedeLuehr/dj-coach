// Section "Anderer Controller": learns an unknown controller step by step.
import { ESSENTIAL_STEPS, idsOf, LEARN_STEPS, Learner, profileFor } from "./controllers.js";
import { learnedKeys, storeLearned } from "./midi.js";
import { $ } from "./util.js";

let connect = null; // connects once and resolves to the MIDI handle
let handle = null;
let session = null; // { index, keys, name, learner, timer }
let device = { status: "waiting" };

export function setUpLearning(connector) {
  connect = connector;
  $("learn-start").onclick = start;
  $("learn-skip").onclick = () => next();
  $("learn-back").onclick = back;
  $("learn-save").onclick = save;
  $("learn-stop").onclick = stop;
  $("learn-forget").onclick = () => {
    storeLearned(device.name, null);
    handle?.refresh();
  };
  showDevice(device);
}

// Tells what is connected and what that means for the exercises.
export function showDevice(now) {
  device = now;
  const { status, name } = device;
  const own = name && learnedKeys(name);
  $("learn-about").textContent = {
    waiting: "Der FLX4, der DDJ-400, der DDJ-200, der DDJ-SX und die DDJ-SB-Reihe gehen ohne Einrichtung. Jeden anderen lernst du einmal an, das dauert etwa zwei Minuten. Er muss MIDI senden.",
    missing: "Kein Controller gefunden. Steck ihn an und schließ andere DJ-Programme. Er muss MIDI senden, manche haben dafür einen eigenen Modus.",
    unknown: `${name} ist angeschlossen, aber noch nicht angelernt. Das machst du einmal, danach kennt ihn der Coach.`,
    connected: own ? `${name} ist angelernt.` : `${name} ist bereit. Reagiert ein Regler falsch, kannst du ihn trotzdem neu anlernen.`,
    denied: "Kein MIDI-Zugriff. Erlaube ihn in Chrome links neben der Adresse und lade die Seite neu.",
    unsupported: "Dieser Browser liest keine Controller. Nimm Chrome.",
  }[status];
  $("learn-start").textContent = own ? "Neu anlernen" : "Controller anlernen";
  $("learn-start").hidden = ["denied", "unsupported"].includes(status);
  $("learn-start").classList.toggle("second", status !== "unknown");
  $("learn-forget").hidden = !own;
  $("learn-forget").textContent = name && profileFor(name) ? "Zurück zur Grundeinstellung" : "Belegung löschen";
}

async function start() {
  handle = await connect();
  if (["missing", "denied", "unsupported"].includes(device.status)) return;
  session = { index: 0, keys: {}, name: null };
  handle.learn(receive);
  session.timer = setInterval(check, 100);
  $("learn-idle").hidden = true;
  $("learn-box").hidden = false;
  show();
  $("learn-box").focus();
}

const step = () => LEARN_STEPS[session.index];

function show() {
  if (session.index >= LEARN_STEPS.length) return save();
  const { type, key, name, how } = step();
  const taken = new Map(Object.entries(session.keys).flatMap(([other, source]) =>
    idsOf(source).map((id) => [id, LEARN_STEPS.find((s) => s.key === other).name])));
  session.learner = new Learner(type, key, taken);
  const extra = session.index >= ESSENTIAL_STEPS;
  $("learn-count").textContent = extra
    ? `Für Loops, Pads und Tempo: ${session.index - ESSENTIAL_STEPS + 1} von ${LEARN_STEPS.length - ESSENTIAL_STEPS}`
    : `${session.index + 1} von ${ESSENTIAL_STEPS}`;
  $("learn-name").textContent = name;
  $("learn-how").textContent = how;
  $("learn-note").textContent = "";
  $("learn-back").disabled = session.index === 0;
  $("learn-save").hidden = !extra;
}

function receive(name, data, time) {
  if (!session) return;
  session.name ??= name; // the first controller that moves is the one
  if (name === session.name) session.learner.feed(data, time);
}

function check() {
  const { learner } = session;
  const source = learner.result(performance.now());
  if (source) {
    session.keys[step().key] = source;
    next();
  } else if (learner.duplicate) {
    $("learn-note").textContent = `Das war schon „${learner.duplicate}“. Nimm eine andere Taste oder überspring den Schritt.`;
  }
}

function next() {
  session.index += 1;
  show();
}

function back() {
  session.index -= 1;
  delete session.keys[step().key];
  show();
}

function save() {
  const { name, keys } = session;
  stop();
  if (Object.keys(keys).length) {
    storeLearned(name, keys);
    handle.refresh();
  }
}

// Also called when the page is left in the middle of it.
export function stop() {
  if (!session) return;
  clearInterval(session.timer);
  handle.learn(null);
  session = null;
  $("learn-idle").hidden = false;
  $("learn-box").hidden = true;
}
