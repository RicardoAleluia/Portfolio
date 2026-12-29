'use client';

import { useEffect, useRef, useState } from 'react';
import { ceilingLift, handover, LANDINGS, openness, UNFOLD_TIME } from './lib/unfold';
import './GridScan.css';
import { mouseHeld, takeMouse } from './lib/mouse';
import { isHigh, TOUCH } from './lib/tier';
import { focusDistance } from './holo/pcView';
import { roomObstacles } from './holo/obstacles';
import { lensFor, roomLights } from './holo/roomLights';
import { BALCONY, ROOM_FRONT, ROOM_HALF } from './layout';

const MAX_PINGS = 4;
const PING_LIFE = 2.4;
const INTRO_SECONDS = 2.2;
// Once the room is real it gets a front wall a little behind the start position, so the visitor
// can turn around (first-person look) without seeing an endless corridor.
// Walking, the eye is at a standing person's height: 1.65 m in a 2.8 m room (floor at -0.5).
const WALK_EYE_Y = 1.65 / 2.8 - 0.5;
// Crouching (Shift held): down on one's heels, to look into the low drawers.
const CROUCH_EYE_Y = 0.88 / 2.8 - 0.5;
// Seated in the gaming chair: eye at 1.2 m, a little behind the seat's centre.
const SEAT_EYE_Y = 1.2 / 2.8 - 0.5;
const SEAT_OFFSET = 0.035;
const LOOK_SPEED = 0.0022;
const GAZE = { x: 2.3, y: 1.2 }; // radians a second, with the stick of a touch screen all the way
const EYE_DISTANCE = 1.25;
const FACE_API_URL = 'https://cdn.jsdelivr.net/npm/face-api.js@0.22.2/dist/face-api.min.js';
const MODELS_URL = 'https://cdn.jsdelivr.net/gh/justadudewhohacks/face-api.js@0.22.2/weights';
const STYLES = { solid: 0, dashed: 1, dotted: 2 };

const VERTEX = `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const ROOM = `#version 300 es
precision highp float;
precision highp int;
uniform float uAspect;
uniform float uPixel;
uniform vec3 uEye;
uniform float uDepth;
uniform vec3 uCell;
uniform float uThick;
uniform float uDot;
uniform int uStyle;
uniform vec3 uLineColor;
uniform vec3 uScanColor;
uniform vec3 uCoreColor;
uniform float uFade;
uniform float uScanZ;
uniform float uScanDir;
uniform float uScanAlpha;
uniform float uScanWidth;
uniform float uTrail;
uniform float uReveal;
uniform float uPoints;
uniform float uReflect;
uniform float uHaze;
uniform float uShade;
uniform float uLight;
uniform vec4 uPing[4];
uniform float uPingAlpha[4];
uniform vec4 uHover;
uniform float uTime;
uniform float uCamZ;
uniform float uFadeDepth;
uniform float uWarp;
uniform vec4 uGone; // walls handed over to HoloScene: left, right, ceiling, back (1 = gone)
uniform float uLift;
uniform vec2 uPan; // floor offset (x, z): dragging the view around out in space
uniform vec2 uOnAxis; // first person: the window is centred on the eye (eye.x, eye.y), so the view looks straight ahead
uniform float uWalkX; // sideways step when walking around the room (WASD)
uniform vec2 uLook; // first-person look: yaw (turn right +), pitch (look up +)
uniform float uFront; // front wall (behind the start position) once the room is real; far away before
in vec2 vUv;
layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outGlow;

struct Light {
  float grid;
  float fade;
  float core;
  float trail;
  float spill;
  float ping;
  float wake;
  float reveal;
};

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

vec2 hash2(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.103, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.xx + q.yz) * q.zy);
}

float lines(float across, float along, float period, float dash, float fa, float fb) {
  float u = across / period;
  float du = fa / period;
  float d = abs(fract(u + 0.5) - 0.5) / max(du, 1e-5);
  float dense = smoothstep(0.1, 0.4, du);
  if (uStyle == 2) {
    float c = along / dash * 5.0;
    float dc = fb / dash * 5.0;
    float e = abs(fract(c + 0.5) - 0.5) / max(dc, 1e-5);
    float cov = clamp(uThick + 1.0 - length(vec2(d, e)), 0.0, 1.0);
    float mean = min(1.0, 3.1416 * (uThick + 0.5) * (uThick + 0.5) * du * dc);
    return mix(cov, mean, max(dense, smoothstep(0.1, 0.4, dc)));
  }
  float cov = clamp(uThick + 0.5 - d, 0.0, 1.0);
  float mean = min(1.0, 2.0 * uThick * du);
  if (uStyle == 1) {
    float c = along / dash * 4.0;
    float dc = fb / dash * 4.0;
    float e = abs(fract(c + 0.5) - 0.5);
    float m = clamp((0.25 - e) / max(dc, 1e-5) + 0.5, 0.0, 1.0);
    cov *= mix(m, 0.5, smoothstep(0.1, 0.4, dc));
    mean *= 0.5;
  }
  return mix(cov, mean, dense);
}

float depthFade(float z) {
  float n = clamp((z - uCamZ) / uFadeDepth, 0.0, 1.0);
  return mix(1.0, (exp(-3.0 * n) - 0.0497871) / 0.9502129, uFade);
}

vec3 project(vec3 eye, vec3 o, int face, float plane) {
  vec3 d = o - eye;
  float t = face == 0 ? (plane - o.x) / d.x : (face == 1 ? (plane - o.y) / d.y : (plane - o.z) / d.z);
  return o + d * t;
}

// Nearest wall of the room. Walls that have fallen (uGone) are skipped, and the floor then
// carries on past them: an endless floor under open space. face = -1 means the ray hits nothing.
void trace(vec3 o, vec3 d, out int face, out float plane, out vec3 h) {
  const float EPS = 1e-4;
  float halfW = 0.5 * uAspect;
  bool openL = uGone.x > 0.999;
  bool openR = uGone.y > 0.999;
  bool openTop = uGone.z > 0.999;
  bool openBack = uGone.w > 0.999;
  float t = 1e9;
  face = -1;
  plane = 0.0;
  if (abs(d.y) > 1e-6) {
    float sy = d.y > 0.0 ? 0.5 : -0.5;
    float ty = (sy - o.y) / d.y;
    vec3 q = o + d * ty;
    bool isFloor = d.y < 0.0;
    bool inX = abs(q.x) <= halfW + EPS || (isFloor && (q.x < 0.0 ? openL : openR));
    bool inZ = (q.z <= uDepth + EPS || (isFloor && openBack)) && q.z >= uFront - EPS;
    if ((isFloor || !openTop) && ty > 0.0 && inX && inZ) {
      t = ty;
      face = 1;
      plane = sy;
    }
  }
  if (abs(d.x) > 1e-6 && !(d.x > 0.0 ? openR : openL)) {
    float sx = d.x > 0.0 ? halfW : -halfW;
    float tx = (sx - o.x) / d.x;
    vec3 q = o + d * tx;
    if (tx > 0.0 && tx < t && abs(q.y) <= 0.5 + EPS && q.z <= uDepth + EPS && q.z >= uFront - EPS) {
      t = tx;
      face = 0;
      plane = sx;
    }
  }
  if (d.z > 1e-6 && !openBack) {
    float tz = (uDepth - o.z) / d.z;
    vec3 q = o + d * tz;
    if (tz > 0.0 && tz < t && abs(q.x) <= halfW + EPS && abs(q.y) <= 0.5 + EPS) {
      t = tz;
      face = 2;
      plane = uDepth;
    }
  }
  if (d.z < -1e-6 && uFront > -1e3) {
    float tz = (uFront - o.z) / d.z;
    vec3 q = o + d * tz;
    if (tz > 0.0 && tz < t && abs(q.x) <= halfW + EPS && abs(q.y) <= 0.5 + EPS) {
      t = tz;
      face = 2;
      plane = uFront;
    }
  }
  h = o + d * min(t, 1e4);
}

// How much of a face is still drawn by this shader (fades while HoloScene's panel takes over).
float keepFace(int face, float plane) {
  if (face == 0) return 1.0 - (plane < 0.0 ? uGone.x : uGone.y);
  if (face == 1) return plane < 0.0 ? 1.0 : 1.0 - uGone.z;
  if (face == 2) return 1.0 - uGone.w;
  return 0.0;
}

// Portal warp: stretches the corridor along z, relative to the camera.
float warpZ(float z) {
  return uCamZ + (z - uCamZ) / (1.0 + uWarp * 5.0);
}

vec2 faceUv(vec3 h, int face) {
  float z = warpZ(h.z);
  if (face == 0) return vec2(z, h.y + 0.5);
  // The floor slides under the camera when the view is dragged (the room itself stays around it).
  if (face == 1) return vec2(h.x + 0.5 * uAspect + uPan.x, z + uPan.y);
  return vec2(h.x + 0.5 * uAspect, h.y + 0.5);
}

Light illuminate(vec3 h, int face, vec2 uv, vec2 foot, float blur) {
  Light l;
  vec2 cell = face == 0 ? uCell.zy : (face == 1 ? uCell.xz : uCell.xy);
  vec2 f = foot * blur;
  float minor = max(lines(uv.x, uv.y, cell.x, cell.y, f.x, f.y), lines(uv.y, uv.x, cell.y, cell.x, f.y, f.x));
  float major = max(
    lines(uv.x, uv.y, cell.x * 4.0, cell.y, f.x, f.y),
    lines(uv.y, uv.x, cell.y * 4.0, cell.x, f.y, f.x)
  );
  l.grid = max(minor * 0.75, major) / blur;
  float z = h.z;
  l.fade = depthFade(z);
  l.reveal = smoothstep(uReveal, uReveal - 0.2, z);
  float zFoot = face == 0 ? f.x : (face == 1 ? f.y : 0.0);
  float width = max(uScanWidth, zFoot * 1.1);
  float dz = z - uScanZ;
  l.core = exp(-dz * dz / (width * width)) * (face == 2 ? 0.45 : 1.0) * uScanAlpha;
  float behind = -dz * uScanDir;
  l.trail = exp(-max(behind, 0.0) / uTrail) * smoothstep(-width, width * 0.5, behind) * uScanAlpha;
  l.spill = exp(-dz * dz / 0.05) * uScanAlpha;
  l.ping = 0.0;
  l.wake = 0.0;
  for (int i = 0; i < 4; i++) {
    float alpha = uPingAlpha[i];
    if (alpha <= 0.0) continue;
    float dist = length(h - uPing[i].xyz) - uPing[i].w;
    l.ping += exp(-dist * dist / 0.0012) * alpha;
    l.wake += exp(min(dist, 0.0) / 0.22) * smoothstep(0.03, -0.03, dist) * alpha;
  }
  return l;
}

void over(inout vec4 acc, vec3 color, float alpha) {
  alpha = clamp(alpha, 0.0, 1.0);
  acc = vec4(color * alpha, alpha) + acc * (1.0 - alpha);
}

void paint(inout vec4 color, inout float energy, Light l, float gain, float lift, float hover) {
  float base = l.grid * l.fade * l.reveal * lift;
  float far = l.fade * l.reveal * gain;
  float lit = l.grid * (l.core * 1.2 + l.trail * 0.75 + l.ping * 1.4 + l.wake * 0.5 + hover * 0.5) * far;
  float sheen = (l.core * 0.14 + l.spill * 0.05 + l.trail * 0.03 + l.ping * 0.2 + l.wake * 0.04) * far;
  float laser = (l.core + l.ping * 0.35) * far;
  over(color, uLineColor, base);
  over(color, uScanColor, sheen);
  over(color, uScanColor, lit);
  over(color, uCoreColor, laser * 0.9);
  energy += laser * 0.9 + lit * 0.5;
}

vec3 rotLook(vec3 v) {
  float cp = cos(uLook.y), sp = sin(uLook.y);
  v = vec3(v.x, v.y * cp + v.z * sp, -v.y * sp + v.z * cp);
  float cy = cos(uLook.x), sy = sin(uLook.x);
  return vec3(v.x * cy + v.z * sy, v.y, -v.x * sy + v.z * cy);
}

void main() {
  vec3 p = vec3((vUv.x - 0.5) * uAspect + uWalkX + uOnAxis.x, vUv.y - 0.5 + uLift + uOnAxis.y, uCamZ);
  // First-person look: turn the ray (and the window it passes through) around the eye.
  vec3 d = rotLook(p - uEye);
  p = uEye + d;
  int face;
  float plane;
  vec3 h;
  // Rays start at the eye (not the window), so walking up to a wall still sees it.
  trace(uEye, d, face, plane, h);
  if (face < 0) {
    outColor = vec4(0.0);
    outGlow = vec4(0.0);
    return;
  }
  vec3 hx = project(uEye, p + rotLook(vec3(uPixel, 0.0, 0.0)), face, plane);
  vec3 hy = project(uEye, p + rotLook(vec3(0.0, uPixel, 0.0)), face, plane);
  vec2 uv = faceUv(h, face);
  vec2 ux = faceUv(hx, face) - uv;
  vec2 uy = faceUv(hy, face) - uv;
  vec2 foot = vec2(length(vec2(ux.x, uy.x)), length(vec2(ux.y, uy.y)));
  Light l = illuminate(h, face, uv, foot, 1.0);

  vec4 color = vec4(0.0);
  float energy = 0.0;

  if (uShade > 0.0) {
    vec2 gaps = face == 0
      ? vec2(0.5 - abs(h.y), uDepth - h.z)
      : (face == 1 ? vec2(0.5 * uAspect - abs(h.x), uDepth - h.z) : vec2(0.5 * uAspect - abs(h.x), 0.5 - abs(h.y)));
    vec2 crease = 1.0 - exp(-max(gaps, 0.0) / 0.16);
    float occlusion = crease.x * crease.y;
    float rz = h.z - uCamZ;
    float lamp = 1.0 / (1.0 + rz * rz * 0.9);
    float tilt = face == 1 ? (plane < 0.0 ? 1.1 : 0.85) : (face == 2 ? 0.8 : 1.0);
    float glowSpill = (l.spill * 0.5 + l.trail * 0.12) * l.reveal * l.fade;
    if (uLight > 0.5) {
      float shadow = (1.0 - lamp * tilt) * 0.09 + (1.0 - occlusion) * 0.2;
      over(color, vec3(0.0), shadow * uShade * l.reveal * l.fade);
    } else {
      over(color, vec3(1.0), lamp * tilt * occlusion * 0.11 * uShade * l.reveal * l.fade);
    }
    over(color, uScanColor, glowSpill * uShade * occlusion * 0.35);
  }

  if (face == 1 && plane < 0.0 && uReflect > 0.0) {
    vec3 mirror = vec3(uEye.x, -1.0 - uEye.y, uEye.z);
    vec3 r = h - mirror;
    int face2;
    float plane2;
    vec3 h2;
    trace(h, r, face2, plane2, h2);
    float keep2 = keepFace(face2, plane2);
    if (face2 < 0) {
      // Reflected ray escapes into open space: use a harmless finite point (gain is 0 anyway).
      face2 = 2;
      plane2 = h.z + 1.0;
      h2 = h + r * (1.0 / max(r.z, 1e-3));
    }
    vec2 uv2 = faceUv(h2, face2);
    vec2 ux2 = faceUv(project(mirror, hx, face2, plane2), face2) - uv2;
    vec2 uy2 = faceUv(project(mirror, hy, face2, plane2), face2) - uv2;
    vec2 foot2 = vec2(length(vec2(ux2.x, uy2.x)), length(vec2(ux2.y, uy2.y)));
    float travel = length(h2 - h);
    Light m = illuminate(h2, face2, uv2, foot2, 1.0 + travel * 4.0);
    m.reveal *= l.reveal;
    float grazing = 1.0 - normalize(r).y;
    float gain = (0.3 + 0.7 * grazing * grazing * grazing * grazing) * uReflect * exp(-travel * 1.1) * (uLight > 0.5 ? 0.6 : 1.0) * keep2;
    float reflected = 0.0;
    paint(color, reflected, m, gain, 0.0, 0.0);
    energy += reflected * 0.6;
  }

  vec3 near = h - uHover.xyz;
  float hover = exp(-dot(near, near) / 0.08) * uHover.w;
  paint(color, energy, l, 1.0, 1.0, hover);

  if (uPoints > 0.5) {
    vec2 cell = face == 0 ? uCell.zy : (face == 1 ? uCell.xz : uCell.xy);
    vec2 spacing = cell / 2.5;
    vec2 q = uv / spacing;
    vec2 id = floor(q);
    vec2 seed = id + vec2(float(face) * 13.7 + plane * 5.3, float(face) * 3.1);
    vec2 delta = (q - id - (0.2 + 0.6 * hash2(seed))) * spacing;
    float det = ux.x * uy.y - ux.y * uy.x;
    vec2 s = vec2(delta.x * uy.y - delta.y * uy.x, ux.x * delta.y - ux.y * delta.x) / det;
    float radius = uDot * mix(1.0, 0.55, clamp((h.z - uCamZ) / uFadeDepth, 0.0, 1.0));
    float spot = clamp(radius + 0.5 - length(s), 0.0, 1.0);
    float gap = min(spacing.x / foot.x, spacing.y / foot.y);
    float r = hash(seed + 7.7);
    float flicker = 0.75 + 0.25 * sin(uTime * (3.0 + r * 5.0) + r * 40.0);
    float dots = spot * smoothstep(5.0, 10.0, gap) * smoothstep(0.25, 0.6, r) * (0.3 + 0.7 * r * r) * flicker;
    float hot = l.core * 2.5 + l.ping * 1.6;
    float warm = l.trail * l.trail * 1.3 + l.wake * 0.6 + hover * 1.3;
    float spark = dots * (hot + warm) * l.fade * l.reveal;
    over(color, mix(uScanColor, uCoreColor, clamp(hot / max(hot + warm, 1e-4), 0.0, 1.0)), spark);
    energy += spark * 0.9;
  }

  if (uHaze > 0.0 && uScanAlpha > 0.0 && uScanZ > p.z && h.z > uScanZ) {
    vec3 c = p + d * ((uScanZ - p.z) / d.z);
    float grain = hash(floor(c.xy * 180.0) + floor(uTime * 24.0) * 7.0);
    float edge = min(0.5 * uAspect - abs(c.x), 0.5 - abs(c.y));
    float rim = exp(-edge / 0.06);
    float veil = uHaze * uScanAlpha * (0.45 + 0.9 * grain) * (0.55 + rim * 1.6);
    over(color, uScanColor, veil * depthFade(uScanZ) * l.reveal);
  }

  // Unfolding room: the walls, ceiling and back wall fade away (HoloScene draws them falling
  // outwards); only the floor stays, as a platform floating in space.
  float keep = keepFace(face, plane);
  color *= keep;
  energy *= keep;
  energy = clamp(energy, 0.0, 1.0);
  outColor = color;
  outGlow = vec4(uScanColor * energy, energy);
}`;

const DOWN = `#version 300 es
precision highp float;
uniform sampler2D uSource;
uniform vec2 uTexel;
in vec2 vUv;
out vec4 outColor;
void main() {
  vec2 o = uTexel;
  outColor = 0.25 * (
    texture(uSource, vUv + vec2(-o.x, -o.y)) +
    texture(uSource, vUv + vec2(o.x, -o.y)) +
    texture(uSource, vUv + vec2(-o.x, o.y)) +
    texture(uSource, vUv + vec2(o.x, o.y))
  );
}`;

const BLUR = `#version 300 es
precision highp float;
uniform sampler2D uSource;
uniform vec2 uStep;
in vec2 vUv;
out vec4 outColor;
void main() {
  vec4 sum = texture(uSource, vUv) * 0.1964825501511404;
  sum += (texture(uSource, vUv + uStep * 1.411764705882353) + texture(uSource, vUv - uStep * 1.411764705882353)) * 0.2969069646728344;
  sum += (texture(uSource, vUv + uStep * 3.2941176470588234) + texture(uSource, vUv - uStep * 3.2941176470588234)) * 0.09447039785044732;
  sum += (texture(uSource, vUv + uStep * 5.176470588235294) + texture(uSource, vUv - uStep * 5.176470588235294)) * 0.010381362401148057;
  outColor = sum;
}`;

const COMPOSITE = `#version 300 es
precision highp float;
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform float uGlow;
in vec2 vUv;
out vec4 outColor;
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
void main() {
  vec4 scene = texture(uScene, vUv);
  vec4 bloom = texture(uBloom, vUv) * uGlow;
  bloom.a = min(bloom.a, 1.0);
  bloom.rgb = min(bloom.rgb, vec3(bloom.a));
  vec4 color = scene + bloom * (1.0 - scene.a);
  float noise = (hash(gl_FragCoord.xy) - 0.5) / 255.0;
  color.a = clamp(color.a + noise, 0.0, 1.0);
  color.rgb = clamp(color.rgb + noise, vec3(0.0), vec3(color.a));
  outColor = color;
}`;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

// Shaders are set building first and asked for later: asked too soon, one holds up the whole screen until it is done.
const started = new WeakMap();
const start = (gl, fragmentSource) => {
  if (!started.has(gl)) started.set(gl, new Map());
  const programs = started.get(gl);
  if (programs.has(fragmentSource)) return programs.get(fragmentSource);
  const program = gl.createProgram();
  [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragmentSource]].forEach(([type, source]) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  });
  gl.linkProgram(program);
  programs.set(fragmentSource, program);
  return program;
};
const CONTEXT = { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false };

const link = (gl, fragmentSource) => {
  const program = start(gl, fragmentSource);
  started.get(gl).delete(fragmentSource);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  const uniforms = {};
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < count; i++) {
    const info = gl.getActiveUniform(program, i);
    if (!info) continue;
    const name = info.name.replace(/\[0\]$/, '');
    uniforms[name] = gl.getUniformLocation(program, name);
  }
  return { program, uniforms };
};

const createTarget = gl => {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return { texture, width: 0, height: 0 };
};

const sizeTarget = (gl, target, width, height) => {
  if (target.width === width && target.height === height) return;
  target.width = width;
  target.height = height;
  gl.bindTexture(gl.TEXTURE_2D, target.texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
};

let faceApiLoader = null;

const loadFaceApi = () => {
  if (window.faceapi) return Promise.resolve(window.faceapi);
  if (!faceApiLoader) {
    faceApiLoader = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = FACE_API_URL;
      script.async = true;
      script.onload = () => (window.faceapi ? resolve(window.faceapi) : reject(new Error('face-api.js')));
      script.onerror = () => {
        faceApiLoader = null;
        reject(new Error('face-api.js'));
      };
      document.head.appendChild(script);
    });
  }
  return faceApiLoader;
};

const STATUS_LABELS = {
  loading: 'Loading face tracking',
  searching: 'Looking for a face',
  tracking: 'Tracking',
  blocked: 'Camera unavailable'
};

export const GridScan = ({
  linesColor,
  scanColor,
  cells = 8,
  lineThickness = 1,
  lineStyle = 'solid',
  depth = 3,
  depthFade = 0.6,
  parallax = 1,
  points = true,
  reflection = 0.35,
  shading = 0.7,
  scanDirection = 'forward',
  scanDuration = 2.4,
  scanDelay = 1.6,
  scanWidth = 1,
  trail = 0.5,
  glow = 0.6,
  autoScan = true,
  interactive = true,
  clickEffect = 'ping',
  enableWebcam = false,
  showPreview = false,
  modelsPath = MODELS_URL,
  enableGyro = false,
  intro = true,
  lightMode = false,
  dpr,
  onIntroEnd,
  onReady,
  onPortal,
  viewRef,
  controlRef,
  travelRef,
  openRef,
  unfoldAt,
  onUnfold,
  frozen = false,
  pannable = false,
  canOpen = true,
  portals,
  fadeDepth,
  introStart = true,
  walkable = false,
  onSeat,
  className = '',
  style,
  ...rest
}) => {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const videoRef = useRef(null);
  const wakeRef = useRef(null);
  const headRef = useRef(null);
  const [status, setStatus] = useState('loading');
  const settings = {
    linesColor: linesColor ?? (lightMode ? '#d4d4d8' : '#4d4757'),
    scanColor: scanColor ?? (lightMode ? '#0284c7' : '#7dd3fc'),
    cells: clamp(cells, 2, 40),
    thickness: clamp(lineThickness, 0.5, 4),
    style: STYLES[lineStyle] ?? 0,
    depth: clamp(depth, 0.5, 40),
    depthFade: clamp(depthFade, 0, 1),
    parallax: clamp(parallax, 0, 3),
    points,
    reflection: clamp(reflection, 0, 1),
    shading: clamp(shading, 0, 1),
    direction: scanDirection,
    duration: clamp(scanDuration, 0.3, 20),
    delay: clamp(scanDelay, 0, 30),
    scanWidth: clamp(scanWidth, 0.2, 5),
    trail: clamp(trail, 0, 1),
    glow: clamp(glow, 0, 1.5),
    autoScan,
    interactive,
    clickEffect,
    enableGyro,
    intro,
    lightMode,
    dpr,
    onIntroEnd,
    onReady,
    onPortal,
    viewRef,
    controlRef,
    travelRef,
    openRef,
    unfoldAt,
    onUnfold,
    frozen,
    pannable,
    canOpen,
    portals: portals ?? [],
    fadeDepth: clamp(fadeDepth ?? depth, 0.5, 12),
    introStart,
    walkable,
    onSeat
  };
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const [built, setBuilt] = useState(false);
  // (Without its shaders nothing here works, the walking included: said out loud, for App to show the plain page.)
  const [broken, setBroken] = useState(null);
  if (broken) throw broken;
  useEffect(() => {
    let id = 0;
    const begin = () => {
      const gl = canvasRef.current?.getContext('webgl2', CONTEXT);
      if (!gl) return void setBroken(Object.assign(new Error('GridScan: no WebGL 2'), { heavy: true }));
      const programs = [ROOM, DOWN, BLUR, COMPOSITE].map(source => start(gl, source));
      const parallel = gl.getExtension('KHR_parallel_shader_compile');
      const look = () => {
        if (parallel && programs.some(p => !gl.getProgramParameter(p, parallel.COMPLETION_STATUS_KHR))) id = window.setTimeout(look, 30);
        else setBuilt(true);
      };
      look();
    };
    // (Once the loading screen is up and moving.)
    id = window.setTimeout(begin, settingsRef.current.introStart ? 0 : 500);
    return () => window.clearTimeout(id);
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    const gl = canvas?.getContext('webgl2', CONTEXT);
    if (!container || !canvas || !gl || !built) return undefined;

    const room = link(gl, ROOM);
    const down = link(gl, DOWN);
    const blur = link(gl, BLUR);
    const composite = link(gl, COMPOSITE);
    if (!room || !down || !blur || !composite) {
      setBroken(Object.assign(new Error('GridScan: its shaders were refused'), { heavy: true }));
      return undefined;
    }
    const vao = gl.createVertexArray();
    const scene = createTarget(gl);
    const light = createTarget(gl);
    const bloomA = createTarget(gl);
    const bloomB = createTarget(gl);
    const sceneBuffer = gl.createFramebuffer();
    const bloomBufferA = gl.createFramebuffer();
    const bloomBufferB = gl.createFramebuffer();

    const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const colorCache = new Map();
    const parse = value => {
      const key = String(value);
      const cached = colorCache.get(key);
      if (cached) return cached;
      let rgb = [1, 1, 1];
      if (probe) {
        probe.clearRect(0, 0, 1, 1);
        probe.fillStyle = '#000000';
        probe.fillStyle = key;
        probe.fillRect(0, 0, 1, 1);
        const [r, g, b] = probe.getImageData(0, 0, 1, 1).data;
        rgb = [r / 255, g / 255, b / 255];
      }
      colorCache.set(key, rgb);
      return rgb;
    };

    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const view = { width: 1, height: 1, ratio: 1 };
    const eye = { x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, f: EYE_DISTANCE, vf: 0, tf: EYE_DISTANCE };
    const pointer = { x: 0, y: 0, inside: false };
    const look = { x: 0, y: 0, held: false };
    const tilt = { gamma: 0, beta: 0, ready: false, asked: false };
    const hover = { x: 0, y: 0, z: 0, strength: 0, ready: false };
    const scan = { z: 0, dir: 1, alpha: 0, start: 0, sweeps: 0, waiting: false };
    const pings = [];
    const pingData = new Float32Array(MAX_PINGS * 4);
    const pingAlpha = new Float32Array(MAX_PINGS);
    let time = 0;
    let introClock = settingsRef.current.intro && !reduce ? 0 : 1;
    let raf = 0;
    let last = 0;
    let visible = true;
    let leaveTimer = 0;
    let introFired = false;
    // Start where the page says (e.g. after a reload in the middle of the tunnel), no fly-in.
    let camZ = Math.max(0, settingsRef.current.travelRef?.current ?? 0);
    // Out in space the floor can be dragged with the right mouse button. When the room closes
    // again, the offset settles on a whole number of major cells, so the walls rise right here
    // with their grid lined up with the floor's.
    const pan = { x: 0, z: 0, dragging: false, lastX: 0, lastY: 0 };
    let warpT = 1;
    // Walking around the room with WASD: an offset of the whole view (x sideways,
    // z forwards), eased so steps start and stop softly.
    // mode: 'stand' (walking), 'sit' (in the chair, which rolls along), 'rest' (sitting on the sofa:
    // a fixed spot, only looking around) or 'focus' (at the screen).
    // glide eases the eye to a pose (x, z as walk.x / walk.z, yaw, pitch), then calls glide.then.
    // push: how far a thumb pushes the stick on a touch screen (x sideways, z forwards; 1: all the way), or null.
    // gaze: the same of the other stick, which turns the view (x to the right, y up); gx, gy: how fast it is turning.
    const walk = { x: 0, z: 0, vx: 0, vz: 0, keys: new Set(), push: null, gaze: null, gx: 0, gy: 0, yaw: 0, pitch: 0, mode: 'stand', eyeY: WALK_EYE_Y, glide: null, held: false, chair: null, saved: null };
    const crouching = () => walk.keys.has('shift') && walk.mode === 'stand' && !walk.held && !walk.glide;
    // walk.z for an eye at room depth `depth` (the eye sits EYE_DISTANCE behind the window at camZ).
    const walkZFor = depth => depth - (camZ - unfold.dolly - EYE_DISTANCE);
    const eyeDepth = () => camZ - unfold.dolly + walk.z - eye.f;
    const WALK_KEYS = { w: [0, 1], s: [0, -1], a: [-1, 0], d: [1, 0], arrowup: [0, 1], arrowdown: [0, -1], arrowleft: [-1, 0], arrowright: [1, 0] };
    let warp = 0;
    settingsRef.current.onReady?.();


    const roomSize = () => {
      const s = settingsRef.current;
      const aspect = view.width / view.height;
      const cy = 1 / Math.round(s.cells);
      const cx = aspect / Math.max(1, Math.round(aspect / cy));
      const roomDepth = Math.max(cy, Math.round(s.depth / cy) * cy);
      return { aspect, cx, cy, roomDepth };
    };

    // Where the ray through (u, v) meets the room: the same eye, window and look as the shader's
    // main() (walk, lift, dolly and first-person turn included), so a click lands under the cursor.
    const castRay = (u, v) => {
      const s = settingsRef.current;
      const { aspect, roomDepth } = roomSize();
      const viewZ = camZ - unfold.dolly + walk.z;
      const ex = eye.x + walk.x;
      const ey = eye.y + unfold.lift;
      const ez = viewZ - eye.f;
      const onX = s.walkable ? eye.x : 0;
      const onY = s.walkable ? eye.y : 0;
      let dx = (u - 0.5) * aspect + walk.x + onX - ex;
      let dy = v - 0.5 + unfold.lift + onY - ey;
      let dz = viewZ - ez;
      // rotLook: pitch, then yaw.
      const cp = Math.cos(walk.pitch);
      const sp = Math.sin(walk.pitch);
      [dy, dz] = [dy * cp + dz * sp, -dy * sp + dz * cp];
      const cyw = Math.cos(walk.yaw);
      const syw = Math.sin(walk.yaw);
      [dx, dz] = [dx * cyw + dz * syw, -dx * syw + dz * cyw];
      const halfW = aspect / 2;
      let t = Infinity;
      if (Math.abs(dy) > 1e-6) t = Math.min(t, ((dy > 0 ? 0.5 : -0.5) - ey) / dy);
      if (Math.abs(dx) > 1e-6) t = Math.min(t, ((dx > 0 ? halfW : -halfW) - ex) / dx);
      if (dz > 1e-6) t = Math.min(t, (roomDepth - ez) / dz);
      if (!Number.isFinite(t) || t <= 0) t = 1;
      return { x: ex + dx * t, y: ey + dy * t, z: ez + dz * t };
    };

    const startSweep = s => {
      scan.dir = s.direction === 'backward' || (s.direction === 'pingpong' && scan.sweeps % 2 === 1) ? -1 : 1;
      scan.start = time;
      scan.waiting = false;
      scan.sweeps += 1;
    };

    const updateScan = (s, roomDepth) => {
      if (introClock < 1) {
        const k = introClock;
        scan.dir = 1;
        scan.z = k * (roomDepth + 0.4) - 0.2;
        scan.alpha = Math.min(1, k * 6) * (1 - Math.max(0, k - 0.85) / 0.15);
        return;
      }
      if (scan.sweeps === 0 && !scan.waiting) {
        scan.waiting = true;
        scan.start = time;
        scan.alpha = 0;
      }
      if (scan.waiting) {
        scan.alpha = 0;
        if (s.autoScan && !reduce && time - scan.start >= s.delay) startSweep(s);
        return;
      }
      const k = (time - scan.start) / s.duration;
      if (k >= 1) {
        scan.waiting = true;
        scan.start = time;
        scan.alpha = 0;
        return;
      }
      const travel = k * (roomDepth + 0.3) - 0.15;
      scan.z = scan.dir > 0 ? travel : roomDepth - travel;
      scan.alpha = Math.min(1, k / 0.12) * Math.min(1, (1 - k) / 0.12);
    };

    const updateEye = dt => {
      const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
      const h = dt / steps;
      for (let i = 0; i < steps; i++) {
        eye.vx += ((eye.tx - eye.x) * 42 - eye.vx * 11) * h;
        eye.vy += ((eye.ty - eye.y) * 42 - eye.vy * 11) * h;
        eye.vf += ((eye.tf - eye.f) * 42 - eye.vf * 11) * h;
        eye.x += eye.vx * h;
        eye.y += eye.vy * h;
        eye.f += eye.vf * h;
      }
    };

    const setLook = (nx, ny, held) => {
      look.x = clamp(nx, -1, 1);
      look.y = clamp(ny, -1, 1);
      look.held = held;
    };

    const aimEye = s => {
      // Frozen (e.g. a window is open over the room): the camera holds still.
      if (s.frozen) return;
      // Out in space the view no longer follows the mouse (it is dragged instead): settle centred.
      if (s.pannable || s.walkable) {
        eye.tx = 0;
        eye.ty = s.walkable ? (crouching() ? CROUCH_EYE_Y : walk.eyeY) : 0;
        return;
      }
      const aspect = view.width / view.height;
      const drift = reduce ? 0 : 1;
      const nx = look.held ? look.x : (Math.sin(time * 0.21) * 0.2 + Math.sin(time * 0.083 + 1.3) * 0.12) * drift;
      const ny = look.held ? look.y : Math.sin(time * 0.17 + 2.1) * 0.16 * drift;
      eye.tx = nx * s.parallax * 0.22 * aspect;
      eye.ty = ny * s.parallax * 0.22;
    };

    // Once the office hides it for good, what it was drawn on goes back to the card (weaker machines need the room).
    const giveBack = () => {
      if (canvas.width === 1 && canvas.height === 1) return;
      canvas.width = canvas.height = 1;
      canvas.style.visibility = 'hidden';
      [scene, light, bloomA, bloomB].forEach(target => sizeTarget(gl, target, 1, 1));
    };
    const resize = () => {
      const s = settingsRef.current;
      view.width = Math.max(1, container.clientWidth);
      view.height = Math.max(1, container.clientHeight);
      if (!isHigh && roomLights.covered && s.walkable) {
        // (Only its measures are wanted by then.)
        view.ratio = 1;
        if (TOUCH && walk.mode === 'focus' && !walk.glide?.back && walk.lean) focusScreen(...walk.lean);
        return wake();
      }
      view.ratio = Math.min(s.dpr || window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(view.width * view.ratio));
      canvas.height = Math.max(1, Math.round(view.height * view.ratio));
      sizeTarget(gl, scene, canvas.width, canvas.height);
      sizeTarget(gl, light, canvas.width, canvas.height);
      gl.bindFramebuffer(gl.FRAMEBUFFER, sceneBuffer);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, scene.texture, 0);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, light.texture, 0);
      const bw = Math.max(1, Math.round(canvas.width / 4));
      const bh = Math.max(1, Math.round(canvas.height / 4));
      sizeTarget(gl, bloomA, bw, bh);
      sizeTarget(gl, bloomB, bw, bh);
      gl.bindFramebuffer(gl.FRAMEBUFFER, bloomBufferA);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, bloomA.texture, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, bloomBufferB);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, bloomB.texture, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      draw();
      // (A phone turned on its side while leaning in to something: as near to it as it now takes to fill the view.)
      if (TOUCH && walk.mode === 'focus' && !walk.glide?.back && walk.lean) focusScreen(...walk.lean);
      wake();
    };

    const draw = () => {
      const s = settingsRef.current;
      // The office's own walls, floor and ceiling hide all of this.
      if (roomLights.covered && s.walkable) return void (isHigh || giveBack());
      const { aspect, cx, cy, roomDepth } = roomSize();
      const lineRgb = parse(s.linesColor);
      const scanRgb = parse(s.scanColor);
      const coreRgb = s.lightMode ? scanRgb : scanRgb.map(c => c + (1 - c) * 0.65);
      const ru = room.uniforms;
      gl.bindVertexArray(vao);
      gl.disable(gl.BLEND);
      gl.bindFramebuffer(gl.FRAMEBUFFER, sceneBuffer);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(room.program);
      gl.uniform1f(ru.uAspect, aspect);
      gl.uniform1f(ru.uPixel, 1 / canvas.height);
      const viewZ = camZ - unfold.dolly + walk.z;
      gl.uniform3f(ru.uEye, eye.x + walk.x, eye.y + unfold.lift, viewZ - eye.f);
      gl.uniform1f(ru.uWalkX, walk.x);
      if (s.walkable) gl.uniform2f(ru.uOnAxis, eye.x, eye.y);
      else gl.uniform2f(ru.uOnAxis, 0, 0);
      gl.uniform2f(ru.uLook, walk.yaw, walk.pitch);
      gl.uniform1f(ru.uFront, s.walkable ? ROOM_FRONT : -1e4);
      gl.uniform1f(ru.uCamZ, viewZ);
      gl.uniform1f(ru.uLift, unfold.lift);
      gl.uniform2f(ru.uPan, pan.x, pan.z);
      // The fog lifts as the room opens, so the outside opens up instead of popping in.
      gl.uniform1f(ru.uFadeDepth, s.fadeDepth * (1 + unfold.open * 2.5));
      gl.uniform1f(ru.uWarp, warp);
      gl.uniform4f(ru.uGone, handover('left', unfold.t), handover('right', unfold.t), handover('ceiling', unfold.t), handover('back', unfold.t));
      gl.uniform1f(ru.uDepth, roomDepth);
      gl.uniform3f(ru.uCell, cx, cy, cy);
      gl.uniform1f(ru.uThick, s.thickness * view.ratio * 0.5);
      gl.uniform1f(ru.uDot, 1.8 * view.ratio);
      gl.uniform1i(ru.uStyle, s.style);
      gl.uniform3fv(ru.uLineColor, lineRgb);
      gl.uniform3fv(ru.uScanColor, scanRgb);
      gl.uniform3fv(ru.uCoreColor, coreRgb);
      gl.uniform1f(ru.uFade, s.depthFade);
      gl.uniform1f(ru.uScanZ, scan.z);
      gl.uniform1f(ru.uScanDir, scan.dir);
      gl.uniform1f(ru.uScanAlpha, scan.alpha);
      gl.uniform1f(ru.uScanWidth, 0.006 * s.scanWidth);
      gl.uniform1f(ru.uTrail, 0.04 + s.trail * 1.1);
      gl.uniform1f(ru.uReveal, introClock < 1 ? scan.z + 0.05 : 1e4);
      gl.uniform1f(ru.uPoints, s.points ? 1 : 0);
      gl.uniform1f(ru.uReflect, s.reflection);
      gl.uniform1f(ru.uHaze, s.lightMode ? 0.03 : 0.05);
      gl.uniform1f(ru.uShade, s.shading);
      gl.uniform1f(ru.uLight, s.lightMode ? 1 : 0);
      gl.uniform4fv(ru.uPing, pingData);
      gl.uniform1fv(ru.uPingAlpha, pingAlpha);
      gl.uniform4f(ru.uHover, hover.x, hover.y, hover.z, hover.strength);
      gl.uniform1f(ru.uTime, time);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      const glowing = s.glow > 0;
      if (glowing) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, bloomBufferA);
        gl.viewport(0, 0, bloomA.width, bloomA.height);
        gl.useProgram(down.program);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, light.texture);
        gl.uniform1i(down.uniforms.uSource, 0);
        gl.uniform2f(down.uniforms.uTexel, 1 / light.width, 1 / light.height);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        const spread = (2.2 * view.ratio) / 2;
        gl.useProgram(blur.program);
        gl.uniform1i(blur.uniforms.uSource, 0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, bloomBufferB);
        gl.bindTexture(gl.TEXTURE_2D, bloomA.texture);
        gl.uniform2f(blur.uniforms.uStep, spread / bloomA.width, 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.bindFramebuffer(gl.FRAMEBUFFER, bloomBufferA);
        gl.bindTexture(gl.TEXTURE_2D, bloomB.texture);
        gl.uniform2f(blur.uniforms.uStep, 0, spread / bloomA.height);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(composite.program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, scene.texture);
      gl.uniform1i(composite.uniforms.uScene, 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, bloomA.texture);
      gl.uniform1i(composite.uniforms.uBloom, 1);
      gl.uniform1f(composite.uniforms.uGlow, glowing ? s.glow * (s.lightMode ? 0.8 : 1.6) : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.activeTexture(gl.TEXTURE0);
    };

    // Room unfolding: t runs forwards past `unfoldAt` and backwards (walls rise again) before it.
    const unfold = { t: 0, open: 0, dolly: 0, lift: 0, done: false };
    const frame = now => {
      raf = 0;
      if (!visible || document.hidden) return;
      const s = settingsRef.current;
      // (Behind the loading screen one picture is enough.)
      if (!s.introStart && last) {
        raf = requestAnimationFrame(frame);
        return;
      }
      const dt = last ? clamp((now - last) / 1000, 0.001, 0.05) : 1 / 60;
      last = now;
      time += dt;
      if (introClock < 1 && s.introStart) introClock = Math.min(1, introClock + dt / INTRO_SECONDS);
      const { roomDepth } = roomSize();

      // Travel along the corridor (driven by scroll) and warp when crossing a portal.
      const target = clamp(s.travelRef?.current ?? 0, 0, Math.max(0, roomDepth - 1));
      const prevZ = camZ;
      // Leaving space: LUX and the camera wait out there while the room assembles around them,
      // and only travel back to the chosen section once it is whole again.
      const closing =
        !reduce && s.unfoldAt != null && unfold.t > 0 && camZ > s.unfoldAt && (target <= s.unfoldAt || !s.canOpen);
      if (!closing) {
        camZ += (target - camZ) * (1 - Math.exp(-dt / 0.32));
        if (Math.abs(target - camZ) < 1e-4) camZ = target;
      }
      for (const portal of s.portals) {
        if ((prevZ < portal && camZ >= portal) || (prevZ > portal && camZ <= portal)) {
          warpT = 0;
          s.onPortal?.(portal);
        }
      }
      if (warpT < 1) warpT = Math.min(1, warpT + dt / 0.9);
      // Open once the camera is out past the last portal and means to stay there; asked to go
      // back, the room closes first (the camera is held, see `closing`) and only then travels.
      // (canOpen: the visitor has pressed the button on the back wall)
      const wantOpen = s.canOpen && s.unfoldAt != null && camZ > s.unfoldAt && target > s.unfoldAt;
      const before = unfold.t;
      unfold.t = reduce
        ? (wantOpen ? UNFOLD_TIME : 0)
        : clamp(unfold.t + (wantOpen ? dt : -dt), 0, UNFOLD_TIME);
      const opening = unfold.t !== before;
      // Shock wave on the floor grid where each wall lands.
      if (!reduce) {
        LANDINGS.forEach(({ name, at }) => {
          if (before < at && unfold.t >= at) {
            const a = view.width / view.height;
            const x = name === 'back' ? 0 : (name === 'left' ? -0.5 : 0.5) * a;
            const z = name === 'back' ? roomDepth : camZ + 1.4;
            pings.unshift({ x, y: -0.5, z, age: 0 });
            if (pings.length > MAX_PINGS) pings.pop();
          }
        });
      }
      unfold.open = openness(unfold.t);
      // The camera eases back and up a little while the walls go down, to show the scale outside.
      unfold.dolly = unfold.open * 0.45;
      // (only once the ceiling is gone: the rays may then start above its plane)
      unfold.lift = handover('ceiling', unfold.t) >= 1 ? Math.max(0, ceilingLift(unfold.t)) * 0.1 : 0;
      if (s.openRef) s.openRef.current = unfold.t;
      if (unfold.t >= UNFOLD_TIME && !unfold.done) {
        unfold.done = true;
        s.onUnfold?.();
      } else if (unfold.t === 0) {
        unfold.done = false;
      }
      warp = reduce ? 0 : Math.sin(Math.PI * warpT) ** 2;
      updateScan(s, roomDepth);
      let panning = pan.dragging;
      if (!s.pannable) {
        pan.dragging = false;
        const { cx, cy } = roomSize();
        const k = 1 - Math.exp(-dt / 0.35);
        const sx = Math.round(pan.x / (cx * 4)) * cx * 4;
        const sz = Math.round(pan.z / (cy * 4)) * cy * 4;
        pan.x += (sx - pan.x) * k;
        pan.z += (sz - pan.z) * k;
        if (Math.abs(sx - pan.x) + Math.abs(sz - pan.z) < 1e-4) {
          pan.x = sx;
          pan.z = sz;
        } else panning = true;
      }
      // The stick that turns the view.
      const eased = 1 - Math.exp(-dt / 0.07);
      walk.gx += ((walk.gaze?.x ?? 0) - walk.gx) * eased;
      walk.gy += ((walk.gaze?.y ?? 0) - walk.gy) * eased;
      const gazing = Boolean(walk.gaze) || Math.abs(walk.gx) + Math.abs(walk.gy) > 1e-3;
      if (gazing) swing((walk.gx * GAZE.x * dt) / LOOK_SPEED, (-walk.gy * GAZE.y * dt) / LOOK_SPEED);
      else walk.gx = walk.gy = 0;
      // Walk (WASD / arrows), kept inside the room: a little off the walls, short of the back wall.
      let walking = false;
      {
        let ix = 0;
        let iz = 0;
        if (s.walkable && roomLights.formed && !walk.glide && !walk.held && walk.mode !== 'focus' && walk.mode !== 'rest') walk.keys.forEach(key => {
          const step = WALK_KEYS[key];
          if (step) {
            ix += step[0];
            iz += step[1];
          }
        });
        const pushed = walk.push && s.walkable && roomLights.formed && !walk.glide && !walk.held && (walk.mode === 'stand' || walk.mode === 'sit');
        if (pushed) (ix += walk.push.x), (iz += walk.push.z);
        // (Pushed half way, it walks at half the pace.)
        const len = pushed ? Math.max(1, Math.hypot(ix, iz)) : Math.hypot(ix, iz) || 1;
        const speed = crouching() ? 0.36 : 0.75;
        const k = 1 - Math.exp(-dt / 0.12);
        // Steps follow the way the visitor is looking (yaw).
        const sin = Math.sin(walk.yaw);
        const cos = Math.cos(walk.yaw);
        const wx = (ix * cos + iz * sin) / len;
        const wz = (-ix * sin + iz * cos) / len;
        walk.vx += (wx * speed - walk.vx) * k;
        walk.vz += (wz * speed - walk.vz) * k;
        // Walking keeps clear of the side walls; a glide (to the sofa, the chair) goes exactly
        // where it's sent, and lying or sitting there the eye stays put.
        const halfW = s.walkable ? ROOM_HALF : view.width / view.height / 2;
        walk.x += walk.vx * dt;
        if (!walk.glide && walk.mode !== 'rest' && walk.mode !== 'focus') walk.x = clamp(walk.x, -(halfW - 0.18), s.walkable ? halfW + BALCONY - 0.09 : halfW - 0.18); // (out on the balcony, up to its rail)
        // The eye sits EYE_DISTANCE behind the window at camZ.
        const eyeBase = camZ - EYE_DISTANCE;
        if (walk.glide) {
          const g = walk.glide;
          const kg = 1 - Math.exp(-dt / (g.back ? 0.17 : 0.3));
          // Turn the short way round.
          g.yaw = walk.yaw + Math.atan2(Math.sin(g.yaw - walk.yaw), Math.cos(g.yaw - walk.yaw));
          walk.vx = walk.vz = 0;
          walk.x += (g.x - walk.x) * kg;
          walk.z += (g.z - walk.z) * kg;
          walk.yaw += (g.yaw - walk.yaw) * kg;
          walk.pitch += (g.pitch - walk.pitch) * kg;
          const left = Math.abs(g.x - walk.x) + Math.abs(g.z - walk.z) + Math.abs(g.yaw - walk.yaw) + Math.abs(g.pitch - walk.pitch);
          // (Stepping back, the last bit is let go: the visitor has the view again at once.)
          if (g.back && left < 0.03) {
            walk.glide = null;
            g.then();
          } else if (left < 2e-3) {
            Object.assign(walk, { x: g.x, z: g.z, yaw: g.yaw, pitch: g.pitch, glide: null });
            g.then?.();
          }
        } else if (walk.mode !== 'focus' && walk.mode !== 'rest') {
          // Seated, the chair stops at the desk; standing, the desk and the shelves stop the visitor
          // (they are among the obstacles), the back wall only beyond them.
          const limit = s.walkable ? roomDepth - (walk.mode === 'sit' ? 0.36 + SEAT_OFFSET : 0.08) : roomDepth - 0.3;
          walk.z = clamp(walk.z + walk.vz * dt, (s.walkable ? ROOM_FRONT + 0.2 : -0.3) - eyeBase, limit - eyeBase);
          // Furniture: pushed back out the shortest way (a seated visitor is wider, with the chair).
          if (s.walkable) {
            const reach = walk.mode === 'sit' ? 0.11 : 0.055;
            roomObstacles.list.forEach(o => {
              if (o.sitThrough && walk.mode === 'sit') return;
              const px = walk.x + eye.x;
              const pd = eyeDepth();
              if (px <= o.x0 - reach || px >= o.x1 + reach || pd <= o.d0 - reach || pd >= o.d1 + reach) return;
              const out = [
                [o.x0 - reach - px, 0],
                [o.x1 + reach - px, 0],
                [0, o.d0 - reach - pd],
                [0, o.d1 + reach - pd]
              ].sort((a, b) => Math.abs(a[0] + a[1]) - Math.abs(b[0] + b[1]))[0];
              walk.x += out[0];
              walk.z += out[1];
            });
          }
        }
        // The chair rolls with a seated visitor, just in front of their eye.
        if (walk.mode === 'sit' && !walk.glide) {
          const depth = eyeDepth();
          walk.chair = { x: walk.x + eye.x + Math.sin(walk.yaw) * SEAT_OFFSET, depth: depth + Math.cos(walk.yaw) * SEAT_OFFSET, yaw: walk.yaw };
        }
        if (!s.walkable && Math.abs(walk.vx) + Math.abs(walk.vz) < 1e-3) {
          walk.vx = walk.vz = 0;
        }
        walking = Boolean(walk.glide) || Math.abs(walk.vx) + Math.abs(walk.vz) > 1e-3;
      }
      aimEye(s);
      updateEye(dt);

      // Share the camera so overlays (e.g. HoloScene) can render inside the same room.
      if (s.viewRef) {
        s.viewRef.current = {
          x: eye.x,
          y: eye.y,
          f: eye.f,
          z: camZ - unfold.dolly + walk.z,
          dolly: unfold.dolly,
          lift: unfold.lift,
          panX: pan.x,
          panZ: pan.z,
          walkX: walk.x,
          yaw: walk.yaw,
          pitch: walk.pitch,
          chair: walk.chair,
          seated: walk.mode === 'sit' || walk.mode === 'rest',
          resting: walk.mode === 'rest' ? walk.rest?.kind ?? null : null,
          onAxis: Boolean(s.walkable),
          focusing: walk.mode === 'focus',
          warp,
          aspect: view.width / view.height,
          roomDepth
        };
      }
      if (introClock >= 1 && !introFired) {
        introFired = true;
        s.onIntroEnd?.();
      }

      const aim = s.interactive && pointer.inside && !reduce && !s.walkable ? 1 : 0;
      if (aim) {
        const target = castRay(pointer.x, pointer.y);
        if (!hover.ready) Object.assign(hover, target, { ready: true });
        const follow = 1 - Math.exp(-dt / 0.08);
        hover.x += (target.x - hover.x) * follow;
        hover.y += (target.y - hover.y) * follow;
        hover.z += (target.z - hover.z) * follow;
      }
      hover.strength += (aim - hover.strength) * (1 - Math.exp(-dt / 0.25));
      if (!aim && hover.strength < 0.01) hover.ready = false;

      for (let i = pings.length - 1; i >= 0; i--) {
        pings[i].age += dt;
        if (pings[i].age > PING_LIFE) pings.splice(i, 1);
      }
      for (let i = 0; i < MAX_PINGS; i++) {
        const ping = pings[i];
        if (!ping) {
          pingAlpha[i] = 0;
          continue;
        }
        const k = ping.age / PING_LIFE;
        pingData.set([ping.x, ping.y, ping.z, ping.age * 1.15], i * 4);
        pingAlpha[i] = Math.min(1, ping.age / 0.05) * (1 - k) * (1 - k);
      }

      draw();

      const settling =
        Math.abs(eye.tx - eye.x) + Math.abs(eye.ty - eye.y) + Math.abs(eye.tf - eye.f) > 1e-4 ||
        Math.abs(eye.vx) + Math.abs(eye.vy) + Math.abs(eye.vf) > 1e-4;
      const busy =
        introClock < 1 ||
        (!reduce && s.autoScan) ||
        !scan.waiting ||
        pings.length > 0 ||
        settling ||
        warpT < 1 ||
        walking ||
        gazing ||
        opening ||
        panning ||
        Math.abs((s.travelRef?.current ?? 0) - camZ) > 1e-4 ||
        hover.strength > 0.002 ||
        (!reduce && s.parallax > 0 && !look.held) ||
        (s.points && !reduce && scan.alpha > 0);
      if (busy) raf = requestAnimationFrame(frame);
      else last = 0;
    };

    function wake() {
      if (!raf && visible && !document.hidden) raf = requestAnimationFrame(frame);
    }

    const locate = event => {
      const rect = container.getBoundingClientRect();
      const u = (event.clientX - rect.left) / Math.max(1, rect.width);
      const v = 1 - (event.clientY - rect.top) / Math.max(1, rect.height);
      return { u, v, inside: u >= 0 && u <= 1 && v >= 0 && v <= 1 };
    };

    const swing = (dx, dy) => {
      const s = settingsRef.current;
      if (!s.walkable || !mouseHeld() || walk.glide || (walk.held && walk.held !== 'look') || walk.mode === 'focus') return;
      walk.yaw += dx * LOOK_SPEED;
      walk.pitch = clamp(walk.pitch - dy * LOOK_SPEED, -1.1, 1.1);
    };
    const turn = (dx, dy) => {
      swing(dx, dy);
      wake();
    };
    // (A touch screen makes up a mouse that jumps from one tap to the next: Touch.jsx turns the view there.)
    const onMouseLook = event => TOUCH || turn(event.movementX, event.movementY);
    // The stick of Touch.jsx. (Seated on the sofa, it gets the visitor up, as a step does.)
    const push = (x, z) => {
      walk.push = x || z ? { x, z } : null;
      if (walk.push && walk.mode === 'rest' && !walk.glide && Math.hypot(x, z) > 0.6) standUp();
      wake();
    };

    const gaze = (x, y) => {
      walk.gaze = x || y ? { x, y } : null;
      wake();
    };

    const onPointerMove = event => {
      const s = settingsRef.current;
      if (pan.dragging) {
        if (!(event.buttons & 2) || !s.pannable) pan.dragging = false;
        else {
          // Grab the floor: it follows the hand (drag down pulls it towards you = walk forward).
          const scale = 2.2 / Math.max(1, view.height);
          pan.x -= (event.clientX - pan.lastX) * scale;
          pan.z += (event.clientY - pan.lastY) * scale * 2.5;
          pan.lastX = event.clientX;
          pan.lastY = event.clientY;
        }
        wake();
      }
      const { u, v, inside } = locate(event);
      pointer.x = u;
      pointer.y = v;
      const was = pointer.inside;
      pointer.inside = inside;
      if (inside) {
        window.clearTimeout(leaveTimer);
        leaveTimer = 0;
        if (!headRef.current?.active && s.interactive && !reduce) setLook(u * 2 - 1, v * 2 - 1, true);
        wake();
      } else if (was && !leaveTimer) {
        leaveTimer = window.setTimeout(() => {
          leaveTimer = 0;
          if (!headRef.current?.active) look.held = false;
          wake();
        }, 220);
        wake();
      }
    };

    const onPointerDown = event => {
      const s = settingsRef.current;
      const { u, v, inside } = locate(event);
      if (event.button === 2) {
        if (s.pannable && inside && !event.target.closest?.('[data-ui]')) {
          Object.assign(pan, { dragging: true, lastX: event.clientX, lastY: event.clientY });
          wake();
        }
        return;
      }
      // In the real room a click captures the mouse: from then on it turns the view.
      if (s.walkable) {
        if (event.button === 0 && !mouseHeld() && !event.target.closest?.('[data-ui]')) {
          takeMouse();
        }
        return;
      }
      if (!inside || reduce || s.clickEffect === 'none') return;
      if (s.clickEffect === 'scan') {
        if (introClock >= 1) startSweep(s);
      } else {
        const hit = castRay(u, v);
        pings.unshift({ ...hit, age: 0 });
        if (pings.length > MAX_PINGS) pings.pop();
      }
      wake();
    };

    const onKeyDown = event => {
      const s = settingsRef.current;
      if (!s.walkable || event.target.closest?.('input, textarea, [contenteditable]')) return;
      const key = event.key.toLowerCase();
      if (walk.mode === 'sit' && !walk.glide && (key === ' ' || key === 'e')) {
        event.preventDefault();
        standUp();
        return;
      }
      // Sitting at a spot: Space / E or a step gets up.
      if (walk.mode === 'rest' && !walk.glide && (key === ' ' || key === 'e' || WALK_KEYS[key])) {
        event.preventDefault();
        standUp();
        return;
      }
      if (!WALK_KEYS[key] && key !== 'shift') return;
      event.preventDefault();
      walk.keys.add(key);
      wake();
    };
    const setMode = mode => {
      if (mode === walk.mode) return;
      const wasSeated = walk.mode === 'sit' || walk.mode === 'rest';
      walk.mode = mode;
      const seated = m => m === 'sit' || m === 'rest';
      if (seated(walk.mode) !== wasSeated) settingsRef.current.onSeat?.(seated(walk.mode) ? walk.mode : false);
    };
    // Sit in the chair at chair = { x, depth, yaw } (its centre on the floor, facing yaw).
    const sitDown = chair => {
      if (!chair) return;
      walk.chair = chair;
      walk.eyeY = SEAT_EYE_Y;
      walk.glide = {
        x: chair.x - Math.sin(chair.yaw) * SEAT_OFFSET,
        z: walkZFor(chair.depth - Math.cos(chair.yaw) * SEAT_OFFSET),
        yaw: chair.yaw,
        pitch: -0.12,
        then: () => setMode('sit')
      };
      wake();
    };
    // Sit at spot = { x, depth, eyeY, yaw, pitch, out: { x, depth }, kind } (the eye's
    // place and look; `out` is where to stand up to).
    const rest = spot => {
      if (!spot || walk.glide) return;
      walk.rest = spot;
      walk.eyeY = spot.eyeY;
      walk.glide = { x: spot.x - eye.x, z: walkZFor(spot.depth), yaw: spot.yaw, pitch: spot.pitch, then: () => setMode('rest') };
      if (walk.mode === 'sit') setMode('stand');
      wake();
    };
    // Go up to something, crouch by it and stay there (neither walking nor looking away) until rise():
    // spot = { x, depth, eyeY, yaw, pitch }.
    const approach = spot => {
      if (!spot) return;
      walk.held = spot.look ? 'look' : true; // (look: it cannot be walked, but the view turns)
      setMode('stand');
      walk.rest = null;
      walk.eyeY = spot.eyeY;
      walk.glide = { x: spot.x - eye.x, z: walkZFor(spot.depth), yaw: spot.yaw, pitch: spot.pitch, then: null };
      wake();
    };
    const rise = () => {
      walk.held = false;
      if (walk.mode !== 'stand') return;
      walk.eyeY = WALK_EYE_Y;
      wake();
    };
    const standUp = () => {
      if (walk.mode === 'rest' && !walk.glide) {
        const out = walk.rest.out;
        setMode('stand');
        walk.eyeY = WALK_EYE_Y;
        walk.glide = { x: out.x - eye.x, z: walkZFor(out.depth), yaw: walk.yaw, pitch: 0, then: null };
        walk.rest = null;
        wake();
        return;
      }
      if (walk.mode !== 'sit' || walk.glide) return;
      setMode('stand');
      walk.eyeY = WALK_EYE_Y;
      // Step back out of the chair, behind it.
      const depth = Math.min(eyeDepth() - 0.12, roomSize().roomDepth - 0.62);
      walk.glide = { x: walk.x, z: walkZFor(depth), yaw: walk.yaw, pitch: 0, then: null };
      wake();
    };
    // Lean in to the screen (or board, photo) at screen = { x, y, depth, width, height, curve, yaw, fill } until
    // it fills the view (or `fill` of it), then onArrive. yaw: the way to look at it (0, the back wall).
    const focusScreen = (screen, onArrive) => {
      if (!screen) return;
      walk.lean = [screen, onArrive];
      if (walk.mode !== 'focus' || !walk.saved) walk.saved = { x: walk.x, z: walk.z, yaw: walk.yaw, pitch: walk.pitch, mode: walk.mode, eyeY: walk.eyeY };
      setMode('focus');
      const aspect = view.width / view.height;
      const distance = focusDistance(screen, aspect, EYE_DISTANCE / lensFor(aspect), screen.fill);
      const yaw = screen.yaw ?? 0;
      walk.eyeY = screen.y;
      walk.glide = { x: screen.x - Math.sin(yaw) * distance, z: walkZFor(screen.depth - Math.cos(yaw) * distance), yaw, pitch: 0, then: onArrive };
      wake();
    };
    // (For the fingers.) Leaning in to something: nearer to it still, by as much as two fingers part (`by`), and along
    // it, as one drags it (px). Never further than where all of it is in view.
    const slide = (dx, dy, by = 1) => {
      if (walk.mode !== 'focus' || walk.glide || !walk.lean) return;
      const [screen] = walk.lean;
      const yaw = screen.yaw ?? 0;
      const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
      const aspect = view.width / view.height;
      const f = EYE_DISTANCE / lensFor(aspect);
      const whole = focusDistance(screen, aspect, f, screen.fill);
      const [x, z] = [walk.x - screen.x, walk.z - walkZFor(screen.depth)];
      const away = clamp(-(x * sin + z * cos) / by, whole * 0.28, whole);
      const each = away / f / view.height; // (of the room to a pixel, there)
      const free = (1 - away / whole) / 2;
      const along = clamp(x * cos - z * sin - dx * each, -screen.width * free, screen.width * free);
      const tall = (screen.height ?? 0) * free;
      walk.eyeY = clamp(walk.eyeY + dy * each, screen.y - tall, screen.y + tall);
      walk.x = screen.x + along * cos - away * sin;
      walk.z = walkZFor(screen.depth) - along * sin - away * cos;
      wake();
    };
    const unfocus = () => {
      if (walk.mode !== 'focus' || walk.glide?.back) return;
      // (Kept until the visitor is back there: they may lean in again on the way.)
      const back = walk.saved ?? { x: walk.x, z: walk.z, yaw: walk.yaw, pitch: 0, mode: 'stand', eyeY: WALK_EYE_Y };
      walk.eyeY = back.eyeY;
      walk.glide = { x: back.x, z: back.z, yaw: back.yaw, pitch: back.pitch, back: true, then: () => ((walk.saved = null), setMode(back.mode)) };
      wake();
    };
    const onKeyUp = event => walk.keys.delete(event.key.toLowerCase());
    const onBlur = () => walk.keys.clear();

    const onPointerUp = event => {
      if (event.button === 2) pan.dragging = false;
    };
    // No context menu while the right button drags the view.
    const onContextMenu = event => {
      if (mouseHeld()) return event.preventDefault();
      if (settingsRef.current.pannable && !event.target.closest?.('[data-ui], input, textarea, a')) event.preventDefault();
    };

    const onPointerLeave = () => {
      pointer.inside = false;
      if (!headRef.current?.active) look.held = false;
      wake();
    };

    const onOrientation = event => {
      const s = settingsRef.current;
      if (!s.enableGyro || headRef.current?.active || reduce || event.gamma === null || event.beta === null) return;
      if (!tilt.ready) Object.assign(tilt, { gamma: event.gamma, beta: event.beta, ready: true });
      setLook((event.gamma - tilt.gamma) / 25, (event.beta - tilt.beta) / -25, true);
      wake();
    };

    const onClick = () => {
      const s = settingsRef.current;
      const request = window.DeviceOrientationEvent?.requestPermission;
      if (!s.enableGyro || tilt.asked || typeof request !== 'function') return;
      tilt.asked = true;
      request.call(window.DeviceOrientationEvent).catch(() => {});
    };

    const onVisibility = () => {
      last = 0;
      wake();
    };

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(container);
    const intersection = new IntersectionObserver(entries => {
      visible = entries.some(entry => entry.isIntersecting);
      if (visible) {
        last = 0;
        wake();
      }
    });
    intersection.observe(container);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousemove', onMouseLook);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    window.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('deviceorientation', onOrientation);
    window.addEventListener('click', onClick);
    document.documentElement.addEventListener('pointerleave', onPointerLeave);
    document.addEventListener('visibilitychange', onVisibility);
    headRef.current = {
      active: false,
      move: (nx, ny, near) => {
        if (reduce) return;
        setLook(nx * 1.3, ny * 1.3, true);
        eye.tf = EYE_DISTANCE * clamp(near, 0.6, 1.6);
        wake();
      },
      release: () => {
        eye.tf = EYE_DISTANCE;
        look.held = false;
        wake();
      }
    };
    resize();
    wakeRef.current = wake;
    const control = settingsRef.current.controlRef;
    if (control) control.current = { wake, sit: sitDown, rest, stand: standUp, focus: focusScreen, unfocus, approach, rise, turn, push, gaze, slide };

    return () => {
      if (control) control.current = null;
      cancelAnimationFrame(raf);
      window.clearTimeout(leaveTimer);
      wakeRef.current = null;
      headRef.current = null;
      resizeObserver.disconnect();
      intersection.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousemove', onMouseLook);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('deviceorientation', onOrientation);
      window.removeEventListener('click', onClick);
      document.documentElement.removeEventListener('pointerleave', onPointerLeave);
      document.removeEventListener('visibilitychange', onVisibility);
      [scene, light, bloomA, bloomB].forEach(target => gl.deleteTexture(target.texture));
      [sceneBuffer, bloomBufferA, bloomBufferB].forEach(buffer => gl.deleteFramebuffer(buffer));
      gl.deleteVertexArray(vao);
      [room, down, blur, composite].forEach(item => gl.deleteProgram(item.program));
      if (!canvas.isConnected) gl.getExtension('WEBGL_lose_context')?.loseContext();
    };
  }, [built]);

  useEffect(() => {
    wakeRef.current?.();
  });

  useEffect(() => {
    if (!enableWebcam) return undefined;
    const video = videoRef.current;
    if (!video) return undefined;
    let stopped = false;
    let stream = null;
    let timer = 0;
    let lost = 0;
    const smooth = { x: 0, y: 0, near: 1, ready: false };
    setStatus('loading');

    const run = async () => {
      try {
        const faceapi = await loadFaceApi();
        await faceapi.nets.tinyFaceDetector.loadFromUri(modelsPath);
        if (stopped) return;
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false
        });
        if (stopped) {
          stream.getTracks().forEach(track => track.stop());
          return;
        }
        video.srcObject = stream;
        await video.play();
        setStatus('searching');
        const options = new faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.45 });
        const detect = async () => {
          if (stopped) return;
          let result = null;
          try {
            result = await faceapi.detectSingleFace(video, options);
          } catch {
            result = null;
          }
          if (stopped) return;
          const head = headRef.current;
          if (result && head) {
            const box = result.box;
            const vw = video.videoWidth || 1;
            const vh = video.videoHeight || 1;
            const x = -((box.x + box.width / 2) / vw - 0.5) * 2;
            const y = -((box.y + box.height / 2) / vh - 0.5) * 2;
            const near = 0.32 / Math.max(0.08, box.width / vw);
            const k = smooth.ready ? 0.45 : 1;
            smooth.x += (x - smooth.x) * k;
            smooth.y += (y - smooth.y) * k;
            smooth.near += (near - smooth.near) * k;
            smooth.ready = true;
            lost = 0;
            head.active = true;
            head.move(smooth.x, smooth.y, smooth.near);
            setStatus('tracking');
          } else if (head && ++lost > 12 && head.active) {
            head.active = false;
            smooth.ready = false;
            head.release();
            setStatus('searching');
          }
          timer = window.setTimeout(detect, 40);
        };
        detect();
      } catch {
        if (!stopped) setStatus('blocked');
      }
    };
    run();

    return () => {
      stopped = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach(track => track.stop());
      video.srcObject = null;
      const head = headRef.current;
      if (head?.active) {
        head.active = false;
        head.release();
      }
    };
  }, [enableWebcam, modelsPath]);

  return (
    <div ref={containerRef} className={`grid-scan${className ? ` ${className}` : ''}`} style={style} {...rest}>
      <canvas ref={canvasRef} className="grid-scan-canvas" aria-hidden="true" />
      {enableWebcam && (
        <div className={showPreview ? 'grid-scan-preview' : 'grid-scan-hidden'}>
          <video ref={videoRef} className="grid-scan-video" muted playsInline />
          {showPreview && <span className="grid-scan-status">{STATUS_LABELS[status]}</span>}
        </div>
      )}
    </div>
  );
};

export default GridScan;
