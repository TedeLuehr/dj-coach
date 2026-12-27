import { Engine } from "./engine.js";
import { EXERCISES, GROUPS, PASS } from "./exercises.js";
import { connectController } from "./midi.js";
import { Mixer } from "./mixer.js";
import { PLAYLISTS } from "./playlists.js";
import { BLOCK, nearest, scoreStart, segments } from "./scoring.js";
import { BPM, renderTrack } from "./tracks.js";
import { bandPeaks, Waves } from "./waves.js";

const $ = (id) => document.getElementById(id);
const make = (tag, props = {}, ...children) => {
  const element = Object.assign(document.createElement(tag), props);
  element.append(...children);
  return element;
};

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

const bestKey = (item) => `dj-coach-best-${item.id}`;
const best = (item) => {
  const stored = localStorage.getItem(bestKey(item));
  return stored === null ? null : Number(stored);
};

/* ---------- navigation ---------- */

const NAV = [
  { view: "home", href: "#/", name: "Übungen" },
  ...PLAYLISTS.map(({ id, menu }) => ({ view: id, href: `#/playlists/${id}`, name: menu })),
];
$("nav").append(...NAV.map(({ href, name }) => make("a", { href, textContent: name })));

function route() {
  if (run) cancel();
  const [, page, id] = location.hash.split("/");
  exercise = page === "uebung" ? (EXERCISES.find((item) => item.id === id) ?? null) : null;
  const list = page === "playlists" ? (PLAYLISTS.find((item) => item.id === id) ?? PLAYLISTS[0]) : null;
  showingResult = false;
  $("exercise").hidden = !exercise;
  $("playlist").hidden = !list;
  $("home").hidden = Boolean(exercise || list);
  const current = list?.id ?? "home";
  [...$("nav").children].forEach((link, i) => {
    if (NAV[i].view === current) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  document.title = `${exercise?.name ?? list?.name ?? "Übungen"} – DJ-Coach`;
  if (exercise) openExercise();
  else if (list) renderPlaylist(list);
  else renderHome();
  scrollTo(0, 0);
}

// Small picture of a transition: A on top, B below, both by loudness.
function shapeOf({ shape }) {
  const area = (points, sign) => {
    const at = ([x, y]) => `${(x * 160).toFixed(1)} ${(20 + sign * (1 + y * 17)).toFixed(1)}`;
    const edge = (x) => `${(x * 160).toFixed(1)} ${20 + sign}`;
    return `M${edge(points[0][0])}L${points.map(at).join("L")}L${edge(points.at(-1)[0])}Z`;
  };
  const box = make("span", { className: "shape" });
  box.innerHTML = `<svg viewBox="0 0 160 40" preserveAspectRatio="none" aria-hidden="true">
    <path class="a" d="${area(shape.a, -1)}"/><path class="b" d="${area(shape.b, 1)}"/></svg>`;
  return box;
}

function renderHome() {
  const next = EXERCISES.find((item) => (best(item) ?? 0) < PASS) ?? EXERCISES.find((item) => item.id === "full");
  $("next").href = `#/uebung/${next.id}`;
  $("next-name").textContent = next.name;
  $("next-short").textContent = `${next.short}.`;
  preview.draw(idleView(next));
  $("groups").replaceChildren(...GROUPS.map((name, index) =>
    make("section", { className: "group" }, make("h2", { textContent: name }),
      ...EXERCISES.filter((item) => item.group === index).map((item) => {
        const score = best(item);
        return make("a", { className: `row${item === next ? " current" : ""}`, href: `#/uebung/${item.id}` },
          shapeOf(item),
          make("span", { className: "what" }, make("strong", { textContent: item.name }), make("span", { textContent: item.short })),
          make("span", {
            className: `score${score >= PASS ? " passed" : ""}`,
            textContent: score === null ? "Offen" : `${score} Punkte`,
          }));
      }))));
}

function renderPlaylist(list) {
  $("list-name").textContent = list.name;
  $("list-about").textContent = list.about;
  $("list-open").href = list.url;
  const [first, second, why] = list.pair;
  $("songs").replaceChildren(...list.songs.flatMap((s) => {
    const paired = s.title === first || s.title === second;
    const row = make("tr", { className: paired ? "pair" : "" },
      make("td", {}, make("a", { href: s.url, target: "_blank", rel: "noopener", textContent: s.title })),
      make("td", { textContent: s.artist }),
      make("td", { className: "number", textContent: s.length }),
      make("td", { className: "number", textContent: s.bpm }));
    if (s.title !== second) return [row];
    return [row, make("tr", { className: "pair why" },
      make("td", { colSpan: 4, textContent: `Die zwei passen gut zum Üben. ${why}` }))];
  }));
}

/* ---------- controls ---------- */

function setControl(key, value, time = performance.now()) {
  known.add(key);
  state[key] = value;
  engine?.apply(state);
  mixer.show(state, playing());
  if (run) run.log.push({ beat: engine.heardBeat(time), key, value });
  else if (exercise) {
    renderSetup();
    if (!showingResult) waves.draw(idleView(exercise));
  }
}

function press(key, time = performance.now()) {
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
  flash(result.points >= 90 ? "Sitzt!" : result.text);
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

  $("points").firstElementChild.textContent = points;
  $("notes").replaceChildren(...parts.flatMap((p) => p.texts).map((text) => make("li", { textContent: text })));
  $("tip").textContent = weakest.points >= 90 ? "Das war sauber. Mach es gleich noch mal, bis es immer klappt." : weakest.tip;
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
  $("headline").textContent = ready ? "Bereit?" : "Stell deine Regler ein";
  $("hint").textContent = ready
    ? hardware ? "Drück Play auf Deck A oder klick auf „Übung starten“." : "Der Coach zählt mit und sagt dir, wann du dran bist."
    : "Die gelben Regler im Mischpult stehen noch falsch. Reagiert einer nicht, beweg ihn kurz.";
}

function renderIdle() {
  const running = Boolean(run);
  $("stage").classList.remove("go");
  $("stage").classList.toggle("running", running);
  $("live").hidden = showingResult;
  $("result").hidden = !showingResult;
  $("figure").hidden = !(showingResult && hasChart);
  $("waves").style.visibility = $("figure").hidden ? "" : "hidden";
  $("main").classList.toggle("quiet", running);
  mixer.use(usedControls(exercise), { hardware, caps: exercise.id === "echo" ? { volA: "X" } : {} });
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
  $("connection").textContent = {
    connected: "DDJ-FLX4 verbunden",
    missing: "Kein FLX4 gefunden, du übst mit Maus und Tastatur",
    denied: "Kein MIDI-Zugriff. Erlaube ihn in Chrome links neben der Adresse",
    unsupported: "Dieser Browser liest keine Controller. Nimm Chrome",
  }[status];
  if (was && !hardware && run) cancel();
  if (exercise && !run) renderIdle();
}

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
    engine.apply(state);
    await connectController({
      onState: onConnection,
      onEvent: (event) =>
        event.type === "button" ? press(event.key, event.time) : setControl(event.key, event.value, event.time),
    });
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
  // Held for four bars, the filter travels exactly from centre to the right.
  f: () => {
    clearInterval(filterTimer);
    filterTimer = setInterval(step("filterA", (0.5 * 0.04 * BPM) / (60 * 16)), 40);
  },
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
  if (event.repeat && !["ArrowUp", "ArrowDown", "w", "s"].includes(key)) return;
  action();
});
addEventListener("keyup", (event) => {
  if (event.key?.toLowerCase() === "f") clearInterval(filterTimer);
});
addEventListener("blur", () => clearInterval(filterTimer));

addEventListener("hashchange", route);
route();

// The practice beats take a moment to compute, so the page appears first.
setTimeout(() => {
  const rate = 22050;
  const peaks = { A: bandPeaks(renderTrack("A", rate), rate), B: bandPeaks(renderTrack("B", rate), rate) };
  for (const view of [waves, preview]) {
    view.peaks = peaks;
    view.draw();
  }
}, 50);
document.fonts.ready.then(() => {
  waves.draw();
  preview.draw();
});
