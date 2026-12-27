import * as THREE from 'three';

// The hulls of things: what stands for them when they fall, and tells whether a cut goes through them at all.

// The ways a hull is felt out from: its furthest point along each of them.
const WAYS = [];
for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) if (x || y || z) WAYS.push([x, y, z].map(k => k / Math.hypot(x, y, z)));

/** The outermost of many points (each `stride` numbers on from the last), from `start`: 26 of them, x y z, or null. */
export function feel(array, { stride, offset }, start, many, index = null) {
  if (many < 3) return null;
  const every = Math.max(1, Math.floor(many / 2400));
  const best = WAYS.map(() => -Infinity);
  const at = new Float32Array(WAYS.length * 3);
  for (let i = 0; i < many; i += every) {
    const k = (index ? index[start + i] : start + i) * stride + offset;
    const [x, y, z] = [array[k], array[k + 1], array[k + 2]];
    for (let w = 0; w < WAYS.length; w++) {
      const way = WAYS[w];
      const d = way[0] * x + way[1] * y + way[2] * z;
      if (d > best[w]) (best[w] = d), (at[w * 3] = x), (at[w * 3 + 1] = y), (at[w * 3 + 2] = z);
    }
  }
  return at;
}

// Of a part of a geometry (the corners from `start`), found once.
const known = new WeakMap();
export function feelPart(geometry, lie, start, many) {
  let parts = known.get(geometry);
  if (!parts) known.set(geometry, (parts = new Map()));
  if (!parts.has(start)) parts.set(start, feel(lie.array, lie, start, many, geometry.index?.array ?? null));
  return parts.get(start);
}
/** Its points are no longer what they were. */
export const forgetPart = geometry => known.delete(geometry);

/**
 * The hull of the points `feel` found, seen through `matrix` (elements, or null): { points (Float32Array), size, half
 * (its box: half as wide, high and deep), low, high }, or null for next to nothing.
 */
export function hullOf(felt, matrix = null) {
  if (!felt) return null;
  const at = matrix ? new Float32Array(felt.length) : felt;
  if (matrix)
    for (let i = 0; i < felt.length; i += 3) {
      const [x, y, z] = [felt[i], felt[i + 1], felt[i + 2]];
      for (let k = 0; k < 3; k++) at[i + k] = matrix[k] * x + matrix[4 + k] * y + matrix[8 + k] * z + matrix[12 + k];
    }
  const [low, high, mid] = [[1e9, 1e9, 1e9], [-1e9, -1e9, -1e9], [0, 0, 0]];
  for (let i = 0; i < at.length; i++) (low[i % 3] = Math.min(low[i % 3], at[i])), (high[i % 3] = Math.max(high[i % 3], at[i]));
  const wide = low.map((l, k) => high[k] - l);
  const size = Math.hypot(...wide);
  if (!(size > 1e-4) || size > 1e4) return null;
  for (let k = 0; k < 3; k++) mid[k] = (low[k] + high[k]) / 2;
  // (A little smaller than it is: what only touches must not push. A sheet is given some thickness.)
  const less = wide.map(w => (w > 0.012 ? 1 - 0.0024 / w : 1));
  const points = new Float32Array(at.length);
  for (let i = 0; i < at.length; i++) points[i] = mid[i % 3] + (at[i] - mid[i % 3]) * less[i % 3];
  const half = wide.map(w => Math.max(0.0015, w / 2 - 0.0012));
  const all = { size, half, low, high };
  if (Math.min(...wide) >= 0.003) return { points, ...all };
  const thick = new Float32Array(points.length * 2);
  // (Along the way it is thinnest: that of its first good triangle.)
  const [p, q, r, n] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  p.fromArray(points, 0);
  for (let i = 1; i + 1 < WAYS.length && n.lengthSq() < 1e-10; i++) n.crossVectors(q.fromArray(points, i * 3).sub(p), r.fromArray(points, i * 3 + 3).sub(p));
  n.normalize().multiplyScalar(0.0015);
  for (let i = 0; i < points.length; i++) (thick[i] = points[i] + n.getComponent(i % 3)), (thick[points.length + i] = points[i] - n.getComponent(i % 3));
  return { points: thick, ...all };
}

/** Which side of a plane a hull is on: 0 behind it, 1 before it, or -1: across it, or too near to tell. */
export function sideOf({ points, size }, { normal: n, constant }) {
  let [least, most] = [Infinity, -Infinity];
  for (let i = 0; i < points.length; i += 3) {
    const d = n.x * points[i] + n.y * points[i + 1] + n.z * points[i + 2] + constant;
    if (d < least) least = d;
    if (d > most) most = d;
  }
  const near = 0.002 + size * 0.06;
  return most < -near ? 0 : least > near ? 1 : -1;
}

/** Whether two hulls ({ points, low, high }, in the same frame) are nearer to each other than `gap`. */
export function touching(a, b, gap) {
  for (let k = 0; k < 3; k++) if (a.low[k] > b.high[k] + gap || b.low[k] > a.high[k] + gap) return false;
  // The point of (a − b) nearest to nothing at all, come at step by step (Gilbert's way).
  const far = (p, x, y, z, s) => {
    let [best, at] = [Infinity, 0];
    for (let i = 0; i < p.length; i += 3) {
      const d = (p[i] * x + p[i + 1] * y + p[i + 2] * z) * s;
      if (d < best) (best = d), (at = i);
    }
    return at;
  };
  let [x, y, z] = [a.points[0] - b.points[0], a.points[1] - b.points[1], a.points[2] - b.points[2]];
  for (let step = 0; step < 24; step++) {
    const long = Math.hypot(x, y, z);
    if (long < gap) return true;
    const [i, j] = [far(a.points, x, y, z, 1), far(b.points, x, y, z, -1)];
    const [u, v, w] = [a.points[i] - b.points[j], a.points[i + 1] - b.points[j + 1], a.points[i + 2] - b.points[j + 2]];
    if ((x * u + y * v + z * w) / long > gap) return false;
    const [dx, dy, dz] = [u - x, v - y, w - z];
    const t = Math.min(1, Math.max(0, -(x * dx + y * dy + z * dz) / (dx * dx + dy * dy + dz * dz || 1)));
    if (t < 1e-5) return true;
    x += dx * t;
    y += dy * t;
    z += dz * t;
  }
  return true;
}
