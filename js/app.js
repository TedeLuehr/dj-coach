import { Engine } from "./engine.js";
import { EXERCISES, facts, GROUPS, PASS } from "./exercises.js";
import { connectController } from "./midi.js";
import { Mixer } from "./mixer.js";
import { renderKnowledge, renderMusic, renderPlan, touchMap } from "./pages.js";
import { BLOCK, nearest, scoreStart, segments } from "./scoring.js";
import { BPM, PACKS, renderTrack } from "./tracks.js";
import { $, best, bestKey, make } from "./util.js";
import { bandPeaks, Waves } from "./waves.js";

const DEFAULTS = {
  volA: 1, volB: 1, lowA: 0.5, lowB: 0.5, midA: 0.5, midB: 0.5, highA: 0.5, highB: 0.5,
  filterA: 0.5, filterB: 0.5, xfade: 0.5, fx: 0,
};
const EARLY_LIMIT = 12; // presses further from the target than this are ignored

let engine = null;
let hardware = false;
let exercise = null;
let run = null; // current attempt, null while idle
let showingResult = false;
let hasChart = false;
const state = { ...DEFAULTS };
const known = new Set(); // controls whose physical position has been reported
const mixer = new Mixer($("mixer"), {
  onControl: (key, value) => setControl(key, value),
  onPress: (key) => press(key),
});
const waves = new Waves($("waves"));
const preview = new Waves($("preview"));

/* ---------- navigation ---------- */

const TITLES = { home: "Üben", exercise: "Üben", plan: "Lernplan", wissen: "Wissen", musik: "Musik" };

function route() {
  if (run) cancel();
  const [, page, id] = location.hash.split("/");
  exercise = page === "uebung" ? (EXERCISES.find((item) => item.id === id) ?? null) : null;
  const view = exercise ? "exercise" : page in TITLES ? page : "home";
  showingResult = false;
  for (const name of Object.keys(TITLES)) $(name).hidden = name !== view;
  for (const link of $("nav").children) {
    if (link.dataset.view === (exercise ? "home" : view)) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  let title = exercise?.name ?? TITLES[view];
  if (view === "exercise") openExercise();
  if (view === "home") renderHome();
  if (view === "plan") renderPlan();
  if (view === "wissen") renderKnowledge();
  if (view === "musik") title = renderMusic(id).name;
  document.title = `${title} – DJ-Coach`;
  scrollTo(0, 0);
}

// Miniature of the transition: A on top, B below, by loudness.
function shapeOf({ shape }) {
  const area = (points, sign) => {
    const at = ([x, y]) => `${(x * 160).toFixed(1)} ${(18 + sign * (1 + y * 15)).toFixed(1)}`;
    return `M${(points[0][0] * 160).toFixed(1)} ${18 + sign}L${points.map(at).join("L")}L${(points.at(-1)[0] * 160).toFixed(1)} ${18 + sign}Z`;
  };
  const box = make("span", { className: "shape" });
  box.innerHTML = `<svg viewBox="0 0 160 36" preserveAspectRatio="none" aria-hidden="true">
    <path class="a" d="${area(shape.a, -1)}"/><path class="b" d="${area(shape.b, 1)}"/></svg>`;
  return box;
}

let group = null; // library filter, null shows every level

function renderHome() {
  const isPassed = (item) => (best(item) ?? 0) >= PASS;
  const next = EXERCISES.find((item) => !isPassed(item)) ?? EXERCISES.at(-1);
  $("next").href = `#/uebung/${next.id}`;
  $("next-name").textContent = next.name;
  $("next-short").textContent = next.detail;
  preview.draw(idleView(next));

  $("tree").replaceChildren(...[null, ...GROUPS.keys()].map((index) => {
    const items = EXERCISES.filter((item) => index === null || item.group === index);
    const button = make("button", { type: "button" },
      make("span", { textContent: index === null ? "Alle Übungen" : GROUPS[index] }),
      make("span", { className: "number", textContent: `${items.filter(isPassed).length}/${items.length}` }));
    button.setAttribute("aria-pressed", index === group);
    button.onclick = () => {
      group = index;
      renderHome();
      $("tree").children[index === null ? 0 : index + 1].focus();
    };
    return button;
  }));

  $("library").replaceChildren(...EXERCISES.filter((item) => group === null || item.group === group).map((item) => {
    const { controls, bars } = facts(item);
    const score = best(item);
    const row = make("tr", { className: item === next ? "current" : "" },
      make("td", {}, shapeOf(item)),
      make("td", {}, make("a", { href: `#/uebung/${item.id}`, textContent: item.name }), make("span", { textContent: item.short })),
      make("td", { textContent: GROUPS[item.group] }),
      make("td", { textContent: controls.join(", ") }),
      make("td", { className: "number", textContent: bars }),
      make("td", { className: `number score${isPassed(item) ? " passed" : ""}` }, score === null ? "–" : String(score), meter(score ?? 0)));
    row.onclick = (event) => event.target.closest("a") || (location.hash = `#/uebung/${item.id}`);
    return row;
  }));
}

// Segmented level display, like the meters on a mixer.
function meter(points) {
  const bar = make("i", { className: "meter" });
  bar.style.setProperty("--points", points);
  return bar;
}

/* ---------- beat packs ---------- */

const PACK_KEY = "dj-coach-pack";
let pack = localStorage.getItem(PACK_KEY) in PACKS ? localStorage.getItem(PACK_KEY) : "house";
const packPeaks = new Map();

function showPeaks() {
  const rate = 22050;
  if (!packPeaks.has(pack)) {
    packPeaks.set(pack, Object.fromEntries(["A", "B"].map((d) => [d, bandPeaks(renderTrack(d, rate, pack), rate)])));
  }
  for (const view of [waves, preview]) {
    view.peaks = packPeaks.get(pack);
    view.draw();
  }
}

function renderPacks() {
  $("packs").replaceChildren(...Object.entries(PACKS).map(([id, { name }]) => {
    const button = make("button", { type: "button", className: "pad", textContent: name, disabled: Boolean(run) });
    button.setAttribute("aria-pressed", id === pack);
    button.onclick = () => {
      pack = id;
      localStorage.setItem(PACK_KEY, id);
      renderPacks();
      setTimeout(showPeaks, 20); // let the pressed pad paint first
    };
    return button;
  }));
}

/* ---------- controls ---------- */

function setControl(key, value, time = performance.now()) {
  known.add(key);
  state[key] = value;
  engine?.apply(state);
  mixer.show(state, playing());
  if (!$("wissen").hidden) touchMap(key);
  if (run) run.log.push({ beat: engine.heardBeat(time), key, value });
  else if (exercise) {
    renderSetup();
    if (!showingResult) waves.draw(idleView(exercise));
  }
}

function press(key, time = performance.now()) {
  if (!$("wissen").hidden) touchMap(key);
  if (!exercise) return;
  if (key === "playA" && !run) begin();
  if (key === "playB" && run) pressB(engine.heardBeat(time));
  if (key === "fx") setControl("fx", state.fx ? 0 : 1, time);
}

function pressB(beat) {
  const { targets, repeats, bFrom = 0, afterStart } = exercise;
  if (!targets || (!repeats && run.starts.size)) return;
  const target = nearest(beat, targets);
  if (run.starts.has(target)) return;
  if (Math.abs(beat - target) > EARLY_LIMIT) return flash("Noch nicht, warte auf den neuen Block");
  const result = scoreStart(beat, target, BPM);
  run.starts.set(target, result);
  // Quantised like a DJ app: B always runs in time, the score uses the real press.
  const startBeat = Math.round(beat);
  engine.startB(startBeat, bFrom);
  run.b = { at: startBeat, from: bFrom };
  if (repeats) run.stopB = startBeat + 8;
  if (afterStart) {
    const plan = afterStart(target);
    run.end = plan.endBeat;
    run.prompts = plan.prompts;
  }
  mixer.show(state, playing());
  flash(result.points >= 90 ? "Genau auf der Eins" : result.text);
}

function flash(text) {
  run.flash = { text, until: engine.heardBeat() + 5 };
}

/* ---------- exercise flow ---------- */

const setupItems = () => exercise.setup.map((item) => ({
  ...item, done: (!hardware || known.has(item.key)) && item.ok(state[item.key]),
}));

function openExercise() {
  $("title").textContent = exercise.name;
  $("detail").textContent = exercise.detail;
  $("steps").replaceChildren(...exercise.steps.map((text) => make("li", { textContent: text })));
  resetControls();
  renderIdle();
}

// Without a controller the coach moves the on-screen controls itself.
function resetControls() {
  state.fx = 0;
  if (!hardware) {
    Object.assign(state, DEFAULTS);
    for (const { key, preset } of exercise.setup) state[key] = preset;
  }
  engine?.apply(state);
  mixer.show(state, playing());
}

// Every control the exercise touches or checks.
const usedControls = ({ setup, prompts = [], targets, startControls = ["playB"] }) => [
  "playA", ...setup.map((item) => item.key), ...prompts.flatMap((p) => p.controls), ...(targets ? startControls : []),
];

const playing = () => ({ A: Boolean(run), B: run ? run.b.parked === undefined : false });

// The decks as they stand before the start.
const idleView = (item) => ({
  beat: item.startBeat,
  state: item === exercise ? state : { ...DEFAULTS, ...Object.fromEntries(item.setup.map((s) => [s.key, s.preset])) },
  b: { parked: item.bRunning ? item.startBeat : (item.bFrom ?? 0) },
  goals: goalsOf(item),
});

async function begin() {
  if (!engine) {
    if (!(await boot()) || hardware) return; // with a controller, check the knobs first
  }
  if (run || engine.ctx.state !== "running") return;
  showingResult = false;
  resetControls();
  if (!setupItems().every((item) => item.done)) return renderIdle();
  engine.load(pack);
  engine.startA(exercise.startBeat);
  if (exercise.bRunning) engine.startB(exercise.startBeat, exercise.startBeat);
  run = {
    initial: { ...state },
    log: [],
    starts: new Map(),
    prompts: exercise.prompts ?? [],
    end: exercise.endBeat,
    stopB: null,
    flash: null,
    b: exercise.bRunning ? { at: exercise.startBeat, from: exercise.startBeat } : { parked: exercise.bFrom ?? 0 },
  };
  renderIdle();
  mixer.show(state, playing());
  $("stage").scrollIntoView({ block: "nearest" });
  requestAnimationFrame(tick);
}

function cancel() {
  engine.stopAll();
  run = null;
  if (exercise) renderIdle();
}

function tick() {
  if (!run) return;
  const beat = engine.heardBeat();
  if (run.stopB !== null && beat >= run.stopB) {
    engine.stop("B");
    run.stopB = null;
    run.b = { parked: exercise.bFrom ?? 0 };
    mixer.show(state, playing());
  }
  if (beat >= run.end) return finish();
  renderCount(beat);
  renderPrompt(beat);
  waves.draw({ beat, state, b: run.b, goals: openGoals() });
  requestAnimationFrame(tick);
}

function finish() {
  const finished = run;
  engine.stopAll();
  run = null;
  showingResult = true;
  // A run without any start of deck B has nothing else to judge.
  const nothing = exercise.targets && !exercise.repeats && !finished.starts.size;
  const { parts, chart } = nothing
    ? { parts: [{ weight: 1, points: 0, texts: ["Deck B wurde nicht gestartet."], tip: "Drück Play auf Deck B, sobald der neue Block beginnt." }] }
    : exercise.judge(finished);
  const points = Math.round(parts.reduce((sum, p) => sum + p.weight * p.points, 0));
  const weakest = parts.reduce((a, b) => (b.points < a.points ? b : a));
  if (points > (best(exercise) ?? -1)) localStorage.setItem(bestKey(exercise), points);

  $("points").replaceChildren(make("strong", { textContent: points }), " von 100", meter(points));
  $("notes").replaceChildren(...parts.flatMap((p) => p.texts).map((text) => make("li", { textContent: text })));
  $("tip").textContent = weakest.points >= 90 ? "Sauber. Wiederhol es, bis es jedes Mal klappt." : weakest.tip;
  if (chart) drawChart(finished, chart);
  hasChart = Boolean(chart);
  renderIdle();
}

/* ---------- rendering ---------- */

const deckOf = ({ name }) => (name.endsWith(" A") ? "a" : name.endsWith(" B") ? "b" : "");

function drawChart({ initial, log }, { from, to, target, lines, ideal }) {
  const x = (beat) => (((beat - from) / (to - from)) * 800).toFixed(1);
  const y = (level) => (143 - Math.min(1, level) * 136).toFixed(1);
  const parts = segments(initial, log, from, to);
  const path = (value) => parts
    .map((p, i) => `${i ? "L" : "M"}${x(p.from)} ${y(value(p.state))}L${x(p.to)} ${y(value(p.state))}`).join("");
  let svg = "";
  for (let b = Math.ceil(from / 4) * 4; b < to; b += 4) svg += `<path class="bar" d="M${x(b)} 0V150"/>`;
  svg += `<path class="target" d="M${x(target)} 0V150"/>`;
  if (ideal) svg += `<path class="ideal" d="${ideal.map(([b, v], i) => `${i ? "L" : "M"}${x(b)} ${y(v)}`).join("")}"/>`;
  for (const line of lines) svg += `<path class="${deckOf(line)}" d="${path(line.value)}"/>`;
  $("chart").innerHTML = svg;
  $("legend").replaceChildren(
    ...lines.map((line) => make("span", { className: deckOf(line), textContent: line.name })),
    ...(ideal ? [make("span", { className: "ideal", textContent: "So wäre es ideal" })] : []),
    make("span", { className: "target", textContent: "Neuer Block" }),
  );
}

function renderSetup() {
  if (run) return;
  const items = setupItems();
  const ready = !engine || !hardware || items.every((item) => item.done);
  $("setup-box").hidden = !hardware || ready;
  $("setup").replaceChildren(...items.map(({ text, done }) =>
    make("li", { textContent: text, className: done ? "ok" : "" })));
  mixer.highlight(hardware ? items.filter((item) => !item.done).map((item) => item.key) : []);
  $("main").disabled = !ready;
  $("main").textContent = !ready ? "Stell erst die Regler ein" : showingResult ? "Noch mal" : "Übung starten";
  if (showingResult) return;
  $("headline").textContent = ready ? "Bereit" : "Regler einstellen";
  $("hint").textContent = ready
    ? hardware ? "Drück Play auf Deck A oder klick auf „Übung starten“." : "Der Coach zählt mit und sagt dir, wann du dran bist."
    : "Die markierten Regler im Mischpult stehen noch falsch. Reagiert einer nicht, beweg ihn kurz.";
}

function renderIdle() {
  const running = Boolean(run);
  renderPacks();
  $("main").dataset.icon = running ? "stop" : "play";
  $("stage").classList.remove("go");
  $("stage").classList.toggle("running", running);
  $("live").hidden = showingResult;
  $("result").hidden = !showingResult;
  $("figure").hidden = !(showingResult && hasChart);
  $("waves").style.visibility = $("figure").hidden ? "" : "hidden";
  $("main").classList.toggle("quiet", running);
  mixer.use(usedControls(exercise), { hardware, caps: exercise.caps });
  mixer.highlight([]);
  mixer.show(state, playing());
  const score = best(exercise);
  $("best").textContent = running || score === null ? "" : `Bestwert ${score}`;
  const following = EXERCISES[EXERCISES.indexOf(exercise) + 1];
  $("following").hidden = !(showingResult && following && score >= PASS);
  if (following) {
    $("following").href = `#/uebung/${following.id}`;
    $("following").textContent = `Weiter: ${following.name}`;
  }
  if (running) {
    $("setup-box").hidden = true;
    $("main").disabled = false;
    $("main").textContent = "Abbrechen";
    return;
  }
  for (const lamp of $("beats").children) lamp.className = "";
  $("bar").textContent = "8 Takte pro Block";
  waves.draw(idleView(exercise));
  renderSetup();
}

function renderCount(beat) {
  if (beat < 0) return;
  const inBlock = Math.floor(beat) % BLOCK;
  const last = inBlock >= BLOCK - 4;
  [...$("beats").children].forEach((lamp, i) => {
    lamp.className = i === inBlock % 4 ? (last ? "on last" : "on") : "";
  });
  $("bar").textContent = `Takt ${Math.floor(inBlock / 4) + 1} von 8`;
}

// Everything still to do, as { beat, action, hint, controls }.
const startGoal = (item, beat) => ({
  beat,
  action: item.startAction ?? "Play auf Deck B",
  hint: item.startHint ?? "Finger auf Play von Deck B.",
  controls: item.startControls ?? ["playB"],
});
function goalsOf(item, prompts = item.prompts ?? [], starts = new Map()) {
  const open = item.targets && (item.repeats || !starts.size) ? item.targets.filter((t) => !starts.has(t)) : [];
  return [...prompts, ...open.map((beat) => startGoal(item, beat))];
}
const openGoals = () => goalsOf(exercise, run.prompts, run.starts);

const nextGoal = (beat) =>
  openGoals().filter((goal) => beat < goal.beat + 3).sort((a, b) => a.beat - b.beat)[0] ?? null;

function renderPrompt(beat) {
  const goal = nextGoal(beat);
  const left = goal ? Math.ceil(goal.beat - beat) : null;
  const go = Boolean(goal) && left <= 0;
  $("stage").classList.toggle("go", go);
  mixer.highlight(goal && left <= 8 ? goal.controls : []);
  let headline = "Gleich kommt die Auswertung";
  let hint = "Lass alles so stehen.";
  if (goal) {
    hint = goal.hint;
    if (go) headline = `Jetzt: ${goal.action}!`;
    else if (left <= 4) headline = `${goal.action} in ${left}`;
    else headline = `${goal.action} in ${Math.ceil(left / 4)} Takten`;
  }
  if (run.flash && beat < run.flash.until) headline = run.flash.text;
  // Only touch the DOM on change, so the live region stays quiet.
  if ($("headline").textContent !== headline) $("headline").textContent = headline;
  if ($("hint").textContent !== hint) $("hint").textContent = hint;
}

/* ---------- start-up ---------- */

function onConnection(status) {
  const was = hardware;
  hardware = status === "connected";
  if (was !== hardware) known.clear();
  $("connection").classList.toggle("on", hardware);
  $("connect").hidden = true;
  $("map-hint").textContent = hardware
    ? "Beweg etwas am FLX4, hier leuchtet es auf."
    : "Klick auf ein Teil, um zu sehen, was es macht.";
  $("connection").textContent = {
    connected: "DDJ-FLX4 verbunden",
    missing: "Kein FLX4 gefunden, du übst mit Maus und Tastatur",
    denied: "Kein MIDI-Zugriff. Erlaube ihn in Chrome links neben der Adresse",
    unsupported: "Dieser Browser liest keine Controller. Nimm Chrome",
  }[status];
  if (was && !hardware && run) cancel();
  if (exercise && !run) renderIdle();
}

let connecting = null;
const connect = () => (connecting ??= connectController({
  onState: onConnection,
  onEvent: (event) =>
    event.type === "button" ? press(event.key, event.time) : setControl(event.key, event.value, event.time),
}));
$("connect").onclick = connect;

let booting = null;
// Needs a click or key press first, browsers do not allow sound before that.
function boot() {
  booting ??= (async () => {
    $("main").disabled = true;
    $("main").textContent = "Lädt …";
    await new Promise((resolve) => setTimeout(resolve, 30)); // let the label paint
    const created = new Engine();
    await created.resume();
    engine = created;
    engine.load(pack);
    engine.apply(state);
    await connect();
    if (exercise) renderIdle();
    return true;
  })();
  return booting;
}

$("main").onclick = () => (run ? cancel() : begin());
$("connection").textContent = "Steck den FLX4 an und schließ rekordbox";

let filterTimer = null;
const step = (key, amount) => () => setControl(key, Math.min(1, Math.max(0, state[key] + amount)));
const KEYS = {
  a: () => press("playA"),
  b: () => press("playB"),
  e: () => press("fx"),
  c: () => setControl("xfade", state.xfade > 0.5 ? 0 : 1),
  x: () => setControl("volA", 0),
  1: () => setControl("lowA", state.lowA > 0.25 ? 0 : 0.5),
  2: () => setControl("lowB", state.lowB > 0.25 ? 0 : 0.5),
  3: () => setControl("highA", state.highA > 0.25 ? 0 : 0.5),
  4: () => setControl("highB", state.highB > 0.25 ? 0 : 0.5),
  5: () => setControl("midA", state.midA > 0.25 ? 0 : 0.5),
  6: () => setControl("midB", state.midB > 0.25 ? 0 : 0.5),
  // Held for four bars, the filter travels exactly from centre to the right.
  f: () => {
    clearInterval(filterTimer);
    filterTimer = setInterval(step("filterA", (0.5 * 0.04 * BPM) / (60 * 16)), 40);
  },
  // Deck B's filter travels from the right back to the centre in eight bars.
  g: () => {
    clearInterval(filterTimer);
    filterTimer = setInterval(() => setControl("filterB", Math.max(0.5, state.filterB - (0.5 * 0.04 * BPM) / (60 * 32))), 40);
  },
  ArrowRight: step("xfade", 0.04),
  ArrowLeft: step("xfade", -0.04),
  ArrowUp: step("volB", 0.04),
  ArrowDown: step("volB", -0.04),
  w: step("volA", 0.04),
  s: step("volA", -0.04),
};
addEventListener("keydown", (event) => {
  if (!exercise || event.metaKey || event.ctrlKey || event.altKey) return;
  if (event.key.startsWith("Arrow") && event.target.type === "range" && !run) return;
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  const action = KEYS[key];
  if (!action || (!run && key !== "a")) return;
  event.preventDefault();
  if (event.repeat && !(key.startsWith("Arrow") || key === "w" || key === "s")) return;
  action();
});
addEventListener("keyup", (event) => {
  if (["f", "g"].includes(event.key?.toLowerCase())) clearInterval(filterTimer);
});
addEventListener("blur", () => clearInterval(filterTimer));

addEventListener("hashchange", route);
route();

// The practice beats take a moment to compute, so the page appears first.
setTimeout(showPeaks, 50);
document.fonts.ready.then(() => {
  waves.draw();
  preview.draw();
});
