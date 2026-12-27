// On-screen copy of the FLX4 mixer. Mirrors the controller when one is
// connected, otherwise it can be used with mouse, touch or keyboard.
const KNOBS = [["high", "HI"], ["mid", "MID"], ["low", "LOW"], ["filter", "CFX"]];
const KEYCAPS = {
  lowA: "1", lowB: "2", highA: "3", highB: "4", midA: "5", midB: "6", volA: "W S", volB: "↑ ↓", filterA: "F", filterB: "G", xfade: "C", fx: "E", playA: "A", playB: "B",
};

const make = (tag, props = {}, ...children) => {
  const element = Object.assign(document.createElement(tag), props);
  element.append(...children);
  return element;
};

export class Mixer {
  // onControl(key, value) for knobs and faders, onPress(key) for buttons.
  constructor(root, { onControl, onPress }) {
    this.items = {};
    this.inputs = {};
    this.onControl = onControl;
    this.onPress = onPress;
    const deck = (d) => make("div", { className: `deck deck-${d}` },
      this.button(`play${d}`, "Play", `Play auf Deck ${d}`));
    const channel = (d) => make("div", { className: `channel deck-${d}` },
      make("div", { className: "knobs" }, ...KNOBS.map(([key, label]) => this.knob(key + d, label, d))),
      this.fader(`vol${d}`, `Fader ${d}`, `Lautstärke-Fader ${d}`));
    root.append(
      deck("A"), channel("A"), channel("B"), deck("B"),
      this.fader("xfade", "Crossfader", "Crossfader"),
      this.button("fx", "Beat FX", "Beat FX ein oder aus"));
  }

  item(key, className, label, control) {
    const cap = make("kbd");
    const element = make("div", { className: `control ${className}` },
      control, make("span", { className: "name" }, label, cap));
    this.items[key] = { element, cap };
    return element;
  }

  range(key, title) {
    const input = make("input", { type: "range", min: 0, max: 1, step: 0.01, value: 0.5 });
    input.setAttribute("aria-label", title);
    input.oninput = () => this.onControl(key, Number(input.value));
    this.inputs[key] = input;
    return input;
  }

  knob(key, label, deck) {
    const input = this.range(key, `${label} ${deck}`);
    const dial = make("span", { className: "dial" }, input, make("i"), make("i", { className: "aim" }));
    // Dragging up or right turns the knob clockwise, as in every DJ program.
    dial.onpointerdown = (event) => {
      if (input.disabled) return;
      event.preventDefault();
      input.focus({ preventScroll: true });
      dial.setPointerCapture(event.pointerId);
      const start = Number(input.value) - (event.clientX - event.clientY) / 160;
      dial.onpointermove = (move) => {
        const value = Math.min(1, Math.max(0, start + (move.clientX - move.clientY) / 160));
        this.onControl(key, value);
      };
      dial.onpointerup = dial.onpointercancel = () => (dial.onpointermove = null);
    };
    dial.ondblclick = () => !input.disabled && this.onControl(key, 0.5);
    return this.item(key, "knob", label, dial);
  }

  fader(key, label, title) {
    return this.item(key, `fader ${key === "xfade" ? "cross" : "upright"}`, label,
      make("span", { className: "track" }, this.range(key, title), make("i", { className: "aim" })));
  }

  button(key, label, title) {
    const button = make("button", { type: "button" });
    button.setAttribute("aria-label", title);
    button.onclick = () => this.onPress(key);
    if (key === "fx") button.textContent = "ON";
    else button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';
    this.inputs[key] = button;
    return this.item(key, `press ${key}`, label, button);
  }

  // Which controls the exercise needs; the rest stays visible but quiet.
  use(keys, { hardware, caps = {} }) {
    for (const [key, { element, cap }] of Object.entries(this.items)) {
      const used = keys.includes(key);
      element.classList.toggle("unused", !used);
      this.inputs[key].disabled = !used || hardware;
      cap.textContent = used && !hardware ? (caps[key] ?? KEYCAPS[key] ?? "") : "";
    }
  }

  // keys: controls to touch next.
  highlight(keys) {
    for (const [key, { element }] of Object.entries(this.items)) {
      element.classList.toggle("wanted", keys.includes(key));
    }
  }

  // targets: { key: value } where each control should stand right now.
  aim(targets) {
    for (const [key, { element }] of Object.entries(this.items)) {
      const value = targets[key];
      element.classList.toggle("aimed", value !== undefined);
      if (value === undefined) continue;
      element.style.setProperty("--aim", value);
      element.style.setProperty("--aim-turn", `${(value - 0.5) * 270}deg`);
    }
  }

  show(state, playing = {}) {
    for (const [key, input] of Object.entries(this.inputs)) {
      if (input.type !== "range") continue;
      const value = state[key];
      if (Number(input.value) !== value) input.value = value;
      input.parentElement.style.setProperty("--turn", `${(value - 0.5) * 270}deg`);
      input.parentElement.style.setProperty("--level", `${value * 270}deg`);
    }
    this.inputs.fx.setAttribute("aria-pressed", Boolean(state.fx));
    for (const deck of ["A", "B"]) this.inputs[`play${deck}`].setAttribute("aria-pressed", Boolean(playing[deck]));
  }
}
