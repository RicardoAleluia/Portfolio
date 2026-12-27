import * as THREE from 'three';
import { bakeGroup, seeded, turned } from './kit';

// The two plants: an olive tree in a big pot, out on the balcony, and a small snake plant on the console under the TV.
// Metres; each stands on the origin.

const photo = (kit, file, colour = false, perMetre = 0) => {
  const t = kit.tex(new THREE.TextureLoader().load(`/textures/plants/${file}.webp`));
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  if (perMetre) (t.wrapS = t.wrapT = THREE.RepeatWrapping), t.repeat.set(perMetre, perMetre);
  t.anisotropy = 8;
  return t;
};

// Potting soil, R across and heaped a little towards the middle: a photographed one (Poly Haven, CC0), its clods raised
// for real, with loose crumbs, bits of bark and white perlite on it. `clod`: how large the crumbs are.
// (What each stuff is, for the sword: wreck.js.)
const stuff = std => (kind, spec) => {
  const material = std(spec);
  material.userData.kind = kind;
  return material;
};
// What fills a pot under its soil: not to be seen until the pot is broken.
const filling = kit => stuff(kit.std)('earth', { color: '#6b5c50', metalness: 0, roughness: 1, map: photo(kit, 'soil', true, 6) });
const soil = (kit, random, R, clod) => {
  const { std } = kit;
  const as = stuff(std);
  const group = new THREE.Group();
  const scale = 0.5 / R;
  const map = photo(kit, 'soil', true, scale);
  const [RINGS, AROUND] = [44, 110];
  const [p, uv, index] = [[], [], []];
  const heap = r => R * 0.05 * (1 - (r / R) ** 2);
  for (let i = 0; i <= RINGS; i++)
    for (let k = 0; k <= AROUND; k++) {
      const [r, a] = [(i / RINGS) * R, (k / AROUND) * Math.PI * 2];
      p.push(Math.cos(a) * r, heap(r), Math.sin(a) * r);
      uv.push(p[p.length - 3], -p[p.length - 1]);
    }
  for (let i = 0; i < RINGS; i++)
    for (let k = 0; k < AROUND; k++) {
      const q = i * (AROUND + 1) + k;
      index.push(q, q + AROUND + 2, q + AROUND + 1, q, q + 1, q + AROUND + 2);
    }
  const earth = new THREE.BufferGeometry();
  earth.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  earth.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  earth.setIndex(index);
  earth.computeVertexNormals();
  const ground = new THREE.Mesh(earth, as('earth', { color: '#cfc3b8', metalness: 0, roughness: 0.97, map, normalMap: photo(kit, 'soil-normal', false, scale), normalScale: new THREE.Vector2(1.5, 1.5), displacementMap: photo(kit, 'soil-height', false, scale), displacementScale: clod * 1.5, displacementBias: -clod * 0.75 }));
  group.add(ground);
  const lump = new THREE.IcosahedronGeometry(1, 2);
  {
    const at = lump.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < at.count; i++) {
      v.fromBufferAttribute(at, i);
      v.multiplyScalar(0.82 + 0.24 * Math.sin(v.x * 5.1 + v.y * 3.7) * Math.cos(v.z * 4.3 + v.y) + 0.07 * Math.sin(v.x * 13 + v.z * 11) * Math.cos(v.y * 12));
      at.setXYZ(i, v.x, v.y * 0.74, v.z);
    }
    lump.computeVertexNormals();
  }
  const [m, q, e, c, V, Z] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Euler(), new THREE.Color(), new THREE.Vector3(), new THREE.Vector3()];
  // (What lies on it: how many, how large against a clod, how long, its colour.)
  const strew = (geometry, material, many, size, shape, colour) => {
    const all = new THREE.InstancedMesh(geometry, material, many);
    for (let i = 0; i < many; i++) {
      const [a, r, s] = [random() * Math.PI * 2, Math.sqrt(random()) * (R - clod * 0.8), clod * size * (0.45 + random() * random() * 1.1)];
      m.compose(V.set(Math.cos(a) * r, heap(r) + s * 0.22, Math.sin(a) * r), q.setFromEuler(e.set((random() - 0.5) * 0.9, random() * 6, (random() - 0.5) * 0.9)), Z.set(s * shape[0], s * shape[1], s * shape[2]));
      all.setMatrixAt(i, m);
      all.setColorAt(i, colour(c, random));
    }
    group.add(all);
    return all;
  };
  const crumbMap = photo(kit, 'soil', true, 1);
  const crumbs = strew(lump, std({ color: '#ffffff', metalness: 0, roughness: 0.97, map: crumbMap }), 240, 0.62, [1, 1, 1], (c, r) => c.setScalar(0.65 + r() * 0.75));
  const bark = strew(lump, std({ color: '#ffffff', metalness: 0, roughness: 0.9, map: crumbMap }), 26, 0.95, [1.5, 0.28, 0.62], (c, r) => c.setRGB(1.5 + r() * 0.8, 1.05 + r() * 0.5, 0.75 + r() * 0.3));
  const perlite = strew(lump, std({ color: '#ffffff', metalness: 0, roughness: 0.95 }), 30, 0.34, [1, 1, 1], (c, r) => c.setScalar(0.42 + r() * 0.25));
  // Watered it darkens and shines; in three minutes it is dry again.
  let [wet, was] = [0, -1];
  const parts = [ground, crumbs, bark, perlite].map(o => ({ material: o.material, colour: o.material.color.clone(), rough: o.material.roughness }));
  return {
    group,
    water: dt => (wet = Math.min(1, wet + dt / 1.6)),
    dry(dt) {
      wet = Math.max(0, wet - dt / 180);
      if (Math.abs(wet - was) < 0.002) return;
      was = wet;
      const w = Math.min(1, wet * 1.5);
      parts.forEach(({ material, colour, rough }) => (material.color.copy(colour).multiplyScalar(1 - 0.52 * w), (material.roughness = rough - 0.55 * w)));
    }
  };
};

// A lance-shaped leaf along +z, folded a little along its middle and curling down: its dark face up, its pale one
// below (the left and the right half of its picture: a photographed leaf, ambientCG, CC0, straightened out).
const oliveLeaf = () => {
  const [p, uv, index] = [[], [], []];
  const N = 6;
  [0.00012, -0.00012].forEach((lift, side) => {
    const base = p.length / 3;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const w = 0.0056 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.94 + 0.05)), 0.8);
      const y = -0.007 * t * t + lift;
      [-1, 0, 1].forEach(s => {
        p.push(s * w, y + Math.abs(s) * w * 0.28, t * 0.056);
        uv.push(0.25 + s * 0.235 + side * 0.5, 0.02 + t * 0.96);
      });
    }
    for (let i = 0; i < N; i++)
      [0, 1].forEach(s => {
        const a = base + i * 3 + s;
        const quad = [a, a + 3, a + 1, a + 1, a + 3, a + 4];
        index.push(...(side ? quad.reverse() : quad));
      });
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
};

// Where the boughs go: they grow towards points scattered in the crown, until each has been reached.
const grow = random => {
  const STEP = 0.042;
  const nodes = [];
  const add = (at, parent) => nodes.push({ at, parent, kids: 0, r: 0 }) - 1;
  // (Three stems out of one gnarled foot.)
  let last = add(new THREE.Vector3(0, 0, 0), -1);
  for (let i = 1; i < 9; i++) last = add(new THREE.Vector3(Math.sin(i * 0.75) * 0.013, i * STEP, Math.cos(i * 0.9) * 0.011 - 0.011), last);
  [[0.5, 0.2], [-0.42, 0.34], [0.05, -0.5]].forEach(([dx, dz]) => {
    let from = last;
    const way = new THREE.Vector3(dx, 1, dz).normalize();
    for (let i = 0; i < 6; i++) {
      const next = nodes[from].at.clone().addScaledVector(way, STEP);
      next.x += (random() - 0.5) * 0.013;
      next.z += (random() - 0.5) * 0.013;
      from = add(next, from);
      way.y += 0.08;
      way.normalize();
    }
  });
  const goals = [];
  const middle = new THREE.Vector3(0, 0.98, 0);
  while (goals.length < 420) {
    const v = new THREE.Vector3(random() * 2 - 1, random() * 2 - 1, random() * 2 - 1);
    const l = v.length();
    // (Fuller towards the outside; its outline uneven.)
    const reach = 0.86 + 0.14 * Math.sin(Math.atan2(v.z, v.x) * 3 + 1) * Math.cos(v.y * 4);
    if (l > reach || l < 0.25 || random() > 0.35 + l * 0.65) continue;
    goals.push(new THREE.Vector3(v.x * 0.46, v.y * 0.47, v.z * 0.46).add(middle));
  }
  const pull = new THREE.Vector3();
  for (let round = 0; round < 46 && goals.length; round++) {
    const pulls = new Map();
    for (let g = goals.length - 1; g >= 0; g--) {
      let [near, best] = [-1, 0.42 * 0.42];
      for (let n = 0; n < nodes.length; n++) {
        const d = nodes[n].at.distanceToSquared(goals[g]);
        if (d < best) [near, best] = [n, d];
      }
      if (near < 0) continue;
      if (best < 0.055 * 0.055) {
        goals.splice(g, 1);
        continue;
      }
      if (!pulls.has(near)) pulls.set(near, new THREE.Vector3());
      pulls.get(near).add(pull.copy(goals[g]).sub(nodes[near].at).normalize());
    }
    pulls.forEach((v, n) => {
      if (v.lengthSq() < 1e-6 || nodes[n].kids > 3) return;
      nodes[n].kids += 1;
      add(nodes[n].at.clone().addScaledVector(v.normalize(), STEP).add(new THREE.Vector3((random() - 0.5) * 0.012, (random() - 0.5) * 0.012, (random() - 0.5) * 0.012)), n);
    });
  }
  // As thick as all that it carries.
  nodes.forEach(n => (n.kids = 0));
  nodes.forEach(n => n.parent >= 0 && (nodes[n.parent].kids += 1));
  const POWER = 2.35;
  for (let i = nodes.length - 1; i >= 0; i--) {
    const n = nodes[i];
    n.r = Math.max(n.r, Math.pow(0.0013, POWER));
    if (n.parent >= 0) nodes[n.parent].r += n.r;
  }
  const scale = 0.03 / Math.pow(nodes[0].r, 1 / POWER);
  nodes.forEach(n => (n.r = Math.max(0.0012, Math.pow(n.r, 1 / POWER) * scale)));
  return nodes;
};

// One mesh of all the boughs: each a run of rings from a fork to its tip, following the thickest way on.
const wood = nodes => {
  const kids = nodes.map(() => []);
  nodes.forEach((n, i) => n.parent >= 0 && kids[n.parent].push(i));
  kids.forEach(k => k.sort((a, b) => nodes[b].r - nodes[a].r));
  const [p, normal, uv, index] = [[], [], [], []];
  const run = (start, first) => {
    const line = [start, first];
    while (kids[line[line.length - 1]].length) line.push(kids[line[line.length - 1]][0]);
    const points = line.map(i => nodes[i].at);
    const curve = points.length > 2 ? new THREE.CatmullRomCurve3(points) : new THREE.LineCurve3(points[0], points[1]);
    const thick = line.map((i, k) => (k || start === 0 ? nodes[i].r : nodes[first].r * 1.12));
    const rows = (line.length - 1) * (thick[0] > 0.008 ? 3 : 1);
    const around = thick[0] > 0.012 ? 14 : thick[0] > 0.004 ? 7 : 4;
    const frames = curve.computeFrenetFrames(rows, false);
    let long = 0;
    let before = null;
    const base = p.length / 3;
    for (let r = 0; r <= rows; r++) {
      const at = curve.getPoint(r / rows);
      const k = (r / rows) * (thick.length - 1);
      const i = Math.min(thick.length - 2, Math.floor(k));
      let R = thick[i] + (thick[i + 1] - thick[i]) * (k - i);
      if (start === 0) R *= 1 + 0.5 * Math.exp(-at.y / 0.03); // (the foot spreads)
      if (before) long += at.distanceTo(before);
      before = at;
      for (let a = 0; a <= around; a++) {
        const w = (a / around) * Math.PI * 2;
        const knot = R > 0.009 ? 1 + 0.13 * Math.sin(w * 3 + at.y * 17) * Math.sin(at.y * 31 + w) + 0.06 * Math.sin(w * 7 - at.y * 23) : 1;
        const n = frames.normals[r].clone().multiplyScalar(Math.cos(w)).addScaledVector(frames.binormals[r], Math.sin(w));
        p.push(at.x + n.x * R * knot, at.y + n.y * R * knot, at.z + n.z * R * knot);
        normal.push(n.x, n.y, n.z);
        uv.push((a / around) * Math.max(1, Math.round(thick[0] / 0.014)) * 0.5, long * 3.2);
      }
    }
    for (let r = 0; r < rows; r++)
      for (let a = 0; a < around; a++) {
        const q = base + r * (around + 1) + a;
        index.push(q, q + 1, q + around + 1, q + 1, q + around + 2, q + around + 1);
      }
    line.slice(1).forEach(i => kids[i].slice(1).forEach(k => run(i, k)));
  };
  kids[0].forEach(k => run(0, k));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return { geometry: g, kids };
};

/** The olive tree. Returns { root, update(time) }. */
export function buildOlive(kit) {
  const { std, surface, tex } = kit;
  const as = stuff(std);
  const random = seeded(2718);
  const root = new THREE.Group();
  // The pot: cast concrete, dark, its rim a little thicker.
  const concrete = std({ color: '#5a5d62', metalness: 0, roughness: 0.95, ...surface('floor', 1.6, { normal: 0.12 }) });
  concrete.userData.kind = 'stone';
  const TOP = 0.5;
  root.add(new THREE.Mesh(turned([[0, 0.012], [0.15, 0.012], [0.153, 0], [0.165, 0], [0.171, 0.006], [0.232, TOP - 0.052], [0.246, TOP - 0.048], [0.25, TOP - 0.043], [0.253, TOP - 0.006], [0.248, TOP], [0.229, TOP], [0.225, TOP - 0.005], [0.219, TOP - 0.06], [0.151, 0.045], [0.146, 0.04], [0, 0.04]], 72), concrete));
  root.add(new THREE.Mesh(turned([[0, 0.041], [0.145, 0.041], [0.15, 0.046], [0.2175, TOP - 0.061], [0.2175, TOP - 0.058], [0, TOP - 0.058]], 48), filling(kit)));
  const top = soil(kit, random, 0.221, 0.012);
  top.group.position.y = TOP - 0.05;
  root.add(top.group);

  const tree = new THREE.Group();
  tree.position.y = TOP - 0.055;
  root.add(tree);
  const nodes = grow(random);
  const { geometry, kids } = wood(nodes);
  const load = (file, colour) => {
    const t = tex(new THREE.TextureLoader().load(`/textures/city/${file}.webp`));
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    if (colour) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const bark = as('wood', { color: '#b9b2a4', metalness: 0, roughness: 0.95, map: load('bark', true), normalMap: load('bark-normal'), normalScale: new THREE.Vector2(1.1, 1.1) });
  bark.userData.inside = 'trunk';
  tree.add(new THREE.Mesh(geometry, bark));

  // Leaves in pairs along the thin twigs, each pair a quarter turn from the last, and one at every tip.
  const places = [];
  const [way, side, up, out] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  nodes.forEach((n, i) => {
    if (n.parent < 0 || n.r > 0.0042 || n.at.y < 0.42) return;
    const from = nodes[n.parent].at;
    way.copy(n.at).sub(from).normalize();
    side.set(way.z, 0, -way.x);
    if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
    side.normalize();
    up.crossVectors(way, side);
    for (let k = 0; k < 3; k++) {
      const at = from.clone().lerp(n.at, (k + 0.5) / 3);
      const quarter = (i + k) * 1.45 + random() * 0.5;
      [0, Math.PI].forEach(half => {
        if (random() < 0.1) return;
        out.copy(side).multiplyScalar(Math.cos(quarter + half)).addScaledVector(up, Math.sin(quarter + half)).multiplyScalar(0.85).addScaledVector(way, 0.75);
        out.y += 0.12;
        places.push([at, out.clone().normalize()]);
      });
    }
    if (!kids[i].length) places.push([n.at.clone(), way.clone()]);
  });
  const leaves = new THREE.InstancedMesh(oliveLeaf(), as('leaf', { color: '#ffffff', metalness: 0, roughness: 0.5, map: photo(kit, 'olive', true), normalMap: photo(kit, 'olive-normal'), normalScale: new THREE.Vector2(0.9, 0.9) }), places.length);
  const [m, x, y, c, size] = [new THREE.Matrix4(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Color(), new THREE.Vector3()];
  places.forEach(([at, z], i) => {
    // (Its dark face to the sky, more or less.)
    y.set((random() - 0.5) * 0.9, 1, (random() - 0.5) * 0.9);
    x.crossVectors(y, z).normalize();
    y.crossVectors(z, x);
    const s = 0.72 + random() * 0.5;
    m.makeBasis(x, y, z).scale(size.set(s, s, s)).setPosition(at);
    leaves.setMatrixAt(i, m);
    // (Darker inside the crown, where little light gets; a few of them young or yellowing.)
    const deep = Math.min(1, Math.hypot(at.x, at.y - 0.98, at.z) / 0.42);
    const k = (0.45 + 0.65 * deep * deep) * (0.8 + random() * 0.4);
    const old = random() < 0.03 ? 1.6 : 1;
    leaves.setColorAt(i, c.setRGB(k * old * (0.95 + random() * 0.15), k * (old > 1 ? 1.25 : 1), k * 0.95));
  });
  tree.add(leaves);
  // Olives, here and there.
  const fruit = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0062, 12, 9).scale(1, 1.35, 1), std({ color: '#ffffff', metalness: 0, roughness: 0.36 }), 46);
  for (let i = 0; i < fruit.count; i++) {
    const [at] = places[Math.floor(random() * places.length)];
    fruit.setMatrixAt(i, m.identity().setPosition(at.x + (random() - 0.5) * 0.012, at.y - 0.016, at.z + (random() - 0.5) * 0.012));
    fruit.setColorAt(i, random() < 0.45 ? c.setRGB(0.035, 0.022, 0.035) : c.setRGB(0.14, 0.17, 0.045));
  }
  tree.add(fruit);
  const aim = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.7, 0.62).translate(0, 0.85, 0));
  aim.visible = false;
  root.add(aim);
  return {
    root,
    aim,
    soil: { y: TOP - 0.045, r: 0.13 }, // (how far from its middle to pour)
    water: top.water,
    // The wind, 70 floors up: the crown leans and comes back.
    update(time, dt) {
      top.dry(dt);
      tree.rotation.set(0.008 * Math.sin(time * 0.83) + 0.004 * Math.sin(time * 2.3), 0, 0.009 * Math.sin(time * 0.67 + 1) + 0.004 * Math.sin(time * 1.9));
    }
  };
}

/** The small snake plant, about 26 cm tall with its pot. */
export function buildSnakePlant(kit) {
  const { std, mats } = kit;
  const as = stuff(std);
  const random = seeded(977);
  const root = new THREE.Group();
  const glaze = std({ color: '#d8d4cb', metalness: 0, roughness: 0.42 });
  glaze.userData.kind = 'ceramic';
  const pot = new THREE.Group();
  root.add(pot);
  const TOP = 0.088;
  pot.add(new THREE.Mesh(turned([[0, 0.002], [0.045, 0.002], [0.047, 0], [0.058, 0], [0.061, 0.003], [0.063, 0.011], [0.0615, 0.0125], [0.059, 0.0115], [0.057, 0.006], [0, 0.006]], 64), mats.walnut));
  pot.add(new THREE.Mesh(turned([[0, 0.007], [0.035, 0.007], [0.0395, 0.009], [0.0435, 0.015], [0.0515, TOP - 0.004], [0.0512, TOP - 0.001], [0.0495, TOP], [0.0478, TOP - 0.001], [0.0465, TOP - 0.016], [0.0385, 0.015], [0.037, 0.0135], [0, 0.0135]], 64), glaze));
  pot.add(new THREE.Mesh(turned([[0, 0.0138], [0.0368, 0.0138], [0.0382, 0.0152], [0.0462, TOP - 0.0165], [0.0462, TOP - 0.0148], [0, TOP - 0.0148]], 40), filling(kit)));
  bakeGroup(pot);
  const top = soil(kit, random, 0.0472, 0.0036);
  top.group.position.y = TOP - 0.013;
  root.add(top.group);

  // Its blades: dark green, crossed by paler bands with ragged edges, a yellow line down each side, finely ribbed.
  const skin = as('leaf', { color: '#ffffff', metalness: 0, roughness: 0.46, map: photo(kit, 'snake', true), normalMap: photo(kit, 'snake-normal'), normalScale: new THREE.Vector2(0.55, 0.55) });
  const blade = (tall, wide, lean, twist) => {
    const [p, uv, index] = [[], [], []];
    const [ROWS, HALF] = [22, 6];
    const ring = HALF * 2;
    for (let r = 0; r <= ROWS; r++) {
      const t = r / ROWS;
      // Narrow at the foot, widest at a third, a point at the end.
      const w = (wide / 2) * Math.max(0.015, (0.55 + 0.45 * Math.sin(Math.min(1, t / 0.42) * Math.PI * 0.5)) * Math.pow(1 - Math.pow(t, 3.2), 0.8));
      const thick = 0.0016 * (1 - 0.7 * t) * Math.min(1, w / 0.004);
      const a = twist * t;
      const bend = lean * t * t * tall;
      for (let k = 0; k <= ring; k++) {
        const front = k <= HALF;
        const s = front ? (k / HALF) * 2 - 1 : 1 - ((k - HALF) / HALF) * 2;
        const [lx, lz] = [s * w, s * s * w * 0.42 + (front ? 1 : -1) * thick * Math.sqrt(Math.max(0, 1 - s * s)) + 0.0014 * Math.sin(t * 13 + twist * 9) * s];
        p.push(lx * Math.cos(a) + lz * Math.sin(a), t * tall, -lx * Math.sin(a) + lz * Math.cos(a) - bend);
        uv.push((s + 1) / 2, t * Math.min(1, tall / 0.17));
      }
    }
    for (let r = 0; r < ROWS; r++)
      for (let k = 0; k < ring; k++) {
        const q = r * (ring + 1) + k;
        index.push(q, q + 1, q + ring + 1, q + 1, q + ring + 2, q + ring + 1);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    g.computeVertexNormals();
    return g;
  };
  const leaves = new THREE.Group();
  root.add(leaves);
  [[0.172, 0.027, 0.06, 0.3, 0, 0.004], [0.15, 0.028, 0.16, -0.4, 1.3, 0.013], [0.158, 0.026, 0.2, 0.5, 2.7, 0.014], [0.128, 0.029, 0.26, -0.3, 4.0, 0.016], [0.139, 0.025, 0.22, 0.4, 5.2, 0.015], [0.096, 0.026, 0.42, 0.2, 0.6, 0.024], [0.105, 0.025, 0.4, -0.5, 2.05, 0.025], [0.082, 0.025, 0.5, 0.35, 3.4, 0.025], [0.09, 0.024, 0.46, -0.2, 4.7, 0.025], [0.06, 0.02, 0.5, 0.3, 5.75, 0.03]].forEach(([tall, wide, lean, twist, turn, r]) => {
    const leaf = new THREE.Mesh(blade(tall, wide, lean, twist), skin);
    leaf.position.set(-Math.sin(turn) * r, TOP - 0.015, -Math.cos(turn) * r);
    leaf.rotation.y = turn;
    leaves.add(leaf);
  });
  bakeGroup(leaves);
  const aim = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.27, 0.17).translate(0, 0.135, 0));
  aim.visible = false;
  root.add(aim);
  return { root, aim, soil: { y: TOP - 0.011, r: 0.036 }, water: top.water, update: (time, dt) => top.dry(dt) };
}
