export const $ = (id) => document.getElementById(id);

export const make = (tag, props = {}, ...children) => {
  const element = Object.assign(document.createElement(tag), props);
  element.append(...children);
  return element;
};

// Best scores are kept per level. Level 1 has the key of the first versions,
// which knew no levels, so older scores stay valid.
export const bestKey = (item, level) => `dj-coach-best-${item.id}${level > 1 ? `-${level}` : ""}`;
export const best = (item, level) => {
  const stored = localStorage.getItem(bestKey(item, level));
  return stored === null ? null : Number(stored);
};
export const top = (item) => {
  const scores = [1, 2, 3].map((level) => best(item, level)).filter((score) => score !== null);
  return scores.length ? Math.max(...scores) : null;
};

export const clockTime = (seconds) => {
  const whole = Math.max(0, Math.round(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
};
