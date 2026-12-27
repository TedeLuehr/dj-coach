// On-screen copy of the mixer. Mirrors the controller when one is
// connected, otherwise it can be used with mouse, touch or keyboard.
const KNOBS = [["high", "HI"], ["mid", "MID"], ["low", "LOW"], ["filter", "CFX"]];
const KEYCAPS = {
  lowA: "1", lowB: "2", highA: "3", highB: "4", midA: "5", midB: "6", volA: "W S", volB: "↑ ↓", filterA: "F", filterB: "G", xfade: "C", fx: "E", playA: "A", playB: "B",
  loopA: "L", loopB: "L", halfA: "K", halfB: "K", tempoA: "R T", tempoB: "R T", jogA: "N M", jogB: "N M",
};

const PADS = [["1", "U"], ["2", "I"], ["3", "O"], ["4", "P"]];
for (const [number, cap] of PADS) for (const d of ["A", "B"]) KEYCAPS[`pad${number}${d}`] = cap;
// Deck controls that only show up in exercises that need them.
const EXTRA = /^(loop|half|pad\d|tempo|jog)[AB]$/;

const make = (tag, props = {}, ...children) => {
  const element = Object.assign(document.createElement(tag), props);
  element.append(...children);
  return element;
};

export class Mixer {
  // onControl(key, value) for knobs and faders, onPress(key) for buttons,
  // onJog(key, ticks) for the jog wheel.
  constructor(root, { onControl, onPress, onJog }) {
    this.root = root;
    this.items = {};
    this.inputs = {};
    this.onControl = onControl;
    this.onPress = onPress;
    this.onJog = onJog;
    const deck = (d) => make("div", { className: `deck deck-${d}` },
      make("div", { className: "extras" },
        this.button(`loop${d}`, "4 Beat/Exit", `Loop auf Deck ${d} ein oder aus`, "4"),
        this.button(`half${d}`, "Halbieren", `Loop auf Deck ${d} halbieren`, "1/2")),
      this.jog(`jog${d}`, d),
      this.fader(`tempo${d}`, "Tempo", `Tempo-Regler ${d}, nach unten schneller`),
      make("div", { className: "extras pads" }, ...PADS.map(([number]) =>
        this.button(`pad${number}${d}`, "", `Pad ${number} auf Deck ${d}`, number))),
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
    const input = make("input", { type: "range", min: 0, max: 1, step: key.startsWith("tempo") ? 0.001 : 0.01, value: 0.5 });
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
    return this.item(key, `fader ${key === "xfade" ? "cross" : key.startsWith("tempo") ? "upright tempo" : "upright"}`, label,
      make("span", { className: "track" }, this.range(key, title), make("i", { className: "aim" })));
  }

  // Two buttons that push or brake the deck, as long as they are held down.
  jog(key, d) {
    const side = (text, ticks, title) => {
      const button = make("button", { type: "button", textContent: text });
      button.setAttribute("aria-label", `${title}, Deck ${d}`);
      let timer = null;
      const end = () => clearInterval(timer);
      button.onpointerdown = () => {
        end();
        this.onJog(key, ticks);
        timer = setInterval(() => this.onJog(key, ticks), 100);
      };
      button.onpointerup = button.onpointerleave = button.onpointercancel = button.onblur = end;
      button.onclick = (event) => event.detail === 0 && this.onJog(key, ticks); // keyboard
      return button;
    };
    const buttons = [side("−", -10, "Jogwheel bremsen"), side("+", 10, "Jogwheel anschieben")];
    this.inputs[key] = { set disabled(off) { for (const button of buttons) button.disabled = off; } };
    return this.item(key, "jog", "Jogwheel", make("span", { className: "bend" }, ...buttons));
  }

  button(key, label, title, face) {
    const button = make("button", { type: "button" });
    button.setAttribute("aria-label", title);
    button.onclick = () => this.onPress(key);
    if (face) button.textContent = face;
    else if (key === "fx") button.textContent = "ON";
    else button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';
    this.inputs[key] = button;
    return this.item(key, `press ${face ? "square" : key}`, label, button);
  }

  // Which controls the exercise needs; the rest stays visible but quiet.
  // Positions come from the controller where it `provides` them; buttons work
  // on screen as well.
  use(keys, { provides, caps = {} }) {
    for (const [key, { element, cap }] of Object.entries(this.items)) {
      const used = keys.includes(key);
      element.classList.toggle("unused", !used);
      if (EXTRA.test(key)) element.hidden = !used;
      this.inputs[key].disabled = !used || (this.inputs[key].type === "range" && provides(key));
      cap.textContent = used && !provides(key) ? (caps[key] ?? KEYCAPS[key] ?? "") : "";
    }
  }

  // keys: controls to touch, `now` or in a moment. With `focus` everything
  // else steps back, so it is clear what to leave alone.
  highlight(keys, { now = true, focus = false } = {}) {
    this.root.classList.toggle("focus", focus);
    for (const [key, { element }] of Object.entries(this.items)) {
      element.classList.toggle("wanted", now && keys.includes(key));
      element.classList.toggle("soon", !now && keys.includes(key));
    }
  }

  // keys: controls that are off although the exercise does not use them.
  warn(keys) {
    for (const [key, { element }] of Object.entries(this.items)) element.classList.toggle("stray", keys.includes(key));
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

  // `cues` holds the hot cues per deck; their pads are lit.
  show(state, playing = {}, cues = {}) {
    for (const [key, input] of Object.entries(this.inputs)) {
      if (input.type !== "range") continue;
      const value = state[key];
      if (Number(input.value) !== value) input.value = value;
      input.parentElement.style.setProperty("--turn", `${(value - 0.5) * 270}deg`);
      input.parentElement.style.setProperty("--level", `${value * 270}deg`);
    }
    this.inputs.fx.setAttribute("aria-pressed", Boolean(state.fx));
    for (const deck of ["A", "B"]) {
      this.inputs[`play${deck}`].setAttribute("aria-pressed", Boolean(playing[deck]));
      this.inputs[`loop${deck}`].setAttribute("aria-pressed", state[`loop${deck}`] > 0);
      this.inputs[`loop${deck}`].textContent = state[`loop${deck}`] || 4;
      for (const [number] of PADS) this.inputs[`pad${number}${deck}`].setAttribute("aria-pressed", cues[deck]?.[number] !== undefined);
    }
  }
}
