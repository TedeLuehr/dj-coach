export const $ = (id) => document.getElementById(id);

export const make = (tag, props = {}, ...children) => {
  const element = Object.assign(document.createElement(tag), props);
  element.append(...children);
  return element;
};

export const bestKey = (item) => `dj-coach-best-${item.id}`;
export const best = (item) => {
  const stored = localStorage.getItem(bestKey(item));
  return stored === null ? null : Number(stored);
};
