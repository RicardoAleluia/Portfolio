import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { skinDetail } from './skin';

// The visitor's right hand. The mesh is "Hand - Realistic" from Blender Studio's Human Base Meshes
// (CC0, by Dan Ulrich), rigged by tools/build-hand.py; skin, nails, creases, veins and sleeve are made
// here. The mesh's axes, metres: fingers to -z, palm to +y, thumb to +x, wrist at the origin.
const FINGERS = ['index', 'middle', 'ring', 'little', 'thumb'];
const PALM = new THREE.Vector3(0, 1, 0);
// Which way the back of the last joint (its nail) faces.
const NAIL_UP = { index: [0.1, -1, 0], middle: [0, -1, 0], ring: [-0.05, -1, 0], little: [-0.22, -1, 0], thumb: [0.93, -0.3, 0] };
// (The thumb bends across the palm, not straight towards it.)
const BACK = { thumb: [0.72, -0.72, -0.1] };
// Nails, millimetres: half their width, their length, and from their root to the bone's tip.
const NAIL = { index: [5.6, 12, 11.4], middle: [6, 12.6, 12], ring: [5.7, 12, 11.4], little: [4.6, 9.6, 9.2], thumb: [7, 14.5, 13.6] };

const skinMaterial = () => {
  const m = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(0.46, 0.455, 0.45), vertexColors: true, roughness: 0.52, specularIntensity: 0.75, envMapIntensity: 0.8 });
  const detail = { value: skinDetail() };
  m.userData.detail = detail.value;
  m.onBeforeCompile = shader => {
    shader.uniforms.uSkinDetail = detail;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aJoint; attribute vec3 aNail; attribute float aOpen; varying float vOpen;\nvarying vec3 vAt; varying vec3 vFacing; varying vec4 vJoint; varying vec3 vNail;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position * 1000.0; vFacing = normal; vJoint = aJoint; vNail = aNail; vOpen = aOpen;');
    // Light goes a little way round into flesh, the red of it farthest.
    const lights = THREE.ShaderChunk.lights_physical_pars_fragment.replace(
      'vec3 irradiance = dotNL * directLight.color;',
      `vec3 skinWrap = vec3(0.34, 0.13, 0.07) * (1.0 - skinNail);
      vec3 irradiance = clamp((dot(geometryNormal, directLight.direction) + skinWrap) / (1.0 + skinWrap), 0.0, 1.0) * directLight.color;`
    );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        varying vec3 vAt; varying vec3 vFacing; varying vec4 vJoint; varying vec3 vNail; varying float vOpen;
        uniform sampler2D uSkinDetail;
        float skinNail = 0.0;
        float line(float d, float wide) { d /= wide; return exp(-d * d); }
        // Creases across a finger at a joint, d mm along it and x mm across: on the back a loose fan of
        // wrinkles, no two alike and none all the way across; inside, two deep lines.
        float folds(float d, float x, float back, float reach, float seed) {
          float fan = 0.0;
          for (int i = -2; i <= 2; i++) {
            float k = float(i);
            vec2 n = texture2D(uSkinDetail, vec2(x * 0.035 + k * 0.37 + seed, k * 0.23 + seed)).rg;
            float bow = k * 1.55 + sign(k) * x * x * 0.020 + (n.g - 0.55) * 4.0;
            fan += line(d - bow, 0.34 + 0.3 * n.r) * clamp((n.r - 0.25) * 1.7 + (i == 0 ? 0.4 : 0.0), 0.0, 1.0);
          }
          fan *= exp(-d * d / (reach * reach)) * smoothstep(9.0, 5.5, abs(x));
          float inside = line(d - 0.9 + 0.02 * x * x, 0.42) + 0.6 * line(d + 1.3, 0.38);
          return mix(inside * 0.8, fan, back);
        }
        // Everything that isn't flat: x the height, y the creases, z the veins, w the skin round the nail.
        vec4 relief(vec3 at, vec4 j, vec3 nail, vec3 w, float back, out vec2 fine, out vec2 mid, out vec2 wide, out float onNail) {
          vec3 p = at / 6.5; fine = texture2D(uSkinDetail, p.zy).rg * w.x + texture2D(uSkinDetail, p.xz).rg * w.y + texture2D(uSkinDetail, p.xy).rg * w.z;
          p = at / 19.0; mid = texture2D(uSkinDetail, p.zy).rg * w.x + texture2D(uSkinDetail, p.xz).rg * w.y + texture2D(uSkinDetail, p.xy).rg * w.z;
          p = at / 61.0; wide = texture2D(uSkinDetail, p.zy).rg * w.x + texture2D(uSkinDetail, p.xz).rg * w.y + texture2D(uSkinDetail, p.xy).rg * w.z;
          float wobble = (mid.g - 0.55) * 2.0 + (wide.g - 0.55) * 3.0;
          float fold = folds(j.x, j.w, back, 4.6, 0.13) + 0.6 * folds(j.y, j.w, back, 3.0, 0.61);
          // The heel of the hand and the wrist: the lines there.
          float wrist = 0.5 * (line(at.z - 1.0 - 0.004 * at.x * at.x + wobble * 0.6, 0.55) + 0.7 * line(at.z - 8.0 - 0.003 * at.x * at.x + wobble * 0.6, 0.5)) * (1.0 - back);
          float thenar = 0.7 * line(length(vec2((at.x - 47.0) * 0.86, at.z + 37.0)) - 45.0 + wobble, 0.8) * (1.0 - back) * smoothstep(30.0, 8.0, at.x) * smoothstep(-92.0, -80.0, at.z) * smoothstep(-6.0, -20.0, at.z);
          float crease = clamp(fold + wrist + thenar, 0.0, 1.3);
          // Veins under the skin of the back, running to the knuckles.
          float run = at.x + 5.0 * sin(at.z * 0.055) + 3.0 * sin(at.z * 0.13 + 1.7);
          float vein = (line(run + 14.0 + at.z * 0.10, 2.1) + line(run - 9.0 - at.z * 0.12, 1.9) + 0.8 * line(run + 1.0 + 6.0 * sin(at.z * 0.04), 1.8)) * back * smoothstep(-94.0, -72.0, at.z) * smoothstep(60.0, 5.0, at.z);
          // The nail: a plate with its own edge.
          float nu = nail.x, nv = nail.y, on = step(0.0, nail.z);
          float px = max(fwidth(vNail.x), 1e-4), py = max(fwidth(vNail.y), 1e-4);
          float rootAt = 0.22 * (1.0 - sqrt(max(0.0, 1.0 - nu * nu * 0.96)));
          float endAt = 1.0 - 0.16 * nu * nu;
          onNail = smoothstep(1.0 + px, 1.0 - px, abs(nu)) * smoothstep(rootAt - py, rootAt + py, nv) * smoothstep(endAt + py, endAt - py, nv) * on;
          float rim = on * smoothstep(1.32, 1.02, abs(nu)) * smoothstep(rootAt - 0.13, rootAt - 0.02, nv) * smoothstep(1.02, 0.9, nv) * (1.0 - onNail);
          float h = fine.r * 0.55 + mid.r * 0.8 - crease * 2.0 * (1.0 - 0.6 * onNail) + vein * 2.0;
          return vec4(mix(h + rim * 2.4, 1.0 + 0.02 * sin(nu * 34.0), onNail), crease, vein, rim);
        }`
      )
      .replace('#include <lights_physical_pars_fragment>', lights)
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        vec3 skinW = pow(abs(normalize(vFacing)), vec3(4.0));
        skinW /= skinW.x + skinW.y + skinW.z;
        float back = smoothstep(-0.25, 0.45, vJoint.z); // the back of the hand, not the palm
        vec2 fine, mid, wide, f2, m2, w2;
        float n2;
        vec4 skin = relief(vAt, vJoint, vNail, skinW, back, fine, mid, wide, skinNail);
        float hx = relief(vAt + dFdx(vAt), vJoint + dFdx(vJoint), vNail + dFdx(vNail), skinW, back, f2, m2, w2, n2).x - skin.x;
        float hy = relief(vAt + dFdy(vAt), vJoint + dFdy(vJoint), vNail + dFdy(vNail), skinW, back, f2, m2, w2, n2).x - skin.x;
        float crease = skin.y, vein = skin.z, rim = skin.w, nu = vNail.x, nv = vNail.y;
        vec3 tint = diffuseColor.rgb;
        tint *= 1.0 + (fine.r - 0.62) * 0.22 + (mid.r - 0.62) * 0.26;
        tint *= mix(vec3(1.04, 1.06, 1.03), vec3(1.06, 0.83, 0.79), clamp(0.5 + (wide.g - 0.55) * 4.5 + (mid.g - 0.55) * 1.6, 0.0, 1.0));
        tint *= mix(vec3(1.0), vec3(0.80, 0.62, 0.55), clamp(crease, 0.0, 1.0) * mix(0.6, 0.45, back));
        tint *= mix(vec3(1.0), vec3(0.86, 0.93, 0.96), clamp(vein, 0.0, 1.0) * 0.6);
        tint *= mix(vec3(1.0), vec3(0.98, 0.78, 0.72), rim);
        vec3 plate = mix(vec3(0.47, 0.235, 0.18), vec3(0.52, 0.31, 0.25), smoothstep(0.30, 0.20, nv + 0.35 * nu * nu));
        plate = mix(plate, vec3(0.60, 0.50, 0.41), smoothstep(0.915, 0.94, nv + 0.10 * nu * nu));
        plate *= 1.0 - 0.35 * smoothstep(0.86, 1.0, abs(nu));
        diffuseColor.rgb = mix(tint, plate, skinNail);`
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(clamp(roughnessFactor + (0.62 - fine.r) * 0.5 + (0.62 - mid.r) * 0.35 + 0.06 * back, 0.3, 0.9), 0.24, skinNail);\nroughnessFactor = mix(0.95, roughnessFactor, smoothstep(0.02, 0.4, dot(normalize(vNormal), normalize(vViewPosition))));')
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `#include <normal_fragment_maps>
        {
          float seen = (1.0 - smoothstep(0.25, 1.1, max(length(dFdx(vAt)), length(dFdy(vAt))))) * smoothstep(0.18, 0.5, dot(normal, normalize(vViewPosition)));
          vec2 slope = vec2(hx, hy) * SKIN_RELIEF * seen;
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
          vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
          float det = dot(sx, r1) * faceDirection;
          normal = normalize(abs(det) * normal - sign(det) * (slope.x * r1 + slope.y * r2));
        }`
      )
      // (No glare from edges seen side-on: there it is only the picture's own grid that glitters.)
      .replace('#include <opaque_fragment>', 'outgoingLight -= totalSpecular * (1.0 - smoothstep(0.05, 0.45, dot(normalize(vNormal), normalize(vViewPosition))));\noutgoingLight *= pow(vec3(clamp(vOpen, 0.0, 1.0)), vec3(0.88, 1.1, 1.16));\n#include <opaque_fragment>')
      .replace('SKIN_RELIEF', (0.00016 / 2.8).toFixed(8));
  };
  m.customProgramCacheKey = () => 'real-hand-4';
  return m;
};

// A ribbed cuff and the sleeve beyond it, on the forearm (z from the wrist, metres; oval like the arm).
const sleeveGeometry = () => {
  const [rings, around] = [96, 160];
  const position = [];
  const index = [];
  const [from, to] = [0.05, 0.46];
  for (let i = 0; i <= rings; i++) {
    const t = i / rings;
    const z = i < 2 ? from + 0.0012 * i : from + (to - from) * t ** 1.35;
    const s = (z - from) / (to - from);
    const cuff = 1 - THREE.MathUtils.smoothstep(z, from + 0.052, from + 0.062);
    const grown = THREE.MathUtils.smoothstep(z, from + 0.05, from + 0.075);
    for (let j = 0; j <= around; j++) {
      const a = (j / around) * Math.PI * 2;
      const rib = cuff * 0.0007 * Math.cos(a * 40);
      const fold = grown * (0.0032 * Math.sin(z * 95 + 1.6 * Math.sin(a + 0.6)) * Math.exp(-s * 2.2) + 0.0016 * Math.sin(z * 210 + 2.4 * Math.sin(a * 2)) * Math.exp(-s * 3));
      const r = (i === 0 ? -0.0016 : 0) + 0.0022 + rib + fold + grown * (0.0055 + 0.012 * s);
      position.push(Math.cos(a) * (0.0315 + r) + 0.002, Math.sin(a) * (0.0245 + r) - 0.004 - (z - 0.03) * 0.09, z);
    }
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < around; j++) {
    const a = i * (around + 1) + j;
    index.push(a, a + 1, a + around + 1, a + 1, a + around + 2, a + around + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
};
// Jersey: rows of tiny loops, seen only close to.
// Given a shoulder (uShoulder, in the sleeve's axes), it bends at the elbow and goes on as far as that.
const sleeveMaterial = shoulder => {
  const m = new THREE.MeshStandardMaterial({ color: '#1b1e26', roughness: 0.92, side: THREE.DoubleSide });
  m.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
      varying vec3 vKnit;
      uniform vec4 uShoulder;
      const float ELBOW = 0.27, BEND = 0.055, END = 0.46;
      vec3 middle(float z) { return vec3(0.002, -0.004 - (z - 0.03) * 0.09, z); }
      // Where the ring at z goes, and which way it then faces.
      void bendArm(float z, out vec3 at, out vec3 along) {
        vec3 a = middle(ELBOW - BEND), e = middle(ELBOW), rest = normalize(e - a), b = normalize(uShoulder.xyz - e);
        float s = z - (ELBOW - BEND), l = length(e - a);
        if (s < 2.0 * BEND) {
          float u = s / (2.0 * BEND);
          at = mix(mix(a, e, u), mix(e, e + b * l, u), u);
          along = normalize(mix(rest, b, u));
        } else {
          at = e + b * mix(l, max(l, length(uShoulder.xyz - e)), (s - 2.0 * BEND) / (END - ELBOW - BEND));
          along = b;
        }
      }
      vec3 turnTo(vec3 v, vec3 to) { // (the turn that takes +z to it)
        vec3 c = vec3(-to.y, to.x, 0.0);
        return v + cross(c, v) + cross(c, cross(c, v)) / (1.0 + max(-0.95, to.z));
      }`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
      vec3 armAt = middle(position.z), armTo = vec3(0.0, 0.0, 1.0);
      bool armBent = uShoulder.w > 0.5 && position.z > ELBOW - BEND;
      if (armBent) { bendArm(position.z, armAt, armTo); objectNormal = turnTo(objectNormal, armTo); }`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vKnit = position;
      if (armBent) transformed = armAt + turnTo(position - middle(position.z), armTo);`);
    shader.uniforms.uShoulder = shoulder;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vKnit;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec2 knit = vec2(atan(vKnit.y + 0.006, vKnit.x) * 36.0, vKnit.z * 1150.0);
        float loop = 0.5 + 0.5 * cos((fract(knit.x) - 0.5) * 6.2832) * cos((knit.y + abs(fract(knit.x) - 0.5) * 2.0) * 6.2832);
        float knitSeen = 1.0 - smoothstep(0.15, 0.6, max(fwidth(knit.x), fwidth(knit.y)));
        diffuseColor.rgb *= mix(1.0, 0.62 + 0.76 * loop, knitSeen);`
      );
  };
  m.customProgramCacheKey = () => 'jersey-2';
  return m;
};

let mesh = null;
const load = () => (mesh ??= new GLTFLoader().loadAsync('/hand/right.glb').then(g => g.scene));

/**
 * The hand, once its mesh has come. `pose`: for every finger { bend: [knuckle, middle, last], spread },
 * for the thumb { bend, spread, twist } (radians). Returns { group, curl(fingers, thumb), reach(point) }.
 */
export async function buildRealHand(pose) {
  const scene = await load();
  const own = [];
  const keep = o => (own.push(o), o);
  const group = new THREE.Group();
  let source = null;
  scene.traverse(o => o.isSkinnedMesh && (source = o));
  scene.updateMatrixWorld(true);
  const geometry = keep(source.geometry.clone());
  const names = source.skeleton.bones.map(b => b.name);
  const rest = Object.fromEntries(source.skeleton.bones.map((b, i) => [b.name, new THREE.Matrix4().copy(source.skeleton.boneInverses[i]).invert()]));
  const at = name => new THREE.Vector3().setFromMatrixPosition(rest[name]);
  const along = name => new THREE.Vector3().setFromMatrixColumn(rest[name], 1).normalize();

  // Where each vertex is on its finger, for the creases, the nail and the colouring.
  const { position, normal, skinIndex, skinWeight } = geometry.attributes;
  const chains = Object.fromEntries(
    FINGERS.map(f => {
      const joints = [0, 1, 2].map(i => at(f + i));
      const dirs = [0, 1, 2].map(i => along(f + i));
      const away = new THREE.Vector3(...(BACK[f] ?? [0, -1, 0]));
      const back = i => away.clone().addScaledVector(dirs[i], -away.dot(dirs[i])).normalize();
      const up = new THREE.Vector3(...NAIL_UP[f]);
      up.addScaledVector(dirs[2], -up.dot(dirs[2])).normalize();
      return [f, { joints, dirs, backs: [0, 1, 2].map(back), up, side: new THREE.Vector3().crossVectors(dirs[2], up), long: new THREE.Vector3().setFromMatrixPosition(rest[f + 2]) }];
    })
  );
  const TIP = { index: 26, middle: 28, ring: 28.7, little: 25.2, thumb: 29 };
  const joint = new Float32Array(position.count * 4);
  const nail = new Float32Array(position.count * 3);
  const colour = new Float32Array(position.count * 3);
  const [v, n, d, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Color()];
  const [back, palm, flush, arm] = ['#ab7a62', '#c08e7c', '#ad5847', '#b08670'].map(s => new THREE.Color(s));
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i);
    n.fromBufferAttribute(normal, i);
    let [best, most] = ['palm', -1];
    for (let k = 0; k < 4; k++) {
      const w = skinWeight.getComponent(i, k);
      if (w > most) [best, most] = [names[skinIndex.getComponent(i, k)], w];
    }
    const f = FINGERS.find(name => best.startsWith(name));
    let [toMiddle, toLast, dorsal] = [-60, -60, -n.y];
    let red = 0;
    let across = 0;
    let [u, l, h] = [9, 9, -1];
    if (f) {
      const { joints, dirs, backs, up, side } = chains[f];
      const seg = +best.at(-1);
      dorsal = n.dot(backs[seg]);
      if (f !== 'thumb' || seg > 0) {
        // (On the bend of a joint, along the mean of its two bones.)
        [1, 2].forEach(j => {
          const axis = d.copy(dirs[j]).add(dirs[j - 1]).normalize();
          const mm = v.clone().sub(joints[j]).dot(axis) * 1000;
          j === 1 ? (toMiddle = mm) : (toLast = mm);
        });
      }
      across = v.clone().sub(joints[Math.min(seg, 2)]).dot(d.crossVectors(dirs[seg], backs[seg])) * 1000;
      const past = v.clone().sub(joints[2]);
      const [half, size, root] = NAIL[f];
      if (seg === 2) {
        const mm = past.dot(dirs[2]) * 1000;
        u = (past.dot(side) * 1000) / half;
        l = (mm - (TIP[f] - root)) / size;
        h = n.dot(up) + 0.35;
        red += 0.55 * THREE.MathUtils.smoothstep(mm, 8, 22) * (0.4 + 0.6 * (1 - THREE.MathUtils.clamp(dorsal, 0, 1)));
      }
      red += 0.55 * Math.max(0, dorsal) * (Math.exp(-((toMiddle / 7) ** 2)) + 0.6 * Math.exp(-((toLast / 5) ** 2)));
    }
    FINGERS.slice(0, 4).forEach(name => (red += 0.5 * Math.max(0, -n.y) * Math.exp(-((v.distanceTo(chains[name].joints[0]) / 0.0135) ** 2))));
    joint.set([toMiddle, toLast, dorsal, across], i * 4);
    nail.set([u, l, h], i * 3);
    c.copy(palm).lerp(back, THREE.MathUtils.smoothstep(dorsal, -0.4, 0.45));
    c.lerp(arm, THREE.MathUtils.smoothstep(v.z, 0, 0.05) * 0.8).lerp(flush, Math.min(0.62, red * 0.6));
    c.toArray(colour, i * 3);
  }
  geometry.setAttribute('aJoint', new THREE.BufferAttribute(joint, 4));
  geometry.setAttribute('aNail', new THREE.BufferAttribute(nail, 3));
  geometry.setAttribute('aOpen', new THREE.BufferAttribute(new Float32Array(position.count).fill(1), 1));
  geometry.setAttribute('color', new THREE.BufferAttribute(colour, 3));

  // Our own bones, in the mesh's axes.
  const bones = {};
  const build = (bone, parent) => {
    const b = new THREE.Bone();
    b.name = bone.name;
    b.position.copy(bone.position);
    b.quaternion.copy(bone.quaternion);
    bones[bone.name] = b;
    parent.add(b);
    bone.children.filter(o => o.isBone).forEach(o => build(o, b));
  };
  build(scene.getObjectByName('palm'), group);
  group.updateMatrixWorld(true);
  const skin = keep(skinMaterial());
  own.push(skin.userData.detail);
  const body = new THREE.SkinnedMesh(geometry, skin);
  body.frustumCulled = false;
  group.add(body);
  body.bind(new THREE.Skeleton(names.map(name => bones[name]), source.skeleton.boneInverses.map(m => m.clone())), new THREE.Matrix4());

  const turned = Object.fromEntries(Object.entries(rest).map(([k, m]) => [k, new THREE.Quaternion().setFromRotationMatrix(m)]));
  const still = Object.fromEntries(Object.entries(bones).map(([k, b]) => [k, b.quaternion.clone()]));
  // An axis of the mesh as a bone sees it.
  const local = (name, axis) => axis.clone().applyQuaternion(turned[name].clone().invert()).normalize();
  const axes = Object.fromEntries(
    FINGERS.flatMap(f =>
      [0, 1, 2].map(i => {
        const { dirs, backs } = chains[f];
        const flex = new THREE.Vector3().crossVectors(dirs[i], backs[i].clone().negate()).normalize();
        return [f + i, { flex: local(f + i, flex), spread: local(f + i, f === 'thumb' ? PALM : backs[i]), twist: local(f + i, dirs[i]) }];
      })
    )
  );
  const wrist = at('forearm');
  const [q, r] = [new THREE.Quaternion(), new THREE.Quaternion()];
  const SHARE = [0.5, 0.8, 0.5];
  const curl = (fingers = 0, thumb = fingers) => {
    FINGERS.forEach(f => {
      const { bend, spread = 0, twist = 0 } = pose[f];
      const more = f === 'thumb' ? thumb : fingers;
      bend.forEach((angle, i) => {
        const { flex, spread: out, twist: round } = axes[f + i];
        q.copy(still[f + i]);
        if (i === 0) q.multiply(r.setFromAxisAngle(out, spread)).multiply(r.setFromAxisAngle(round, twist));
        bones[f + i].quaternion.copy(q.multiply(r.setFromAxisAngle(flex, angle + more * SHARE[i])));
      });
    });
  };
  curl();

  // How open each spot is to the light, in the pose it holds: shut in between the fingers, the palm and
  // what is held (`held(point)`: how far a point is from it, in the group's axes).
  const RADIUS = { index: [9, 8, 7], middle: [9, 8, 7], ring: [8.6, 7.6, 6.8], little: [7.8, 6.8, 6], thumb: [10, 9, 8] };
  const shade = held => {
    group.updateMatrixWorld(true);
    const inverse = group.matrixWorld.clone().invert();
    const place = b => new THREE.Vector3().setFromMatrixPosition(bones[b].matrixWorld).applyMatrix4(inverse);
    const rods = FINGERS.flatMap(f =>
      [0, 1, 2].map(i => {
        const a = place(f + i);
        const b = i < 2 ? place(f + (i + 1)) : new THREE.Vector3(0, TIP[f] / 1000 - 0.006, 0).applyMatrix4(bones[f + i].matrixWorld).applyMatrix4(inverse);
        return { a, ab: b.sub(a), r: RADIUS[f][i] / 1000 };
      })
    );
    FINGERS.slice(0, 4).forEach(f => rods.push({ a: wrist.clone(), ab: place(f + 0).sub(wrist), r: 0.0125 }));
    rods.forEach(rod => (rod.l = rod.ab.lengthSq()));
    const near = p => {
      let least = held(p);
      for (const { a, ab, r: thick, l } of rods) {
        const t = Math.min(1, Math.max(0, ((p.x - a.x) * ab.x + (p.y - a.y) * ab.y + (p.z - a.z) * ab.z) / l));
        least = Math.min(least, Math.hypot(p.x - a.x - ab.x * t, p.y - a.y - ab.y * t, p.z - a.z - ab.z * t) - thick);
      }
      return least;
    };
    const [p, q2, m] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const open = geometry.attributes.aOpen;
    const step = new THREE.Vector3();
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i);
      q2.copy(p).addScaledVector(step.fromBufferAttribute(normal, i), 0.001);
      body.applyBoneTransform(i, p);
      body.applyBoneTransform(i, q2);
      m.subVectors(q2, p).normalize();
      let shut = 0;
      [0.004, 0.009, 0.018, 0.03].forEach((h, k) => (shut += Math.max(0, h - Math.max(-0.002, near(step.copy(p).addScaledVector(m, h)))) / h * [0.2, 0.32, 0.3, 0.22][k]));
      open.setX(i, 1 - 0.86 * Math.min(1, shut));
    }
    open.needsUpdate = true;
  };

  const shoulderAt = { value: new THREE.Vector4() };
  const sleeve = new THREE.Mesh(keep(sleeveGeometry()), keep(sleeveMaterial(shoulderAt)));
  sleeve.frustumCulled = false;
  sleeve.quaternion.copy(turned.forearm).invert();
  sleeve.position.copy(at('forearm').negate().applyQuaternion(sleeve.quaternion));
  bones.forearm.add(sleeve);

  // The forearm turned at the wrist towards the elbow (a point in the group's axes), as far as a wrist goes.
  const [REST, dir, turn, none] = [along('forearm'), new THREE.Vector3(), new THREE.Quaternion(), new THREE.Quaternion()];
  const MOST = 0.75;
  // shoulder: where the arm comes from (likewise); without one it ends some way past the elbow, straight.
  const [seen, undo] = [new THREE.Vector3(), new THREE.Matrix4()];
  const reach = (elbow, shoulder) => {
    dir.copy(elbow).sub(wrist).normalize();
    turn.setFromUnitVectors(REST, dir);
    const angle = 2 * Math.acos(Math.min(1, Math.abs(turn.w)));
    if (angle > MOST) turn.slerp(none, 1 - MOST / angle);
    bones.forearm.quaternion.copy(turned.palm).invert().multiply(turn).multiply(turned.forearm);
    if (!shoulder) return;
    sleeve.updateWorldMatrix(true, false);
    seen.copy(shoulder).applyMatrix4(group.matrixWorld).applyMatrix4(undo.copy(sleeve.matrixWorld).invert());
    shoulderAt.value.set(seen.x, seen.y, seen.z, 1);
  };
  return { group, curl, reach, shade, bones, dispose: () => own.forEach(o => o.dispose()) };
}
