// One shared requestAnimationFrame loop for all overlays. Pauses while the tab is hidden.
const subscribers = new Set();
let raf = 0;

const tick = now => {
  raf = 0;
  if (document.hidden || subscribers.size === 0) return;
  // (The next frame comes whatever happens in this one: what fails once must not stop the picture for good.)
  raf = requestAnimationFrame(tick);
  subscribers.forEach(fn => {
    try {
      fn(now);
    } catch (error) {
      reportError(error);
    }
  });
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
