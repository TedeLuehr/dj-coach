// Finds the connected controller and turns its messages into events.
import { createDecoder, createLearnedDecoder, profileFor } from "./controllers.js";

const STORE = "dj-coach-controllers";
const learned = () => JSON.parse(localStorage.getItem(STORE) ?? "{}");
export const learnedKeys = (name) => learned()[name] ?? null;
export function storeLearned(name, keys) {
  const all = learned();
  if (keys) all[name] = keys;
  else delete all[name];
  localStorage.setItem(STORE, JSON.stringify(all));
}

// Virtual ports of the operating system are never a controller.
const VIRTUAL = /IAC|MIDI Through|Network|Session \d/i;

// `onState` receives { status, name, has(key) } with the status "connected",
// "unknown" (has to be learned), "missing", "denied" or "unsupported".
export async function connectController({ onEvent, onState }) {
  let listener = null; // gets every raw message while a controller is learned
  let scan = () => {};
  const handle = {
    learn: (callback) => (listener = callback),
    refresh: () => scan(true),
  };
  if (!navigator.requestMIDIAccess) {
    onState({ status: "unsupported" });
    return handle;
  }
  let access;
  try {
    access = await navigator.requestMIDIAccess({ sysex: true });
  } catch {
    try {
      access = await navigator.requestMIDIAccess();
    } catch {
      onState({ status: "denied" });
      return handle;
    }
  }

  let keepAlive = null;
  let current = null;

  scan = (force = false) => {
    const live = (port) => port.state === "connected" && !VIRTUAL.test(port.name ?? "");
    const inputs = [...access.inputs.values()].filter(live);
    const input = inputs.find(({ name }) => learnedKeys(name)) ?? inputs.find(({ name }) => profileFor(name)) ?? inputs[0];
    const output = input && [...access.outputs.values()].find((port) => live(port) && port.name === input.name);
    const id = `${inputs.map((port) => port.id)}/${input?.id}/${output?.id}`;
    if (id === current && !force) return;
    current = id;
    clearInterval(keepAlive);

    const name = input?.name;
    const keys = input && learnedKeys(name);
    const profile = input && profileFor(name);
    const decode = keys ? createLearnedDecoder(keys) : profile ? createDecoder(profile) : null;
    for (const port of inputs) {
      port.onmidimessage = ({ data, timeStamp }) => {
        const time = timeStamp || performance.now();
        if (listener) return listener(port.name, data, time);
        const event = port === input && decode?.(data);
        if (event) onEvent({ ...event, time });
      };
    }
    if (!input) return onState({ status: "missing" });
    if (!decode) return onState({ status: "unknown", name });
    onState({ status: "connected", name, has: keys ? (key) => key in keys : (key) => !profile.lacks?.test(key) });

    if (output && access.sysexEnabled && profile?.query) {
      const query = () => {
        try {
          output.send(profile.query);
        } catch {
          clearInterval(keepAlive); // unplugged; statechange will rescan
        }
      };
      query();
      if (profile.repeat) keepAlive = setInterval(query, profile.repeat);
    }
  };
  access.onstatechange = () => scan();
  scan();
  return handle;
}
