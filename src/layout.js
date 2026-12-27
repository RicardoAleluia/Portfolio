import { sections } from './content';

// World units match GridScan: viewport height = 1, floor at y = -0.5, z goes into the screen.
export const FADE_DEPTH = 3.6;

const FIRST_PORTAL = 2.4;
const SECTION_LENGTH = 2.8;
// One short room: only the first section is laid out (no corridor, no portals, no holograms).
// The rest of the content is still reachable from the terminal and the text mode.
const ROOM_SECTIONS = sections.slice(0, 1);
export const ROOM_DEPTH = 1.7;
// Once the room is real it has a front wall this far behind the start position (GridScan, HoloScene).
export const ROOM_FRONT = -2.35;
// The office is wider and higher than the room of light it grows out of (which fits the window).
// Its size is fixed, so that its grid is too: 5 panels across and 8 along, square (1.42 m).
export const ROOM_HALF = (2.5 * (ROOM_DEPTH - ROOM_FRONT)) / 8;
export const ROOM_HIGH = 1.18;
// The balcony along the right wall: from the wall to its rail.
export const BALCONY = 2.6 / 2.8;

export const layout = ROOM_SECTIONS.map((section, index) => {
  const portal = index === 0 ? null : FIRST_PORTAL + (index - 1) * SECTION_LENGTH;
  const list = (section.items ?? []).slice(0, 5);
  const travel = index === 0 ? 0 : portal + 0.1;
  // Holograms stand in one row a little past the portal; HoloScene spreads them across the free
  // screen space (right of the terminal and the robot) using `slot` / `count`.
  const items = list.map((item, k) => ({
    ...item,
    section: section.id,
    slot: k,
    count: list.length,
    stop: travel,
    portal,
    // Five in a row get crowded: every other one stands a little further back.
    z: portal + 0.8 + (list.length > 4 && k % 2 ? 0.55 : 0)
  }));
  return {
    ...section,
    index,
    portal,
    travel,
    // Section titles hang just ahead of where the camera stops, high up: big and sharp.
    titleZ: travel + 0.6,
    items
  };
});

export const PORTALS = layout.filter(s => s.portal !== null).map(s => s.portal);
export const SHOWCASE = layout.flatMap(s => s.items);
/** Where the room starts to unfold: the last section's portal. */
export const UNFOLD_AT = PORTALS.at(-1);

/** Camera depth for a fractional scroll position measured in sections. */
export const travelAt = f => {
  const max = layout.length - 1;
  if (max < 1) return 0;
  const x = Math.min(max, Math.max(0, f));
  const i = Math.min(max - 1, Math.floor(x));
  return layout[i].travel + (layout[i + 1].travel - layout[i].travel) * (x - i);
};
