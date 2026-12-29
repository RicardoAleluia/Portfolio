import { TOUCH } from './tier';

// The whole screen for the room, on a phone: on its side the browser's bars would take a good part of what little height
// there is. Most browsers give it when asked. On an iPhone none does: there the bars only go when the page is scrolled
// down, as in any other, and that has to be done by a finger (Swipe, in Sideways.jsx).

export const PHONE = TOUCH && Math.min(window.screen.width, window.screen.height) < 600;
const page = document.documentElement;
/** Whether this browser gives the whole screen when asked. */
export const CAN_FILL = Boolean(page.requestFullscreen);
// (Opened from the home screen there are no bars at all.)
const alone = window.navigator.standalone === true || window.matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;

const sideways = () => window.innerWidth > window.innerHeight;
// (It can only be done with the whole screen, and never on an iPhone.)
export const turnScreen = async () => window.screen.orientation.lock('landscape');

/** Takes the whole screen, if it isn't taken; on its side a phone is then kept so. (From a touch, or as the phone turns.) */
export const fill = async () => {
  if (!CAN_FILL) return;
  try {
    if (!document.fullscreenElement) await page.requestFullscreen({ navigationUI: 'hide' });
    if (PHONE && sideways()) await turnScreen();
  } catch {
    // (Refused: it is asked for again at the next touch.)
  }
};

/** Whether there are bars, on a phone on its side, that only scrolling takes away. */
export const barsShown = () => PHONE && !CAN_FILL && !alone && sideways() && window.innerHeight < Math.min(window.screen.width, window.screen.height) * 0.92;
