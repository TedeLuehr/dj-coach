// Own songs: kept in this browser only (IndexedDB), never uploaded anywhere.
// The upper half is pure logic, the lower half storage and decoding.
import { analyse } from "./analyse.js";

const BLOCK = 32;
const HISTORY = 96; // beats of waveform kept before the exercise's beat 0
const CLEAR = 0.1; // change in power that you can hear without counting

/* ---------- logic ---------- */

export const seconds = (song, beat) => song.grid + (beat * 60) / song.bpm;
// How much faster or slower deck B has to run to match deck A.
export const tempoGap = (a, b) => Math.abs(a.bpm / b.bpm - 1);
export const MAX_GAP = 0.08;

const REASONS = {
  drop: "Song A verliert hier Kraft. Platz für Song B.",
  rise: "Song A würde hier lauter werden. Stattdessen kommt Song B.",
  even: "Hier beginnt ein neuer Block, ohne große Änderung.",
};
const kind = (drop) => (drop > CLEAR ? "drop" : drop < -CLEAR ? "rise" : "even");

// Up to four places in song A that suit a transition, each with an exercise.
export function suggestions(a, b) {
  const ranked = [...a.outs].sort((x, y) => (y.beat === a.out) - (x.beat === a.out) || Math.abs(y.drop) - Math.abs(x.drop) || y.beat - x.beat);
  const used = new Set();
  return ranked.slice(0, 4).map(({ beat, drop }) => {
    const long = a.beats - beat >= 104;
    const what = kind(drop);
    // Tempos too far apart must not overlap for long.
    const fitting = tempoGap(a, b) > MAX_GAP ? ["echo", "filter", "cut"]
      : what === "drop" ? [...(long && b.entry > 0 ? ["full"] : []), "blend", "filter", "echo"]
        : what === "rise" ? ["cut", "tease", "filter"]
          : [...(long ? ["eq3"] : []), "swap", "blend", "filter"];
    const exercise = fitting.find((id) => !used.has(id)) ?? fitting[0];
    used.add(exercise);
    return { beat, exercise, clear: what !== "even", reason: REASONS[what] };
  }).sort((x, y) => x.beat - y.beat);
}

// Which beat of each song is beat 0 of the exercise. The exercise's first block
// border (beat 32) lands on `out`. Long transitions begin with B's intro, quick
// ones where B has full power.
export function origins(item, b, out) {
  const long = item.afterStart || item.repeats || item.bIntro;
  const entry = long ? 0 : b.entry;
  return { A: out - BLOCK, B: Math.max(0, entry - (item.bRunning ? BLOCK : (item.bFrom ?? 0))) };
}

// Samples from second `from` on, padded with silence outside the song.
export function excerpt(samples, rate, from, length) {
  const out = new Float32Array(Math.round(length * rate));
  const start = Math.round(from * rate);
  const head = Math.max(0, -start);
  const part = samples.subarray(Math.max(0, start), Math.max(0, start + out.length));
  if (head < out.length) out.set(part.subarray(0, out.length - head), head);
  return out;
}

/* ---------- storage ---------- */

const request = (r) => new Promise((resolve, reject) => {
  r.onsuccess = () => resolve(r.result);
  r.onerror = () => reject(r.error);
});
let database = null;
const store = async (mode) => {
  database ??= (() => {
    const opening = indexedDB.open("dj-coach", 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore("songs", { keyPath: "id", autoIncrement: true });
    return request(opening);
  })();
  return (await database).transaction("songs", mode).objectStore("songs");
};

export const allSongs = async () => request((await store("readonly")).getAll());
export const saveSong = async (song) => request((await store("readwrite")).put(song));
export const removeSong = async (id) => {
  decoded.delete(id);
  return request((await store("readwrite")).delete(id));
};

/* ---------- decoding ---------- */

const RATE = 44100;
const decoded = new Map(); // id -> { buffer, mono }, only the last few songs

async function decode(blob) {
  const context = new OfflineAudioContext(1, 1, RATE);
  const buffer = await context.decodeAudioData(await blob.arrayBuffer());
  // Half the rate is plenty for analysis and drawing.
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
  const mono = new Float32Array(buffer.length >> 1);
  for (const channel of channels) {
    for (let i = 0; i < mono.length; i++) mono[i] += (channel[2 * i] + channel[2 * i + 1]) / (2 * channels.length);
  }
  return { buffer, mono };
}

export async function audioOf(song) {
  if (!decoded.has(song.id)) {
    decoded.set(song.id, await decode(song.blob));
    if (decoded.size > 3) decoded.delete(decoded.keys().next().value);
  }
  return decoded.get(song.id);
}

// Reads a file and stores it. Throws with a readable message if it is no use.
export async function addSong(file) {
  let audio;
  try {
    audio = await decode(file);
  } catch {
    throw new Error("Diese Datei lässt sich nicht abspielen. Nimm MP3, M4A oder WAV.");
  }
  if (audio.buffer.duration < 60) throw new Error("Zu kurz. Der Song muss mindestens eine Minute lang sein.");
  const song = {
    name: file.name.replace(/\.[^.]+$/, ""),
    blob: new Blob([await file.arrayBuffer()], { type: file.type }),
    ...analyse(audio.mono, RATE / 2),
  };
  song.id = await saveSong(song);
  decoded.set(song.id, audio);
  return song;
}

export async function retempo(song, bpm) {
  const { mono } = await audioOf(song);
  return { ...song, ...analyse(mono, RATE / 2, bpm) };
}

// Everything the engine and the waveform need to play an exercise with two songs.
export async function prepare(item, a, b, out, peaksOf) {
  const zero = origins(item, b, out);
  const decks = {};
  const peaks = {};
  for (const [name, song] of [["A", a], ["B", b]]) {
    const { buffer, mono } = await audioOf(song);
    const start = seconds(song, zero[name]);
    decks[name] = { buffer, bpm: song.bpm, zero: start };
    const spb = 60 / song.bpm;
    peaks[name] = peaksOf(excerpt(mono, RATE / 2, start - HISTORY * spb, (HISTORY + 224) * spb), RATE / 2, song.bpm, -HISTORY);
  }
  return { decks, peaks, zero };
}
