// Decodes DDJ-FLX4 MIDI messages into deck/control events.
// Controller numbers cross-checked against the open Mixxx mapping.

const DECK_CC = { 0x13: "vol", 0x0f: "low", 0x0b: "mid", 0x07: "high" };
const DECK_NOTES = { 0x0b: "play", 0x0c: "cue" };
const MIXER_CHANNEL = 6;
const MIXER_CC = { 0x1f: "xfade", 0x17: "filterA", 0x18: "filterB" };
const BEAT_FX_ON = 0x47; // on channel 4 or 5, depending on the FX channel switch
const LSB_OFFSET = 0x20;

// Asks the controller for its current knob positions; also a keep-alive.
export const POSITION_QUERY = [
  0xf0, 0x00, 0x40, 0x05, 0x00, 0x00, 0x04, 0x05, 0x00, 0x50, 0x02, 0xf7,
];

export function createDecoder() {
  const raw = new Map();

  // Returns {type:"control", key, value 0..1}, {type:"button", key} or null.
  return function decode([status, number, value]) {
    const kind = status & 0xf0;
    const channel = status & 0x0f;
    const deck = channel === 0 ? "A" : channel === 1 ? "B" : null;

    if (kind === 0x90 && deck && value > 0 && DECK_NOTES[number]) {
      return { type: "button", key: DECK_NOTES[number] + deck };
    }
    if (kind === 0x90 && (channel === 4 || channel === 5) && number === BEAT_FX_ON && value > 0) {
      return { type: "button", key: "fx" };
    }
    if (kind !== 0xb0) return null;

    const keyFor = (cc) => {
      if (deck && DECK_CC[cc]) return DECK_CC[cc] + deck;
      if (channel === MIXER_CHANNEL && MIXER_CC[cc]) return MIXER_CC[cc];
      return null;
    };
    const msbKey = keyFor(number);
    const lsbKey = keyFor(number - LSB_OFFSET);
    const key = msbKey ?? lsbKey;
    if (!key) return null;

    const parts = raw.get(key) ?? { msb: null, lsb: 0 };
    if (msbKey) parts.msb = value;
    else parts.lsb = value;
    raw.set(key, parts);
    if (parts.msb === null) return null;
    return { type: "control", key, value: ((parts.msb << 7) | parts.lsb) / 16383 };
  };
}

// Connects to the controller. `onState` receives "connected", "missing",
// "denied" or "unsupported".
export async function connectController({ onEvent, onState }) {
  if (!navigator.requestMIDIAccess) return onState("unsupported");
  let access;
  try {
    access = await navigator.requestMIDIAccess({ sysex: true });
  } catch {
    try {
      access = await navigator.requestMIDIAccess();
    } catch {
      return onState("denied");
    }
  }

  const isFlx4 = (port) => /FLX4/i.test(port.name ?? "");
  let keepAlive = null;
  let connectedId = null;

  const scan = () => {
    const live = (port) => isFlx4(port) && port.state === "connected";
    const input = [...access.inputs.values()].find(live);
    const output = [...access.outputs.values()].find(live);
    const id = input ? `${input.id}/${output?.id}` : null;
    if (id === connectedId) return;
    connectedId = id;
    clearInterval(keepAlive);
    if (!input) return onState("missing");

    const decode = createDecoder();
    input.onmidimessage = (message) => {
      const event = decode(message.data);
      if (event) onEvent({ ...event, time: message.timeStamp || performance.now() });
    };
    onState("connected");
    if (output && access.sysexEnabled) {
      const query = () => {
        try {
          output.send(POSITION_QUERY);
        } catch {
          clearInterval(keepAlive); // unplugged; statechange will rescan
        }
      };
      query();
      keepAlive = setInterval(query, 200);
    }
  };
  access.onstatechange = scan;
  scan();
  if (!connectedId) onState("missing");
}
