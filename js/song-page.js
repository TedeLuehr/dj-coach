// Page "Eigene Songs": load files, put two on the decks, get mix points.
import { shiftGrid } from "./analyse.js";
import { EXERCISES } from "./exercises.js";
import { addSong, allSongs, audioOf, MAX_GAP, removeSong, retempo, saveSong, seconds, suggestions, tempoGap } from "./songs.js";
import { $, clockTime, make } from "./util.js";

const PAIR_KEY = "dj-coach-pair";
const readPair = () => JSON.parse(localStorage.getItem(PAIR_KEY) ?? "{}");
const writePair = (change) => localStorage.setItem(PAIR_KEY, JSON.stringify({ ...readPair(), ...change }));

// The two chosen songs with the chosen place, or null while something is missing.
export async function currentPair() {
  const songs = await allSongs();
  const { a, b, out } = readPair();
  const [A, B] = [a, b].map((id) => songs.find((song) => song.id === id));
  if (!A || !B) return null;
  const spots = suggestions(A, B);
  const spot = spots.find((s) => s.beat === out) ?? spots.find((s) => s.beat === A.out) ?? spots[0];
  return spot ? { a: A, b: B, out: spot.beat, clear: spot.clear } : null;
}

const number = (value) => value.toLocaleString("de-DE", { maximumFractionDigits: 2 });

/* ---------- listening to the beat grid ---------- */

let check = null; // { context, stop }

// Plays eight bars with a click on every beat, higher on the "one".
async function listen(song, beat, button) {
  const again = check?.button === button;
  check?.stop();
  if (again) return;
  const context = new AudioContext();
  const stop = () => {
    context.close();
    button.textContent = "Mit Klick anhören";
    check = null;
  };
  check = { button, stop };
  button.textContent = "Stopp";
  const { buffer } = await audioOf(song);
  if (check?.button !== button) return;
  const spb = 60 / song.bpm;
  const from = Math.max(0, seconds(song, beat));
  const when = context.currentTime + 0.1;
  const source = new AudioBufferSourceNode(context, { buffer });
  source.connect(new GainNode(context, { gain: 0.5 })).connect(context.destination);
  source.start(when, from, 32 * spb);
  source.onended = () => check?.button === button && stop();
  for (let i = 0; i < 32; i++) {
    const at = when + seconds(song, beat) - from + i * spb;
    if (at < when) continue;
    const click = new OscillatorNode(context, { frequency: i % 4 ? 1100 : 2200 });
    const gain = new GainNode(context, { gain: 0 });
    gain.gain.setValueAtTime(i % 4 ? 0.25 : 0.5, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.05);
    click.connect(gain).connect(context.destination);
    click.start(at);
    click.stop(at + 0.06);
  }
}

/* ---------- decks ---------- */

// The whole song, one bar per beat, with its blocks and the marked places.
function overview(song, marks) {
  const { bass, rest, phase } = song.levels;
  const bars = (list, size) => list.map((v, i) => `M${i + 0.5} ${(30 - v * size).toFixed(1)}V${(30 + v * size).toFixed(1)}`).join("");
  const lines = song.blocks.map(({ beat }) => `M${phase + beat} 0V60`).join("");
  const box = make("div", { className: "overview" });
  box.innerHTML = `<svg viewBox="0 0 ${bass.length} 60" preserveAspectRatio="none" aria-hidden="true">
    <path class="grid" d="${lines}"/><path class="bass" d="${bars(bass, 24)}"/><path class="rest" d="${bars(rest, 13)}"/></svg>`;
  for (const { beat, text } of marks) {
    const mark = make("span", { textContent: text });
    const share = (phase + beat) / bass.length;
    mark.style.left = `${share * 100}%`;
    if (share > 0.85) mark.className = "flip";
    box.append(mark);
  }
  return box;
}

function deckPanel(deck, song, marks, focus) {
  const change = async (next, id) => {
    check?.stop();
    await saveSong(next);
    await renderSongs();
    document.getElementById(id)?.focus();
  };
  const tempo = make("input", { id: `bpm-${deck}`, type: "number", min: 70, max: 190, step: 0.01, value: Number(song.bpm.toFixed(2)) });
  tempo.onchange = async () => {
    const bpm = tempo.valueAsNumber;
    if (bpm >= 70 && bpm <= 190) change(await retempo(song, bpm), tempo.id);
    else tempo.value = Number(song.bpm.toFixed(2));
  };
  const shift = (beats, text, title) => {
    const button = make("button", { type: "button", className: "pad", textContent: text, id: `shift-${deck}${beats}` });
    button.setAttribute("aria-label", title);
    button.onclick = () => change(shiftGrid(song, beats), button.id);
    return button;
  };
  const play = make("button", { type: "button", className: "button second", textContent: "Mit Klick anhören" });
  play.onclick = () => listen(song, focus, play);
  return make("section", { className: `song-deck deck-${deck}` },
    make("div", { className: "song-head" }, make("b", { textContent: deck }), make("h2", { textContent: song.name })),
    overview(song, marks),
    make("div", { className: "grid-tools" },
      make("label", {}, "BPM ", tempo),
      make("span", { className: "shift" }, "Eins verschieben",
        make("span", { className: "switch" },
          shift(-4, "−1 Takt", "Eins einen Takt früher"), shift(-1, "−1 Schlag", "Eins einen Schlag früher"),
          shift(1, "+1 Schlag", "Eins einen Schlag später"), shift(4, "+1 Takt", "Eins einen Takt später"))),
      play),
    ...(song.clarity < 1.8 ? [make("p", { className: "warn", textContent: "Der Beat ist hier schwer zu erkennen. Hör mit Klick nach, ob die Eins stimmt." })] : []));
}

/* ---------- page ---------- */

export async function renderSongs() {
  const songs = await allSongs();
  const { a, b } = readPair();
  const has = (id) => songs.some((song) => song.id === id);
  // Fill empty decks, so two files are enough to begin.
  const deckA = has(a) ? a : songs.find((song) => song.id !== b)?.id;
  const deckB = has(b) ? b : songs.find((song) => song.id !== deckA)?.id;
  if (deckA !== a || deckB !== b) writePair({ a: deckA, b: deckB });

  $("own-table").hidden = !songs.length;
  $("own-songs").replaceChildren(...songs.map((song) => {
    const load = (deck) => {
      const on = song.id === (deck === "A" ? deckA : deckB);
      const button = make("button", { type: "button", className: `load deck-${deck}`, textContent: deck, id: `load-${deck}-${song.id}` });
      button.setAttribute("aria-label", `${song.name} auf Deck ${deck} laden`);
      button.setAttribute("aria-pressed", on);
      button.onclick = async () => {
        const old = { a: deckA, b: deckB };
        const mine = deck === "A" ? "a" : "b";
        const other = deck === "A" ? "b" : "a";
        // A song that is on the other deck swaps places.
        writePair({ [mine]: song.id, [other]: old[other] === song.id ? old[mine] : old[other], out: null });
        await renderSongs();
        document.getElementById(button.id)?.focus();
      };
      return button;
    };
    const remove = make("button", { type: "button", className: "link plain", textContent: "Entfernen" });
    remove.setAttribute("aria-label", `${song.name} aus dem Coach entfernen`);
    remove.onclick = async () => {
      check?.stop();
      await removeSong(song.id);
      renderSongs();
    };
    return make("tr", {},
      make("td", {}, load("A"), load("B")), make("td", { textContent: song.name }),
      make("td", { className: "number", textContent: number(song.bpm) }),
      make("td", { className: "number", textContent: clockTime(song.seconds) }), make("td", {}, remove));
  }));

  const A = songs.find((song) => song.id === deckA);
  const B = songs.find((song) => song.id === deckB);
  $("own-pair").hidden = !(A && B);
  if (!A || !B) return;
  const spots = suggestions(A, B);
  const gap = tempoGap(A, B);
  $("own-decks").replaceChildren(
    deckPanel("A", A, spots.map((s) => ({ beat: s.beat, text: clockTime(seconds(A, s.beat)) })), spots[0]?.beat ?? 0),
    deckPanel("B", B, [{ beat: B.entry, text: B.entry ? "Volle Kraft" : "Einstieg" }], B.entry));
  $("own-tempo").textContent = gap < 0.001 ? "Beide Songs haben dasselbe Tempo."
    : gap > MAX_GAP ? `Die Tempos liegen ${number(gap * 100)} % auseinander. Das klingt verzogen, deshalb nur kurze Übergänge.`
      : `Deck B läuft ${number(gap * 100)} % ${B.bpm > A.bpm ? "langsamer" : "schneller"}, damit es zu Deck A passt.`;
  $("spots").replaceChildren(...spots.map((spot) => {
    const exercise = EXERCISES.find((item) => item.id === spot.exercise);
    const go = make("a", { className: "button second", href: `#/uebung/${exercise.id}`, textContent: "Üben" });
    go.setAttribute("aria-label", `${exercise.name} bei ${clockTime(seconds(A, spot.beat))} üben`);
    go.onclick = () => {
      writePair({ out: spot.beat });
      localStorage.setItem("dj-coach-pack", "songs");
    };
    return make("tr", {},
      make("td", { className: "number", textContent: clockTime(seconds(A, spot.beat)) }),
      make("td", {}, make("strong", { textContent: exercise.name }), make("span", { textContent: exercise.short })),
      make("td", { textContent: spot.reason }), make("td", {}, go));
  }));
  $("no-spots").hidden = spots.length > 0;
}

export const leaveSongs = () => check?.stop();

async function add(files) {
  const status = $("own-status");
  const problems = [];
  for (const file of files) {
    status.textContent = `„${file.name}“ wird untersucht …`;
    try {
      await addSong(file);
    } catch (error) {
      problems.push(`${file.name}: ${error.message}`);
    }
    await renderSongs();
  }
  status.textContent = problems.join(" ");
}

export function setUpSongs() {
  const input = $("own-files");
  input.onchange = async () => {
    await add([...input.files]);
    input.value = "";
  };
  const zone = $("drop");
  zone.ondragover = (event) => {
    event.preventDefault();
    zone.classList.add("over");
  };
  zone.ondragleave = () => zone.classList.remove("over");
  zone.ondrop = (event) => {
    event.preventDefault();
    zone.classList.remove("over");
    add([...event.dataTransfer.files]);
  };
}
