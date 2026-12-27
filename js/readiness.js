// Which position every audible control must have before an exercise starts, and
// which ones are off while it runs. Without this a filter left open by the last
// exercise would quietly spoil the next one.
import { planOf } from "./exercises.js";

const NAMES = { low: "LOW-Regler", mid: "MID-Regler", high: "HI-Regler", filter: "Filter-Regler (CFX)" };

// The exercise's own setup plus the neutral position of everything else that
// can be heard. `neutral` marks the ones the exercise itself does not mention.
export function checksFor(item) {
  const decks = item.bRunning || item.targets ? ["A", "B"] : ["A"];
  const listed = new Set(item.setup.map(({ key }) => key));
  const rest = decks.flatMap((d) => Object.entries(NAMES).map(([band, name]) => ({
    key: band + d, preset: 0.5, neutral: true, text: `${name} ${d} in die Mitte`,
    ok: band === "filter" ? (v) => v > 0.44 && v < 0.56 : (v) => v > 0.42 && v < 0.6,
  })));
  return [...item.setup, ...rest.filter(({ key }) => !listed.has(key))];
}

// Controls that are off although the exercise never asks to move them.
export function straysOf(item, state) {
  const moved = new Set(planOf(item).flatMap((goal) => goal.controls));
  return checksFor(item).filter(({ key, ok }) => !moved.has(key) && !ok(state[key]));
}
