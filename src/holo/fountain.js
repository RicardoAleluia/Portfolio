import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { COMMON, EYE, G, OUT, WALK } from './cityglsl';

// The fountain on Bryant Park's terrace, as it really is: a pool 32 feet across with a low moulded wall, a pedestal
// with a scroll and two lions' masks at each corner, and on a fluted neck a polished bowl of pink granite 13 feet
// across. A spray stands in the bowl, water drips from all round its rim and shoots from the eight masks, and lamps
// under the water light it all from below. Metres, from the middle of its foot.
const LEVEL = 0.42; // (the pool's water)
const RIM = 3.8; // (the bowl's)
const LAMPS = 8;
const [LAMP_R, POOL_R, BOWL_R] = [3.45, 4.46, 1.86];
const g9 = 9.8;

const LIT = /* glsl */ `
  uniform vec3 uFoot; uniform vec3 uFalls[8];
  vec3 lampAt(int i) { float a = (float(i) + 0.5) * ${(Math.PI * 2 / LAMPS).toFixed(5)}; return vec3(cos(a) * ${LAMP_R.toFixed(2)}, 0.2, sin(a) * ${LAMP_R.toFixed(2)}); }
  const vec3 WARM = vec3(1.0, 0.66, 0.30);
  float n3(vec3 p) { float z = floor(p.z), f = fract(p.z); f = f * f * (3.0 - 2.0 * f); return mix(noise(p.xy + z * 37.7), noise(p.xy + z * 37.7 + 37.7), f); }
  // Light through moving water: bright threads that wander.
  float threads(vec2 p, float t) {
    vec2 q = p + 0.35 * vec2(noise(p * 1.7 + t * 0.7), noise(p * 1.7 - t * 0.6 + 9.0));
    float a = abs(noise(q * 2.6 + vec2(t * 0.5, 0.0)) - 0.5), b = abs(noise(q * 3.9 - vec2(0.0, t * 0.6) + 5.0) - 0.5);
    return pow(1.0 - min(1.0, 2.3 * min(a, b)), 2.0) * (0.45 + 1.1 * noise(p * 0.9 + t * 0.3));
  }
`;

const stoneVertex = /* glsl */ `
  attribute float aWet; // 0: dry stone, 1: the water runs over it, 2: earth
  uniform vec3 uFoot; uniform float uNearer;
  varying vec3 vL; varying vec3 vP; varying vec3 vN; varying vec3 vEye; varying float vWet;
  void main() {
    vL = position; vP = position + uFoot; vN = normal; vWet = aWet;
    ${EYE}
    gl_Position = projectionMatrix * modelViewMatrix * vec4(vP + normalize(vEye - vP) * uNearer, 1.0);
  }`;
const stoneFragment = /* glsl */ `
  ${COMMON}
  ${LIT}
  varying vec3 vL; varying vec3 vP; varying vec3 vN; varying vec3 vEye; varying float vWet;
  void main() {
    if (uScan < 9.0) discard;
    float px = length(fwidth(vP));
    vec3 look = normalize(vP - vEye), n = normalize(vN);
    float wet = clamp(vWet, 0.0, 1.0) * step(vWet, 1.5);
    // Granite: pink feldspar, grey quartz, black mica, each its own grain, and slow clouds through it all.
    float cloud = n3(vL * 1.3) * 0.6 + n3(vL * 4.7 + 3.0) * 0.4;
    float near1 = 1.0 - smoothstep(0.008, 0.035, px), near2 = 1.0 - smoothstep(0.02, 0.09, px);
    float mica = smoothstep(0.62, 0.74, n3(vL * 130.0)) * near1, quartz = smoothstep(0.56, 0.72, n3(vL * 75.0 + 11.0)) * near2, vein = smoothstep(0.55, 0.8, n3(vL * vec3(9.0, 15.0, 9.0) + 5.0));
    vec3 stone = mix(vec3(0.40, 0.29, 0.245), vec3(0.62, 0.36, 0.25), wet) * (0.72 + 0.55 * cloud);
    stone = mix(stone, vec3(0.55, 0.47, 0.42), 0.35 * quartz);
    stone *= (1.0 - 0.72 * mica) * (1.0 - 0.28 * vein);
    // The wall about the pool: grey with weather, dark along its foot and in its joints.
    if (wet < 0.5) {
      stone *= mix(vec3(1.0), photo(${WALK}, vec2(atan(vL.z, vL.x) * 4.9, vL.y + length(vL.xz)) / 2.2), 0.55);
      float joint = bar(atan(vL.z, vL.x) * 2.5465, 0.0, 0.0035, fwidth(atan(vL.z, vL.x) * 2.5465)) * step(length(vL.xz), 5.05) * step(length(fwidth(vL.xz)), 0.5);
      stone *= (1.0 - 0.6 * joint) * mix(0.5, 1.0, smoothstep(0.0, 0.22, vL.y));
    }
    if (vWet > 1.5) stone = vec3(0.055, 0.038, 0.026) * (0.6 + 0.8 * n3(vL * 30.0));
    // Water slides down over it: the shine trembles.
    float t = uTime;
    vec3 film = vec3(n3(vec3(vL.xz * 9.0, vL.y * 3.0 + t * 2.4)), n3(vec3(vL.zx * 9.0 + 4.0, vL.y * 3.0 + t * 2.1)), n3(vL * 7.0 + t)) - 0.5;
    vec3 m = normalize(n + film * 0.24 * wet * near2);
    float r = length(vL.xz);
    float under = 1.0 - smoothstep(1.9, 2.35, r) * 1.0; // (the bowl keeps the sky off what is below it)
    float open = mix(1.0, 0.34, under * step(vL.y, 3.7));
    vec3 light = (vec3(0.040, 0.043, 0.050) * (0.6 + 0.4 * n.y) + vec3(0.17, 0.135, 0.095) * max(0.0, dot(n, vec3(0.42, 0.78, 0.46))) + vec3(0.10, 0.08, 0.06) * max(0.0, dot(n, vec3(-0.75, 0.42, -0.5)))) * open;
    vec3 shine = vec3(0.0);
    float shimmer = 0.62 + 0.9 * threads(vL.xz * 1.1 + vL.y * 0.6, t);
    for (int i = 0; i < ${LAMPS}; i++) {
      vec3 L = lampAt(i) - vL;
      float d2 = dot(L, L);
      // (The pedestal stands between it and the lamps across.)
      vec2 w = L.xz;
      float s = clamp(-dot(vL.xz, w) / max(dot(w, w), 1e-3), 0.0, 1.0);
      float free = r < 1.0 ? step(0.0, dot(vL.xz, lampAt(i).xz)) : smoothstep(0.75, 1.05, length(vL.xz + w * s));
      // (Outside the pool nothing comes but over its wall.)
      free *= mix(1.0, smoothstep(0.35, 1.6, vL.y), step(4.5, r));
      L /= sqrt(d2);
      float power = free * 2.3 / (d2 + 1.5);
      light += WARM * power * max(0.0, dot(m, L)) * shimmer;
      vec3 h = normalize(L - look);
      shine += WARM * power * (0.8 * pow(max(0.0, dot(m, h)), 90.0) * 5.0 + 0.12 * pow(max(0.0, dot(m, h)), 14.0)) * wet;
    }
    // (Light goes from stone to stone, down there.)
    light += WARM * 0.13 * wet * (1.0 - smoothstep(0.4, 3.6, vL.y)) + WARM * 0.10 * wet;
    vec3 c = stone * light * mix(1.0, 0.82, wet) + shine;
    vec3 back = reflect(look, m);
    c += edgeOn(look, m) * (skyAt(back) * 1.4 + vec3(0.05, 0.04, 0.03) * noise(back.xz * 9.0)) * mix(0.25, 1.0, wet);
    gl_FragColor = vec4(hazed(c, vP, vEye), 1.0);
    ${OUT}
  }`;

const waterVertex = /* glsl */ `
  uniform vec3 uFoot; uniform float uNearer;
  varying vec3 vL; varying vec3 vP; varying vec3 vEye;
  void main() {
    vL = position; vP = position + uFoot;
    ${EYE}
    gl_Position = projectionMatrix * modelViewMatrix * vec4(vP + normalize(vEye - vP) * uNearer, 1.0);
  }`;
const waterFragment = /* glsl */ `
  ${COMMON}
  ${LIT}
  varying vec3 vL; varying vec3 vP; varying vec3 vEye;
  // How high the water stands: rings run out from where the jets fall, chop from the drip under the rim.
  float swell(vec2 p, float t, float top) {
    float h = 0.012 * noise(p * 5.0 + vec2(t * 1.1, -t * 0.7)) + 0.007 * noise(p * 12.0 - vec2(t * 1.9, t * 1.3));
    if (top > 0.5) return h * 2.2 + 0.010 * sin(length(p) * 26.0 - t * 13.0) * exp(-length(p) * 0.9);
    for (int i = 0; i < 8; i++) {
      float d = length(p - uFalls[i].xy);
      h += 0.017 * sin(d * 24.0 - t * 11.0 + float(i) * 1.7) * exp(-d * 2.1);
    }
    float r = length(p);
    return h + 0.013 * noise(p * 17.0 + t * vec2(4.0, -3.0)) * exp(-abs(r - 1.98) * 2.4);
  }
  void main() {
    if (uScan < 9.0) discard;
    vec2 p = vL.xz;
    float t = uTime, top = step(2.0, vL.y), px = length(fwidth(p)), r = length(p);
    float e = max(0.012, px);
    float h = swell(p, t, top);
    float calm = 1.0 / (1.0 + px * 9.0);
    vec3 n = normalize(vec3((h - swell(p + vec2(e, 0.0), t, top)) / e * calm, 1.0, (h - swell(p + vec2(0.0, e), t, top)) / e * calm));
    vec3 look = normalize(vP - vEye);
    vec3 down = refract(look, n, 0.75);
    vec2 q = p + down.xz / max(0.2, -down.y) * mix(0.36, 0.3, top);
    // The floor, stone gone green, and the light of the lamps on it.
    vec3 floor1 = mix(vec3(0.24, 0.25, 0.15), vec3(0.42, 0.27, 0.18), top) * (0.7 + 0.6 * noise(q * 3.0)) * (0.8 + 0.4 * noise(q * 14.0)) * (0.75 + 0.5 * noise(q * 41.0));
    vec3 light = vec3(0.05, 0.055, 0.055), lamps = vec3(0.0), sheen = vec3(0.0);
    for (int i = 0; i < ${LAMPS}; i++) {
      vec3 l = lampAt(i);
      float d = length(q - l.xz);
      light += WARM * (top > 0.5 ? 0.09 : 0.50 / (d * d * 1.7 + 0.30));
      if (top < 0.5) lamps += vec3(1.0, 0.80, 0.50) * (2.6 * smoothstep(0.15 + px, 0.07, d) + 0.30 * exp(-d * 5.5));
      // (The town's and the park's own lamps, broken up on the water.)
      float a = float(i) * 0.785 + 0.3;
      vec3 far = normalize(vec3(cos(a), 0.20 + 0.10 * sin(a * 5.0), sin(a)));
      sheen += vec3(1.0, 0.86, 0.66) * pow(max(0.0, dot(reflect(look, n), far)), 420.0) * 0.9 * calm;
    }
    vec3 c = floor1 * light * (0.72 + 0.85 * threads(q * 1.9, t));
    c = mix(c, vec3(0.055, 0.075, 0.045) + WARM * 0.05, 0.28) + lamps;
    // What it mirrors: the night, the dark of the trees, and the lit bowl above.
    vec3 up = reflect(look, n);
    vec3 over = skyAt(up) + vec3(0.020, 0.018, 0.013);
    if (top < 0.5) {
      vec2 at = p + up.xz / max(0.05, up.y) * 2.9;
      over = mix(over, vec3(0.60, 0.29, 0.12), 1.0 - smoothstep(1.7, 2.05, length(at)));
    }
    c = mix(c, over, 0.03 + 0.97 * edgeOn(look, n)) + sheen;
    // Foam where water falls into it.
    float foam = 0.0;
    float fizz = noise(p * 23.0 + vec2(t * 2.3, -t * 3.1)) * 0.6 + noise(p * 51.0 - t * 4.0) * 0.4;
    if (top < 0.5) {
      for (int i = 0; i < 8; i++) { vec2 v = p - uFalls[i].xy; foam += uFalls[i].z * exp(-dot(v, v) * 9.0); }
      foam += 0.42 * exp(-pow((r - 2.0) * 4.5, 2.0));
    } else foam += 0.95 * exp(-pow((r - 0.95) * 2.1, 2.0)) * 0.72;
    foam = clamp(foam, 0.0, 1.0);
    foam *= smoothstep(1.0 - foam, 1.25 - 0.5 * foam, fizz + 0.32);
    c = mix(c, mix(vec3(0.50, 0.41, 0.29), vec3(0.20, 0.19, 0.185), top), foam * 0.8);
    gl_FragColor = vec4(hazed(c, vP, vEye), 1.0);
    ${OUT}
  }`;

// Water in the air: ribbons turned to the eye along the way each jet takes, smooth where it leaves and torn to drops further on.
const jetVertex = /* glsl */ `
  attribute vec3 iFrom; attribute vec3 iWay; attribute vec4 iMore; // (how long it is in the air, how wide, its own number, how much)
  uniform vec3 uFoot; uniform float uNearer; uniform float uTime; uniform float uPixels;
  varying vec3 vP; varying vec3 vEye; varying vec2 vAt; varying vec4 vMore;
  vec3 at(float t) {
    vec3 p = iFrom + iWay * t - vec3(0.0, ${(g9 / 2).toFixed(2)} * t * t, 0.0);
    // (It is never thrown twice the same, and there is always some wind.)
    float born = uTime - t;
    p.xz += t * vec2(sin(born * 5.1 + iMore.z * 40.0) + 0.6 * sin(born * 11.7 + iMore.z), cos(born * 4.3 + iMore.z * 23.0)) * 0.035 + t * t * vec2(0.05, 0.03) * (1.0 + sin(uTime * 0.6));
    return p;
  }
  void main() {
    float t = position.y * iMore.x;
    vec3 p = at(t);
    vP = p + uFoot;
    ${EYE}
    vec3 way = normalize(at(t + 0.01) - p), look = vP - vEye;
    float d = length(look);
    float least = 1.3 * 2.0 * d / (abs(projectionMatrix[1][1]) * uPixels);
    float wide = iMore.y * (0.7 + 1.9 * position.y);
    vP += normalize(cross(way, look)) * position.x * max(wide, least);
    vAt = vec2(position.x, t); vMore = vec4(iMore.zw, position.y, min(1.0, wide / least));
    gl_Position = projectionMatrix * modelViewMatrix * vec4(vP + normalize(vEye - vP) * uNearer, 1.0);
  }`;
const jetFragment = /* glsl */ `
  ${COMMON}
  ${LIT}
  varying vec3 vP; varying vec3 vEye; varying vec2 vAt; varying vec4 vMore;
  void main() {
    if (uScan < 9.0) discard;
    float born = mod(uTime, 512.0) - vAt.y, s = vMore.z, seed = vMore.x * 91.0;
    float strand = noise(vec2(vAt.x * 2.6 + seed, born * 15.0)) * 0.55 + noise(vec2(vAt.x * 6.0 - seed, born * 46.0)) * 0.45;
    float torn = smoothstep(0.42, 0.72, strand);
    float body = mix(0.55 + 0.45 * strand, torn, smoothstep(0.08, 0.7, s));
    float a = body * (1.0 - vAt.x * vAt.x) * smoothstep(0.0, 0.03, s) * (1.0 - 0.45 * s) * vMore.y * vMore.w;
    vec3 l = vP - uFoot;
    vec3 c = mix(vec3(1.0, 0.76, 0.48) * 0.40, vec3(0.62, 0.62, 0.66) * 0.30, smoothstep(0.6, 4.4, l.y));
    gl_FragColor = vec4(c * a, 1.0);
    ${OUT}
  }`;
const dropVertex = /* glsl */ `
  attribute vec3 iFrom; attribute vec3 iWay; attribute vec4 iMore;
  uniform vec3 uFoot; uniform float uNearer; uniform float uTime; uniform float uPixels;
  varying vec3 vP; varying vec3 vEye; varying vec3 vAt;
  void main() {
    float turn = uTime / iMore.x + iMore.z * 7.0, t = fract(turn) * iMore.x, k = floor(turn);
    vec3 v = iWay + (fract(sin(vec3(k * 12.99 + iMore.z * 78.2, k * 39.35 + iMore.z * 11.1, k * 7.31 + iMore.z * 47.9)) * 4375.85) - 0.5) * 0.55 * vec3(1.0, 0.6, 1.0);
    vec3 p = iFrom + v * t - vec3(0.0, ${(g9 / 2).toFixed(2)} * t * t, 0.0);
    vP = p + uFoot;
    ${EYE}
    vec3 look = vP - vEye, fall = normalize(v - vec3(0.0, ${g9.toFixed(1)} * t, 0.0) + 1e-3);
    float d = length(look), least = 1.1 * 2.0 * d / (abs(projectionMatrix[1][1]) * uPixels), wide = max(iMore.y, least);
    vP += normalize(cross(fall, look)) * position.x * wide + fall * position.y * wide * 2.4;
    vAt = vec3(position.xy, min(1.0, iMore.y / least) * iMore.w);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(vP + normalize(vEye - vP) * uNearer, 1.0);
  }`;
const dropFragment = /* glsl */ `
  ${COMMON}
  uniform vec3 uFoot; uniform float uNearer;
  varying vec3 vP; varying vec3 vEye; varying vec3 vAt;
  void main() {
    if (uScan < 9.0) discard;
    float a = max(0.0, 1.0 - dot(vAt.xy, vAt.xy)) * vAt.z;
    gl_FragColor = vec4(mix(vec3(1.0, 0.76, 0.48) * 0.8, vec3(0.45), smoothstep(0.6, 4.4, vP.y - uFoot.y)) * a, 1.0);
    ${OUT}
  }`;

const leafVertex = /* glsl */ `
  attribute vec3 aTint;
  uniform vec3 uFoot; uniform float uNearer;
  varying vec3 vP; varying vec3 vN; varying vec3 vEye; varying vec3 vC;
  void main() {
    vP = position + uFoot; vN = normal; vC = aTint;
    ${EYE}
    gl_Position = projectionMatrix * modelViewMatrix * vec4(vP + normalize(vEye - vP) * uNearer, 1.0);
  }`;
const leafFragment = /* glsl */ `
  ${COMMON}
  varying vec3 vP; varying vec3 vN; varying vec3 vEye; varying vec3 vC;
  void main() {
    if (uScan < 9.0) discard;
    vec3 n = normalize(vN);
    vec3 c = vC * (vec3(0.10, 0.11, 0.12) + vec3(0.62, 0.52, 0.38) * max(0.0, dot(n, vec3(0.42, 0.78, 0.46))) + vec3(0.22, 0.17, 0.11) * max(0.0, dot(n, vec3(-0.7, 0.3, -0.6))));
    gl_FragColor = vec4(hazed(c, vP, vEye), 1.0);
    ${OUT}
  }`;

const lathe = (profile, turns = 96, bend = null) => {
  const g = new THREE.LatheGeometry(profile.map(p => new THREE.Vector2(...p)), turns);
  if (bend) {
    const { position: p } = g.attributes;
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
      const k = bend(Math.atan2(z, x), y);
      p.setXYZ(i, x * k, y, z * k);
    }
    g.computeVertexNormals();
  }
  return g;
};
// Corners stay sharp, slow curves smooth: a profile's points are doubled where it turns.
const crisp = (profile, most = 0.5) => {
  const out = [];
  profile.forEach((p, i) => {
    out.push(p);
    const [a, b] = [profile[i - 1], profile[i + 1]];
    if (!a || !b) return;
    const turn = Math.abs(Math.atan2(b[1] - p[1], b[0] - p[0]) - Math.atan2(p[1] - a[1], p[0] - a[0]));
    if (Math.min(turn, Math.PI * 2 - turn) > most) out.push(p);
  });
  return out;
};
const lathed = (profile, turns = 96) => {
  // (Each stretch between two sharp corners on its own.)
  const runs = [[]];
  crisp(profile).forEach(p => {
    const run = runs.at(-1);
    if (run.length && run.at(-1) === p) runs.push([p]);
    else run.push(p);
  });
  return mergeGeometries(runs.filter(r => r.length > 1).map(r => lathe(r, turns)));
};
// The pedestal's plan: a square with hollow sides and cut corners. grow: how much further out.
const plan = grow => {
  const [a, cut] = [0.8 + grow, 0.3];
  const points = [];
  for (let k = 0; k < 4; k++) {
    const [c, s] = [Math.cos((k * Math.PI) / 2), Math.sin((k * Math.PI) / 2)];
    for (let i = 0; i <= 10; i++) {
      const v = (i / 10) * 2 - 1;
      const [x, z] = [a - 0.075 * (1 - v * v), v * (a - cut)];
      points.push([x * c - z * s, x * s + z * c]);
    }
  }
  return points;
};
const block = levels => {
  const [position, index] = [[], []];
  const add = (p, y) => position.push(p[0], y, p[1]);
  for (let i = 0; i + 1 < levels.length; i++) {
    const [p, q] = [plan(levels[i][1]), plan(levels[i + 1][1])];
    p.forEach((_, j) => {
      const k = (j + 1) % p.length;
      const first = position.length / 3;
      add(p[j], levels[i][0]), add(q[j], levels[i + 1][0]), add(q[k], levels[i + 1][0]), add(p[k], levels[i][0]);
      index.push(first, first + 1, first + 2, first, first + 2, first + 3);
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
};
const spiral = (x, y, r, turns, z, thick, way = 1, from = 0) => {
  const points = Array.from({ length: 34 }, (_, i) => {
    const t = i / 33;
    const a = from + way * t * turns * Math.PI * 2;
    const k = r * (1 - 0.86 * t);
    return new THREE.Vector3(x + Math.cos(a) * k, y + Math.sin(a) * k, z);
  });
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 60, thick, 5);
};
// A scroll seen from the side (outwards: x, up: y), `wide` thick: two volutes and the hollow between them.
const scroll = ({ foot: [fx, fy, fr], head: [hx, hy, hr], inner, wide }) => {
  const s = new THREE.Shape();
  s.moveTo(inner, fy - fr);
  s.lineTo(fx, fy - fr);
  s.absarc(fx, fy, fr, -Math.PI / 2, Math.PI * 0.62, false);
  s.bezierCurveTo(fx - fr * 1.6, fy + fr * 1.1, hx + hr * 1.5, hy - hr * 2.4, hx + hr * 0.98, hy - hr * 0.2);
  s.absarc(hx, hy, hr, 0, Math.PI / 2, false);
  s.lineTo(inner, hy + hr);
  s.closePath();
  const body = new THREE.ExtrudeGeometry(s, { depth: wide - 0.05, bevelEnabled: true, bevelSize: 0.018, bevelThickness: 0.025, bevelSegments: 2, curveSegments: 18 }).translate(0, 0, -(wide - 0.05) / 2);
  const parts = [body];
  [-1, 1].forEach(side => {
    parts.push(spiral(fx, fy, fr * 0.9, 1.9, (side * wide) / 2, 0.017, 1, -Math.PI / 2), spiral(hx, hy, hr * 0.88, 1.6, (side * wide) / 2, 0.012, -1, Math.PI / 2));
    parts.push(new THREE.SphereGeometry(fr * 0.24, 12, 8).scale(1, 1, 0.6).translate(fx, fy, (side * wide) / 2));
  });
  // Leaves laid down its back: ribs that part from the middle.
  for (let k = -2; k <= 2; k++) {
    const z = (k / 2.6) * wide * 0.5;
    const back = [[hx + hr * 1.02, hy - hr * 0.4], [hx + hr * 1.22, hy - hr * 1.6], [(hx + fx) / 2 + 0.05, (hy + fy) / 2 + 0.03], [fx - fr * 0.2, fy + fr * 1.08], [fx + fr * 0.72, fy + fr * 0.72], [fx + fr * 1.02, fy]];
    parts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(back.map(([x, y], i) => new THREE.Vector3(x, y, z * (0.6 + 0.5 * Math.sin((i / 5) * Math.PI))))), 26, k ? 0.019 : 0.026, 6));
  }
  return parts;
};
// A lion's mask, looking along +x: brow, muzzle, open mouth, the mane in locks all round.
const mask = size => {
  const g = new THREE.SphereGeometry(1, 56, 40);
  const { position: p } = g.attributes;
  const bump = (y, z, cy, cz, ry, rz) => Math.exp(-(((y - cy) / ry) ** 2) - ((z - cz) / rz) ** 2);
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const front = Math.max(0, x);
    const round = Math.hypot(y, z);
    const a = Math.atan2(z, y);
    const mane = Math.min(1, Math.max(0, (round - 0.6) / 0.3));
    let out = 0.62 * x;
    out += front * (0.42 * bump(y, z, -0.18, 0, 0.26, 0.3) + 0.16 * bump(y, z, 0.12, 0, 0.4, 0.12) + 0.13 * (bump(y, z, 0.34, 0.27, 0.1, 0.2) + bump(y, z, 0.34, -0.27, 0.1, 0.2)));
    out -= front * (0.13 * (bump(y, z, 0.17, 0.27, 0.09, 0.12) + bump(y, z, 0.17, -0.27, 0.09, 0.12)) + 0.5 * bump(y, z, -0.42, 0, 0.12, 0.19));
    out += front * 0.16 * bump(y, z, -0.66, 0, 0.12, 0.2);
    const lock = 1 + mane * (0.16 + 0.13 * Math.sin(a * 13 + round * 7) + 0.05 * Math.sin(a * 29));
    p.setXYZ(i, out + mane * 0.09 * Math.sin(a * 13 + 1.4), y * lock * 1.08, z * lock);
  }
  g.scale(size, size, size);
  g.computeVertexNormals();
  return g;
};

/**
 * centre: [x, z]; planters: [[x, z], …], where the stone tubs by its wall stand. tools: the city's.
 */
export function buildFountain({ centre, planters, rand, lowPower, tools: { show, material, instanced, ahead } }) {
  const foot = new THREE.Vector3(centre[0], G + 0.05, centre[1]);
  const between = (a, b) => a + (b - a) * rand();
  const stone = [];
  const add = (g, wet = 1) => {
    ['uv', 'uv1', 'uv2'].forEach(name => g.deleteAttribute(name));
    const it = g.index ? g : g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
    it.setAttribute('aWet', new THREE.Float32BufferAttribute(new Float32Array(it.attributes.position.count).fill(wet), 1));
    stone.push(it);
  };
  // --- The pool: a step, the wall with its moulded coping, the floor's edge ---
  add(lathed([[4.4, 0.02], [4.4, 0.55], [4.45, 0.6], [4.52, 0.615], [4.88, 0.615], [4.96, 0.59], [4.985, 0.55], [4.96, 0.51], [4.9, 0.49], [4.875, 0.46], [4.86, 0.3], [4.885, 0.17], [4.96, 0.13], [4.98, 0.03], [5.6, 0.03], [5.64, 0.0]].reverse(), 160), 0);

  // --- The pedestal: base, body, cornice, the upper block ---
  add(block([[0.1, 0.5], [0.62, 0.5], [0.64, 0.47], [0.7, 0.47], [0.76, 0.4], [0.8, 0.38], [0.84, 0.3]]));
  add(block([[0.84, 0.3], [0.95, 0.23], [1.08, 0.17], [1.25, 0.125], [1.46, 0.11]]));
  add(block([[1.46, 0.14], [1.5, 0.2], [1.55, 0.24], [1.57, 0.28], [1.68, 0.28], [1.7, 0.24], [1.74, 0.1], [1.75, -0.7]]));
  add(block([[1.74, 0.04], [1.8, 0.02], [1.84, -0.03], [2.2, -0.05], [2.23, 0.0], [2.28, 0.05], [2.35, 0.05], [2.38, 0.0], [2.385, -0.7]]));
  for (let k = 0; k < 4; k++) {
    const diagonal = Math.PI / 4 + (k * Math.PI) / 2;
    const turn = g => g.rotateY(-diagonal);
    // Its corners: a plinth, a great scroll, a smaller one above; a mask on each.
    add(turn(new THREE.BoxGeometry(1.2, 0.56, 0.56).translate(1.42, 0.36, 0)));
    add(turn(new THREE.BoxGeometry(1.16, 0.05, 0.52).translate(1.4, 0.66, 0)));
    scroll({ foot: [1.74, 0.9, 0.225], head: [1.33, 1.5, 0.1], inner: 0.7, wide: 0.42 }).forEach(g => add(turn(g)));
    add(turn(new THREE.BoxGeometry(0.72, 0.1, 0.5).translate(1.18, 1.63, 0)));
    scroll({ foot: [1.34, 1.83, 0.14], head: [1.1, 2.22, 0.075], inner: 0.6, wide: 0.34 }).forEach(g => add(turn(g)));
    add(turn(mask(0.19).rotateZ(0.12).translate(1.6, 1.27, 0)));
    add(turn(mask(0.15).rotateZ(0.12).translate(1.3, 2.08, 0)));
    // The faces: a carved scroll of leaves, both ways from a shell in the middle.
    const face = g => g.rotateY((-k * Math.PI) / 2);
    [-1, 1].forEach(side => {
      const wave = Array.from({ length: 16 }, (_, i) => new THREE.Vector3(0.7 + 0.065 * (i / 15) ** 2, 2.02 + 0.055 * Math.sin((i / 15) * Math.PI * 2.2), side * (0.07 + (i / 15) * 0.4)));
      add(face(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wave), 40, 0.016, 6)));
      [[0.14, 0.05], [0.27, -0.045], [0.4, 0.045]].forEach(([z, y], i) => add(face(spiral(0, 0, 0.055, 1.5, 0, 0.012, i % 2 ? 1 : -1).rotateY(Math.PI / 2).translate(0.705 + 0.05 * (z / 0.4) ** 2, 2.02 - y * 0.6, side * z))));
    });
    add(face(new THREE.SphereGeometry(0.07, 18, 12).scale(0.45, 1.1, 1).translate(0.7, 2.02, 0)));
    // And the panel below, in its raised frame.
    const frame = [[0.98, -0.36], [1.38, -0.36], [1.38, 0.36], [0.98, 0.36]].map(([y, z]) => new THREE.Vector3(0.735 + 0.115 + (y < 1.2 ? 0.095 : 0.0) + 0.055 * (z / 0.5) ** 2, y, z));
    frame.forEach((p, i) => add(face(new THREE.TubeGeometry(new THREE.LineCurve3(p, frame[(i + 1) % 4]), 8, 0.017, 6))));
  }
  // --- The neck, ribbed, and the bowl ---
  add(lathed([[0.8, 2.37], [0.82, 2.4], [0.815, 2.45], [0.77, 2.48], [0.72, 2.485]]));
  add(lathe(Array.from({ length: 15 }, (_, i) => [0.555 + 0.17 * (1 - i / 14) ** 2.4 + 0.075 * (i / 14) ** 4, 2.48 + (i / 14) * 0.42]), 192, (a, y) => 1 + 0.03 * Math.abs(Math.sin(a * 14)) * Math.min(1, (y - 2.48) * 12, (2.9 - y) * 12 + 0.05)));
  add(lathed([[0.63, 2.9], [0.68, 2.915], [0.695, 2.945], [0.68, 2.975], [0.66, 2.98]]));
  const swell = Array.from({ length: 26 }, (_, i) => [0.66 + 1.31 * Math.sin((i / 25) * Math.PI * 0.5) ** 0.92, 2.98 + 0.74 * (1 - Math.cos((i / 25) * Math.PI * 0.5))]);
  add(lathe(swell, 128));
  add(lathed([[1.97, 3.72], [1.985, 3.735], [2.005, 3.77], [2.0, 3.81], [1.97, 3.835], [1.92, 3.835], [1.885, 3.81], [1.86, 3.74], [1.7, 3.6]], 128));
  // The spray's head.
  add(lathed([[0.16, 3.6], [0.15, 3.86], [0.1, 3.9], [0, 3.905]], 24));

  // --- Tubs of plants by the wall ---
  const [green, normals, tints] = [[], [], []];
  const [a, b, n, u, v] = Array.from({ length: 5 }, () => new THREE.Vector3());
  const leaf = (at, out, size, tint) => {
    n.copy(out).add(a.set(rand() - 0.5, rand() - 0.3, rand() - 0.5).multiplyScalar(1.1)).normalize();
    u.set(0, 1, 0).cross(n).normalize().applyAxisAngle(n, rand() * 6.28);
    v.crossVectors(n, u);
    const p = [[-1, 0], [0, -0.36], [1, 0], [0, 0.36]].map(([s, t]) => b.copy(at).addScaledVector(u, s * size).addScaledVector(v, t * size).toArray());
    [0, 1, 2, 0, 2, 3].forEach(i => (green.push(...p[i]), normals.push(...out.toArray()), tints.push(...tint)));
  };
  planters.forEach(([px, pz]) => {
    const [x, z] = [px - centre[0], pz - centre[1]];
    add(lathed([[0.0, 0.0], [0.5, 0.0], [0.5, 0.07], [0.42, 0.1], [0.44, 0.16], [0.62, 0.3], [0.7, 0.43], [0.76, 0.46], [0.775, 0.5], [0.755, 0.54], [0.69, 0.545], [0.64, 0.5], [0.62, 0.46]].map(p => [Math.max(1e-3, p[0]), p[1]]), 56).translate(x, 0, z), 0);
    add(new THREE.CircleGeometry(0.66, 32).rotateX(-Math.PI / 2).translate(x, 0.49, z), 2);
    // A clipped yew, with low leaves and flowers about it.
    const many = lowPower ? 260 : 900;
    for (let i = 0; i < many; i++) {
      const h = rand() ** 1.35;
      const t = rand() * 6.283;
      const r = 0.36 * (1 - h) ** 0.72 * (0.82 + 0.2 * Math.sin(t * 5 + h * 9)) * between(0.8, 1.04);
      const k = between(0.55, 1.2) * (0.6 + 0.5 * h);
      leaf(new THREE.Vector3(x + Math.cos(t) * r, 0.52 + h * 1.12, z + Math.sin(t) * r), new THREE.Vector3(Math.cos(t), 0.55, Math.sin(t)).normalize(), between(0.022, 0.045), [0.055 * k, 0.105 * k, 0.04 * k]);
    }
    for (let i = 0; i < many * 0.45; i++) {
      const t = rand() * 6.283;
      const r = between(0.34, 0.76);
      const k = between(0.6, 1.3);
      leaf(new THREE.Vector3(x + Math.cos(t) * r, 0.5 + 0.2 * Math.sin(((r - 0.3) / 0.5) * Math.PI) * between(0.3, 1.1), z + Math.sin(t) * r), new THREE.Vector3(Math.cos(t) * 0.5, 0.9, Math.sin(t) * 0.5).normalize(), between(0.03, 0.065), i % 6 ? [0.085 * k, 0.15 * k, 0.05 * k] : i % 12 ? [0.72, 0.68, 0.58] : [0.75, 0.52, 0.12]);
    }
  });

  // --- Where the jets go ---
  const [ribbons, drops, falls] = [[], [], []];
  const flight = (y0, up, y1) => (up + Math.sqrt(up * up + 2 * g9 * (y0 - y1))) / g9;
  const jet = (from, way, y1, { wide, much, strands, spatter }) => {
    for (let i = 0; i < strands; i++) {
      const w = way.map((q, k) => q * between(0.96, 1.03) + (k === 1 ? 0 : between(-0.07, 0.07)));
      ribbons.push([from, w, [flight(from[1], w[1], y1), wide * between(0.6, 1.2), rand(), much]]);
    }
    for (let i = 0; i < spatter; i++) drops.push([from, way, [flight(from[1], way[1], y1), between(0.005, 0.012), rand(), between(0.5, 1.1)]]);
  };
  const some = lowPower ? 0.5 : 1;
  for (let k = 0; k < 4; k++) {
    const [c, s] = [Math.cos(Math.PI / 4 + (k * Math.PI) / 2), Math.sin(Math.PI / 4 + (k * Math.PI) / 2)];
    [[1.76, 1.2, 2.55, 1.55, 0.034, 1], [1.43, 2.03, 2.6, 1.95, 0.028, 0.8]].forEach(([r, y, out, up, wide, foam]) => {
      jet([c * r, y, s * r], [c * out, up, s * out], LEVEL, { wide, much: 0.62, strands: 5, spatter: 46 * some });
      const t = flight(y, up, LEVEL);
      falls.push(new THREE.Vector3(c * (r + out * t), s * (r + out * t), foam));
    });
  }
  for (let k = 0; k < 18; k++) {
    const [t, tilt, speed] = [(k / 18) * Math.PI * 2 + between(-0.1, 0.1), k % 2 ? between(0.75, 1.0) : between(1.15, 1.45), k % 2 ? between(5.9, 6.3) : between(5.1, 5.6)];
    jet([Math.cos(t) * 0.08, 3.88, Math.sin(t) * 0.08], [Math.cos(t) * tilt, speed, Math.sin(t) * tilt], RIM, { wide: 0.012, much: 0.5, strands: 2, spatter: 20 * some });
  }
  jet([0, 3.9, 0], [0.02, 7.2, 0.01], RIM, { wide: 0.02, much: 0.6, strands: 4, spatter: 50 * some });
  // From the rim all round: threads that part into drops.
  for (let k = 0; k < 64 * some; k++) {
    const t = rand() * Math.PI * 2;
    const [c, s, r] = [Math.cos(t), Math.sin(t), between(1.93, 2.0)];
    const from = [c * r, 3.73, s * r];
    ribbons.push([from, [c * between(0, 0.22), 0, s * between(0, 0.22)], [flight(3.73, 0, LEVEL), between(0.006, 0.014), rand(), between(0.2, 0.55)]]);
    for (let i = 0; i < 5; i++) drops.push([from, [c * 0.12, 0, s * 0.12], [flight(3.73, 0, LEVEL), between(0.004, 0.009), rand(), between(0.5, 1)]]);
  }
  // What leaps up again where they fall.
  falls.forEach(f => {
    for (let i = 0; i < 26 * some; i++) {
      const t = rand() * Math.PI * 2;
      const up = between(0.7, 1.9);
      drops.push([[f.x + between(-0.12, 0.12), LEVEL, f.y + between(-0.12, 0.12)], [Math.cos(t) * between(0.1, 0.7), up, Math.sin(t) * between(0.1, 0.7)], [(2 * up) / g9, between(0.004, 0.01), rand(), 0.9]]);
    }
  });

  // --- Drawn ---
  // (uNearer: drawn that much nearer the eye, as the park's ground is, or that would cover what is low: park.js.)
  const own = { uFoot: { value: foot }, uNearer: { value: 2.6 }, uFalls: { value: falls } };
  const around = new THREE.Sphere(foot.clone().setY(foot.y + 3), 8);
  const put = (g, m, order) => {
    const it = show(new THREE.Mesh(g, m), order);
    g.boundingSphere = around;
    it.frustumCulled = true;
    ahead?.add(it, [foot.x, G, G + 9, foot.z, 8]);
    return it;
  };
  const whole = mergeGeometries(stone);
  stone.forEach(g => g.dispose());
  put(whole, material(stoneVertex, stoneFragment, { side: THREE.DoubleSide }, own), 10.6);
  const water = mergeGeometries([new THREE.CircleGeometry(POOL_R, 64).rotateX(-Math.PI / 2).translate(0, LEVEL, 0), new THREE.CircleGeometry(BOWL_R, 64).rotateX(-Math.PI / 2).translate(0, RIM - 0.01, 0)]);
  put(water, material(waterVertex, waterFragment, {}, own), 10.61);
  const bush = new THREE.BufferGeometry();
  [['position', green], ['normal', normals], ['aTint', tints]].forEach(([name, list]) => bush.setAttribute(name, new THREE.Float32BufferAttribute(list, 3)));
  if (green.length) put(bush, material(leafVertex, leafFragment, { side: THREE.DoubleSide }, own), 10.62);
  const thin = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide };
  const flown = list => ({ iFrom: [3, list.flatMap(p => p[0])], iWay: [3, list.flatMap(p => p[1])], iMore: [4, list.flatMap(p => p[2])] });
  const strip = new THREE.PlaneGeometry(2, 1, 1, 22).translate(0, 0.5, 0);
  put(instanced(strip, ribbons.length, flown(ribbons)), material(jetVertex, jetFragment, thin, own), -1.05);
  put(instanced(new THREE.PlaneGeometry(2, 2), drops.length, flown(drops)), material(dropVertex, dropFragment, thin, own), -1.04);
}
