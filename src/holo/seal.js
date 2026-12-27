import * as THREE from 'three';

// Much in the office is modelled only where it shows: a cushion has no underside, a tube no ends. The moment something
// is cut and falls over, one would look straight through it. Here the openings of each part are found and closed.

const known = new WeakMap();
const CLOSED = { caps: [], sheet: false };

/**
 * Of a part of a geometry (`count` corners from `from`): { caps: [corner, corner, corner, …] (triangles that close its
 * openings, by the numbers of its own corners), sheet: whether it is only a sheet, with nothing to close }. Found once.
 * lie: how its positions lie (slice.js: layout).
 */
export function openings(geometry, lie, from, count) {
  let parts = known.get(geometry);
  if (!parts) known.set(geometry, (parts = new Map()));
  if (!parts.has(from)) parts.set(from, find(lie, geometry.index?.array ?? null, from, count));
  return parts.get(from);
}

function find({ array, stride, offset }, index, from, count) {
  // Corners at the same place are one (told apart in steps of a twenty thousandth of its size).
  const low = [Infinity, Infinity, Infinity];
  const high = [-Infinity, -Infinity, -Infinity];
  for (let t = from; t < from + count; t++) {
    const i = (index ? index[t] : t) * stride + offset;
    for (let k = 0; k < 3; k++) (low[k] = Math.min(low[k], array[i + k])), (high[k] = Math.max(high[k], array[i + k]));
  }
  const step = Math.max(high[0] - low[0], high[1] - low[1], high[2] - low[2]) / 20000;
  if (!(step > 0)) return CLOSED;
  const ids = new Map();
  const first = []; // (of each place, one corner that is there)
  const place = new Uint32Array(count);
  for (let t = 0; t < count; t++) {
    const c = index ? index[from + t] : from + t;
    const i = c * stride + offset;
    const key = Math.round((array[i] - low[0]) / step) + 32768 * (Math.round((array[i + 1] - low[1]) / step) + 32768 * Math.round((array[i + 2] - low[2]) / step));
    let id = ids.get(key);
    if (id === undefined) (ids.set(key, (id = first.length)), first.push(c));
    place[t] = id;
  }
  // The edges only one triangle has.
  const N = first.length;
  const edges = new Map();
  for (let t = 0; t + 2 < count; t += 3) {
    const [a, b, c] = [place[t], place[t + 1], place[t + 2]];
    if (a === b || b === c || a === c) continue;
    for (const [p, q] of [[a, b], [b, c], [c, a]]) {
      const key = p < q ? p * N + q : q * N + p;
      edges.set(key, (edges.get(key) ?? 0) + 1);
    }
  }
  const ends = new Map();
  let open = 0;
  edges.forEach((many, key) => {
    if (many !== 1) return;
    const [p, q] = [Math.floor(key / N), key % N];
    if (!ends.has(p)) ends.set(p, []);
    if (!ends.has(q)) ends.set(q, []);
    ends.get(p).push(q);
    ends.get(q).push(p);
    open += 1;
  });
  if (open < 3) return CLOSED;
  // Round each opening.
  const at = id => new THREE.Vector3().fromArray(array, first[id] * stride + offset);
  const caps = [];
  const loops = [];
  const least = step * step * 4e3;
  ends.forEach((_, start) => {
    while (ends.get(start).length) {
      const loop = [start];
      let here = start;
      for (;;) {
        const next = ends.get(here).pop();
        if (next === undefined) break;
        const back = ends.get(next);
        back.splice(back.indexOf(here), 1);
        if (next === start) break;
        loop.push((here = next));
      }
      if (loop.length < 3) continue;
      const points = loop.map(at);
      const normal = new THREE.Vector3();
      points.forEach((p, i) => {
        const q = points[(i + 1) % points.length];
        normal.x += (p.y - q.y) * (p.z + q.z);
        normal.y += (p.z - q.z) * (p.x + q.x);
        normal.z += (p.x - q.x) * (p.y + q.y);
      });
      if (normal.length() < least) continue;
      normal.normalize();
      loops.push({ loop, points, normal, far: points.reduce((sum, p) => sum + p.dot(normal), 0) / points.length, holes: [] });
    }
  });
  // (An opening within another, as a frame or a ring has: what is between them is closed, not what they go round.)
  const flat = ({ normal }, points) => {
    const u = new THREE.Vector3(Math.abs(normal.y) > 0.9 ? 1 : 0, Math.abs(normal.y) > 0.9 ? 0 : 1, 0).cross(normal).normalize();
    const v = new THREE.Vector3().crossVectors(normal, u);
    return points.map(p => new THREE.Vector2(p.dot(u), p.dot(v)));
  };
  const within = (p, ring) => {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) if (ring[i].y > p.y !== ring[j].y > p.y && p.x < ((ring[j].x - ring[i].x) * (p.y - ring[i].y)) / (ring[j].y - ring[i].y) + ring[i].x) inside = !inside;
    return inside;
  };
  loops.forEach(l => ((l.shape = flat(l, l.points)), (l.area = Math.abs(THREE.ShapeUtils.area(l.shape)))));
  loops.sort((p, q) => q.area - p.area);
  loops.forEach((l, i) => {
    if (loops.length > 40) return;
    const out = loops.slice(0, i).find(o => !o.hole && Math.abs(o.normal.dot(l.normal)) > 0.98 && Math.abs(o.far - l.points[0].dot(o.normal)) < step * 1600 && within(flat(o, [l.points[0]])[0], o.shape));
    if (!out) return;
    l.hole = true;
    out.holes.push(l);
  });
  loops.forEach(l => {
    if (l.hole) return;
    const all = [l, ...l.holes].flatMap(o => o.loop);
    THREE.ShapeUtils.triangulateShape(l.shape.slice(), l.holes.map(o => flat(l, o.points))).forEach(t => t.forEach(i => caps.push(first[all[i]])));
  });
  if (!caps.length) return CLOSED;
  // Does it hold anything, once closed, or is it but a sheet? (How much, against how much of it there is to see.)
  let area = 0;
  let volume = 0;
  let closing = 0;
  const [a, b, c, n] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const corner = (out, i) => out.set(array[i * stride + offset] - low[0], array[i * stride + offset + 1] - low[1], array[i * stride + offset + 2] - low[2]);
  // (Seen from the middle of its openings, so that it does not matter which way those are turned.)
  const middle = new THREE.Vector3();
  caps.forEach(i => middle.add(corner(a, i)));
  middle.divideScalar(caps.length);
  for (let t = from; t + 2 < from + count; t += 3) {
    [a, b, c].forEach((p, k) => corner(p, index ? index[t + k] : t + k).sub(middle));
    n.crossVectors(b, c);
    volume += a.dot(n) / 6;
    area += n.crossVectors(b.sub(a), c.sub(a)).length() / 2;
  }
  for (let t = 0; t < caps.length; t += 3) {
    [a, b, c].forEach((p, k) => corner(p, caps[t + k]));
    closing += n.crossVectors(b.sub(a), c.sub(a)).length() / 2;
  }
  const size = step * 20000;
  // (Flat or nearly: its outline closed is about the sheet itself again.)
  if (Math.abs(volume) < area * size * 0.004 && closing > area * 0.6) return { caps: [], sheet: true };
  return { caps, sheet: false };
}
