// One shared requestAnimationFrame loop for all overlays. Pauses while the tab is hidden.
const subscribers = new Set();
let raf = 0;

const tick = now => {
  raf = 0;
  if (document.hidden || subscribers.size === 0) return;
  subscribers.forEach(fn => fn(now));
  raf = requestAnimationFrame(tick);
};

const start = () => {
  if (!raf && !document.hidden && subscribers.size) raf = requestAnimationFrame(tick);
};

document.addEventListener('visibilitychange', start);

export function subscribe(fn) {
  subscribers.add(fn);
  start();
  return () => subscribers.delete(fn);
}
