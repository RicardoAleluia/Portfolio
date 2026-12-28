import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { COMMON, CONCRETE, EYE, G, GRASS, OUT } from './cityglsl';
import { lit, place } from './streetlife';

// Where the trees go into the ground. In the pavement each has its bed: earth within a granite kerb, low plants, and
// in the streets an iron guard on three sides. On grass, a ring of bare earth. Metres; along the street is x, the
// kerb of the road at +z.
const [STONE, EARTH, IRON, PLANT, BARE] = [0, 1, 2, 3, 4];

const tag = (g, part, lean = 0) => {
  const plain = g.index ? g.toNonIndexed() : g;
  plain.deleteAttribute('uv');
  plain.setAttribute('aPart', new THREE.Float32BufferAttribute(new Float32Array(plain.attributes.position.count).fill(part + lean), 1));
  return plain;
};
const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

// Low ground cover: `many` tufts of three leaves each, thinner about the trunk.
const plants = (rand, many, spot) => {
  const at = [];
  for (let i = 0; i < many; i++) {
    const [x, z] = spot();
    const from = rand() * 6.28;
    for (let k = 0; k < 3; k++) {
      const a = from + k * 2.1 + rand() * 0.6;
      const [c, s, long, high] = [Math.cos(a), Math.sin(a), 0.12 + rand() * 0.16, 0.12 + rand() * 0.2];
      at.push(x - s * 0.05, 0.08, z + c * 0.05, x + s * 0.05, 0.08, z - c * 0.05, x + c * long, 0.08 + high, z + s * long);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.computeVertexNormals();
  // (Lit as a low cushion, not leaf by leaf.)
  const n = g.attributes.normal;
  for (let i = 0; i < n.count; i++) n.setXYZ(i, n.getX(i) * 0.35, 1, n.getZ(i) * 0.35);
  return g;
};

const [LONG, DEEP] = [1.25, 0.74];
const street = (rand, near) =>
  mergeGeometries([
    ...[-1, 1].flatMap(s => [tag(box(LONG * 2, 0.17, 0.13, 0, 0.085, s * (DEEP - 0.065)), STONE), tag(box(0.13, 0.17, DEEP * 2 - 0.26, s * (LONG - 0.065), 0.085, 0), STONE)]),
    tag(new THREE.PlaneGeometry(LONG * 2 - 0.2, DEEP * 2 - 0.2).rotateX(-Math.PI / 2).translate(0, 0.12, 0), EARTH),
    ...(near
      ? [
          // (Open towards the road, where car doors swing.)
          ...[-1, 1].flatMap(s => [...[-1, 1].map(e => tag(box(0.035, 0.56, 0.035, s * (LONG - 0.065), 0.4, e * (DEEP - 0.065)), IRON)), ...[0.36, 0.64].map(y => tag(box(0.022, 0.022, DEEP * 2 - 0.13, s * (LONG - 0.065), y, 0), IRON))]),
          ...[-0.4, 0.4].map(x => tag(box(0.035, 0.56, 0.035, x, 0.4, -DEEP + 0.065), IRON)),
          ...[0.36, 0.64].map(y => tag(box(LONG * 2 - 0.13, 0.022, 0.022, 0, y, -DEEP + 0.065), IRON)),
          tag(plants(rand, 46, () => {
            for (;;) {
              const p = [(rand() * 2 - 1) * (LONG - 0.22), (rand() * 2 - 1) * (DEEP - 0.22)];
              if (Math.hypot(...p) > 0.3) return p;
            }
          }), PLANT)
        ]
      : [])
  ]);
const round = rand =>
  mergeGeometries([
    tag(new THREE.LatheGeometry([[1.02, 0], [1.02, 0.16], [1.18, 0.16], [1.18, 0]].reverse().map(p => new THREE.Vector2(...p)), 28), STONE),
    tag(new THREE.CircleGeometry(1.03, 28).rotateX(-Math.PI / 2).translate(0, 0.11, 0), EARTH),
    tag(plants(rand, 40, () => {
      const [a, r] = [rand() * 6.28, 0.42 + 0.48 * Math.sqrt(rand())];
      return [Math.cos(a) * r, Math.sin(a) * r];
    }), PLANT)
  ]);
const bare = () => tag(new THREE.CircleGeometry(1.5, 20).rotateX(-Math.PI / 2), BARE);

const vertex = /* glsl */ `
  attribute float aPart; attribute vec4 iAt; // x, z, which way, height of the ground
  attribute vec2 iKind; // chance; how deep the bed is, across the pavement
  varying vec3 vP; varying vec3 vN; varying vec3 vEye; varying vec3 vWhat; varying vec3 vIn;
  ${place}
  void main() {
    vWhat = vec3(aPart, iKind.x, 0.0); vIn = position;
    vP = vec3(iAt.x, ${G.toFixed(1)} + iAt.w, iAt.y) + turned(position * vec3(1.0, 1.0, iKind.y), iAt.z);
    vN = turned(normal, iAt.z);
    ${EYE}
    gl_Position = projectionMatrix * modelViewMatrix * vec4(vP + normalize(vEye - vP) * (aPart > 3.5 ? 1.75 : 2.0), 1.0);
  }`;
const fragment = /* glsl */ `
  ${COMMON}
  ${lit}
  varying vec3 vP; varying vec3 vN; varying vec3 vEye; varying vec3 vWhat; varying vec3 vIn;
  void main() {
    if (uScan < 9.0) discard;
    vec3 n = normalize(vN), look = normalize(vP - vEye);
    if (dot(n, look) > 0.0) n = -n;
    float part = vWhat.x, seed = vWhat.y, alpha = 1.0;
    float crumb = noise(vP.xz * 9.0) * 0.55 + noise(vP.xz * 27.0) * 0.45;
    vec3 base;
    if (part < 0.5) base = vec3(0.27, 0.265, 0.25) * photo(${CONCRETE}, (vP.xz + vP.y) / 1.3);
    else if (part < 1.5) {
      // Earth, with what grows low on it; darker about the trunk and along the kerb.
      base = mix(vec3(0.030, 0.021, 0.014), vec3(0.070, 0.050, 0.033), crumb);
      float green = smoothstep(0.40, 0.62, noise(vP.xz * 4.3 + seed * 9.0)) * (0.55 + 0.45 * step(0.25, seed));
      base = mix(base, vec3(0.040, 0.078, 0.022) * (0.5 + crumb), green * smoothstep(0.18, 0.45, length(vIn.xz)));
    } else if (part < 2.5) base = vec3(0.016, 0.018, 0.018);
    else if (part < 3.5) base = mix(vec3(0.038, 0.080, 0.022), vec3(0.085, 0.125, 0.040), fract(seed * 13.0 + noise(vP.xz * 3.0))) * (0.45 + 2.4 * clamp(vIn.y - 0.08, 0.0, 0.3));
    else {
      float r = length(vIn.xz) / 1.5;
      base = mix(vec3(0.036, 0.026, 0.017) * (0.6 + 0.8 * crumb), vec3(0.048, 0.074, 0.028) * photo(${GRASS}, vP.xz / 2.7), smoothstep(0.30, 0.62, r + (crumb - 0.5) * 0.35));
      alpha = smoothstep(1.0, 0.70, r + (crumb - 0.5) * 0.3);
      if (alpha < 0.02) discard;
    }
    vec3 c = base * fallen(vP, n, seed * 6.28) * 1.7;
    if (part > 1.5 && part < 2.5) c += fallen(vP, reflect(look, n), seed) * 0.05;
    gl_FragColor = vec4(hazed(c, vP, vEye), alpha);
    ${OUT}
  }`;

/**
 * trees: [{ x, z, on: 'street' | 'park' | 'grass', turn, deep, away }]; glow, plot: the park's light, as in streetlife.js.
 */
export function buildPits({ trees, glow, plot, rand, tools: { show, material, instanced, ahead } }) {
  const light = { uGlow: { value: glow }, uPlot: { value: plot } };
  const solid = material(vertex, fragment, { side: THREE.DoubleSide }, light);
  const soft = material(vertex, fragment, { transparent: true, depthWrite: false }, light);
  const near = t => t.away < 420;
  [
    [street(rand, true), trees.filter(t => t.on === 'street' && near(t)), solid, 10.6],
    [street(rand, false), trees.filter(t => t.on === 'street' && !near(t)), solid, 10.6],
    [round(rand), trees.filter(t => t.on === 'park'), solid, 10.6],
    [bare(), trees.filter(t => t.on === 'grass'), soft, -1.5]
  ].forEach(([g, list, look, order]) => {
    if (!list.length) return g.dispose();
    const set = instanced(g, list.length, { iAt: [4, list.flatMap(t => [t.x, t.z, t.turn, t.on === 'grass' ? 0.42 : 0.02])], iKind: [2, list.flatMap(t => [rand(), t.deep])] });
    set.setAttribute('aPart', g.attributes.aPart);
    const all = show(new THREE.Mesh(set, look), order);
    ahead?.split(all, i => [list[i].x, G, G + 1.2, list[i].z, 2]);
  });
}
