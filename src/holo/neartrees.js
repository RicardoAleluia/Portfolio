import * as THREE from 'three';
import { COMMON, EYE, G, OUT } from './cityglsl';

// The trees as the telescope shows them: grown bough by bough (tools: space colonisation; public/city/trees),
// with photographed plane bark and every leaf a leaf, each knowing how much of the sky and of the lamps
// reaches it through the others. They take the place of the plain ones (park.js) where one looks.
const FILES = [['street1', 'street2'], ['park1', 'park2']]; // (by kind: street, park)
const FULL = 16;
const PART = 64;

// How many numbers each point has, and whether they are read as parts of one.
const WOOD = { position: [3], aOut: [3], normal: [3], aUv: [2], aOpen: [2, true] };
const LEAVES = { position: [3], aOut: [3], normal: [4, true], aLeaf: [4], aOpen: [4, true] };
const geometry = (arrays, plan) => {
  const g = new THREE.BufferGeometry();
  Object.entries(plan).forEach(([name, [size, parts]]) => g.setAttribute(name, new THREE.BufferAttribute(arrays[name], size, !!parts)));
  g.setIndex(new THREE.BufferAttribute(arrays.index, 1));
  return g;
};
const unpackAll = files =>
  new Promise((done, fail) => {
    const worker = new Worker(new URL('./treework.js', import.meta.url), { type: 'module' });
    const trees = [];
    let left = files.length;
    worker.onerror = fail;
    worker.onmessage = ({ data: { id, tree } }) => {
      trees[id] = { wood: geometry(tree.wood, WOOD), leaves: geometry(tree.leaves, LEAVES), boughs: tree.boughs, count: tree.count };
      left -= 1;
      if (!left) {
        worker.terminate();
        done(trees);
      }
    };
    files.forEach((file, id) => worker.postMessage({ id, file }, [file]));
  });

const HEAD = /* glsl */ `
  attribute vec4 iAt;   // foot, and the crown's half width
  attribute vec4 iKind; // height, turn, tint, how much of the park's own light it gets
  attribute vec4 iLamp; // the nearest lamp, and its strength
  attribute vec3 aOut;
  varying vec3 vP; varying vec3 vN; varying vec3 vEye; varying vec2 vOpen; flat varying vec4 vTree; flat varying vec4 vLamp;
  vec3 turned(vec3 p) { float c = cos(iKind.y), s = sin(iKind.y); return vec3(p.x * c - p.z * s, p.y, p.x * s + p.z * c); }
  // A breath of wind: the boughs sway, the leaves tremble.
  vec3 blown(vec3 p, float high) { float t = uTime; return vec3(sin(t * 0.9 + p.x * 0.21 + p.z * 0.17), 0.0, cos(t * 0.73 + p.z * 0.23)) * 0.035 * high * high; }
`;
const FOOT = /* glsl */ `
    vTree = vec4(iKind.z, iKind.w, iAt.w, iKind.x); vLamp = iLamp;
    ${EYE}
    gl_Position = projectionMatrix * modelViewMatrix * vec4(vP + normalize(vEye - vP) * 2.5, 1.0);
`;
const woodVertex = /* glsl */ `
  uniform float uTime;
  ${HEAD}
  attribute vec2 aUv; attribute vec2 aOpen;
  varying vec2 vUv; varying float vUp; varying float vThick;
  void main() {
    vThick = length(aOut);
    // (The trunk is as thick as the tree is tall.)
    vP = iAt.xyz + turned(position * vec3(iAt.w, iKind.x, iAt.w)) + turned(aOut) * (iKind.x / (iKind.w > 0.6 ? 20.0 : 9.0));
    vP += blown(vP, position.y);
    vN = turned(normal); vUv = aUv; vOpen = aOpen; vUp = vP.y - iAt.y;
    ${FOOT}
  }`;
const leafVertex = /* glsl */ `
  uniform float uTime;
  ${HEAD}
  attribute vec4 aLeaf; attribute vec4 aOpen;
  uniform float uBig;
  varying vec2 vUv; varying float vWhich; flat varying float vChance;
  void main() {
    vP = iAt.xyz + turned(position * vec3(iAt.w, iKind.x, iAt.w));
    float own = aLeaf.w * 0.41;
    float shake = sin(uTime * (2.3 + 0.01 * aLeaf.w) + own) * 0.5 + sin(uTime * 0.6 + vP.x * 0.4) * 0.5;
    vec3 off = turned(aOut) * uBig;
    off.y += shake * 0.10 * length(off);
    vP += blown(vP, position.y) + off;
    vN = turned(normal);
    vUv = vec2(aLeaf.x / 254.0, aLeaf.y / 255.0); vWhich = aLeaf.z; vChance = aLeaf.w / 255.0; vOpen = aOpen.xy;
    ${FOOT}
  }`;
const LIGHT = /* glsl */ `
  varying vec3 vP; varying vec3 vN; varying vec3 vEye; varying vec2 vOpen; flat varying vec4 vTree; flat varying vec4 vLamp;
  const vec3 SKY = vec3(0.105, 0.112, 0.122);
  const vec3 LAMP = vec3(1.0, 0.80, 0.55);
`;
const woodFragment = /* glsl */ `
  ${COMMON}
  uniform sampler2D uBark; uniform sampler2D uBarkBumps;
  ${LIGHT}
  varying vec2 vUv; varying float vUp; varying float vThick;
  void main() {
    if (uScan < 9.0) discard;
    vec3 n = normalize(vN), look = normalize(vP - vEye);
    vec3 up = abs(n.y) > 0.8 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0), side = normalize(cross(up, n));
    vec3 bump = texture2D(uBarkBumps, vUv).xyz * 2.0 - 1.0;
    n = normalize(n + (side * bump.x + cross(n, side) * bump.y) * 0.9);
    vec3 bark = pow(texture2D(uBark, vUv).rgb, vec3(2.2));
    bark = mix(bark, vec3(dot(bark, vec3(0.3, 0.5, 0.2))) * vec3(1.06, 1.0, 0.92), 0.6);
    // A plane sheds its bark in plates: grey-brown over fresh cream and olive.
    float plates = noise(vUv * vec2(7.0, 5.0) + vTree.x * 40.0) * 0.65 + noise(vUv * vec2(19.0, 13.0)) * 0.35;
    float w = max(0.012, length(fwidth(vUv)) * 9.0);
    float fresh = ramp(0.54 - w, 0.54 + w, plates) * step(0.6, vTree.y) * ramp(1.2, 4.0, vUp);
    float relief = dot(bark, vec3(0.333));
    bark = mix(bark * 1.7, mix(vec3(0.36, 0.33, 0.23), vec3(0.25, 0.26, 0.17), noise(vUv * 9.0 + 3.0)) * (0.75 + 1.6 * relief), fresh * 0.85);
    // Damp and dirt at its foot.
    bark *= mix(0.55, 1.0, ramp(0.0, 0.7, vUp));
    vec3 to = vLamp.xyz - vP; float d2 = dot(to, to);
    vec3 l = to / sqrt(d2);
    float lit = max(0.0, dot(n, l)) * vLamp.w * 16.0 / (6.0 + d2);
    vec3 c = bark * (SKY * (0.25 + 0.75 * vOpen.x) * (0.75 + 0.35 * n.y) * 1.3 + LAMP * (0.10 + 0.14 * vOpen.y * (0.6 - 0.4 * n.y)) + LAMP * lit * (0.3 + 0.7 * vOpen.y) * 1.5);
    // (Twigs are darker than boughs.)
    c *= mix(0.4, 1.0, ramp(0.004, 0.09, vThick));
    gl_FragColor = vec4(hazed(c * 1.25, vP, vEye), 1.0);
    ${OUT}
  }`;
const leafFragment = /* glsl */ `
  ${COMMON}
  uniform sampler2D uBlade; uniform float uBig;
  ${LIGHT}
  varying vec2 vUv; varying float vWhich; flat varying float vChance;
  void main() {
    if (uScan < 9.0) discard;
    float k = floor(vWhich + 0.5);
    vec2 cell = vec2(mod(k, 3.0), floor(k / 3.0));
    vec2 at = clamp(vUv, 0.01, 0.99);
    vec4 leaf = textureGrad(uBlade, (cell + vec2(at.x, 1.0 - at.y)) / 3.0, dFdx(vUv) / 3.0, dFdy(vUv) / 3.0);
    float px = length(fwidth(vUv)) * 256.0;
    if (leaf.a * (1.0 + 0.10 * min(px, 10.0)) < 0.5) discard;
    vec3 green = pow(leaf.rgb, vec3(2.2));
    // From leaf to leaf: deeper, paler, a few turning.
    green *= mix(vec3(0.62, 0.72, 0.60), vec3(1.10, 1.05, 0.85), fract(vChance * 7.3)) * mix(vec3(0.86, 0.95, 0.95), vec3(1.08, 0.99, 0.80), vTree.x);
    green = mix(green, vec3(0.30, 0.22, 0.05) * (0.5 + leaf.g), step(0.965, vChance) * 0.8);
    green = mix(green, vec3(dot(green, vec3(0.3, 0.6, 0.1))), 0.22) * 0.72;
    vec3 look = normalize(vP - vEye), face = normalize(vN);
    // (The two halves of the blade stand at an angle.)
    face = normalize(face + 0.35 * (vUv.x - 0.5) * normalize(cross(face, vec3(0.31, 0.2, 0.93))));
    float front = -sign(dot(look, face));
    vec3 n = face * front;
    if (front * face.y < 0.0 && n.y < 0.0) green = mix(green, vec3(dot(green, vec3(0.333))) * vec3(1.05, 1.15, 0.95), 0.45); // (the pale underside)
    vec3 to = vLamp.xyz - vP; float d2 = dot(to, to);
    vec3 l = to / sqrt(d2);
    float key = vLamp.w * 16.0 / (6.0 + d2) * mix(vOpen.y, 1.0, 0.25);
    float nl = dot(n, l);
    vec3 light = SKY * (0.10 + 0.90 * vOpen.x * vOpen.x) * (0.55 + 0.45 * n.y) * 3.4;
    light += LAMP * vOpen.y * vOpen.y * (0.13 + 0.10 * (1.0 - n.y));
    light += LAMP * key * max(0.0, nl) * 1.15;
    vec3 c = green * light;
    // Light through the blade: yellower, and showing its veins.
    c += green * vec3(1.35, 1.25, 0.35) * LAMP * (key * max(0.0, -nl) * 0.9 + 0.05 * vOpen.y);
    // Its waxy sheen.
    vec3 h = normalize(l - look);
    c += LAMP * key * step(0.0, nl) * pow(max(0.0, dot(n, h)), 34.0) * 0.20;
    c += skyAt(reflect(look, n)) * (0.03 + 0.5 * edgeOn(look, n)) * vOpen.x;
    gl_FragColor = vec4(hazed(c * (1.2 + 0.25 * uBig), vP, vEye), 1.0);
    ${OUT}
  }`;

/** Trees near enough to be looked at: { load(), begin(), add(kind, at, look, lamp, full), end() }. */
export function buildNearTrees({ show, material, own, blade, warm, onReady }) {
  let loading = null;
  let sets = null;
  const load = async () => {
    const picture = (name, srgb) =>
      new THREE.TextureLoader().loadAsync(`/textures/city/${name}.webp`).then(t => {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.colorSpace = THREE.NoColorSpace; // (read as painted: the shader straightens it)
        t.anisotropy = 8;
        own.push(t);
        return t;
      });
    const [bark, bumps, ...files] = await Promise.all([picture('bark'), picture('bark-normal'), ...FILES.flat().map(n => fetch(`/city/trees/${n}.bin`).then(r => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${n}: ${r.status}`)))))]);
    const leaf = new THREE.Texture(blade);
    leaf.flipY = false;
    leaf.anisotropy = 8;
    leaf.needsUpdate = true;
    own.push(leaf);
    const woodLook = material(woodVertex, woodFragment, {}, { uBark: { value: bark }, uBarkBumps: { value: bumps } });
    const leafLook = [1, 1.7].map(big => material(leafVertex, leafFragment, { side: THREE.DoubleSide }, { uBlade: { value: leaf }, uBig: { value: big } }));
    const made = (await unpackAll(files)).map(({ wood, leaves, boughs, count }) => {
      // In full, and (further off) with fewer but larger leaves.
      return [FULL, PART].map((most, few) => {
        const stream = [0, 1, 2].map(() => new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(THREE.DynamicDrawUsage));
        const meshes = [wood, leaves].map((base, k) => {
          const g = new THREE.InstancedBufferGeometry();
          g.index = base.index;
          Object.entries(base.attributes).forEach(([n, a]) => g.setAttribute(n, a));
          ['iAt', 'iKind', 'iLamp'].forEach((n, i) => g.setAttribute(n, stream[i]));
          g.instanceCount = 0;
          if (few) g.setDrawRange(0, k ? Math.floor(count * 0.42) * 12 : boughs);
          const mesh = show(new THREE.Mesh(g, k ? leafLook[few] : woodLook), 10.55);
          mesh.layers.set(5);
          mesh.visible = false;
          return mesh;
        });
        return { stream, meshes, most, n: 0 };
      });
    });
    await warm(made.flat().flatMap(s => s.meshes));
    sets = made;
    onReady();
  };
  return {
    load: () => (loading ??= load().catch(error => console.warn(error))),
    ready: () => !!sets,
    begin: () => sets?.flat().forEach(s => (s.n = 0)),
    add(kind, at, look, lamp, full) {
      if (!sets) return false;
      const pair = sets[(kind === 0 ? 0 : 2) + (Math.floor(look[1] * 31) % 2)];
      const s = full && pair[0].n < FULL ? pair[0] : pair[1];
      if (s.n >= s.most) return false;
      [at, look, lamp].forEach((v, i) => s.stream[i].array.set(v, s.n * 4));
      s.n += 1;
      return true;
    },
    end: () =>
      sets?.flat().forEach(s => {
        s.stream.forEach(a => (a.needsUpdate = true));
        s.meshes.forEach(m => {
          m.geometry.instanceCount = s.n;
          m.visible = s.n > 0;
        });
      })
  };
}
