import * as THREE from 'three';
import { axle, bakeGroup, block, disc, glowParams, ringOf, turned } from './kit';
import { buildCard } from './card';
import { buildDial } from './dial';
import { scanUniforms } from './scan';

// Lusora's mark (the folded L, from its own artwork) as a hologram over a projector on a slim column.
// Clicked, it turns edge on and comes round as a card that says what Lusora is (card.js). A knob on the column makes it
// larger or smaller, or switches it off.
// Metres; the floor at the origin, facing +z.
const HIGH = 0.72;
const WIDE = (HIGH * 272) / 360;
const DEEP = 0.075;
const LAYERS = 26;
const FOOT = 0.88; // the projector's lens
const MIDDLE = 1.52;
const LOW = MIDDLE - HIGH / 2; // (its lower edge stays where it is, whatever its size)
const SIZES = [0, 0.7, 1, 1.3, 1.6]; // at each stop of the knob; the first is off

const laid = { blendDst: THREE.OneMinusSrcAlphaFactor };
const vertex = /* glsl */ `
  attribute float aLayer;
  varying vec2 vUv; varying float vLayer; varying vec3 vWorld; varying float vY;
  void main() {
    vUv = uv; vLayer = aLayer; vY = position.y;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;
const fragment = /* glsl */ `
  uniform sampler2D uMap; uniform float uTime; uniform float uScan; uniform float uTop; uniform float uLevel;
  varying vec2 vUv; varying float vLayer; varying vec3 vWorld; varying float vY;
  void main() {
    if (uTop - vWorld.y > uScan) discard;
    // (Now and then a line slips sideways, as projected things do.)
    float slip = step(0.985, fract(sin(floor(vY * 60.0) * 12.9 + floor(uTime * 9.0) * 78.2) * 43758.5)) * 0.012;
    vec2 at = vUv + vec2(slip, 0.0);
    vec4 t = texture2D(uMap, at);
    if (t.a < 0.02) discard;
    float e = 0.007;
    float inner = min(min(texture2D(uMap, at + vec2(e, 0.0)).a, texture2D(uMap, at - vec2(e, 0.0)).a), min(texture2D(uMap, at + vec2(0.0, e)).a, texture2D(uMap, at - vec2(0.0, e)).a));
    float edge = clamp((t.a - inner) * 1.4, 0.0, 1.0);
    float face = step(abs(vLayer) , 1.0) * step(0.99, abs(vLayer));
    float lines = 0.72 + 0.28 * sin(vY * 1150.0 - uTime * 5.0);
    float band = pow(fract(vY * 0.9 - uTime * 0.16), 18.0);
    // (Laid over what's behind, not only added to it: on a pale wall it keeps its own orange.)
    vec3 c = pow(t.rgb, vec3(1.25)) * (0.86 + 0.5 * band) + vec3(1.0, 0.42, 0.08) * edge * 0.55;
    float cover = t.a * (face * 0.74 + 0.045 + edge * 0.10) * (0.82 + 0.18 * lines);
    gl_FragColor = vec4(c * lines * cover * (0.97 + 0.03 * sin(uTime * 31.0)), cover) * uLevel * smoothstep(0.0, 0.32, uScan - uTop + vWorld.y);
    #include <colorspace_fragment>
  }`;
const beamFragment = /* glsl */ `
  uniform float uTime; uniform float uScan; uniform float uTop; uniform float uLevel;
  varying vec2 vUv; varying float vLayer; varying vec3 vWorld; varying float vY;
  void main() {
    if (uTop - vWorld.y > uScan) discard;
    float up = vUv.y;
    float ray = 0.6 + 0.4 * sin(vUv.x * 188.5 + sin(uTime * 0.7 + vUv.x * 25.0) * 2.0);
    gl_FragColor = vec4(vec3(1.0, 0.46, 0.14) * pow(1.0 - up, 1.9) * ray * 0.075 * uLevel * smoothstep(0.0, 0.32, uScan - uTop + vWorld.y), 0.0);
    #include <colorspace_fragment>
  }`;

export function buildMark(kit, item) {
  const { mats, own, tex, basic } = kit;
  const root = new THREE.Group();
  const still = new THREE.Group();
  root.add(still);
  const put = (geometry, material, x = 0, y = 0, z = 0, parent = still) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  // The column: a weighted foot, a square post with a groove down each face, the projector on top.
  const lit = basic({ color: '#ff8a2c', toneMapped: false });
  put(turned([[0, 0], [0.158, 0], [0.162, 0.004], [0.162, 0.014], [0.156, 0.02], [0.05, 0.026], [0, 0.026]], 72), mats.dark);
  put(block(0.072, 0.76, 0.072, 0.006), mats.black, 0, 0.4, 0);
  [0, 1, 2, 3].forEach(k => {
    const a = (k * Math.PI) / 2;
    const groove = put(block(0.008, 0.7, 0.004, 0.001), k % 2 ? mats.alu : lit, Math.sin(a) * 0.0355, 0.4, Math.cos(a) * 0.0355);
    groove.rotation.y = a;
  });
  put(turned([[0, 0], [0.05, 0], [0.07, 0.012], [0.128, 0.05], [0.15, 0.062], [0.153, 0.07], [0.153, 0.082], [0.148, 0.088], [0.126, 0.088], [0.12, 0.08], [0, 0.08]], 80), mats.shell, 0, 0.775, 0);
  put(ringOf(0.1545, 0.1515, 0.004, 0.0008, 80), lit, 0, 0.848, 0);
  put(disc(0.12, 0.004, 0.001, 64), mats.blackGlass, 0, 0.853, 0);
  put(ringOf(0.1, 0.0965, 0.002, 0.0005, 72), lit, 0, 0.8565, 0);
  put(ringOf(0.052, 0.034, 0.012, 0.003, 48), mats.alu, 0, 0.856, 0);
  const lens = basic({ color: '#ffd9ac', toneMapped: false });
  put(disc(0.033, 0.008, 0.003, 40), lens, 0, 0.857, 0);
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    put(disc(0.0042, 0.003, 0.0008, 6), mats.alu, Math.cos(a) * 0.138, 0.8625, Math.sin(a) * 0.138);
  }
  for (let k = 0; k < 28; k++) {
    const a = (k / 28) * Math.PI * 2;
    put(block(0.004, 0.02, 0.006, 0.001), mats.black, Math.cos(a) * 0.1, 0.8, Math.sin(a) * 0.1).rotation.y = -a;
  }
  put(axle(0.004, 0.05, 0.001, 14).rotateY(Math.PI / 2), mats.rubber, 0, 0.06, -0.06);
  // The arm that holds the knob out to the visitor.
  put(block(0.034, 0.02, 0.15, 0.004), mats.dark, 0, 0.7, 0.105);
  const rest = put(block(0.03, 0.075, 0.018, 0.004), mats.dark, 0, 0.725, 0.183);
  rest.rotation.x = 0.25;
  bakeGroup(still);
  const state = { stop: 2, size: SIZES[2], level: 1 };
  const dial = buildDial(kit, root, { colour: '#ff8a2c', stops: SIZES.length, at: state.stop });
  dial.group.position.set(0, 0.755, 0.2);
  dial.group.rotation.x = 0.72;

  // The mark, in thin slices: both faces drawn, a faint body between them.
  const map = tex(new THREE.TextureLoader().load('/lusora-mark.webp'));
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const uniforms = { uMap: { value: map }, uTime: scanUniforms.uTime, uScan: scanUniforms.uScan, uTop: scanUniforms.uTop, uLevel: { value: 1 } };
  const mark = new THREE.Group();
  mark.position.y = MIDDLE;
  root.add(mark);
  {
    const [p, uv, layer, index] = [[], [], [], []];
    for (let i = 0; i < LAYERS; i++) {
      const k = (i / (LAYERS - 1)) * 2 - 1;
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([x, y]) => (p.push((x * WIDE) / 2, (y * HIGH) / 2, (k * DEEP) / 2), uv.push((x + 1) / 2, (y + 1) / 2), layer.push(k)));
      index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('aLayer', new THREE.Float32BufferAttribute(layer, 1));
    g.setIndex(index);
    put(g, own(new THREE.ShaderMaterial({ ...glowParams, ...laid, side: THREE.DoubleSide, uniforms, vertexShader: vertex, fragmentShader: fragment })), 0, 0, 0, mark).renderOrder = 5;
  }
  const beam = new THREE.CylinderGeometry(0.33, 0.04, MIDDLE + HIGH / 2 - FOOT, 64, 1, true).translate(0, (MIDDLE + HIGH / 2 + FOOT) / 2, 0);
  beam.setAttribute('aLayer', new THREE.Float32BufferAttribute(new Float32Array(beam.attributes.position.count), 1));
  const cone = put(beam, own(new THREE.ShaderMaterial({ ...glowParams, ...laid, side: THREE.DoubleSide, uniforms, vertexShader: vertex, fragmentShader: beamFragment })), 0, 0, 0, root);
  cone.renderOrder = 4;
  const card = buildCard(
    kit,
    root,
    {
      ...item,
      kicker: 'Desenvolvido em Portugal',
      links: [
        { id: 'site', label: 'Site', value: item.link.replace(/^https?:\/\/(www\.)?|\/$/g, ''), href: item.link },
        { id: 'email', label: 'Email', value: item.email, href: `mailto:${item.email}` }
      ]
    },
    { look: 'amber', mark: map }
  );
  card.root.position.y = MIDDLE;
  const aim = put(new THREE.BoxGeometry(0.6, 1.9, 0.36), mats.black, 0, 0.95, 0, root);
  aim.visible = false;
  return {
    root,
    aim,
    card,
    dial,
    // Which stop the knob is at: 0 is off.
    get stop() {
      return state.stop;
    },
    // A step to one side or the other; past the last, back to off (round: a click, not the wheel).
    turn(by, round = false) {
      state.stop = round ? (state.stop + by + SIZES.length) % SIZES.length : Math.min(SIZES.length - 1, Math.max(0, state.stop + by));
    },
    update(time, dt, aimed) {
      const sway = Math.sin(time * 0.45) * 0.62;
      card.update(dt);
      dial.update(dt, state.stop, aimed);
      // (Switched off it sinks back into the lens; its light goes a little after it.)
      const soft = 1 - Math.exp(-dt * 6);
      state.size += (SIZES[state.stop] - state.size) * soft;
      state.level += ((state.stop ? 1 : 0) - state.level) * (1 - Math.exp(-dt * (state.stop ? 7 : 4)));
      uniforms.uLevel.value = state.level;
      lit.color.set('#ff8a2c').multiplyScalar(0.12 + 0.88 * state.level);
      lens.color.set('#ffd9ac').multiplyScalar(0.05 + 0.95 * state.level);
      const shown = state.level > 0.01;
      const size = Math.max(0.001, state.size);
      mark.scale.setScalar(size);
      cone.visible = shown;
      const tall = (LOW + HIGH * size - FOOT) / (MIDDLE + HIGH / 2 - FOOT);
      cone.scale.set(size, tall, size);
      cone.position.y = FOOT * (1 - tall);
      mark.visible = shown && !card.up;
      mark.rotation.y = sway + (Math.PI / 2 - sway) * card.gone;
      mark.position.y = LOW + (HIGH / 2) * size + Math.sin(time * 0.9) * 0.008;
    }
  };
}
