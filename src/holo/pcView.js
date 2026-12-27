// How far in front of the PC's curved ultrawide the camera stops to use it: close enough that the
// screen spans the window, with all of it in view. Shared by GridScan, which moves the camera there,
// and the setup, which paints the screen as it will be seen from there.
//
// How much of the window it takes: the rest shows the monitor's edges, where the arrows to the next screen are.
export const SCREEN_FILL = 0.92;

// screen: { width, height, curve } in room units (curve is the radius it is bent round, 0 if flat).
// aspect: the window's width / height. f: the eye's distance to the view window (1 unit high).
export function focusDistance({ width, height = 0, curve = 0 }, aspect, f, fill = SCREEN_FILL) {
  const R = curve;
  // A curved screen is judged by its ends, which are nearer by `ahead` and so look bigger.
  const halfW = R ? R * Math.sin(width / 2 / R) : width / 2;
  const ahead = R ? R * (1 - Math.cos(width / 2 / R)) : 0;
  return ahead + Math.max((halfW * f) / (0.5 * aspect * fill), ((height / 2) * f) / (0.5 * fill));
}
