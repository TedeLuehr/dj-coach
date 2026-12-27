// Schematic FLX4 with clickable parts. `select(part, deck)` lights one up,
// `touch(key)` does the same for an event from the real controller.
import { PARTS } from "./learn.js";

const deck = (d, x) => `
  <g data-part="loop" data-deck="${d}">${[0, 1, 2].map((i) => `<rect x="${x + 32 + i * 46}" y="34" width="36" height="20" rx="4"/>`).join("")}</g>
  <g data-part="sync" data-deck="${d}"><rect x="${x + 300}" y="34" width="48" height="20" rx="4"/></g>
  <g data-part="jog" data-deck="${d}"><circle cx="${x + 156}" cy="190" r="118"/><circle class="inner" cx="${x + 156}" cy="190" r="84"/><path class="mark" d="M${x + 156} 110v34"/></g>
  <g data-part="tempo" data-deck="${d}"><rect class="slot" x="${x + 320}" y="78" width="8" height="220" rx="4"/><rect x="${x + 304}" y="176" width="40" height="22" rx="4"/></g>
  <g data-part="cue" data-deck="${d}"><circle cx="${x + 58}" cy="368" r="30"/></g>
  <g data-part="play" data-deck="${d}"><circle class="deck-${d}" cx="${x + 58}" cy="446" r="30"/><path class="icon" d="M${x + 50} 432v28l22-14z"/></g>
  <g data-part="pads" data-deck="${d}">${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<rect x="${x + 114 + (i % 4) * 60}" y="${340 + Math.floor(i / 4) * 68}" width="50" height="58" rx="6"/>`).join("")}</g>`;

const knob = (part, d, x, y) => `<g data-part="${part}" data-deck="${d}"><circle cx="${x}" cy="${y}" r="20"/><path class="mark deck-${d}" d="M${x} ${y - 17}v13"/></g>`;
const channel = (d, x) => `
  ${["trim", "high", "mid", "low", "filter"].map((part, i) => knob(part, d, x, 52 + i * 52)).join("")}
  <g data-part="phones" data-deck="${d}"><rect x="${x - 17}" y="292" width="34" height="18" rx="4"/></g>
  <g data-part="vol" data-deck="${d}"><rect class="slot" x="${x - 3}" y="326" width="6" height="104" rx="3"/><rect class="deck-${d}" x="${x - 18}" y="334" width="36" height="20" rx="4"/></g>`;

const SVG = `<svg viewBox="0 0 1000 506" role="group" aria-label="DDJ-FLX4, vereinfacht">
  <rect class="body" x="4" y="4" width="992" height="498" rx="22"/>
  <rect class="mixer" x="380" y="18" width="240" height="470" rx="12"/>
  ${deck("A", 8)}${channel("A", 420)}${channel("B", 500)}
  <g data-part="xfade"><rect class="slot" x="402" y="457" width="118" height="6" rx="3"/><rect x="450" y="443" width="22" height="34" rx="4"/></g>
  <g data-part="browse"><circle cx="578" cy="58" r="24"/><rect x="552" y="96" width="24" height="16" rx="3"/><rect x="580" y="96" width="24" height="16" rx="3"/></g>
  <g data-part="fx"><rect x="552" y="190" width="52" height="24" rx="4"/><circle cx="578" cy="248" r="20"/><rect class="on" x="552" y="284" width="52" height="30" rx="5"/></g>
  ${deck("B", 624)}
</svg>`;

export class ControllerMap {
  constructor(root, onSelect) {
    root.innerHTML = SVG;
    this.groups = [...root.querySelectorAll("[data-part]")];
    this.onSelect = onSelect;
    for (const group of this.groups) {
      const { part, deck: d } = group.dataset;
      group.setAttribute("role", "button");
      group.setAttribute("tabindex", 0);
      group.setAttribute("aria-label", PARTS[part].name + (d ? `, Deck ${d}` : ""));
      group.onclick = () => this.select(part, d);
      group.onkeydown = (event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        this.select(part, d);
      };
    }
  }

  select(part, d) {
    for (const group of this.groups) {
      const on = group.dataset.part === part && (!d || !group.dataset.deck || group.dataset.deck === d);
      group.classList.toggle("lit", on);
      group.setAttribute("aria-pressed", on);
    }
    this.onSelect(part, d);
  }

  touch(key) {
    const part = Object.keys(PARTS).find((id) => PARTS[id].keys?.includes(key));
    if (part) this.select(part, /[AB]$/.test(key) ? key.at(-1) : undefined);
  }
}
