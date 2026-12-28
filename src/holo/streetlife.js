import * as THREE from 'three';
import { isHigh } from '../lib/tier';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { COMMON, CONCRETE, EYE, G, OUT } from './cityglsl';

// What stands on the ground: people out late (standing, walking, on a chair, on the grass), the park's bistro
// tables and chairs, and the lamp posts. In full where the telescope is aimed; to the naked eye the people are
// plain figures. Metres; everything faces +z and stands on y = 0.
const [SKIN, COAT, LEGS, HAIR, SHOE, LONG, BAG] = [0, 1, 2, 3, 4, 5, 6];
const [PAINT, GLASS, STEEL] = [0, 1, 2];

const tagged = (g, part, swing = 0, pivot = 0) => {
  const n = g.attributes.position.count;
  g.deleteAttribute('uv');
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(new Float32Array(n).fill(part), 1));
  g.setAttribute('aSwing', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [swing, pivot]).flat(), 2));
  return g;
};
// A closed, rounded shell through rings [x, y, z, across, deep?]: limbs, trunks.
const limb = (rings, around = 9) => {
  const at = rings.map(r => new THREE.Vector3(r[0], r[1], r[2]));
  const [position, index] = [[], []];
  rings.forEach((r, i) => {
    const way = at[Math.min(i + 1, at.length - 1)].clone().sub(at[Math.max(i - 1, 0)]).normalize();
    const u = new THREE.Vector3(1, 0, 0).addScaledVector(way, -way.x).normalize();
    const v = new THREE.Vector3().crossVectors(u, way);
    for (let k = 0; k < around; k++) {
      const a = (k / around) * Math.PI * 2;
      position.push(...at[i].clone().addScaledVector(u, Math.cos(a) * r[3]).addScaledVector(v, Math.sin(a) * (r[4] ?? r[3])).toArray());
    }
  });
  for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < around; k++) {
    const [a, b] = [i * around + k, i * around + ((k + 1) % around)];
    index.push(a, b, a + around, b, b + around, a + around);
  }
  [0, rings.length - 1].forEach((i, end) => {
    const c = position.length / 3;
    position.push(...at[i].toArray());
    for (let k = 0; k < around; k++) index.push(...(end ? [c, i * around + k, i * around + ((k + 1) % around)] : [c, i * around + ((k + 1) % around), i * around + k]));
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  // (Whichever way the rings ran, its outside is outside.)
  g.computeBoundingBox();
  let out = 0;
  const [p, n] = [g.attributes.position, g.attributes.normal];
  for (let i = 0; i < rings.length * around; i++) {
    const c = at[Math.floor(i / around)];
    out += (p.getX(i) - c.x) * n.getX(i) + (p.getY(i) - c.y) * n.getY(i) + (p.getZ(i) - c.z) * n.getZ(i);
  }
  if (out < 0) {
    for (let i = 0; i < index.length; i += 3) [index[i], index[i + 1]] = [index[i + 1], index[i]];
    g.setIndex(index);
    g.computeVertexNormals();
  }
  return g;
};
const ball = (x, y, z, a, b, c, w = 10, h = 7) => new THREE.SphereGeometry(1, w, h).scale(a, b, c).translate(x, y, z);

// One person in a pose: how high the hips are, where a knee, an ankle, an elbow and a hand go.
const person = ({ hip, lean = 0, knee, ankle, elbow, hand, walks }) => {
  const parts = [];
  const add = (g, ...tag) => parts.push(tagged(g, ...tag));
  const trunk = [[0, -0.06, 0, 0.15, 0.115], [0, 0, 0, 0.172, 0.125], [0, 0.16, 0, 0.152, 0.108], [0, 0.32, 0.005, 0.168, 0.118], [0, 0.46, 0, 0.196, 0.118], [0, 0.55, -0.01, 0.182, 0.098], [0, 0.6, -0.012, 0.095, 0.075], [0, 0.625, -0.005, 0.062, 0.062]];
  const tip = (y, z) => [hip + y * Math.cos(lean) - z * Math.sin(lean), z * Math.cos(lean) + y * Math.sin(lean)];
  add(limb(trunk.map(([x, y, z, a, b]) => [x, ...tip(y, z), a, b]), 12), COAT);
  const [ny, nz] = tip(0.62, 0);
  add(limb([[0, ny - 0.03, nz, 0.052], [0, ny + 0.09, nz + 0.012, 0.05]], 8), SKIN);
  const [hy, hz] = [ny + 0.165, nz + 0.025];
  add(ball(0, hy, hz, 0.074, 0.108, 0.092, 12, 9), SKIN);
  add(ball(0, hy - 0.012, hz + 0.092, 0.014, 0.024, 0.02, 6, 5), SKIN);
  add(ball(0, hy + 0.03, hz - 0.022, 0.085, 0.1, 0.093, 12, 8), HAIR);
  add(limb([[0, hy + 0.02, hz - 0.06, 0.085, 0.05], [0, hy - 0.12, hz - 0.07, 0.088, 0.045], [0, hy - 0.26, hz - 0.085, 0.07, 0.03]], 9), LONG);
  add(ball(0, ...tip(0.3, -0.19), 0.13, 0.2, 0.085, 10, 7), BAG);
  [-1, 1].forEach(s => {
    const [sy, sz] = tip(0.5, -0.005);
    const [sleeve, wrist] = [elbow, hand];
    const [moves, turns] = [walks ? -s * 0.8 : s, sy];
    const arm = [[s * 0.185, sy, sz, 0.058], [s * 0.212, sy - 0.07, sz, 0.056], [s * sleeve[0], sleeve[1], sleeve[2], 0.046], [s * wrist[0], wrist[1], wrist[2], 0.036]];
    add(limb(arm, 8), COAT, moves, turns);
    const reach = new THREE.Vector3(...wrist).sub(new THREE.Vector3(...sleeve)).normalize().multiplyScalar(0.07);
    add(ball(s * (wrist[0] + reach.x * 0.6), wrist[1] + reach.y, wrist[2] + reach.z, 0.034, 0.055, 0.045, 7, 5), SKIN, moves, turns);
    const mid = (a, b, t) => a + (b - a) * t;
    add(limb([[s * 0.088, hip + 0.02, 0, 0.088, 0.1], [s * mid(0.09, knee[0], 0.5), mid(hip, knee[1], 0.5), mid(0, knee[2], 0.5), 0.078], [s * knee[0], knee[1], knee[2], 0.058], [s * mid(knee[0], ankle[0], 0.4), mid(knee[1], ankle[1], 0.4), mid(knee[2], ankle[2], 0.4) - 0.01, 0.056], [s * ankle[0], ankle[1], ankle[2], 0.046]], 9), LEGS, walks ? s : 0, hip);
    add(ball(s * ankle[0], ankle[1] - 0.045, ankle[2] + 0.055, 0.045, 0.042, 0.13, 8, 6), SHOE, walks ? s : 0, hip);
  });
  const g = mergeGeometries(parts.map(p => (p.index ? p : p)));
  parts.forEach(p => p.dispose());
  return g;
};
const POSES = {
  stand: { hip: 0.9, knee: [0.1, 0.48, 0.02], ankle: [0.115, 0.09, -0.01], elbow: [0.25, 1.14, -0.03], hand: [0.2, 0.93, 0.1] },
  walk: { hip: 0.9, lean: 0.04, knee: [0.09, 0.48, 0.03], ankle: [0.09, 0.09, 0], elbow: [0.24, 1.14, -0.03], hand: [0.225, 0.92, 0.07], walks: true },
  sit: { hip: 0.52, lean: 0.06, knee: [0.12, 0.52, 0.43], ankle: [0.12, 0.09, 0.4], elbow: [0.26, 0.8, 0.12], hand: [0.13, 0.76, 0.36] },
  grass: { hip: 0.12, lean: -0.16, knee: [0.15, 0.44, 0.33], ankle: [0.13, 0.09, 0.6], elbow: [0.26, 0.45, 0.06], hand: [0.17, 0.46, 0.3] }
};
// The same person from the balcony, 280 m up: head, coat, arms and legs, and no more.
// (They are some seven pixels high: on the weaker machines with a few corners less.)
const figure = ({ hip, lean = 0, knee, ankle, elbow, hand, walks }) => {
  const tip = (y, z) => [hip + y * Math.cos(lean) - z * Math.sin(lean), z * Math.cos(lean) + y * Math.sin(lean)];
  const less = isHigh ? 0 : 1;
  const parts = [
    tagged(limb([[0, ...tip(-0.06, 0), 0.17, 0.13], [0, ...tip(0.46, 0), 0.22, 0.14], [0, ...tip(0.6, 0), 0.08, 0.07]], 6 - 2 * less), COAT),
    tagged(ball(0, ...tip(0.77, 0.03), 0.1, 0.13, 0.11, 6 - 2 * less, 4 - less), HAIR),
    tagged(ball(0, ...tip(0.74, 0.085), 0.075, 0.1, 0.07, 5 - less, 3 - less), SKIN),
    ...[-1, 1].flatMap(s => [
      tagged(limb([[s * 0.2, ...tip(0.5, 0), 0.06], [s * elbow[0], elbow[1], elbow[2], 0.055], [s * hand[0], hand[1], hand[2], 0.045]], 3), COAT, walks ? -s * 0.8 : s, tip(0.5, 0)[0]),
      tagged(limb([[s * 0.09, hip, 0, 0.095], [s * knee[0], knee[1], knee[2], 0.075], [s * ankle[0], ankle[1] - 0.06, ankle[2] + 0.03, 0.07]], 4 - less), LEGS, walks ? s : 0, hip)
    ])
  ];
  const g = mergeGeometries(parts);
  parts.forEach(p => p.dispose());
  return g;
};

const bar = (a, b, r, sides = 6) => {
  const [p, q] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
  const way = q.clone().sub(p);
  return new THREE.CylinderGeometry(r, r, way.length(), sides, 1).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.normalize())).translate(...p.add(q).multiplyScalar(0.5).toArray());
};
const joined = list => {
  const g = mergeGeometries(list.map(([shape, part]) => tagged(shape, part)));
  list.forEach(([shape]) => shape.dispose());
  return g;
};
const THINGS = {
  // The folding bistro chair: slats on a bent iron frame.
  chair: () => joined([
    ...[0, 1, 2, 3, 4, 5].map(i => [new THREE.BoxGeometry(0.38, 0.016, 0.05).translate(0, 0.45, -0.16 + i * 0.065), PAINT]),
    ...[0.6, 0.71, 0.8].map(y => [new THREE.BoxGeometry(0.38, 0.055, 0.014).translate(0, y, -0.2 - (y - 0.45) * 0.2), PAINT]),
    ...[-1, 1].flatMap(s => [
      [bar([s * 0.185, 0, 0.2], [s * 0.185, 0.84, -0.28], 0.011), PAINT],
      [bar([s * 0.17, 0, -0.24], [s * 0.17, 0.45, 0.17], 0.011), PAINT]
    ])
  ]),
  table: () => joined([
    [new THREE.CylinderGeometry(0.33, 0.33, 0.018, 28).translate(0, 0.72, 0), PAINT],
    [new THREE.TorusGeometry(0.33, 0.013, 6, 28).rotateX(Math.PI / 2).translate(0, 0.716, 0), PAINT],
    ...[0, 1, 2].map(i => [0.52 + i * 2.094, 0.52 + i * 2.094 + Math.PI]).map(([a, b]) => [bar([Math.cos(a) * 0.27, 0, Math.sin(a) * 0.27], [Math.cos(b) * 0.2, 0.71, Math.sin(b) * 0.2], 0.012), PAINT]),
    [new THREE.CylinderGeometry(0.036, 0.026, 0.1, 10).translate(0.11, 0.78, 0.07), GLASS],
    [new THREE.CylinderGeometry(0.036, 0.026, 0.1, 10).translate(-0.12, 0.78, -0.09), GLASS]
  ]),
  // The park's lantern: a fluted post on a broad foot, a globe under a small cap.
  lantern: () => joined([
    [new THREE.LatheGeometry([[0.2, 0], [0.2, 0.1], [0.15, 0.16], [0.13, 0.55], [0.15, 0.6], [0.085, 0.72], [0.06, 1.1], [0.05, 3.5], [0.075, 3.56], [0.05, 3.62], [0.11, 3.76], [0.12, 3.82], [0, 3.82]].map(p => new THREE.Vector2(...p)), 14), PAINT],
    [ball(0, 4.05, 0, 0.21, 0.25, 0.21, 16, 12), STEEL + 1],
    [new THREE.LatheGeometry([[0, 4.46], [0.03, 4.42], [0.035, 4.34], [0.13, 4.29], [0.14, 4.26], [0, 4.26]].reverse().map(p => new THREE.Vector2(...p)), 14), PAINT]
  ]),
  // The street's: an eight-sided steel pole on a cast base; its arm reaches out over the road (+z).
  pole: () => joined([
    [new THREE.CylinderGeometry(0.13, 0.2, 0.62, 8).translate(0, 0.31, 0), PAINT],
    [new THREE.CylinderGeometry(0.065, 0.105, 8, 8).translate(0, 4.6, 0), STEEL],
    [limb([[0, 7.2, 0, 0.035], [0, 8.0, 0.35, 0.034], [0, 8.42, 0.9, 0.032], [0, 8.55, 1.5, 0.03]], 7), STEEL],
    [bar([0, 6.9, 0.04], [0, 8.2, 0.56], 0.014, 5), STEEL],
    [limb([[0, 8.56, 1.42, 0.05, 0.05], [0, 8.58, 1.62, 0.13, 0.075], [0, 8.57, 1.95, 0.16, 0.07], [0, 8.55, 2.2, 0.09, 0.04]], 10), STEEL],
    [ball(0, 8.505, 1.88, 0.115, 0.045, 0.19, 12, 6), STEEL + 2],
    [new THREE.BoxGeometry(0.46, 0.6, 0.012).translate(0.24, 2.9, 0.02), GLASS + 4]
  ])
};

export const place = /* glsl */ `
  vec3 turned(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(v.x * c + v.z * s, v.y, v.z * c - v.x * s); }`;
export const lit = /* glsl */ `
  uniform sampler2D uGlow; uniform vec4 uPlot;
  // The light on a thing: in the park as it falls on the ground there, from where it is brightest; else a street lamp's.
  vec3 fallen(vec3 p, vec3 n, float seed) {
    vec2 at = (p.xz - uPlot.xy) / uPlot.zw;
    vec3 sky = vec3(0.075, 0.079, 0.084) * (0.6 + 0.4 * n.y);
    if (at.x < 0.0 || at.y < 0.0 || at.x > 1.0 || at.y > 1.0) return sky * 0.6 + vec3(1.0, 0.78, 0.52) * (0.10 + 0.42 * max(0.0, dot(n, normalize(vec3(sin(seed), 1.1, cos(seed))))));
    vec2 e = 2.0 / uPlot.zw;
    vec3 here = texture2D(uGlow, at).rgb;
    float dx = texture2D(uGlow, at + vec2(e.x, 0.0)).g - texture2D(uGlow, at - vec2(e.x, 0.0)).g;
    float dz = texture2D(uGlow, at + vec2(0.0, e.y)).g - texture2D(uGlow, at - vec2(0.0, e.y)).g;
    vec3 l = normalize(vec3(dx, 0.10 + 0.25 * here.g, dz));
    return sky + here * (0.30 + 0.95 * max(0.0, dot(n, l)));
  }`;
const personVertex = /* glsl */ `
  attribute float aPart; attribute vec2 aSwing;
  attribute vec4 iAt; // x, z, which way, height
  attribute vec4 iRun; // the stretch walked: way (x, z), length, speed (0: stays put)
  attribute vec3 iCoat; attribute vec3 iLegs; attribute vec3 iMore; // hair (0 dark … 1 white), its length and a bag, chance
  uniform float uTime; uniform float uPixels; uniform float uFigures;
  varying vec3 vP; varying vec3 vN; varying vec3 vEye; varying vec3 vC; varying float vCloth; varying float vChance;
  ${place}
  void main() {
    vec3 p = position, n = normal; vec2 at = iAt.xy; float a = iAt.z;
    if (iRun.w > 0.0) {
      float s = iMore.z * 2.0 * iRun.z + uTime * iRun.w, m = mod(s, 2.0 * iRun.z);
      at += iRun.xy * (m > iRun.z ? 2.0 * iRun.z - m : m);
      // (At either end they turn round, in a step or two.)
      a = atan(iRun.x, iRun.y) + 3.14159 * (smoothstep(iRun.z - 0.4, iRun.z + 0.4, m) + smoothstep(2.0 * iRun.z - 0.4, 2.0 * iRun.z + 0.4, m) + smoothstep(-0.4, 0.4, m) - 1.0);
      float k = aSwing.x * 0.46 * sin(s * 4.4), c = cos(k), z = sin(k);
      p.yz = vec2(aSwing.y, 0.0) + vec2((p.y - aSwing.y) * c + p.z * z, p.z * c - (p.y - aSwing.y) * z);
      n.yz = vec2(n.y * c + n.z * z, n.z * c - n.y * z);
      p.y += 0.022 * abs(cos(s * 4.4));
    } else {
      // Staying where they are, but alive: they talk with their hands, lean, turn to one another.
      float t = uTime + iMore.z * 97.0, busy = smoothstep(0.1, 0.7, sin(t * 0.43 + iMore.x * 6.0));
      float k = -busy * (0.35 + 0.3 * sin(t * 3.1 + aSwing.x * 1.3)) * step(0.0, aSwing.x * sin(t * 0.21)) * abs(aSwing.x), c = cos(k), z = sin(k);
      p.yz = vec2(aSwing.y, 0.0) + vec2((p.y - aSwing.y) * c + p.z * z, p.z * c - (p.y - aSwing.y) * z);
      n.yz = vec2(n.y * c + n.z * z, n.z * c - n.y * z);
      p.x += p.y * 0.035 * sin(t * 0.7); p.z += p.y * 0.03 * sin(t * 0.47 + 1.0);
      a += 0.3 * sin(t * 0.31) + 0.16 * sin(t * 0.83 + 2.0);
    }
    bool gone = (aPart > 4.5 && aPart < 5.5 && iMore.y < 0.45) || (aPart > 5.5 && (iMore.y < 0.2 || iMore.y > 0.6));
    if (gone) p = vec3(0.0, 1.0, 0.0);
    vec3 skin = mix(vec3(0.50, 0.29, 0.20), vec3(0.10, 0.05, 0.032), pow(fract(iMore.z * 17.0), 1.6));
    vec3 hair = mix(mix(vec3(0.012, 0.009, 0.007), vec3(0.16, 0.08, 0.03), min(1.0, iMore.x * 1.5)), vec3(0.4), step(0.88, iMore.x));
    vC = aPart < 0.5 ? skin : aPart < 1.5 ? iCoat : aPart < 2.5 ? iLegs : aPart < 3.5 || (aPart > 4.5 && aPart < 5.5) ? hair : aPart < 4.5 ? vec3(0.02 + 0.5 * step(0.7, fract(iMore.z * 31.0))) : iLegs * 0.6 + 0.01;
    vCloth = step(0.5, aPart) * step(aPart, 2.5); vChance = iMore.z * 6.28;
    ${EYE}
    // (The naked eye finds them by their moving, which so few pixels don't show: never smaller than a few of those.)
    float grown = iAt.w * (uFigures > 0.0 ? clamp(uFigures * distance(vEye, vec3(at.x, ${G.toFixed(1)}, at.y)) / (abs(projectionMatrix[1][1]) * 0.5 * uPixels) / 1.75, 1.0, 2.7) : 1.0);
    vP = vec3(at.x, ${G.toFixed(1)} + 0.1, at.y) + turned(p * grown, a);
    vN = turned(n, a);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(vP + normalize(vEye - vP) * 2.4, 1.0);
  }`;
const personFragment = /* glsl */ `
  ${COMMON}
  ${lit}
  uniform float uFigures;
  varying vec3 vP; varying vec3 vN; varying vec3 vEye; varying vec3 vC; varying float vCloth; varying float vChance;
  void main() {
    if (uScan < 9.0) discard;
    vec3 n = normalize(vN), look = normalize(vP - vEye);
    // (Cloth hangs in folds.)
    float fold = noise(vec2(atan(n.z, n.x) * 3.0 + vChance, vP.y * 7.0)) - 0.5;
    n = normalize(n + vCloth * fold * vec3(0.5, 0.25, 0.5));
    vec3 c = vC * (1.0 + vCloth * fold * 0.35) * fallen(vP, n, vChance) * 1.5;
    c += fallen(vP, reflect(look, n), vChance) * 0.035 * (1.0 - 0.7 * vCloth) * edgeOn(look, n) * 3.0;
    if (uFigures > 0.0) c = c * 1.5 + vC * 0.05;
    gl_FragColor = vec4(hazed(c, vP, vEye), 1.0);
    ${OUT}
  }`;
// The soft shade under those who walk.
const shadeFragment = /* glsl */ `
  ${COMMON}
  varying vec3 vP; varying vec3 vN; varying vec3 vC;
  void main() {
    if (uScan < 9.0) discard;
    gl_FragColor = vec4(vec3(0.0), 0.62 * pow(max(0.0, 1.0 - vC.x), 1.5));
  }`;
const shadeVertex = personVertex.replace('vP = vec3(at.x', 'vC = vec3(length(position.xz) / 0.42); vP = vec3(at.x');
const thingVertex = /* glsl */ `
  attribute float aPart; attribute vec4 iAt; // x, z, which way, what it is painted (0 green, 1 grey)
  varying vec3 vP; varying vec3 vN; varying vec3 vEye; varying vec2 vWhat; varying float vHigh;
  ${place}
  void main() {
    vWhat = vec2(aPart, iAt.w); vHigh = position.y;
    vP = vec3(iAt.x, ${G.toFixed(1)} + 0.1, iAt.y) + turned(position, iAt.z);
    vN = turned(normal, iAt.z);
    ${EYE}
    gl_Position = projectionMatrix * modelViewMatrix * vec4(vP + normalize(vEye - vP) * 2.4, 1.0);
  }`;
const thingFragment = /* glsl */ `
  ${COMMON}
  ${lit}
  varying vec3 vP; varying vec3 vN; varying vec3 vEye; varying vec2 vWhat; varying float vHigh;
  void main() {
    if (uScan < 9.0) discard;
    vec3 n = normalize(vN), look = normalize(vP - vEye);
    if (dot(n, look) > 0.0) n = -n;
    float seed = vP.x * 0.3 + vP.z * 0.7, worn = photo(${CONCRETE}, vP.xz * 0.9 + vP.y * 0.7).g;
    vec3 base = vWhat.x < 0.5 ? mix(vec3(0.030, 0.085, 0.048), vec3(0.045, 0.047, 0.045), vWhat.y) : vWhat.x < 1.5 ? vec3(0.45, 0.42, 0.36) : vWhat.x < 2.5 ? vec3(0.20, 0.205, 0.20) : vec3(0.42, 0.05, 0.035);
    vec3 c = base * mix(1.0, worn, 0.5) * fallen(vP, n, seed) * 1.4;
    c += fallen(vP, reflect(look, n), seed) * (0.04 + 0.5 * edgeOn(look, n)) * 0.6;
    if (vWhat.x > 2.5 && vWhat.x < 3.5) c = vec3(1.9, 1.65, 1.25) * (0.55 + 0.45 * abs(dot(n, look)));
    else if (vWhat.x > 3.5 && vWhat.x < 4.5) c = vec3(2.6, 2.1, 1.45);
    gl_FragColor = vec4(hazed(c, vP, vEye), 1.0);
    ${OUT}
  }`;

/**
 * people: [{ pose, x, z, turn, run? }], things: { chair, table, lantern, pole: [[x, z, turn, paint]…] };
 * glow: the light on the park's ground, plot: where that lies (x, z, width, depth).
 */
export function buildStreetLife({ people, things, glow, plot, rand, tools: { show, material, ahead } }) {
  const light = { uGlow: { value: glow }, uPlot: { value: plot }, uFigures: { value: 0 } };
  const plain = { ...light, uFigures: { value: 7 } }; // (pixels, in height, for one standing)
  const wear = [material(personVertex, personFragment, {}, light), material(thingVertex, thingFragment, { side: THREE.DoubleSide }, light)];
  const COATS = [[0.012, 0.013, 0.016], [0.03, 0.034, 0.045], [0.16, 0.03, 0.026], [0.03, 0.055, 0.12], [0.22, 0.2, 0.17], [0.5, 0.48, 0.43], [0.09, 0.055, 0.03], [0.07, 0.085, 0.05], [0.28, 0.17, 0.05], [0.1, 0.1, 0.11]];
  const TROUSERS = [[0.012, 0.012, 0.014], [0.025, 0.035, 0.07], [0.05, 0.08, 0.15], [0.1, 0.085, 0.06], [0.035, 0.035, 0.038]];
  const pick = (list, dice) => list[Math.floor(dice() * list.length)];
  const sets = [];
  const figures = []; // (all of them, as seen without the telescope)
  // Only what is near the telescope's aim is drawn: each set keeps all of its own aside and fills in those.
  const set = (base, sizes, rows, spots, look, order = 10.55, always = false) => {
    if (!rows.length) return base.dispose();
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index;
    ['position', 'normal', 'aPart', 'aSwing'].forEach(n => g.setAttribute(n, base.attributes[n]));
    const names = Object.keys(sizes);
    names.forEach(n => g.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(rows.length * sizes[n]), sizes[n]).setUsage(THREE.DynamicDrawUsage)));
    rows.forEach((row, i) => names.forEach((n, k) => g.attributes[n].array.set(row[k], i * sizes[n])));
    g.instanceCount = rows.length;
    const mesh = show(new THREE.Mesh(g, look), order);
    mesh.visible = always;
    if (always && ahead) figures.push(...ahead.split(mesh, i => [spots[i][0], G, G + 5, spots[i][1], spots[i][2] + 3]).map(p => p.mesh));
    else if (always) figures.push(mesh);
    else sets.push({ g, mesh, names, rows, spots });
    // (None of them until the telescope is on some: enough for their shaders to be made ready.)
    if (ahead && !always) g.instanceCount = 0;
  };
  Object.entries(POSES).forEach(([pose, build]) => {
    const those = people.filter(p => p.pose === pose);
    const rows = those.map(p => {
      const rand1 = p.dice ?? rand;
      return [[p.x, p.z, p.turn ?? 0, 0.93 + rand1() * 0.13], p.run ?? [0, 0, 1, 0], pick(COATS, rand1), pick(TROUSERS, rand1), [rand1(), rand1(), p.chance ?? rand1()]];
    });
    const spots = those.map(p => (p.run ? [p.x + (p.run[0] * p.run[2]) / 2, p.z + (p.run[1] * p.run[2]) / 2, p.run[2] / 2] : [p.x, p.z, 0]));
    const sizes = { iAt: 4, iRun: 4, iCoat: 3, iLegs: 3, iMore: 3 };
    set(person(build), sizes, rows, spots, wear[0]);
    const shade = around => tagged(new THREE.CircleGeometry(0.42, around).rotateX(-Math.PI / 2), 1);
    const soft = { transparent: true, depthWrite: false };
    if (pose === 'walk') set(shade(16), sizes, rows, spots, material(shadeVertex, shadeFragment, soft, light), 10.4);
    set(figure(build), sizes, rows, spots, material(personVertex, personFragment, {}, plain), 10.55, true);
    set(shade(8), sizes, rows, spots, material(shadeVertex, shadeFragment, soft, plain), -1.4, true);
  });
  Object.entries(THINGS).forEach(([name, build]) => {
    const rows = things[name] ?? [];
    set(build(), { iAt: 4 }, rows.map(r => [r]), rows.map(r => [r[0], r[1], 0]), wear[1]);
  });
  let was = '';
  return {
    count: people.length,
    look(at) {
      const near = at && at.field < 0.3;
      figures.forEach(m => (m.visible = !near));
      const mark = near ? [at.yaw / (at.field * 0.15), at.pitch / (at.field * 0.15), at.field * 1e3].map(Math.round).join() : '';
      if (mark === was) return;
      was = mark;
      const dir = near && [Math.cos(at.pitch) * Math.cos(at.yaw), Math.sin(at.pitch), Math.cos(at.pitch) * Math.sin(at.yaw)];
      sets.forEach(({ g, mesh, names, rows, spots }) => {
        let n = 0;
        if (near) spots.forEach(([x, z, r], i) => {
          const v = [x - at.x, G + 1 - at.y, z - at.z];
          const d = Math.hypot(...v);
          if (d * at.field > 130 || Math.acos(Math.min(1, (v[0] * dir[0] + v[1] * dir[1] + v[2] * dir[2]) / d)) > at.field * 1.15 + (r + 9) / d) return;
          names.forEach((name, k) => g.attributes[name].array.set(rows[i][k], n * g.attributes[name].itemSize));
          n++;
        });
        mesh.visible = n > 0;
        if (!n) return;
        g.instanceCount = n;
        names.forEach(name => (g.attributes[name].needsUpdate = true));
      });
    }
  };
}
