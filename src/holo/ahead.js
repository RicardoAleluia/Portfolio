import * as THREE from 'three';
import { BALCONY } from '../layout';

// For the weaker machines: of a city of four million triangles, only what lies the way one looks is sent to the card.
// Whatever stands still is split up by where it lies from the balcony (which way round, how far down), and each part
// shows when the picture reaches there and the balcony's own floor isn't in between. Nothing that would be seen is
// left out. Metres, in the office's axes (+x straight ahead); angles in radians, 0 straight ahead.
const P = 1.4175; // (the room's grid: the glass wall and the balcony begin and end one panel in)
const FULL = Math.PI * 2;

export function buildAhead({ front, middle, own }) {
  const glass = front - 0.2;
  const rail = glass + BALCONY * 2.8;
  const [z0, z1] = [P, middle * 2 - P];
  // (From wherever one may stand: the corners of the room and of the balcony, or only the balcony's.)
  const everywhere = [[-glass, 0.2], [-glass, middle * 2 - 0.2], [rail + 0.35, z0], [rail + 0.35, z1]];
  const outside = [[glass - 0.45, z0], [glass - 0.45, z1], [rail + 0.35, z0], [rail + 0.35, z1]];
  const parts = [];

  // What angles something takes up, seen from any of those places. spot: [x, foot, top, z, how far it reaches round].
  const span = (spots, eyes) => {
    const s = { a0: Infinity, a1: -Infinity, e0: Infinity, e1: -Infinity };
    for (const [x, foot, top, z, r] of spots) for (const [ex, ez] of eyes) {
      const [dx, dz] = [x - ex, z - ez];
      const d = Math.hypot(dx, dz);
      if (d < r + 0.5) [s.a0, s.a1] = [-Math.PI, Math.PI];
      else {
        const [a, wide] = [Math.atan2(dz, dx), Math.asin(r / d)];
        s.a0 = Math.min(s.a0, a - wide);
        s.a1 = Math.max(s.a1, a + wide);
      }
      s.e0 = Math.min(s.e0, Math.atan2(foot - 2.4, foot < 2.4 ? Math.max(0.01, d - r) : d + r));
      s.e1 = Math.max(s.e1, Math.atan2(top - 0.2, top > 0.2 ? Math.max(0.01, d - r) : d + r));
    }
    return s;
  };
  // Halves a crowd, the way it is spread out most, until no part of it is more than `most` to draw.
  const divide = (spots, weight, most) => {
    const at = spots.map(([x, foot, , z]) => {
      const d = Math.hypot(x - front, z - middle);
      return [Math.atan2(z - middle, x - front), Math.atan2(foot, Math.max(1, d)), d];
    });
    const halve = ids => {
      const total = ids.reduce((sum, i) => sum + weight(i), 0);
      if (total <= most || ids.length < 2) return [ids];
      const wide = [0, 1].map(k => ids.reduce((m, i) => Math.max(m, at[i][k]), -Infinity) - ids.reduce((m, i) => Math.min(m, at[i][k]), Infinity));
      const k = wide[1] > wide[0] ? 1 : 0;
      ids.sort((a, b) => at[a][k] - at[b][k]);
      let [n, sum] = [0, 0];
      while (n < ids.length - 1 && sum < total / 2) sum += weight(ids[n++]);
      return [...halve(ids.slice(0, n)), ...halve(ids.slice(n))];
    };
    // (The nearest first: they hide the rest, which then costs less.)
    const nearest = ids => ids.reduce((m, i) => Math.min(m, at[i][2]), Infinity);
    return halve(spots.map((_, i) => i)).map(ids => ids.sort((a, b) => at[a][2] - at[b][2])).sort((a, b) => nearest(a) - nearest(b));
  };
  const like = (mesh, geometry) => {
    const it = new THREE.Mesh(geometry, mesh.material);
    Object.assign(it, { renderOrder: mesh.renderOrder, frustumCulled: false, visible: mesh.visible, onBeforeRender: mesh.onBeforeRender });
    it.layers.mask = mesh.layers.mask;
    mesh.parent.add(it);
    own.push(geometry);
    return it;
  };
  const add = (mesh, spots, out = false) => parts.push({ mesh, mask: mesh.layers.mask, out, on: true, ...span(spots, out ? outside : everywhere) });

  // How the picture lies: which way round it reaches, how far down and up.
  const way = new THREE.Vector3();
  const reach = camera => {
    const e = camera.projectionMatrix.elements;
    const see = { a0: 0, a1: 0, e0: Math.PI / 2, e1: -Math.PI / 2, round: false };
    let [turn, last] = [0, 0];
    const towards = (x, y) => way.set((x + e[8]) / e[0], (y + e[9]) / e[5], -1).transformDirection(camera.matrixWorld);
    towards(0, 0);
    const middleDown = way.y < 0;
    last = Math.atan2(way.z, way.x);
    see.a0 = see.a1 = last;
    let at = last;
    // (All along its edge.)
    for (let k = 0; k <= 40; k++) {
      const [side, s] = [Math.floor((k % 40) / 10), ((k % 10) / 10) * 2 - 1];
      towards(...[[s, -1], [1, s], [-s, 1], [-1, -s]][side]);
      const a = Math.atan2(way.z, way.x);
      const by = a - last - FULL * Math.round((a - last) / FULL);
      if (k) turn += by;
      at += by;
      last = a;
      see.a0 = Math.min(see.a0, at);
      see.a1 = Math.max(see.a1, at);
      const up = Math.asin(Math.max(-1, Math.min(1, way.y)));
      see.e0 = Math.min(see.e0, up);
      see.e1 = Math.max(see.e1, up);
    }
    // (Straight down, or up, is in it.)
    if (Math.abs(turn) > 3) {
      see.round = true;
      middleDown ? (see.e0 = -Math.PI / 2) : (see.e1 = Math.PI / 2);
    }
    return see;
  };
  const MARGIN = 0.02;
  const shown = (part, see, eye) => {
    const { x, y, z } = eye;
    if (part.out && x < glass - 0.4) return false;
    if (part.e1 < see.e0 - MARGIN || part.e0 > see.e1 + MARGIN) return false;
    if (!see.round && ![-FULL, 0, FULL].some(k => part.a0 + k <= see.a1 + MARGIN && part.a1 + k >= see.a0 - MARGIN)) return false;
    if (part.out) return true;
    // Inside, one looks out through the glass wall.
    if (x < glass - 0.05 && (part.a1 < Math.atan2(z0 - z, glass - x) - MARGIN || part.a0 > Math.atan2(z1 - z, glass - x) + MARGIN)) return false;
    // The balcony's floor hides what is below the line from the eye over its edge.
    if (x < rail && y > 0.1) {
      const [left, right] = [Math.min(0, part.a0), Math.max(0, part.a1)];
      const ahead = Math.min(Math.max(0, part.a0, -part.a1), 1.5);
      let far = (rail - x) / Math.cos(ahead);
      if (right > 0) far = Math.min(far, Math.max(0, z1 - z) / Math.sin(Math.min(right, Math.PI / 2)));
      if (left < 0 && z > z0) far = Math.min(far, (z - z0) / Math.sin(Math.min(-left, Math.PI / 2)));
      if (part.e1 < -Math.atan2(y, far) - MARGIN) return false;
    }
    return true;
  };

  return {
    parts,
    /** Something whole, that is only drawn when one looks its way. */
    add: (mesh, spot, out) => add(mesh, [spot], out),
    /**
     * A crowd of one thing (instanced), in parts instead. spotOf: i → [x, foot, top, z, reach].
     * Returns the parts: { ids: which of them, in the order they are in now, geometry, mesh }.
     */
    split(mesh, spotOf, { most = 20000, out = false } = {}) {
      const g = mesh.geometry;
      const each = (g.index ?? g.attributes.position).count / 3;
      const spots = Array.from({ length: g.instanceCount }, (_, i) => spotOf(i));
      const made = divide(spots, () => each, most).map(ids => {
        const mine = new THREE.InstancedBufferGeometry();
        mine.index = g.index;
        Object.entries(g.attributes).forEach(([name, a]) => {
          if (!a.isInstancedBufferAttribute) return mine.setAttribute(name, a);
          const array = new a.array.constructor(ids.length * a.itemSize);
          ids.forEach((id, k) => array.set(a.array.subarray(id * a.itemSize, (id + 1) * a.itemSize), k * a.itemSize));
          return mine.setAttribute(name, new THREE.InstancedBufferAttribute(array, a.itemSize, a.normalized).setUsage(a.usage));
        });
        mine.instanceCount = ids.length;
        const it = like(mesh, mine);
        add(it, ids.map(i => spots[i]), out);
        return { ids, geometry: mine, mesh: it };
      });
      g.attributes = {};
      mesh.removeFromParent();
      return made;
    },
    /** One big shape in parts: list: [{ from, to: its stretch of the index, spot }]. */
    carve(mesh, list, most = 24000) {
      const g = mesh.geometry;
      const all = g.index.array;
      divide(list.map(l => l.spot), i => (list[i].to - list[i].from) / 3, most).forEach(ids => {
        const mine = new THREE.BufferGeometry();
        Object.entries(g.attributes).forEach(([name, a]) => mine.setAttribute(name, a));
        const index = new Uint32Array(ids.reduce((sum, i) => sum + list[i].to - list[i].from, 0));
        let n = 0;
        ids.forEach(i => (index.set(all.subarray(list[i].from, list[i].to), n), (n += list[i].to - list[i].from)));
        mine.setIndex(new THREE.BufferAttribute(index, 1));
        add(like(mesh, mine), ids.map(i => list[i].spot));
      });
      g.setIndex(null);
      g.attributes = {};
      mesh.removeFromParent();
    },
    /** For the picture `camera` is about to take, from `eye` (metres). null: everything there is. */
    face(camera, eye) {
      const see = camera && reach(camera);
      parts.forEach(part => {
        const on = !camera || shown(part, see, eye);
        if (on === part.on) return;
        part.on = on;
        part.mesh.layers.mask = on ? part.mask : 0;
      });
    }
  };
}
