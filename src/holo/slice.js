import { feel, feelBits, feelPart, hollow, hullOf, sideOf, touching } from './hull';
import { openings } from './seal';
import * as THREE from 'three';

// Cutting things in two, for real: every triangle is told which side of the plane it is on, those across it are cut,
// and where the plane went through something solid the hole is closed with what is inside it. In the room's metres.

// Numbers without end.
class Heap {
  constructor(stride) {
    this.stride = stride;
    this.a = new Float32Array(stride * 384);
    this.n = 0;
  }
  room(more) {
    if (this.n + more <= this.a.length) return;
    const a = new Float32Array(Math.max(this.a.length * 2, this.n + more));
    a.set(this.a.subarray(0, this.n));
    this.a = a;
  }
}

/** How an attribute lies in its array: { array, stride, offset }. */
export const layout = attribute => (attribute.isInterleavedBufferAttribute ? { array: attribute.data.array, stride: attribute.data.stride, offset: attribute.offset } : { array: attribute.array, stride: attribute.itemSize, offset: 0 });

// (A part with more corners than this, all of it on one side, is not copied: its triangles are drawn from where they are.)
const MANY = 900;
// (Parts no further apart than this hold together, m.)
const JOINED = 0.007;
// (A part with more corners than this may be hollow: what stands for it when it falls is told in bits.)
const BITTY = 240;

const inPolygon = (x, y, loop) => {
  let inside = false;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const [a, b] = [loop[i], loop[j]];
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
};

// The outlines the cut left (segments: x0, y0, x1, y1 in the plane): [{ loop, holes, area, faces (triangles that fill it) }].
// solid: where the outline has a gap (an old cut), it is closed straight across.
const fill = (segments, solid) => {
  const count = segments.length / 4;
  if (count < 3 || count > 6000) return [];
  const key = (x, y) => `${Math.round(x * 1e4)},${Math.round(y * 1e4)}`;
  const ends = new Map();
  for (let i = 0; i < count; i++)
    [0, 2].forEach(e => {
      const k = key(segments[i * 4 + e], segments[i * 4 + e + 1]);
      if (!ends.has(k)) ends.set(k, []);
      ends.get(k).push(i);
    });
  const used = new Uint8Array(count);
  const loops = [];
  const torn = [];
  for (let i = 0; i < count; i++) {
    if (used[i]) continue;
    used[i] = 1;
    const loop = [new THREE.Vector2(segments[i * 4], segments[i * 4 + 1])];
    let [x, y] = [segments[i * 4 + 2], segments[i * 4 + 3]];
    for (let guard = 0; guard < count; guard++) {
      loop.push(new THREE.Vector2(x, y));
      const k = key(x, y);
      const next = ends.get(k)?.find(j => !used[j]);
      if (next === undefined) break;
      used[next] = 1;
      const from = key(segments[next * 4], segments[next * 4 + 1]) === k;
      [x, y] = from ? [segments[next * 4 + 2], segments[next * 4 + 3]] : [segments[next * 4], segments[next * 4 + 1]];
    }
    if (loop[0].distanceTo(loop[loop.length - 1]) > 0.0015) {
      torn.push(loop);
      continue;
    }
    loop.pop();
    if (loop.length < 3) continue;
    const area = Math.abs(THREE.ShapeUtils.area(loop));
    if (area > 4e-7) loops.push({ loop, area, holes: [], depth: 0, inside: null });
  }
  // (Bits of outline are joined end to end, the nearest first.)
  if (solid && torn.length < 60)
    while (torn.length) {
      let line = torn.pop();
      for (;;) {
        const [a, b] = [line[0], line[line.length - 1]];
        let best = { far: a.distanceTo(b), i: -1 };
        torn.forEach((l, i) => {
          const [near, far] = [b.distanceTo(l[0]), b.distanceTo(l[l.length - 1])];
          if (Math.min(near, far) < best.far) best = { far: Math.min(near, far), i, back: far < near };
        });
        if (best.i < 0) break;
        const [next] = torn.splice(best.i, 1);
        line = line.concat(best.back ? next.reverse() : next);
      }
      const area = line.length > 2 ? Math.abs(THREE.ShapeUtils.area(line)) : 0;
      if (area > 4e-7) loops.push({ loop: line, area, holes: [], depth: 0, inside: null });
    }
  loops.sort((a, b) => b.area - a.area);
  loops.forEach((l, i) => {
    for (let j = i - 1; j >= 0; j--)
      if (inPolygon(l.loop[0].x, l.loop[0].y, loops[j].loop)) {
        l.depth = loops[j].depth + 1;
        l.inside = loops[j];
        break;
      }
    if (l.depth % 2) l.inside.holes.push(l.loop);
  });
  return loops
    .filter(l => l.depth % 2 === 0)
    .map(({ loop, holes, area }) => {
      const all = [...loop, ...holes.flat()];
      return { loop, holes, area: area - holes.reduce((s, h) => s + Math.abs(THREE.ShapeUtils.area(h)), 0), faces: THREE.ShapeUtils.triangulateShape(loop, holes).map(t => t.map(i => all[i])) };
    });
};

/**
 * sources: [{ mesh, ranges (which corners of it: [[from, count], …], or none: all), matrix (its frame to the room's),
 *   met (whether the blade got to a part, by its hull; those it did not all go to the side `rest`),
 *   side (0 or 1: all of it goes there, whatever the plane says; or, of small things in number, a function of the place) }].
 * plane: a THREE.Plane, or null (all of it on one side). core(material): what is inside a thing made of that, { kind,
 * inner, hollow (the same where there is room for something in it), band (how thick its skin is), bare (what that is of) }.
 * Returns the two sides, [behind the plane, before it], each a list of what still holds together there (all: in
 * one, whatever): { group, box, hulls, rims }. `group` stands at the middle of `box`; hulls: one of each part, from
 * there; rims: the outlines of the cut.
 */
export function slice(sources, plane, core, all = false) {
  const sides = [new Map(), new Map()];
  const heapFor = (side, id, make) => {
    if (!sides[side].has(id)) sides[side].set(id, make());
    return sides[side].get(id);
  };
  const n = plane?.normal ?? new THREE.Vector3(0, 1, 0);
  const u = new THREE.Vector3(Math.abs(n.y) > 0.9 ? 1 : 0, Math.abs(n.y) > 0.9 ? 0 : 1, 0).cross(n).normalize();
  const v = new THREE.Vector3().crossVectors(n, u);
  const instanced = [];
  // Of either side, its parts: { hull, runs: [heap id, first corner, how many], kept: [mesh, matrix, from, count], rims }.
  // (hull: null for what only goes along: marks, lids.)
  const nodes = [[], []];
  const nodeOf = (side, hull) => {
    const node = { hull, runs: [], kept: [], rims: [] };
    nodes[side].push(node);
    return node;
  };
  const m3 = new THREE.Matrix3();
  sources.forEach(({ mesh, ranges, matrix, side: told, met, rest, torn, which }) => {
    const { geometry, material } = mesh;
    if (mesh.isInstancedMesh) {
      instanced.push({ mesh, matrix, whole: told, which });
      return;
    }
    const names = ['position', 'normal', ...Object.keys(geometry.attributes).filter(k => ['uv', 'uv1', 'color', 'cut', 'across'].includes(k))].filter(k => geometry.attributes[k]);
    const parts = names.map(k => ({ ...layout(geometry.attributes[k]), size: geometry.attributes[k].itemSize }));
    const stride = parts.reduce((sum, p) => sum + p.size, 0);
    // (Where in a corner's numbers those are that are directions.)
    const ways = names.flatMap((k, i) => (k === 'normal' || k === 'across' ? [parts.slice(0, i).reduce((sum, p) => sum + p.size, 0)] : []));
    const { mark } = mesh.userData;
    const id = `${material.uuid}|${names}|${mesh.receiveShadow}|${mesh.renderOrder}`;
    const make = () => ({ heap: new Heap(stride), names, sizes: parts.map(p => p.size), material, mesh });
    const e = matrix.elements;
    const e3 = m3.setFromMatrix4(matrix).elements;
    const index = geometry.index?.array ?? null;
    const T = [0, 1, 2].map(() => new Float32Array(stride));
    const d = [0, 0, 0];
    const mixed = new Float32Array(stride);
    const push = (heap, a) => {
      heap.a.set(a, heap.n);
      heap.n += stride;
    };
    const look = mark ? null : core(material);
    const inner = look?.inner;
    const list = ranges ?? mesh.userData.parts ?? [[0, index ? index.length : geometry.attributes.position.count]];
    const heaps = [null, null];
    const lie = parts[0];
    const own = !mark && !mesh.userData.lid;
    const lid = of => () => ({ heap: new Heap(8), names: ['position', 'normal', 'uv'], sizes: [3, 3, 2], material: of, mesh: null });
    const skin = look && (look.bare ?? (material.vertexColors || material.transparent ? null : material));
    // (Openings: closed once; the pieces of what has been cut have theirs closed already.)
    const sealed = !own || mesh.userData.sealed;
    const [A, B, C, F, U, V2] = Array.from({ length: 6 }, () => new THREE.Vector3());
    const inRoomOf = (out, i) => {
      const k = i * lie.stride + lie.offset;
      const [x, y, z] = [lie.array[k], lie.array[k + 1], lie.array[k + 2]];
      return out.set(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
    };
    // Lays a flat polygon (the room's places) on one side, to be seen from both its faces.
    const close = (node, side, of, points) => {
      const name = `lid|${of.uuid}`;
      const { heap } = heapFor(side, name, lid(of));
      heap.room((points.length - 2) * 48);
      const start = heap.n / 8;
      for (let i = 1; i + 1 < points.length; i++)
        for (const s of [1, -1]) for (const p of s > 0 ? [points[0], points[i], points[i + 1]] : [points[0], points[i + 1], points[i]]) {
          heap.a.set([p.x, p.y, p.z, F.x * s, F.y * s, F.z * s, p.dot(U), p.dot(V2)], heap.n);
          heap.n += 8;
        }
      node.runs.push([name, start, heap.n / 8 - start]);
    };
    // What closes a part: on its side, or on both, cut like the rest (segments: where the plane goes through it).
    const seal = (caps, nodesOf, whole, segments) => {
      const of = !look ? null : material.vertexColors || material.transparent ? inner : material;
      if (!of) return;
      for (let t = 0; t < caps.length; t += 3) {
        const p = [inRoomOf(A, caps[t]), inRoomOf(B, caps[t + 1]), inRoomOf(C, caps[t + 2])];
        F.crossVectors(U.subVectors(B, A), V2.subVectors(C, A));
        if (F.lengthSq() < 1e-16) continue;
        F.normalize();
        U.set(Math.abs(F.y) > 0.9 ? 1 : 0, Math.abs(F.y) > 0.9 ? 0 : 1, 0).cross(F).normalize();
        V2.crossVectors(F, U);
        const far = p.map(q => (whole !== undefined ? whole - 0.5 : plane ? plane.distanceToPoint(q) : -1));
        const halves = [[], []];
        const met = [];
        p.forEach((q, i) => {
          const j = (i + 1) % 3;
          halves[far[i] > 0 ? 1 : 0].push(q);
          if (far[i] > 0 === far[j] > 0) return;
          const between = q.clone().lerp(p[j], far[i] / (far[i] - far[j]));
          halves[0].push(between);
          halves[1].push(between);
          met.push(between);
        });
        halves.forEach((points, side) => points.length > 2 && nodesOf[side] && close(nodesOf[side], side, of, points));
        if (met.length === 2 && segments && inner) segments.push(...met.flatMap(q => [q.dot(u), q.dot(v)]));
      }
    };
    // Of a sheet, its other side.
    const line = (node, side, first, many) => {
      if (material.side === THREE.DoubleSide) return;
      const { heap } = heapFor(side, id, make);
      heap.room(many * stride);
      const start = heap.n;
      for (let i = 0; i < many; i += 3) for (const k of [0, 2, 1]) {
        const c = (first + i + k) * stride;
        heap.a.copyWithin(heap.n, c, c + stride);
        for (let q = 0; q < 3; q++) (heap.a[heap.n + q] -= heap.a[heap.n + 3 + q] * 0.0003), (heap.a[heap.n + 3 + q] *= -1);
        heap.n += stride;
      }
      node.runs.push([id, start / stride, many]);
    };
    // A thing made to be open (a bin, a tube, a mug) stays so: its mouth is what looks straight up at the top of it.
    const holds = look && ['metal', 'plastic', 'ceramic'].includes(look.kind);
    const mouth = (caps, from, count) => {
      if (!holds || !caps.length) return caps;
      const hull = hullOf(feelPart(geometry, lie, from, count), e);
      if (!hull) return caps;
      const [low, high] = [hull.low[1], hull.high[1]];
      const left = [];
      for (let t = 0; t < caps.length; t += 3) {
        [A, B, C].forEach((p, k) => inRoomOf(p, caps[t + k]));
        F.crossVectors(U.subVectors(B, A), V2.subVectors(C, A)).normalize();
        if (Math.abs(F.y) > 0.92 && (A.y + B.y + C.y) / 3 > high - 0.12 * (high - low)) continue;
        left.push(caps[t], caps[t + 1], caps[t + 2]);
      }
      return left;
    };
    list.forEach(([from, count]) => {
      let whole = told;
      let beyond = false;
      let [caps, sheet, lined] = [[], false, false];
      if (!sealed) {
        const open = openings(geometry, lie, from, count);
        caps = mouth(open.caps, from, count);
        sheet = open.sheet || caps.length < open.caps.length;
        lined = sheet && (count <= MANY * 8 || !open.sheet);
      }
      if (own && (count > MANY || met)) {
        const hull = hullOf(feelPart(geometry, lie, from, count), e);
        if (!hull) return;
        if (count > BITTY && hull.size > 0.2 && hollow(lie.array, lie, from, count, index, feelPart(geometry, lie, from, count))) hull.bits = () => feelBits(lie.array, lie, from, count, index, hull, e).map(felt => hullOf(felt, e));
        if (met && !met(hull)) (whole = rest), (beyond = Boolean(plane) && sideOf(hull, plane) === 1 - rest);
        const side = whole ?? (plane ? sideOf(hull, plane) : 0);
        // (torn: what it comes from is emptied afterwards, so nothing of it can be shared.)
        if (side >= 0 && count > MANY && !lined && !torn) {
          const node = nodeOf(side, hull);
          node.kept.push([mesh, matrix, from, count]);
          node.beyond = beyond;
          if (caps.length) seal(caps, [node, node], side, null);
          return;
        }
      }
      const segments = [];
      const begun = sides.map(map => map.get(id)?.heap.n ?? 0);
      for (let t = from; t + 2 < from + count; t += 3) {
        for (let c = 0; c < 3; c++) {
          const i = index ? index[t + c] : t + c;
          const to = T[c];
          let at = 0;
          for (let p = 0; p < parts.length; p++) {
            const { array, stride: s, offset, size } = parts[p];
            for (let k = 0; k < size; k++) to[at++] = array[i * s + offset + k];
          }
          const [x, y, z] = to;
          to[0] = e[0] * x + e[4] * y + e[8] * z + e[12];
          to[1] = e[1] * x + e[5] * y + e[9] * z + e[13];
          to[2] = e[2] * x + e[6] * y + e[10] * z + e[14];
          for (const w of ways) {
            const [a, b, g] = [to[w], to[w + 1], to[w + 2]];
            const [nx, ny, nz] = [e3[0] * a + e3[3] * b + e3[6] * g, e3[1] * a + e3[4] * b + e3[7] * g, e3[2] * a + e3[5] * b + e3[8] * g];
            const long = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
            to[w] = nx / long;
            to[w + 1] = ny / long;
            to[w + 2] = nz / long;
          }
          d[c] = whole !== undefined ? whole - 0.5 : plane ? n.x * to[0] + n.y * to[1] + n.z * to[2] + plane.constant : -1;
        }
        // (Parts of it that were taken away before are only points.)
        if (T[0][0] === T[1][0] && T[0][1] === T[1][1] && T[1][0] === T[2][0] && T[1][2] === T[2][2] && T[0][2] === T[1][2]) continue;
        const above = (d[0] > 0) + (d[1] > 0) + (d[2] > 0);
        if (above === 0 || above === 3) {
          const side = above ? 1 : 0;
          const { heap } = (heaps[side] ??= heapFor(side, id, make));
          heap.room(stride * 3);
          push(heap, T[0]);
          push(heap, T[1]);
          push(heap, T[2]);
          continue;
        }
        // The corner alone on its side, then the other two.
        const lone = above === 1 ? d.findIndex(x => x > 0) : d.findIndex(x => x <= 0);
        const [a, b, c] = [lone, (lone + 1) % 3, (lone + 2) % 3];
        const cut = (i, j) => {
          const k = d[i] / (d[i] - d[j]);
          for (let q = 0; q < stride; q++) mixed[q] = T[i][q] + (T[j][q] - T[i][q]) * k;
          return mixed.slice();
        };
        const [ab, ac] = [cut(a, b), cut(a, c)];
        const side = above === 1 ? 1 : 0;
        const one = (heaps[side] ??= heapFor(side, id, make)).heap;
        const two = (heaps[1 - side] ??= heapFor(1 - side, id, make)).heap;
        one.room(stride * 3);
        two.room(stride * 6);
        [T[a], ab, ac].forEach(x => push(one, x));
        [ab, T[b], T[c], ab, T[c], ac].forEach(x => push(two, x));
        if (inner) segments.push(ab[0] * u.x + ab[1] * u.y + ab[2] * u.z, ab[0] * v.x + ab[1] * v.y + ab[2] * v.z, ac[0] * u.x + ac[1] * u.y + ac[2] * u.z, ac[0] * v.x + ac[1] * v.y + ac[2] * v.z);
      }
      const pair = heaps.map((h, side) => {
        const [first, many] = [begun[side] / stride, h ? (h.heap.n - begun[side]) / stride : 0];
        if (!many) return null;
        const felt0 = own ? feel(h.heap.a, { stride, offset: 0 }, first, many) : null;
        const hull = hullOf(felt0);
        if (hull && many > BITTY && hull.size > 0.2 && hollow(h.heap.a, { stride, offset: 0 }, first, many, null, felt0)) hull.bits = () => feelBits(h.heap.a, { stride, offset: 0 }, first, many, null, hull).map(felt => hullOf(felt));
        const node = nodeOf(side, hull);
        node.runs.push([id, first, many]);
        node.beyond = beyond;
        return node;
      });
      if (lined) pair.forEach((node, side) => node && line(node, side, begun[side] / stride, node.runs[0][2]));
      if (caps.length) seal(caps, pair, whole, segments);
      if (!segments.length) return;
      // A triangle in the plane, on both sides of the cut: each looks across it.
      const lay = (of, p, q, r, lift = 0) => {
        const turn = (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x) > 0;
        for (let side = 0; side < 2; side++) {
          const name = `lid|${of.uuid}`;
          const { heap } = heapFor(side, name, lid(of));
          heap.room(24);
          const runs = pair[side]?.runs;
          const last = runs?.at(-1);
          if (last?.[0] === name && last[1] + last[2] === heap.n / 8) last[2] += 3;
          else runs?.push([name, heap.n / 8, 3]);
          const s = side ? -1 : 1;
          const h = lift * s - plane.constant;
          for (const { x, y } of turn === s > 0 ? [p, q, r] : [p, r, q]) {
            heap.a.set([u.x * x + v.x * y + n.x * h, u.y * x + v.y * y + n.y * h, u.z * x + v.z * y + n.z * h, n.x * s, n.y * s, n.z * s, x, y], heap.n);
            heap.n += 8;
          }
        }
      };
      fill(segments, !sheet && own).forEach(({ loop, holes, area, faces }) => {
        const roomy = Boolean(look.hollow) && area > 7e-4;
        faces.forEach(f => lay(roomy ? look.hollow : inner, ...f));
        const rim = { kind: look.kind, material, roomy, area, faces, loop, at: ({ x, y }, out) => out.set(u.x * x + v.x * y - n.x * plane.constant, u.y * x + v.y * y - n.y * plane.constant, u.z * x + v.z * y - n.z * plane.constant) };
        pair.forEach(node => node?.rims.push(rim));
        // Its skin, seen from the side: a narrow band along the outline.
        const wide = Math.min(look.band, 0.22 * Math.sqrt(area));
        if (!(wide > 1e-4) || !skin) return;
        [loop, ...holes].forEach((l, k) => {
          const inward = THREE.ShapeUtils.area(l) > 0 === !k ? 1 : -1;
          const list = l.filter((p, i) => p.distanceToSquared(l[(i + 1) % l.length]) > 1e-10);
          if (list.length < 3) return;
          const ways = list.map((p, i) => new THREE.Vector2().subVectors(list[(i + 1) % list.length], p).normalize()).map(e => new THREE.Vector2(-e.y * inward, e.x * inward));
          const inside = list.map((p, i) => {
            const [a, b] = [ways[(i + list.length - 1) % list.length], ways[i]];
            const far = wide / Math.max(0.35, 1 + a.dot(b));
            return new THREE.Vector2(p.x + (a.x + b.x) * far, p.y + (a.y + b.y) * far);
          });
          list.forEach((p, i) => {
            const j = (i + 1) % list.length;
            lay(skin, p, list[j], inside[j], 0.0003);
            lay(skin, p, inside[j], inside[i], 0.0003);
          });
        });
      });
    });
  });
  // (What the blade did not get to, but is fixed only on what it took off, goes with that: a cushion's piping.)
  nodes.forEach((list, side) => {
    const other = nodes[1 - side].filter(node => node.hull && !node.beyond);
    if (!other.length) return;
    const stay = list.filter(node => node.hull && !node.beyond);
    const on = (node, those) => those.some(({ hull }) => touching(node.hull, hull, JOINED));
    let rest = list.filter(node => node.beyond);
    for (let more = true; more; ) {
      const [held, not] = [[], []];
      rest.forEach(node => (on(node, stay) ? held : not).push(node));
      stay.push(...held);
      more = held.length > 0 && not.length > 0;
      rest = not;
    }
    rest.filter(node => on(node, other)).forEach(node => {
      list.splice(list.indexOf(node), 1);
      const moved = nodeOf(1 - side, node.hull);
      moved.kept = node.kept;
      moved.rims = node.rims;
      node.runs.forEach(([id, first, many]) => {
        const { heap, ...how } = sides[side].get(id);
        const to = heapFor(1 - side, id, () => ({ ...how, heap: new Heap(heap.stride) })).heap;
        to.room(many * heap.stride);
        to.a.set(heap.a.subarray(first * heap.stride, (first + many) * heap.stride), to.n);
        moved.runs.push([id, to.n / heap.stride, many]);
        to.n += many * heap.stride;
      });
    });
  });
  // What of each side still holds together: parts that touch, and all that touch those.
  const sets = nodes.map(list => {
    const solid = list.filter(node => node.hull);
    if (!solid.length) return list.length ? [list] : [];
    solid.forEach((node, i) => (node.set = i));
    const find = i => {
      while (solid[i].set !== i) i = solid[i].set = solid[solid[i].set].set;
      return i;
    };
    for (let i = 0; i < solid.length; i++)
      for (let j = i + 1; j < solid.length; j++) {
        const [p, q] = [find(i), find(j)];
        if (p !== q && (all || touching(solid[i].hull, solid[j].hull, JOINED))) solid[q].set = p;
      }
    const groups = new Map();
    solid.forEach((node, i) => {
      const k = find(i);
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(node);
    });
    return [...groups.values()];
  });
  // The one of a side's sets a place is nearest to (what only goes along goes with that).
  const spot = new THREE.Vector3();
  const nearest = (side, { x, y, z }) => {
    let [best, set] = [Infinity, null];
    for (const list of sets[side])
      for (const { hull } of list) {
        if (!hull) continue;
        const [a, b, c] = [Math.max(hull.low[0] - x, 0, x - hull.high[0]), Math.max(hull.low[1] - y, 0, y - hull.high[1]), Math.max(hull.low[2] - z, 0, z - hull.high[2])];
        const d = Math.hypot(a, b, c) + hull.size * 1e-3;
        if (d < best) (best = d), (set = list);
      }
    return set;
  };
  const dot = { points: new Float32Array(3), low: [0, 0, 0], high: [0, 0, 0] };
  let lately = null;
  const under = (side, p) => {
    p.toArray(dot.points);
    p.toArray(dot.low);
    p.toArray(dot.high);
    if (lately?.side === side && touching(lately.hull, dot, 0.009)) return lately.set;
    for (const set of sets[side])
      for (const { hull } of set) if (hull && touching(hull, dot, 0.009)) return (lately = { side, hull, set }).set;
    return null;
  };
  nodes.forEach((list, side) =>
    list.forEach(node => {
      if (node.hull || !sets[side][0]?.[0]?.hull) return;
      const [id, first, many] = node.runs[0];
      const { heap } = sides[side].get(id);
      const marked = sides[side].get(id).mesh?.userData.mark;
      const i = (first + (marked ? 0 : many >> 1)) * heap.stride;
      spot.set(heap.a[i], heap.a[i + 1], heap.a[i + 2]);
      // (A bit of a mark stays with what it is on; if that is gone, so is it.)
      (marked ? under(side, spot) : nearest(side, spot))?.push(node);
    })
  );
  // The small things there are many of go whole to one side or the other.
  const [m, at, held] = [new THREE.Matrix4(), new THREE.Vector3(), new THREE.Color()];
  const small = new Map(); // set → Map(mesh → [[matrix, colour], …])
  instanced.forEach(({ mesh, matrix, whole, which }) => {
    for (let i = 0; i < mesh.count; i++) {
      if (which && !which.has(i)) continue;
      mesh.getMatrixAt(i, m);
      if (Math.abs(m.elements[0]) + Math.abs(m.elements[1]) + Math.abs(m.elements[2]) < 1e-7) continue;
      m.premultiply(matrix);
      at.setFromMatrixPosition(m);
      const side = (typeof whole === 'function' ? whole(at) : whole) ?? (plane && plane.distanceToPoint(at) > 0 ? 1 : 0);
      let set = nearest(side, at);
      if (!set) {
        if (!sets[side].length) sets[side].push([]);
        [set] = sets[side];
      }
      if (!small.has(set)) small.set(set, new Map());
      const mine = small.get(set);
      if (!mine.has(mesh)) mine.set(mesh, []);
      mine.get(mesh).push([m.clone(), mesh.instanceColor ? (mesh.getColorAt(i, held), held.clone()) : null]);
    }
  });

  return sets.map((list, side) =>
    list.map(set => {
      const box = new THREE.Box3();
      set.forEach(({ hull }) => hull && box.expandByPoint(at.fromArray(hull.low)).expandByPoint(at.fromArray(hull.high)));
      small.get(set)?.forEach(those => those.forEach(([matrix]) => box.expandByPoint(at.setFromMatrixPosition(matrix))));
      if (box.isEmpty()) return null;
      const middle = box.getCenter(new THREE.Vector3());
      const group = new THREE.Group();
      group.position.copy(middle);
      // What was copied: of each material, its own corners.
      const runs = new Map();
      set.forEach(node => node.runs.forEach(run => (runs.get(run[0]) ?? runs.set(run[0], []).get(run[0])).push(run)));
      runs.forEach((mine, id) => {
        const { heap, names, sizes, material, mesh } = sides[side].get(id);
        const { a, stride } = heap;
        const out = new Float32Array(mine.reduce((sum, r) => sum + r[2], 0) * stride);
        let to = 0;
        const parts = mine.map(([, first, many]) => {
          out.set(a.subarray(first * stride, (first + many) * stride), to);
          to += many * stride;
          return [to / stride - many, many];
        });
        for (let i = 0; i < out.length; i += stride) {
          out[i] -= middle.x;
          out[i + 1] -= middle.y;
          out[i + 2] -= middle.z;
        }
        const data = new THREE.InterleavedBuffer(out, stride);
        const geometry = new THREE.BufferGeometry();
        let offset = 0;
        names.forEach((name, i) => {
          geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(data, sizes[i], offset));
          offset += sizes[i];
        });
        const piece = new THREE.Mesh(geometry, material);
        piece.castShadow = mesh ? mesh.castShadow : true;
        piece.receiveShadow = mesh ? mesh.receiveShadow : true;
        piece.renderOrder = mesh?.renderOrder ?? 0;
        piece.userData.lid = !mesh || mesh.userData.lid;
        piece.userData.parts = parts;
        piece.userData.sealed = true;
        if (mesh?.userData.mark) piece.userData.mark = piece.userData.wreck = true;
        group.add(piece);
      });
      // What was left where it is: drawn from there, by its corners' numbers.
      const lent = new Map();
      set.forEach(({ hull, kept }) => kept.forEach(([mesh, matrix, from, count]) => {
        if (!lent.has(mesh)) lent.set(mesh, { matrix, ranges: [], around: new THREE.Box3() });
        const it = lent.get(mesh);
        it.ranges.push([from, count]);
        it.around.expandByPoint(at.fromArray(hull.low)).expandByPoint(at.fromArray(hull.high));
      }));
      lent.forEach(({ matrix, ranges, around }, mesh) => {
        const { geometry: whole } = mesh;
        const index = whole.index?.array ?? null;
        const corners = new Uint32Array(ranges.reduce((sum, r) => sum + r[1], 0));
        let to = 0;
        const parts = ranges.map(([from, count]) => {
          if (index) corners.set(index.subarray(from, from + count), to);
          else for (let i = 0; i < count; i++) corners[to + i] = from + i;
          to += count;
          return [to - count, count];
        });
        const geometry = new THREE.BufferGeometry();
        Object.entries(whole.attributes).forEach(([name, attribute]) => geometry.setAttribute(name, attribute));
        geometry.setIndex(new THREE.BufferAttribute(corners, 1));
        const piece = new THREE.Mesh(geometry, mesh.material);
        piece.matrixAutoUpdate = false;
        piece.matrix.makeTranslation(-middle.x, -middle.y, -middle.z).multiply(matrix);
        geometry.boundingBox = around.applyMatrix4(matrix.clone().invert());
        geometry.boundingSphere = geometry.boundingBox.getBoundingSphere(new THREE.Sphere());
        piece.castShadow = mesh.castShadow;
        piece.receiveShadow = mesh.receiveShadow;
        piece.renderOrder = mesh.renderOrder;
        piece.userData.parts = parts;
        piece.userData.sealed = true;
        piece.userData.shares = true; // (its corners belong to the whole thing)
        group.add(piece);
      });
      small.get(set)?.forEach((those, mesh) => {
        const piece = new THREE.InstancedMesh(mesh.geometry, mesh.material, those.length);
        those.forEach(([matrix, colour], i) => {
          matrix.elements[12] -= middle.x;
          matrix.elements[13] -= middle.y;
          matrix.elements[14] -= middle.z;
          piece.setMatrixAt(i, matrix);
          if (colour) piece.setColorAt(i, colour);
        });
        piece.castShadow = mesh.castShadow;
        piece.receiveShadow = mesh.receiveShadow;
        piece.layers.mask = 1 << 5;
        piece.frustumCulled = false;
        piece.userData.lent = true; // (its shape belongs to the whole thing)
        group.add(piece);
      });
      const hulls = set.filter(node => node.hull).map(({ hull }) => {
        const { points } = hull;
        const off = list => {
          for (let i = 0; i < list.length; i += 3) (list[i] -= middle.x), (list[i + 1] -= middle.y), (list[i + 2] -= middle.z);
        };
        off(points);
        const { bits } = hull;
        if (bits) hull.bits = () => bits().filter(Boolean).map(bit => (off(bit.points), bit));
        return hull;
      });
      return { group, box, hulls, rims: set.flatMap(node => node.rims) };
    }).filter(Boolean)
  );
}
