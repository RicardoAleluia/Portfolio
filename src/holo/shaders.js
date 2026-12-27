// Holographic shaders shared by the robot and every showcase object.
// vHeight is the world height used by the bottom-up "materialize" reveal (mirrored for reflections).

export const VERT = `
uniform float uFloor;
uniform float uMirror;
varying vec3 vNormalW;
varying vec3 vViewDir;
varying float vHeight;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vNormalW = mat3(modelMatrix) * normal;
  vViewDir = cameraPosition - w.xyz;
  vHeight = uMirror > 0.5 ? 2.0 * uFloor - w.y : w.y;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

export const SHELL_FRAG = `
uniform vec3 uColor;
uniform float uTime;
uniform float uReveal;
uniform float uOpacity;
uniform float uBase;
uniform float uFres;
varying vec3 vNormalW;
varying vec3 vViewDir;
varying float vHeight;
float hash(float n) { return fract(sin(n) * 43758.5453); }
void main() {
  float edge = uReveal - vHeight;
  if (edge < 0.0) discard;
  float facing = abs(dot(normalize(vNormalW), normalize(vViewDir)));
  float fres = pow(1.0 - facing, 2.0) * uFres;
  float lines = 0.55 + 0.45 * sin(vHeight * 260.0 - uTime * 5.0);
  float band = pow(fract(vHeight * 1.6 - uTime * 0.35), 14.0);
  float glitch = step(0.985, hash(floor(uTime * 18.0) + floor(vHeight * 40.0)));
  float rim = exp(-edge * 60.0);
  float a = (uBase + fres) * lines + band * 0.3 + glitch * 0.25;
  vec3 col = uColor * (0.6 + fres * 0.8 + band) + vec3(rim);
  gl_FragColor = vec4(col, clamp((a + rim) * uOpacity, 0.0, 1.0));
}`;

export const LINE_FRAG = `
uniform vec3 uColor;
uniform float uTime;
uniform float uReveal;
uniform float uOpacity;
uniform float uBase;
varying float vHeight;
void main() {
  float edge = uReveal - vHeight;
  if (edge < 0.0) discard;
  float lines = 0.6 + 0.4 * sin(vHeight * 260.0 - uTime * 5.0);
  float rim = exp(-edge * 60.0);
  gl_FragColor = vec4(uColor + vec3(rim), clamp((uBase * lines + rim) * uOpacity, 0.0, 1.0));
}`;

export const SCREEN_FRAG = `
uniform vec3 uColor;
uniform float uTime;
uniform float uReveal;
uniform float uOpacity;
uniform sampler2D uMap;
uniform vec2 uScroll;
varying float vHeight;
varying vec2 vUv;
void main() {
  if (uReveal - vHeight < 0.0) discard;
  vec4 tex = texture2D(uMap, fract(vUv + uScroll));
  float lines = 0.75 + 0.25 * sin(vHeight * 300.0 - uTime * 6.0);
  gl_FragColor = vec4(uColor * 0.5 + tex.rgb * uColor, clamp((0.08 + tex.a) * lines * uOpacity, 0.0, 1.0));
}`;

export const SCREEN_VERT = `
uniform float uFloor;
uniform float uMirror;
varying float vHeight;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vHeight = uMirror > 0.5 ? 2.0 * uFloor - w.y : w.y;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

export const PORTAL_VERT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

export const PORTAL_FRAG = `
uniform float uFill;
uniform vec3 uColor;
uniform float uTime;
uniform float uOpacity;
uniform vec2 uSize;
varying vec2 vUv;
void main() {
  vec2 q = (vUv - 0.5) * uSize;
  vec2 gap = uSize * 0.5 - abs(q);
  float dist = min(gap.x, gap.y);
  float frame = exp(-dist * 160.0) + exp(-dist * 28.0) * 0.22;
  float corner = step(uSize.x * 0.5 - 0.08, abs(q.x)) * step(uSize.y * 0.5 - 0.08, abs(q.y)) * exp(-dist * 50.0);
  float ang = atan(q.y, q.x);
  float swirl = pow(0.5 + 0.5 * sin(length(q) * 28.0 - uTime * 4.0 + ang * 3.0), 6.0);
  float membrane = swirl * 0.05 * smoothstep(0.0, 0.25, dist);
  float dash = step(0.5, fract((q.x + q.y) * 6.0 - uTime * 0.5));
  float glow = frame * (0.7 + 0.3 * dash) + corner * 0.8;
  // Opaque blue membrane: hides what lies beyond the portal until the camera passes through.
  float ripple = pow(0.5 + 0.5 * sin(length(q) * 14.0 - uTime * 2.5 + ang * 2.0), 3.0);
  float grain = fract(sin(dot(floor(q * 160.0), vec2(12.9898, 78.233)) + floor(uTime * 12.0)) * 43758.5453);
  vec3 deep = mix(vec3(0.015, 0.05, 0.11), uColor * 0.32, 0.35 + 0.25 * ripple + grain * 0.06);
  vec3 col = deep + uColor * (glow * 1.6 + membrane * 4.0 + ripple * 0.05);
  float a = clamp(uFill + glow, 0.0, 1.0) * uOpacity;
  gl_FragColor = vec4(col, a);
}`;

export const PARTICLE_VERT = `
uniform float uSize;
uniform float uPixel;
attribute float aSeed;
varying float vSeed;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uSize * uPixel / max(0.05, -mv.z);
  vSeed = aSeed;
}`;

export const PARTICLE_FRAG = `
uniform vec3 uColor;
uniform float uOpacity;
uniform float uTime;
varying float vSeed;
void main() {
  float d = length(gl_PointCoord - 0.5);
  if (d > 0.5) discard;
  float a = smoothstep(0.5, 0.0, d);
  float twinkle = 0.6 + 0.4 * sin(uTime * 10.0 + vSeed * 40.0);
  gl_FragColor = vec4(uColor + vec3(a * 0.4), a * uOpacity * twinkle);
}`;

// Particles that belong to a hologram: same reveal / colour / opacity uniforms as the shells.
export const DOT_VERT = `
uniform float uFloor;
uniform float uMirror;
uniform float uPixel;
uniform float uTime;
attribute float aSize;
attribute float aSeed;
varying float vHeight;
varying float vSeed;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vHeight = uMirror > 0.5 ? 2.0 * uFloor - w.y : w.y;
  vSeed = aSeed;
  vec4 mv = viewMatrix * w;
  gl_Position = projectionMatrix * mv;
  gl_PointSize = aSize * uPixel / max(0.05, -mv.z);
}`;

export const DOT_FRAG = `
uniform vec3 uColor;
uniform float uTime;
uniform float uReveal;
uniform float uOpacity;
varying float vHeight;
varying float vSeed;
void main() {
  if (uReveal - vHeight < 0.0) discard;
  float d = length(gl_PointCoord - 0.5);
  if (d > 0.5) discard;
  float a = smoothstep(0.5, 0.0, d);
  float twinkle = 0.55 + 0.45 * sin(uTime * (2.0 + vSeed * 4.0) + vSeed * 40.0);
  gl_FragColor = vec4(uColor + vec3(a * a * 0.6), clamp(a * twinkle * uOpacity, 0.0, 1.0));
}`;

// Walls of the room once it unfolds: they look like the floor outside (the same dim grid, no
// holographic glow), so once they lie flat they simply become part of it.
export const WALL_VERT = `
varying vec2 vUv;
varying vec3 vWorld;
void main() {
  vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

export const WALL_FRAG = `
uniform vec3 uLine;
uniform vec2 uSize;
uniform float uCell;
uniform float uOpacity;
uniform float uCamZ;
varying vec2 vUv;
varying vec3 vWorld;
float gridLine(vec2 p, float cell) {
  vec2 q = p / cell;
  vec2 g = abs(fract(q - 0.5) - 0.5) / max(fwidth(q), vec2(1e-4));
  return 1.0 - min(min(g.x, g.y), 1.0);
}
void main() {
  vec2 p = vUv * uSize;
  float grid = max(gridLine(p, uCell) * 0.75, gridLine(p, uCell * 4.0));
  float dist = max(0.0, -vWorld.z - uCamZ);
  float fade = exp(-dist * 0.3);
  vec3 col = mix(vec3(0.02, 0.025, 0.03), uLine, grid);
  float a = mix(0.5, 0.9, grid) * fade;
  gl_FragColor = vec4(col, clamp(a * uOpacity, 0.0, 1.0));
}`;
// A brand mark as a hologram that keeps its own colours (e.g. the Lusora logo).
// uLuma: take alpha from brightness (logo on black, e.g. a JPEG) instead of the alpha channel.
// uCrop: uv offset (xy) and scale (zw), to cut one part out of a bigger image.
export const MARK_FRAG = `
uniform vec3 uColor;
uniform float uTime;
uniform float uReveal;
uniform float uOpacity;
uniform sampler2D uMap;
uniform float uLuma;
uniform vec4 uCrop;
uniform float uLayer;
varying float vHeight;
varying vec2 vUv;
void main() {
  if (uReveal - vHeight < 0.0) discard;
  vec4 tex = texture2D(uMap, uCrop.xy + vUv * uCrop.zw);
  float luma = max(tex.r, max(tex.g, tex.b));
  float a = mix(tex.a, smoothstep(0.18, 0.75, luma), uLuma);
  if (a < 0.01) discard;
  float lines = 0.8 + 0.2 * sin(vHeight * 300.0 - uTime * 6.0);
  float band = pow(fract(vHeight * 1.6 - uTime * 0.35), 14.0);
  vec3 col = tex.rgb * (1.1 + band * 0.6) + uColor * (0.08 + band * 0.25);
  gl_FragColor = vec4(col, clamp(a * lines * uOpacity * uLayer, 0.0, 1.0));
}`;

// --- After the hologram forms, a second scan line turns it into a solid, textured object. ----
// Lit by a fixed key light + sky fill, with a procedural grain in object space (it doesn't swim
// when the object turns), a little specular, a faint holographic rim, and a glowing scan edge.
export const SOLID_VERT = `
varying vec3 vNormalW;
varying vec3 vViewDir;
varying vec3 vLocal;
varying float vHeight;
varying vec2 vUv;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vNormalW = mat3(modelMatrix) * normal;
  vViewDir = cameraPosition - w.xyz;
  vLocal = position;
  vUv = uv;
  vHeight = w.y;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const NOISE = `
float hash3(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float noise3(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y),
    f.z
  );
}`;

// uStyle: 0 = lit surface, 1 = self-lit (lamps, sparks, nodes).
// uGrain: texture frequency (object units); uNoise: how strong that grain is (0 = clean);
// uShine: 0 matte (fabric) .. 1 glossy; uMetal: reflects a studio environment (white metal).
// uHasMap: a printed surface (e.g. the business card's face) taken from uMap.
export const SOLID_FRAG = `
uniform vec3 uBase;
uniform vec3 uGlow;
uniform float uStyle;
uniform float uGrain;
uniform float uNoise;
uniform float uShine;
uniform float uMetal;
uniform float uHasMap;
uniform sampler2D uMap;
uniform float uSolidReveal;
varying vec3 vNormalW;
varying vec3 vViewDir;
varying vec3 vLocal;
varying float vHeight;
varying vec2 vUv;
${NOISE}
void main() {
  float edge = uSolidReveal - vHeight;
  if (edge < 0.0) discard;
  vec3 n = normalize(vNormalW);
  if (!gl_FrontFacing) n = -n;
  vec3 v = normalize(vViewDir);
  vec3 l = normalize(vec3(-0.35, 0.85, 0.55));
  float diff = max(dot(n, l), 0.0);
  float sky = 0.5 + 0.5 * n.y;
  float grain = noise3(vLocal * uGrain) * 0.6 + noise3(vLocal * uGrain * 3.7) * 0.4;
  vec3 albedo = uBase * (1.0 + uNoise * (2.0 * grain - 1.0));
  vec3 h = normalize(l + v);
  float spec = pow(max(dot(n, h), 0.0), mix(10.0, 120.0, uShine)) * mix(0.05, 0.9, uShine);
  float fres = pow(1.0 - abs(dot(n, v)), 3.0);
  vec3 lit = albedo * (0.16 + 0.3 * sky + 0.8 * diff) + vec3(spec) + uGlow * fres * 0.3;
  // Metal: a soft studio environment (bright above, dark floor below, a cool horizon band).
  vec3 r = reflect(-v, n);
  vec3 env = mix(vec3(0.06, 0.07, 0.09), vec3(1.0, 1.02, 1.06), smoothstep(-0.25, 0.65, r.y));
  env += uGlow * 0.18 * pow(1.0 - abs(r.y), 6.0);
  vec3 metal = albedo * env * (0.55 + 0.45 * diff) + vec3(spec) * 1.3 + uGlow * fres * 0.25;
  lit = mix(lit, metal, uMetal);
  if (uHasMap > 0.5) {
    vec3 print = texture2D(uMap, vUv).rgb;
    lit = print * (0.82 + 0.28 * diff) + vec3(spec) * 0.35 + uGlow * fres * 0.2;
  }
  vec3 col = mix(lit, uBase * (1.2 + 0.3 * grain) + uGlow * fres * 0.4, uStyle);
  col += uGlow * exp(-edge * 90.0) * 1.6;
  gl_FragColor = vec4(col, 1.0);
}`;

// The solid version of a brand mark: opaque cut-out in its own colours. Back layers are darker,
// so the stacked symbol reads as a thick object with sides.
export const SOLID_MARK_FRAG = `
uniform vec3 uGlow;
uniform sampler2D uMap;
uniform float uLuma;
uniform vec4 uCrop;
uniform float uLayer;
uniform float uSolidReveal;
varying float vHeight;
varying vec2 vUv;
void main() {
  float edge = uSolidReveal - vHeight;
  if (edge < 0.0) discard;
  vec4 tex = texture2D(uMap, uCrop.xy + vUv * uCrop.zw);
  float luma = max(tex.r, max(tex.g, tex.b));
  float a = mix(tex.a, smoothstep(0.18, 0.75, luma), uLuma);
  if (a < 0.5) discard;
  vec3 col = tex.rgb * (uLayer > 0.99 ? 1.15 : 0.5);
  col += uGlow * exp(-edge * 90.0) * 1.6;
  gl_FragColor = vec4(col, 1.0);
}`;