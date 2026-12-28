import { TOUCH } from '../lib/tier';

// `covered`: the office's own walls, floor and ceiling hide GridScan's grid, which then draws nothing
// `formed`: all of it has come in, and it can be walked.
// (HoloScene writes it every frame).
// `lens`: how much wider than the window the visitor sees, in the office: 1, except on a phone held upright, which
// would otherwise see no more than a slit of it.
export const roomLights = { covered: false, formed: false, lens: 1 };
// This much is seen from side to side, upright (tangent of half the angle); f: how far the eye is from its window.
const UPRIGHT = 0.42;
export const lensFor = (aspect, f = 1.25) => (TOUCH ? Math.max(1, (UPRIGHT * f) / (0.5 * aspect)) : 1);
