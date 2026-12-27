import * as THREE from 'three';

// The office comes in by two quick scans. The first is an upright sheet that goes from the
// door to the wall behind the desk, over floor, walls and ceiling at once; the second a level one that comes down from
// the ceiling through all that stands there. Both cut straight lines. Ahead of the first the grid room stays as it was
// (GridScan's canvas, under this one): behind the line of light the real surfaces come up through it. A thing is a
// bluish shape with a faint grid that turns softly into the real material. TAIL metres behind the front
// nothing of the scan is left: it is the finished room.
export const TAIL = 0.8;
export const scanUniforms = {
  uScan: { value: -10 }, // the front: how far it has gone (world units), down from uTop or on from uFrom
  uWay: { value: 0 }, // 0: the level sheet, coming down from uTop; 1: the upright one, going on from uFrom
  uFrom: { value: 0 }, // (world z: the wall with the door)
  uTop: { value: 0 }, // (world y: the ceiling)
  uLine: { value: -100 }, // where the second scan's sheet cuts what the first has finished (world y)
  uHolo: { value: new THREE.Color('#38b6ff') },
  uTime: { value: 0 }
};
// The floor, walls and ceiling have a front of their own; so does the city behind the glass (9…10: its lights come up).
export const shellUniforms = { ...scanUniforms, uScan: { value: 10 }, uWay: { value: 1 }, uLine: { value: -100 } };
export const cityUniforms = { uScan: { value: -10 } };

export const KEY = 'scan-in';
const tail = TAIL.toFixed(2);

const COMMON = /* glsl */ `
  varying vec3 vScanWorld;
  uniform float uScan; uniform float uWay; uniform float uFrom; uniform float uTop; uniform float uLine; uniform vec3 uHolo;
  // Lines every s metres, on whatever way the surface lies.
  float scanMesh(vec3 p, vec3 w, float s, float wide) {
    vec3 c = p / s, e = w / s;
    vec3 l = (1.0 - smoothstep(vec3(0.0), e * wide + 0.004, abs(fract(c - 0.5) - 0.5))) * step(vec3(1e-3), e) * (1.0 - smoothstep(0.22, 0.5, e));
    return max(l.x, max(l.y, l.z));
  }`;
// Cut away what is not there yet. (Derivatives first: they must be taken for every pixel.)
const CUT = /* glsl */ `
  vec3 scanP = vScanWorld * 2.8, scanW = fwidth(scanP);
  float scanAge = 2.8 * (uScan - (uWay > 0.5 ? uFrom - vScanWorld.z : uTop - vScanWorld.y));
  float scanStep = fwidth(scanAge);
  vec3 scanN = abs(normalize(cross(dFdx(scanP), dFdy(scanP)) + 1e-12));
  float scanFlat = uWay > 0.5 ? scanN.z : scanN.y; // (lying in the sheet itself: it would light up whole)
  if (scanAge < 0.0) discard;`;
const LINE = /* glsl */ `
  float scanLine(float d, float px) { float w = max(0.004, px * 1.1); return exp(-d * d / (w * w)) * 1.5 + exp(-abs(d) / 0.03) * 0.30 + exp(-abs(d) / 0.16) * 0.05; }`;
const SOLID = /* glsl */ `
  if (scanAge < ${tail}) {
    vec3 real = gl_FragColor.rgb;
    float grid = scanMesh(scanP, scanW, 0.14175, 1.2);
    float line = scanLine(scanAge, scanStep) * mix(1.0, 0.16, scanFlat * scanFlat);
    float m = smoothstep(0.0, ${tail}, scanAge), left = 1.0 - m;
    if (uWay > 0.5) {
      // The room: straight over the grid it takes the place of. (What is solid writes its colour unblended.)
      vec3 light = uHolo * left * (grid * 0.10 * left + line);
      #ifdef OPAQUE
        gl_FragColor = vec4(real * m + light, m);
      #else
        gl_FragColor = vec4(real, gl_FragColor.a * m);
      #endif
    } else {
      vec3 shape = uHolo * (0.03 + 0.45 * dot(real, vec3(0.30, 0.59, 0.11)));
      gl_FragColor = vec4(mix(shape, real, m) + uHolo * left * (grid * 0.22 * left + line), max(gl_FragColor.a, left * 0.3));
    }
  }
  {
    float cut = (uLine - vScanWorld.y) * 2.8;
    if (abs(cut) < 0.8) gl_FragColor.rgb += uHolo * scanLine(cut, fwidth(vScanWorld.y) * 2.8) * 0.75 * (1.0 - scanN.y);
  }`;
// What is only light (screens, signs, holograms) has no shape to show: it comes up softly.
const GLOW = /* glsl */ `
  gl_FragColor.rgb *= smoothstep(0.05, ${tail}, scanAge);`;
// A soft shadow lying on the floor is no thing either: it comes last, under what throws it.
const SHADE = /* glsl */ `
  if (scanAge < ${tail}) gl_FragColor.a *= smoothstep(0.0, ${tail}, scanAge);`;

/** (userData.shade on a material: it is only a shadow painted on the floor; userData.own: { key, compile }, a shader change of its own to keep.) */
export const patch = (material, uniforms = scanUniforms) => {
  const glow = material.blending === THREE.AdditiveBlending;
  material.onBeforeCompile = shader => {
    material.userData.own?.compile?.(shader);
    Object.assign(shader.uniforms, uniforms);
    // (Instances included: the screws and the hoses.)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vScanWorld;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        {
          vec4 scanAt = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            scanAt = instanceMatrix * scanAt;
          #endif
          vScanWorld = (modelMatrix * scanAt).xyz;
        }`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${COMMON}\n${LINE}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${CUT}`)
      .replace('#include <fog_fragment>', glow ? `${GLOW}\n#include <fog_fragment>` : '#include <fog_fragment>')
      .replace('#include <dithering_fragment>', glow ? '#include <dithering_fragment>' : `#include <dithering_fragment>\n${material.userData.shade ? SHADE : SOLID}`);
  };
  material.customProgramCacheKey = () => (glow ? `${KEY}-glow` : material.userData.shade ? `${KEY}-shade` : KEY) + (material.userData.own ? `-${material.userData.own.key}` : '');
  return material;
};

/** The city must not show where the room's own walls have not come yet: this hides it there, itself unseen (a box, 1 × 1 × 1). */
export function buildCurtain() {
  const curtain = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.ShaderMaterial({
      uniforms: shellUniforms,
      vertexShader: 'varying float vZ; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vZ = w.z; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: 'varying float vZ; uniform float uScan; uniform float uFrom; void main() { if (uScan > uFrom - vZ) discard; gl_FragColor = vec4(0.0); }',
      side: THREE.BackSide,
      colorWrite: false
    })
  );
  curtain.renderOrder = -1000;
  curtain.frustumCulled = false;
  curtain.visible = false;
  return curtain;
}

/** The same surfaces, following the first scan instead: wears copies of the materials until `end` is called. */
export function sweepOver(group) {
  const copies = new Map();
  const worn = [];
  group.traverse(o => {
    if (!o.isMesh || !o.material.customProgramCacheKey?.().startsWith(KEY)) return;
    if (!copies.has(o.material)) copies.set(o.material, patch(o.material.clone(), shellUniforms));
    worn.push([o, o.material, copies.get(o.material)]);
  });
  worn.forEach(([o, , copy]) => (o.material = copy));
  return {
    // (Some of the lamps' strengths are set as time goes by: the copies follow.)
    follow: () => copies.forEach((copy, m) => (copy.color?.copy(m.color), (copy.opacity = m.opacity))),
    end: () => {
      worn.forEach(([o, m]) => (o.material = m));
      copies.forEach(m => m.dispose());
    }
  };
}
