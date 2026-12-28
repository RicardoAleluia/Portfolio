import * as THREE from 'three';
import { byTier } from '../lib/tier';
import { buildFountain } from './fountain';
import { buildNearTrees } from './neartrees';
import { buildPits } from './pits';
import { buildStreetLife } from './streetlife';
import { COMMON, CONCRETE, EYE, G, GRASS, OUT, random, WALK } from './cityglsl';

// The green of the city: Bryant Park at the foot of the tower, laid out as it really is (lawn, gravel,
// bluestone, ivy beds, fountain, every tree where it stands), and the trees of the streets and parks about.
const PAVED = 1;
const BED = 2;
const FLOWERS = 3;
const WATER = 4;
const LAWN = 5;

const sheet = (w, h, paint, srgb = true) => {
  const c = document.createElement('canvas');
  [c.width, c.height] = [w, h];
  paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  return t;
};

// Four sprays of real leaves (photographed: CC0, ambientCG), the ones underneath in the shade of the rest.
const leafSheet = (rand, photo, size) =>
  sheet(size, size, g => {
    const cell = photo.width / 3;
    // Each leaf, in five strengths of light.
    const cut = Array.from({ length: 45 }, (_, i) => {
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const q = c.getContext('2d');
      const [k, shade] = [i % 9, Math.floor(i / 9)];
      q.drawImage(photo, (k % 3) * cell, Math.floor(k / 3) * cell, cell, cell, 0, 0, 64, 64);
      q.globalCompositeOperation = 'source-atop';
      q.fillStyle = `rgba(6,9,4,${[0.74, 0.55, 0.34, 0.14, 0][shade]})`;
      q.fillRect(0, 0, 64, 64);
      return c;
    });
    const half = size / 4;
    for (let k = 0; k < 4; k++) {
      const [cx, cy] = [half + 2 * half * (k % 2), half + 2 * half * Math.floor(k / 2)];
      const twigs = Array.from({ length: 9 }, () => [rand() * 6.28, 0.35 + 0.55 * rand()]);
      const N = 210;
      for (let i = 0; i < N; i++) {
        const [a0, l0] = twigs[i % 9];
        const r = half * 0.86 * l0 * Math.sqrt(rand());
        const a = a0 + (rand() - 0.5) * 0.9;
        const w = half * (0.17 + 0.10 * rand());
        g.save();
        g.translate(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        g.rotate(a + (rand() - 0.5) * 2.2);
        g.scale(1, 0.55 + 0.45 * rand()); // (seen a little from the side)
        g.drawImage(cut[Math.floor(rand() * 9) + 9 * Math.min(4, Math.floor((i / N) * 3.6 + rand() * 1.6))], -w / 2, -w / 2, w, w);
        g.restore();
      }
    }
  });

const treeVertex = /* glsl */ `
  attribute vec4 iAt;   // foot, and the crown's half width
  attribute vec4 iKind; // height, turn, tint, how much of the park's own light it gets
  attribute vec3 aLeaf; // the spray's place on the sheet; how deep in the crown (bark: 2)
  varying vec3 vP; varying vec3 vN; varying vec3 vEye; varying vec2 vUv; varying float vDeep; varying float vUp; flat varying vec3 vTree;
  void main() {
    float c = cos(iKind.y), s = sin(iKind.y);
    vec3 p = vec3(position.x * c - position.z * s, position.y, position.x * s + position.z * c);
    vN = vec3(normal.x * c - normal.z * s, normal.y, normal.x * s + normal.z * c);
    vP = iAt.xyz + p * vec3(iAt.w, iKind.x, iAt.w);
    vUv = aLeaf.xy; vDeep = aLeaf.z; vUp = position.y;
    vTree = vec3(iKind.z, iKind.w, iAt.w);
    ${EYE}
    gl_Position = projectionMatrix * modelViewMatrix * vec4(vP + normalize(vEye - vP) * 2.5, 1.0);
  }`;
const treeFragment = /* glsl */ `
  ${COMMON}
  uniform sampler2D uLeaf; uniform sampler2D uGlow; uniform vec4 uPlot;
  varying vec3 vP; varying vec3 vN; varying vec3 vEye; varying vec2 vUv; varying float vDeep; varying float vUp; flat varying vec3 vTree;
  void main() {
    if (uScan < 9.0) discard;
    vec3 n = normalize(vN);
    vec3 c;
    // From below: street and park lamps under the crowns. From above: the glow of the towers all round.
    vec3 sky = vec3(0.105, 0.112, 0.122) * (0.75 + 0.45 * vTree.y);
    // (In the park, each crown is lit by the lamp posts that really stand about it.)
    vec3 posts = max(vec3(0.0), textureLod(uGlow, (vP.xz - uPlot.xy) / uPlot.zw, 2.0).rgb - 0.065);
    vec3 lamps = mix(vec3(1.0, 0.80, 0.55) * (0.10 + 0.22 * noise(vP.xz * 0.09 + 3.0)), posts * 1.15 + vec3(0.02), step(0.5, vTree.y));
    if (vDeep > 1.5) {
      vec3 bark = mix(vec3(0.20, 0.18, 0.13), vec3(0.42, 0.40, 0.30), step(0.52, noise(vec2(atan(n.z, n.x) * 3.0, vP.y * 1.3))));
      c = bark * (lamps * 1.6 * (1.2 - vUp) + sky * 0.4);
    } else {
      vec4 leaf = texture2D(uLeaf, vUv);
      float px = length(fwidth(vUv)) * float(textureSize(uLeaf, 0).x);
      if (leaf.a * (1.0 + 0.14 * px) < 0.45) discard;
      vec3 green = leaf.rgb / max(leaf.a, 0.2);
      green = mix(green, vec3(dot(green, vec3(0.35, 0.5, 0.15))), 0.58) * mix(vec3(0.80, 0.86, 0.84), vec3(1.06, 0.98, 0.78), vTree.x);
      // Deep in the crown and between its boughs it is nearly dark.
      float open = mix(0.12, 1.0, vDeep * vDeep);
      float top = 0.5 + 0.5 * n.y;
      float clump = 0.55 + 0.9 * noise(vP.xz * 0.75 + vP.y * 0.4);
      vec3 light = sky * (0.12 + 1.0 * top * top) * open * clump * 1.9;
      light += lamps * (0.10 + 0.95 * (1.0 - top)) * mix(1.25, 0.16, clamp((vUp - 0.35) / 0.6, 0.0, 1.0)) * (0.35 + 0.65 * open);
      // (Leaves let through the light of the lamps under them.)
      light += lamps * vec3(0.8, 1.0, 0.35) * 0.35 * (1.0 - vDeep) * (0.4 + 0.6 * clump);
      light *= 0.86 + 0.26 * dot(n.xz, vec2(-0.6, -0.8));
      c = green * light * 1.65;
    }
    gl_FragColor = vec4(hazed(c, vP, vEye), 1.0);
    ${OUT}
  }`;

const parkVertex = /* glsl */ `
  varying vec3 vP; varying vec3 vEye; varying vec2 vAt;
  void main() {
    vP = position; vAt = uv;
    ${EYE}
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position + normalize(vEye - position) * 1.7, 1.0);
  }`;
const lawnFragment = /* glsl */ `
  ${COMMON}
  uniform sampler2D uGround; uniform sampler2D uGlow;
  varying vec3 vP; varying vec3 vEye; varying vec2 vAt;
  void main() {
    if (uScan < 9.0) discard;
    vec4 g = texture2D(uGround, vAt);
    if (g.a < 0.02) discard;
    vec3 glow = texture2D(uGlow, vAt).rgb;
    vec3 c = g.rgb / max(g.a, 0.01);
    // (Grass where it is green, worn and uneven; elsewhere stone, with its stains.)
    float turf = smoothstep(1.35, 1.8, c.g / max(0.004, c.r + 0.3 * c.b));
    vec3 blades = photo(${GRASS}, vP.xz / 1.9), worn = photo(${WALK}, vP.xz / 17.0), patch2 = photo(${CONCRETE}, vP.xz / 29.0);
    float tuft = dot(blades, vec3(0.333));
    vec3 grass = mix(vec3(tuft), blades, 0.4) * mix(vec3(1.0), worn, 0.55) * mix(vec3(1.0), patch2, 0.8);
    vec3 stone = mix(vec3(1.0), photo(${WALK}, vP.xz / 2.6), 0.6) * mix(vec3(1.0), worn, 0.6);
    c *= mix(stone, grass, turf);
    c *= vec3(0.075, 0.079, 0.084) + glow * 1.05;
    gl_FragColor = vec4(hazed(c, vP, vEye), g.a);
    ${OUT}
  }`;

// One tree of planes' build: a pale trunk that forks, and a crown of leaf sprays in lobes. Unit size: half a
// crown wide, one tree high.
const treeGeometry = (rand, sprays) => {
  const [position, normal, leaf, index] = [[], [], [], []];
  const crown = [0, 0.63, 0];
  const lobes = Array.from({ length: 9 }, (_, i) => {
    const a = i * 2.4 + rand();
    const r = i < 1 ? 0 : i < 4 ? 0.36 + 0.08 * rand() : 0.56 + 0.1 * rand();
    return [Math.cos(a) * r, i < 1 ? 0.82 : i < 4 ? 0.72 + 0.1 * rand() : 0.52 + 0.14 * rand(), Math.sin(a) * r, 0.36 + 0.12 * rand()];
  });
  const tall = 0.42; // (a lobe is this much of its width high, in units of the tree's height)
  for (let i = 0; i < sprays; i++) {
    const [lx, ly, lz, lr] = lobes[i % lobes.length];
    const z = 1 - 2 * ((i + 0.5) / sprays) ** 1.15;
    const a = i * 2.39996 + rand() * 0.6;
    const s = Math.sqrt(Math.max(0, 1 - z * z));
    const out = new THREE.Vector3(Math.cos(a) * s, z, Math.sin(a) * s);
    const at = new THREE.Vector3(lx + out.x * lr, ly + out.y * lr * tall, lz + out.z * lr);
    // (Turned to face outwards, though not all alike.)
    const face = out.clone().add(new THREE.Vector3(rand() - 0.5, rand() * 0.5 - 0.1, rand() - 0.5).multiplyScalar(0.9)).normalize();
    const u = new THREE.Vector3(0, 1, 0).cross(face).normalize().applyAxisAngle(face, rand() * 6.28);
    const w = new THREE.Vector3().crossVectors(face, u);
    const size = (sprays > 60 ? 0.185 : 0.40) * (0.75 + 0.55 * rand());
    const round = new THREE.Vector3(at.x, (at.y - crown[1]) * 2.6, at.z);
    const deep = Math.min(1, Math.max(0, round.length() * 1.05 - 0.12 + 0.35 * out.y));
    const n = round.normalize().multiplyScalar(0.55).addScaledVector(out, 0.65).normalize();
    const cell = [0.5 * (i % 2), 0.5 * (Math.floor(i / 2) % 2)];
    const first = position.length / 3;
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([p, q]) => {
      position.push(at.x + (u.x * p + w.x * q) * size, at.y + (u.y * p + w.y * q) * size * 0.45, at.z + (u.z * p + w.z * q) * size);
      normal.push(n.x, n.y, n.z);
      leaf.push(cell[0] + 0.25 + p * 0.245, cell[1] + 0.25 + q * 0.245, deep);
    });
    index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  const limb = (a, b, ra, rb) => {
    const first = position.length / 3;
    for (let e = 0; e < 2; e++) for (let k = 0; k < 6; k++) {
      const t = (k / 6) * Math.PI * 2;
      const [p, r] = e ? [b, rb] : [a, ra];
      position.push(p[0] + Math.cos(t) * r, p[1], p[2] + Math.sin(t) * r);
      normal.push(Math.cos(t), 0, Math.sin(t));
      leaf.push(0, 0, 2);
    }
    for (let k = 0; k < 6; k++) {
      const [p, q] = [first + k, first + ((k + 1) % 6)];
      index.push(p, p + 6, q, q, p + 6, q + 6);
    }
  };
  limb([0, 0, 0], [0.02, 0.36, 0.01], 0.075, 0.05);
  [0, 2.1, 4.3].forEach(a => limb([0.02, 0.34, 0.01], [0.34 * Math.cos(a), 0.62, 0.34 * Math.sin(a)], 0.042, 0.018));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('aLeaf', new THREE.Float32BufferAttribute(leaf, 3));
  g.setIndex(index);
  return g;
};

/**
 * plots: [{ kind, ring: [[x, z]…] }] bottom first (the first is the park itself); trees: [[x, z]…];
 * woods: [[x, z]…] the trees of the other parks; `tools`: { show, material, instanced, own, point }.
 */
export function buildPark({ plots, trees, woods, walkers = [], poles = [], leaves, front, middle, tools, lowPower, tar, towards, lawns }) {
  const { show, material, instanced, own, point, warm } = tools;
  const rand = random(4207);
  const between = (a, b) => a + (b - a) * rand();
  const inside = ([x, z], r) => {
    let hit = false;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > z !== r[j][1] > z && x < ((r[j][0] - r[i][0]) * (z - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) hit = !hit;
    return hit;
  };
  const park = plots[0].ring;
  const [x0, x1, z0, z1] = [Math.min(...park.map(p => p[0])) - 1, Math.max(...park.map(p => p[0])) + 1, Math.min(...park.map(p => p[1])) - 1, Math.max(...park.map(p => p[1])) + 1];
  const [W, H] = [x1 - x0, z1 - z0];
  const lawn = plots.find(p => p.kind === LAWN).ring;
  const within = kind => plots.filter(p => p.kind === kind);
  const own1 = trees.filter(t => inside(t, park));
  const on = (p, kinds) => {
    let top = 0;
    plots.forEach(q => inside(p, q.ring) && (top = q.kind));
    return kinds.includes(top);
  };

  // The lamp posts: along the walks under the trees, a lighter row round the lawn.
  const lamps = [];
  for (let x = x0 + 5; x < x1; x += 9.5) for (let z = z0 + 5; z < z1; z += 9.5) {
    const p = [x + between(-2.5, 2.5), z + between(-2.5, 2.5)];
    if (inside(p, park) && on(p, [PAVED]) && own1.some(t => Math.hypot(t[0] - p[0], t[1] - p[1]) < 9)) lamps.push(p);
  }

  // Out late, as ever: bistro tables with their green chairs, some taken, people standing about, others on the grass.
  const things = { chair: [], table: [], lantern: lamps.map(([x, z]) => [x, z, rand() * 6.28, 1]), pole: poles };
  const people = [];
  const free = [];
  const clear = (x, z, r) => !free.some(q => Math.hypot(q[0] - x, q[1] - z) < q[2] + r) && !lamps.some(q => Math.hypot(q[0] - x, q[1] - z) < 0.5 + r) && !own1.some(q => Math.hypot(q[0] - x, q[1] - z) < 0.6 + r) && free.push([x, z, r]);
  const group = (x, z, r, pose) => {
    const many = rand() < 0.3 ? 1 : 2 + Math.floor(rand() * 2.4);
    const from = rand() * 6.28;
    for (let k = 0; k < many; k++) {
      const a = from + (k / many) * 6.28 + between(-0.3, 0.3);
      people.push({ pose, x: x + Math.sin(a) * r * (many > 1), z: z + Math.cos(a) * r * (many > 1), turn: many > 1 ? a + Math.PI + between(-0.25, 0.25) : a });
    }
  };
  for (let i = 0, set = 0; i < 30000 && set < 520; i++) {
    const p = [between(x0, x1), between(z0, z1)];
    if (!inside(p, park) || !on(p, [PAVED])) continue;
    const table = rand() < 0.6;
    if (!clear(...p, table ? 1.15 : 0.8)) continue;
    set++;
    if (!table) {
      group(...p, 0.48, 'stand');
      continue;
    }
    things.table.push([...p, rand() * 6.28, 0]);
    const from = rand() * 6.28;
    const seats = 2 + Math.floor(rand() * 2);
    for (let k = 0; k < seats; k++) {
      const a = from + (k / seats) * 6.28 + between(-0.25, 0.25);
      const [x, z, turn] = [p[0] + Math.sin(a) * 0.72, p[1] + Math.cos(a) * 0.72, a + Math.PI + between(-0.2, 0.2)];
      things.chair.push([x, z, turn, 0]);
      if (rand() < 0.45) people.push({ pose: 'sit', x: x - Math.sin(turn) * 0.1, z: z - Math.cos(turn) * 0.1, turn });
    }
  }
  for (let i = 0; i < 160; i++) {
    const p = [between(x0, x1), between(z0, z1)];
    if (inside(p, lawn) && on(p, [LAWN]) && clear(...p, 1.4)) rand() < 0.75 ? group(...p, 0.85, 'grass') : group(...p, 0.5, 'stand');
  }
  // And those who stroll through: up and down whatever straight way is clear of tables, trees and other people.
  // (Dice of their own: the rest of the park stays as it was.)
  {
    const dice = random(811);
    const stops = [...free, ...lamps.map(p => [...p, 0.5]), ...own1.map(t => [t[0], t[1], 0.6])];
    const long = Math.atan2(...[...park].map((p, i) => [park[(i + 1) % park.length][1] - p[1], park[(i + 1) % park.length][0] - p[0]]).sort((a, b) => Math.hypot(...b) - Math.hypot(...a))[0]);
    const taken = [];
    for (let i = 0; i < 9000 && taken.length < (lowPower ? 90 : 240); i++) {
      const p = [x0 + dice() * W, z0 + dice() * H];
      const free1 = q => inside(q, park) && on(q, [PAVED, LAWN]);
      if (!free1(p) || (on(p, [LAWN]) && dice() < 0.72)) continue;
      const a = long + Math.floor(dice() * 4) * (Math.PI / 2) + (dice() < 0.55 ? 0 : (dice() - 0.5) * 1.5);
      const [dx, dz] = [Math.cos(a), Math.sin(a)];
      let [back, on1] = [-60, 60];
      stops.forEach(([x, z, r]) => {
        const [u, v] = [(x - p[0]) * dx + (z - p[1]) * dz, Math.abs((z - p[1]) * dx - (x - p[0]) * dz)];
        if (v > r + 0.3) return;
        if (u > 0) on1 = Math.min(on1, u - r - 0.4);
        else back = Math.max(back, u + r + 0.4);
      });
      if (on1 - back < 11 || on1 < 0 || back > 0) continue;
      const reach = (end, way) => {
        let t = 0;
        while (t < end && free1([p[0] + dx * way * (t + 1), p[1] + dz * way * (t + 1)])) t += 1;
        return Math.min(t, end);
      };
      [back, on1] = [-reach(-back, -1), reach(on1, 1)];
      if (on1 - back < 11) continue;
      // (Not two on the same line.)
      const mid = [p[0] + (dx * (on1 + back)) / 2, p[1] + (dz * (on1 + back)) / 2];
      if (taken.some(q => Math.hypot(q[0] - mid[0], q[1] - mid[1]) < 1.6)) continue;
      taken.push(mid);
      const pair = dice() < 0.35 ? 2 : 1;
      const speed = 0.85 + dice() * 0.55;
      const chance = dice();
      for (let k = 0; k < pair; k++) people.push({ pose: 'walk', x: p[0] + dx * back - dz * k * 0.55, z: p[1] + dz * back + dx * k * 0.55, run: [dx, dz, on1 - back, speed], dice, chance: pair > 1 ? chance : null });
    }
  }

  // --- Its ground, painted from the map ---
  const S = lowPower ? 1024 : 2048;
  const T = Math.round((S * H) / W);
  const px = S / W;
  const ground = sheet(S, T, g => {
    const trace = r => {
      g.beginPath();
      r.forEach(([x, z]) => g.lineTo((x - x0) * px, (z - z0) * px));
      g.closePath();
    };
    const tile = (size, paint) => {
      const c = document.createElement('canvas');
      c.width = c.height = size;
      paint(c.getContext('2d'), size);
      return g.createPattern(c, 'repeat');
    };
    const speckle = (q, size, tones, n, r0, r1) => {
      for (let i = 0; i < n; i++) {
        q.fillStyle = tones[Math.floor(rand() * tones.length)];
        q.beginPath();
        q.arc(rand() * size, rand() * size, between(r0, r1), 0, 7);
        q.fill();
      }
    };
    // Bluestone flags, cut to 60 × 90 cm.
    const flags = tile(Math.round(px * 7.2), (q, n) => {
      q.fillStyle = '#6d6f70';
      q.fillRect(0, 0, n, n);
      const [a, b] = [n / 12, n / 8];
      for (let i = 0; i < 12; i++) for (let j = 0; j < 8; j++) {
        const v = Math.round(between(100, 132));
        q.fillStyle = `rgb(${v},${v + 2},${v + 1})`;
        q.fillRect(i * a + 0.5, (j + (i % 2) / 2) * b + 0.5, a - 1, b - 1);
      }
    });
    const ivy = tile(256, (q, n) => {
      q.fillStyle = '#1d2a15';
      q.fillRect(0, 0, n, n);
      speckle(q, n, ['#2c401d', '#24361a', '#374b22', '#182410', '#405527'], 2600, 1, 3.2);
    });
    const blooms = tile(128, (q, n) => {
      q.fillStyle = '#26381a';
      q.fillRect(0, 0, n, n);
      speckle(q, n, ['#33491f', '#1d2c14', '#8a5a72', '#b8a8b0', '#a07a3c', '#6c3f5c'], 700, 1, 2.6);
    });
    g.save();
    trace(park);
    g.clip();
    g.fillStyle = flags;
    g.fillRect(0, 0, S, T);
    plots.slice(1).forEach(({ kind, ring }) => {
      trace(ring);
      if (kind === LAWN) {
        g.fillStyle = '#4b5f3a';
        g.fill();
        g.save();
        g.clip();
        // Mown in broad bands, worn where people cross it.
        const [lx0, lx1] = [Math.min(...lawn.map(p => p[0])), Math.max(...lawn.map(p => p[0]))];
        for (let x = lx0, i = 0; x < lx1; x += 3.2, i++) {
          g.fillStyle = i % 2 ? 'rgba(150,215,95,0.022)' : 'rgba(10,40,5,0.02)';
          g.fillRect((x - x0) * px, 0, 3.2 * px, T);
        }
        for (let i = 0; i < 9000; i++) {
          g.fillStyle = rand() < 0.5 ? 'rgba(120,180,70,0.16)' : 'rgba(15,45,10,0.16)';
          g.fillRect(rand() * S, rand() * T, between(1, 5), between(1, 5));
        }
        for (let i = 0; i < 30; i++) {
          const [x, z, r] = [between(lx0, lx1), between(z0, z1), between(1.5, 6)];
          const b = g.createRadialGradient((x - x0) * px, (z - z0) * px, 0, (x - x0) * px, (z - z0) * px, r * px);
          b.addColorStop(0, 'rgba(140,140,60,0.13)');
          b.addColorStop(1, 'rgba(140,140,60,0)');
          g.fillStyle = b;
          g.fillRect(0, 0, S, T);
        }
        g.restore();
        // Its stone kerb, and the gravel round it.
        g.lineWidth = 0.5 * px;
        g.strokeStyle = '#a6a49c';
        g.stroke();
        return;
      }
      g.fillStyle = kind === BED ? ivy : kind === FLOWERS ? blooms : flags;
      g.fill();
      if (kind === BED || kind === FLOWERS) {
        g.lineWidth = 0.28 * px;
        g.strokeStyle = '#8f8d86';
        g.stroke();
      }
      if (kind === WATER && ring.length > 40) {
        // (The fountain itself is built: here only the wet, and the shade along its foot.)
        const [u, w] = [0, 1].map(k => ((Math.min(...ring.map(p => p[k])) + Math.max(...ring.map(p => p[k]))) / 2 - [x0, z0][k]) * px);
        const b = g.createRadialGradient(u, w, 5.2 * px, u, w, 8.5 * px);
        b.addColorStop(0, 'rgba(10,10,9,0.62)');
        b.addColorStop(0.2, 'rgba(12,12,11,0.3)');
        b.addColorStop(1, 'rgba(12,12,11,0)');
        g.fillStyle = b;
        g.fillRect(u - 9 * px, w - 9 * px, 18 * px, 18 * px);
      }
    });
    // Shade under the crowns.
    own1.forEach(([x, z]) => {
      const [u, w, r] = [(x - x0) * px, (z - z0) * px, 4.6 * px];
      const b = g.createRadialGradient(u, w, 0, u, w, r);
      b.addColorStop(0, 'rgba(6,8,6,0.45)');
      b.addColorStop(1, 'rgba(6,8,6,0)');
      g.fillStyle = b;
      g.fillRect(u - r, w - r, 2 * r, 2 * r);
    });
    // The shade under the tables and the people (they themselves: streetlife.js).
    [...things.table.map(p => [...p, 0.5]), ...things.chair.map(p => [...p, 0.32]), ...people.map(p => [p.x, p.z, 0, 0, 0.36])].forEach(([x, z, , , r]) => {
      const [u, w] = [(x - x0) * px, (z - z0) * px];
      const b = g.createRadialGradient(u, w, 0, u, w, r * px);
      b.addColorStop(0, 'rgba(0,0,0,0.5)');
      b.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = b;
      g.fillRect(u - r * px, w - r * px, 2 * r * px, 2 * r * px);
    });
    g.restore();
  });
  ground.flipY = false;
  // --- The light that falls on it ---
  const glow = sheet(512, Math.round((512 * H) / W), (g, w, h) => {
    const k = w / W;
    g.fillStyle = '#4a4a46';
    g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'lighter';
    const pool = (x, z, r, colour, strength) => {
      const [u, v] = [(x - x0) * k, (z - z0) * k];
      const b = g.createRadialGradient(u, v, 0, u, v, r * k);
      [[0, 1], [0.12, 0.72], [0.3, 0.32], [0.6, 0.08], [1, 0]].forEach(([at, much]) => b.addColorStop(at, `rgba(${colour},${much * strength})`));
      g.fillStyle = b;
      g.fillRect(u - r * k, v - r * k, 2 * r * k, 2 * r * k);
    };
    // (The lawn is floodlit from a roof across the avenue, evenly.)
    g.save();
    g.beginPath();
    lawn.forEach(([x, z]) => g.lineTo((x - x0) * k, (z - z0) * k));
    g.filter = 'blur(5px)';
    g.fillStyle = 'rgb(88,90,84)';
    g.fill();
    g.restore();
    lamps.forEach(([x, z]) => pool(x, z, 11, '255,236,206', 0.66));
    within(WATER).forEach(p => {
      const c = p.ring.reduce((s, q) => [s[0] + q[0] / p.ring.length, s[1] + q[1] / p.ring.length], [0, 0]);
      pool(...c, p.ring.length > 40 ? 22 : 9, '255,205,140', p.ring.length > 40 ? 0.5 : 0.1);
    });
  });
  glow.flipY = false;
  own.push(ground, glow);
  {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([x0, G + 0.05, z0, x1, G + 0.05, z0, x1, G + 0.05, z1, x0, G + 0.05, z1], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    g.setIndex([0, 2, 1, 0, 3, 2]);
    show(new THREE.Mesh(g, material(parkVertex, lawnFragment, { transparent: true, depthWrite: false }, { uGround: { value: ground }, uGlow: { value: glow } })), -1.6);
  }

  // --- The fountain ---
  const pond = within(WATER).sort((a, b) => b.ring.length - a.ring.length)[0].ring;
  {
    const c = [0, 1].map(k => (Math.min(...pond.map(p => p[k])) + Math.max(...pond.map(p => p[k]))) / 2);
    // (Beside its wall, where the map has four small rings, stand tubs of plants.)
    const planters = within(WATER).map(({ ring }) => [0, 1].map(k => ring.reduce((sum, p) => sum + p[k], 0) / ring.length)).map(p => [p, Math.hypot(p[0] - c[0], p[1] - c[1])]).filter(([, away]) => away > 3 && away < 9).map(([p, away]) => p.map((q, k) => c[k] + ((q - c[k]) / away) * 6.05));
    buildFountain({ centre: c, planters, rand: random(1912), lowPower, tools });
  }
  // Lamps show between the crowns (drawn as though the leaves in front of some had parted).
  lamps.forEach(p => point(p[0], G + 4.2, p[1], [1.5, 1.35, 1.1], rand() < 0.62 ? 1.5 : 0.85, [rand() < 0.75 ? 30 : 6, 0, 0, 0]));

  const life = buildStreetLife({ people: [...people, ...walkers], things, glow, plot: new THREE.Vector4(x0, z0, W, H), rand, tools });

  // --- Trees ---
  const leaf = leafSheet(rand, leaves, lowPower ? 512 : 1024);
  own.push(leaf);
  const standing = [...own1.map(p => [...p, 1]), ...trees.filter(t => !inside(t, park)).map(p => [...p, 0]), ...woods.map(p => [...p, 2])];
  const sets = [[], []];
  standing.forEach(([x, z, kind]) => {
    const away = Math.hypot(x - front, z - middle);
    if (away > 2600 || (lowPower && kind !== 1 && rand() < 0.5)) return;
    // Old planes in the park, set close; younger trees in the streets.
    const half = kind === 1 ? between(3.7, 5.2) : kind ? between(4, 6.5) : between(2.4, 4.2);
    const high = kind === 1 ? between(17, 22.5) : kind ? between(12, 19) : half * between(2.5, 3.1);
    sets[away < 620 && !lowPower ? 0 : 1].push({ at: [x, G, z, half], kind: [high, rand() * 6.28, rand() ** 1.4, kind === 1 ? 1 : 0.35], sort: kind });
  });
  const places = [];
  sets.forEach((list, far) => {
    if (!list.length) return;
    const g = treeGeometry(rand, far ? 30 : byTier(250, 180, 90));
    const set = instanced(g, list.length, { iAt: [4, list.flatMap(t => t.at)], iKind: [4, list.flatMap(t => t.kind)] });
    set.setAttribute('aLeaf', g.attributes.aLeaf);
    const all = show(new THREE.Mesh(set, material(treeVertex, treeFragment, { side: THREE.DoubleSide }, { uLeaf: { value: leaf }, uGlow: { value: glow }, uPlot: { value: new THREE.Vector4(x0, z0, W, H) } })), 10.5);
    if (!tools.ahead) {
      places.push({ list, at: set.attributes.iAt });
      return;
    }
    // (They are written to again, when the telescope puts others in their place.)
    set.attributes.iAt.setUsage(THREE.DynamicDrawUsage);
    tools.ahead.split(all, i => [list[i].at[0], G, G + list[i].kind[0] * 1.2, list[i].at[2], list[i].at[3] * 1.4]).forEach(({ ids, geometry }) => places.push({ list: ids.map(i => list[i]), at: geometry.attributes.iAt }));
  });
  // Each in its bed of earth: in the pavement a kerbed one, on grass a bare ring.
  {
    const green = lawns.map(ring => ({ ring, box: [Math.min, Math.max].flatMap(f => [0, 1].map(k => f(...ring.map(p => p[k])))) }));
    const onGrass = (x, z) => green.some(({ ring, box }) => x > box[0] && z > box[1] && x < box[2] && z < box[3] && inside([x, z], ring));
    const beds = sets.flat().flatMap(({ at: [x, , z], sort }) => {
      const away = Math.hypot(x - front, z - middle);
      if (away > 1300) return [];
      if (sort === 1) return on([x, z], [PAVED, 0]) ? [{ x, z, on: 'park', turn: 0, deep: 1, away }] : [];
      if (sort === 2 || onGrass(x, z)) return [{ x, z, on: 'grass', turn: 0, deep: 1, away }];
      const [ux, uz] = towards(x, z);
      // (Close to the road it is made narrower, so as not to reach into it.)
      const deep = tar(x + ux * 0.85, z + uz * 0.85) ? 0.62 : 1;
      return [{ x, z, on: 'street', turn: Math.atan2(ux, uz), deep, away }];
    });
    buildPits({ trees: beds, glow, plot: new THREE.Vector4(x0, z0, W, H), rand, tools });
  }
  // --- What the telescope is turned on, drawn in full (neartrees.js) in the plain ones' place ---
  let asked = null;
  let was = '';
  const close = buildNearTrees({ show, material, own, warm, blade: leaves, onReady: () => ((was = ''), look(asked)) });
  // The lamp each stands by: in the park the nearest post; in the street one some way along the kerb.
  const lampFor = t => {
    if (t.lamp) return t.lamp;
    const [x, , z] = t.at;
    if (t.sort === 1) {
      const p = lamps.reduce((b, q) => (Math.hypot(q[0] - x, q[1] - z) < Math.hypot(b[0] - x, b[1] - z) ? q : b), lamps[0]);
      return (t.lamp = [p[0], G + 4.2, p[1], 0.9]);
    }
    const a = t.kind[1] * 3;
    return (t.lamp = [x + Math.cos(a) * 5.5, G + 8.4, z + Math.sin(a) * 5.5, 1.5]);
  };
  function look(at) {
    asked = at;
    const near = at && at.field < 0.12;
    if (near) close.load();
    if (!close.ready()) return;
    // (Chosen anew only when it has turned some way.)
    const mark = near ? [at.yaw / (at.field * 0.12), at.pitch / (at.field * 0.12), at.field * 1e4].map(Math.round).join() : '';
    if (mark === was) return;
    was = mark;
    close.begin();
    const taken = new Set();
    if (near) {
      const dir = [Math.cos(at.pitch) * Math.cos(at.yaw), Math.sin(at.pitch), Math.cos(at.pitch) * Math.sin(at.yaw)];
      const found = [];
      places.forEach(({ list }) =>
        list.forEach(t => {
          const v = [t.at[0] - at.x, G + t.kind[0] / 2 - at.y, t.at[2] - at.z];
          const d = Math.hypot(...v);
          if (d > 75 / at.field) return;
          const off = Math.acos(Math.min(1, (v[0] * dir[0] + v[1] * dir[1] + v[2] * dir[2]) / d));
          if (off < at.field * 0.95 + (t.kind[0] * 0.6) / d) found.push([d, t]);
        })
      );
      found.sort((a, b) => a[0] - b[0]);
      found.forEach(([d, t]) => close.add(t.sort === 1 ? 1 : t.sort === 2 ? 1 : 0, t.at, [t.kind[0], t.kind[1], t.kind[2], t.sort === 1 ? 1 : t.sort === 2 ? 0.7 : 0.35], lampFor(t), d * at.field < 15) && taken.add(t));
    }
    close.end();
    places.forEach(({ list, at: a }) => {
      list.forEach((t, i) => (a.array[i * 4 + 1] = taken.has(t) ? -1e6 : G));
      a.needsUpdate = true;
    });
  }
  return { standing, look: at => (life.look(at), look(at)), people: life.count, load: close.load, trees: standing.length, lamps: lamps.length };
}
