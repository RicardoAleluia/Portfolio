import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { block, metric, tube } from './kit';
import { patch } from './scan';

// The sofa, in metres: two seats in woven wool on thin black steel. Loose cushions with some give in
// them, welted seams, two throw pillows. It faces +z; origin on the floor at the middle of its back.
export const SOFA = { width: 2.05, arm: 0.575 };

const wave = (x, y, z, s) => Math.sin(x * 9.1 + s * 1.7 + Math.sin(z * 7.3 + s) * 1.3) * Math.cos(z * 8.3 - s + Math.sin(y * 11 + x * 5) * 1.1) + 0.5 * Math.sin((x + z) * 19 + s * 3 + y * 13);

/**
 * A stuffed cushion w x h x d: rounded by r, its faces swollen by `puff` [x, y, z], creased near its
 * edges, pressed in on top by `sag` where people sit.
 */
const stuffed = (w, h, d, { r = 0.05, puff = [0.01, 0.03, 0.015], crease = 0.0022, sag = 0, seed = 1 } = {}) => {
  const half = [w / 2, h / 2, d / 2];
  const inner = half.map(v => v - r);
  const v = new THREE.Vector3();
  const o = new THREE.Vector3();
  const shape = (x, y, z) => {
    v.set(x, y, z);
    o.set(...[x, y, z].map((a, i) => Math.min(inner[i], Math.max(-inner[i], a))));
    v.sub(o);
    if (v.lengthSq() > 1e-12) v.normalize().multiplyScalar(r);
    v.add(o);
    const [a, b, c] = [x / half[0], y / half[1], z / half[2]];
    const [ka, kb, kc] = [1 - a * a, 1 - b * b, 1 - c * c].map(k => Math.max(0, k) ** 0.7);
    v.x += Math.sign(a) * Math.abs(a) ** 3 * puff[0] * kb * kc;
    v.y += Math.sign(b) * Math.abs(b) ** 3 * puff[1] * ka * kc;
    v.z += Math.sign(c) * Math.abs(c) ** 3 * puff[2] * ka * kb;
    if (sag && b > 0) v.y -= sag * b * Math.exp(-(a * a * 2.6 + (c + 0.1) ** 2 * 3));
    // Creases: strongest a little in from the seams, none on them.
    const near = Math.max(Math.abs(a) * (1 - ka * 0.4), Math.abs(c) * (1 - kc * 0.4));
    const n = wave(x, y, z, seed) * crease * (0.35 + 0.9 * near ** 3);
    const l = Math.hypot(v.x / half[0], v.y / half[1], v.z / half[2]) || 1;
    return [v.x + (n * v.x) / half[0] / l, v.y + (n * v.y) / half[1] / l, v.z + (n * v.z) / half[2] / l];
  };
  const steps = size => Math.max(8, Math.min(48, Math.round(size / 0.018)));
  let g = new THREE.BoxGeometry(w, h, d, steps(w), steps(h), steps(d));
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  g = mergeVertices(g, 1e-5);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, ...shape(p.getX(i), p.getY(i), p.getZ(i)));
  g.computeVertexNormals();
  // The welt round it at y = side * h / 2 (or, `flat`, round its front and back at z).
  const welt = (side, flat = false) => {
    const pts = [];
    const [A, B] = flat ? [half[0], half[1]] : [half[0], half[2]];
    const n = 26;
    const corner = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    corner.forEach(([a, b], k) => {
      const [c, e] = corner[(k + 1) % 4];
      for (let i = 0; i < n; i++) {
        const t = i / n;
        const [x, y] = [A * (a + (c - a) * t), B * (b + (e - b) * t)];
        pts.push(flat ? shape(x, y, side * half[2]) : shape(x, side * half[1], y));
      }
    });
    return metric(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(q => new THREE.Vector3(...q)), true), 220, 0.0042, 7, true));
  };
  return { geometry: metric(g), welt };
};

// A throw pillow s x s: two faces sewn at the edge, fat in the middle, ears at the corners.
const pillow = (s, t, seed) => {
  const n = 44;
  const position = [];
  const index = [];
  [1, -1].forEach((side, k) => {
    for (let j = 0; j <= n; j++) {
      for (let i = 0; i <= n; i++) {
        const [a, b] = [(i / n) * 2 - 1, (j / n) * 2 - 1];
        const full = Math.max(0, (1 - a ** 4) * (1 - b ** 4)) ** 0.62 * (0.72 + 0.28 * (1 - Math.max(a * a, b * b)));
        const pull = 1 - 0.07 * (1 - b * b) * Math.abs(a) ** 6 - 0.0;
        const pull2 = 1 - 0.07 * (1 - a * a) * Math.abs(b) ** 6;
        const rim = Math.max(Math.abs(a), Math.abs(b));
        const z = side * (t / 2) * full + 0.004 * wave(a * 0.5, b * 0.5, side * 0.3, seed) * rim * (1 - rim ** 8) * side;
        position.push((a * s * pull) / 2, (b * s * pull2) / 2, z);
      }
    }
    const at = k * (n + 1) ** 2;
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const [p, q, r, u] = [at + j * (n + 1) + i, at + j * (n + 1) + i + 1, at + (j + 1) * (n + 1) + i, at + (j + 1) * (n + 1) + i + 1];
        index.push(...(side > 0 ? [p, q, u, p, u, r] : [p, u, q, p, r, u]));
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return metric(g);
};

export function buildSofa(kit) {
  const { mats, surface, own, std } = kit;
  const root = new THREE.Group();
  const put = (geometry, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    root.add(mesh);
    return mesh;
  };
  // Wool: the light it catches at the edges is its nap (sheen), never a gloss.
  const weave = surface('linen', 2.4, { normal: 1 });
  const wool = (color, sheen) => own(patch(new THREE.MeshPhysicalMaterial({ color, metalness: 0, roughness: 1, sheen: 0.55, sheenRoughness: 0.75, sheenColor: new THREE.Color(sheen), envMapIntensity: 0.75, ...weave })));
  const grey = wool('#c9c4bb', '#8d8a84');
  const char = wool('#5b5d62', '#55575c');
  const rust = wool('#a8603f', '#8a5a42');
  [grey, char, rust].forEach(m => (m.userData.kind = 'fabric'));
  const steel = std({ color: '#111214', metalness: 0.6, roughness: 0.45 });
  const W = SOFA.width;
  const ARM = 0.19;
  const seatW = (W - ARM * 2) / 2;

  // Legs: two sled frames in flat bar.
  [-1, 1].forEach(s => {
    const x = s * (W / 2 - 0.2);
    put(block(0.03, 0.01, 0.78, 0.002), steel, x, 0.006, 0.48);
    [0.1, 0.86].forEach(z => put(block(0.03, 0.12, 0.01, 0.002), steel, x, 0.066, z));
  });
  put(block(W - 0.1, 0.012, 0.8, 0.003), steel, 0, 0.124, 0.48);
  // Frame, back and arms, stuffed and upholstered.
  const base = stuffed(W - 0.02, 0.17, 0.9, { r: 0.035, puff: [0.002, 0.002, 0.004], crease: 0.001, seed: 2 });
  put(base.geometry, grey, 0, 0.215, 0.475);
  const back = stuffed(W - ARM * 2 + 0.05, 0.56, 0.17, { r: 0.05, puff: [0, 0.006, 0.006], crease: 0.0014, seed: 5 });
  put(back.geometry, grey, 0, 0.47, 0.1, -0.05);
  [-1, 1].forEach(s => {
    const arm = stuffed(ARM, 0.445, 0.92, { r: 0.05, puff: [0.008, 0.007, 0.006], crease: 0.0016, seed: 8 + s });
    put(arm.geometry, grey, s * (W / 2 - ARM / 2), 0.35, 0.475);
    [-1, 1].forEach(k => {
      // (Welted round its outer and inner faces.)
      const pts = [];
      const [hy, hz, r] = [0.2225, 0.46, 0.05];
      const inset = 0.0148;
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([b, c], q) => {
        for (let i = 0; i <= 6; i++) {
          const a = ((q + 2 + i / 6) * Math.PI) / 2;
          pts.push(new THREE.Vector3(k * (ARM / 2 - inset + 0.004), b * 0 + (Math.sign(Math.sin(a + 1e-6 * (i - 3))) || 1) * (hy - r) + Math.sin(a) * (r - inset + 0.004), (Math.sign(Math.cos(a + 1e-6 * (i - 3))) || 1) * (hz - r) + Math.cos(a) * (r - inset + 0.004) + c * 0));
        }
      });
      put(metric(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.1), 240, 0.0042, 7, true)), grey, s * (W / 2 - ARM / 2), 0.35, 0.475);
    });
    // Seat and back cushions: loose, each a little different.
    const x = s * (seatW / 2);
    const seat = stuffed(seatW - 0.006, 0.17, 0.72, { r: 0.05, puff: [0.003, 0.02, 0.014], sag: 0.014, crease: 0.0026, seed: 3 + s });
    put(seat.geometry, grey, x, 0.385, 0.565);
    put(seat.welt(1), grey, x, 0.385, 0.565);
    put(seat.welt(-1), grey, x, 0.385, 0.565);
    const rest = stuffed(seatW - 0.012, 0.44, 0.17, { r: 0.06, puff: [0.004, 0.012, 0.036], crease: 0.0036, seed: 12 + s * 2 });
    const [ry, rz, tilt] = [0.655, 0.27, -0.2];
    put(rest.geometry, grey, x, ry, rz, tilt);
    put(rest.welt(1, true), grey, x, ry, rz, tilt);
  });
  // Two throw pillows, leaning where someone left them.
  put(pillow(0.46, 0.15, 3), char, W / 2 - 0.4, 0.655, 0.42, -0.42, -0.3, 0.1);
  put(pillow(0.4, 0.13, 7), rust, W / 2 - 0.62, 0.62, 0.5, -0.5, -0.12, -0.12);
  put(pillow(0.46, 0.15, 5), char, -W / 2 + 0.41, 0.655, 0.42, -0.42, 0.34, -0.08);
  put(tube([[W / 2 - 0.2, 0.131, 0.05], [-W / 2 + 0.2, 0.131, 0.05]], 0.004, 2, 8), mats.dark);
  return root;
}
