import * as THREE from 'three';
import { COMMON, EYE, OUT } from './cityglsl';

// Across the avenue, at our own height, somebody is still in their office, leaning on a table by the window: one
// picture, rendered from exactly where the telescope stands (Blender: the room, the light, every stitch), set
// behind that one pane. Metres; the pane looks towards +z.
export const PANE = { x: 55.48, y: -0.985, z: -201.62, w: 1.379, h: 3.108 };

const vertex = /* glsl */ `
  varying vec3 vP; varying vec3 vEye; varying vec2 vUv;
  void main() {
    vP = position; vUv = uv;
    ${EYE}
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;
const fragment = /* glsl */ `
  ${COMMON}
  uniform sampler2D uRoom; uniform samplerCube uAround; uniform float uMirror;
  varying vec3 vP; varying vec3 vEye; varying vec2 vUv;
  void main() {
    if (uScan < 9.0) discard;
    vec3 look = normalize(vP - vEye);
    // (She breathes: the picture gives way by a millimetre or two round her shoulders.)
    vec2 at = vUv;
    float chest = exp(-dot((vUv - vec2(0.52, 0.16)) * vec2(3.2, 9.0), (vUv - vec2(0.52, 0.16)) * vec2(3.2, 9.0)));
    at.y -= 0.0007 * chest * sin(uTime * 1.35);
    vec3 c = texture2D(uRoom, at).rgb * 0.92;
    // The glass in front: a little of the city in it, and the frame's shadow at its edges.
    vec3 r = reflect(look, normalize(vec3(0.004 * sin(vP.y * 1.7), 0.003 * sin(vP.x * 2.3), 1.0)));
    c += (uMirror > 0.5 ? min(textureLod(uAround, r, 0.5).rgb, vec3(1.0)) : skyAt(r)) * 0.06;
    vec2 edge = min(vUv, 1.0 - vUv) * vec2(${PANE.w}, ${PANE.h});
    c *= mix(0.25, 1.0, smoothstep(0.0, 0.05, min(edge.x, edge.y)));
    gl_FragColor = vec4(hazed(c, vP, vEye), 1.0);
    ${OUT}
  }`;

export function buildNeighbour({ show, material, own, warm }) {
  let loading = null;
  return {
    // (Fetched when somebody first goes to the telescope: to the naked eye it is one lit window among many.)
    load() {
      return (loading ??= new THREE.TextureLoader().loadAsync('/textures/city/window.webp').then(t => {
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 8;
        own.push(t);
        const { x, y, z, w, h } = PANE;
        const mesh = show(new THREE.Mesh(new THREE.PlaneGeometry(w, h).translate(x, y + h / 2, z), material(vertex, fragment, {}, { uRoom: { value: t } })), 10.2);
        mesh.visible = false;
        return warm([mesh]).then(() => (mesh.visible = true));
      }).catch(error => console.warn(error)));
    }
  };
}
