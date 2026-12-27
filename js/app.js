import { Engine } from "./engine.js";
import { asPlayed, cue, EXERCISES, facts, goalsOf, GROUPS, ideal, LEVELS, paceOf, PASS, planOf, stepsAhead } from "./exercises.js";
import { setUpLearning, showDevice, stop as stopLearning } from "./learn-page.js";
import { connectController } from "./midi.js";
import { Mixer } from "./mixer.js";
import { checksFor, straysOf } from "./readiness.js";
import { currentPair, leaveSongs, setUpSongs } from "./song-page.js";
import { prepare, seconds } from "./songs.js";
import { renderKnowledge, renderMusic, renderPlan, touchMap } from "./pages.js";
import { BLOCK, nearest, scoreStart, segments } from "./scoring.js";
import { BPM, clock, PACKS, renderTrack } from "./tracks.js";
import { phase, pitch } from "./transport.js";
import { $, best, bestKey, clockTime, make, top } from "./util.js";
import { bandPeaks, Waves } from "./waves.js";

const DEFAULTS = {
  volA: 1, volB: 1, lowA: 0.5, lowB: 0.5, midA: 0.5, midB: 0.5, highA: 0.5, highB: 0.5,
  filterA: 0.5, filterB: 0.5, xfade: 0.5,
  tempoA: 0.5, tempoB: 0.5,
};
// Not positions of a control but what the buttons switched on; every run starts afresh.
const SWITCHES = { fx: 0, loopA: 0, loopB: 0, jumpA: 0, cue1A: 0, cue2A: 0, cue3A: 0, cue4A: 0, phaseB: 0 };
const BEATS_PER_TICK = 0.002; // how far one tick of the jog wheel pushes a deck
const EARLY_LIMIT = 12; // presses further from the target than this are ignored

let engine = null;
let hardware = false;
let device = { status: "waiting" }; // see connectController
let exercise = null; // as played with the current setting for two hands
let level = Math.min(3, Math.max(1, Number(localStorage.getItem("dj-coach-level")) || 1));
let together = localStorage.getItem("dj-coach-together") === "1"; // both hands at once
let run = null; // current attempt, null while idle
let showingResult = false;
let hasChart = false;
const state = { ...DEFAULTS, ...SWITCHES };
const known = new Set(); // controls whose physical position has been reported
// Does the position of this control come from the controller?
const provides = (key) => hardware && device.has(key);
const mixer = new Mixer($("mixer"), {
  onControl: (key, value) => setControl(key, value),
  onPress: (key) => press(key),
  onJog: (key, ticks) => jog(key, ticks),
});
const waves = new Waves($("waves"));
const preview = new Waves($("preview"));

/* ---------- navigation ---------- */

const TITLES = { home: "Üben", exercise: "Üben", plan: "Lernplan", wissen: "Wissen", musik: "Musik" };

function route() {
  if (run) cancel();
  const [, page, id] = location.hash.split("/");
  const found = page === "uebung" && EXERCISES.find((item) => item.id === id);
  exercise = found ? asPlayed(found, together) : null;
  leaveSongs();
  stopLearning();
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
  if (view === "wissen") renderKnowledge(id);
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
  const isPassed = (item) => (top(item) ?? 0) >= PASS;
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
    const { controls } = facts(item);
    const row = make("tr", { className: item === next ? "current" : "" },
      make("td", {}, shapeOf(item)),
      make("td", {}, make("a", { href: `#/uebung/${item.id}`, textContent: item.name }), make("span", { textContent: item.short })),
      make("td", { textContent: GROUPS[item.group] }),
      make("td", { textContent: controls.join(", ") }),
      ...LEVELS.map((_, i) => {
        const score = best(item, i + 1);
        return make("td", { className: `number score${score >= PASS ? " passed" : ""}` }, score === null ? "–" : String(score), meter(score ?? 0));
      }));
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
const storedPack = () => {
  const stored = localStorage.getItem(PACK_KEY);
  return stored in PACKS || stored === "songs" ? stored : "house";
};
let pack = storedPack();
let pair = null; // own songs on the decks, once loaded
let loading = null; // promise of the current preparation
const packPeaks = new Map();

function peaksOf(id) {
  const rate = 22050;
  if (!packPeaks.has(id)) {
    packPeaks.set(id, Object.fromEntries(["A", "B"].map((d) => [d, bandPeaks(renderTrack(d, rate, id), rate)])));
  }
  return packPeaks.get(id);
}

function showPeaks() {
  preview.peaks = peaksOf(pack in PACKS ? pack : "house");
  preview.draw();
  if (pack in PACKS) waves.peaks = preview.peaks;
  waves.draw();
}

// Cuts both songs so that the exercise's block border lands on the mix point.
function loadPair() {
  const item = exercise;
  pair = null;
  waves.peaks = null;
  loading = (async () => {
    const chosen = await currentPair();
    if (!chosen) {
      pack = "house";
      localStorage.setItem(PACK_KEY, pack);
      showPeaks();
      return;
    }
    const ready = await prepare(item, chosen.a, chosen.b, chosen.out, bandPeaks);
    if (exercise !== item || pack !== "songs") return;
    pair = { ...chosen, ...ready };
    waves.peaks = ready.peaks;
  })().finally(() => {
    if (exercise === item && !run) {
      loading = null;
      renderIdle();
    }
  });
}

function renderPacks() {
  const text = pack !== "songs" ? "" : !pair ? "Songs werden geladen …"
    : `A: ${pair.a.name}, Übergang bei ${clockTime(seconds(pair.a, pair.out))}. B: ${pair.b.name}.`;
  $("pair-now").replaceChildren(text, ...(pair && !run ? [" ", make("a", { className: "link", href: "#/musik/eigene", textContent: "Ändern" })] : []));
  $("packs").replaceChildren(...[...Object.entries(PACKS), ["songs", { name: "Eigene Songs" }]].map(([id, { name }]) => {
    const button = make("button", { type: "button", className: "pad", textContent: name, disabled: Boolean(run) });
    button.setAttribute("aria-pressed", id === pack);
    button.onclick = async () => {
      if (id === "songs" && !(await currentPair())) {
        location.hash = "#/musik/eigene";
        return;
      }
      pack = id;
      localStorage.setItem(PACK_KEY, id);
      if (id === "songs") loadPair();
      renderIdle();
      setTimeout(showPeaks, 20); // let the pressed pad paint first
    };
    return button;
  }));
}

const original = () => EXERCISES.find((item) => item.id === exercise.id);

// Opens the exercise again after a setting has changed.
function replay() {
  exercise = asPlayed(original(), together);
  showingResult = false;
  openExercise();
}

function renderLevels() {
  $("levels").replaceChildren(...LEVELS.map(({ name }, i) => {
    const button = make("button", { type: "button", className: "pad", textContent: name, disabled: Boolean(run) });
    button.setAttribute("aria-pressed", i + 1 === level);
    button.onclick = () => {
      level = i + 1;
      localStorage.setItem("dj-coach-level", level);
      replay();
      $("levels").children[i].focus();
    };
    return button;
  }));
  $("level-text").textContent = LEVELS[level - 1].text;

  $("hands-box").hidden = !original().guided;
  $("hands").replaceChildren(...["Nacheinander", "Gleichzeitig"].map((name, i) => {
    const button = make("button", { type: "button", className: "pad", textContent: name, disabled: Boolean(run) });
    button.setAttribute("aria-pressed", together === (i === 1));
    button.onclick = () => {
      together = i === 1;
      localStorage.setItem("dj-coach-together", i);
      replay();
      $("hands").children[i].focus();
    };
    return button;
  }));
  $("hands-text").textContent = together ? "Beide Hände arbeiten zusammen, wie im Club." : "Immer nur ein Regler, dazwischen hast du mindestens einen Takt Zeit.";
}

/* ---------- controls ---------- */

function setControl(key, value, time = performance.now()) {
  known.add(key);
  state[key] = value;
  engine?.apply(state);
  if (run?.used.has(key)) {
    if (key === "tempoA") engine.setMaster(pitch(value));
    if (key === "tempoB" && run.b.parked === undefined) engine.setRate(rateOfB());
  }
  showMixer();
  if (!$("wissen").hidden) touchMap(key);
  if (run) run.log.push({ beat: engine.heardBeat(time), key, value });
  else if (exercise) {
    renderSetup();
    if (!showingResult) waves.draw(idleView(exercise));
  }
}

const showMixer = () => mixer.show(state, playing(), run?.cues ?? exercise?.cues);
const rateOfB = () => (exercise.ratio ?? 1) * (run.used.has("tempoB") ? pitch(state.tempoB) : 1);

function press(key, time = performance.now()) {
  if (!$("wissen").hidden) touchMap(key);
  if (!exercise) return;
  if (key === "playA" && !run) begin();
  if (key === "fx") return setControl("fx", state.fx ? 0 : 1, time);
  if (!run) return;
  const beat = engine.heardBeat(time);
  const [, name, deck] = key.match(/^(\w+)([AB])$/) ?? [];
  if ((exercise.startControls ?? ["playB"]).includes(key)) pressB(beat);
  else if (key === "playB" && exercise.targets) flash("Hier startest du B mit Pad 2, nicht mit Play.");
  else if (!run.used.has(key)) return;
  else if (name === "loop") loop(deck, state[key] ? 0 : 4, beat, time);
  else if (name === "half" && state[`loop${deck}`] > 0.25) loop(deck, state[`loop${deck}`] / 2, beat, time);
  else if (name.startsWith("pad")) pressPad(deck, name.at(-1), beat, time);
}

// Everything on the beat, as with quantise switched on in rekordbox. The score
// still uses the moment of the press.
function loop(deck, length, beat, time) {
  if (deck === "B" && run.b.parked !== undefined) return;
  engine.loop(deck, Math.round(beat), length);
  setControl(`loop${deck}`, length, time);
}

function pressPad(deck, number, beat, time) {
  const cues = (run.cues[deck] ??= {});
  if (exercise.pads === "set") {
    if (cues[number] !== undefined) return;
    cues[number] = Math.round(run.a.songAt(beat));
    setControl(`cue${number}${deck}`, 1, time);
  } else if (cues[number] !== undefined) {
    engine.jump(deck, Math.round(beat), cues[number]);
    setControl(`jump${deck}`, Number(number), time);
  }
}

// Pads in BEAT LOOP mode: the same size again leaves the loop.
function beatLoop(key, length, time) {
  if (!$("wissen").hidden) touchMap(key);
  if (run?.used.has(key)) loop(key.at(-1), state[key] === length ? 0 : length, engine.heardBeat(time), time);
}

function jog(key, ticks) {
  if (!$("wissen").hidden) touchMap(key);
  if (run?.used.has(key)) engine.nudge(ticks * BEATS_PER_TICK);
}

function pressB(beat) {
  const { targets, repeats, bFrom = 0, afterStart } = exercise;
  if (!targets || (!repeats && run.starts.size)) return;
  const target = nearest(beat, targets);
  if (run.starts.has(target)) return;
  if (Math.abs(beat - target) > EARLY_LIMIT) return flash("Zu früh, das zählt noch nicht. Warte auf den neuen Block.");
  const result = scoreStart(beat, target, clock.bpm);
  run.starts.set(target, result);
  // Quantised like a DJ app: B always runs in time, the score uses the real press.
  const startBeat = Math.round(beat);
  run.b = engine.startB(startBeat, bFrom);
  if (repeats) run.stopB = startBeat + 8;
  if (afterStart) {
    const plan = afterStart(target);
    run.end = plan.endBeat;
    run.prompts = plan.prompts;
  }
  showMixer();
  if (level < 3) flash(result.points >= 90 ? "Play war genau auf der Eins." : `Play: ${result.text}`);
}

function flash(text) {
  run.flash = { text, until: engine.heardBeat() + 5 };
}

/* ---------- exercise flow ---------- */

// A neutral control that was never reported cannot spoil the sound: the coach
// plays it in the middle until it moves.
const setupItems = () => checksFor(exercise).map((item) => {
  const silent = provides(item.key) && !known.has(item.key) && !item.neutral;
  return { ...item, silent, done: !silent && item.ok(state[item.key]) };
});

function openExercise() {
  $("title").textContent = exercise.name;
  $("detail").textContent = exercise.detail;
  $("steps").replaceChildren(...(exercise.steps?.map((text) => make("li", { textContent: text }))
    ?? planOf(exercise).map((goal) => make("li", {}, make("span", { className: "when", textContent: goal.when }),
      make("span", { textContent: goal.action }), make("span", { className: "pace", textContent: paceOf(goal) })))));
  $("steps").classList.toggle("plan", !exercise.steps);
  resetControls();
  pack = storedPack();
  if (pack === "songs") loadPair();
  else showPeaks();
  renderIdle();
}

// What no controller provides, the coach moves on screen itself.
function resetControls() {
  Object.assign(state, SWITCHES, exercise.initial);
  const start = { ...DEFAULTS, ...Object.fromEntries(exercise.setup.map(({ key, preset }) => [key, preset])) };
  for (const [key, value] of Object.entries(start)) if (!provides(key)) state[key] = value;
  engine?.apply(state);
  showMixer();
}

// Every control the exercise touches or checks.
const usedControls = (item) => ["playA", ...item.setup.map(({ key }) => key), ...planOf(item).flatMap((goal) => goal.controls)];

const playing = () => ({ A: Boolean(run), B: run ? run.b.parked === undefined : false });

// The decks as they stand before the start.
const idleView = (item) => ({
  beat: item.startBeat,
  state: item === exercise ? state : { ...DEFAULTS, ...Object.fromEntries(item.setup.map((s) => [s.key, s.preset])) },
  a: { parked: item.startBeat },
  b: { parked: item.bLoop?.start ?? (item.bRunning ? item.startBeat : (item.bFrom ?? 0)) },
  cues: item.cues,
  goals: item === exercise && level === 3 ? [] : goalsOf(item),
  plain: item === exercise && level === 3,
});

// Hot cues that come with the exercise. In a short own song they move forward
// until at least two blocks are left to play.
function cuesFor({ cues = {} }) {
  const result = structuredClone(cues);
  if (!pair || pack !== "songs") return result;
  for (const [deck, song] of [["A", pair.a], ["B", pair.b]]) {
    const last = BLOCK * Math.floor((song.beats - pair.zero[deck] - 2 * BLOCK) / BLOCK);
    for (const [number, beat] of Object.entries(result[deck] ?? {})) result[deck][number] = Math.max(0, Math.min(beat, last));
  }
  return result;
}

async function begin() {
  if (!engine) {
    if (!(await boot()) || hardware) return; // with a controller, check the knobs first
  }
  if (loading) await loading;
  if (!exercise || run || engine.ctx.state !== "running") return;
  showingResult = false;
  resetControls();
  if (!setupItems().every((item) => item.done)) return renderIdle();
  if (exercise.vary) exercise = { ...exercise, ...exercise.vary() }; // new tempo, new offsets
  if (pair && pack === "songs") engine.loadSongs(pair.decks);
  else engine.load(pack);
  engine.apply(state);
  // Without help and with an audible change ahead, A plays up to two more
  // blocks, so waiting for the change beats counting from the start.
  const spare = pair && pack === "songs" && pair.clear && level === 3 && !exercise.exact ? Math.min(2, Math.floor(pair.zero.A / BLOCK)) : 0;
  const { startBeat, bRunning, bLoop, bFrom = 0, resync, kicks = [] } = exercise;
  run = {
    initial: { ...state },
    log: [],
    starts: new Map(),
    used: new Set(usedControls(exercise)),
    prompts: exercise.prompts ?? [],
    end: exercise.endBeat,
    stopB: null,
    flash: null,
    strays: new Map(), // controls that were off on the side
    listen: spare > 0, // several blocks may pass before the right one
    cues: cuesFor(exercise),
    // Moments at which the coach puts deck B back on the beat or out of step.
    pushes: [
      ...(resync ? Array.from({ length: Math.floor((resync[1] - resync[0]) / 16) + 1 }, (_, i) => [resync[0] + 16 * i, 0]) : []),
      ...kicks,
    ].sort((a, b) => a[0] - b[0]),
    a: engine.startA(startBeat - BLOCK * Math.floor(Math.random() * (spare + 1))),
    b: { parked: bFrom },
  };
  if (run.used.has("tempoA")) engine.setMaster(pitch(state.tempoA));
  if (bRunning) run.b = engine.startB(startBeat, bLoop?.start ?? startBeat, { rate: rateOfB(), loop: bLoop ?? null });
  renderIdle();
  showMixer();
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
    showMixer();
  }
  if (beat >= run.end) return finish();
  while (run.pushes.length && beat >= run.pushes[0][0]) {
    const [, offset] = run.pushes.shift();
    const now = engine.beat;
    engine.jump("B", now, now + offset);
  }
  if (exercise.tracksPhase) {
    state.phaseB = phase(run.b.songAt(beat), beat);
    run.log.push({ beat, key: "phaseB", value: state.phaseB });
  }
  renderBpm();
  renderCount(beat);
  renderPrompt(beat);
  waves.draw({ beat, state, a: run.a, b: run.b, cues: run.cues, goals: level < 3 ? openGoals() : [], plain: level === 3 });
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
  if (points > (best(exercise, level) ?? -1)) localStorage.setItem(bestKey(exercise, level), points);

  $("points").replaceChildren(make("strong", { textContent: points }), " von 100", meter(points));
  $("notes").replaceChildren(...parts.flatMap((p) => p.texts).map((text) => make("li", { textContent: text })),
    ...(finished.strays.size ? [make("li", { textContent: `Unterwegs verstellt, das hat man gehört: ${[...finished.strays.values()].join(", ")}.` })] : []));
  $("tip").textContent = weakest.points < 90 ? weakest.tip
    : level < 3 ? `Sauber. Stell als Nächstes auf „${LEVELS[level].name}“.`
      : "Sauber, und das ganz ohne Hilfe.";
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
  const open = engine && hardware ? setupItems().filter((item) => !item.done) : [];
  const ready = !open.length;
  $("setup-box").hidden = ready;
  $("setup-why").textContent = open.some((item) => item.neutral)
    ? "Manche Regler stehen noch von vorher verstellt. So würde es komisch klingen."
    : "So müssen die Regler am Anfang stehen.";
  $("setup").replaceChildren(...open.map(({ text, silent }) => make("li", { textContent: silent ? `${text} (kurz bewegen)` : text })));
  mixer.highlight(open.map((item) => item.key));
  mixer.aim(Object.fromEntries(open.map((item) => [item.key, item.preset])));
  $("main").disabled = !ready || Boolean(loading);
  $("main").textContent = loading ? "Lädt …" : !ready ? "Stell erst die Regler ein" : showingResult ? "Noch mal" : "Übung starten";
  if (showingResult) return;
  $("headline").textContent = ready ? "Bereit" : "Regler einstellen";
  $("hint").textContent = ready
    ? hardware ? "Drück Play auf Deck A oder klick auf „Übung starten“." : LEVELS[level - 1].text
    : `Noch ${open.length === 1 ? "ein Regler" : `${open.length} Regler`}. Der gelbe Strich zeigt, wohin.`;
}

function renderIdle() {
  const running = Boolean(run);
  renderBpm();
  renderPacks();
  renderLevels();
  $("count").classList.toggle("off", level === 3);
  $("then").textContent = "";
  $("stage").classList.remove("off-key");
  $("pace").hidden = true;
  $("progress").style.setProperty("--done", 0);
  markSteps(-1);
  mixer.warn([]);
  $("main").dataset.icon = running ? "stop" : "play";
  $("stage").classList.remove("go");
  $("stage").classList.toggle("running", running);
  $("guide").classList.toggle("running", running);
  $("live").hidden = showingResult;
  $("result").hidden = !showingResult;
  $("figure").hidden = !(showingResult && hasChart);
  $("waves").style.visibility = $("figure").hidden ? "" : "hidden";
  $("main").classList.toggle("quiet", running);
  mixer.use(usedControls(exercise), { provides, caps: exercise.caps });
  mixer.highlight([]);
  mixer.aim({});
  showMixer();
  const score = best(exercise, level);
  $("best").textContent = running || score === null ? "" : `Bestwert ${score}`;
  const following = EXERCISES[EXERCISES.findIndex((item) => item.id === exercise.id) + 1];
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

// Tempo of both decks. Where it has to be found by ear, B's stays hidden.
function renderBpm() {
  const own = pair && pack === "songs" ? pair.decks.A.bpm : BPM;
  const a = run ? clock.bpm : own;
  const b = exercise.ratio ? (run && level < 3 ? a * rateOfB() : null) : a;
  for (const [id, bpm] of [["bpm-a", a], ["bpm-b", b]]) {
    const text = bpm === null ? "?" : bpm.toFixed(1).replace(".", ",");
    if ($(id).textContent !== text) $(id).textContent = text;
  }
}

function renderCount(beat) {
  const inBlock = ((Math.floor(beat) % BLOCK) + BLOCK) % BLOCK;
  const last = inBlock >= BLOCK - 4;
  [...$("beats").children].forEach((lamp, i) => {
    lamp.className = i === inBlock % 4 ? (last ? "on last" : "on") : "";
  });
  $("bar").textContent = `Takt ${Math.floor(inBlock / 4) + 1} von 8`;
}

const openGoals = () => goalsOf(exercise, run.prompts, run.starts);

const bars = (beats) => {
  const n = Math.ceil(beats / 4);
  return `${n} ${n === 1 ? "Takt" : "Takten"}`;
};
const wait = (goal, beat) => {
  const left = Math.ceil(goal.beat - beat);
  return left <= 4 ? `in ${left}` : `in ${bars(left)}`;
};

const over = () => ({
  headline: exercise.targets && !run.starts.size ? "Deck B wurde nicht gestartet" : "Geschafft",
  hint: "Gleich kommt die Auswertung.", then: "",
});

// One thing at a time: the headline is the step at hand, below it how to do it,
// and one quiet line says what follows.
const say = (goal) => goal.live?.(state) ?? goal.hint;

function guide(beat) {
  const { now, next, later } = cue(stepsAhead(exercise, run.prompts, run.starts, beat), beat);
  // A slow move is settled two beats before the next step gets the headline.
  const soon = next && now?.until && next.beat - beat <= 2;
  if (now && !soon) {
    const rest = now.until ? now.until - beat : 0;
    return {
      go: true, goal: now,
      headline: `Jetzt: ${now.action}`,
      hint: rest > 4 ? `${say(now)} Noch ${Math.ceil(rest / 4)} Takte.` : now.until ? `${say(now)} Noch ${Math.ceil(rest)}.` : now.hint,
      then: next ? `Danach ${wait(next, beat)}: ${next.action}` : "Danach bist du fertig.",
    };
  }
  if (!next) return { ...over() };
  return {
    goal: next, headline: `${next.action} ${wait(next, beat)}`, hint: next.hint,
    then: later ? `Danach: ${later.action}` : "",
  };
}

// Ticks off the list of steps while the exercise runs. -1 clears it.
function markSteps(index) {
  if (exercise.steps) return;
  [...$("steps").children].forEach((item, i) => {
    item.classList.toggle("done", i < index);
    if (i === index) item.setAttribute("aria-current", "step");
    else item.removeAttribute("aria-current");
  });
}

function currentStep(goal, beat) {
  const { targets = [] } = exercise;
  const start = run.starts.size ? [...run.starts.keys()][0] : targets.find((target) => beat < target + 2) ?? targets.at(-1);
  const plan = planOf(exercise, start);
  return goal ? plan.findIndex((step) => step.beat === goal.beat && step.action === goal.action) : plan.length;
}

function renderPrompt(beat) {
  let view;
  if (level === 1) view = guide(beat);
  else if (level === 2) {
    const { now, next } = cue(stepsAhead(exercise, run.prompts, run.starts, beat), beat);
    const goal = now ?? next;
    view = goal
      ? { goal, headline: goal.action, hint: goal.live ? goal.hint : `${goal.when}. Zähl selbst mit.`, then: "" }
      : { ...over() };
  } else view = { headline: "Du bist dran", hint: exercise.exact ? "Hör genau hin. Der Ablauf steht unten." : run.listen ? "Warte, bis sich Song A hörbar verändert. Dort beginnt dein Block." : "Warte auf den nächsten neuen Block. Der Ablauf steht unten.", then: "" };

  const { goal, go = false } = view;
  const guided = level === 1 && goal;
  $("stage").classList.toggle("go", go);
  mixer.highlight(guided ? goal.controls : [], { now: go, focus: Boolean(guided) });
  mixer.aim(guided && (go || goal.beat - beat <= 8) ? (goal.live ? goal.to : ideal(goal, Math.max(beat, goal.beat))) : {});
  if (level < 3) markSteps(currentStep(goal, beat));
  $("pace").hidden = !goal;
  if (goal && $("pace").textContent !== paceOf(goal)) $("pace").textContent = paceOf(goal);
  // How far a slow move should have come by now.
  $("progress").style.setProperty("--done", go && goal.until ? Math.min(1, (beat - goal.beat) / (goal.until - goal.beat)) : 0);

  const strays = straysOf(exercise, state);
  for (const { key, text } of strays) run.strays.set(key, text.replace(/ (in die|ganz) .*/, ""));
  mixer.warn(strays.map(({ key }) => key));
  const flashing = run.flash && beat < run.flash.until;
  $("stage").classList.toggle("off-key", strays.length > 0 && !flashing);
  if (flashing) view.then = run.flash.text;
  else if (strays.length) view.then = `Klingt gerade komisch: ${strays.map(({ text }) => text).join(", ")}.`;
  // Only touch the DOM on change, so the live region stays quiet.
  for (const [id, text] of [["headline", view.headline], ["hint", view.hint], ["then", view.then]]) {
    if ($(id).textContent !== text) $(id).textContent = text;
  }
}

/* ---------- start-up ---------- */

function onConnection(now) {
  const was = hardware;
  device = now;
  hardware = device.status === "connected";
  known.clear();
  Object.assign(state, DEFAULTS);
  $("connection").classList.toggle("on", hardware);
  $("connect").hidden = true;
  $("map-hint").textContent = hardware
    ? "Beweg etwas an deinem Controller, hier leuchtet es auf."
    : "Klick auf ein Teil, um zu sehen, was es macht.";
  $("connection").replaceChildren({
    connected: `${device.name} verbunden`,
    unknown: make("a", { className: "link", href: "#/wissen/controller", textContent: `${device.name} einmal anlernen` }),
    missing: "Kein Controller gefunden, du übst mit Maus und Tastatur",
    denied: "Kein MIDI-Zugriff. Erlaube ihn in Chrome links neben der Adresse",
    unsupported: "Dieser Browser liest keine Controller. Nimm Chrome",
  }[device.status]);
  showDevice(device);
  if (was && run) cancel();
  if (exercise && !run) {
    resetControls();
    renderIdle();
  }
}

let connecting = null;
const connect = () => (connecting ??= connectController({
  onState: onConnection,
  onEvent: (event) =>
    ({
      button: () => press(event.key, event.time),
      control: () => setControl(event.key, event.value, event.time),
      jog: () => jog(event.key, event.value),
      beatloop: () => beatLoop(event.key, event.value, event.time),
    })[event.type](),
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
    engine.load(pack in PACKS ? pack : "house");
    engine.apply(state);
    await connect();
    if (exercise) renderIdle();
    return true;
  })();
  return booting;
}

$("main").onclick = () => (run ? cancel() : begin());
$("connection").textContent = "Steck deinen Controller an und schließ rekordbox";

let filterTimer = null;
const lasting = (key, usual) => {
  const goal = planOf(exercise).find((g) => g.until && g.controls.includes(key));
  return goal ? goal.until - goal.beat : usual;
};
const step = (key, amount) => () => setControl(key, Math.min(1, Math.max(0, state[key] + amount)));
// One key serves both decks; the exercise decides which one is meant.
const mine = (name) => ["A", "B"].map((d) => name + d).find((key) => run?.used.has(key));
const forMine = (name, action) => () => mine(name) && action(mine(name));
const HELD = ["w", "s", "r", "t", "n", "m"]; // these repeat while held down
const KEYS = {
  l: forMine("loop", press),
  k: forMine("half", press),
  u: forMine("pad1", press),
  i: forMine("pad2", press),
  o: forMine("pad3", press),
  p: forMine("pad4", press),
  r: forMine("tempo", (key) => step(key, -0.004)()),
  t: forMine("tempo", (key) => step(key, 0.004)()),
  n: forMine("jog", (key) => jog(key, -10)),
  m: forMine("jog", (key) => jog(key, 10)),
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
  // Held down, the filters travel exactly as long as the exercise wants.
  f: () => {
    clearInterval(filterTimer);
    filterTimer = setInterval(step("filterA", (0.5 * 0.04 * clock.bpm) / (60 * lasting("filterA", 16))), 40);
  },
  g: () => {
    clearInterval(filterTimer);
    filterTimer = setInterval(() => setControl("filterB", Math.max(0.5, state.filterB - (0.5 * 0.04 * clock.bpm) / (60 * lasting("filterB", 32)))), 40);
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
  if (event.repeat && !(key.startsWith("Arrow") || HELD.includes(key))) return;
  action();
});
addEventListener("keyup", (event) => {
  if (["f", "g"].includes(event.key?.toLowerCase())) clearInterval(filterTimer);
});
addEventListener("blur", () => clearInterval(filterTimer));

setUpSongs();
setUpLearning(connect);
addEventListener("hashchange", route);
route();

// The practice beats take a moment to compute, so the page appears first.
setTimeout(showPeaks, 50);
document.fonts.ready.then(() => {
  waves.draw();
  preview.draw();
});
