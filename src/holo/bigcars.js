// The parts of nearcars.js that only the lorry and the bus have.
const f = v => (Number.isInteger(v) ? `${v}.0` : String(v));

// The bus's sign: letters of 5 by 6 lamps, thirty bits each.
const LETTERS = {
  ' ': '000000000000000000000000000000', 4: '001100101010010111110001000010', 2: '011101000100010001000100011111',
  M: '100011101110101101011000110001', I: '011100010000100001000010001110', D: '111101000110001100011000111110',
  T: '111110010000100001000010000100', O: '011101000110001100011000101110', W: '100011000110101101011101110001', N: '100011100110101100111000110001'
};
const SIGN = '42 MIDTOWN';

export const BIG = {
  truck: {
    before: '',
    // Behind the cab: the body of the lorry, and under it the frame, the tank and the bumper.
    start: /* glsl */ `else if (p.x < 1.47 && p.y > 0.915) {
      float sides = step(0.6, abs(m.z)), doors = step(m.x, -0.6), front = step(0.6, m.x), top = step(0.7, m.y);
      base = vec3(0.58, 0.575, 0.55); rough = 0.5; coat = 0.16; shade = 1.0;
      float s2 = fract(seed * 5.3), s3 = fract(seed * 11.9);
      vec3 mark = s3 < 0.3 ? vec3(0.02, 0.09, 0.30) : s3 < 0.55 ? vec3(0.34, 0.03, 0.02) : s3 < 0.8 ? vec3(0.02, 0.17, 0.10) : vec3(0.50, 0.21, 0.01);
      if (sides > 0.5) {
        // Sheets of aluminium, riveted along their edges; the firm's colours over them.
        if (s2 > 0.3) {
          float wave = p.y - 1.72 - 0.36 * sin((p.x + 3.6) * 0.62);
          base = mix(base, mark, over(max(wave, -wave - 0.52 - 0.10 * (p.x + 3.6)), px));
          base = mix(base, mark * 0.4 + 0.18, over(max(wave - 0.13, 0.07 - wave), px));
          // (Its mark: three slanting bars, each longer than the last.)
          vec2 at2 = vec2((p.x + 2.55) * sign(p.z) - (p.y - 2.45) * 0.45, p.y - 2.45);
          for (int i = 0; i < 3; i++) base = mix(base, i == 1 ? mark * 0.4 + 0.18 : mark, over(max(abs(at2.x - float(i) * 0.20 + 0.20) - 0.070, abs(at2.y + 0.05 * float(2 - i)) - 0.12 - 0.05 * float(i)), px));
        }
        float sheet = abs(fract((p.x + 3.6) / 0.61 + 0.5) - 0.5) * 0.61;
        base *= 1.0 - 0.55 * over(sheet - 0.0025, px);
        base *= 1.0 - 0.10 * over(abs(sheet - 0.02) - 0.02, px);
        vec2 stud = vec2(sheet - 0.018, (fract(p.y / 0.075) - 0.5) * 0.075);
        float rivet = over(length(stud) - 0.0055, px) * smoothstep(0.02, 0.005, px);
        base = mix(base, base * 1.25, rivet); m = normalize(m + vec3(stud.x, stud.y, 0.0) * 90.0 * rivet);
        // (Thin sheet is never quite flat.)
        m = normalize(m + vec3(noise(p.xy * 3.1 + seed * 50.0) - 0.5, noise(p.xy * 2.7 + 9.0 + seed * 50.0) - 0.5, 0.0) * 0.035);
      }
      if (doors > 0.5) {
        float slat = fract((p.y - 1.06) / 0.265) * 0.265, frame = max(a - 0.98, max(p.y - 2.86, 1.05 - p.y));
        if (frame < 0.0) {
          base *= 0.93; base *= 1.0 - 0.75 * over(min(slat, 0.265 - slat) - 0.004, px);
          m = normalize(m + vec3(0.0, 0.10 * (slat / 0.265 - 0.5), 0.0));
          float hinge = max(abs(abs(a - 0.45) - 0.45) - 0.028, abs(slat - 0.132) - 0.05);
          base = mix(base, vec3(0.28), over(hinge, px));
          float bolt = min(max(a - 0.16, abs(p.y - 1.20) - 0.022), max(abs(p.z - 0.05) - 0.028, abs(p.y - 1.17) - 0.085));
          base = mix(base, vec3(0.22), over(bolt, px)); rough = mix(rough, 0.25, over(bolt, px));
          if (s2 > 0.3) base = mix(base, mark, over(max(abs(abs(p.z + (p.y - 2.12) * 0.45) - 0.12) - 0.07, abs(p.y - 2.12) - 0.20), px) * (1.0 - over(min(slat, 0.265 - slat) - 0.004, px)));
        } else { base = vec3(0.40, 0.41, 0.42); base *= 1.0 - 0.8 * over(abs(frame) - 0.006, px); }
      }
      // Rails and corner posts of bare aluminium.
      float rail = min(min(p.y - 0.92, 3.06 - p.y), sides > 0.5 ? min(p.x + 3.6, 1.46 - p.x) : 1.09 - a) - 0.065;
      float bare = over(rail, px) * (1.0 - top);
      base = mix(base, vec3(0.40, 0.41, 0.425), bare); rough = mix(rough, 0.30, bare);
      base *= 1.0 - 0.6 * over(abs(rail) - 0.003, px) * (1.0 - top);
      if (top > 0.5) { base = vec3(0.42, 0.42, 0.41) * (0.75 + 0.3 * noise(p.xz * 2.3 + seed * 30.0)); base *= 1.0 - 0.3 * over(abs(fract((p.x + 3.6) / 0.61 + 0.5) - 0.5) * 0.61 - 0.012, px); rough = 0.6; coat = 0.25; }
      // Red and white tape along the foot, and the lamps every tall lorry carries.
      float run = sides > 0.5 ? p.x : p.z;
      float tape = over(max(abs(p.y - 0.955) - 0.024, 0.0), px) * step(0.5, sides + doors) * step(0.32, fract(run / 0.92));
      vec3 band = mix(vec3(0.55, 0.012, 0.010), vec3(0.62), step(0.66, fract(run / 0.92)));
      base = mix(base, band, tape); glow += band * tape * 0.05;
      float lamp1 = min(a > 0.6 ? length(vec2((a - 1.0) * 0.45, p.y - 3.005)) : 9.0, length(vec2((abs(a - 0.12) < 0.06 || a < 0.0 ? (a - 0.17) : a) * 0.45, p.y - 3.005))) - 0.017;
      lamp1 = min(lamp1, length(vec2(a * 0.45, p.y - 3.005)) - 0.017);
      float small = over(lamp1, px) * max(doors, front);
      vec3 hue = doors > 0.5 ? vec3(1.0, 0.03, 0.012) : vec3(1.0, 0.42, 0.03);
      if (sides > 0.5) { small = over(length(vec2((min(p.x + 3.48, 1.34 - p.x)) * 0.5, p.y - 3.005)) - 0.015, px); hue = p.x < 0.0 ? vec3(1.0, 0.03, 0.012) : vec3(1.0, 0.42, 0.03); }
      base = mix(base, hue * 0.25, small); glow += hue * 1.6 * vCar.z * small;
      // Rain and soot run down from the roof.
      float dirt = (1.0 - top) * (0.5 * smoothstep(1.7, 0.92, p.y) + 0.35 * noise(vec2(run * 9.0, p.y * 0.7) + seed * 70.0) * smoothstep(1.6, 3.0, p.y)) * (0.4 + 0.6 * noise(vec2(run, p.y) * 3.0 + seed * 20.0));
      base = mix(base, vec3(0.10, 0.09, 0.078), dirt * 0.55); coat *= 1.0 - 0.6 * dirt;
    } else if (p.x < 1.36 && p.y < 0.945) {
      base = vec3(0.016); rough = 0.7; coat = 0.15; shade *= 0.55;
      if (p.x > 0.12 && p.x < 1.08 && a > 0.54) { base = vec3(0.34, 0.35, 0.36); rough = 0.32; coat = 0.8; shade *= 1.6; base *= 1.0 - 0.85 * over(min(abs(p.x - 0.36), abs(p.x - 0.84)) - 0.022, px); }
      if (p.x < -3.38) {
        shade = 1.0; base = vec3(0.07);
        float at1 = p.y - 0.53;
        if (m.x < -0.5 && abs(at1) < 0.09) {
          float stripes = step(0.5, fract((a + p.y) / 0.16));
          base = mix(vec3(0.55, 0.015, 0.012), vec3(0.6), stripes) * step(a, 0.56) + vec3(0.03) * step(0.56, a);
          float red = length(vec2(a - 0.70, at1)) - 0.052, amber = length(vec2(a - 0.84, at1)) - 0.052, white = length(vec2(a - 0.96, at1)) - 0.038;
          float cells = 0.6 + 0.4 * bar(p.z / 0.014, 0.0, 0.5, px / 0.014) * bar(p.y / 0.014, 0.0, 0.5, px / 0.014);
          base = mix(base, vec3(0.16, 0.004, 0.004), over(red, px)); glow += vec3(1.0, 0.03, 0.012) * over(red, px) * cells * vCar.z * (0.7 + 3.2 * vCar.y);
          base = mix(base, vec3(0.20, 0.07, 0.004), over(amber, px)); base = mix(base, vec3(0.32), over(white, px));
          coat = 0.8 * step(min(red, min(amber, white)), 0.0) + 0.2; rough = 0.25;
          if (abs(p.z) < 0.17) { base = vec3(0.62, 0.58, 0.46) * (1.0 - 0.8 * step(abs(at1), 0.035) * step(0.35, fract(p.z / 0.036)) * step(abs(p.z), 0.126)); }
        }
      }
    } `
  },
  bus: {
    before: /* glsl */ `
  const int LETTER[${SIGN.length}] = int[${SIGN.length}](${[...SIGN].map(c => parseInt([...LETTERS[c]].reverse().join(''), 2)).join(', ')});
  // The sign over the windscreen: how lit the lamp at this place is (u from 0 to 1 along it, v up).
  float lettering(vec2 at, float w) {
    vec2 q = vec2(at.x * ${f(SIGN.length * 6 - 1)}, (1.0 - at.y) * 6.0);
    ivec2 i = ivec2(floor(q));
    if (q.x < 0.0 || q.y < 0.0 || i.x >= ${SIGN.length * 6 - 1} || i.y > 5) return 0.0;
    int col = i.x % 6;
    if (col == 5) return 0.0;
    float on = float((LETTER[i.x / 6] >> (i.y * 5 + col)) & 1);
    return on * mix(1.0 - smoothstep(0.34, 0.46, length(fract(q) - 0.5)), 0.6, smoothstep(0.25, 0.8, w));
  }`,
    body: /* glsl */ `
      float sides = step(0.6, abs(m.z)), kerb = step(0.0, p.z), casing = step(1.335, a) * step(1.9, p.y);
      base = vec3(0.56, 0.57, 0.585); rough = 0.24; coat = 0.8; shade = mix(0.35, 1.0, smoothstep(0.25, 0.75, p.y));
      base = mix(base, vec3(0.018, 0.075, 0.25), over(abs(p.y - 0.86) - 0.25, px));
      base = mix(base, vec3(0.62, 0.42, 0.03), over(abs(p.y - 1.125) - 0.014, px));
      base = mix(base, vec3(0.018, 0.075, 0.25), over(2.86 - p.y, px) * over(p.y - 3.0, px));
      if (casing > 0.5) { base = m.x < -0.6 ? vec3(0.02) : vec3(0.014); rough = m.x < -0.6 ? 0.04 : 0.4; coat = m.x < -0.6 ? 2.5 : 0.4; }
      else if (sides > 0.5 && p.y > 0.3 && p.y < 2.9) {
        // Windows, and on the kerb side two double doors.
        float at1 = abs(p.x - 5.10) < abs(p.x + 0.35) ? p.x - 5.10 : p.x + 0.35, half1 = abs(p.x - 5.10) < abs(p.x + 0.35) ? 0.50 : 0.62;
        float door = kerb > 0.5 ? abs(at1) - half1 : 9.0;
        float u = (fract((p.x + 5.25) / 1.42) - 0.5) * 1.42;
        float d = box(vec3(u, p.y - 1.90, 0.0), vec3(0.655, 0.66, 1.0), 0.09);
        if (p.x < -5.25 || p.x > 4.69) d = 9.0;
        if (kerb < 0.5) d = min(d, box(vec3(p.x - 5.22, p.y - 1.84, 0.0), vec3(0.42, 0.62, 1.0), 0.10));
        d = max(d, 0.07 - door);
        float rubber = over(d, px); glass = over(d + 0.028, px);
        base = mix(base, vec3(0.008), rubber); rough = mix(rough, 0.35, rubber); coat = mix(coat, 0.5, rubber);
        float slide = over(abs(p.y - 2.20) - 0.013, px) * glass; glass -= slide; base = mix(base, vec3(0.06), slide);
        // The strip between the windows is black glass too, so they read as one band.
        float band = over(abs(p.y - 1.90) - 0.69, px) * step(-5.3, p.x) * step(p.x, 5.68) * (1.0 - rubber) * step(0.07, door);
        base = mix(base, vec3(0.010), band); rough = mix(rough, 0.10, band);
        if (door < 0.08) {
          float hole = max(door, abs(p.y - 1.51) - 1.13), leaf = abs(abs(at1) - half1 * 0.5);
          float pane = box(vec3(leaf, p.y - 1.53, 0.0), vec3(half1 * 0.5 - 0.055, 1.03, 1.0), 0.05);
          base = mix(base, vec3(0.020), over(hole, px)); rough = mix(rough, 0.45, over(hole, px)); coat = mix(coat, 0.4, over(hole, px));
          glass = over(pane, px);
          base *= 1.0 - 0.9 * over(min(abs(at1), abs(hole)) - 0.006, px);
          float grab = max(abs(abs(at1) - 0.085) - 0.014, abs(p.y - 1.45) - 0.45);
          glass *= 1.0 - over(grab, px); base = mix(base, vec3(0.55, 0.38, 0.03), over(grab, px));
          float sill = over(abs(p.y - 0.36) - 0.02, px) * step(door, 0.0); base = mix(base, vec3(0.55, 0.42, 0.03), sill);
        }
        // Panels below, a flap for the fuel, a lamp and a reflector here and there.
        float seam = min(abs(fract((p.x + 5.25) / 1.42 + 0.5) - 0.5) * 1.42, 9.0) + step(1.10, p.y) * step(p.y, 2.6);
        seam = min(seam, abs(p.y - 0.60) + step(door, 0.0));
        seam = min(seam, abs(box(vec3(p.x + 4.75, p.y - 0.88, 0.0), vec3(0.34, 0.20, 1.0), 0.03)));
        if (p.x < -4.0) seam = min(seam, abs(p.y - 0.92 - 0.0) * 4.0);
        base *= 1.0 - 0.80 * over(seam - 0.003, px) * (1.0 - rubber) * (1.0 - band) * step(0.02, door);
        float side1 = max(abs(abs(p.x - 0.6) - 1.95) - 0.05, abs(p.y - 0.70) - 0.014);
        base = mix(base, vec3(0.30, 0.10, 0.006), over(side1, px)); glow += vec3(1.0, 0.42, 0.03) * 0.9 * vCar.z * over(side1, px);
      }
      if (m.x > 0.5 && p.x > 5.4 && casing < 0.5) {
        float d = smax(a - 1.13, abs(p.y - 1.88) - 0.66, 0.16);
        float board = smax(a - 1.02, abs(p.y - 2.755) - 0.135, 0.05);
        float black = over(min(d - 0.05, board - 0.05), px);
        base = mix(base, vec3(0.008), black); rough = mix(rough, 0.07, black); coat = mix(coat, 1.0, black);
        glass = over(d, px) * (1.0 - over(a - 0.011, px));
        vec2 s = vec2(-p.z / 1.80 + 0.5, (p.y - 2.755) / 0.175 + 0.5);
        glow += vec3(1.0, 0.44, 0.045) * 2.6 * lettering(s, px * 33.0) * over(board, px) * vCar.z;
        // Wipers, one for each half.
        vec2 w = vec2(a - 0.10, p.y - 1.27); float arm = max(abs(w.y - w.x * 0.16) - 0.010, abs(w.x - 0.42) - 0.42);
        glass *= 1.0 - over(arm, px); base = mix(base, vec3(0.01), over(arm, px));
        // Lamps in their black surrounds.
        float nest = box(vec3(a - 0.90, p.y - 0.80, 0.0), vec3(0.24, 0.12, 1.0), 0.09);
        base = mix(base, vec3(0.014), over(nest, px)); rough = mix(rough, 0.15, over(nest, px));
        float eye = min(length(vec2(a - 0.80, p.y - 0.80)), length(vec2(a - 1.00, p.y - 0.80))) - 0.078;
        base = mix(base, vec3(0.34), over(eye, px)); base *= 1.0 - 0.6 * over(abs(eye + 0.012) - 0.004, px); coat = mix(coat, 1.0, over(eye, px));
        glow += vec3(1.0, 0.94, 0.82) * 6.0 * vCar.z * over(eye + 0.02, px) * exp(-pow(max(0.0, eye + 0.078) / 0.05, 2.0));
        float turnLamp = length(vec2((a - 1.17) * 1.4, p.y - 1.04)) - 0.035;
        base = mix(base, vec3(0.32, 0.12, 0.008), over(turnLamp, px));
        float bumper = over(p.y - 0.57, px); base = mix(base, vec3(0.018), bumper); rough = mix(rough, 0.5, bumper); coat = mix(coat, 0.25, bumper);
        base *= 1.0 - 0.8 * over(min(abs(p.y - 0.57), abs(p.y - 1.17)) - 0.004, px);
        float mark1 = min(length(vec2(a - 0.95, p.y - 3.0)), min(length(vec2(a - 0.16, p.y - 3.0)), length(vec2(a, p.y - 3.0)))) - 0.020;
        base = mix(base, vec3(0.3, 0.1, 0.0), over(mark1, px)); glow += vec3(1.0, 0.42, 0.03) * 1.8 * vCar.z * over(mark1, px);
      }
      if (m.x < -0.5 && p.x < -5.4) {
        float cap = smax(a - 1.05, abs(p.y - 2.22) - 0.60, 0.12);
        base = mix(base, vec3(0.012), over(cap, px)); rough = mix(rough, 0.12, over(cap, px));
        float lid = smax(a - 0.90, abs(p.y - 1.02) - 0.40, 0.06);
        base *= 1.0 - 0.8 * over(abs(lid) - 0.004, px);
        float grid = smax(a - 0.72, abs(p.y - 1.06) - 0.22, 0.04);
        base = mix(base, vec3(0.012) + 0.05 * bar(p.y / 0.034, 0.0, 0.4, px / 0.034), over(grid, px)); coat *= 1.0 - 0.8 * over(grid, px);
        vec3 l3 = vec3(length(vec2(a - 1.08, p.y - 0.88)), length(vec2(a - 1.08, p.y - 1.08)), length(vec2(a - 1.08, p.y - 1.28))) - 0.072;
        float cells = 0.6 + 0.4 * bar(p.z / 0.014, 0.0, 0.5, px / 0.014) * bar(p.y / 0.014, 0.0, 0.5, px / 0.014);
        base = mix(base, vec3(0.16, 0.004, 0.004), over(min(l3.x, l3.y), px)); base = mix(base, vec3(0.22, 0.08, 0.004), over(l3.z, px));
        base *= 1.0 - 0.7 * over(abs(min(l3.x, min(l3.y, l3.z)) - 0.006) - 0.006, px);
        glow += vec3(1.0, 0.03, 0.012) * cells * vCar.z * (over(l3.y, px) * 1.0 + over(l3.x, px) * 3.4 * vCar.y);
        float mark1 = min(length(vec2(a - 0.95, p.y - 3.0)), min(length(vec2(a - 0.16, p.y - 3.0)), length(vec2(a, p.y - 3.0)))) - 0.020;
        base = mix(base, vec3(0.3, 0.01, 0.0), over(mark1, px)); glow += vec3(1.0, 0.03, 0.012) * 1.6 * vCar.z * over(mark1, px);
        float bumper = over(p.y - 0.50, px); base = mix(base, vec3(0.018), bumper); coat *= 1.0 - 0.7 * bumper;
      }
      if (abs(m.x) > 0.6 && abs(p.x) > 5.8 && a < 0.155 && abs(p.y - 0.45) < 0.078) {
        base = vec3(0.60, 0.56, 0.44); coat = 0.2; rough = 0.5;
        if (abs(p.y - 0.44) < 0.036 && a < 0.125) base *= 1.0 - 0.9 * step(0.30, fract(p.z / 0.0357)) * step(0.25, h21(floor(vec2(p.z / 0.0089, p.y / 0.018)) + floor(seed * 90.0)));
      }
      if (m.y > 0.6) {
        // The roof: sheets, two hatches, and the cooling under its grille at the back.
        base = vec3(0.50, 0.50, 0.49) * (0.72 + 0.35 * noise(p.xz * 1.9 + seed * 40.0)); rough = 0.55; coat = 0.3;
        base *= 1.0 - 0.5 * over(abs(fract(p.x / 2.2) - 0.5) * 2.2 - 0.008, px);
        float cool = box(vec3(p.x + 3.6, p.z, 0.0), vec3(1.25, 0.80, 1.0), 0.08), hatch = min(box(vec3(p.x - 2.6, p.z, 0.0), vec3(0.36, 0.34, 1.0), 0.06), box(vec3(p.x + 0.6, p.z, 0.0), vec3(0.36, 0.34, 1.0), 0.06));
        base = mix(base, vec3(0.30) * (0.35 + 0.65 * bar(p.x / 0.06, 0.0, 0.5, px / 0.06)), over(cool, px));
        float fan = abs(length(vec2(abs(p.x + 3.6) - 0.6, p.z)) - 0.30) - 0.02; base = mix(base, vec3(0.03), over(fan, px));
        base = mix(base, vec3(0.62), over(hatch, px)); base *= 1.0 - 0.7 * over(min(abs(cool), abs(hatch)) - 0.012, px);
      }
      float arch = min(length(vec2(p.x - AXLES.x, p.y - R)), length(vec2(p.x - AXLES.y, p.y - R)));
      if (arch < R + 0.11 && p.y < 1.2) { base = vec3(0.016); rough = 0.5; coat = 0.3; glass = 0.0; }
      if (arch < R + 0.052 && p.y < 1.2) { base = vec3(0.004); shade *= 0.2; coat = 0.0; }
      float dust = smoothstep(1.3, 0.3, p.y) * (0.3 + 0.7 * noise(p.xy * 5.0 + seed * 90.0)) * 0.45 * (1.0 - glass);
      base = mix(base, vec3(0.13, 0.12, 0.105), dust); coat *= 1.0 - 0.6 * dust;`,
    cabin: /* glsl */ `
  // Inside: rows of seats, some taken, poles, and the driver.
  vec2 cabin(vec3 p) {
    float a = abs(p.z), row = floor(p.x / 0.78), x = (fract(p.x / 0.78) - 0.5) * 0.78;
    vec3 s = vec3(x, p.y, a - 0.80);
    vec2 o = vec2(9.0, 0.0);
    bool aisle = (p.x > -1.05 && p.x < 0.40 && p.z > 0.0) || p.x > 3.9 || p.x < -5.3;
    if (!aisle) {
      vec3 b = s - vec3(-0.20, 1.62, 0.0); b.x += b.y * 0.12;
      o.x = min(box(b, vec3(0.035, 0.36, 0.37), 0.03), box(s - vec3(0.02, 1.36, 0.0), vec3(0.22, 0.045, 0.37), 0.04));
      float who = h21(vec2(row, sign(p.z) * 3.0 + floor(vCar.x * 77.0)));
      if (who > 0.55) {
        vec3 q = s - vec3(-0.06, 0.0, (fract(who * 9.0) - 0.5) * 0.24);
        float body = length((q - vec3(0.0, 1.66, 0.0)) / vec3(0.13, 0.32, 0.21)) - 1.0;
        body = min(body * 0.13, box(q - vec3(0.16, 1.45, 0.0), vec3(0.20, 0.07, 0.16), 0.06));
        body = min(body, length((q - vec3(0.02, 2.09, 0.0)) / vec3(1.05, 1.25, 0.9)) - 0.098);
        if (body < o.x) o = vec2(body, 1.0);
      }
    } else o.x = 0.42;
    float pole = min(length(vec2((fract(p.x / 1.56 + 0.5) - 0.5) * 1.56, a - 0.40)), length(vec2(p.y - 2.50, a - 0.40))) - 0.017;
    if (pole < o.x) o = vec2(pole, 2.0);
    vec3 q = p - vec3(4.75, 0.0, -0.66);
    float man = min((length((q - vec3(0.0, 1.70, 0.0)) / vec3(0.15, 0.36, 0.24)) - 1.0) * 0.15, length((q - vec3(0.03, 2.17, 0.0)) / vec3(1.05, 1.25, 0.9)) - 0.10);
    if (man < o.x) o = vec2(man, 4.0);
    vec3 w = q - vec3(0.52, 1.50, 0.0); w = vec3(w.x * 0.8 + w.y * 0.6, -w.x * 0.6 + w.y * 0.8, w.z);
    float dash = min(box(p - vec3(5.62, 1.08, 0.0), vec3(0.20, 0.22, 1.15), 0.08), length(vec2(length(vec2(w.x, w.z)) - 0.23, w.y)) - 0.016);
    if (dash < o.x) o = vec2(dash, 5.0);
    float shell = min(min(p.y - 0.92, 2.76 - p.y), min(1.20 - a, min(5.85 - p.x, p.x + 5.6)));
    if (shell < o.x) o = vec2(shell, 3.0);
    return o;
  }`,
    inside: /* glsl */ `
      float id = h21(vec2(floor(q.x / 0.78), sign(q.z) * 3.0 + floor(vCar.x * 77.0)));
      vec3 coatHue = mix(vec3(0.03, 0.035, 0.05), id > 0.93 ? vec3(0.20, 0.05, 0.04) : id > 0.82 ? vec3(0.26, 0.24, 0.20) : id > 0.70 ? vec3(0.06, 0.075, 0.11) : vec3(0.05, 0.048, 0.045), 0.85);
      if (q.y < 1.55 && hit.y > 0.5 && hit.y < 1.5) coatHue = fract(id * 91.0) < 0.5 ? vec3(0.025, 0.035, 0.065) : vec3(0.022);
      vec3 skin = mix(vec3(0.42, 0.25, 0.17), vec3(0.12, 0.065, 0.04), fract(id * 37.0));
      vec3 stuff = hit.y < 0.5 ? vec3(0.028, 0.060, 0.135) : hit.y < 1.5 ? (q.y > 1.98 ? (q.y > 2.13 || w.x < 0.1 ? vec3(0.025, 0.016, 0.010) : skin) : coatHue) : hit.y < 2.5 ? vec3(0.50, 0.36, 0.06) : hit.y < 3.5 ? vec3(0.34, 0.35, 0.35) : hit.y < 4.5 ? (q.y > 2.02 ? (q.y > 2.21 ? vec3(0.02) : skin) : vec3(0.03, 0.05, 0.10)) : vec3(0.03);
      float in6 = step(2.5, hit.y) * step(hit.y, 3.5);
      // (Two rows of lamps in the ceiling; the far side's windows look out on the dark.)
      if (in6 > 0.5 && abs(w.z) > 0.7 && q.y > 1.24 && q.y < 2.56) stuff = mix(vec3(0.02), stuff, step(0.44, abs(fract((q.x + 5.25) / 1.42) - 0.5)));
      if (in6 > 0.5 && w.y > 0.7) stuff = vec3(0.05, 0.05, 0.055) * (0.7 + 0.3 * noise(q.xz * 30.0));
      vec3 in5 = stuff * (vec3(0.62, 0.68, 0.72) * (0.35 + 0.65 * max(0.0, w.y) + 0.35 * abs(w.z))) * (0.15 + 0.85 * vCar.z);
      if (in6 > 0.5 && w.y < -0.7) in5 = mix(in5, vec3(0.95, 1.05, 1.10) * 1.7 * vCar.z, smoothstep(0.10, 0.07, abs(abs(q.z) - 0.72)) * step(abs(q.x), 5.2));
      if (q.x > 4.2) in5 *= 0.45;`
  }
};
