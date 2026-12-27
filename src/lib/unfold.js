/**
 * Choreography of the room unfolding at the end of the tunnel, shared by GridScan (shader walls,
 * floor shock waves, camera, fog) and HoloScene (falling panels, stars, the robot's gaze).
 *
 * `t` is seconds into the sequence (0..UNFOLD_TIME). Playing it backwards raises the walls again.
 * Order: the back wall first, then the side walls 250–300 ms apart, the ceiling last (it lifts away).
 */
const FALL = 1.6; // seconds for a wall to fall flat
const BOUNCE = 0.6; // the little rebound after it hits the floor
const FADE = 0.12; // GridScan hands the wall over to HoloScene's panel during this time
const BOUNCE_ANGLE = (2.5 * Math.PI) / 180;

export const WALLS = { back: 0, left: 0.3, right: 0.55, ceiling: 0.95 };
export const UNFOLD_TIME = WALLS.ceiling + FALL + BOUNCE + 0.1;
export const LANDINGS = ['back', 'left', 'right'].map(name => ({ name, at: WALLS[name] + FALL }));

const clamp01 = v => Math.min(1, Math.max(0, v));
// Pulls back a little before going: the hesitation before the fall.
const easeInBack = u => {
  const c1 = 1.5;
  return (c1 + 1) * u * u * u - c1 * u * u;
};
const smooth = u => u * u * (3 - 2 * u);

/** Angle of a wall (0 = upright, PI/2 = flat on the floor), with the rebound after landing. */
export const wallAngle = (name, t) => {
  const local = t - WALLS[name];
  if (local <= 0) return 0;
  if (local < FALL) return easeInBack(local / FALL) * (Math.PI / 2);
  const v = clamp01((local - FALL) / BOUNCE);
  return Math.PI / 2 - BOUNCE_ANGLE * Math.abs(Math.sin(v * Math.PI * 2)) * (1 - v) ** 1.5;
};

/** How far the ceiling has lifted away (0..1), with the same hesitation. */
export const ceilingLift = t => {
  const u = clamp01((t - WALLS.ceiling) / (FALL + 0.3));
  return Math.max(-0.05, easeInBack(u));
};

/** When a wall has finished falling and bouncing (it then becomes part of the floor). */
export const landedAt = name => WALLS[name] + FALL + BOUNCE;

/** 0..1: how much of a wall GridScan has handed over (1 = the shader no longer draws it). */
export const handover = (name, t) => clamp01((t - WALLS[name]) / FADE);

/** Overall progress 0..1 (fog, stars, camera). */
export const openness = t => smooth(clamp01(t / UNFOLD_TIME));
