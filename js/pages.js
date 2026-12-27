// Plan, knowledge and music pages. Everything here is content; the practice
// flow lives in app.js.
import { ControllerMap } from "./controller-map.js";
import { EXERCISES, PASS } from "./exercises.js";
import {
  CUE_KINDS, CUE_PLAN, LOOP_RULES, LOOP_SIZES, MATCH_STEPS, PARTS, PLAN, PREPARE, PROBLEMS, SONG, TEMPO_RULES, TERMS,
} from "./learn.js";
import { bridge, PLAYLISTS } from "./playlists.js";
import { leaveSongs, renderSongs } from "./song-page.js";
import { tempoAdvice } from "./tempo-check.js";
import { $, make, top } from "./util.js";

const find = (id) => EXERCISES.find((item) => item.id === id);
const practise = (id) => make("a", { className: "link", href: `#/uebung/${id}`, textContent: find(id).name });

/* ---------- plan ---------- */

const PLAN_KEY = "dj-coach-plan";
const ticked = () => new Set(JSON.parse(localStorage.getItem(PLAN_KEY) ?? "[]"));
// Exercises tick themselves off once passed; the other tasks are ticked by hand.
const isDone = (task, manual) => (task.exercise ? (top(find(task.exercise)) ?? 0) >= PASS : manual.has(task.id));

export function renderPlan() {
  const manual = ticked();
  const tasks = PLAN.flatMap((week) => week.tasks);
  const done = tasks.filter((task) => isDone(task, manual)).length;
  $("plan-sum").textContent = `${done} von ${tasks.length} Aufgaben geschafft. Drei- bis viermal pro Woche 20 Minuten reichen.`;
  const currentWeek = PLAN.find((week) => week.tasks.some((task) => !isDone(task, manual)));
  $("weeks").replaceChildren(...PLAN.map((week) => {
    const list = make("ul");
    for (const task of week.tasks) {
      const ready = isDone(task, manual);
      const row = make("li", { className: ready ? "done" : "" });
      if (task.exercise) {
        const score = top(find(task.exercise));
        row.append(make("i", { className: "tick" }), make("span", {}, practise(task.exercise), ` ${find(task.exercise).short}`),
          make("span", { className: "state", textContent: score === null ? "" : `${score} Punkte` }));
      } else {
        const box = make("input", { type: "checkbox", checked: ready });
        box.onchange = () => {
          const now = ticked();
          if (box.checked) now.add(task.id);
          else now.delete(task.id);
          localStorage.setItem(PLAN_KEY, JSON.stringify([...now]));
          renderPlan();
          $("weeks").querySelector(`[data-task="${task.id}"]`)?.focus();
        };
        box.dataset.task = task.id;
        row.append(make("label", {}, box, make("i", { className: "tick" }), make("span", { textContent: task.text })));
      }
      list.append(row);
    }
    return make("section", { className: `week${week === currentWeek ? " current" : ""}` },
      make("div", {}, make("h2", { textContent: week.name }), make("p", { textContent: week.goal })), list);
  }));
}

/* ---------- knowledge ---------- */

let map = null;
export const touchMap = (key) => map?.touch(key);

function showPart(id, deck) {
  const part = PARTS[id];
  $("part").replaceChildren(
    make("h3", { textContent: part.name + (deck ? ` (Deck ${deck})` : "") }),
    make("p", { textContent: part.text }),
    make("p", { className: "tip", textContent: part.tip }),
    ...(part.exercise ? [make("p", {}, "Dazu passt: ", practise(part.exercise))] : []));
}

const TOPICS = {
  controller: "Controller", vorbereiten: "Songs vorbereiten", loops: "Loops", tempo: "Tempo", hilfe: "Probleme", begriffe: "Begriffe",
};

function tabs(root, base, entries, current) {
  root.replaceChildren(...entries.map(([id, name]) => {
    const link = make("a", { href: `#/${base}/${id}`, textContent: name });
    if (id === current) link.setAttribute("aria-current", "page");
    return link;
  }));
}

const row = (cells) => make("tr", {}, ...cells.map((cell) => make("td", { className: typeof cell === "number" ? "number" : "" }, cell instanceof Node ? cell : String(cell))));
const lines = (id, texts) => $(id).replaceChildren(...texts.map((text) => make("li", { textContent: text })));

function checkTempo() {
  const advice = tempoAdvice(Number($("tempo-now").value), Number($("tempo-next").value));
  $("tempo-result").replaceChildren(...(advice ? [advice.text, " Dazu passt: ", practise(advice.exercise)] : ["Trag zwei Tempos zwischen 60 und 200 BPM ein."]));
}

export function renderKnowledge(id) {
  const topic = id in TOPICS ? id : "controller";
  tabs($("topics"), "wissen", Object.entries(TOPICS), topic);
  for (const section of $("wissen").querySelectorAll("[data-topic]")) section.hidden = section.dataset.topic !== topic;
  fillKnowledge();
}

function fillKnowledge() {
  if (map) return;
  $("cue-plan").replaceChildren(...CUE_PLAN.map(row));
  $("cue-kinds").replaceChildren(...CUE_KINDS.map(row));
  $("loop-sizes").replaceChildren(...LOOP_SIZES.map(([size, sound, use, exercise]) => row([size, sound, use, practise(exercise)])));
  lines("prepare", PREPARE);
  lines("loop-rules", LOOP_RULES);
  lines("match-steps", MATCH_STEPS);
  lines("tempo-rules", TEMPO_RULES);
  $("tempo-check").oninput = checkTempo;
  $("tempo-check").onsubmit = (event) => event.preventDefault();
  checkTempo();
  map = new ControllerMap($("map"), showPart);
  map.select("low", "A");

  const total = SONG.reduce((sum, item) => sum + item.bars, 0);
  $("song").replaceChildren(...SONG.map(({ name, bars, level, text, cue }) => {
    const bar = make("div", { className: "bars" });
    for (let i = 0; i < bars; i++) {
      const line = make("i");
      line.style.height = `${level * (72 + ((i * 37) % 29))}%`;
      bar.append(line);
    }
    const item = make("li", { className: /tro$/.test(name) ? "mix" : "" }, bar,
      make("strong", {}, ...(cue ? [make("b", { className: "cue", textContent: cue, title: `Hot Cue ${cue}` })] : []), name),
      make("span", { textContent: text }));
    item.style.flexGrow = bars / total;
    return item;
  }));

  $("problems").replaceChildren(...PROBLEMS.map(({ sound, why, fix, exercise }) =>
    make("details", { name: "problem" }, make("summary", { textContent: sound }),
      make("p", {}, make("strong", { textContent: why }), ` ${fix}`),
      ...(exercise ? [make("p", {}, "Üben: ", practise(exercise))] : []))));

  $("terms").replaceChildren(...TERMS.flatMap(([term, text]) =>
    [make("div", {}, make("dt", { textContent: term }), make("dd", { textContent: text }))]));
  $("term-search").oninput = (event) => {
    const query = event.target.value.trim().toLowerCase();
    let hits = 0;
    for (const row of $("terms").children) {
      row.hidden = !row.textContent.toLowerCase().includes(query);
      hits += !row.hidden;
    }
    $("no-terms").hidden = hits > 0;
  };
}

/* ---------- music ---------- */

export function renderMusic(id) {
  const own = { id: "eigene", name: "Eigene Songs", menu: "Eigene Songs" };
  const list = [own, ...PLAYLISTS].find((item) => item.id === id) ?? own;
  $("own").hidden = list !== own;
  $("playlist").hidden = list === own;
  tabs($("lists"), "musik", [own, ...PLAYLISTS].map((item) => [item.id, item.menu]), list.id);
  leaveSongs();
  if (list === own) {
    renderSongs();
    return list;
  }
  $("list-name").textContent = list.name;
  $("list-about").textContent = list.about;
  const [first, second, why] = list.pair;
  $("pair").textContent = `Zum Anfangen: „${first}“ und „${second}“. ${why}`;
  $("songs").replaceChildren(...list.songs.map((s, i) => {
    const next = list.songs[i + 1];
    return make("tr", { className: s.title === first || s.title === second ? "pair" : "" },
      make("td", { className: "number", textContent: s.bpm }),
      make("td", {}, make("a", { href: s.url, target: "_blank", rel: "noopener", textContent: s.title }), make("span", { textContent: s.artist })),
      make("td", { className: "number", textContent: s.length }),
      make("td", {}, ...(next ? [practise(bridge(s, next, list.pair))] : ["Ende des Sets"])));
  }));
  return list;
}
