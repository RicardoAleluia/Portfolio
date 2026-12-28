import * as THREE from 'three';
import { BRICK, COMMON, CONCRETE, EYE, OUT, WALK } from './cityglsl';

// What stands on New York's roofs: stair heads with a lamp over the door, air handlers and their ducts,
// cooling towers, skylights, vents. Metres.

/** A ring drawn in by d on every side (corners mitred), or null where that leaves nothing sound. */
export function inset(ring, d) {
  const n = ring.length;
  const inward = (a, b) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return l < 1e-3 ? null : [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
  };
  const out = [];
  for (let i = 0; i < n; i++) {
    const [a, p, b] = [ring[(i + n - 1) % n], ring[i], ring[(i + 1) % n]];
    const [m, k] = [inward(a, p), inward(p, b)];
    if (!m || !k) return null;
    const s = 1 + m[0] * k[0] + m[1] * k[1];
    if (s < 0.15) return null;
    out.push([p[0] + ((m[0] + k[0]) / s) * d, p[1] + ((m[1] + k[1]) / s) * d]);
  }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    if ((ring[j][0] - ring[i][0]) * (out[j][0] - out[i][0]) + (ring[j][1] - ring[i][1]) * (out[j][1] - out[i][1]) <= 0) return null;
  }
  return out;
}

const inside = (ring, x, z) => {
  let yes = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [[a, b], [c, d]] = [ring[i], ring[j]];
    if (b > z !== d > z && x < ((c - a) * (z - b)) / (d - b) + a) yes = !yes;
  }
  return yes;
};

const [HEAD, UNIT, TOWER, DUCT, LIGHT, PIPE, FAN] = [0, 1, 2, 3, 4, 5, 6];

const plantVertex = /* glsl */ `
  attribute vec3 iAt; attribute vec3 iSize; attribute vec2 iTurn; attribute vec2 iKind;
  varying vec3 vP; varying vec3 vN; varying vec3 vL; varying vec3 vO; varying vec3 vEye; flat varying vec2 vKind; flat varying vec3 vSize;
  void main() {
    vec3 p = position * iSize;
    vL = p; vO = normal; vKind = iKind; vSize = iSize;
    vP = iAt + vec3(p.x * iTurn.x - p.z * iTurn.y, p.y, p.x * iTurn.y + p.z * iTurn.x);
    vN = vec3(normal.x * iTurn.x - normal.z * iTurn.y, normal.y, normal.x * iTurn.y + normal.z * iTurn.x);
    ${EYE}
    gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 1.0);
  }`;
const plantFragment = /* glsl */ `
  ${COMMON}
  varying vec3 vP; varying vec3 vN; varying vec3 vL; varying vec3 vO; varying vec3 vEye; flat varying vec2 vKind; flat varying vec3 vSize;
  void main() {
    if (uScan < 9.0) discard;
    float kind = vKind.x, seed = vKind.y;
    bool lid = vO.y > 0.5;
    // Across and up the face (or along and across the lid).
    vec2 q = lid ? vL.xz : vec2(abs(vO.x) > 0.5 ? vL.z : vL.x, vL.y);
    float wide = abs(vO.x) > 0.5 ? vSize.z : vSize.x;
    vec2 w = fwidth(q) + 1e-4;
    vec3 soot = photo(${WALK}, q / 5.0 + seed * 7.0);
    vec3 metal = mix(vec3(0.30, 0.31, 0.31), vec3(0.42, 0.40, 0.36), fract(seed * 5.0)) * mix(vec3(1.0), soot, 0.7);
    vec3 a = metal, glow = vec3(0.0);
    if (kind < 0.5) {
      // A stair or lift head: brick or render, a door with its lamp.
      a = seed > 0.45 ? vec3(0.23, 0.125, 0.09) * photo(${BRICK}, q / 1.48) : vec3(0.40, 0.37, 0.32) * photo(${CONCRETE}, q / 3.0) * soot;
      if (lid) a = vec3(0.085) * soot;
      else a *= 1.0 - 0.35 * bar(q.y / vSize.y, 0.93, 1.0, w.y / vSize.y);
      if (vO.x > 0.5) {
        vec2 door = abs(q - vec2(0.0, 1.05)) - vec2(0.48, 1.05);
        float d = max(door.x, door.y);
        a = mix(a, vec3(0.10, 0.11, 0.12), ramp(0.06 + w.x, 0.06 - w.x, d));
        a = mix(a, mix(vec3(0.16, 0.05, 0.04), vec3(0.07, 0.10, 0.11), step(0.5, fract(seed * 9.0))), ramp(w.x, -w.x, d));
        float b2 = dot(q - vec2(0.0, 2.4), q - vec2(0.0, 2.4));
        glow = vec3(1.0, 0.76, 0.46) * (3.0 * ramp(0.03, 0.01, b2) + a * 0.55 / (0.25 + b2));
      }
    } else if (kind < 1.5) {
      // An air handler: panels, louvres, two fans on the lid.
      a *= 1.0 - 0.5 * min(1.0, bar(q.x / 1.2, 0.0, 0.03, w.x / 1.2));
      if (!lid) {
        float panel = step(0.4, h21(vec2(floor(q.x / 1.2), seed * 90.0)));
        a *= mix(1.0, 0.35 + 0.65 * bar(q.y / 0.11, 0.0, 0.5, w.y / 0.11), panel * bar(q.y / vSize.y, 0.18, 0.86, w.y / vSize.y));
        a *= mix(0.12, 1.0, ramp(0.18, 0.28, q.y)); // (it stands on rails)
      } else {
        float n = max(1.0, floor(vSize.x / 1.7));
        vec2 f = vec2((fract((q.x / vSize.x + 0.5) * n) - 0.5) * vSize.x / n, q.y);
        float r = length(f), R = min(vSize.z, vSize.x / n) * 0.40;
        float blades = 0.35 + 0.65 * step(0.45, fract(atan(f.y, f.x) * 0.955 + uTime * (0.7 + seed)));
        a = mix(a, vec3(0.05) * blades + metal * 0.5 * bar(r / 0.09, 0.0, 0.16, fwidth(r) / 0.09 + 1e-3), ramp(R + w.x, R - w.x, r));
        a = mix(a, metal * 0.45, ramp(0.05 + w.x, 0.05, abs(r - R)));
      }
    } else if (kind < 2.5) {
      // A cooling tower: slats all round, a drum on top (its own piece).
      if (!lid) a *= mix(1.0, 0.25 + 0.75 * bar(q.y / 0.2, 0.0, 0.42, w.y / 0.2), bar(q.y / vSize.y, 0.08, 0.72, w.y / vSize.y));
      a *= 1.0 - 0.6 * bar(q.x / 1.8, 0.0, 0.035, w.x / 1.8);
    } else if (kind < 3.5) {
      // Ducting, in lengths with raised seams.
      a = vec3(0.46, 0.47, 0.48) * mix(vec3(1.0), soot, 0.8) * (1.0 - 0.45 * bar(vL.x / 1.25, 0.0, 0.05, fwidth(vL.x / 1.25) + 1e-4));
    } else if (kind < 4.5) {
      // A skylight: glass over a lit room, or a dark one.
      float bars = max(bar(q.x / 0.62, 0.0, 0.09, w.x / 0.62), bar(q.y / 0.95, 0.0, 0.06, w.y / 0.95));
      a = vec3(0.10);
      vec3 room = mix(vec3(1.0, 0.72, 0.42), vec3(0.92, 0.96, 1.0), step(0.75, seed));
      if (lid) glow = room * (0.55 + 0.35 * noise(q * 1.3 + seed * 40.0)) * (1.0 - bars) * step(0.35, fract(seed * 13.0)) + vec3(0.02) * (1.0 - bars);
    } else if (kind > 5.5) {
      // A drum with its fan.
      if (lid) {
        float r = length(vL.xz) / vSize.x * 2.0;
        a = mix(metal * 0.6, vec3(0.04) * (0.4 + step(0.5, fract(atan(vL.z, vL.x) * 0.796 + uTime * (0.5 + seed)))), step(r, 0.86));
      }
    }
    vec3 n = normalize(vN);
    vec3 c = a * (vec3(0.078, 0.074, 0.086) * (0.7 + 0.5 * n.y) + vec3(1.0, 0.68, 0.40) * (0.05 + 0.06 * max(0.0, dot(n, normalize(vec3(-0.5, 0.2, 0.6))))));
    c *= mix(0.45, 1.0, ramp(0.0, 0.7, lid ? 1.0 : vL.y)); // (darker where it meets the roof)
    gl_FragColor = vec4(hazed(c * 1.2 + glow, vP, vEye), 1.0);
    ${OUT}
  }`;

// On the roof itself: the dark that lies around each thing, and the light under the lamps.
const spillVertex = /* glsl */ `
  attribute vec3 iAt; attribute vec3 iSize; attribute vec2 iTurn; attribute vec2 iKind;
  varying vec2 vQ; varying vec3 vP; varying vec3 vEye; flat varying vec2 vHalf; flat varying float vLamp;
  void main() {
    vLamp = iKind.x; vHalf = iSize.xz * 0.5;
    vec2 p = position.xz * (iSize.xz + iSize.y * 2.0);
    vQ = p;
    vP = iAt + vec3(p.x * iTurn.x - p.y * iTurn.y, 0.05, p.x * iTurn.y + p.y * iTurn.x);
    ${EYE}
    gl_Position = projectionMatrix * modelViewMatrix * vec4(vP + normalize(vEye - vP) * 0.7, 1.0);
  }`;
const spillFragment = /* glsl */ `
  ${COMMON}
  varying vec2 vQ; varying vec3 vP; varying vec3 vEye; flat varying vec2 vHalf; flat varying float vLamp;
  void main() {
    if (uScan < 9.0) discard;
    if (vLamp > 0.5) {
      float r = dot(vQ, vQ);
      float k = max(0.0, 1.0 / (1.0 + r * 0.30) - 0.06);
      gl_FragColor = vec4(vec3(1.0, 0.72, 0.42) * 0.17 * k * mix(vec3(1.0), photo(${WALK}, vP.xz / 6.0), 0.6), 0.0);
    } else {
      vec2 d = max(abs(vQ) - vHalf, 0.0);
      gl_FragColor = vec4(0.0, 0.0, 0.0, 0.62 * pow(max(0.0, 1.0 - length(d) / 1.1), 2.0));
    }
    ${OUT}
  }`;

/**
 * roofs: [{ ring, y, dir: [x, z], u: [min, max], v: [min, max], seed, high }], each with its own axes along its
 * longest wall. Returns the lamps, for whoever draws points of light: [[x, y, z], …].
 */
export function buildRoofs({ roofs, rand, close, tools, lowPower }) {
  const { show, material, ahead } = tools;
  const between = (a, b) => a + (b - a) * rand();
  const boxes = [];
  const drums = [];
  const spills = [];
  const lamps = [];
  roofs.forEach(({ ring, y, dir: [dx, dz], u: [u0, u1], v: [v0, v1], high }) => {
    const [long, deep] = [u1 - u0, v1 - v0];
    const place = (u, v) => [u * dx - v * dz, u * dz + v * dx];
    const taken = [];
    // Puts a box of (a, h, b) somewhere it fits; `turn` quarter turns; returns its place.
    const put = (kind, a, h, b, { tries = 8, lift = 0, quarter = 0, near = 0.9 } = {}) => {
      for (let i = 0; i < tries; i++) {
        const [w, d] = quarter % 2 ? [b, a] : [a, b];
        if (long < w + 2 || deep < d + 2) return null;
        const [u, v] = [between(u0 + w / 2 + 0.8, u1 - w / 2 - 0.8), between(v0 + d / 2 + 0.8, v1 - d / 2 - 0.8)];
        const fits = [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]].every(([i, j]) => inside(ring, ...place(u + i * (w / 2 + 0.7), v + j * (d / 2 + 0.7))));
        if (!fits || taken.some(t => Math.abs(t[0] - u) < (t[2] + w) / 2 + near && Math.abs(t[1] - v) < (t[3] + d) / 2 + near)) continue;
        taken.push([u, v, w, d]);
        const [x, z] = place(u, v);
        const turn = [[dx, dz], [-dz, dx], [-dx, -dz], [dz, -dx]][quarter];
        const item = { at: [x, y + lift, z], size: [a, h, b], turn, kind: [kind, rand()] };
        // (Farther off a pipe is thinner than a pixel: the weaker machines leave it out, its place taken all the same.)
        if (ahead && kind === PIPE && !close([x, z])) return { ...item, u, v, left: true };
        boxes.push(item);
        spills.push({ at: [x, y, z], size: [a, 1.1, b], turn, kind: [0, 0] });
        return { ...item, u, v };
      }
      return null;
    };
    const area = long * deep;
    const q = () => Math.floor(rand() * 4);
    // Up to the roof by the stairs, or, on a big one, by the lift as well.
    const heads = area > 900 ? 2 : 1;
    for (let i = 0; i < heads; i++) {
      const head = area > 110 && put(HEAD, between(3, 5), between(2.7, i ? 5.2 : 3.2), between(2.5, i ? 7 : 3.2), { quarter: q() });
      if (!head) continue;
      const [tx, tz] = head.turn;
      const lamp = [head.at[0] + tx * (head.size[0] / 2 + 0.25), y, head.at[2] + tz * (head.size[0] / 2 + 0.25)];
      if (rand() < 0.75) {
        lamps.push([lamp[0], y + 2.4, lamp[2]]);
        spills.push({ at: [lamp[0] + tx, y, lamp[2] + tz], size: [0.1, 4, 0.1], turn: head.turn, kind: [1, 0] });
      }
    }
    const few = lowPower ? 0.4 : 1;
    if (high > 45 && area > 450 && rand() < 0.8) {
      const cells = area > 1200 ? 3 : 2;
      const tower = put(TOWER, 3.4 * cells, 3.6, 3.6, { quarter: q() });
      if (tower) for (let i = 0; i < cells; i++) {
        const o = (i - (cells - 1) / 2) * 3.4;
        drums.push({ at: [tower.at[0] + tower.turn[0] * o, y + 3.6, tower.at[2] + tower.turn[1] * o], size: [2.7, 0.8, 2.7], turn: tower.turn, kind: [FAN, rand()] });
      }
    }
    const units = Math.min(9, Math.floor((area / 190) * between(0.5, 1.3) * few));
    for (let i = 0; i < units; i++) {
      const unit = put(UNIT, between(1.8, high > 45 ? 6.5 : 3.6), between(1.3, 2.2), between(1.5, 2.3), { quarter: q() });
      if (unit && rand() < 0.55) put(DUCT, between(3, 9), 0.7, 0.7, { lift: 0.35, quarter: q(), near: 0.1 });
    }
    if (high < 60) for (let i = Math.floor(between(0, Math.min(4, area / 160)) * few); i > 0; i--) put(LIGHT, between(1.8, 4.5), 0.5, between(1.4, 2.4), { quarter: q() });
    for (let i = Math.floor(Math.min(12, area / 45) * few); i > 0; i--) {
      const pipe = put(PIPE, 0.16, between(0.6, 1.4), 0.16, { tries: 2, near: 0.2 });
      if (pipe && rand() < 0.5 && !pipe.left) drums.push({ at: [pipe.at[0], y + pipe.size[1], pipe.at[2]], size: [0.55, 0.35, 0.55], turn: [1, 0], kind: [PIPE, rand()] });
    }
  });
  const instanced = (base, list) => {
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index;
    ['position', 'normal'].forEach(n => g.setAttribute(n, base.attributes[n]));
    [['iAt', 'at', 3], ['iSize', 'size', 3], ['iTurn', 'turn', 2], ['iKind', 'kind', 2]].forEach(([n, k, size]) => g.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(i => i[k])), size)));
    g.instanceCount = list.length;
    return g;
  };
  const solid = material(plantVertex, plantFragment, {});
  const parted = (mesh, list) => ahead?.split(mesh, i => {
    const { at: [x, y, z], size: [a, h, b] } = list[i];
    return [x, y, y + h, z, Math.hypot(a, b) / 2 + 0.5];
  });
  if (boxes.length) parted(show(new THREE.Mesh(instanced(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), boxes), solid), 10), boxes);
  if (drums.length) parted(show(new THREE.Mesh(instanced(new THREE.CylinderGeometry(0.5, 0.5, 1, 14).translate(0, 0.5, 0), drums), solid), 10), drums);
  if (spills.length) {
    const laid = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
    parted(show(new THREE.Mesh(instanced(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), spills), material(spillVertex, spillFragment, laid)), -1.85), spills.map(s => ({ ...s, size: s.size.map(l => l + 6) })));
  }
  return { lamps, count: boxes.length + drums.length };
}
