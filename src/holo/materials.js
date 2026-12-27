import * as THREE from 'three';
import {
  DOT_FRAG,
  DOT_VERT,
  LINE_FRAG,
  MARK_FRAG,
  SCREEN_FRAG,
  SCREEN_VERT,
  SHELL_FRAG,
  SOLID_FRAG,
  SOLID_MARK_FRAG,
  SOLID_VERT,
  VERT
} from './shaders';

export const FLOOR = -0.5;
export const COLORS = { normal: '#7dd3fc', alert: '#f87171', angry: '#ff4d4d' };

/**
 * One set of holographic materials. All of them share the same uniform objects (colour, time,
 * reveal height, opacity), so one assignment animates a whole object.
 */
export function makeMaterials(mirror = false) {
  const shared = {
    uColor: { value: new THREE.Color(COLORS.normal) },
    uTime: { value: 0 },
    uReveal: { value: -10 },
    uOpacity: { value: 1 },
    uFloor: { value: FLOOR },
    uMirror: { value: mirror ? 1 : 0 },
    uPixel: { value: 700 } // projection scale in px, for point sizes (set by HoloScene)
  };
  const base = {
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: mirror ? THREE.DoubleSide : THREE.FrontSide
  };
  // Screens (code, labels, card text) keep their own opacity: they stay readable once the object
  // has turned solid and the rest of the hologram has faded to a sheen.
  const screenOpacity = { value: 1 };
  const all = [];
  const track = material => {
    all.push(material);
    return material;
  };

  // shell(base, fresnel, { side, color }): `color` gives the material its own fixed colour.
  const shell = (baseAlpha, fres, { side, color } = {}) =>
    track(
      new THREE.ShaderMaterial({
        ...base,
        ...(side ? { side } : {}),
        uniforms: {
          ...shared,
          ...(color ? { uColor: { value: new THREE.Color(color) } } : {}),
          uBase: { value: baseAlpha },
          uFres: { value: fres }
        },
        vertexShader: VERT,
        fragmentShader: SHELL_FRAG
      })
    );

  const screen = (texture, scroll = new THREE.Vector2()) =>
    track(
      new THREE.ShaderMaterial({
        ...base,
        side: THREE.DoubleSide,
        uniforms: { ...shared, uOpacity: screenOpacity, uMap: { value: texture }, uScroll: { value: scroll } },
        vertexShader: SCREEN_VERT,
        fragmentShader: SCREEN_FRAG
      })
    );

  // mark(texture, { luma, crop, layer }): a logo that keeps its own colours.
  const mark = (texture, { luma = false, crop = [0, 0, 1, 1], layer = 1 } = {}) =>
    track(
      new THREE.ShaderMaterial({
        ...base,
        side: THREE.DoubleSide,
        uniforms: {
          ...shared,
          uMap: { value: texture },
          uLuma: { value: luma ? 1 : 0 },
          uCrop: { value: new THREE.Vector4(...crop) },
          uLayer: { value: layer }
        },
        vertexShader: SCREEN_VERT,
        fragmentShader: MARK_FRAG
      })
    );

  return {
    shared,
    screenOpacity,
    shell,
    screen,
    mark,
    body: shell(0.05, 0.95),
    glow: shell(0.9, 0.2),
    solid: shell(0.35, 0.6),
    beam: shell(0.04, 0.5, { side: THREE.DoubleSide }),
    double: shell(0.05, 0.95, { side: THREE.DoubleSide }),
    line: track(
      new THREE.ShaderMaterial({
        ...base,
        uniforms: { ...shared, uBase: { value: 0.45 } },
        vertexShader: VERT,
        fragmentShader: LINE_FRAG
      })
    ),
    // Point particles (geometry needs aSize and aSeed attributes).
    dots: track(
      new THREE.ShaderMaterial({
        ...base,
        uniforms: shared,
        vertexShader: DOT_VERT,
        fragmentShader: DOT_FRAG
      })
    ),
    dispose: () => all.forEach(material => material.dispose())
  };
}

/** Adds a mesh (optionally outlined with glowing edges) to a parent. */
export const addMesh = (parent, geometry, material, position = [0, 0, 0], edges = null) => {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position);
  if (edges) mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 25), edges));
  parent.add(mesh);
  return mesh;
};

/** Floor projector: two rings and a light cone, used under the robot and every hologram. */
export const buildPad = (mats, coneHeight = 0.14) => {
  const pad = new THREE.Group();
  addMesh(pad, new THREE.RingGeometry(0.07, 0.105, 48), mats.glow, [0, 0.002, 0]).rotation.x = -Math.PI / 2;
  addMesh(pad, new THREE.RingGeometry(0.125, 0.13, 64), mats.glow, [0, 0.002, 0]).rotation.x = -Math.PI / 2;
  const cone = addMesh(
    pad,
    new THREE.CylinderGeometry(0.035, 0.11, coneHeight, 32, 1, true),
    mats.beam,
    [0, coneHeight / 2, 0]
  );
  return { pad, cone };
};

/**
 * Gives a hologram its solid, textured body: every surface mesh gets an opaque twin (same
 * geometry, as a child, so it follows every animation) that a second scan line reveals from the
 * floor up. `look` picks the colours: { base, accent, lamp, grain, shine, accentShine }.
 * Screens and lines are left alone; brand marks become opaque cut-outs in their own colours.
 */
export function solidify(group, mats, look = {}) {
  const shared = {
    uSolidReveal: { value: -10 },
    uGlow: { value: new THREE.Color(COLORS.normal) }
  };
  const lit = (color, { style = 0, grain = 90, noise = 0.2, shine = 0.4, metal = 0, map = null } = {}) =>
    new THREE.ShaderMaterial({
      uniforms: {
        ...shared,
        uBase: { value: new THREE.Color(color) },
        uStyle: { value: style },
        uGrain: { value: grain },
        uNoise: { value: noise },
        uShine: { value: shine },
        uMetal: { value: metal },
        uHasMap: { value: map ? 1 : 0 },
        uMap: { value: map }
      },
      // (a printed face sits exactly on its hologram screen: pull it forward in depth)
      polygonOffset: Boolean(map),
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
      vertexShader: SOLID_VERT,
      fragmentShader: SOLID_FRAG,
      side: THREE.DoubleSide
    });
  const surface = lit(look.base ?? '#3a4150', {
    grain: look.grain ?? 90,
    noise: look.noise ?? 0.2,
    shine: look.shine ?? 0.45,
    metal: look.metal ?? 0
  });
  const accent = lit(look.accent ?? '#8a94a6', {
    grain: (look.grain ?? 90) * 1.6,
    noise: look.noise ?? 0.2,
    shine: look.accentShine ?? 0.8,
    metal: look.accentMetal ?? (look.metal ?? 0) * 0.5
  });
  const lamp = lit(look.lamp ?? '#bfe9ff', { style: 1, grain: 200 });
  const owned = [surface, accent, lamp];

  const meshes = [];
  group.traverse(object => {
    if (object.isMesh) meshes.push(object);
  });
  meshes.forEach(mesh => {
    const m = mesh.material;
    let material = null;
    const role = mesh.userData.solid;
    if (role === 'print' && mesh.userData.solidMap) {
      material = lit('#ffffff', { map: mesh.userData.solidMap, shine: 0.35 });
      owned.push(material);
    } else if (role === 'accent') material = accent;
    else if (role === 'lamp') material = lamp;
    else if (m === mats.solid) material = accent;
    else if (m === mats.glow) material = lamp;
    else if (m === mats.beam || m.uniforms?.uScroll) material = null; // light cones, screens
    else if (m.uniforms?.uCrop) {
      material = new THREE.ShaderMaterial({
        uniforms: {
          ...shared,
          uMap: m.uniforms.uMap,
          uLuma: m.uniforms.uLuma,
          uCrop: m.uniforms.uCrop,
          uLayer: m.uniforms.uLayer
        },
        vertexShader: SCREEN_VERT,
        fragmentShader: SOLID_MARK_FRAG,
        side: THREE.DoubleSide
      });
      owned.push(material);
    } else if (m.fragmentShader === SHELL_FRAG) material = surface;
    if (!material) return;
    const twin = new THREE.Mesh(mesh.geometry, material);
    twin.renderOrder = -1;
    mesh.add(twin);
  });
  return { shared, surface, accent, lamp, dispose: () => owned.forEach(material => material.dispose()) };
}