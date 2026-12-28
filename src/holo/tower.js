import * as THREE from 'three';
import { isHigh } from '../lib/tier';
import { weld } from '../lib/weld';
import { ALTITUDE, COMMON, DEEP, EYE, OUT } from './cityglsl';

// The outside of our own tower, seen from the balcony: limestone piers with stepped edges, bronze panels
// between the floors, tall windows set back in bronze frames, and somebody's room behind each of them.
// Metres; the face looks towards +x. Every stone, sill and bar is there, since it is close enough to touch.
const STOREY = 4;
const LEVEL = -0.32; // the office's own floor slab
const SIDE = 2.95; // a bay, on either side of the office
const PIER = 0.86;
const BACK = 0.13; // how far the glass sits behind the wall (and just clear of the office's own side walls)

const wallVertex = /* glsl */ `
  attribute vec3 iAt; attribute vec2 iSize; attribute float aMat;
  varying vec3 vP; varying vec3 vN; varying vec3 vEye; varying vec3 vIn; flat varying float vMat;
  void main() {
    // (Written for a bay one wide: x out, y up, z across; only what lies between the piers stretches.)
    vec3 p = position;
    p.z *= iSize.x;
    vP = iAt + p; vN = normal; vMat = aMat; vIn = p;
    ${EYE}
    gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 1.0);
    // (It places itself: with the room's things where one can touch it, with the city's further down.)
    if (iAt.y < -30.0) {${DEEP}}
  }`;
const pierVertex = /* glsl */ `
  attribute float aMat;
  varying vec3 vP; varying vec3 vN; varying vec3 vEye; varying vec3 vIn; flat varying float vMat;
  void main() {
    vP = position; vN = normal; vMat = aMat; vIn = vec3(0.0, 0.0, 9.0);
    ${EYE}
    gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 1.0);
    // (places itself)
  }`;
const wallFragment = /* glsl */ `
  ${COMMON}
  uniform samplerCube uAround; uniform float uMirror; uniform sampler2D uStone; uniform vec4 uPorch; uniform float uFace;
  varying vec3 vP; varying vec3 vN; varying vec3 vEye; varying vec3 vIn; flat varying float vMat;
  void main() {
    if (uScan < 9.0) discard;
    vec3 n = normalize(vN);
    vec2 q = abs(n.x) > 0.5 ? vP.zy : abs(n.z) > 0.5 ? vP.xy : vP.xz;
    vec3 albedo; float gloss; vec3 look = normalize(vP - vEye);
    if (vMat < 0.5) {
      // Limestone, cut in blocks 1.33 m high, no two quite alike, washed darker where the rain runs.
      float course = vP.y / 1.3333;
      vec2 block = vec2(floor(course), floor(vP.z / 0.98 + 0.5 * floor(course)));
      vec2 off = vec2(h21(block), h21(block + 7.0)) * 9.0;
      // (The photograph's veins are let show only a little: this is a plain, fine-grained stone.)
      vec3 grain = photo(2.0, (q + off) / 1.9);
      vec3 vein = mix(vec3(1.0), vec3(dot(texture2D(uStone, (q + off) / 3.4).rgb / vec3(0.747, 0.609, 0.422), vec3(0.333))), 0.35);
      vec3 fine = photo(5.0, q.yx / 0.55);
      vec3 stain = photo(6.0, vec2(q.x / 5.0, q.y / 21.0));
      albedo = vec3(0.47, 0.452, 0.415) * grain * vein * mix(vec3(1.0), fine, 0.22) * mix(0.90, 1.07, h21(block + 3.0)) * mix(vec3(1.0), stain, 0.35);
      float w = fwidth(course);
      albedo *= 1.0 - 0.72 * bar(course, 0.0, 0.010, max(w, 1e-4));
      // Relief of the stone: the light catches its grain.
      float h = dot(grain, vec3(0.33));
      n = normalize(n + (h - 1.0) * vec3(0.0, 0.25, 0.18));
      gloss = 0.02;
    } else if (vMat < 1.5) {
      // Bronze panels: dark, brushed upright, a little green in the corners.
      float brush = photo(2.0, vec2(q.x * 1.8, q.y * 0.07)).r;
      albedo = mix(vec3(0.085, 0.060, 0.040), vec3(0.06, 0.072, 0.056), 0.45 * smoothstep(0.9, 1.25, photo(6.0, q / 1.7).r)) * (0.65 + 0.35 * brush);
      gloss = 0.32;
    } else {
      albedo = vec3(0.030, 0.027, 0.025) * (0.8 + 0.2 * photo(2.0, q * vec2(3.0, 0.3)).r);
      gloss = 0.28;
    }
    // The night outside: the city's glow from below and in front, a colder sky, Times Square off to one side.
    float up = vP.y + ${ALTITUDE.toFixed(1)};
    vec3 c = vec3(0.058, 0.057, 0.064) * (0.55 + 0.45 * n.y);
    c += vec3(1.0, 0.70, 0.44) * (0.105 * max(0.0, dot(n, normalize(vec3(0.55, -0.78, -0.30)))) + 0.050 * max(0.0, dot(n, normalize(vec3(0.85, 0.0, -0.5)))));
    c += vec3(0.95, 0.84, 0.88) * 0.045 * max(0.0, dot(n, normalize(vec3(0.45, -0.25, 0.86))));
    c += vec3(1.0, 0.68, 0.40) * 0.9 * exp(-up / 16.0);
    // (Set back between the piers, less of all that gets in.)
    float deep = uFace - vP.x;
    c *= mix(1.0, 0.45, smoothstep(0.0, 0.30, deep)) * mix(0.62, 1.0, smoothstep(0.0, 0.25, abs(vIn.z) > 5.0 ? 1.0 : 0.5 - abs(vIn.z) * 0.36));
    // Lamps in the wall every fourth floor, shining up and down the piers.
    float band = abs(mod(vP.y - ${(LEVEL - 2.2).toFixed(2)}, 16.0) - 8.0);
    float reach = 8.0 - band;
    c += vec3(1.0, 0.74, 0.46) * 0.95 * exp(-reach * 0.62) * smoothstep(-0.5, 0.3, reach) * (n.x > 0.5 ? 1.0 : 0.45) * step(vMat, 0.5);
    // The balcony's own lights, near by.
    vec3 near = vec3(uPorch.x, uPorch.y, clamp(vP.z, uPorch.z, uPorch.w)) - vP;
    float d2 = dot(near, near);
    c += vec3(1.0, 0.76, 0.50) * 0.85 * max(0.0, dot(n, near / sqrt(d2)) * 0.8 + 0.2) / (1.0 + d2 * 0.55);
    vec3 r = reflect(look, n);
    float fres = gloss + (1.0 - gloss) * edgeOn(look, n) * min(1.0, gloss * 3.0);
    vec3 mirror = uMirror > 0.5 ? min(textureLod(uAround, r, 4.0).rgb, vec3(0.8)) : skyAt(r);
    c = albedo * c * 1.9 + mirror * fres * (vMat > 0.5 && vMat < 1.5 ? vec3(1.0, 0.78, 0.55) : vec3(1.0));
    gl_FragColor = vec4(hazed(c, vP, vEye), 1.0);
    ${OUT}
  }`;

const glassFragment = /* glsl */ `
  ${COMMON}
  uniform samplerCube uAround; uniform float uMirror;
  varying vec3 vP; varying vec3 vN; varying vec3 vEye; varying vec3 vIn; flat varying float vMat; flat varying vec3 vCell; flat varying vec2 vWide;
  void main() {
    if (uScan < 9.0) discard;
    vec3 look = normalize(vP - vEye);
    vec3 d = vec3(look.z, look.y, max(0.015, -look.x));
    vec2 id = floor(vCell.zy * 3.7 + 0.5);
    float who = h21(id), floorOf = h21(vec2(id.y, 4.0));
    float lit = step(0.52, who * 0.62 + floorOf * 0.38);
    // The room: a box as wide as the bay, with what stands in it.
    vec3 size = vec3(vWide.x + 0.7, 3.35, 5.5 + 2.0 * who);
    vec3 q = vec3(vIn.z + size.x * 0.5, vIn.y - 0.42, 0.0);
    vec3 far3 = (mix(vec3(0.0), size, step(0.0, d)) - q) / (abs(d) + 1e-5) * sign(d);
    float k = min(min(far3.x, far3.y), far3.z);
    vec3 hit = q + d * k;
    float warm = h21(id + 9.0);
    vec3 tint = mix(vec3(1.0, 0.70, 0.42), vec3(1.0, 0.92, 0.80), warm);
    vec3 room;
    if (k == far3.y && d.y > 0.0) {
      // Ceiling: a line of light, or a few spots.
      float line = warm > 0.5 ? step(abs(hit.x - size.x * 0.5), 0.08) * step(0.6, hit.z) : step(length(fract(hit.xz / 1.3) - 0.5) * 1.3, 0.09);
      room = vec3(0.62) + line * 7.0;
    } else if (k == far3.y) {
      float boards = 0.85 + 0.15 * h21(vec2(floor(hit.x / 0.16), floor(hit.z / 1.4)));
      float rug = step(abs(hit.x - size.x * 0.5), 0.95) * step(abs(hit.z - 2.2), 1.1);
      room = mix(vec3(0.34, 0.22, 0.13) * boards, mix(vec3(0.45, 0.42, 0.38), vec3(0.22, 0.27, 0.34), who), rug);
    } else {
      vec2 w = k == far3.x ? hit.zy : hit.xy;
      vec3 paint = mix(vec3(0.72, 0.68, 0.61), vec3(0.50, 0.53, 0.52), h21(id + 2.0));
      room = paint * (0.55 + 0.45 * w.y / size.y);
      // A picture, a sofa's back or shelves against it.
      vec2 pic = abs(w - vec2(1.5 + who, 1.75)) - vec2(0.55, 0.38);
      if (max(pic.x, pic.y) < 0.0) room = max(pic.x, pic.y) > -0.04 ? vec3(0.05) : mix(vec3(0.55, 0.32, 0.22), vec3(0.20, 0.34, 0.45), noise(w * 4.0 + who * 30.0));
      if (w.y < 0.82 && abs(w.x - size.x * 0.5) < 1.1) room = mix(vec3(0.30, 0.28, 0.27), vec3(0.42, 0.33, 0.25), h21(id + 5.0)) * (0.6 + 0.4 * step(0.42, w.y));
      if (who > 0.8 && w.x > size.x - 1.3) room = mix(vec3(0.20, 0.13, 0.08), vec3(h21(floor(w * vec2(16.0, 2.6))), 0.35, 0.3) * 0.7, step(0.12, fract(w.y * 2.6)));
    }
    room *= tint * (1.35 - 0.6 * hit.z / size.z);
    // A lamp on the floor in the corner.
    vec3 bulb = vec3(size.x - 0.5, 1.55, size.z - 0.6);
    float close = length(cross(d, bulb - q)) / length(d);
    room += tint * (smoothstep(0.17, 0.13, close) * 2.2 + 0.06 / (0.05 + close * close));
    // Blinds part way down, or curtains drawn to the sides.
    float cloth = h21(id + 13.0);
    if (cloth > 0.55 && vIn.y > 3.62 - 2.6 * (cloth - 0.55)) room = tint * vec3(0.62, 0.58, 0.52) * (0.8 + 0.2 * step(0.18, fract(vIn.y * 14.0)));
    else if (cloth < 0.3 && abs(vIn.z) > vWide.x * 0.5 - 0.42) room = tint * vec3(0.55, 0.50, 0.44) * (0.65 + 0.35 * sin(vIn.z * 62.0));
    vec3 c = room * mix(0.012, 0.40 + 0.30 * warm, lit);
    // The glass over it: the city in it, each pane a hair out of true.
    vec3 n = normalize(vec3(1.0, (h21(id + 1.0) - 0.5) * 0.006 + (vIn.y - 2.2) * 0.0012, (h21(id + 6.0) - 0.5) * 0.008 + vIn.z * 0.002));
    vec3 r = reflect(look, n);
    float fres = 0.06 + 0.94 * edgeOn(look, n);
    vec3 mirror = uMirror > 0.5 ? min(textureLod(uAround, r, 0.3).rgb, vec3(1.0)) : skyAt(r);
    c = c * (1.0 - fres) + mirror * fres;
    gl_FragColor = vec4(hazed(c, vP, vEye), 1.0);
    ${OUT}
  }`;
const glassVertex = wallVertex.replace('varying vec3 vP;', 'flat varying vec3 vCell; flat varying vec2 vWide; varying vec3 vP;').replace('vP = iAt + p;', 'vCell = iAt; vWide = iSize; vP = iAt + p;');

/** front: x of its face; middle: z of its middle; hole: { z0, z1, top }, the office's opening. */
export function buildTower({ front, middle, hole, tools, lowPower }) {
  const { show, material, own, ahead } = tools;
  const stone = new THREE.TextureLoader().load('/textures/city/stone.jpg');
  stone.wrapS = stone.wrapT = THREE.RepeatWrapping;
  stone.colorSpace = THREE.SRGBColorSpace;
  stone.anisotropy = isHigh ? 16 : 8;
  own.push(stone);
  const uniforms = { uStone: { value: stone }, uFace: { value: front + 0.17 }, uPorch: { value: new THREE.Vector4(front + 0.62, hole.top - 0.35, hole.z0 + 0.7, hole.z1 - 0.7) } };

  // A box from corner to corner, without the face at its back.
  const box = (out, [x0, x1], [y0, y1], [z0, z1], what, faces = 'xyYzZ') => {
    const quad = (n, ...p) => [0, 1, 2, 0, 2, 3].forEach(i => (out.position.push(...p[i]), out.normal.push(...n), out.mat.push(what)));
    if (faces.includes('x')) quad([1, 0, 0], [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]);
    if (faces.includes('Y')) quad([0, 1, 0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]);
    if (faces.includes('y')) quad([0, -1, 0], [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
    if (faces.includes('z')) quad([0, 0, -1], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0]);
    if (faces.includes('Z')) quad([0, 0, 1], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);
  };
  const empty = () => ({ position: [], normal: [], mat: [] });
  const geometry = (out, instances) => {
    const g = instances ? new THREE.InstancedBufferGeometry() : new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(out.position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(out.normal, 3));
    g.setAttribute('aMat', new THREE.Float32BufferAttribute(out.mat, 1));
    if (instances) {
      g.setAttribute('iAt', new THREE.InstancedBufferAttribute(new Float32Array(instances.flatMap(i => i.at)), 3));
      g.setAttribute('iSize', new THREE.InstancedBufferAttribute(new Float32Array(instances.flatMap(i => [i.wide, 1])), 2));
      g.instanceCount = instances.length;
    }
    return g;
  };

  const TOP = LEVEL + STOREY * 11;
  const INNER = front - BACK - 0.012; // (nothing of it reaches further in: behind is the office)
  const FOOT = LEVEL - STOREY * 69;
  const third = (hole.z1 - hole.z0) / 3;
  const lines = [...Array.from({ length: 6 }, (_, i) => hole.z0 - (5 - i) * SIDE), hole.z0 + third, hole.z0 + 2 * third, ...Array.from({ length: 6 }, (_, i) => hole.z1 + i * SIDE)];

  // --- Piers: stepped back twice at the edges, from the street to the roof ---
  const piers = empty();
  const pier = (z, y0, y1, a = PIER / 2, b = PIER / 2) => {
    const caps = `${y0 > FOOT ? 'y' : ''}Y`;
    box(piers, [INNER, front], [y0, y1], [z - a, z + b], 0, `xzZ${caps}`);
    box(piers, [front, front + 0.09], [y0, y1], [z - a + 0.12, z + b - 0.12], 0, `xzZ${caps}`);
    box(piers, [front + 0.09, front + 0.17], [y0, y1], [z - a + 0.25, z + b - 0.25], 0, `xzZ${caps}`);
  };
  lines.forEach((z, i) => {
    const [inner, edge] = [i === 6 || i === 7, i === 5 || i === 8];
    if (!inner && !edge) return pier(z, FOOT, TOP);
    pier(z, FOOT, LEVEL);
    pier(z, hole.top + 0.18, TOP);
    // (Beside the balcony only the half that is outside it.)
    if (edge) i === 5 ? pier(z, LEVEL, hole.top + 0.18, PIER / 2 + 0.1, -0.07) : pier(z, LEVEL, hole.top + 0.18, -0.07, PIER / 2 + 0.1);
  });
  // The lamps on them, every fourth floor: a slim bronze case, lit at both ends.
  if (!lowPower) lines.forEach((z, i) => {
    for (let y = LEVEL - 2.2 - 16 * 6; y < TOP; y += 16) if (Math.abs(i - 6.5) > 2 || Math.abs(y - LEVEL) > 3) box(piers, [front + 0.17, front + 0.3], [y - 0.32, y + 0.32], [z - 0.09, z + 0.09], 2, 'xyYzZ');
  });
  // Bands of stone under and over the office, and a cornice at the top.
  const [zA, zB] = [lines[0] - PIER / 2, lines.at(-1) + PIER / 2];
  box(piers, [INNER, front + 0.05], [LEVEL - 0.42, LEVEL], [hole.z0, hole.z1], 0);
  box(piers, [INNER, front + 0.05], [hole.top, LEVEL + STOREY + 0.3], [hole.z0, hole.z1], 0);
  box(piers, [INNER, front + 0.35], [TOP, TOP + 0.5], [zA - 0.1, zB + 0.1], 0);
  box(piers, [INNER, front + 0.22], [TOP + 0.5, TOP + 1.7], [zA, zB], 0);
  // (Behind it all, so that nothing shows through at the corners.)
  box(piers, [front - 9, INNER], [FOOT, TOP], [zA, zA + 0.3], 0, 'zZ');
  box(piers, [front - 9, INNER], [FOOT, TOP], [zB - 0.3, zB], 0, 'zZ');
  show(new THREE.Mesh(geometry(piers), material(pierVertex, wallFragment, { side: THREE.DoubleSide }, uniforms)), 10);

  // --- One bay of one floor: y 0 is its slab, z across from -0.5 to 0.5 of the gap between piers ---
  const bay = empty();
  const b = -BACK; // (the glass's plane)
  box(bay, [b - 0.012, b + 0.2], [-0.36, 0.52], [-0.5, 0.5], 1, 'xyY');
  if (!lowPower) for (let i = 0; i < 9; i++) {
    const z = -0.5 + (i + 0.5) / 9;
    box(bay, [b + 0.2, b + 0.245], [-0.28, 0.42], [z - 0.014, z + 0.014], 1);
  }
  box(bay, [b + 0.2, b + 0.26], [-0.36, -0.29], [-0.5, 0.5], 1);
  box(bay, [b + 0.2, b + 0.26], [0.43, 0.5], [-0.5, 0.5], 1);
  // A stone sill with a drip under its edge.
  box(bay, [b - 0.012, b + 0.30], [0.52, 0.61], [-0.5, 0.5], 0);
  box(bay, [b + 0.24, b + 0.27], [0.505, 0.52], [-0.5, 0.5], 0);
  // Frames, a post in the middle, a rail across.
  [[-0.5, -0.474], [0.474, 0.5], [-0.0145, 0.0145]].forEach(([p, q]) => box(bay, [b - 0.012, b + 0.075], [0.61, 3.64], [p, q], 2));
  [[0.61, 0.68], [3.57, 3.64], [2.86, 2.91]].forEach(([p, q]) => box(bay, [b - 0.012, b + 0.065], [p, q], [-0.5, 0.5], 2));
  [-0.24, 0.24].forEach(z => box(bay, [b - 0.012, b + 0.03], [0.68, 0.71], [z - 0.21, z + 0.21], 2));
  const pane = empty();
  box(pane, [b - 0.012, b], [0.61, 3.64], [-0.5, 0.5], 3, 'x');
  const cells = [];
  for (let i = 1; i < lines.length; i++) {
    const [p, q] = [lines[i - 1] + PIER / 2, lines[i] - PIER / 2];
    for (let y = FOOT; y < TOP - 1; y += STOREY) {
      const office = Math.abs(y - LEVEL) < 0.1;
      if (office && i > 5 && i < 9) continue;
      cells.push({ at: [front, y, (p + q) / 2], wide: q - p });
    }
  }
  const [bays, panes] = [[bay, wallVertex, wallFragment], [pane, glassVertex, glassFragment]].map(([shape, vertex, fragment]) => {
    const g = geometry(shape, cells);
    if (ahead) weld(g);
    return show(new THREE.Mesh(g, material(vertex, fragment, { side: THREE.DoubleSide }, uniforms)), 10);
  });
  // (Seen from the balcony only.)
  if (ahead) [bays, panes].forEach(m => ahead.split(m, i => [front, cells[i].at[1] - 0.4, cells[i].at[1] + STOREY, cells[i].at[2], cells[i].wide / 2 + 0.5], { most: 12000, out: true }));
}
