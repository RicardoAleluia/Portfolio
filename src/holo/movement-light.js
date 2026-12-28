import * as THREE from 'three';
import { isHigh } from '../lib/tier';

// How light falls on the skeleton clock (movement.js): what stands in front of what is worked out for each point, so its
// wheels, bridges and hands throw soft shadows on one another as they turn; and its metal is grained, round and round,
// the way a lathe leaves it. All in the frame of the dial: metres, x right, y up, z towards whoever looks.
const LAMP = new THREE.Vector3(-0.3, 0.62, 0.72).normalize();
const SECOND = new THREE.Vector3(0.75, 0.25, 0.61).normalize();
const n = x => Number(x).toFixed(5);
const v2 = ([x, y]) => `vec2(${n(x)}, ${n(y)})`;

const SHAPES = /* glsl */ `
  uniform vec3 uSpin;
  uniform vec2 uHands;
  float disk(vec2 p, float r, float w) { return smoothstep(r + w, r - w, length(p)); }
  float hoop(vec2 p, float R, float r, float w) {
    float d = length(p);
    return smoothstep(R + w, R - w, d) * smoothstep(r - w, r + w, d) * min(1.0, (R - r) / (1.6 * w));
  }
  float bar(vec2 p, vec2 a, vec2 b, float h, float w) {
    vec2 d = b - a;
    float k = clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0);
    return smoothstep(h + w, h - w, length(p - a - d * k)) * min(1.0, h / (0.8 * w));
  }
  float crossed(vec2 p, float R, float r, float turn, float w) {
    float far = length(p);
    float part = 6.2831853 / 5.0;
    float off = abs(mod(atan(p.y, p.x) - turn + part * 0.5, part) - part * 0.5);
    float spoke = far < R ? smoothstep(0.0008 + w, max(0.0, 0.0008 - w), sin(off) * far) * min(1.0, 0.0008 / (0.8 * w)) : 0.0;
    return max(max(hoop(p, R, r, w), disk(p, R * 0.2, w)), spoke);
  }
  vec2 way(float a) { return vec2(-sin(a), cos(a)); }`;

/** parts: { wheels: [{ at, R, r, z, spin }], disks: [{ at, r, z }], hoops: [{ at, R, r, z }], bars: [{ from, to, h, z }], hands: [{ long, h, z }] } */
const shadowOf = parts => {
  const each = (z, cover, strong = 0.92) => `gap = ${n(z)} - p.z; if (gap > 0.0005) { q = p.xy + slope * gap; w = 0.00025 + spread * gap; light *= 1.0 - ${n(strong)} * ${cover}; }`;
  return `
  float reach(vec3 p, vec2 slope, float spread) {
    float light = 1.0, gap, w; vec2 q;
    ${parts.wheels.map(o => each(o.z, `crossed(q - ${v2(o.at)}, ${n(o.R)}, ${n(o.r)}, uSpin.${'xyz'[o.spin]}, w)`)).join('\n    ')}
    ${parts.disks.map(o => each(o.z, `disk(q - ${v2(o.at)}, ${n(o.r)}, w)`)).join('\n    ')}
    ${parts.hoops.map(o => each(o.z, `hoop(q - ${v2(o.at)}, ${n(o.R)}, ${n(o.r)}, w)`)).join('\n    ')}
    ${parts.bars.map(o => each(o.z, `bar(q, ${v2(o.from)}, ${v2(o.to)}, ${n(o.h)}, w)`)).join('\n    ')}
    ${parts.hands.map((o, i) => each(o.z, `bar(q, way(uHands.${'xy'[i]}) * ${n(-o.long * 0.14)}, way(uHands.${'xy'[i]}) * ${n(o.long * 0.94)}, ${n(o.h)}, w)`)).join('\n    ')}
    return light;
  }
  float lit(vec3 p) { return reach(p, vec2(${n(LAMP.x / LAMP.z)}, ${n(LAMP.y / LAMP.z)}), 0.13); }
  float open(vec3 p) { return reach(p, vec2(0.0), 0.75); }`;
};

/**
 * uniforms + { on(material, finish), catcher(material, floor) }; `parts` may be filled in until the first picture is drawn.
 * The heaviest shaders of the room, for its smallest thing: the weaker machines go in without them, and `refine(warm)`
 * has them built and put on once the visitor is in (warm: draws nothing, resolves when the shaders of some meshes are ready).
 */
export function movementLight(parts, KEY) {
  const uniforms = { uClock: { value: new THREE.Matrix4() }, uSpin: { value: new THREE.Vector3() }, uHands: { value: new THREE.Vector2() } };
  const waiting = [];
  const chain = (material, key, change) => {
    if (isHigh) return alter(material, key, change);
    waiting.push([material, key, change]);
    return material;
  };
  const alter = (material, key, change) => {
    const before = material.onBeforeCompile;
    material.onBeforeCompile = (shader, renderer) => {
      before(shader, renderer);
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform mat4 uClock;\nvarying vec3 vFace;\nvarying vec3 vOwn;\nvarying vec3 vOwnWay;\nvarying vec3 vOut;')
        .replace('#include <project_vertex>', `#include <project_vertex>
          vFace = (uClock * modelMatrix * vec4(position, 1.0)).xyz;
          vOwn = position;
          vOwnWay = normal;
          vOut = (modelViewMatrix * vec4(position.xy, 0.0, 0.0)).xyz;`);
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vFace;
        varying vec3 vOwn;
        varying vec3 vOwnWay;
        varying vec3 vOut;
        ${SHAPES}
        ${shadowOf(parts)}
        float roll(float x) { return fract(sin(x * 127.1) * 43758.5453); }
        float grain(float x) { float i = floor(x), f = fract(x); return mix(roll(i), roll(i + 1.0), f * f * (3.0 - 2.0 * f)) - 0.5; }
        // (Lines finer than the picture can show fade out instead of glittering.)
        float lines(float r, float many) { return grain(r * many) * (1.0 - smoothstep(0.25, 0.9, fwidth(r) * many)); }`);
      change(shader);
    };
    material.customProgramCacheKey = () => `${KEY}-clock-${key}`;
    return material;
  };
  // World directions of the lamps: the clock faces the room's +x.
  const world = d => `(viewMatrix * vec4(${n(d.z)}, ${n(d.y)}, ${n(-d.x)}, 0.0)).xyz`;
  return {
    uniforms,
    async refine(root, warm) {
      const changes = waiting.splice(0);
      // (Built on stand-ins first: what is being looked at only changes once its new shader is there to be taken up.)
      const trials = [];
      changes.forEach(([material, key, change]) => {
        const like = material.clone();
        like.onBeforeCompile = material.onBeforeCompile;
        alter(like, key, change);
        root.traverse(o => {
          if (o.material !== material) return;
          const trial = new THREE.Mesh(o.geometry, like);
          trial.receiveShadow = o.receiveShadow;
          trials.push([trial, o]);
        });
      });
      await warm(trials.map(([trial]) => trial));
      changes.forEach(([material, key, change]) => (alter(material, key, change).needsUpdate = true));
      trials.forEach(([, o]) => (o.visible = true));
    },
    // finish: 'round' (turned on a lathe), 'waves' (broad stripes, as on a watch's bridges) or 'plain'.
    on: (material, finish) =>
      chain(material, finish, shader => {
        const metal = finish !== 'plain';
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
            float flatTo = smoothstep(0.75, 0.98, abs(vOwnWay.z));
            float far = length(vOwn.xy);
            vec3 outward = normalize(vOut + 1e-7);
            ${finish === 'round' ? 'normal = normalize(normal + outward * flatTo * (lines(far, 6500.0) * 0.16 + lines(far, 2300.0) * 0.12 + lines(far, 700.0) * 0.05));' : ''}
            ${finish === 'waves' ? 'float wave = fract((vOwn.x * 0.8 + vOwn.y * 0.6) / 0.0032); normal = normalize(normal + outward * flatTo * ((wave - 0.5) * 0.22 + lines(vOwn.x * 0.6 - vOwn.y * 0.8, 5200.0) * 0.08));' : ''}`)
          .replace('#include <aomap_fragment>', `#include <aomap_fragment>
            {
              float key = lit(vFace);
              float around = open(vFace);
              reflectedLight.directDiffuse *= key;
              reflectedLight.directSpecular *= key;
              reflectedLight.indirectDiffuse *= mix(0.3, 1.0, around) * mix(0.5, 1.0, key);
              reflectedLight.indirectSpecular *= mix(0.22, 1.0, around) * mix(0.5, 1.0, key);
              ${metal ? `
              // Turned metal spreads a lamp into two blades of light across the grooves.
              #ifdef USE_ENVMAP
              vec3 groove = normalize(cross(normal, outward));
              vec3 lamps[2];
              lamps[0] = ${world(LAMP)};
              lamps[1] = ${world(SECOND)};
              for (int i = 0; i < 2; i++) {
                vec3 h = normalize(lamps[i] + geometryViewDir);
                float along = dot(groove, h), facing = max(0.05, dot(normal, h));
                float blade = exp(-along * along / 0.012) * exp(-(1.0 - facing * facing) / (facing * facing) / 0.5);
                reflectedLight.directSpecular += diffuseColor.rgb * blade * flatTo * (i == 0 ? 0.85 * key : 0.4 * around) * envMapIntensity;
              }
              #endif` : ''}
            }`);
      }),
    // A sheet that shows nothing but the clock's shadow on what is behind it or under it.
    catcher: (material, strong) =>
      chain(material, `shade${strong}`, shader => {
        shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
          {
            vec3 p = vFace;
            float edge = min(min(vMapUv.x, 1.0 - vMapUv.x), min(vMapUv.y, 1.0 - vMapUv.y));
            float under = length(max(abs(vec2(p.x, p.z)) - vec2(0.118, 0.046), 0.0));
            float close = exp(-under / 0.011) * exp(-(p.y + ${n(parts.high)}) / 0.012);
            // (Lit from nearer the front here: the lamps in the shelf.)
            diffuseColor.a = max((1.0 - reach(p, vec2(-0.16, 0.24), 0.055)) * ${n(strong)}, close * 0.8) * smoothstep(0.0, 0.12, edge);
          }`);
      })
  };
}
