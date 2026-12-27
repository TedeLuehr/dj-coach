// Do two tempos fit, and what has to happen at the tempo fader? Pure logic.
import { TEMPO_RANGE } from "./transport.js";

const format = (x) => x.toFixed(1).replace(".", ",");

// `now` is playing, `next` is adjusted to it. Songs at half or double tempo
// share their beat, so 87 fits 174.
export function tempoAdvice(now, next) {
  if (!(now >= 60 && now <= 200 && next >= 60 && next <= 200)) return null;
  const factor = [1, 2, 0.5].reduce((a, b) => (Math.abs(now / (next * b) - 1) < Math.abs(now / (next * a) - 1) ? b : a));
  const change = now / (next * factor) - 1;
  const size = Math.abs(change);
  const move = size < 0.0005 ? "Beide sind gleich schnell, der Tempo-Regler bleibt in der Mitte."
    : `Stell den neuen Song auf ${change > 0 ? "+" : "−"}${format(size * 100)} %, also den Regler ${change > 0 ? "zu dir" : "von dir weg"}.`;
  const double = factor === 1 ? "" : ` Der eine Song läuft ${factor === 2 ? "halb" : "doppelt"} so schnell, die Schläge treffen sich trotzdem.`;
  if (size <= 0.03) return { fits: "gut", change, text: `Passt gut. ${move}${double}`, exercise: "full" };
  if (size <= TEMPO_RANGE) return { fits: "knapp", change, text: `Geht noch. ${move}${double} Schalte in rekordbox MASTER TEMPO ein, sonst klingen Stimmen höher oder tiefer.`, exercise: "blend" };
  if (size <= 0.1) return { fits: "kaum", change, text: `Besser nicht lange mischen, der Unterschied liegt bei ${format(size * 100)} %. Wechsel kurz und hart.`, exercise: "cut" };
  return { fits: "nicht", change, text: "Zu weit auseinander. Lass den alten Song im Echo ausklingen und starte den neuen in seinem eigenen Tempo.", exercise: "echo" };
}
