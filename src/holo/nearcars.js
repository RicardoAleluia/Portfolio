import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BIG } from './bigcars';
import { COMMON, EYE, G, OUT } from './cityglsl';

// The cars as the telescope shows them. Each body is one smooth solid (public/city/cars, modelled for this:
// x forward, y up, z to the right, metres), with real wheels; what is let into it (glass, lamps, grille, the
// gaps round the doors) is worked out for every pixel from where it is on the car, so it stays sharp at any
// magnification. Behind the glass there are seats, a dashboard and a wheel.
export const FORMS = [
  {
    file: 'sedan', w: 0.925, nose: 2.42, tail: -2.42, belt: 0.97, r: 0.335, wheels: [1.42, -1.42], wind: [1.1, 0.965, 0.24, 1.42], rear: [-1.95, 1.045, -1.02, 1.41],
    cab: [0.8, 0.36], top: [1.352, 0.105, -0.35], back: 0.2, posts: [-0.03, -1.06], head: [0.70, 0.062, 1.86], tailLamp: [0.86, 0.066, 0.4], seat: 0.0, clad: 0
  },
  {
    file: 'suv', w: 0.95, nose: 2.36, tail: -2.38, belt: 1.06, r: 0.37, wheels: [1.42, -1.42], wind: [1.2, 1.06, 0.42, 1.61], rear: [-2.33, 1.1, -1.98, 1.62],
    cab: [0.83, 0.27], top: [1.578, 0.032, -0.5], back: 0.15, posts: [0.02, -1.14], head: [0.82, 0.058, 1.8], tailLamp: [0.98, 0.075, 0.44], seat: 0.13, clad: 1
  },
  {
    file: 'truck', kind: 'truck', w: 1.02, nose: 3.6, tail: -3.55, belt: 1.25, r: 0.42, wheels: [2.6, -2.3], wind: [3.02, 1.26, 2.42, 2.16], rear: [1.52, 1.1, 1.56, 2.2],
    cab: [0.93, 0.12], top: [2.09, 0.12, 1.95], back: 0.10, posts: [1.66, -9], head: [0.90, 0.075, 3.05], tailLamp: [0.1, 0.05, 0.6], seat: 0.42, clad: 0, into: 1.8, wall: -1.6, door: 2.92, bumper: 0.60
  },
  {
    file: 'bus', kind: 'bus', w: 1.28, nose: 6.1, tail: -6.1, belt: 1.2, r: 0.48, wheels: [3.9, -3.4], wind: [6, 1.2, 5.9, 2.5], rear: [-6, 1.2, -5.9, 2.5],
    cab: [1.2, 0], top: [3, 0, 0], back: 0.1, posts: [0, 0], head: [0.8, 0.07, 5.9], tailLamp: [1, 0.07, 1], seat: 0, clad: 0
  }
];
const f = v => (Number.isInteger(v) ? `${v}.0` : String(v));

const wheel = (r, s, heavy) => {
  // s: which side (its face looks that way). Around z.
  const parts = [];
  const add = (g, part) => {
    const q = g.index ? g.toNonIndexed() : g;
    q.deleteAttribute('uv');
    q.setAttribute('aPart', new THREE.Float32BufferAttribute(new Float32Array(q.attributes.position.count).fill(part), 1));
    parts.push(q);
  };
  const rim = r * 0.70;
  const lathe = (points, n) => new THREE.LatheGeometry(points.map(p => new THREE.Vector2(...p)), n).rotateX(Math.PI / 2);
  // Tyre: bead, round shoulder, tread with its grooves; then the rim's lip and barrel.
  add(lathe([[rim, 0.085], [rim + 0.012, 0.104], [r * 0.86, 0.112], [r * 0.955, 0.100], [r * 0.99, 0.080], [r, 0.058], [r, 0.042], [r - 0.008, 0.040], [r - 0.008, 0.032], [r, 0.030], [r, 0.006], [r - 0.008, 0.004], [r - 0.008, -0.004], [r, -0.006], [r, -0.030], [r - 0.008, -0.032], [r - 0.008, -0.040], [r, -0.042], [r, -0.058], [r * 0.99, -0.08], [r * 0.95, -0.1], [rim, -0.09]], 72), 3);
  add(lathe([[rim * 0.955, -0.08], [rim * 0.955, 0.055], [rim * 0.985, 0.082], [rim * 1.005, 0.090], [rim * 1.02, 0.084]], 72), 4);
  add(lathe([[0.001, 0.0], [rim * 0.72, 0.0], [rim * 0.72, -0.02]], 48), 7);
  if (heavy) {
    // A steel disc, dished, with hand holes, a hub and ten nuts.
    add(lathe([[0.001, 0.045], [rim * 0.30, 0.045], [rim * 0.34, 0.030], [rim * 0.62, 0.012], [rim * 0.80, 0.030], [rim * 0.955, 0.055]], 48), 4);
    for (let k = 0; k < 10; k++) add(new THREE.CylinderGeometry(rim * 0.085, rim * 0.085, 0.004, 14).rotateX(Math.PI / 2).translate(Math.cos(k * 0.6283) * rim * 0.72, Math.sin(k * 0.6283) * rim * 0.72, 0.026), 7);
    add(lathe([[0.001, 0.090], [rim * 0.17, 0.088], [rim * 0.20, 0.078], [rim * 0.21, 0.040]], 32), 4);
    for (let k = 0; k < 10; k++) add(new THREE.CylinderGeometry(0.014, 0.014, 0.030, 6).rotateX(Math.PI / 2).translate(Math.cos(k * 0.6283 + 0.3) * rim * 0.36, Math.sin(k * 0.6283 + 0.3) * rim * 0.36, 0.040), 7);
    const g = mergeGeometries(parts);
    if (s < 0) g.rotateY(Math.PI);
    return g;
  }
  // Ten spokes in pairs, dished in towards the hub, with a cap and five nuts.
  const spoke = new THREE.Shape([[-0.013, rim * 0.16], [0.013, rim * 0.16], [0.0105, rim * 0.55], [0.017, rim * 0.975], [-0.012, rim * 0.975], [-0.009, rim * 0.55]].map(p => new THREE.Vector2(...p)));
  for (let k = 0; k < 10; k++) {
    const g = new THREE.ExtrudeGeometry(spoke, { depth: 0.018, bevelThickness: 0.004, bevelSize: 0.0035, bevelSegments: 2, steps: 1 });
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + 0.036 + 0.028 * (p.getY(i) / rim) ** 2);
    g.computeVertexNormals();
    g.rotateZ(Math.floor(k / 2) * 1.2566 + (k % 2 ? 0.17 : -0.17));
    add(g, 4);
  }
  add(lathe([[0.001, 0.068], [rim * 0.13, 0.067], [rim * 0.15, 0.062], [rim * 0.24, 0.060], [rim * 0.27, 0.050], [rim * 0.27, 0.02]], 36), 4);
  for (let k = 0; k < 5; k++) add(new THREE.CylinderGeometry(0.008, 0.008, 0.012, 6).rotateX(Math.PI / 2).translate(Math.cos(k * 1.2566) * rim * 0.2, Math.sin(k * 1.2566) * rim * 0.2, 0.062), 7);
  const g = mergeGeometries(parts);
  if (s < 0) g.rotateY(Math.PI);
  return g;
};

const read = (file, form) => {
  const [n, m] = new Uint32Array(file, 0, 2);
  const position = Float32Array.from(new Int16Array(file, 8, n * 3), v => v / 5000);
  const packed = new Int8Array(file, 8 + n * 6, n * 3);
  const start = 8 + n * 9;
  const index = new THREE.BufferAttribute(new Uint16Array(file.slice(start, start + m * 2)), 1);
  const body = new THREE.BufferGeometry();
  body.setAttribute('position', new THREE.BufferAttribute(position, 3));
  body.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(packed, v => v / 127), 3));
  body.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(n), 1));
  body.setIndex(index);
  const list = [body];
  const number = g => {
    g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
    list.push(g);
  };
  form.wheels.forEach(x => [-1, 1].forEach(s => number(wheel(form.r, s, form.kind).translate(x, form.r, s * (form.w - 0.125)))));
  if (form.kind) return mergeGeometries(list);
  // The taxi's sign (folded away on the others).
  const roof = form.top[0] + 0.1;
  const sign = new THREE.BoxGeometry(0.17, 0.13, 0.62, 1, 1, 1).translate(-0.3, roof + 0.075, 0).toNonIndexed();
  sign.deleteAttribute('uv');
  sign.setAttribute('aPart', new THREE.Float32BufferAttribute(new Float32Array(sign.attributes.position.count).fill(6), 1));
  number(sign);
  return mergeGeometries(list);
};

const vertex = form => /* glsl */ `
  attribute vec4 iAt; attribute vec4 iCar; attribute float aPart;
  varying vec3 vP; varying vec3 vL; varying vec3 vM; varying vec3 vEye; flat varying vec4 vCar; flat varying vec2 vWay; varying float vPart;
  void main() {
    vec2 d = iAt.zw;
    vec3 p = position;
    if (aPart > 5.5 && aPart < 6.5) p.y = mix(1.1, p.y, iCar.w);
    vL = p; vPart = aPart; vCar = iCar; vWay = d; vM = normal;
    vP = vec3(iAt.x + p.x * d.x - p.z * d.y, ${(G + 0.03).toFixed(2)} + p.y, iAt.y + p.x * d.y + p.z * d.x);
    ${EYE}
    gl_Position = projectionMatrix * modelViewMatrix * vec4(vP + normalize(vEye - vP) * 2.6, 1.0);
  }`;

// What is seen through a car's panes.
const carInside = /* glsl */ `      vec3 hide = fract(seed * 17.0) < 0.6 ? vec3(0.030) : fract(seed * 17.0) < 0.85 ? vec3(0.22, 0.17, 0.115) : vec3(0.12, 0.12, 0.125);
      vec3 stuff = hit.y < 0.5 ? hide * (1.0 - 0.45 * bar(q.z / 0.085, 0.0, 0.06, px / 0.085) * step(0.5, abs(w.x) + w.y)) : hit.y < 1.5 ? vec3(0.020) : hit.y < 2.5 ? vec3(0.014) : vec3(0.030, 0.029, 0.028);
      // (What light there is comes in from above through the panes.)
      vec3 in5 = stuff * (vec3(0.16, 0.14, 0.125) * (0.35 + 0.65 * max(0.0, w.y)) + vec3(1.0, 0.76, 0.5) * 0.42 * max(0.0, dot(w, normalize(vec3(0.3, 0.8, sign(mine.z) * -0.6)))) * smoothstep(0.2, 1.2, q.y));
      if (vCar.z > 0.1 && hit.y > 0.5 && hit.y < 1.5) {
        vec2 s = vec2(q.z, q.y - SEAT - 0.90);
        in5 += vec3(0.35, 0.6, 1.0) * 0.35 * vCar.z * (over(max(abs(s.x) - 0.12, abs(s.y) - 0.06), 0.01) + 0.6 * over(max(abs(s.x + 0.37) - 0.11, abs(s.y) - 0.035), 0.01));
      }`;

// What is let into a car's body.
const carBody = form => /* glsl */ `      float mirrorCase = step(WIDE + 0.035, a) * step(BELT - 0.06, p.y);
      // --- Glass ---
      float windN = WIND.w - WIND.y, windD = WIND.z - WIND.x, wl = length(vec2(windN, windD));
      float dWind = ((p.x - WIND.x) * windN - (p.y - WIND.y) * windD) / wl;      // (behind the windscreen: below 0)
      float rearN = REAR.w - REAR.y, rearD = REAR.z - REAR.x, rl = length(vec2(rearN, rearD));
      float dRear = (-(p.x - REAR.x) * rearN + (p.y - REAR.y) * rearD) / rl;
      float roofLine = TOP.x - TOP.y * (p.x - TOP.z) * (p.x - TOP.z);
      float dSide = smax(smax(BELT + 0.030 - p.y, p.y - roofLine, 0.05), smax(dWind + 0.105, dRear + ${f(form.back)}, 0.05), 0.07);
      float hw = CAB.x - CAB.y * (p.y - BELT) - 0.075;
      float dFront = smax(a - hw, smax(p.y - WIND.w + 0.005, WIND.y + 0.045 - p.y + 0.03 * a, 0.03), 0.09);
      float dBack = smax(a - hw - 0.005, smax(p.y - REAR.w + 0.01, REAR.y + ${f(form.clad ? 0.09 : 0.045)} - p.y, 0.03), 0.10);
      float pane = 9.0;
      if (mirrorCase < 0.5 && p.y > BELT) {
        if (m.x > 0.25 && p.x > WIND.z - 0.03) pane = dFront;
        else if (m.x < -0.2 && p.x < REAR.z + 0.03) pane = dBack;
        else if (abs(m.z) > 0.5) pane = dSide;
      }
      bool side = pane == dSide;
      // The black print round a pane, its rubber, and the bright strip under the side windows.
      float print1 = side ? 0.012 : 0.035;
      float inner = pane + print1;
      if (side) {
        float post = min(abs(p.x - POSTS.x - 0.16 * (p.y - BELT)) - 0.036, abs(p.x - POSTS.y - 0.10 * (p.y - BELT)) - 0.016);
        inner = max(inner, -post);
      }
      glass = over(inner, px);
      float black = over(pane, px);
      base = mix(base, vec3(0.006), black);
      rough = mix(rough, 0.06, black);
      if (abs(m.z) > 0.4 && p.y > BELT - 0.05) {
        float strip = over(abs(pane - 0.010) - 0.007, px) * step(p.y, BELT + 0.045) * step(0.3, fract(seed * 23.0));
        base = mix(base, vec3(0.55), strip); rough = mix(rough, 0.18, strip);
      }
      // Wipers at rest along the foot of the windscreen.
      if (m.x > 0.25 && p.x > WIND.z) {
        float y0 = WIND.y + 0.055, lean = 0.045;
        float arm = min(max(abs(p.y - y0 - lean * (p.z + 0.62) * 0.9) - 0.007, abs(p.z + 0.30) - 0.30), max(abs(p.y - y0 - lean * (p.z - 0.05) * 0.9) - 0.007, abs(p.z - 0.32) - 0.27));
        float w = over(arm, px) * step(p.y, WIND.y + 0.16);
        glass *= 1.0 - w; base = mix(base, vec3(0.01), w); rough = mix(rough, 0.6, w);
      }
      // --- The gaps between panels ---
      float gap = 9.0;
      if (mirrorCase < 0.5 && glass < 0.5) {
        if (abs(m.z) > 0.45 && p.y < BELT + 0.02) {
          float low = step(0.30, p.y);
          float back = max(-1.30, AXLES.y + sqrt(max(0.0, (R + 0.13) * (R + 0.13) - (p.y - R) * (p.y - R))));
          gap = min(gap, abs(p.x - ${f(form.door || 0.96)} - 0.12 * (p.y - 0.6)) + (1.0 - low));
          gap = min(gap, abs(p.x - POSTS.x) + (1.0 - low));
          ${form.kind ? 'if (p.x < 2.9) gap = min(gap, abs(p.y - 0.62) + step(length(vec2(p.x - AXLES.x, p.y - R)), R + 0.10));' : `gap = min(gap, abs(p.x - back) + (1.0 - low));
          if (p.x < 0.93 && p.x > back) gap = min(gap, abs(p.y - 0.30));`}
          ${form.kind ? '' : 'gap = min(gap, abs(p.x - 1.95) + step(p.y, 0.30) + step(HEAD.x - 0.1, p.y));'}
          gap = min(gap, abs(p.x + 1.98) + step(p.y, 0.30) + step(TAILS.x - 0.1, p.y));
          // The filler flap, on one side.
          if (p.z > 0.0${form.kind ? ' && false' : ''}) gap = min(gap, abs(box(vec3(p.x + 1.62, p.y - BELT + 0.13, 0.0), vec3(0.075, 0.075, 1.0), 0.03)));
        }
        if (m.y > 0.35 && p.x > ${f(form.kind ? 2.9 : 1)}) {
          float hood = WIDE - 0.15 - 0.16 * pow(clamp((p.x - 1.0) / 1.4, 0.0, 1.0), 2.0);
          gap = min(gap, max(abs(a - hood), p.x - NOSE + 0.13));
          gap = min(gap, max(abs(p.x - NOSE + 0.13 + 0.24 * p.z * p.z), a - hood));
        }
        if (CLAD < 0.5 && m.y > 0.5 && p.x < REAR.x - 0.02) { gap = min(gap, max(abs(a - 0.70), -9.0)); gap = min(gap, max(abs(p.x - REAR.x + 0.03), a - 0.70)); }
        if (m.x < -0.5) { gap = min(gap, max(abs(a - 0.72), 0.60 - p.y)); gap = min(gap, max(abs(p.y - 0.60), a - 0.72)); }
      }
      float cut = over(gap - 0.0032, px) * step(gap, 0.5);
      float lip = exp(-pow(max(0.0, gap - 0.004) / 0.004, 2.0)) * smoothstep(0.012, 0.004, px);
      base *= 1.0 - 0.93 * cut; coat *= 1.0 - 0.9 * cut;
      base += 0.10 * lip * (1.0 - cut) * paint;
      // --- Handles: a bar over its hollow ---
      if (abs(m.z) > 0.5 && p.y < BELT) {
        vec2 h = vec2(min(abs(p.x - POSTS.x - 0.15), abs(p.x - POSTS.y - 0.10)), p.y - BELT + 0.105);
        float hollow = length(vec2(max(0.0, h.x - 0.045), h.y + 0.004)) - 0.034, grip = length(vec2(max(0.0, h.x - 0.085), h.y)) - 0.011;
        base *= 1.0 - 0.55 * over(hollow, max(px, 0.012));
        float on = over(grip, px);
        base = mix(base, mix(paint, vec3(0.5), step(0.7, fract(seed * 41.0))) * 1.05, on);
        m = normalize(m + vec3(0.0, clamp(h.y / 0.011, -1.0, 1.0) * 1.1 * on, 0.0));
        base *= 1.0 - 0.6 * over(abs(grip - 0.006) - 0.004, px) * step(h.y, 0.0);
      }
      // Black plastic: sills, and the arches of the taller cars; the lower bumpers.
      float arch = min(length(vec2(p.x - AXLES.x, p.y - R)), length(vec2(p.x - AXLES.y, p.y - R)));
      float dull = max(over(p.y - ${f(form.kind ? 0.36 : 0.285)}, px) * step(abs(p.x), ${f(form.kind ? 3.2 : 1.95)}), CLAD * max(over(arch - R - 0.108, px), over(p.y - 0.36, px)));
      dull = max(dull, over(p.y - (p.x > 0.0 ? ${f(form.bumper || 0.31)} : 0.42), px) * step(${f(form.kind ? 3.12 : 1.95)}, abs(p.x)));
      if (arch < R + 0.055) dull = 1.0;
      dull *= step(p.y, BELT);
      base = mix(base, vec3(0.016), dull); rough = mix(rough, 0.55, dull); coat *= 1.0 - 0.75 * dull;
      if (arch < R + 0.052) { base = vec3(0.004); shade *= 0.2; }
      // --- The face: grille, intake, plate ---
      if (m.x > 0.55 && p.x > 1.7) {
        float top = HEAD.x - 0.015, foot = HEAD.x - 0.235;
        float g = smax(a - 0.40 - 0.30 * (p.y - foot), max(p.y - top, foot - p.y), 0.05);
        float in1 = over(g, px), frame = over(abs(g + 0.004) - 0.011, px);
        vec2 mesh = vec2(p.z / 0.046, p.y / 0.030);
        float bars = max(bar(mesh.y, 0.0, 0.26, px / 0.030), 0.6 * bar(mesh.x + 0.5 * floor(mesh.y), 0.0, 0.14, px / 0.046));
        base = mix(base, vec3(0.004) + vec3(0.09) * bars, in1); rough = mix(rough, 0.35, in1); coat *= 1.0 - 0.8 * in1 * (1.0 - bars);
        base = mix(base, vec3(0.5), frame); rough = mix(rough, 0.15, frame); coat = mix(coat, 1.0, frame);
        float badge = length(vec2(p.z, p.y - top + 0.06)) - 0.046;
        base = mix(base, mix(vec3(0.6), vec3(0.03), over(badge + 0.010, px)), over(badge, px)); coat = mix(coat, 1.0, over(badge, px));
        float low = smax(a - 0.60, abs(p.y - 0.345) - 0.045, 0.04);
        base = mix(base, vec3(0.004) + 0.05 * bar(p.y / 0.024, 0.0, 0.3, px / 0.024), over(low, px)); coat *= 1.0 - 0.8 * over(low, px);
        // (Fog lamps in the corners.)
        float fog = length(vec2(a - 0.70, p.y - 0.36)) - 0.034;
        base = mix(base, vec3(0.30), over(fog, px)); glow += vec3(1.0, 0.9, 0.72) * 0.8 * vCar.z * over(fog + 0.01, px);
      }
      // Plates: cream, with a dark band above and the number in dark blue.
      {
        vec2 q = vec2(-p.z * sign(p.x), p.y - (p.x > 0.0 ? 0.45 : ${f(form.clad ? 0.80 : 0.72)}));
        if (abs(m.x) > 0.6 && abs(p.x) > 1.8 && abs(q.x) < 0.17 && abs(q.y) < 0.09) {
          float d = max(abs(q.x) - 0.150, abs(q.y) - 0.074);
          vec3 plate = vec3(0.66, 0.62, 0.50);
          plate = mix(plate, vec3(0.02, 0.05, 0.16), step(0.050, q.y));
          vec2 cell = vec2((q.x + 0.126) / 0.0315, (q.y + 0.040) / 0.074);
          vec2 id = floor(cell), at = fract(vec2(cell.x, clamp(cell.y, 0.0, 0.999)));
          if (cell.y > 0.0 && cell.y < 1.0 && cell.x > 0.0 && cell.x < 8.0 && id.x != 3.0) {
            // Digits in seven strokes.
            float n1 = floor(h21(vec2(id.x, floor(seed * 9999.0))) * 10.0);
            vec2 t = (at - vec2(0.5)) * vec2(1.35, 1.0);
            int bits = n1 < 1.0 ? 119 : n1 < 2.0 ? 36 : n1 < 3.0 ? 93 : n1 < 4.0 ? 109 : n1 < 5.0 ? 46 : n1 < 6.0 ? 107 : n1 < 7.0 ? 123 : n1 < 8.0 ? 37 : n1 < 9.0 ? 127 : 111;
            float ink = 9.0;
            #define STROKE(b, c, e) if ((bits & b) != 0) ink = min(ink, max(abs(t.x - c.x) - e.x, abs(t.y - c.y) - e.y))
            STROKE(1, vec2(0.0, 0.42), vec2(0.36, 0.06)); STROKE(2, vec2(-0.30, 0.21), vec2(0.07, 0.24)); STROKE(4, vec2(0.30, 0.21), vec2(0.07, 0.24));
            STROKE(8, vec2(0.0, 0.0), vec2(0.36, 0.06)); STROKE(16, vec2(-0.30, -0.21), vec2(0.07, 0.24)); STROKE(32, vec2(0.30, -0.21), vec2(0.07, 0.24)); STROKE(64, vec2(0.0, -0.42), vec2(0.36, 0.06));
            plate = mix(plate, vec3(0.02, 0.04, 0.12), over(ink * 0.03, px));
          }
          plate = mix(plate, vec3(0.02), over(abs(d + 0.004) - 0.004, px));
          float on = over(d, px);
          base = mix(base, plate, on); rough = mix(rough, 0.5, on); coat *= 1.0 - 0.7 * on;
          if (p.x < 0.0) glow += base * vec3(1.0, 0.95, 0.85) * 0.30 * vCar.z * on;
        }
      }
      // --- Headlamps: a clear cover over a dark housing, two lenses, a line of light ---
      if (p.x > HEAD.z && p.y > 0.5 && p.y < BELT) {
        float in2 = clamp((a - 0.44) / (WIDE - 0.44), 0.0, 1.0);
        float mid = HEAD.x + 0.035 * in2;
        float d = smax(abs(p.y - mid) - HEAD.y * (0.62 + 0.38 * in2), smax(0.44 - a + 0.4 * (p.y - mid), HEAD.z + 0.06 - p.x + 1.2 * (mid - p.y), 0.03), 0.04);
        float on = over(d, px);
        float eye1 = length(vec2(a - 0.60, p.y - mid)), eye2 = length(vec2(a - 0.725, p.y - mid));
        float eye = min(eye1, eye2) - 0.034;
        vec3 inside = vec3(0.022) + vec3(0.10) * bar((p.y + a * 0.4) / 0.011, 0.0, 0.35, px / 0.011);
        inside = mix(inside, vec3(0.50), over(abs(eye) - 0.0045, px));
        vec3 bulb = mix(vec3(0.09, 0.10, 0.13), vec3(0.30, 0.33, 0.40), smoothstep(-0.034, -0.005, eye));
        inside = mix(inside, bulb, over(eye, px));
        float strip = over(abs(d + 0.013) - 0.0045, px) * step(p.y, mid + 0.01);
        inside = mix(inside, vec3(0.55), strip);
        base = mix(base, inside, on); coat = mix(coat, 1.0, on); rough = mix(rough, 0.05, on);
        vec3 white = mix(vec3(1.0, 0.88, 0.70), vec3(0.90, 0.95, 1.0), step(0.45, fract(seed * 13.0)));
        glow += white * vCar.z * on * (7.0 * over(eye, px) + 3.0 * strip + 0.25);
      }
      // --- Tail lamps: red over a bright pattern, a strip that is always on, the brake inside it ---
      if (p.x < TAIL + 0.42 && p.y > 0.5) {
        float in3 = clamp((a - TAILS.z) / (WIDE - TAILS.z), 0.0, 1.0);
        float d = smax(abs(p.y - TAILS.x - 0.02 * in3) - TAILS.y * (0.6 + 0.4 * in3), smax(TAILS.z - a, p.x - TAIL - 0.33, 0.03), 0.045);
        float on = over(d, px);
        float cells = 0.6 + 0.4 * bar(a / 0.012, 0.0, 0.5, px / 0.012) * bar(p.y / 0.012, 0.0, 0.5, px / 0.012);
        float strip = over(abs(d + 0.018) - 0.0065, px), core = over(d + 0.036, px);
        base = mix(base, vec3(0.16, 0.004, 0.004) * cells, on); coat = mix(coat, 1.0, on); rough = mix(rough, 0.06, on);
        glow += vec3(1.0, 0.030, 0.012) * on * vCar.z * (0.10 + 1.9 * strip + (0.35 + 3.2 * vCar.y) * core * cells);
        // (Reversing lamp and indicator in the lower edge.)
        base = mix(base, vec3(0.32), 0.8 * over(max(abs(a - TAILS.z - 0.11) - 0.05, abs(p.y - TAILS.x + TAILS.y * 0.55) - 0.010), px) * on);
      }
      // The mirrors' own glass, looking back.
      if (mirrorCase > 0.5 && m.x < -0.75) { base = vec3(0.02); rough = 0.03; coat = 3.0; }
      // A sunroof on some.
      if (m.y > 0.8 && p.y > TOP.x && taxi < 0.5 && fract(seed * 31.0) > 0.55) {
        float d = smax(abs(p.x + ${f(form.clad ? 0.55 : 0.32)}) - ${f(form.clad ? 0.75 : 0.42)}, a - 0.42, 0.05);
        base = mix(base, vec3(0.004), over(d, px)); base *= 1.0 - 0.8 * over(abs(d) - 0.004, px);
      }
      // Street dust, low down and behind the wheels.
      float dust = smoothstep(0.62, 0.18, p.y) * (0.35 + 0.65 * noise(p.xy * 7.0 + seed * 90.0)) * 0.35 * (1.0 - glass);
      base = mix(base, vec3(0.13, 0.12, 0.105), dust); coat *= 1.0 - 0.6 * dust;`;

const fragment = form => /* glsl */ `
  ${COMMON}
  uniform samplerCube uAround; uniform float uMirror;
  varying vec3 vP; varying vec3 vL; varying vec3 vM; varying vec3 vEye; flat varying vec4 vCar; flat varying vec2 vWay; varying float vPart;
  const float BELT = ${f(form.belt)}, WIDE = ${f(form.w)}, R = ${f(form.r)}, NOSE = ${f(form.nose)}, TAIL = ${f(form.tail)};
  const vec4 WIND = vec4(${form.wind.map(f)}), REAR = vec4(${form.rear.map(f)});
  const vec2 AXLES = vec2(${form.wheels.map(f)}), POSTS = vec2(${form.posts.map(f)}), CAB = vec2(${form.cab.map(f)});
  const vec3 TOP = vec3(${form.top.map(f)}), HEAD = vec3(${form.head.map(f)}), TAILS = vec3(${form.tailLamp.map(f)});
  const float SEAT = ${f(form.seat)}, CLAD = ${f(form.clad)};

  float smax(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return max(a, b) + h * h * k * 0.25; }
  float box(vec3 p, vec3 b, float r) { vec3 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r; }
  vec3 toWorld(vec3 v) { return vec3(v.x * vWay.x - v.z * vWay.y, v.y, v.x * vWay.y + v.z * vWay.x); }
  vec3 toCar(vec3 v) { return vec3(v.x * vWay.x + v.z * vWay.y, v.y, -v.x * vWay.y + v.z * vWay.x); }
  float over(float d, float w) { return clamp(0.5 - d / w, 0.0, 1.0); }

${form.kind === 'bus' ? BIG.bus.before + BIG.bus.cabin : /* glsl */ `
  // Inside: two seats, a bench, headrests, the dashboard and its wheel.
  vec2 cabin(vec3 p) {
    vec3 q = vec3(p.x - ${f(form.into || 0)}, p.y - SEAT, p.z);
    vec3 s = vec3(q.x, q.y, abs(q.z) - 0.37);
    vec3 t = s - vec3(-0.20, 0.72, 0.0); t.x += t.y * 0.32;
    float d = box(t, vec3(0.075, 0.33, 0.25), 0.07);
    d = min(d, box(s - vec3(0.10, 0.42, 0.0), vec3(0.27, 0.09, 0.26), 0.08));
    d = min(d, box(s - vec3(-0.39, 1.15, 0.0), vec3(0.05, 0.10, 0.13), 0.045));
    vec3 b = q - vec3(-1.08, 0.74, 0.0); b.x += b.y * 0.36;
    d = min(d, box(b, vec3(0.08, 0.33, 0.64), 0.08));
    d = min(d, box(q - vec3(-0.80, 0.44, 0.0), vec3(0.28, 0.09, 0.64), 0.08));
    d = min(d, box(vec3(q.x + 1.26, q.y - 1.13, abs(q.z) - 0.36), vec3(0.045, 0.075, 0.12), 0.04));
    vec2 o = vec2(d, 0.0);
    float dash = min(box(q - vec3(0.92, 0.80, 0.0), vec3(0.30, 0.13, 0.74), 0.09), box(q - vec3(0.25, 0.50, 0.0), vec3(0.55, 0.10, 0.11), 0.05));
    if (dash < o.x) o = vec2(dash, 1.0);
    vec3 w = q - vec3(0.42, 0.90, -0.37); w = vec3(w.x * 0.91 + w.y * 0.42, -w.x * 0.42 + w.y * 0.91, w.z);
    float ring = length(vec2(length(w.yz) - 0.18, w.x)) - 0.016;
    ring = min(ring, max(box(w, vec3(0.012, 0.022, 0.18), 0.01), -1.0));
    if (ring < o.x) o = vec2(ring, 2.0);
    float shell = min(min(q.y - 0.30 + SEAT, 0.84 - abs(p.z) - 0.42 * max(0.0, p.y - BELT)), min(${f(1.45 + (form.into || 0))} - p.x, p.x + ${f(form.wall || (form.clad ? 2.2 : 1.45))}));
    if (shell < o.x) o = vec2(shell, 3.0);
    return o;
  }`}

  // The street's lamps stand every 32 m along both kerbs; what they light, and the spark of each in the lacquer.
  vec3 streetLamps(vec3 n, vec3 look, float rough, vec3 colour, float shine) {
    vec3 sum = vec3(0.0);
    float s = dot(vP.xz, vWay), nearest = floor(s / 32.0) * 32.0 + 16.0;
    float r2 = rough * rough; r2 *= r2;
    for (int i = 0; i < 6; i++) {
      float along = nearest + (float(i / 2) - 1.0) * 32.0 - s;
      vec3 to = vec3(vWay.x * along, 8.4, vWay.y * along) + vec3(-vWay.y, 0.0, vWay.x) * ((i % 2) == 0 ? 7.5 : -7.5) - vec3(0.0, vL.y, 0.0);
      float d2 = dot(to, to);
      vec3 l = to / sqrt(d2), h = normalize(l - look);
      float nl = max(0.0, dot(n, l)), nh = max(0.0, dot(n, h));
      float g = nh * nh * (r2 - 1.0) + 1.0;
      sum += vec3(1.0, 0.77, 0.50) * (40.0 / d2) * nl * (colour + shine * r2 / (3.1416 * g * g) * 0.05);
    }
    return sum;
  }

  void main() {
    if (uScan < 9.0) discard;
    vec3 p = vL, m = normalize(vM);
    vec3 look = normalize(vP - vEye), mine = toCar(look);
    float px = max(1e-4, length(fwidth(vL)) * 0.8);
    float seed = vCar.x, k = fract(seed * 7.7), taxi = vCar.w, a = abs(p.z);
    vec3 paint = k < 0.34 ? vec3(0.010, 0.010, 0.012) : k < 0.54 ? vec3(0.62, 0.62, 0.60) : k < 0.72 ? vec3(0.27, 0.28, 0.29) : k < 0.86 ? vec3(0.09, 0.095, 0.105) : k < 0.92 ? vec3(0.03, 0.06, 0.16) : k < 0.97 ? vec3(0.25, 0.02, 0.018) : vec3(0.05, 0.10, 0.06);
    paint = mix(paint, vec3(0.78, 0.40, 0.012), taxi);
    vec3 base = paint, glow = vec3(0.0);
    float rough = 0.12, coat = 1.0, glass = 0.0;
    float shade = mix(0.35, 1.0, smoothstep(0.10, 0.62, p.y)); // (the road and the car's own bulk keep light off its feet)
    int part = int(vPart + 0.5);
    if (part == 3) {
      float r = length(vec2(p.x - (p.x > 0.0 ? AXLES.x : AXLES.y), p.y - R));
      float wall = step(r, R * 0.965), turn = atan(p.y - R, p.x - (p.x > 0.0 ? AXLES.x : AXLES.y));
      base = vec3(0.021, 0.021, 0.022) * (0.8 + 0.5 * noise(vec2(turn * 30.0, r * 90.0)));
      base *= 1.0 - 0.35 * wall * bar(r / 0.021, 0.0, 0.12, px / 0.021);
      base *= 1.0 - 0.5 * (1.0 - wall) * bar(turn * 11.0, 0.0, 0.14, px * 33.0);
      rough = 0.75; coat = 0.12;
    } else if (part == 4) { base = k < 0.34 ? vec3(0.05) : vec3(0.42, 0.43, 0.45); rough = 0.30; coat = 0.9; }
    else if (part == 7) { base = vec3(0.10, 0.095, 0.09); rough = 0.4; coat = 0.35; shade *= 0.55; }
    else if (part == 6) {
      base = vec3(0.75); glow = vec3(1.0, 0.86, 0.58) * 1.1;
      vec2 q = vec2(p.z / 0.62 + 0.5, (p.y - ${f(+(form.top[0] + 0.11).toFixed(3))}) / 0.13);
      if (abs(m.x) > 0.7) glow *= 1.0 - 0.9 * step(0.2, q.x) * step(q.x, 0.8) * step(0.28, q.y) * step(q.y, 0.75) * step(0.35, fract(q.x * 6.7)) * step(0.25, h21(floor(q * vec2(20.0, 5.0)) + floor(seed * 40.0)));
      coat = 0.2;
    } ${form.kind === 'truck' ? BIG.truck.start : ''}else {
${form.kind === 'bus' ? BIG.bus.body : carBody(form)}
    }
    vec3 n = toWorld(m);
    if (dot(n, look) > 0.0) n = normalize(n - 1.02 * dot(n, look) * look);
    // Metal flakes, as long as they can be told apart.
    float metal = ${form.kind ? '0.0 *' : ''} step(0.34, k) * (1.0 - taxi) * (1.0 - glass) * step(0.5, coat) * (part == 0 ? 1.0 : 0.0);
    vec3 sky = vec3(0.060, 0.058, 0.066) * (0.62 + 0.38 * n.y) + vec3(1.0, 0.74, 0.46) * 0.055 * (1.0 - abs(n.y));
    vec3 c = base * sky * shade * 2.0 + streetLamps(n, look, max(rough, 0.09), base * 0.62, coat) * shade;
    c *= 1.0 + 0.5 * metal * smoothstep(0.004, 0.0008, px) * (h21(floor(p.xz * 1400.0) + floor(p.y * 1400.0)) - 0.5);
    // The lacquer and the glass mirror the street: towers and sky above, lit shopfronts along the sides.
    vec3 r = reflect(look, n);
    float fres = 0.042 + 0.958 * edgeOn(look, n);
    vec3 around = uMirror > 0.5 ? min(textureLod(uAround, r, rough * 7.0).rgb, vec3(1.6)) : skyAt(r);
    float across = abs(dot(r, vec3(-vWay.y, 0.0, vWay.x))), run1 = dot(vP, vec3(vWay.x, 0.0, vWay.y)) + r.y;
    // (Windows of the houses across the street, as they lie in the paint.)
    vec2 far1 = vec2(dot(r.xz, vWay), r.y) / max(0.08, across) * 11.0 + vec2(dot(vP.xz, vWay), 1.0);
    vec2 cell2 = far1 / vec2(2.6, 3.4), id2 = floor(cell2), in4 = fract(cell2);
    float blur = 0.03 + rough * 0.5;
    float window = step(0.52, h21(id2 + 3.0)) * smoothstep(0.18 - blur, 0.18 + blur, in4.x) * smoothstep(0.82 + blur, 0.82 - blur, in4.x) * smoothstep(0.22 - blur, 0.22 + blur, in4.y) * smoothstep(0.80 + blur, 0.80 - blur, in4.y);
    vec3 fronts = mix(vec3(0.020, 0.017, 0.014), mix(vec3(1.0, 0.70, 0.40), vec3(0.95, 0.95, 1.0), h21(id2)) * 0.55, window) + step(far1.y, 4.2) * vec3(1.0, 0.76, 0.48) * 0.42 * (0.4 + 0.6 * h21(vec2(floor(far1.x / 6.5), 2.0)));
    around = mix(around, fronts, smoothstep(0.10, 0.30, across) * step(0.0, r.y) * smoothstep(38.0, 20.0, far1.y));
    if (r.y < 0.0) around = vec3(0.022, 0.020, 0.019) + vec3(1.0, 0.76, 0.5) * 0.02;
    c += around * fres * coat;
    if (glass > 0.0) {
      // Through the glass: a walk along the line of sight until it meets something.
      vec3 at = p + mine * 0.02; vec2 hit = vec2(0.0); float t = 0.0;${form.kind === 'bus' ? '\n      t = max(0.0, max((abs(at.z) - 1.19) / max(0.02, abs(mine.z)), max(at.x - 5.83, -5.58 - at.x) / max(0.02, abs(mine.x))));' : ''}
      for (int i = 0; i < ${form.kind === 'bus' ? 72 : 40}; i++) { hit = cabin(at + mine * t); if (hit.x < 0.003 || t > ${form.kind === 'bus' ? '12.0' : '3.5'}) break; t += max(0.004, hit.x * 0.95); }
      vec3 q = at + mine * t; vec2 e = vec2(0.004, 0.0);
      vec3 w = normalize(vec3(cabin(q + e.xyy).x - cabin(q - e.xyy).x, cabin(q + e.yxy).x - cabin(q - e.yxy).x, cabin(q + e.yyx).x - cabin(q - e.yyx).x) + 1e-5);
${form.kind === 'bus' ? BIG.bus.inside : carInside}
      float tint = p.x < POSTS.x - 0.05 && taxi < 0.5 && CLAD > 0.5 ? 0.22 : 0.74;
      vec3 through = in5 * tint * vec3(0.90, 1.0, 0.95) + streetLamps(n, look, 0.07, vec3(0.0), 1.0) + around * fres * 1.15;
      c = mix(c, through, glass);
    }
    c += glow;
    gl_FragColor = vec4(hazed(c, vP, vEye), 1.0);
    ${OUT}
  }`;

/** Cars near enough to be looked at: { ready, begin(), add(kind, car's place, car's look), end() }. */
export function buildNearCars({ show, material, warm }) {
  const MOST = 48;
  const sets = FORMS.map(() => null);
  let loading = null;
  const load = () => {
    // (One after the other, with a breath between.)
    let before = Promise.resolve();
    FORMS.forEach((form, i) => (before = before.then(async () => {
      const file = await fetch(`/city/cars/${form.file}.bin`).then(r => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${form.file}: ${r.status}`))));
      const base = read(file, form);
      const g = new THREE.InstancedBufferGeometry();
      g.index = base.index;
      ['position', 'normal', 'aPart'].forEach(n => g.setAttribute(n, base.attributes[n]));
      const [at, car] = [0, 1].map(() => new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('iAt', at);
      g.setAttribute('iCar', car);
      g.instanceCount = 0;
      const mesh = show(new THREE.Mesh(g, material(vertex(form), fragment(form), { side: THREE.DoubleSide })), 10.7);
      mesh.layers.set(5);
      mesh.visible = false;
      await warm([mesh]);
      sets[i] = { g, at, car, mesh, n: 0 };
    }).catch(e => console.warn(e))));
    return before;
  };
  return {
    load: () => (loading ??= load()),
    begin: () => sets.forEach(s => s && (s.n = 0)),
    // (False: there is no such car here, or no more room.)
    add(kind, x, z, dx, dz, seed, brake, lit, taxi) {
      const s = sets[kind];
      if (!s || s.n >= MOST) return false;
      s.at.array.set([x, z, dx, dz], s.n * 4);
      s.car.array.set([seed, brake, lit, taxi], s.n * 4);
      s.n += 1;
      return true;
    },
    end: () =>
      sets.forEach(s => {
        if (!s) return;
        s.g.instanceCount = s.n;
        s.mesh.visible = s.n > 0;
        s.at.needsUpdate = s.car.needsUpdate = true;
      })
  };
}
