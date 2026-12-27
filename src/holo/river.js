/* The rivers seen close, through the telescope: waves of every length from swell to ripples, moving, with the
 * sky, the far shore's buildings and its lamps broken up in them. Waves too small for a pixel are not drawn but
 * blur what is mirrored, so nothing crawls. Needs COMMON, uLand and uChart. */
export const RIVER = /* glsl */ `
  float shoreAt(vec2 p) {
    vec2 at = (p - uChart.xy) / uChart.z;
    return at.x < 0.0 || at.y < 0.0 || at.x > 1.0 || at.y > 1.0 ? 1.0 : textureLod(uLand, at, 0.0).r;
  }
  // Smooth noise with its slope.
  vec3 swell(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0), du = 30.0 * f * f * (f * (f - 2.0) + 1.0);
    float a = h21(i), b = h21(i + vec2(1, 0)), c = h21(i + vec2(0, 1)), d = h21(i + vec2(1, 1));
    float k = a - b - c + d;
    return vec3(a + (b - a) * u.x + (c - a) * u.y + k * u.x * u.y, du * (vec2(b - a, c - a) + k * u.yx));
  }
  vec3 river(vec3 p, vec3 eye, vec3 v, float foot) {
    // The waves' slope here, and how much of it is finer than a pixel.
    vec2 q = p.xz, tilt = vec2(0.0);
    float size = 31.0, lost = 0.0;
    // Gusts roughen the water in patches; between them lie smoother slicks drawn out by the current.
    float gust = noise(p.xz * 0.011 + uTime * 0.006) * 0.65 + noise(vec2(p.x * 0.006 + p.z * 0.003, p.z * 0.03 - p.x * 0.012) + 9.0) * 0.55;
    mat2 facing = mat2(1.0);
    mat2 turn = mat2(0.80, 0.60, -0.60, 0.80);
    for (int i = 0; i < 8; i++) {
      float fi = float(i);
      float steep = (i < 2 ? 0.030 : 0.052) * (i < 3 ? 1.0 : 0.35 + 1.1 * gust);
      float seen = 1.0 - ramp(0.16, 0.6, foot / size);
      lost += steep * steep * (1.0 - seen);
      if (seen > 0.0) {
        float pace = sqrt(1.56 * size) / size * uTime * 0.7;
        vec2 w = q / size * vec2(1.0, 0.62);
        vec3 one = swell(w + vec2(pace, 0.13 * pace)), two = swell(w * 1.31 + vec2(-0.55 * pace, 0.7 * pace) + 17.0 * fi);
        // (Crests are narrower than troughs.)
        vec2 g = (one.yz * (0.45 + 1.1 * one.x) + two.yz * (0.45 + 1.1 * two.x)) * vec2(1.0, 0.62);
        tilt += facing * g * steep * seen;
        q += g * size * 0.07;
      }
      q = turn * q; facing = facing * transpose(turn);
      size *= 0.5;
    }
    vec3 n = normalize(vec3(-tilt.x, 1.0, -tilt.y));
    vec3 r = reflect(v, n);
    r.y = abs(r.y) + 0.004;
    float blur = 2.0 * sqrt(lost);
    float lean = clamp(-dot(v, n), 0.0, 1.0);
    float mirrored = 0.02 + 0.98 * pow(1.0 - lean, 5.0) / (1.0 + 4.0 * blur);
    // Where the mirrored ray reaches the other shore.
    vec2 way = normalize(r.xz);
    float far = 50.0, before = 0.0, was = shoreAt(p.xz);
    for (int k = 0; k < 11; k++) {
      float here = shoreAt(p.xz + way * far);
      if (here > 0.5) { far = mix(before, far, clamp((0.5 - was) / max(here - was, 0.01), 0.0, 1.0)); break; }
      was = here; before = far; far = far * 1.33 + 20.0;
    }
    far = max(far, 12.0);
    vec2 shore = p.xz + way * far - eye.xz;
    float s = atan(shore.y, shore.x) * length(eye.xz + shore - eye.xz);
    float up = r.y / max(length(r.xz), 0.05) * far;
    float soft = blur * far;
    // Buildings against the sky, some of their windows lit.
    float block = s / 38.0, cell = floor(block);
    float edge = ramp(0.0, 0.10 + soft / 38.0, min(fract(block), 1.0 - fract(block)));
    float tall = mix(16.0, 12.0 + 95.0 * pow(h11(cell + 3.0), 3.0) + 14.0 * h11(cell + 31.0), edge);
    float wall = 1.0 - ramp(tall - 2.0 - soft * 0.7, tall + 2.0 + soft * 0.7, up);
    float open = 1.0 - ramp(2.0, 9.0, soft);
    vec2 pane = vec2(s / 3.4, up / 3.3);
    float lit = mix(0.17, step(0.83, h21(floor(pane) + cell * 7.0)) * bar(pane.x, 0.2, 0.8, 0.3) * bar(pane.y, 0.25, 0.8, 0.3) * 1.6, open);
    vec3 warm = mix(vec3(1.0, 0.70, 0.40), vec3(0.85, 0.92, 1.0), step(0.7, h11(cell + 77.0)));
    vec3 seenThere = mix(skyAt(r) * 1.25, vec3(0.020, 0.017, 0.018) + warm * lit * 0.42 * (0.4 + h11(cell + 51.0)), wall);
    // The lamps along the water.
    float post = floor(s / 24.0);
    for (float j = -1.0; j < 1.5; j++) {
      float id = post + j;
      vec3 tone = mix(vec3(1.0, 0.62, 0.28), vec3(0.90, 0.95, 1.0), step(0.62, h11(id + 5.0)));
      if (h11(id + 91.0) > 0.94) tone = h11(id) > 0.5 ? vec3(0.55, 0.09, 0.05) : vec3(0.10, 0.50, 0.28);
      float wide = 2.2 + soft * 0.35, high = 5.0 + soft * 0.9 + far * 0.012;
      vec2 off = vec2(s - (id + 0.5 + 0.6 * (h11(id + 13.0) - 0.5)) * 24.0, up - 7.0 - 5.0 * h11(id + 23.0)) / vec2(wide, high);
      seenThere += tone * exp(-dot(off, off)) * (0.35 + h11(id + 41.0)) * 4.2 * (2.2 / wide);
    }
    // What light the water itself gives back: hardly any, and greenish.
    vec3 body = vec3(0.0035, 0.0062, 0.0060) * (1.0 + 1.5 * clamp(tilt.x + tilt.y, -0.5, 1.0));
    return mix(body, seenThere, mirrored);
  }
`;
