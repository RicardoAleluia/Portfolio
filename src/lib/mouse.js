import { TOUCH } from './tier';

// The mouse, captured to look around the room. Every request goes through here, so that it is only ever held
// while the page is in front of the visitor: Windows shuts the pointer in the page's rectangle, and a capture
// that comes late (another window is in front by then, or the page has let go) would trap it there.
let wanted = false;
// On a phone there is no mouse to capture. What stands for it there is that the visitor is in the room with nothing
// else open: the same calls take it and let it go, with the same event, and Touch.jsx has the fingers do the rest.
let inHand = false;
const hold = on => {
  if (on === inHand) return;
  inHand = on;
  document.dispatchEvent(new Event('pointerlockchange'));
};
/** Whether the room has the mouse (or the fingers): it turns the view and a click goes to what is aimed at. */
export const mouseHeld = () => (TOUCH ? inHand : Boolean(document.pointerLockElement));

// (Driven by a program there is no one at the mouse, and the one trapped would be somebody else's.)
const inFront = () => !navigator.webdriver && !document.hidden && document.hasFocus();

export const releaseMouse = () => {
  if (TOUCH) return hold(false);
  wanted = false;
  if (document.pointerLockElement) document.exitPointerLock?.();
};

export const takeMouse = () => {
  if (TOUCH) return hold(true);
  if (!inFront()) return;
  wanted = true;
  document.documentElement.requestPointerLock?.()?.catch?.(() => {});
};

if (!TOUCH) document.addEventListener('pointerlockchange', () => {
  // Granted after the page let go of it, or left.
  if (document.pointerLockElement ? !wanted || !inFront() : true) releaseMouse();
});
// (Fingers trap nothing: there is no need to let go of them.)
if (!TOUCH) {
  document.addEventListener('visibilitychange', () => document.hidden && releaseMouse());
  window.addEventListener('pagehide', releaseMouse);
  // (Going full screen may take the focus away for an instant.)
  window.addEventListener('blur', () => window.setTimeout(() => document.hasFocus() || releaseMouse(), 150));
}
