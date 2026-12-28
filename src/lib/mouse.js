// The mouse, captured to look around the room. Every request goes through here, so that it is only ever held
// while the page is in front of the visitor: Windows shuts the pointer in the page's rectangle, and a capture
// that comes late (another window is in front by then, or the page has let go) would trap it there.
let wanted = false;
// (Driven by a program there is no one at the mouse, and the one trapped would be somebody else's.)
const inFront = () => !navigator.webdriver && !document.hidden && document.hasFocus();

export const releaseMouse = () => {
  wanted = false;
  if (document.pointerLockElement) document.exitPointerLock?.();
};

export const takeMouse = () => {
  if (!inFront()) return;
  wanted = true;
  document.documentElement.requestPointerLock?.()?.catch?.(() => {});
};

document.addEventListener('pointerlockchange', () => {
  // Granted after the page let go of it, or left.
  if (document.pointerLockElement ? !wanted || !inFront() : true) releaseMouse();
});
document.addEventListener('visibilitychange', () => document.hidden && releaseMouse());
window.addEventListener('pagehide', releaseMouse);
// (Going full screen may take the focus away for an instant.)
window.addEventListener('blur', () => window.setTimeout(() => document.hasFocus() || releaseMouse(), 150));
