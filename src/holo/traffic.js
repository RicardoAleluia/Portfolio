import * as THREE from 'three';
import { byTier, isHigh } from '../lib/tier';
import { weld } from '../lib/weld';
import { COMMON, EYE, G, OUT, random } from './cityglsl';
import { buildNearCars } from './nearcars';
import { AMBER, buildStreets, CYCLE } from './streets';

// The traffic below, drawn: cars with bodies, glass, wheels and lamps, and the lights at every crossing.
// Who goes where, and when, is streets.js. Metres and seconds.
const SIGNAL = /* glsl */ `
  // go: when its green starts and ends in the cycle, and the crossing's phase. x red, y amber, z green.
  vec3 signal(vec3 go, float time) {
    float u = fract(time / ${CYCLE.toFixed(1)} - go.z);
    float g = step(go.x, u) * step(u, go.y), a = step(go.y, u) * step(u, go.y + ${AMBER});
    return vec3(1.0 - max(g, a), a, g);
  }`;

const SEDAN = 0;
const SUV = 1;
const VAN = 2;
const BUS = 3;
const KINDS = [
  { long: 4.8, lamps: [2.28, 0.66, 0.66, -2.32, 0.7, 0.82] }, // front: how far, how wide apart, how high; back the same
  { long: 4.95, lamps: [2.36, 0.7, 0.86, -2.4, 0.76, 1.05] },
  { long: 7.2, lamps: [3.5, 0.8, 0.85, -3.55, 0.92, 0.95] },
  { long: 12.2, lamps: [6.0, 0.95, 0.75, -6.05, 1.0, 1.1] }
];

// --- Bodies ---
// Sections from tail to nose: [x, half width low, belt height, roof height, half width of the roof, what the
// sides between belt and roof are, what the top is up to the next section] (0 paint, 1 glass, 5 box).
const SHAPES = [
  [
    [-2.4, 0.74, 0.7, 0.76, 0.66, 0, 0], [-2.3, 0.88, 0.9, 0.99, 0.78, 0, 0], [-1.72, 0.91, 0.95, 1.05, 0.8, 0, 1], [-1.0, 0.92, 0.96, 1.4, 0.62, 1, 0], [-0.55, 0.92, 0.96, 1.45, 0.6, 1, 0],
    [0.25, 0.92, 0.95, 1.45, 0.6, 1, 1], [1.02, 0.91, 0.93, 1.02, 0.78, 0, 0], [1.75, 0.9, 0.86, 0.93, 0.76, 0, 0], [2.2, 0.86, 0.72, 0.8, 0.7, 0, 0], [2.4, 0.7, 0.56, 0.62, 0.6, 0, 0]
  ],
  [
    [-2.46, 0.82, 0.8, 0.86, 0.74, 0, 0], [-2.38, 0.93, 1.05, 1.12, 0.8, 0, 1], [-2.0, 0.95, 1.08, 1.66, 0.68, 1, 0], [-1.2, 0.95, 1.08, 1.74, 0.67, 1, 0], [0.35, 0.95, 1.07, 1.73, 0.66, 1, 1],
    [1.08, 0.95, 1.05, 1.14, 0.82, 0, 0], [1.85, 0.94, 0.98, 1.06, 0.8, 0, 0], [2.3, 0.9, 0.84, 0.92, 0.74, 0, 0], [2.47, 0.76, 0.62, 0.7, 0.66, 0, 0]
  ],
  [
    [-3.6, 1.05, 0.9, 3.0, 1.05, 5, 5], [-3.55, 1.08, 0.9, 3.05, 1.07, 5, 5], [1.45, 1.08, 0.9, 3.05, 1.07, 5, 5], [1.5, 1.0, 1.25, 2.2, 0.86, 0, 0], [1.75, 1.0, 1.25, 2.25, 0.85, 1, 0],
    [2.45, 1.0, 1.25, 2.2, 0.84, 1, 1], [3.0, 0.98, 1.2, 1.3, 0.86, 0, 0], [3.5, 0.94, 0.95, 1.05, 0.8, 0, 0], [3.6, 0.8, 0.7, 0.75, 0.7, 0, 0]
  ],
  [
    [-6.1, 1.2, 1.2, 2.95, 1.12, 0, 0], [-6.0, 1.28, 1.2, 3.12, 1.14, 1, 0], [-3.0, 1.28, 1.2, 3.15, 1.14, 1, 0], [0, 1.28, 1.2, 3.15, 1.14, 1, 0], [3.0, 1.28, 1.2, 3.15, 1.14, 1, 0], [5.6, 1.28, 1.2, 3.12, 1.14, 1, 1], [6.0, 1.26, 1.1, 2.8, 1.1, 1, 1], [6.1, 1.2, 0.95, 1.1, 1.05, 0, 0]
  ]
];
const WHEELS = [[-1.42, 1.42, 0.33], [-1.48, 1.45, 0.37], [-2.3, 2.6, 0.42], [-3.4, 3.9, 0.48]];
const bodyGeometry = kind => {
  const [position, normal, part] = [[], [], []];
  const [a, b, n] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const tri = (p, q, r, what) => {
    n.crossVectors(a.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]), b.set(r[0] - p[0], r[1] - p[1], r[2] - p[2]));
    if (n.lengthSq() < 1e-10) return;
    n.normalize();
    [p, q, r].forEach(v => (position.push(...v), normal.push(n.x, n.y, n.z), part.push(what)));
  };
  const quad = (p, q, r, s, what) => (tri(p, q, r, what), tri(p, r, s, what));
  const shape = SHAPES[kind];
  // Each section from the sill on the left over the roof to the sill on the right.
  const rim = ([x, w, belt, top, wt]) => [[x, 0.24, -w * 0.95], [x, 0.5, -w], [x, belt, -w * 0.985], [x, top - 0.05, -wt], [x, top, -wt + 0.1], [x, top + 0.02, 0], [x, top, wt - 0.1], [x, top - 0.05, wt], [x, belt, w * 0.985], [x, 0.5, w], [x, 0.24, w * 0.95]];
  for (let i = 1; i < shape.length; i++) {
    const [p, q] = [rim(shape[i - 1]), rim(shape[i])];
    const [side, top] = [shape[i - 1][5], shape[i - 1][6]];
    for (let j = 0; j < p.length - 1; j++) {
      const what = j === 0 || j === 9 ? 2 : j === 2 || j === 7 ? (side || (shape[i][5] === 1 && side === 1) ? side : top === 1 ? 1 : 0) : j > 2 && j < 7 ? top : 0;
      quad(p[j], p[j + 1], q[j + 1], q[j], what);
    }
  }
  [[shape[0], 1], [shape.at(-1), 0]].forEach(([s, back]) => {
    const r = rim(s);
    for (let j = 1; j < r.length - 1; j++) back ? tri(r[0], r[j + 1], r[j], s[5] === 5 ? 5 : 0) : tri(r[0], r[j], r[j + 1], 0);
  });
  // Wheels, standing a little out of the sides.
  const [back, front, radius] = WHEELS[kind];
  const out = shape[3][1] + 0.005;
  // (Nobody but the telescope gets nearer to one than 280 m, and what that is turned on is another car altogether,
  // nearcars.js: the weaker machines draw a wheel as a dark disc.)
  const round = isHigh ? 10 : 6;
  [back, front].forEach(x => [-1, 1].forEach(s => {
    for (let k = 0; k < round; k++) {
      const [t, u] = [(k / round) * 6.28319, ((k + 1) / round) * 6.28319];
      const p = (r, w, y) => [x + Math.cos(w) * r, radius + Math.sin(w) * r, s * y];
      if (!isHigh) {
        const [a, b] = s > 0 ? [t, u] : [u, t];
        tri(p(0, 0, out), p(radius, a, out), p(radius, b, out), 3);
        continue;
      }
      const face = [p(0, 0, out), p(radius * 0.62, t, out), p(radius * 0.62, u, out)];
      const tyre = [p(radius * 0.62, t, out), p(radius, t, out), p(radius, u, out), p(radius * 0.62, u, out)];
      const tread = [p(radius, t, out), p(radius, t, out - 0.2), p(radius, u, out - 0.2), p(radius, u, out)];
      s > 0 ? (tri(...face, 4), quad(...tyre, 3), quad(...tread, 3)) : (tri(face[0], face[2], face[1], 4), quad(...tyre.reverse(), 3), quad(...tread.reverse(), 3));
    }
  }));
  // A taxi's lit sign (folded away on the others) and mirrors.
  if (kind < 2) {
    const [y, h] = [shape[4][3] + (kind ? 0.0 : 0.0), 0.2];
    const c = [[-0.42, y, -0.16], [-0.42, y, 0.16], [-0.18, y, 0.16], [-0.18, y, -0.16]].map(([x, yy, z]) => [x * 0.8 - 0.05, yy, z * 2.4]);
    const d = c.map(([x, yy, z]) => [x, yy + h, z * 0.92]);
    for (let k = 0; k < 4; k++) quad(c[k], c[(k + 1) % 4], d[(k + 1) % 4], d[k], 6);
    quad(d[0], d[1], d[2], d[3], 6);
    [-1, 1].forEach(s => {
      const [x, z, yy] = [0.82, s * (shape[3][1] + 0.1), shape[4][2] + 0.08];
      quad([x - 0.08, yy - 0.06, z], [x + 0.08, yy - 0.06, z], [x + 0.08, yy + 0.08, z], [x - 0.08, yy + 0.08, z], 0);
      quad([x - 0.08, yy + 0.08, z - 0.1], [x - 0.08, yy + 0.08, z + 0.1], [x + 0.08, yy + 0.08, z + 0.1], [x + 0.08, yy + 0.08, z - 0.1], 0);
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1));
  return isHigh ? g : weld(g);
};

const bodyVertex = /* glsl */ `
  attribute vec4 iAt; attribute vec4 iCar; // place and way; paint (seed), how hard it brakes, lamps on, taxi
  attribute float aPart;
  varying vec3 vP; varying vec3 vL; varying vec3 vN; varying vec3 vEye; flat varying vec4 vCar; flat varying float vPart;
  void main() {
    vec2 d = iAt.zw;
    vec3 p = position;
    if (aPart > 5.5) p.y = mix(1.2, p.y, iCar.w);
    vL = p; vPart = aPart; vCar = iCar;
    vN = vec3(normal.x * d.x - normal.z * d.y, normal.y, normal.x * d.y + normal.z * d.x);
    vP = vec3(iAt.x + p.x * d.x - p.z * d.y, ${(G + 0.05).toFixed(2)} + p.y, iAt.y + p.x * d.y + p.z * d.x);
    ${EYE}
    gl_Position = projectionMatrix * modelViewMatrix * vec4(vP + normalize(vEye - vP) * 2.6, 1.0);
  }`;
const bodyFragment = kind => /* glsl */ `
  ${COMMON}
  uniform samplerCube uAround; uniform float uMirror;
  varying vec3 vP; varying vec3 vL; varying vec3 vN; varying vec3 vEye; flat varying vec4 vCar; flat varying float vPart;
  void main() {
    if (uScan < 9.0) discard;
    vec3 n = normalize(vN);
    if (!gl_FrontFacing) n = -n;
    vec3 look = normalize(vP - vEye);
    float seed = vCar.x, k = fract(seed * 7.7), taxi = vCar.w;
    // What people here drive: black, white, greys, now and then a colour; the yellow of the cabs.
    vec3 paint = k < 0.34 ? vec3(0.012, 0.012, 0.014) : k < 0.54 ? vec3(0.62, 0.62, 0.60) : k < 0.72 ? vec3(0.27, 0.28, 0.29) : k < 0.86 ? vec3(0.09, 0.095, 0.105) : k < 0.92 ? vec3(0.03, 0.06, 0.16) : k < 0.97 ? vec3(0.25, 0.02, 0.018) : vec3(0.05, 0.10, 0.06);
    paint = mix(paint, vec3(0.78, 0.42, 0.015), taxi);
    float gloss = 1.0;
    ${kind === VAN ? 'if (vPart > 4.5) { paint = vec3(0.62, 0.61, 0.58) * (0.9 + 0.1 * step(0.03, fract(vL.x * 0.8))); gloss = 0.3; } else paint = mix(vec3(0.55), paint, step(0.5, k));' : ''}
    ${kind === BUS ? 'paint = mix(vec3(0.55, 0.57, 0.60), vec3(0.03, 0.10, 0.34), step(vL.y, 1.15) * step(0.62, vL.y)); if (vL.y > 3.0) { paint = vec3(0.55, 0.56, 0.57) * (0.8 + 0.2 * step(0.06, fract(vL.x * 0.45))); if (abs(vL.z) < 0.7 && (abs(vL.x + 3.6) < 1.3 || abs(vL.x - 2.6) < 0.6)) paint *= 0.55; }' : ''}
    // The street's lamps stand along both kerbs; the shops light the sides.
    vec3 lamp = vec3(1.0, 0.78, 0.52);
    vec3 light = vec3(0.075, 0.073, 0.082) * (0.6 + 0.4 * n.y) + lamp * (0.30 * max(0.0, n.y) + 0.20 * (1.0 - abs(n.y)));
    vec3 c;
    vec3 r = reflect(look, n);
    float fres = 0.045 + 0.955 * edgeOn(look, n);
    vec3 mirror = (uMirror > 0.5 ? min(textureLod(uAround, r, 2.5).rgb, vec3(1.2)) : skyAt(r)) + lamp * 0.35 * smoothstep(0.55, 0.95, abs(r.z)) * step(0.0, r.y);
    if (vPart < 0.5 || (vPart > 4.5 && vPart < 5.5)) {
      c = paint * light + mirror * fres * gloss;
      // The gaps round doors, bonnet and boot.
      ${kind < 2 ? `float gap = step(0.5, vL.y) * step(vL.y, ${kind ? '1.04' : '0.93'}) * (step(abs(vL.x - 0.95), 0.012) + step(abs(vL.x + 0.12), 0.012) + step(abs(vL.x + 1.1), 0.012));
      float seen = 1.0 - smoothstep(0.02, 0.09, fwidth(vL.x) + fwidth(vL.z));
      c *= 1.0 - 0.75 * gap * seen;
      if (vL.y > 1.2 && taxi < 0.5 && fract(seed * 31.0) > 0.7) c = mix(c, vec3(0.008) + mirror * 0.08, step(abs(vL.x + 0.25), 0.45) * step(abs(vL.z), 0.5));` : ''}
    } else if (vPart < 1.5) {
      c = vec3(0.006, 0.007, 0.008) + mirror * (0.05 + fres);
      ${kind === BUS ? 'if (abs(vL.x) < 5.55) c += vec3(0.85, 0.95, 1.0) * (0.55 + 0.35 * step(0.5, h21(floor(vec2(vL.x * 1.3, vCar.x * 90.0))))) * step(0.06, fract(vL.x / 1.45)) * step(vL.y, 2.75) * vCar.z; else c += vec3(1.0, 0.55, 0.12) * 1.4 * step(2.45, vL.y) * step(5.9, vL.x) * step(0.35, h21(floor(vL.zy * 14.0)));' : ''}
      c += vec3(0.25, 0.4, 0.6) * 0.05 * vCar.z * step(0.6, fract(seed * 51.0));
    } else if (vPart < 2.5) c = vec3(0.012) * light;
    else if (vPart < 3.5) c = vec3(0.012, 0.012, 0.013) * light * 2.0;
    else if (vPart < 4.5) {
      float a = atan(vL.y - ${WHEELS[kind][2]}, vL.x - (vL.x > 0.0 ? ${WHEELS[kind][1].toFixed(2)} : ${WHEELS[kind][0].toFixed(2)}));
      c = vec3(0.32, 0.33, 0.35) * light * (0.35 + 0.65 * step(0.0, cos(a * 5.0)));
    } else c = vec3(1.0, 0.86, 0.55) * 1.25;
    // Lamps let into nose and tail.
    ${(() => {
      const [fx, fz, fy, bx, bz, by] = KINDS[kind].lamps;
      return `float head = step(${(fx - 0.28).toFixed(2)}, vL.x) * smoothstep(0.30, 0.12, abs(abs(vL.z) - ${fz.toFixed(2)})) * smoothstep(0.17, 0.08, abs(vL.y - ${fy.toFixed(2)}));
      float tail = step(vL.x, ${(bx + 0.2).toFixed(2)}) * smoothstep(0.30, 0.14, abs(abs(vL.z) - ${bz.toFixed(2)})) * smoothstep(0.17, 0.08, abs(vL.y - ${by.toFixed(2)}));
      c = mix(c, vec3(1.0, 0.95, 0.86) * (0.10 + 3.6 * vCar.z), head * step(vPart, 0.5));
      c = mix(c, vec3(1.0, 0.025, 0.012) * (0.10 + vCar.z * (0.75 + 2.6 * vCar.y)), tail);`;
    })()}
    gl_FragColor = vec4(hazed(c, vP, vEye), 1.0);
    ${OUT}
  }`;

// What a car throws on the road: its shadow under it, the light of its lamps ahead, red behind.
const poolVertex = /* glsl */ `
  attribute vec4 iAt; attribute vec4 iCar; attribute float iLong;
  varying vec2 vQ; varying vec3 vP; varying vec3 vEye; flat varying vec4 vCar; flat varying float vLong;
  void main() {
    vQ = vec2(position.x * (iLong + 21.0) + 8.0, position.z * 7.0);
    if (iCar.z < 0.01) vQ = vec2(position.x * (iLong + 1.6), position.z * 3.4);
    vec2 at = iAt.xy + iAt.zw * vQ.x + vec2(-iAt.w, iAt.z) * vQ.y;
    vP = vec3(at.x, ${(G + 0.03).toFixed(2)}, at.y); vCar = iCar; vLong = iLong;
    ${EYE}
    gl_Position = projectionMatrix * modelViewMatrix * vec4(vP + normalize(vEye - vP) * 1.9, 1.0);
  }`;
const poolFragment = /* glsl */ `
  ${COMMON}
  varying vec2 vQ; varying vec3 vP; varying vec3 vEye; flat varying vec4 vCar; flat varying float vLong;
  void main() {
    if (uScan < 9.0) discard;
    vec2 q = abs(vQ) - vec2(vLong * 0.5 - 0.35, 0.62);
    float under = smoothstep(0.85, 0.0, length(max(q, 0.0)));
    float x = vQ.x - vLong * 0.5;
    // (Two dipped beams: low and wide, brightest a few metres ahead, cut off to a feathered end.)
    float reach = smoothstep(0.0, 3.0, x) * exp(-max(0.0, x - 3.0) * 0.21) * smoothstep(19.0, 11.0, x);
    float wide = 0.62 + x * 0.075;
    float y = abs(vQ.y) - 0.62;
    float beam = step(0.0, x) * reach * (exp(-y * y / (wide * wide)) + 0.35 * exp(-vQ.y * vQ.y / (wide * 4.0)));
    float b = -vQ.x - vLong * 0.5;
    float red = step(-0.4, b) * exp(-max(b, 0.0) * 0.9) * exp(-vQ.y * vQ.y * 0.5);
    float grit = 0.65 + 0.6 * noise(vP.xz * 2.6);
    vec3 c = (vec3(1.0, 0.90, 0.72) * beam * 0.085 + vec3(1.0, 0.03, 0.015) * red * (0.05 + 0.14 * vCar.y)) * grit * vCar.z * exp(-distance(vP, vEye) * 0.0006);
    gl_FragColor = vec4(c, under * 0.82);
    ${OUT}
  }`;

// Its lamps as the eye sees them from afar: two sparks ahead, two red ones behind, a little glare round each.
const lampVertex = /* glsl */ `
  attribute vec4 iAt; attribute vec4 iCar; attribute vec4 iLamp; attribute float iBack;
  uniform float uPixels;
  varying vec3 vC; varying vec2 vQ;
  void main() {
    // position.z says which of the four: back or front, left or right.
    float back = step(1.5, position.z), side = mod(position.z, 2.0) * 2.0 - 1.0;
    vec2 d = iAt.zw;
    vec3 l = back > 0.5 ? vec3(iBack, iLamp.w, iLamp.z * side) : vec3(iLamp.x, iLamp.w - 0.12, iLamp.y * side);
    vec3 p = vec3(iAt.x + l.x * d.x - l.z * d.y, ${G.toFixed(1)} + l.y, iAt.y + l.x * d.y + l.z * d.x);
    vec3 eye = (cameraPosition - modelMatrix[3].xyz) / modelMatrix[0][0];
    float far = distance(eye, p);
    vec3 to = (eye - p) / far;
    float facing = dot(to, vec3(d.x, 0.0, d.y)) * (back > 0.5 ? -1.0 : 1.0);
    // Headlamps are made not to dazzle from above; tail lamps shine every way behind.
    float seen = back > 0.5 ? smoothstep(-0.12, 0.30, facing) : 0.10 * smoothstep(-0.2, 0.1, facing) + smoothstep(0.05, 0.85, facing);
    vec3 c = back > 0.5 ? vec3(1.0, 0.035, 0.015) * (0.75 + 1.7 * iCar.y) : mix(vec3(1.0, 0.86, 0.66), vec3(0.88, 0.94, 1.0), step(0.45, fract(iCar.x * 13.0))) * 2.3;
    float size = back > 0.5 ? 0.62 : 0.80;
    float px = size * abs(projectionMatrix[1][1]) * 0.5 * uPixels / far;
    float least = uPixels / 430.0;
    float grown = max(px, least) / px;
    vC = c * seen * iCar.z * pow(1.0 / grown, 0.72) * exp(-far * 0.00013) * mix(1.0, pow(min(1.0, uPixels / 900.0), 5.0), smoothstep(300.0, 1500.0, far));
    vQ = position.xy * 2.0;
    vec4 mv = modelViewMatrix * vec4(p + to * 3.4, 1.0);
    mv.xy += position.xy * size * grown * modelMatrix[0][0] * 1.5;
    gl_Position = seen * iCar.z < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv;
  }`;
const lampFragment = /* glsl */ `
  uniform float uScan;
  varying vec3 vC; varying vec2 vQ;
  void main() {
    if (uScan < 9.0) discard;
    float r = length(vQ);
    if (r > 1.0) discard;
    gl_FragColor = vec4(vC * ((1.0 - smoothstep(0.10, 0.36, r)) * 1.35 + pow(max(0.0, 1.0 - r), 2.6) * 0.20), 1.0);
    ${OUT}
  }`;

// The masts: posts, arms and the yellow heads with their three lenses.
const mastVertex = /* glsl */ `
  attribute float aPart; attribute vec3 aGo;
  varying vec3 vP; varying vec3 vN; varying vec3 vEye; varying vec3 vGo; flat varying float vPart;
  void main() {
    vP = position; vN = normal; vPart = aPart; vGo = aGo;
    ${EYE}
    gl_Position = projectionMatrix * modelViewMatrix * vec4(vP + normalize(vEye - vP) * 2.4, 1.0);
  }`;
const mastFragment = /* glsl */ `
  ${COMMON}
  ${SIGNAL}
  varying vec3 vP; varying vec3 vN; varying vec3 vEye; varying vec3 vGo; flat varying float vPart;
  void main() {
    if (uScan < 9.0) discard;
    vec3 lamp = vec3(1.0, 0.78, 0.52), light = vec3(0.08) + lamp * (0.25 * max(0.0, vN.y) + 0.18);
    vec3 on = signal(vGo, uTime), c;
    if (vPart < 0.5) c = vec3(0.16, 0.17, 0.165) * light;
    else if (vPart < 1.5) c = vec3(0.62, 0.38, 0.03) * light;
    else if (vPart < 2.5) c = vec3(1.0, 0.05, 0.03) * (0.03 + 2.6 * on.x);
    else if (vPart < 3.5) c = vec3(1.0, 0.50, 0.04) * (0.03 + 2.6 * on.y);
    else c = vec3(0.05, 1.0, 0.52) * (0.03 + 2.2 * on.z);
    gl_FragColor = vec4(hazed(c, vP, vEye), 1.0);
    ${OUT}
  }`;
// Each head's light as it reaches the eye, and what it throws on the tar at the stop line.
const glowVertex = /* glsl */ `
  ${SIGNAL}
  attribute vec4 iAt; attribute vec4 iWay; attribute vec3 iGo; // place, size (< 0: flat on the road); way of the traffic
  uniform float uPixels; uniform float uTime;
  varying vec3 vC; varying vec2 vQ;
  void main() {
    vec3 on = signal(iGo, uTime);
    vec3 c = vec3(1.0, 0.05, 0.025) * on.x * 1.5 + vec3(1.0, 0.45, 0.03) * on.y * 1.4 + vec3(0.04, 1.0, 0.50) * on.z * 1.25;
    vec3 eye = (cameraPosition - modelMatrix[3].xyz) / modelMatrix[0][0];
    vQ = position.xy * 2.0;
    vec3 p = iAt.xyz;
    float far = distance(eye, p);
    vec3 to = (eye - p) / far;
    if (iAt.w < 0.0) {
      p.xz += iWay.xy * position.x * -iAt.w * 1.3 + vec2(-iWay.y, iWay.x) * position.y * iWay.z;
      vC = c * 0.026 * exp(-far * 0.0008);
      vQ *= -1.0;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p + to * 1.95, 1.0);
      return;
    }
    p.y += on.x * 0.36 - on.z * 0.36;
    float facing = -dot(to, vec3(iWay.x, 0.0, iWay.y));
    float px = iAt.w * abs(projectionMatrix[1][1]) * 0.5 * uPixels / far, least = uPixels / 190.0;
    float grown = max(px, least) / px;
    vC = c * (0.16 + 0.84 * smoothstep(-0.05, 0.35, facing)) * pow(1.0 / grown, 0.6) * exp(-far * 0.00016) * mix(1.0, pow(min(1.0, uPixels / 900.0), 5.0), smoothstep(300.0, 1500.0, far));
    vec4 mv = modelViewMatrix * vec4(p + to * 3.6, 1.0);
    mv.xy += position.xy * iAt.w * grown * modelMatrix[0][0];
    gl_Position = projectionMatrix * mv;
  }`;
const glowFragment = /* glsl */ `
  uniform float uScan;
  varying vec3 vC; varying vec2 vQ;
  void main() {
    if (uScan < 9.0) discard;
    float r = length(vQ);
    if (r > 1.0) discard;
    gl_FragColor = vec4(vC * ((1.0 - smoothstep(0.16, 0.42, r)) * 1.2 + pow(max(0.0, 1.0 - r), 2.2) * 0.45), 1.0);
    ${OUT}
  }`;

/**
 * runs: straight stretches of street [{ x0, z0, dx, dz, l, half, lanes, one, big }]; kerbs: places to park
 * [{ x, z, dx, dz }]. Returns { update(dt, time), count, parked }.
 */
export function buildTraffic({ runs, kerbs, front, middle, tools, lowPower }) {
  const { show, material, own, warm, ahead } = tools;
  const rand = random(811);
  const pick = big => {
    const r = rand();
    return big ? (r < 0.5 ? SEDAN : r < 0.86 ? SUV : r < 0.955 ? VAN : BUS) : r < 0.52 ? SEDAN : r < 0.92 ? SUV : VAN;
  };
  const streets = buildStreets({ runs, rand, kinds: KINDS, pick, sparse: lowPower ? 2 : 1 });
  const cars = [];
  streets.each(c => cars.push(c));
  const count = cars.length;
  for (let t = 0; t < 30; t += 0.2) streets.drive(0.2, t - 30);
  // (No parking on a crossing.)
  const parked = kerbs.filter(k => streets.clear(k.x, k.z));

  // --- The lights ---
  {
    const [position, normal, part, go] = [[], [], [], []];
    const glow = { at: [], way: [], go: [] };
    streets.lights.forEach(l => {
      const [fx, fz, dx, dz] = l.far;
      const when = [l.start, l.end, l.phase];
      const [rx, rz] = [-dz, dx]; // (to the right of the way they go)
      const near = Math.hypot(fx - front, fz - middle) < 950;
      const spot = (a, b) => [fx + dx * a + rx * b, fz + dz * a + rz * b];
      // Boxes: centre along, up, across; sizes along, up, across.
      const box = (a, y, b, la, ly, lb, what, faceOnly) => {
        const c = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]].map(([i, j, k]) => [a + (i * la) / 2, y + (j * ly) / 2, b + (k * lb) / 2]);
        const faces = [[[0, 4, 7, 3], [-1, 0, 0]], [[1, 2, 6, 5], [1, 0, 0]], [[3, 7, 6, 2], [0, 1, 0]], [[0, 1, 5, 4], [0, -1, 0]], [[0, 3, 2, 1], [0, 0, -1]], [[4, 5, 6, 7], [0, 0, 1]]];
        (faceOnly ? faces.slice(0, 1) : faces).forEach(([q, n]) => [0, 1, 2, 0, 2, 3].forEach(i => {
          const [pa, py, pb] = c[q[i]];
          const [x, z] = spot(pa, pb);
          position.push(x, G + py, z);
          normal.push(dx * n[0] + rx * n[2], n[1], dz * n[0] + rz * n[2]);
          part.push(what);
          go.push(...when);
        }));
      };
      const head = (a, y, b) => {
        if (near) {
          box(a, y, b, 0.3, 1.3, 0.44, 1);
          [0.4, 0, -0.4].forEach((o, i) => (box(a - 0.16, y + o, b, 0.02, 0.3, 0.3, 2 + i, true), box(a - 0.26, y + o + 0.18, b, 0.22, 0.03, 0.36, 1)));
        }
        const [x, z] = spot(a - 0.3, b);
        glow.at.push(x, G + y, z, 2.3);
        glow.way.push(dx, dz, 0, 0);
        glow.go.push(...when);
      };
      const arm = Math.min(l.side + l.width - 2.2, 10);
      if (near) {
        box(0, 3, l.side, 0.2, 6, 0.2, 0);
        box(0, 6, l.side - arm / 2, 0.13, 0.13, arm, 0);
        box(0, 0.3, l.side, 0.42, 0.6, 0.42, 0);
      }
      head(0, 5.6, l.side - arm + 0.3);
      if (l.row > 1) head(0, 5.6, l.side - arm * 0.5);
      if (near) head(-0.2, 3.1, l.side);
      if (near) {
        const mid = l.side - 0.7 - l.width / 2 + 0;
        const [x, z] = [l.near[0] - l.near[2] * 1.6 - l.near[3] * (mid - (l.row * 3.3) / 2 + l.width / 2), l.near[1] - l.near[3] * 1.6 + l.near[2] * (mid - (l.row * 3.3) / 2 + l.width / 2)];
        glow.at.push(x, G + 0.06, z, -9);
        glow.way.push(dx, dz, l.width + 2, 0);
        glow.go.push(...when);
      }
    });
    const g = new THREE.BufferGeometry();
    Object.entries({ position: [position, 3], normal: [normal, 3], aPart: [part, 1], aGo: [go, 3] }).forEach(([n, [a, k]]) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)));
    show(new THREE.Mesh(g, material(mastVertex, mastFragment, { side: THREE.DoubleSide })), 10.8).layers.set(5);
    const quad = new THREE.PlaneGeometry(1, 1);
    const i = new THREE.InstancedBufferGeometry();
    i.index = quad.index;
    i.setAttribute('position', quad.attributes.position);
    Object.entries({ iAt: [glow.at, 4], iWay: [glow.way, 4], iGo: [glow.go, 3] }).forEach(([n, [a, k]]) => i.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(a), k)));
    i.instanceCount = glow.go.length / 3;
    show(new THREE.Mesh(i, material(glowVertex, glowFragment, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })), -0.8);
  }

  // --- Drawn: bodies near, lamps as far as the street goes ---
  const NEAR = byTier(640, 560, 360);
  const still = KINDS.map(() => []);
  parked.forEach(p => {
    const kind = rand() < 0.54 ? SEDAN : rand() < 0.93 ? SUV : VAN;
    still[kind].push([p.x, p.z, p.dx, p.dz, rand(), 0, 0, 0]);
  });
  const stream = (n, size) => {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(n * size), size);
    a.setUsage(THREE.DynamicDrawUsage);
    return a;
  };
  const sets = KINDS.map((k, kind) => {
    const moving = cars.filter(c => c.kind === kind).length;
    const most = still[kind].length + moving;
    const base = bodyGeometry(kind);
    const g = new THREE.InstancedBufferGeometry();
    if (ahead) g.index = base.index;
    ['position', 'normal', 'aPart'].forEach(n => g.setAttribute(n, base.attributes[n]));
    const [at, car] = [stream(Math.max(1, most), 4), stream(Math.max(1, most), 4)];
    still[kind].forEach((s, i) => (at.array.set(s.slice(0, 4), i * 4), car.array.set(s.slice(4), i * 4)));
    g.setAttribute('iAt', at);
    g.setAttribute('iCar', car);
    g.instanceCount = 0;
    const mesh = show(new THREE.Mesh(g, material(bodyVertex, bodyFragment(kind), { side: THREE.DoubleSide })), 10.7);
    mesh.layers.set(5); // (not in the polished floor's reflection: too small to tell)
    const set = { g, at, car, still: still[kind].length, spots: still[kind].map((_, i) => [at, i * 4]) };
    if (!ahead) return set;
    // (Those that are parked in sets of their own, by where they stand: they need no writing, and are only drawn when one
    // looks there.)
    const parkedOnes = new THREE.InstancedBufferGeometry();
    parkedOnes.index = g.index;
    ['position', 'normal', 'aPart'].forEach(n => parkedOnes.setAttribute(n, base.attributes[n]));
    [['iAt', at], ['iCar', car]].forEach(([n, a]) => parkedOnes.setAttribute(n, new THREE.InstancedBufferAttribute(a.array.slice(0, still[kind].length * 4), 4).setUsage(THREE.DynamicDrawUsage)));
    parkedOnes.instanceCount = still[kind].length;
    const all = show(new THREE.Mesh(parkedOnes, mesh.material), 10.7);
    all.layers.set(5);
    ahead.split(all, i => [still[kind][i][0], G, G + 3.5, still[kind][i][1], 7]).forEach(({ ids, geometry }) => ids.forEach((id, k) => (set.spots[id] = [geometry.attributes.iAt, k * 4])));
    return Object.assign(set, { still: 0 });
  });
  const parkedCount = still.reduce((s, l) => s + l.length, 0);
  const plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const pools = new THREE.InstancedBufferGeometry();
  pools.index = plane.index;
  pools.setAttribute('position', plane.attributes.position);
  const pool = { at: stream(parkedCount + count, 4), car: stream(parkedCount + count, 4), long: stream(parkedCount + count, 1) };
  {
    let i = 0;
    still.forEach((list, kind) => list.forEach(s => (pool.at.array.set(s.slice(0, 4), i * 4), pool.car.array.set(s.slice(4), i * 4), (pool.long.array[i++] = KINDS[kind].long))));
  }
  pools.setAttribute('iAt', pool.at);
  pools.setAttribute('iCar', pool.car);
  pools.setAttribute('iLong', pool.long);
  show(new THREE.Mesh(pools, material(poolVertex, poolFragment, { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, premultipliedAlpha: true })), -1.55).layers.set(5);
  const sparks = new THREE.InstancedBufferGeometry();
  {
    const [p, order] = [[], []];
    for (let k = 0; k < 4; k++) {
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([x, y]) => p.push(x * 0.5, y * 0.5, k));
      order.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3);
    }
    sparks.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    sparks.setIndex(order);
  }
  const spark = { at: stream(count, 4), car: stream(count, 4), lamp: stream(count, 4), back: stream(count, 1) };
  sparks.setAttribute('iAt', spark.at);
  sparks.setAttribute('iCar', spark.car);
  sparks.setAttribute('iLamp', spark.lamp);
  sparks.setAttribute('iBack', spark.back);
  sparks.instanceCount = count;
  show(new THREE.Mesh(sparks, material(lampVertex, lampFragment, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })), -0.9);
  own.push(plane);

  const spot = [0, 0, 0, 0];
  // Through the telescope: what it is turned on is drawn in full (nearcars.js) instead.
  const close = buildNearCars({ show, material, warm });
  let view = null; // { x, y, z, dir: [x, y, z], cos }
  const seen = (x, z) => {
    const [px, py, pz] = [x - view.x, G + 0.8 - view.y, z - view.z];
    const d = Math.hypot(px, py, pz);
    return d < view.far && (px * view.dir[0] + py * view.dir[1] + pz * view.dir[2]) / d > view.cos;
  };
  let sharp = false; // (some parked ones are out of the plain list)
  // (Only what has been written goes to the card again, on the weaker machines.)
  const send = (a, from, to) => {
    a.needsUpdate = true;
    if (isHigh) return;
    a.clearUpdateRanges();
    if (a.sent) a.addUpdateRange(from * a.itemSize, Math.max(1, to - from) * a.itemSize);
    a.sent = true;
  };
  const write = () => {
    if (view) close.begin();
    if (view || sharp) {
      sharp = false;
      still.forEach((list, kind) => {
        const set = sets[kind];
        list.forEach((s, i) => {
          const taken = view && seen(s[0], s[1]) && close.add(kind, ...s);
          const [at, k] = set.spots[i];
          at.array[k] = taken ? 1e6 : s[0];
          at.needsUpdate = true;
          if (taken) sharp = true;
        });
      });
    }
    const used = sets.map(s => s.still);
    let [i, j] = [0, parkedCount];
    streets.each((c, lane) => {
      streets.place(c, lane, spot);
      const [x, z, dx, dz] = spot;
      const [k, s] = [i * 4, KINDS[c.kind].lamps];
      const on = Math.min(1, Math.max(0, c.s / 12), Math.max(0, lane.l + 2 - c.s) / 12); // (fading in and out at the ends)
      const lit = c.curve || lane.endsIn || lane.startsIn ? 1 : on;
      spark.at.array[k] = x; spark.at.array[k + 1] = z; spark.at.array[k + 2] = dx; spark.at.array[k + 3] = dz;
      spark.car.array[k] = c.seed; spark.car.array[k + 1] = c.brake; spark.car.array[k + 2] = lit; spark.car.array[k + 3] = c.taxi;
      spark.lamp.array[k] = s[0] + 0.1; spark.lamp.array[k + 1] = s[1]; spark.lamp.array[k + 2] = s[4]; spark.lamp.array[k + 3] = s[5];
      spark.back.array[i] = s[3] - 0.1;
      i++;
      if ((x - front) ** 2 + (z - middle) ** 2 > NEAR * NEAR) return;
      pool.at.array.set(spot, j * 4);
      pool.car.array.set(spark.car.array.subarray(k, k + 4), j * 4);
      pool.long.array[j++] = c.long;
      if (view && seen(x, z) && close.add(c.kind, x, z, dx, dz, c.seed, c.brake, lit, c.taxi)) return;
      const set = sets[c.kind];
      const m = used[c.kind]++ * 4;
      set.at.array[m] = x; set.at.array[m + 1] = z; set.at.array[m + 2] = dx; set.at.array[m + 3] = dz;
      set.car.array[m] = c.seed; set.car.array[m + 1] = c.brake; set.car.array[m + 2] = lit; set.car.array[m + 3] = c.taxi;
    });
    if (view) close.end();
    sparks.instanceCount = i;
    sets.forEach((s, kind) => {
      s.g.instanceCount = used[kind];
      send(s.at, 0, used[kind]);
      send(s.car, 0, used[kind]);
    });
    pools.instanceCount = j;
    Object.values(pool).forEach(a => send(a, parkedCount, j));
    Object.values(spark).forEach(a => send(a, 0, i));
  };
  write();
  return {
    count,
    parked: parkedCount,
    places: () => {
      const all = still.flatMap((l, kind) => l.map(s => [kind, ...s]));
      streets.each((c, lane) => (streets.place(c, lane, spot), all.push([c.kind, ...spot, c.seed, c.brake, 1, c.taxi])));
      return all;
    },
    load: close.load,
    // What the telescope is turned on: { x, y, z, yaw, pitch, field }, or null.
    look(at) {
      if (at) close.load();
      else if (view) {
        close.begin();
        close.end();
      }
      const near = at && at.field < 0.12;
      view = near ? { ...at, dir: [Math.cos(at.pitch) * Math.cos(at.yaw), Math.sin(at.pitch), Math.cos(at.pitch) * Math.sin(at.yaw)], cos: Math.cos(at.field * 0.62 + 0.012), far: 60 / at.field } : null;
    },
    update(dt, time) {
      if (dt <= 0) return;
      // (After a pause, in small steps, and never more than a moment's worth.)
      const steps = Math.min(4, Math.ceil(dt / 0.05));
      const part = Math.min(dt, 0.2) / steps;
      for (let k = 1; k <= steps; k++) streets.drive(part, time - (steps - k) * part);
      write();
    }
  };
}
