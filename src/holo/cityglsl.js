// What every part of the city's drawing shares.
// Metres; the street lies this far below the office's floor.
export const ALTITUDE = 280;
export const G = -ALTITUDE;

export const random = seed => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// Photographed surfaces (public/textures/city: CC0, ambientCG), one to a layer of `uPhoto`; each is read as
// how much lighter or darker, and which way tinted, a spot is than the whole.
export const PHOTOS = ['brick', 'stone', 'concrete', 'tar', 'gravel', 'road', 'walk', 'grass'];
export const [BRICK, STONE, CONCRETE, TAR, GRAVEL, ROAD, WALK, GRASS] = PHOTOS.map((_, i) => i.toFixed(1));

export const COMMON = /* glsl */ `
  uniform float uScan;
  uniform float uTime;
  uniform highp sampler2DArray uPhoto;
  const vec3 MEAN[8] = vec3[8](vec3(0.370, 0.179, 0.115), vec3(0.747, 0.609, 0.422), vec3(0.490), vec3(0.0525, 0.0514, 0.0443), vec3(0.133, 0.1326, 0.111), vec3(0.198), vec3(0.324, 0.3035, 0.254), vec3(0.0573, 0.1082, 0.0185));
  vec3 photo(float layer, vec2 uv) { return texture(uPhoto, vec3(uv, layer)).rgb / MEAN[int(layer + 0.5)]; }
  // (smoothstep that may also run downwards.)
  // How much a surface mirrors, seen head on (0) to edge on (1).
  float edgeOn(vec3 look, vec3 n) { return pow(clamp(1.0 + dot(look, n), 0.0, 1.0), 5.0); }
  float ramp(float a, float b, float x) { float t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
  float h11(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
  float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
  }
  // The night sky over a big city: near black above, a dull glow along the horizon.
  vec3 skyAt(vec3 d) {
    float h = max(d.y, 0.0);
    vec3 c = mix(vec3(0.017, 0.022, 0.040), vec3(0.0025, 0.0045, 0.012), 1.0 - exp(-h * 3.6));
    c += vec3(0.062, 0.036, 0.020) * exp(-h * 13.0);
    return c;
  }
  // Haze: thicker low down, where the streets light it.
  vec3 hazed(vec3 c, vec3 p, vec3 eye) {
    vec3 v = p - eye;
    float d = length(v);
    float low = clamp(1.0 - (p.y + ${ALTITUDE.toFixed(1)}) / 260.0, 0.0, 1.0);
    float f = 1.0 - exp(-d * (0.00006 + 0.00008 * low) - d * d * 2.0e-8);
    vec3 haze = skyAt(vec3(v.x, 0.012 * d, v.z) / d) + vec3(0.050, 0.028, 0.012) * low * exp(-d * 0.0004);
    return mix(c, haze, f);
  }
  // How much of a repeating bar [a, b] (in cells) a pixel w cells wide covers.
  float bar(float x, float a, float b, float w) {
    w = max(w, 1e-4);
    vec2 t = vec2(x - 0.5 * w, x + 0.5 * w);
    vec2 s = floor(t) * (b - a) + clamp(fract(t) - a, 0.0, b - a);
    return clamp((s.y - s.x) / w, 0.0, 1.0);
  }
`;
export const OUT = /* glsl */ `
    gl_FragColor.rgb *= smoothstep(9.0, 10.0, uScan); // (as one comes in, its lights come up)
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
`;
export const EYE = 'vEye = (cameraPosition - modelMatrix[3].xyz) / modelMatrix[0][0];';
// The depth buffer cannot tell apart two walls 60 cm from each other half a mile away and also see a screw
// 6 cm from the eye. So it is shared out: the room keeps the near half, the city has the far half to itself,
// with a near plane of its own. The camera's matrix goes through shareDepth, the city's shaders end in DEEP.
// (Mirrors, whose clip planes bend the matrix, do without.)
export const shareDepth = m => {
  const e = m.elements;
  for (const i of [2, 6, 10, 14]) e[i] = 0.5 * e[i] - 0.5 * e[i + 1];
  return m;
};
export const unshareDepth = m => {
  const e = m.elements;
  for (const i of [2, 6, 10, 14]) e[i] = 2 * e[i] + e[i + 1];
  return m;
};
export const DEEP = /* glsl */ `
    if (projectionMatrix[0][2] == 0.0 && projectionMatrix[1][2] == 0.0 && abs(projectionMatrix[2][2]) < 1e-3) gl_Position.z = 0.5 * gl_Position.w + 0.5 * (6001.5 * gl_Position.w - 18000.0) / 5998.5;
`;
export const LAMPS = /* glsl */ `
  // Lamps every 32 m along both kerbs: the light that falls at (along, across).
  float lamps(float along, float across, float kerb, float w) {
    float a = abs(fract(along / 32.0) - 0.5) * 32.0;
    float d = abs(across) - kerb;
    float pool = 1.0 / (1.0 + (a * a + d * d) * 0.016);
    return mix(pool, 0.42 / (1.0 + d * d * 0.009), ramp(7.0, 32.0, w));
  }
  vec3 lampTint(float seed) { return seed > 0.7 ? vec3(1.0, 0.58, 0.26) : vec3(1.0, 0.80, 0.56); }
`;
// The pavement: flags five feet square, poured at different times, stained, dotted with old gum.
export const PAVING = /* glsl */ `
  vec3 paving(vec2 q) {
    vec2 flag = floor(q / 1.52);
    vec2 w = fwidth(q / 1.52) + 1e-4;
    float joint = min(1.0, bar(q.x / 1.52, 0.0, 0.018, w.x) + bar(q.y / 1.52, 0.0, 0.018, w.y));
    float run = h21(floor(q / vec2(9.1, 6.1)) + 3.0);
    vec3 c = vec3(0.205, 0.198, 0.184) * mix(0.80, 1.16, h21(flag)) * mix(0.82, 1.15, run);
    c *= mix(vec3(1.0), photo(${WALK}, q / 3.1), 0.55) * mix(vec3(1.0), photo(${WALK}, q.yx / 27.0 + 0.3), 0.75) * mix(vec3(1.0), photo(${CONCRETE}, q / 11.0), 0.5);
    vec2 g = q / 0.62, gi = floor(g);
    float gum = step(0.80, h21(gi)) * smoothstep(0.10, 0.06, length(fract(g) - 0.25 - 0.5 * vec2(h21(gi + 1.0), h21(gi + 2.0))));
    return c * (1.0 - 0.55 * joint) * (1.0 - 0.5 * gum);
  }
`;
