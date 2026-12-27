import * as THREE from 'three';
import { COMMON, OUT } from './cityglsl';

// The Moon over the city, a few days short of full: its real face, photographed and measured by NASA's Lunar
// Reconnaissance Orbiter (CGI Moon Kit, NASA's Scientific Visualization Studio), lit from the west so that the
// craters along the line of dawn stand out. A fine enough picture for the telescope comes when it is asked for.
export const MOON = { yaw: 0.3, pitch: 0.335, radius: 0.0086, turn: 0.32 }; // (radians; yaw to the right of straight ahead)
const PLACES = [
  // name, latitude, longitude
  ['Cratera Tycho', -43.3, -11.4], ['Cratera Copérnico', 9.6, -20.1], ['Cratera Kepler', 8.1, -38], ['Cratera Aristarco', 23.7, -47.4],
  ['Cratera Platão', 51.6, -9.4], ['Cratera Clávio', -58.4, -14.4], ['Cratera Langrenus', -8.9, 61.1], ['Cratera Teófilo', -11.4, 26.4],
  ['Cratera Ptolomeu', -9.2, -1.8], ['Cratera Gassendi', -17.5, -39.9], ['Cratera Arquimedes', 29.7, -4], ['Montes Apeninos', 18.9, -3.7],
  ['Mar da Tranquilidade: aqui pousou a Apollo 11', 0.7, 23.5], ['Mar da Tranquilidade', 9, 33], ['Mar da Serenidade', 28, 17.5], ['Mar das Chuvas', 34, -17],
  ['Mar das Crises', 17, 59.1], ['Mar da Fecundidade', -7.8, 51.3], ['Mar do Néctar', -15.2, 34.6], ['Mar das Nuvens', -21.3, -16.6],
  ['Mar da Humidade', -24.4, -38.6], ['Mar do Frio', 56, 1.4], ['Oceano das Tormentas', 18, -57]
].map(([name, lat, lon]) => {
  const [a, o] = [(lat * Math.PI) / 180, (lon * Math.PI) / 180];
  return { name, x: Math.cos(a) * Math.sin(o), y: Math.sin(a) };
});

const REACH = 9; // (its glow reaches this many radii out)
const vertex = /* glsl */ `
  uniform vec3 uTo; uniform vec3 uRight; uniform vec3 uUp; uniform float uRadius;
  varying vec2 vQ;
  void main() {
    vQ = position.xy * ${REACH.toFixed(1)};
    vec3 d = uTo + (uRight * vQ.x + uUp * vQ.y) * uRadius;
    vec4 p = projectionMatrix * vec4(mat3(modelViewMatrix) * d * 100.0, 1.0);
    gl_Position = p.xyww; gl_Position.z *= 0.999998;
  }`;
const fragment = /* glsl */ `
  ${COMMON}
  uniform sampler2D uFace; uniform sampler2D uRelief; uniform float uFine; uniform float uEye; uniform vec2 uTurn; uniform vec3 uTo;
  varying vec2 vQ;
  void main() {
    if (uScan < 9.0) discard;
    float r = length(vQ), w = fwidth(r);
    // (Tilted, as it stands in the sky.)
    vec2 q = vec2(vQ.x * uTurn.x + vQ.y * uTurn.y, vQ.y * uTurn.x - vQ.x * uTurn.y);
    vec2 uv = q * 0.985 * 0.5 + 0.5;
    vec3 round = vec3(q, sqrt(max(0.0, 1.0 - dot(q, q))));
    vec3 face = texture2D(uFace, uv).rgb;
    vec3 n = mix(round, normalize(texture2D(uRelief, uv).xyz * 2.0 - 1.0), uFine);
    vec3 sun = normalize(vec3(0.86, 0.10, 0.50));
    float mu0 = dot(n, sun), mu = max(0.12, round.z);
    // (Dust, not paint: nearly as bright at its edge as in the middle; and night where the ball itself turns away.)
    float lit = max(0.0, mu0) / (max(0.0, mu0) + mu) * 1.75 * smoothstep(-0.035, 0.045, dot(round, sun));
    vec3 c = pow(face, vec3(1.25)) * 2.1 * lit * vec3(1.0, 0.965, 0.90);
    float disc = ramp(1.0 + w, 1.0 - w, r);
    vec3 dark = skyAt(uTo) + face * vec3(0.010, 0.013, 0.020); // (earthshine)
    vec3 glow = vec3(0.80, 0.86, 1.0) * uEye * (0.060 * exp(-(r - 1.0) * 1.1) + 0.022 * exp(-(r - 1.0) * 0.32)) * ramp(${REACH.toFixed(1)}, 4.0, r) * step(1.0, r);
    gl_FragColor = vec4((dark + c * mix(0.80, 1.35, uEye)) * disc + glow * (1.0 - disc), disc);
    ${OUT}
  }`;

export function buildMoon({ show, material, own }) {
  const [a, p] = [MOON.yaw, MOON.pitch];
  const to = new THREE.Vector3(Math.cos(p) * Math.cos(a), Math.sin(p), Math.cos(p) * Math.sin(a));
  const right = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a));
  const up = new THREE.Vector3().crossVectors(right, to);
  const load = (name, colour) => {
    const t = new THREE.TextureLoader().load(`/textures/moon/${name}.webp`);
    if (colour) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    own.push(t);
    return t;
  };
  const uniforms = {
    uTo: { value: to }, uRight: { value: right }, uUp: { value: up }, uRadius: { value: MOON.radius },
    uTurn: { value: new THREE.Vector2(Math.cos(MOON.turn), Math.sin(MOON.turn)) },
    uFace: { value: load('small', true) }, uRelief: { value: null }, uFine: { value: 0 }, uEye: { value: 1 }
  };
  const laid = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
  show(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material(vertex, fragment, laid, uniforms)), -4);
  let loading = null;
  return {
    at: MOON,
    // Seen through the telescope (field in radians) or with the naked eye (null).
    look(field) {
      uniforms.uEye.value = field ? Math.min(1, field / 0.35) : 1;
      if (field) this.load();
    },
    // Its large pictures.
    load() {
      if (loading) return loading;
      const loader = new THREE.TextureLoader();
      loading = Promise.all([loader.loadAsync('/textures/moon/colour.webp'), loader.loadAsync('/textures/moon/relief.webp')])
        .then(([face, relief]) => {
          face.colorSpace = THREE.SRGBColorSpace;
          face.anisotropy = relief.anisotropy = 8;
          own.push(face, relief);
          uniforms.uFace.value = face;
          uniforms.uRelief.value = relief;
          uniforms.uFine.value = 1;
        })
        .catch(error => console.warn('moon', error));
      return loading;
    },
    // What lies there on it, if it is there that one looks.
    place(yaw, pitch) {
      const [x, y] = [((yaw - a) * Math.cos(p)) / MOON.radius, (pitch - p) / MOON.radius];
      if (Math.hypot(x, y) > 1.6) return null;
      const [c, s] = [Math.cos(MOON.turn), Math.sin(MOON.turn)];
      const q = [x * c + y * s, y * c - x * s];
      const near = PLACES.map(l => ({ name: l.name, off: Math.hypot(l.x - q[0], l.y - q[1]) })).sort((m, n) => m.off - n.off)[0];
      return { name: near.off < 0.16 ? near.name : 'Lua', away: 384400000 };
    }
  };
}
