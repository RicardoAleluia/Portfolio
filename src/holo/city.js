import { RIVER } from './river.js';
import * as THREE from 'three';
import { byTier, isHigh } from '../lib/tier';
import { handOver, weld } from '../lib/weld';
import { buildAhead } from './ahead';
import { ALTITUDE, COMMON, CONCRETE, DEEP, EYE, G, GRASS, GRAVEL, LAMPS, OUT, PAVING, PHOTOS, random, ROAD, TAR, WALK } from './cityglsl';
import { buildNeighbour } from './neighbour';
import { buildMoon } from './moon';
import { buildPark } from './park';
import { buildPlan } from './plan';
import { agree, tarOf, openStreet } from './roads';
import { cityUniforms, scanUniforms } from './scan';
import { buildRoofs, inset } from './roofs';
import { buildTower } from './tower';
import { buildTraffic } from './traffic';

// New York at night, at its real size. The office is on the 70th floor of the tower at 5th Avenue and
// 43rd Street, looking south: every building, street and park is where it is in the real city, from
// OpenStreetMap (© OpenStreetMap contributors, ODbL; prepared by tools/build-city.mjs). What the map
// doesn't say is drawn here: walls and glass, the rooms behind the windows, lamps, traffic, haze.
// Metres, in the office's own axes: +x straight ahead (down the avenues), +z to the right.
export { ALTITUDE };
// (Its trees and Bryant Park: park.js; its traffic: traffic.js.)

// --- Buildings ----------------------------------------------------------------------------------------------------
const towerVertex = /* glsl */ `
  attribute vec4 aWall; // along its wall, the wall's width, foot and top above the street
  attribute vec4 aKind; // seed, style, how busy, floodlight
  attribute vec4 aTint; // colour, floodlit from
  flat varying vec4 vKind; flat varying vec4 vTint; flat varying vec3 vN; flat varying vec3 vSpan;
  varying vec3 vP; varying vec2 vFace; varying vec3 vEye; varying vec3 vRoof;
  void main() {
    vP = position;
    vN = normal;
    vRoof = vec3(aWall.xy * 0.02, aTint.w); // (a roof's own axes, and how far in from its edge: 0…1)
    vKind = vec4(aKind.x * 255.0, floor(aKind.y * 255.0 + 0.5), aKind.z, floor(aKind.w * 255.0 + 0.5));
    vTint = vec4(pow(aTint.rgb, vec3(2.2)), aTint.w * 510.0);
    vSpan = vec3(aWall.y, aWall.z, aWall.w) * 0.02;
    vFace = vec2(aWall.x * 0.02, position.y + ${ALTITUDE.toFixed(1)});
    ${EYE}
    // (Two parts of a building may have the very same wall: each stands out a hand's breadth of its own, and more
    // the farther off it is, as depth is told apart less and less finely; never by more than a pixel or so.)
    float far1 = distance(vP, vEye), apart = 0.12 + min(far1 * far1 * 1.6e-6, far1 * 0.0013);
    vec3 at = position + normal * step(abs(normal.y), 0.5) * apart * fract(aKind.x * 157.6 + aWall.w * 0.02 * 0.37);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0);
  }`;
// The walls' photographs (public/textures/city/wall-*.webp: CC0, Poly Haven), in this order, and the mean colour of each.
const WALLS = { blocks: '0.341, 0.320, 0.300', granite: '0.559, 0.289, 0.113', bricks: '0.540, 0.262, 0.158', cast: '0.388, 0.338, 0.234' };
const towerFragment = /* glsl */ `
  ${COMMON}
  uniform samplerCube uAround; uniform float uMirror; uniform vec3 uSquare; uniform float uPixel;
  uniform highp sampler2DArray uWall;
  flat varying vec4 vKind; flat varying vec4 vTint; flat varying vec3 vN; flat varying vec3 vSpan;
  varying vec3 vP; varying vec2 vFace; varying vec3 vEye; varying vec3 vRoof;

  // Photographed masonry (WALLS), its relief already lit: as \`photo\`.
  const vec3 PLAIN[4] = vec3[4](vec3(${WALLS.blocks}), vec3(${WALLS.granite}), vec3(${WALLS.bricks}), vec3(${WALLS.cast}));
  vec3 masonry(float layer, vec2 uv) { return texture(uWall, vec3(uv.x, -uv.y, layer)).rgb / PLAIN[int(layer + 0.5)]; }
  float over1(float d, float w) { return clamp(0.5 - d / w, 0.0, 1.0); }
  // What a room's light looks like: offices white, homes warm, now and then a television.
  vec3 lamp(float t, float home) {
    vec3 warm = mix(vec3(1.0, 0.58, 0.25), vec3(1.0, 0.75, 0.46), fract(t * 7.3));
    vec3 cool = mix(vec3(1.0, 0.76, 0.48), vec3(0.90, 0.96, 1.0), pow(fract(t * 5.1), 1.3));
    vec3 c = mix(cool, warm, step(fract(t * 3.7), home));
    return t > 0.97 ? vec3(0.35, 0.55, 1.0) : c;
  }

  void main() {
    if (uScan < 9.0) discard;
    float seed = vKind.x, style = vKind.y, busy = vKind.z;
    vec3 look = normalize(vP - vEye);
    float dist = distance(vP, vEye);
    vec3 ambient = vec3(0.026, 0.023, 0.029);
    vec3 street = vec3(1.0, 0.75, 0.53);
    vec3 wall = vTint.rgb;
    vec3 c;
    if (vN.y > 0.2) {
      // A flat roof: rolls of felt under silver paint, bare tar, gravel, or a pale membrane; patched, stained,
      // with standing water, and dirt drifted against the parapet.
      vec2 q = vRoof.xy, z = vP.xz;
      float pick = h11(seed * 3.1), age = h11(seed + 9.0);
      vec3 stain = photo(${WALK}, z / 19.0 + seed), cracks = photo(${TAR}, z / 7.5), broad = photo(${CONCRETE}, z.yx / 47.0 + seed * 0.37);
      float roll = bar(q.y / 0.98, 0.0, 0.045, fwidth(q.y / 0.98)) + 0.7 * bar(q.x / 9.7 + 0.37 * floor(q.y / 0.98), 0.0, 0.008, fwidth(q.x / 9.7));
      vec3 top;
      if (pick < 0.38) {
        float worn = smoothstep(0.45, 1.55, stain.g * 0.85 + 0.10 * cracks.g + 0.35 * age - 0.10);
        top = mix(vec3(0.075, 0.073, 0.071) * mix(vec3(1.0), cracks, 0.5), vec3(0.30, 0.30, 0.295) * mix(vec3(1.0), stain, 0.5), worn);
        top *= 1.0 - 0.38 * min(1.0, roll);
      } else if (pick < 0.60) {
        top = vec3(0.088, 0.086, 0.083) * mix(vec3(1.0), cracks, 0.45) * mix(vec3(1.0), stain, 0.8) * (1.0 - 0.45 * min(1.0, roll));
      } else if (pick < 0.80) {
        top = vec3(0.185, 0.175, 0.155) * photo(${GRAVEL}, z / 1.9) * mix(vec3(1.0), photo(${GRAVEL}, z.yx / 13.0), 0.6) * mix(vec3(1.0), stain, 0.8);
      } else {
        float seam = bar(q.y / 2.9, 0.0, 0.022, fwidth(q.y / 2.9)) + bar(q.x / 11.0, 0.0, 0.006, fwidth(q.x / 11.0));
        top = vec3(0.44, 0.44, 0.425) * pow(stain, vec3(0.9)) * mix(vec3(1.0), broad, 0.8) * (1.0 - 0.35 * min(1.0, seam));
      }
      top *= mix(vec3(1.0), broad, 0.7);
      // Squares cut out and patched over the years.
      vec2 cut = floor(q / vec2(5.3, 3.1) + seed);
      vec2 in1 = fract(q / vec2(5.3, 3.1) + seed);
      float mend = step(0.86, h21(cut + 0.5)) * step(0.12, in1.x) * step(in1.x, 0.30 + 0.6 * h21(cut + 4.0)) * step(0.15, in1.y) * step(in1.y, 0.85);
      top = mix(top, vec3(0.045, 0.044, 0.043) * cracks, mend * 0.8);
      // Dirt, and the strip of flashing, along the edge.
      float edge = vRoof.z;
      top *= 0.45 + 0.55 * smoothstep(0.0, 0.8, edge + 0.25 * (stain.r - 1.0));
      float pool = smoothstep(1.13, 1.20, photo(${WALK}, z / 31.0 + 0.5).r) * step(vN.y, 1.01) * step(0.9, edge);
      float light = 0.75 + 1.3 * exp(-vFace.y / 40.0);
      c = top * (vec3(0.118, 0.110, 0.122) + street * 0.085 * light);
      vec3 r = reflect(look, vec3(0.0, 1.0, 0.0));
      vec3 above = uMirror > 0.5 ? min(textureLod(uAround, r, 1.5).rgb, vec3(0.8)) : skyAt(r);
      c = mix(c, c * 0.45 + above * (0.06 + 0.9 * pow(1.0 - max(0.0, r.y), 5.0)), pool);
      if (edge > 1.0 - 1e-4 && vRoof.x > 1300.0) c = wall * photo(${CONCRETE}, z / 3.0) * (ambient * 3.2 + street * (0.10 + 0.25 * exp(-vFace.y / 30.0))); // (the coping on the parapet)
      // (Slopes: slate and old copper.)
      if (vN.y < 0.9) c = mix(vec3(0.12, 0.125, 0.13), vec3(0.13, 0.17, 0.15), h11(seed * 7.0)) * (0.8 + 0.4 * noise(vP.xz * 0.8)) * (ambient * 3.2 + street * 0.05) * (0.8 + 0.5 * vN.x * -1.0 + 0.2);
    } else if (!gl_FrontFacing) {
      // The inside of a parapet.
      c = mix(vec3(0.12), wall, 0.4) * photo(${CONCRETE}, vFace / 4.0) * (ambient * 2.4 + street * 0.05);
    } else {
      // Each kind of wall: bay, storey, and the window's place in its cell.
      vec2 cell; vec4 pane; float deep;
      if (style < 0.5) { cell = vec2(1.52, 4.0); pane = vec4(0.03, 0.97, 0.17, 0.985); deep = 0.05; }
      else if (style < 1.5) { cell = vec2(2.7, 3.3); pane = vec4(0.31, 0.69, 0.22, 0.74); deep = 0.22; }
      else if (style < 2.5) { cell = vec2(1.55, 3.8); pane = vec4(0.17, 0.83, 0.30, 0.90); deep = 0.35; }
      else if (style < 3.5) { cell = vec2(3.6, 3.05); pane = vec4(0.12, 0.88, 0.14, 0.86); deep = 0.15; }
      else { cell = vec2(2.35, 3.6); pane = vec4(0.25, 0.75, 0.22, 0.80); deep = 0.45; }
      cell *= 0.94 + 0.14 * h11(seed * 2.3);
      float home = style > 2.5 && style < 3.5 ? 0.95 : style > 0.5 && style < 1.5 ? 0.75 : style > 3.5 ? 0.35 : 0.14;
      float wide = vSpan.x;
      float fits = floor(wide / cell.x + 0.5);
      cell.x = wide / max(1.0, fits);
      vec2 g = vFace / cell;
      vec2 w = max(fwidth(g), vec2(1e-4));
      vec3 tangent = vec3(-vN.z, 0.0, vN.x);
      vec3 d = vec3(dot(look, tangent), look.y, max(0.02, -dot(look, vN)));
      // Seen at an angle, a window set back into its wall shows its reveal.
      // How much of a bay and a storey a pixel spans: from the distance and the slant alone, so that turning
      // one's head never changes what is drawn (as the pixels' own spread, wider at the edges of the view, would).
      vec2 span = dist * uPixel / sqrt(max(vec2(0.002), 1.0 - vec2(dot(look, tangent) * dot(look, tangent), look.y * look.y))) / cell;
      float close = 1.0 - ramp(0.05, 0.16, max(span.x, span.y));
      vec2 slip = clamp(d.xy / d.z * deep, -0.6, 0.6) / cell * close;
      vec2 id = floor(g);
      vec2 f = fract(g);
      float hole = bar(g.x, pane.x, pane.y, w.x) * bar(g.y, pane.z, pane.w, w.y);
      vec2 sunk = f + slip;
      float open = hole * mix(1.0, step(pane.x, sunk.x) * step(sunk.x, pane.y) * step(pane.z, sunk.y) * step(sunk.y, pane.w), close);
      float reveal = hole - open;

      // Far away several windows share a pixel: one speaks for them all; from one such grouping to the
      // next (twice as wide) they pass gradually.
      float face = floor(seed) * 57.0 + dot(floor(vN.xz * 8.0), vec2(3.0, 7.0));
      vec2 level = max(vec2(0.0), log2(span * 1.35)), whole = ceil(level), part = 1.0 - (whole - level);
      part = smoothstep(0.0, 1.0, part) * step(0.001, level);
      vec2 key = id; float lit = 0.0; vec3 light = vec3(0.0);
      for (int i = 0; i < 4; i++) {
        vec2 up1 = vec2(i & 1, i >> 1), much2 = mix(1.0 - part, part, up1);
        float much = much2.x * much2.y;
        if (much < 0.004) continue;
        vec2 group = exp2(whole + up1);
        // (A pixel over the line between two has some of each: else they would flicker as one looks round.)
        vec2 over = g / group - 0.5, first = floor(over), next = clamp((over - first - 0.5) / max(vec2(1e-4), min(vec2(1.0), span / group)) + 0.5, 0.0, 1.0);
        for (int j = 0; j < 4; j++) {
        vec2 side = vec2(j & 1, j >> 1), share = mix(1.0 - next, next, side);
        float some = much * share.x * share.y;
        if (some < 0.004) continue;
        vec2 k = group.x + group.y > 2.5 ? floor((first + side + 0.37) * group) : first + side;
        float storey = h21(vec2(k.y, floor(seed)));
        float tenant = h21(vec2(floor(k.x / (home < 0.5 ? 6.0 : 2.0)), k.y * 1.7 + face));
        float own = h21(k * vec2(1.3, 2.1) + face);
        float office = step(storey, busy * 0.34) * step(own, 0.93) + step(tenant, busy * 0.50) * step(own, 0.82);
        float house = step(own, busy * 0.62);
        float on = clamp(home > 0.5 ? house : office, 0.0, 1.0);
        float t = home > 0.5 ? h21(k + face * 1.9) : mix(storey, tenant, 0.35);
        float power = home > 0.5 ? 0.20 + 1.7 * pow(h21(k.yx + face * 0.7), 2.4) : (0.10 + 0.62 * pow(fract(storey * 17.0 + tenant * 3.0), 1.8)) * (0.55 + 0.75 * own);
        lit += on * some;
        light += lamp(t, home) * power * on * some;
        }
      }
      light /= max(lit, 0.001);
      // (Brighter towards the ceiling, where the lamps are.)
      light *= mix(1.0, 0.45 + 1.0 * f.y, 1.0 - ramp(0.25, 0.7, span.y));

      vec3 inside = light;
      float near = 1.0 - ramp(0.10, 0.30, max(span.x, span.y));
      if (near > 0.0 && lit > 0.0) {
        // The room behind the glass: a box, one to four windows wide, with its ceiling lights.
        float many = home < 0.3 ? 4.0 : 1.0;
        vec3 size = vec3(cell.x * many, cell.y, 4.0 + 4.0 * h21(key + 3.3));
        vec3 q = vec3(mod(vFace.x, size.x), mod(vFace.y, size.y), 0.0);
        vec3 far3 = (mix(vec3(0.0), size, step(0.0, d)) - q) / (abs(d) + 1e-5) * sign(d);
        float k = min(min(far3.x, far3.y), far3.z);
        vec3 hit = q + d * k;
        vec3 room;
        if (k == far3.y) {
          // (How much of the ceiling, or of the floor, a pixel takes in: lamps thinner than that are only so much light.)
          vec2 wide1 = span * cell * vec2(1.0, d.z / max(0.02, abs(d.y)));
          float lamps = bar(hit.z * 0.55 + 0.2, 0.36, 0.60, wide1.y * 0.55) * bar(hit.x / 1.6, 0.22, 0.80, wide1.x / 1.6);
          vec2 desk = vec2(floor(hit.x / 1.9), floor(hit.z / 1.7));
          float top = bar(hit.z / 1.7, 0.30, 1.0, wide1.y / 1.7) * bar(hit.x / 1.9, 0.16, 1.0, wide1.x / 1.9) * step(0.3, h21(desk + key.y));
          room = d.y > 0.0 ? mix(vec3(0.62), vec3(4.2), lamps * step(home, 0.5)) : mix(vec3(0.22, 0.21, 0.21), vec3(0.72, 0.68, 0.62), top);
        } else {
          float slot = floor(hit.x * 0.9 + hit.z * 1.3);
          float tall = 0.7 + 1.5 * h21(vec2(slot, key.y + face));
          float thing = step(hit.y, tall) * step(0.45, h21(vec2(slot + 9.0, face)));
          room = mix(vec3(0.70 + 0.35 * hit.y / size.y), vec3(0.14), thing * 0.85);
        }
        float blind = h21(key * 1.7 + face);
        float drop = 1.0 - fract(blind * 9.0) * 0.75;
        if (blind > 0.66 && fract(g.y) > drop) room = vec3(0.80) * (0.85 + 0.15 * step(0.5, fract(vFace.y * 9.0)));
        if (home > 0.5 && blind < 0.35 && abs(f.x - 0.5) > (pane.y - pane.x) * 0.32) room = vec3(0.62, 0.55, 0.48);
        inside = mix(light, light * room * (1.15 - 0.45 * hit.z / size.z), near);
      }

      // Glass: it mirrors the real city around it, each pane a hair out of true, over its own dark tint.
      vec2 warp = vec2(h21(id + face), h21(id.yx + face + 4.0)) - 0.5;
      vec2 belly = (f - 0.5) * 0.007 + (vec2(noise(vFace * 0.07 + seed), noise(vFace * 0.07 + seed + 30.0)) - 0.5) * 0.012;
      vec3 n = normalize(vN + tangent * (warp.x * 0.004 + belly.x) + vec3(0.0, warp.y * 0.004 + belly.y, 0.0));
      vec3 r = reflect(look, n);
      float fres = 0.05 + 0.95 * edgeOn(look, n);
      if (style < 0.5) fres = max(fres, 0.16 + 0.20 * h11(seed * 5.7));
      vec3 mirror = uMirror > 0.5 ? min(textureLod(uAround, r, 0.5).rgb, vec3(1.1)) : skyAt(r);
      vec3 glass = mirror * fres * mix(vec3(1.0), wall * 1.6 + 0.35, style < 0.5 ? 0.7 : 0.0) + wall * 0.0035;
      // (Sash bars and mullions across the pane.)
      float sash = style > 0.5 && style < 1.5 ? 1.0 - bar(g.y, 0.465, 0.50, w.y) : style > 3.5 ? 1.0 - bar(g.y, 0.49, 0.52, w.y) : style > 2.5 ? 1.0 - bar(g.x, 0.49, 0.52, w.x) : 1.0;

      // The wall: brick, stone, concrete or metal, lit by the street below and the sky's own glow.
      float up = vFace.y;
      // (Rain and soot run down it; every block or brick has its own shade.)
      vec3 soot = photo(${WALK}, vec2(vFace.x / 13.0, vFace.y / 74.0) + seed), patchy = photo(${CONCRETE}, vFace / 21.0 + seed);
      vec3 stone = wall * mix(vec3(1.0), soot, 0.65) * mix(vec3(1.0), patchy, 0.7);
      if (style > 0.5) {
        stone = stone * 0.95 + 0.035 * soot;
        // What it is built of: bricks; blocks of limestone or of granite; concrete as it left its moulds.
        float made = h11(seed * 6.1 + 2.0);
        float of = style < 1.5 ? 2.0 : style < 2.5 ? step(0.68, made) : style < 3.5 ? (made < 0.45 ? 2.0 : 3.0) : style < 4.5 ? step(0.74, made) : made < 0.4 ? 0.0 : 3.0;
        vec2 at = vFace / (of < 0.5 ? 5.8 : of < 1.5 ? 4.6 : of < 2.5 ? 1.45 : 5.2) + h11(seed) * vec2(3.0, 7.0);
        vec3 laid = masonry(of, at);
        laid = pow(laid, vec3(of < 0.5 ? 1.9 : 1.25)) * (of < 0.5 ? 1.06 : 1.0);
        // (The photograph repeats: each block has a shade of its own.)
        float course = floor(-at.y * 10.0);
        if (of < 0.5) laid *= mix(1.0, 0.78 + 0.42 * h21(vec2(floor(at.x * 5.0 + 0.5 - 0.5 * mod(course, 2.0)), course) + floor(seed) * 3.0), close);
        stone *= of > 0.5 && of < 1.5 ? mix(vec3(dot(laid, vec3(0.33))), laid, 0.25) : laid;
        // Below the windows, what the rain has washed off the sills.
        float under = (pane.z - f.y) * cell.y, runs = noise(vec2(vFace.x * 5.0, id.y * 7.3 + face)) * noise(vec2(vFace.x * 17.0, id.y * 3.1));
        stone *= 1.0 - 0.75 * close * step(0.0, under) * exp(-under / 0.75) * runs * bar(g.x, pane.x, pane.y, w.x);
      }
      if (style > 0.5 && style < 1.5 && close > 0.0) {
        stone = mix(stone, vec3(0.30, 0.28, 0.25), 0.7 * bar(g.x, pane.x - 0.04, pane.y + 0.04, w.x) * (bar(g.y, pane.z - 0.05, pane.z, w.y) + bar(g.y, pane.w, pane.w + 0.06, w.y)));
      }
      // Between a stone pier and the next, dark spandrels run up with the windows; ribs on the 1960s ones.
      if (style > 3.5 && style < 4.5) stone *= mix(1.0, 0.52, bar(g.x, pane.x, pane.y, w.x)) * mix(1.0, 1.12, bar(g.x / 3.0, 0.0, 0.09, w.x / 3.0));
      if (style > 1.5 && style < 2.5) stone *= mix(1.0, 0.42, bar(g.x, pane.x, pane.y, w.x));
      if (style < 0.5) stone = mix(vec3(0.10, 0.11, 0.12), wall * 0.45, 0.5);
      if (style > 2.5 && style < 3.5) stone *= mix(1.0, 1.35, bar(g.y, 0.0, 0.07, w.y));
      if (style > 4.5 && style < 5.5) { open = 0.0; hole = 0.0; reveal = 0.0; stone *= mix(1.0, 0.72, bar(vFace.y / 3.9, 0.0, 0.045, fwidth(vFace.y / 3.9))) * mix(1.0, 0.86, bar(vFace.x / 2.6, 0.0, 0.03, max(1e-3, fwidth(vFace.x / 2.6)))); }
      if (up > vSpan.z) { open = 0.0; hole = 0.0; reveal = 0.0; } // (parapets have no windows)
      // Cornices and set-backs: a band at the top of each block of stone.
      float below = vSpan.z - up;
      if (style > 0.5 && style < 4.5) stone *= mix(1.0, 1.3, ramp(1.5, 1.2, below)) * mix(1.0, 0.55, ramp(1.9, 1.6, below) * ramp(1.2, 1.5, below));
      // (Walls facing the avenues get more of their light than those in the side streets.)
      vec3 falling = ambient * (1.0 + 0.5 * vN.x * -1.0) + street * (0.55 * exp(-up / 13.0) + 0.21 * exp(-up / 65.0) + (style > 0.5 ? 0.046 : 0.020));
      vec3 solidWall = stone * (falling + light * lit * 0.05);
      solidWall = mix(solidWall, stone * (falling * 0.5 + light * lit * 0.55), reveal);

      // Floodlit tops.
      float from = vTint.w, kind = vKind.w;
      if (kind > 0.5 && up > from) {
        vec3 flood = kind < 1.5 ? vec3(1.0, 0.97, 0.92) : kind < 2.5 ? vec3(1.0, 0.72, 0.42) : kind < 3.5 ? vec3(1.0, 0.62, 0.20) : kind < 4.5 ? vec3(0.72, 0.86, 1.0) : vec3(1.0, 0.93, 0.80);
        // (Lamps stand at the foot of each step and shine up it.)
        float climb = (up - max(from, vSpan.y)) / max(8.0, min(60.0, vSpan.z - vSpan.y));
        float beam = mix(1.0, 0.42, clamp(climb, 0.0, 1.0)) * (0.72 + 0.28 * bar(vFace.x / 4.5, 0.2, 0.8, max(1e-3, fwidth(vFace.x / 4.5))));
        if (kind > 4.5) {
          // The Chrysler's crown: triangles of light, row over row.
          vec2 tri = vec2(fract(vFace.x / wide * 3.0) - 0.5, fract(up / 7.5));
          solidWall += flood * (step(abs(tri.x) * 2.2, 1.0 - tri.y) * step(0.12, tri.y) * 1.7 + 0.22 * wall);
        } else if (style < 0.5) {
          solidWall += flood * (0.03 + 0.9 * bar(g.y / 2.0, 0.0, 0.035, w.y / 2.0));
        } else solidWall += max(wall, vec3(0.30)) * flood * beam * (style > 4.5 ? 0.55 * exp(-climb * 1.4) + 0.08 : 1.15);
        lit *= 0.5;
      }
      c = mix(solidWall, mix(glass, inside + glass, lit) * mix(0.35, 1.0, sash), open);

      // The Public Library: a row of tall arched windows, lit amber, over the narrow slots of its stacks.
      if (style > 5.5 && style < 6.5) {
        vec3 marble = wall * (0.85 + 0.2 * noise(vFace * vec2(0.4, 0.9)));
        c = marble * (ambient * 1.5 + street * (0.13 + 0.30 * exp(-up / 14.0)) + vec3(0.05));
        c *= mix(1.0, 1.4, ramp(1.3, 1.0, below)) * mix(1.0, 0.6, ramp(1.7, 1.4, below) * ramp(1.0, 1.3, below));
        vec2 a = vec2((fract(wide > 9.0 ? vFace.x / (wide / floor(wide / 5.6)) : 0.0) - 0.5) * 5.6, below);
        float arch = max(abs(a.x) - 1.55, max(4.2 - a.y, a.y - 9.2));
        arch = min(arch, a.y < 4.25 ? length(vec2(a.x, a.y - 4.2)) - 1.55 : 9.0);
        float aw = fwidth(vFace.x) + fwidth(vFace.y);
        float bars = 1.0 - 0.75 * max(bar(a.x / 0.78 + 0.5, 0.44, 0.56, aw / 0.78), bar(a.y / 1.1, 0.0, 0.10, aw / 1.1));
        c = mix(c, marble * 0.13, ramp(0.45 + aw, 0.45, arch) * step(0.02, wide - 9.0));
        c = mix(c, vec3(1.0, 0.62, 0.24) * (0.95 + 0.35 * a.y / 9.0) * bars, ramp(aw, -aw, arch) * step(0.02, wide - 9.0));
        float slots = bar(vFace.x / 1.75, 0.34, 0.62, max(1e-3, fwidth(vFace.x / 1.75))) * ramp(10.8, 11.2, below) * ramp(21.5, 21.0, below);
        c = mix(c, vec3(0.012) + lamp(h21(vec2(floor(vFace.x / 1.75), 3.0)), 0.6) * 0.42 * step(0.55, h21(vec2(floor(vFace.x / 1.75), floor(up / 2.4)))) * bar(up / 2.4, 0.1, 0.9, max(1e-3, fwidth(up / 2.4))), slots);
      }
      // Grand Central: limestone over a rusticated foot; arched windows as high as a house between paired
      // pilasters; an entablature, small attic windows and a heavy cornice, all floodlit from its ledges.
      if (style > 6.5) {
        float aw = max(1e-3, fwidth(vFace.x) + fwidth(up)), bays = max(1.0, floor(wide / 10.4 + 0.5)), bay = wide / bays;
        float x = (fract(vFace.x / bay) - 0.5) * bay, a = abs(x), which = floor(vFace.x / bay);
        vec2 course = vec2(vFace.x / 1.5 + 0.5 * floor(up / 0.74), up / 0.74);
        vec3 lime = wall * mix(vec3(1.0), soot, 0.75) * mix(vec3(1.0), photo(${CONCRETE}, vFace / 1.9), 0.55) * (0.93 + 0.14 * h21(floor(course)));
        float joint = min(1.0, bar(course.x, 0.0, 0.014, aw / 1.5) + bar(course.y, 0.0, 0.024, aw / 0.74));
        float foot = ramp(7.0 + aw, 7.0 - aw, up);
        lime *= 1.0 - (0.30 + 0.35 * foot) * joint * (1.0 - ramp(0.1, 0.5, aw));
        // The light: from the street, and from lamps on the ledge over the foot and in each arch.
        float shaft = ramp(3.62 - aw, 3.62 + aw, a) * ramp(4.98 + aw, 4.98 - aw, a) * ramp(8.4, 8.5, up) * ramp(25.0, 24.9, up);
        float round = (a - 4.3) / 0.66, flute = shaft * bar(a / 0.21, 0.0, 0.42, aw / 0.21);
        vec3 lamps = vec3(1.0, 0.80, 0.54) * (0.16 + 0.95 * exp(-max(0.0, up - 7.6) / 9.0) * step(7.5, up) + 0.55 * exp(-up / 6.0) + 0.55 * exp(-max(0.0, up - 26.0) / 3.0) * step(26.0, up));
        float form = 1.0 + shaft * 0.35 * sqrt(max(0.0, 1.0 - round * round)) - 0.45 * flute * (1.0 - ramp(0.08, 0.3, aw));
        form *= 1.0 - 0.45 * ramp(0.35, 0.0, min(abs(a - 3.55), abs(a - 5.05))) * step(8.4, up) * step(up, 25.0);
        // (Ledges: a bright edge with its shadow beneath.)
        for (int i = 0; i < 5; i++) {
          float ledge = i == 0 ? 7.6 : i == 1 ? 8.4 : i == 2 ? 26.0 : i == 3 ? 28.0 : vSpan.z - 1.1;
          float deep1 = i == 4 ? 1.5 : 0.5;
          form *= 1.0 + 0.5 * ramp(ledge - 0.32 - aw, ledge - 0.32, up) * ramp(ledge + aw, ledge, up) - 0.62 * ramp(ledge - 0.32 - deep1, ledge - 0.34, up) * ramp(ledge - 0.32 + aw, ledge - 0.32, up);
        }
        form *= 1.0 - 0.35 * bar(vFace.x / 0.8, 0.0, 0.45, aw / 0.8) * step(vSpan.z - 2.1, up) * step(up, vSpan.z - 1.45);
        c = lime * (ambient * 1.6 + lamps) * form;
        // Capitals and bases of the pilasters.
        float cap = ramp(3.45, 3.5, a) * ramp(5.12, 5.07, a) * (step(23.3, up) * step(up, 24.9) + step(8.4, up) * step(up, 9.3));
        c *= 1.0 + cap * (0.55 * noise(vFace * vec2(5.0, 6.0)) - 0.05);
        // The great arched windows, iron bars across them, the hall's chandeliers behind.
        float spring = 19.6, arch = up > spring ? length(vec2(a, up - spring)) - 2.75 : max(a - 2.75, 9.4 - up);
        float iron = max(max(bar(x / 1.1 + 0.5, 0.0, 0.10, aw / 1.1), bar((up - 9.4) / 1.3, 0.0, 0.09, aw / 1.3)), max(bar(x / 2.75 + 0.5, 0.0, 0.10, aw / 2.75), over1(abs(up - spring) - 0.16, aw)));
        vec3 hall = mix(vec3(1.0, 0.66, 0.32), vec3(1.0, 0.80, 0.52), clamp((up - 9.4) / 13.0, 0.0, 1.0)) * (0.55 + 0.35 * noise(vFace * 0.35 + 7.0));
        hall += vec3(1.0, 0.82, 0.55) * 1.6 * exp(-pow(length(vec2(x + (h11(which + 2.0) - 0.5) * 2.2, up - 17.0)) / 0.8, 2.0));
        c *= 1.0 - 0.5 * ramp(0.75, 0.0, arch) * step(0.0, arch);
        c = mix(c, lime * (ambient + lamps) * 1.35, over1(abs(arch - 0.5) - 0.16, aw));
        c = mix(c, lime * vec3(0.30, 0.24, 0.17), over1(arch - 0.12, aw));
        c = mix(c, mix(hall, vec3(0.012, 0.014, 0.013), iron * 0.94) + mirror * fres * 0.6, over1(arch, aw));
        // (A keystone over each.)
        c = mix(c, lime * (ambient + lamps) * 1.7, over1(max(a - 0.42 - 0.05 * (up - 22.0), abs(up - 23.0) - 0.75), aw));
        // Attic windows.
        float attic = max(abs(abs(x) - 1.55) - 0.72, abs(up - 29.9) - 0.85);
        c = mix(c, lamp(h21(vec2(which, sign(x))), 0.5) * 0.55 * step(0.42, h21(vec2(which + 5.0, sign(x)))) * (1.0 - 0.7 * bar(x / 0.72, 0.0, 0.1, aw / 0.72)) + vec3(0.01), over1(attic, aw));
        // At its foot, doors of bronze and glass under a lit canopy.
        float door = max(a - 2.9, up - 4.1);
        vec3 bronze = vec3(0.10, 0.065, 0.03) * (0.6 + lamps);
        float leafs = max(bar(x / 0.97 + 0.5, 0.0, 0.11, aw / 0.97), max(over1(abs(up - 2.75) - 0.07, aw), over1(up - 0.25, aw)));
        c = mix(c, mix(vec3(1.0, 0.76, 0.46) * (0.45 + 0.6 * smoothstep(0.0, 4.0, up)), bronze, leafs), over1(door, aw));
        c = mix(c, bronze * 1.6 + vec3(1.0, 0.82, 0.55) * 1.5 * step(up, 4.42) * bar(x / 0.36, 0.25, 0.75, aw / 0.36), over1(max(a - 3.6, abs(up - 4.6) - 0.28), aw));
      }
      // Shops, lobbies and their signs along the pavement.
      if (vSpan.y < 1.0 && up < 6.2 && style < 5.5) {
        // Each shop its own front: posts, a low wall, a door, what is in the window; a sign over it; some shut.
        float at = vFace.x / 6.5, shop = h21(vec2(floor(at), face + 5.0)), more = fract(shop * 37.0);
        float wx = max(1e-3, fwidth(vFace.x)), wy = max(1e-3, fwidth(up));
        vec3 tint = mix(vec3(1.0, 0.74, 0.44), more > 0.85 ? vec3(0.62, 0.82, 1.0) : vec3(1.0, 0.93, 0.80), fract(shop * 11.0));
        float open1 = step(0.34, shop);
        float glassy = bar(at, 0.05, 0.95, wx / 6.5) * ramp(0.55 - wy, 0.55 + wy, up) * ramp(3.7 + wy, 3.7 - wy, up);
        float posts = 1.0 - 0.8 * max(bar(vFace.x / 1.56, 0.0, 0.045, wx / 1.56), bar(up / 3.05, 0.94, 0.965, wy / 3.05));
        vec2 stand = vec2(floor(vFace.x / 0.55), face);
        float goods = step(up, 0.75 + 1.5 * h21(stand)) * step(0.35, h21(stand + 5.0));
        vec3 within1 = tint * mix(vec3(0.55 + 0.35 * up / 3.7), 0.10 + 0.5 * vec3(h21(stand + 1.0), h21(stand + 2.0), h21(stand + 3.0)), goods * 0.75);
        within1 += tint * 1.5 * step(3.35, up) * bar(vFace.x / 1.1, 0.3, 0.7, wx / 1.1);
        vec3 gate = vec3(0.16, 0.16, 0.165) * (0.6 + 0.4 * bar(up / 0.12, 0.0, 0.5, wy / 0.12)) * (ambient * 3.0 + street * 0.35);
        c = mix(c, mix(gate, within1 * (0.30 + 0.75 * more) * posts, open1), glassy);
        // The sign: letters lit on a dark board, or an awning.
        float board = bar(at, 0.06, 0.94, wx / 6.5) * ramp(3.95 - wy, 3.95 + wy, up) * ramp(4.95 + wy, 4.95 - wy, up) * step(0.25, shop);
        vec3 ink = more > 0.66 ? vec3(1.0, 0.95, 0.86) : more > 0.45 ? vec3(1.0, 0.22, 0.12) : more > 0.25 ? vec3(0.25, 0.62, 1.0) : vec3(1.0, 0.70, 0.25);
        float letter = step(0.30, h21(floor(vec2(vFace.x * 3.1, 2.0)) + face)) * bar(vFace.x * 3.1, 0.12, 0.80, wx * 3.1) * ramp(4.15, 4.2, up) * ramp(4.72, 4.67, up) * bar(at, 0.18, 0.80, wx / 6.5);
        c = mix(c, vec3(0.05, 0.052, 0.058) * (0.4 + 0.6 * more) + ink * letter * 0.95, board);
      }
      // Times Square: walls of moving light.
      float square = length((vP.xz - uSquare.xy) * vec2(0.42, 1.0));
      if (square < uSquare.z && up > 6.0 && up < 58.0) {
        vec2 board = vec2(floor(vFace.x / 13.0), floor(up / 11.0));
        float on = h21(board + face);
        vec2 b = fract(vec2(vFace.x / 13.0, up / 11.0));
        if (on > 0.36 && b.x > 0.04 && b.x < 0.96 && b.y > 0.05) {
          float beat = floor(uTime * 0.4 + on * 9.0);
          vec3 hue = 0.5 + 0.5 * cos(6.2832 * (h21(board + beat) + vec3(0.0, 0.33, 0.67)));
          float pic = 0.35 + 1.1 * noise(b * vec2(6.0, 5.0) + beat * 7.0 + uTime * 0.3);
          c = mix(hue, vec3(1.0), 0.35) * pic * 1.7;
        }
      }
    }
    gl_FragColor = vec4(hazed(c * 1.2, vP, vEye), 1.0);
    ${OUT}
  }`;

// --- The ground: pavements, water, and over them the streets -------------------------------------------------------------
const plainVertex = /* glsl */ `
  varying vec3 vP; varying vec3 vEye;
  void main() {
    vP = position;
    ${EYE}
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;
const groundFragment = /* glsl */ `
  ${COMMON}
  ${PAVING}
  uniform sampler2D uLand; uniform vec4 uChart;
  varying vec3 vP; varying vec3 vEye;
  ${RIVER}
  void main() {
    if (uScan < 9.0) discard;
    vec2 at = (vP.xz - uChart.xy) / uChart.z;
    float shore = at.x < 0.0 || at.y < 0.0 || at.x > 1.0 || at.y > 1.0 ? 1.0 : texture2D(uLand, at).r;
    float reach = clamp(fwidth(shore), 0.004, 0.08);
    float land = ramp(0.5 - reach, 0.5 + reach, shore);
    vec2 ax = dFdx(vP.xz), ay = dFdy(vP.xz);
    float foot = length(fwidth(vP.xz));
    vec3 c = paving(vP.xz) * (vec3(0.055, 0.052, 0.058) + vec3(1.0, 0.74, 0.48) * 0.17);
    float away = ramp(2600.0, 5200.0, length(vP.xz));
    float sparks = mix(pow(noise(vP.xz * 0.012), 3.0) * 0.5, 0.09, clamp(foot * 0.012, 0.0, 1.0)) + 0.1 * noise(vP.xz * 0.0016);
    c = mix(c, vec3(1.0, 0.66, 0.38) * sparks * 0.5, away);
    // The rivers: the sky in them, and the far shore's lights drawn out towards us.
    vec3 v = normalize(vP - vEye);
    float ripple = noise(vP.xz * 0.05) - 0.5;
    vec3 water = skyAt(normalize(vec3(v.x, 0.05 - v.y + ripple * 0.05, v.z))) * 0.7;
    float along = atan(v.z, v.x) * 420.0;
    water += vec3(1.0, 0.72, 0.42) * (pow(noise(vec2(along * 0.31, 3.0)), 3.0) + pow(noise(vec2(along, 7.0)), 4.0)) * (0.25 + 0.75 * noise(vec2(along * 1.3, length(vP.xz) * 0.018))) * 0.11;
    // Close to, its waves (a pixel covers more of them in depth than across).
    float fine = sqrt(abs(ax.x * ay.y - ax.y * ay.x));
    float close = 1.0 - ramp(1.1, 2.6, fine);
    if (close > 0.0 && land < 1.0) water = mix(water, river(vP, vEye, v, fine), close);
    c = mix(water, c, land);
    gl_FragColor = vec4(hazed(c, vP, vEye), 1.0);
    ${OUT}
  }`;
const parkFragment = /* glsl */ `
  ${COMMON}
  varying vec3 vP; varying vec3 vEye;
  void main() {
    if (uScan < 9.0) discard;
    // Grass under the trees, with paths through it and light in pools.
    float path = ramp(0.035, 0.015, abs(noise(vP.xz * 0.016 + 4.0) - 0.5)) + ramp(0.03, 0.012, abs(noise(vP.zx * 0.013 + 21.0) - 0.5));
    vec3 grass = vec3(0.048, 0.074, 0.028) * photo(${GRASS}, vP.xz / 2.7) * mix(vec3(1.0), photo(${WALK}, vP.xz / 33.0), 0.9);
    float lamp = pow(noise(vP.xz * 0.05 + 8.0), 2.0);
    vec3 c = mix(grass, vec3(0.15, 0.145, 0.135), clamp(path, 0.0, 1.0)) * (vec3(0.11, 0.115, 0.12) + vec3(1.0, 0.80, 0.55) * 0.75 * lamp);
    gl_FragColor = vec4(hazed(c, vP, vEye), 1.0);
    ${OUT}
  }`;

const roadVertex = /* glsl */ `
  attribute vec4 aLane; // along, across, half its width, its length
  attribute vec4 aRule; // lanes, one way, class, seed
  attribute vec2 aEnds; // how far the crossing streets reach in at either end
  varying vec4 vLane; flat varying vec4 vRule; flat varying vec2 vEnds; varying vec3 vP; varying vec3 vEye;
  void main() {
    vP = position; vLane = aLane; vRule = aRule; vEnds = aEnds;
    ${EYE}
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position + normalize(vEye - position) * 1.5, 1.0);
  }`;
const roadFragment = /* glsl */ `
  ${COMMON}
  ${LAMPS}
  varying vec4 vLane; flat varying vec4 vRule; flat varying vec2 vEnds; varying vec3 vP; varying vec3 vEye;
  void main() {
    if (uScan < 9.0) discard;
    float s = vLane.x, x = vLane.y, half2 = vLane.z;
    float wx = fwidth(x) + 1e-3, ws = fwidth(s) + 1e-3;
    float left = s - vEnds.x, rest = vLane.w - vEnds.y - s;
    // (The granite kerb stands along it, but not across the mouths of other streets.)
    float along = step(1.5, left) * step(1.5, rest);
    float within = ramp(half2 + 0.22 * along + wx, half2 + 0.22 * along - wx, abs(x));
    if (within < 0.004) discard;
    float lanes = vRule.x, one = vRule.y, big = vRule.z, seed = vRule.w;
    // Asphalt: worn pale in the wheel tracks, black where it drips, cut and patched.
    vec2 q = vP.xz;
    float laneW = 3.3;
    float in1 = x / laneW + 0.5 * mod(lanes, 2.0) + 40.0;
    float lane1 = fract(in1) - 0.5;
    // Two paths where the wheels run, polished; oil down the middle of each lane, thickest near the lights.
    float track = exp(-81.0 * (abs(lane1) - 0.25) * (abs(lane1) - 0.25));
    float oil = exp(-64.0 * lane1 * lane1) * (0.35 + 0.65 * exp(-max(rest, 0.0) * 0.06));
    vec3 grit = photo(${ROAD}, q / 2.3), wear = photo(${WALK}, vec2(s / 41.0 + seed * 9.0, x / 15.0)), cracks = photo(${TAR}, q / 8.3), broad = photo(${CONCRETE}, vec2(s / 97.0, x / 31.0) + seed);
    vec3 tar = vec3(0.066, 0.066, 0.069) * mix(vec3(1.0), grit, 0.75) * mix(vec3(1.0), wear, 0.75) * mix(vec3(1.0), cracks, 0.6) * mix(vec3(1.0), broad, 0.8);
    tar *= (1.0 + 0.22 * track) * (1.0 - 0.42 * oil);
    // Trenches cut for pipes and filled again, long and straight; a plate of steel here and there.
    for (int i = 0; i < 2; i++) {
      float k = float(i), run = floor(s / (31.0 + 17.0 * k) + seed * 40.0);
      float a0 = (h21(vec2(run, seed * 90.0 + k)) - 0.5) * 2.0 * half2, wide = 0.45 + 0.9 * h21(vec2(run, 3.0 + k));
      float from = h21(vec2(run, 7.0 + k)) * 0.5, f1 = fract(s / (31.0 + 17.0 * k) + seed * 40.0);
      float in2 = ramp(wide + wx, wide - wx, abs(x - a0)) * step(from, f1) * step(f1, from + 0.45);
      float rim = in2 * (1.0 - ramp(wide - 0.10 + wx, wide - 0.10 - wx, abs(x - a0)));
      tar = mix(tar, tar * (h21(vec2(run, 11.0 + k)) > 0.5 ? 0.58 : 1.32), in2 * 0.8);
      tar = mix(tar, vec3(0.018), rim * 0.55);
    }
    // A bus lane in red on some avenues, a green one for bicycles on others.
    float edge = half2 - abs(x);
    if (big > 0.5 && big < 1.5 && lanes > 2.5) {
      float side = (seed > 0.4 ? 1.0 : -1.0) * x;
      float strip = ramp(half2 - 5.6 - wx, half2 - 5.6 + wx, side) * ramp(half2 - 2.3 + wx, half2 - 2.3 - wx, side);
      tar = mix(tar, vec3(0.118, 0.040, 0.034) * mix(vec3(1.0), grit, 0.6) * mix(vec3(1.0), wear, 0.5), strip * smoothstep(0.35, 0.95, wear.r * 0.6 + cracks.r * 0.45) * 0.60 * step(0.0, left) * step(0.0, rest));
    }
    // Paint.
    float body = step(4.6, left) * step(4.6, rest);
    float used = step(abs(x), half2 - 1.9);
    float line = bar(in1 + 0.02, 0.0, 0.04, wx / laneW) * bar(s / 12.0, 0.0, 0.26, ws / 12.0) * step(1.5, lanes);
    float centre = one < 0.5 ? (ramp(0.10 + wx, 0.10, abs(abs(x) - 0.16))) * min(1.0, 0.2 / wx) : 0.0;
    float zebra = bar(x / 1.2, 0.0, 0.5, wx / 1.2) * (step(0.6, left) * step(left, 3.6) + step(0.6, rest) * step(rest, 3.6)) * step(6.0, vLane.w) * step(0.5, vEnds.x + vEnds.y);
    float stop = (step(4.6, rest) * step(rest, 5.1)) * used;
    // (Tyres have rubbed it thin.)
    float kept = smoothstep(0.50, 1.10, 0.5 * grit.r + 0.55 * wear.r - 0.28 * track + 0.10);
    vec3 white = vec3(0.47, 0.46, 0.43) * mix(vec3(1.0), wear, 0.5);
    vec3 c = mix(tar, white, clamp(line * body * used + zebra * 0.92 + stop * 0.85, 0.0, 1.0) * mix(0.35, 0.95, kept));
    c = mix(c, vec3(0.55, 0.36, 0.06), centre * body);
    // Manholes.
    vec2 hole = vec2(fract(s / 23.0 + seed * 7.0) - 0.5, x / 23.0 - (seed - 0.5) * 0.2) * 23.0;
    float cover = length(hole);
    c = mix(c, vec3(0.040, 0.037, 0.034) * (0.7 + 0.3 * step(0.5, fract(hole.x * 7.0)) * step(0.5, fract(hole.y * 7.0))), ramp(0.42 + wx, 0.42 - wx, cover));
    c *= 1.0 - 0.5 * ramp(0.50 + wx, 0.46, cover) * ramp(0.40, 0.44, cover);
    // The gutter, with what the rain leaves in it, and the kerb.
    c *= 1.0 - 0.55 * ramp(half2 - 0.55, half2 - 0.05, abs(x)) * along;
    c = mix(c, vec3(0.27, 0.265, 0.25) * photo(${CONCRETE}, vec2(s, x) / 1.7) * (1.0 - 0.6 * bar(s / 2.4, 0.0, 0.012, ws / 2.4)), ramp(half2 - wx * 0.5, half2 + wx * 0.5, abs(x)) * along);
    float fall = lamps(s, x, half2 + 0.6, ws);
    vec3 light = vec3(0.030, 0.028, 0.036) + lampTint(seed) * fall * (big > 0.5 ? 1.9 : 1.35) + vec3(1.0, 0.8, 0.55) * 0.12 * exp(-edge * 0.5);
    c *= light;
    // Damp tar: a low, broad shine towards the lamps ahead.
    vec3 v = normalize(vP - vEye);
    c += lampTint(seed) * fall * 0.030 * pow(1.0 - abs(v.y), 2.0) * grit;
    gl_FragColor = vec4(hazed(c, vP, vEye), within);
    ${OUT}
  }`;
// The same lamps on the pavements either side (added).
const kerbFragment = /* glsl */ `
  ${COMMON}
  ${LAMPS}
  ${PAVING}
  varying vec4 vLane; flat varying vec4 vRule; flat varying vec2 vEnds; varying vec3 vP; varying vec3 vEye;
  void main() {
    if (uScan < 9.0) discard;
    float x = abs(vLane.y), half2 = vLane.z;
    float out1 = ramp(half2 - 0.1, half2 + 0.2, x) * ramp(half2 + 9.0, half2 + 3.0, x) * step(vEnds.x, vLane.x) * step(vEnds.y, vLane.w - vLane.x);
    vec3 c = paving(vP.xz) * lampTint(vRule.w) * lamps(vLane.x, vLane.y, half2 + 0.6, fwidth(vLane.x)) * (vRule.z > 0.5 ? 1.05 : 0.8) * out1;
    gl_FragColor = vec4(c * exp(-distance(vP, vEye) * 0.0003), 1.0);
    ${OUT}
  }`;

// --- Lights small enough to be points ------------------------------------------------------------------------------------
const pointVertex = /* glsl */ `
  attribute vec4 aMove; // a car: its way (x, z), speed, where on its run
  attribute vec4 aLight; // colour, size in metres
  attribute vec2 aMore; // the run's length; blinking (> 0)
  uniform float uTime; uniform float uPixels;
  varying vec3 vC; varying float vSize;
  void main() {
    vec3 p = position;
    vec3 eye = (cameraPosition - modelMatrix[3].xyz) / modelMatrix[0][0];
    vec3 c = aLight.rgb;
    float d;
    if (aMore.x > 0.0) {
      p.xz += aMove.xy * mod(aMove.w + aMove.z * uTime, aMore.x);
      d = distance(eye, p);
      float to = dot(normalize((eye - p) * vec3(1.0, 0.0, 1.0)), vec3(aMove.x, 0.0, aMove.y));
      c = mix(vec3(1.0, 0.05, 0.02) * 0.9, vec3(1.0, 0.93, 0.82) * 2.6, smoothstep(-0.15, 0.25, to)) * (0.35 + 0.65 * abs(to)) * aLight.r;
    } else d = distance(eye, p);
    if (aMore.y > 0.0) c *= 0.06 + 1.5 * pow(0.5 + 0.5 * sin(uTime * 2.1 + aMore.y * 40.0), 3.0);
    // (Drawn a few metres nearer the eye, on the same line: never lost in the road's own depth.)
    vec4 mv = modelViewMatrix * vec4(p + (eye - p) * min(0.5, (aMore.x > 0.0 ? 4.0 : max(4.0, aMove.x)) / d), 1.0);
    gl_Position = projectionMatrix * mv;
    float px = aLight.w * abs(projectionMatrix[1][1]) * 0.5 * uPixels / max(d, 1.0);
    float least = uPixels / 420.0;
    gl_PointSize = vSize = max(px, least);
    // (Of a small one more is drawn than shows: see below.)
    if (vSize < 6.0) gl_PointSize = vSize + 3.0;
    // (Too small to see its size: it dims instead, but never as fast as the sum says; eyes don't either.)
    vC = c * pow(min(1.0, px / least), 0.75) * exp(-d * 0.00013) * 1.25;
    // (In a small picture, a reflection, more of them fall on each pixel.)
    vC *= mix(1.0, pow(min(1.0, uPixels / 900.0), 5.0), smoothstep(300.0, 1500.0, d));
  }`;
const pointFragment = /* glsl */ `
  uniform float uScan;
  varying vec3 vC; varying float vSize;
  void main() {
    if (uScan < 9.0) discard;
    float r = length(gl_PointCoord - 0.5) * 2.0;
    float glow;
    if (vSize < 6.0) {
      // A few pixels: a soft spot of as much light in all, spread so that it gives the same wherever between
      // the pixels it falls (a sharp one comes and goes as one looks round).
      float px = r * 0.5 * (vSize + 3.0), wide = max(0.5, 0.0102 * vSize * vSize);
      glow = 0.125 * vSize * vSize / (6.2832 * wide) * exp(-px * px / (2.0 * wide));
      if (glow < 0.002) discard;
    } else {
      if (r > 1.0) discard;
      glow = (1.0 - smoothstep(0.12, 0.42, r)) * 1.5 + pow(max(0.0, 1.0 - r), 2.4) * 0.32;
    }
    gl_FragColor = vec4(vC * glow, 1.0);
    ${OUT}
  }`;

// Water tanks on their legs: no New York roof without one.
const tankVertex = /* glsl */ `
  attribute vec4 iAt; // where it stands, and how big
  attribute float iSeed;
  varying vec3 vP; varying vec3 vN; varying vec3 vL; varying vec3 vEye; flat varying float vSeed;
  void main() {
    vL = position; vN = normal; vSeed = iSeed;
    vP = iAt.xyz + position * iAt.w;
    ${EYE}
    gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 1.0);
  }`;
const tankFragment = /* glsl */ `
  ${COMMON}
  varying vec3 vP; varying vec3 vN; varying vec3 vL; varying vec3 vEye; flat varying float vSeed;
  void main() {
    if (uScan < 9.0) discard;
    float a = atan(vN.z, vN.x);
    float stave = 0.7 + 0.5 * h11(floor(a * 7.0) + vSeed * 40.0);
    vec3 wood = mix(vec3(0.16, 0.10, 0.065), vec3(0.20, 0.17, 0.14), vSeed) * stave * (1.0 - 0.5 * bar(vL.y * 1.4, 0.0, 0.08, fwidth(vL.y * 1.4)));
    if (vL.y < 1.9) wood = vec3(0.03);
    vec3 c = wood * (vec3(0.055, 0.050, 0.060) + vec3(1.0, 0.66, 0.38) * (0.05 + 0.09 * max(0.0, -vN.y * 0.5 + 0.5 - 0.3 * vN.x)));
    gl_FragColor = vec4(hazed(c, vP, vEye), 1.0);
    ${OUT}
  }`;

const skyFragment = /* glsl */ `
  ${COMMON}
  varying vec3 vD;
  float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
  void main() {
    if (uScan < 9.0) discard;
    vec3 d = normalize(vD);
    vec3 c = skyAt(d);
    if (d.y > 0.0) {
      vec2 p = d.xz / (d.y + 0.10);
      // High thin cloud, lit from below by the city.
      float cloud = ramp(0.42, 0.85, fbm(p * vec2(0.55, 0.9) + vec2(uTime * 0.004, 3.0)) + 0.16 * fbm(p * 2.7 + 9.0));
      vec3 under = mix(vec3(0.020, 0.018, 0.024), vec3(0.075, 0.048, 0.032), exp(-d.y * 5.0));
      c = mix(c, under, cloud * 0.75 * ramp(0.0, 0.10, d.y));
      vec2 s = d.xz / (1.0 + d.y) * 260.0;
      vec2 i = floor(s);
      float star = h21(i);
      vec2 f = fract(s) - 0.5 - (vec2(h21(i + 3.0), h21(i + 8.0)) - 0.5) * 0.6;
      c += vec3(0.8, 0.88, 1.0) * step(0.985, star) * exp(-dot(f, f) * 70.0) * 0.5 * fract(star * 311.0) * (1.0 - cloud) * ramp(0.12, 0.5, d.y);
    }
    gl_FragColor = vec4(c, 1.0);
    ${OUT}
  }`;

/**
 * front: x of our tower's face; middle: z of its middle; hole: { z0, z1, top }, the storey the office takes
 * up, which the tower around it leaves free. `ready` resolves once the map has come and it is all built;
 * `prepare(renderer)` then takes the picture of the city that its glass reflects.
 */
const within = (ring, x, z) => {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = [ring[i], ring[j]];
    if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
};

// The map has the lifts and stairs of many towers as shafts of bare stone up their sides. They take the face
// of the building they belong to, windows and all: the one beside them that shares most of their height.
const BARE = 5;
const TERMINAL = 7;
const SEED_COPPER = 66; // (its roof is green copper)
function faceTheBlank(solids, bytes) {
  const faces = bytes.slice();
  const box = s => (s.box ??= [0, 1].flatMap(d => [Math.min(...s.ring.map(p => p[d])), Math.max(...s.ring.map(p => p[d]))]));
  const cells = new Map();
  const key = (x, z) => `${Math.floor(x / 80)},${Math.floor(z / 80)}`;
  solids.forEach((s, i) => {
    if (bytes[i * 9] >= BARE || bytes[i * 9 + 1] === 1) return;
    const [x0, x1, z0, z1] = box(s);
    for (let x = Math.floor(x0 / 80); x <= Math.floor(x1 / 80); x++) for (let z = Math.floor(z0 / 80); z <= Math.floor(z1 / 80); z++) {
      const k = `${x},${z}`;
      cells.has(k) ? cells.get(k).push(i) : cells.set(k, [i]);
    }
  });
  solids.forEach((s, i) => {
    const [style, shape] = [bytes[i * 9], bytes[i * 9 + 1]];
    const [x0, x1, z0, z1] = box(s);
    const high = s.top - s.base;
    if (style !== BARE || shape || high < 12 || Math.max(x1 - x0, z1 - z0) < 2.6) return; // (a chimney stays as it is)
    let best = null;
    const near = new Set([key(x0 - 4, z0 - 4), key(x1 + 4, z0 - 4), key(x0 - 4, z1 + 4), key(x1 + 4, z1 + 4)].flatMap(k => cells.get(k) ?? []));
    near.forEach(j => {
      const o = solids[j];
      const [a0, a1, b0, b1] = box(o);
      const gap = Math.max(0, a0 - x1, x0 - a1, b0 - z1, z0 - b1);
      const shared = Math.max(0, Math.min(s.top, o.top) - Math.max(s.base, o.base)) / high;
      const score = shared - gap * 0.06;
      if (gap < 12 && shared > 0.12 && (!best || score > best.score)) best = { j, score };
    });
    if (best) for (const n of [0, 2, 3, 5, 6, 7]) faces[i * 9 + n] = bytes[best.j * 9 + n];
    else [faces[i * 9], faces[i * 9 + 3]] = [4, 110];
  });
  return faces;
}

// For the weaker machines: the city is left out whole until its lights come up (see `lit`), so no pixel need ask for
// itself, which lets the card skip what is hidden; and what the glass mirrors comes as a small picture, taken once and
// kept (public/textures/city/around.webp: six sides, 256 across, as bright as AROUND where white).
const AROUND = 1.6;
const lighter = shader =>
  shader.replace(/if \(uScan < 9\.0\) discard;/g, '').replace(/textureLod\(uAround, r, ([^)]*)\)\.rgb/g, `(textureLod(uAround, r, max(0.0, $1 - 1.0)).rgb * ${AROUND.toFixed(1)})`);

export function buildCity({ front, middle, hole, lowPower = false }) {
  const root = new THREE.Group();
  const own = [];
  // (Only what lies the way one looks is drawn: see ahead.js.)
  const ahead = isHigh ? null : buildAhead({ front, middle, own });
  const none = { value: null };
  const uniforms = {
    uScan: cityUniforms.uScan,
    uTime: scanUniforms.uTime,
    uPixels: { value: 900 },
    uAround: none,
    uMirror: { value: 0 },
    uSquare: { value: new THREE.Vector3(front - 190, middle + 470, 120) }, // Times Square
    uLand: { value: null },
    uChart: { value: new THREE.Vector4() },
    uPixel: { value: 0.001 }, // (the angle a pixel spans)
    uPhoto: none
  };
  const material = (vertexShader, fragmentShader, extra, more) => {
    // (Its place in the depth buffer: see DEEP. The sky has none, our own wall sees to its own.)
    const placed = /xyww|places itself/.test(vertexShader) ? vertexShader : vertexShader.replace(/}\s*$/, `${DEEP}}`);
    if (!isHigh) fragmentShader = lighter(fragmentShader);
    const m = new THREE.ShaderMaterial({ uniforms: more ? { ...uniforms, ...more } : uniforms, vertexShader: placed, fragmentShader, ...extra });
    own.push(m);
    return m;
  };
  const show = (object, order) => {
    object.frustumCulled = false;
    object.renderOrder = order < 0 ? order - 5 : order; // (what shows through goes before the office's own glass and glow)
    root.add(object);
    own.push(object.geometry);
    return object;
  };
  // What arrives late (all that is only for the telescope) has its shaders built aside, so nothing stands still.
  let drawer = null;
  const warm = objects => {
    if (!drawer) return Promise.resolve();
    let scene = root;
    const hidden = [];
    while (scene.parent) {
      scene = scene.parent;
      if (!scene.visible) hidden.push(scene);
    }
    // (With the office's lamps counted, though it isn't shown yet: a shader is built for so many lamps.)
    hidden.forEach(o => (o.visible = true));
    const built = objects.map(o => drawer.renderer.compileAsync(o, drawer.eye, scene));
    hidden.forEach(o => (o.visible = false));
    return Promise.all(built).catch(() => {});
  };
  const instanced = (base, count, attributes) => {
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index;
    ['position', 'normal'].forEach(n => g.setAttribute(n, base.attributes[n]));
    g.instanceCount = count;
    Object.entries(attributes).forEach(([n, [size, array]]) => g.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(array), size)));
    return g;
  };
  const buffer = (attributes, index) => {
    const g = new THREE.BufferGeometry();
    Object.entries(attributes).forEach(([n, [size, array, normalized]]) => g.setAttribute(n, new THREE.BufferAttribute(array, size, normalized)));
    if (index) g.setIndex(new THREE.BufferAttribute(index, 1));
    return g;
  };
  const over = { transparent: true, depthWrite: false };
  const added = { ...over, blending: THREE.AdditiveBlending };

  // The sky is there from the start; the rest when its map has been read.
  show(
    new THREE.Mesh(
      new THREE.SphereGeometry(100, 48, 24),
      material(`varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0); gl_Position = p.xyww; gl_Position.z *= 0.999999; }`, skyFragment, { side: THREE.BackSide, depthWrite: false })
    ),
    12
  );

  const moon = buildMoon({ show, material, own });
  const neighbour = buildNeighbour({ show, material, own, warm });

  const build = (file, leaves) => {
    const rand = random(20260);
    const between = (a, b) => a + (b - a) * rand();
    const size = new DataView(file).getUint32(0, true);
    const head = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, size)));
    const types = { Uint8Array, Uint16Array, Int16Array };
    const map = Object.fromEntries(Object.entries(head.arrays).map(([n, [type, at, length]]) => [n, new types[type](file, 4 + size + at, length)]));
    const Q = head.unit;

    // --- Buildings: walls (four corners each) and roofs ---
    const { solidPoints, solidHeights, solidBytes, solidShape } = map;
    const count = solidPoints.length;
    // (Near by, a flat roof has a real parapet; far ones are plain.)
    const NEAR = lowPower ? byTier(0, 0, 500, 200) : 1300;
    const RAISED = byTier(Infinity, 900, 500, 200); // (as far as parapets are made: farther off they are thinner than a pixel)
    let [V, N3] = [0, 0];
    for (let i = 0, o = 0; i < count; o += solidPoints[i++] * 2) {
      const rich = solidBytes[i * 9 + 1] || Math.hypot(solidShape[o] * Q, solidShape[o + 1] * Q) < NEAR + 300;
      V += solidPoints[i] * (rich ? 20 : 5);
      N3 += solidPoints[i] * (rich ? 30 : 12);
    }
    let position = new Float32Array(V * 3);
    let normal = new Int8Array(V * 4);
    let wall = new Uint16Array(V * 4);
    let kind = new Uint8Array(V * 4);
    let tint = new Uint8Array(V * 4);
    let index = new Uint32Array(N3);
    let [v, n] = [0, 0];
    // (The corners of the room and the balcony.)
    const stands = [-front, front + 2.7].flatMap(x => [0, middle * 2].map(z => [x, z]));
    const lots = []; // (the stretch of the index that is each building's)
    const vertex = (x, y, z, nx, ny, nz, u, wide, base, top, k, t) => {
      // (Number by number: there are a million of these.)
      const [p, q] = [v * 3, v * 4];
      position[p] = x; position[p + 1] = y; position[p + 2] = z;
      normal[q] = nx * 127; normal[q + 1] = ny * 127; normal[q + 2] = nz * 127;
      wall[q] = u * 50; wall[q + 1] = wide * 50; wall[q + 2] = base * 50; wall[q + 3] = top * 50;
      kind.set(k, v * 4);
      tint.set(t, v * 4);
      return v++;
    };
    const side = (a, b, base, top, shown, k, t) => {
      const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
      const l = Math.hypot(dx, dz) || 1;
      const N = [dz / l, 0, -dx / l];
      const p = vertex(a[0], G + base, a[1], ...N, 0, l, base, top, k, t);
      vertex(a[0], G + shown, a[1], ...N, 0, l, base, top, k, t);
      vertex(b[0], G + shown, b[1], ...N, l, l, base, top, k, t);
      vertex(b[0], G + base, b[1], ...N, l, l, base, top, k, t);
      // (A wall that looks away from every place one may stand is never seen. The inside of a parapet has no height of its own.)
      if (!isHigh && top > base && !stands.some(([x, z]) => (x - a[0]) * N[0] + (z - a[1]) * N[2] > 0)) return;
      index.set([p, p + 1, p + 2, p, p + 2, p + 3], n);
      n += 6;
    };
    const tanks = [];
    const beacons = [];
    const roofs = [];
    const solids = [];
    let at = 0;
    for (let i = 0; i < count; i++) {
      const ring = [];
      for (let j = 0; j < solidPoints[i]; j++) ring.push([solidShape[at + j * 2] * Q + front, solidShape[at + j * 2 + 1] * Q + middle]);
      at += solidPoints[i] * 2;
      solids.push({ ring, base: solidHeights[i * 3] / 10, top: solidHeights[i * 3 + 1] / 10 });
    }
    // 43rd Street, the one right below the balcony, runs straight on (openStreet): what stood across it stands beside it.
    // Grand Central keeps to its south side; the low annexe behind it becomes a brick house on the north side.
    const block = (s, i, x0, x1, z0, z1) => {
      const turn = Math.sign(s.ring.reduce((sum, p, j) => sum + p[0] * s.ring[(j + 1) % s.ring.length][1] - s.ring[(j + 1) % s.ring.length][0] * p[1], 0));
      s.ring = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
      if (turn < 0) s.ring.reverse();
      solidPoints[i] = 4;
    };
    const [station, annexe] = [solids.findIndex(s => s.top === 45.8 && within(s.ring, 30, -340)), solids.findIndex(s => s.base === 0 && s.top < 11 && within(s.ring, 14, -450))];
    const open43 = station >= 0 && annexe >= 0;
    if (open43) {
      block(solids[station], station, 21.5, 84, -380, -296);
      solidBytes.set([TERMINAL, 3, SEED_COPPER, 120, 0, 196, 182, 156], station * 9);
      solidHeights[station * 3 + 2] = 128;
      block(solids[annexe], annexe, -20, 5, -380, -296);
      Object.assign(solids[annexe], { base: 0, top: 38 });
      solidHeights.set([0, 380, 0], annexe * 3);
      solidBytes.set([1, 0, 107, 150, 0, 156, 118, 92, 0], annexe * 9);
    }
    const plain = faceTheBlank(solids, solidBytes);
    at = 0;
    for (let i = 0; i < count; i++) {
      const points = solidPoints[i];
      const { ring } = solids[i];
      at += points * 2;
      const [base, top, roof] = [0, 1, 2].map(j => solidHeights[i * 3 + j] / 10);
      const [style, shape, seed, busy, flood, red, green, blue, from] = plain.subarray(i * 9, i * 9 + 9);
      let k = [seed, style, busy, flood];
      const t = [red, green, blue, from];
      const eaves = top - roof;
      const began = n;
      const c = ring.reduce((s, p) => [s[0] + p[0] / points, s[1] + p[1] / points], [0, 0]);
      const wide = Math.min(...[0, 1].map(d => Math.max(...ring.map(p => p[d])) - Math.min(...ring.map(p => p[d]))));
      const lip = shape || wide < (Math.hypot(c[0] - front, c[1] - middle) < 700 ? 2.6 : 7) || (style === 5 && wide < 7) ? 0 : 1.1;
      if (eaves > base) ring.forEach((p, j) => side(p, ring[(j + 1) % points], base, eaves, eaves + lip, k, t));
      if (shape === 3) {
        // A low hipped roof: slopes in from every eave to a flat ridge.
        const run = Math.min(wide * 0.3, roof * 1.7);
        const inner = ring.map((p, j) => {
          const [a, b] = [ring[(j + points - 1) % points], ring[(j + 1) % points]];
          const unit = (q, r) => { const l = Math.hypot(r[0] - q[0], r[1] - q[1]) || 1; return [-(r[1] - q[1]) / l, (r[0] - q[0]) / l]; };
          const [m, k2] = [unit(a, p), unit(p, b)];
          const s = Math.max(0.35, 1 + m[0] * k2[0] + m[1] * k2[1]);
          return [p[0] + ((m[0] + k2[0]) / s) * run, p[1] + ((m[1] + k2[1]) / s) * run];
        });
        ring.forEach((p, j) => {
          const [q, pi, qi] = [ring[(j + 1) % points], inner[j], inner[(j + 1) % points]];
          const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
          const slope = Math.hypot(run, roof) || 1;
          const N = [((q[1] - p[1]) / l) * (roof / slope), run / slope, (-(q[0] - p[0]) / l) * (roof / slope)];
          const w = vertex(p[0], G + eaves, p[1], ...N, 0, l, eaves, top, k, t);
          vertex(pi[0], G + top, pi[1], ...N, 0, l, eaves, top, k, t);
          vertex(qi[0], G + top, qi[1], ...N, l, l, eaves, top, k, t);
          vertex(q[0], G + eaves, q[1], ...N, l, l, eaves, top, k, t);
          index.set([w, w + 1, w + 2, w, w + 2, w + 3], n);
          n += 6;
        });
        const first = v;
        inner.forEach(p => vertex(p[0], G + top, p[1], 0, 0.85, 0, 0, 1, base, top, k, t));
        THREE.ShapeUtils.triangulateShape(inner.map(p => new THREE.Vector2(...p)), []).forEach(([p, q, r]) => {
          index.set([first + p, first + r, first + q], n);
          n += 3;
        });
      } else if (shape) {
        // A spire or a dome: the ring drawn in as it rises.
        k = [seed, shape === 1 ? 5 : style, busy, flood]; // (no windows in a spire)
        const steps = shape === 1 ? [[0, 1], [1, 0.02]] : [[0, 1], [0.38, 0.92], [0.71, 0.71], [0.92, 0.38], [1, 0.02]];
        for (let s = 1; s < steps.length; s++) {
          const [[h0, r0], [h1, r1]] = [steps[s - 1], steps[s]];
          ring.forEach((p, j) => {
            const q = ring[(j + 1) % points];
            const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
            const N = [((q[1] - p[1]) / l) * 0.99, 0.1, (-(q[0] - p[0]) / l) * 0.99];
            const to = (o, r) => [c[0] + (o[0] - c[0]) * r, c[1] + (o[1] - c[1]) * r];
            if (v + 4 > V || n + 6 > index.length) return;
            const [a0, a1, b1, b0] = [to(p, r0), to(p, r1), to(q, r1), to(q, r0)];
            const w = vertex(a0[0], G + eaves + roof * h0, a0[1], ...N, 0, l, eaves, top, k, t);
            vertex(a1[0], G + eaves + roof * h1, a1[1], ...N, 0, l, eaves, top, k, t);
            vertex(b1[0], G + eaves + roof * h1, b1[1], ...N, l, l, eaves, top, k, t);
            vertex(b0[0], G + eaves + roof * h0, b0[1], ...N, l, l, eaves, top, k, t);
            index.set([w, w + 1, w + 2, w, w + 2, w + 3], n);
            n += 6;
          });
        }
      } else {
        // Its own axes: along its longest wall, and across.
        let [dx, dz, longest] = [1, 0, 0];
        ring.forEach((p, j) => {
          const q = ring[(j + 1) % points];
          const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
          if (l > longest) [dx, dz, longest] = [(q[0] - p[0]) / l, (q[1] - p[1]) / l, l];
        });
        const across = ring.map(p => [p[0] * dx + p[1] * dz, p[1] * dx - p[0] * dz]);
        const [u0, v0] = [0, 1].map(d => Math.min(...across.map(p => p[d])));
        const on = ([x, z], y, edge, coping) => vertex(x, G + y, z, 0, 1, 0, coping ? 1310.6 : x * dx + z * dz - u0, coping ? 0 : z * dx - x * dz - v0, base, top, k, [red, green, blue, edge * 255]);
        const cover = (shape2, y, edge) => {
          const first = v;
          shape2.forEach(p => on(p, y, edge));
          THREE.ShapeUtils.triangulateShape(shape2.map(p => new THREE.Vector2(...p)), []).forEach(([p, q, r]) => {
            index.set([first + p, first + r, first + q], n);
            n += 3;
          });
        };
        const band = (outer, inner, y, e0, e1, coping) => {
          const first = v;
          outer.forEach((p, j) => (on(p, y, e0, coping), on(inner[j], y, e1, coping)));
          outer.forEach((_, j) => {
            const [a, b] = [first + j * 2, first + ((j + 1) % points) * 2];
            index.set([a, a + 1, b + 1, a, b + 1, b], n);
            n += 6;
          });
        };
        const far = Math.hypot(c[0] - front, c[1] - middle);
        const rim = lip && far < NEAR ? inset(ring, 0.35) : null;
        const bed = rim && (inset(ring, 1.75) ?? null);
        if (rim && far > RAISED) {
          cover(ring, top, 1);
          if (bed && wide > 8) roofs.push({ ring: rim, y: G + top, dir: [dx, dz], u: [u0, Math.max(...across.map(p => p[0]))], v: [v0, Math.max(...across.map(p => p[1]))], high: top });
        } else if (rim) {
          band(ring, rim, eaves + lip, 1, 1, true);
          rim.forEach((p, j) => side(p, rim[(j + 1) % points], eaves, eaves, eaves + lip, k, t));
          if (bed) band(rim, bed, top, 0, 1);
          cover(bed ?? rim, top, bed ? 1 : 0.8);
          if (bed && wide > 8) roofs.push({ ring: rim, y: G + top, dir: [dx, dz], u: [u0, Math.max(...across.map(p => p[0]))], v: [v0, Math.max(...across.map(p => p[1]))], high: top });
        } else cover(ring, top, 1);
        if ((style === 1 || style === 4) && top > 17 && top < 125 && wide > 9 && far < 2300 && rand() < 0.5) tanks.push([c[0] + between(-0.2, 0.2) * wide, G + top, c[1] + between(-0.2, 0.2) * wide, between(0.85, 1.25)]);
      }
      if (ahead && n > began) {
        const [x0, x1, z0, z1] = [0, 1].flatMap(d => [Math.min(...ring.map(p => p[d])), Math.max(...ring.map(p => p[d]))]);
        lots.push({ from: began, to: n, spot: [(x0 + x1) / 2, G + base, G + top + 1.2, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0) / 2 + 1] });
      }
      // (A warning light: on the highest part of a building only.)
      if (top > 190 && wide < 26 && rand() < 0.8 && !solids.some(s => s.top > top && Math.abs(s.ring[0][0] - c[0]) < 45 && Math.abs(s.ring[0][1] - c[1]) < 45)) beacons.push([c[0], G + top + 1, c[1]]);
    }
    buildTower({ front, middle, hole, lowPower, tools: { show, material, own, ahead } });
    // (More room was set aside than was needed: only a copy lets go of the rest.)
    const cut = (array, end) => (isHigh ? array.subarray(0, end) : array.slice(0, end));
    const towers = show(
      new THREE.Mesh(
        buffer({ position: [3, cut(position, v * 3)], normal: [4, cut(normal, v * 4), true], aWall: [4, cut(wall, v * 4)], aKind: [4, cut(kind, v * 4), true], aTint: [4, cut(tint, v * 4), true] }, index.subarray(0, n)),
        material(towerVertex, towerFragment, { side: THREE.DoubleSide })
      ),
      10
    );
    const tall = new THREE.Vector2();
    towers.onBeforeRender = (renderer, _, camera) => {
      const height = renderer.getRenderTarget()?.height ?? renderer.getDrawingBufferSize(tall).y;
      const pixel = 2 / (camera.projectionMatrix.elements[5] * height);
      if (!isHigh && pixel === uniforms.uPixel.value) return;
      uniforms.uPixel.value = pixel;
      towers.material.uniformsNeedUpdate = true;
    };
    if (ahead) {
      // (What stands higher than the office's floor: all that a mirror lying on it can show.)
      const peaks = new THREE.BufferGeometry();
      Object.entries(towers.geometry.attributes).forEach(([name, a]) => peaks.setAttribute(name, a));
      peaks.setIndex(new THREE.BufferAttribute(Uint32Array.from(lots.filter(l => l.spot[2] > 0).flatMap(l => [...index.subarray(l.from, l.to)])), 1));
      mirrored = show(new THREE.Mesh(peaks, towers.material), 10);
      mirrored.onBeforeRender = towers.onBeforeRender;
      mirrored.visible = false;
      ahead.carve(towers, lots);
      // (Copied by now: let go of, or what is still to be asked of the city would keep them.)
      position = normal = wall = kind = tint = index = null;
    }
    if (tanks.length) {
      const tank = new THREE.LatheGeometry([[0, 1.9], [1.75, 1.9], [1.75, 5.4], [1.85, 5.45], [0, 6.9]].map(p => new THREE.Vector2(...p)), 14).toNonIndexed();
      const legs = [[-1.1, -1.1], [1.1, -1.1], [1.1, 1.1], [-1.1, 1.1]].map(([a, b]) => new THREE.BoxGeometry(0.16, 1.9, 0.16).translate(a, 0.95, b).toNonIndexed());
      const whole = [tank, ...legs];
      const g = new THREE.BufferGeometry();
      ['position', 'normal'].forEach(name => g.setAttribute(name, new THREE.Float32BufferAttribute(whole.flatMap(w => [...w.attributes[name].array]), 3)));
      if (ahead) weld(g);
      const all = show(new THREE.Mesh(instanced(g, tanks.length, { iAt: [4, tanks.flat()], iSeed: [1, tanks.map(() => rand())] }), material(tankVertex, tankFragment, { side: THREE.DoubleSide })), 10);
      ahead?.split(all, i => [tanks[i][0], tanks[i][1], tanks[i][1] + 9, tanks[i][2], 3]);
    }

    // --- Ground, parks, streets ---
    const glades = []; // (the lamps in the parks)
    let green = null;
    const [mx, mz, reach, H] = head.mask;
    const chart = new THREE.DataTexture(map.mask, H, H, THREE.RedFormat, THREE.UnsignedByteType);
    chart.magFilter = chart.minFilter = THREE.LinearFilter;
    chart.unpackAlignment = 1;
    chart.needsUpdate = true;
    own.push(chart);
    uniforms.uLand.value = chart;
    uniforms.uChart.value.set(mx + front, mz + middle, reach, 0);
    const wet = (x, z) => {
      const [i, j] = [Math.floor(((x - front - mx) / reach) * H), Math.floor(((z - middle - mz) / reach) * H)];
      return i >= 0 && j >= 0 && i < H && j < H && map.mask[j * H + i] < 90;
    };
    show(new THREE.Mesh(new THREE.PlaneGeometry(26000, 26000, 40, 40).rotateX(-Math.PI / 2).translate(6000, G, 0), material(plainVertex, groundFragment)), 11);
    {
      const [points, order] = [[], []];
      let o = 0;
      const plots = [];
      let k0 = 0;
      map.plotPoints.forEach((m, i) => {
        const ring = [];
        for (let j = 0; j < m; j++) ring.push([map.plotShape[k0 + j * 2] / 20 + front, map.plotShape[k0 + j * 2 + 1] / 20 + middle]);
        k0 += m * 2;
        plots.push({ kind: map.plotKinds[i], ring });
      });
      const trees = [];
      for (let i = 0; i < map.trees.length; i += 2) trees.push([map.trees[i] * Q + front, map.trees[i + 1] * Q + middle]);
      const known = new Set(trees.map(([x, z]) => `${Math.round(x / 40)},${Math.round(z / 40)}`));
      const woods = [];
      green = { plots, trees, woods };
      map.parkPoints.forEach(m => {
        const ring = [];
        for (let j = 0; j < m; j++) ring.push(new THREE.Vector2(map.parkShape[o + j * 2] * Q + front, map.parkShape[o + j * 2 + 1] * Q + middle));
        o += m * 2;
        // (Bryant Park has its own ground.)
        if (ring.some(p => Math.hypot(p.x - plots[0].ring[0][0], p.y - plots[0].ring[0][1]) < 12)) return;
        const first = points.length / 3;
        ring.forEach(p => points.push(p.x, G + 0.4, p.y));
        THREE.ShapeUtils.triangulateShape(ring, []).forEach(([a, b, c]) => {
          order.push(first + a, first + c, first + b);
          const size = Math.abs((ring[b].x - ring[a].x) * (ring[c].y - ring[a].y) - (ring[c].x - ring[a].x) * (ring[b].y - ring[a].y)) / 2;
          for (let k = Math.floor(size / 105 + rand()); k > 0; k--) {
            const [p, q] = [Math.sqrt(rand()), rand()];
            const at = [ring[a].x * (1 - p) + ring[b].x * p * (1 - q) + ring[c].x * p * q, ring[a].y * (1 - p) + ring[b].y * p * (1 - q) + ring[c].y * p * q];
            // (Lawns stay open; where the map has the trees themselves, those are enough.)
            if (woods.length < 2600 && Math.sin(at[0] * 0.031) * Math.sin(at[1] * 0.027 + 1) < 0.35 && !known.has(`${Math.round(at[0] / 40)},${Math.round(at[1] / 40)}`)) woods.push(at);
          }
          for (let k = Math.floor(size / 420 + rand()); k > 0; k--) {
            const [p, q] = [Math.sqrt(rand()), rand()];
            const spot = [ring[a].x * (1 - p) + ring[b].x * p * (1 - q) + ring[c].x * p * q, ring[a].y * (1 - p) + ring[b].y * p * (1 - q) + ring[c].y * p * q];
            if (Math.hypot(spot[0] - plots[0].ring[0][0], spot[1] - plots[0].ring[0][1]) > 260) glades.push(spot);
          }
        });
      });
      show(new THREE.Mesh(buffer({ position: [3, new Float32Array(points)] }, new Uint32Array(order)), material(plainVertex, parkFragment, { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })), 10.5);
    }
    const pieces = [];
    for (let i = 0; i < map.ribbonLines.length / 4; i++) {
      const [x0, z0, x1, z1] = [0, 1, 2, 3].map(j => map.ribbonLines[i * 4 + j] * Q + (j % 2 ? middle : front));
      const [half, lanes, one, big, a, b] = map.ribbonBytes.subarray(i * 6, i * 6 + 6);
      pieces.push({ x0, z0, x1, z1, half: half / 10, lanes, one, big, a: a / 10, b: b / 10 });
    }
    const lines = [];
    for (let i = 0; i < map.runLines.length / 4; i++) {
      const [x0, z0, x1, z1] = [0, 1, 2, 3].map(j => map.runLines[i * 4 + j] * Q + (j % 2 ? middle : front));
      const [half10, lanes, one, big] = map.runBytes.subarray(i * 4, i * 4 + 4);
      const l = Math.hypot(x1 - x0, z1 - z0);
      if (l >= 1) lines.push({ x0, z0, dx: (x1 - x0) / l, dz: (z1 - z0) / l, l, half: half10 / 10, lanes, one, big });
    }
    if (open43) openStreet(pieces, lines, 12, -262.7, -649.2);
    agree(pieces, lines);
    const roads = pieces.length; // (those just laid too)
    const [rp, lane, rule, ends, ri] = [new Float32Array(roads * 12), new Float32Array(roads * 16), new Float32Array(roads * 16), new Float32Array(roads * 8), new Uint32Array(roads * 6)];
    for (let i = 0; i < roads; i++) {
      const { x0, z0, x1, z1, half, lanes, one, big, a, b } = pieces[i];
      const l = Math.hypot(x1 - x0, z1 - z0) || 1;
      const [dx, dz] = [(x1 - x0) / l, (z1 - z0) / l];
      const reachOut = half + 9;
      const seed = ((Math.abs(Math.round(-dz * x0 + dx * z0)) * 7919) % 997) / 997; // (the same all along a street)
      [[0, -1], [0, 1], [1, 1], [1, -1]].forEach(([e, s], j) => {
        const q = i * 4 + j;
        rp.set([(e ? x1 : x0) - dz * s * reachOut, G + 0.02, (e ? z1 : z0) + dx * s * reachOut], q * 3);
        lane.set([e * l, s * reachOut, half, l], q * 4);
        rule.set([lanes, one, big, seed], q * 4);
        ends.set([a, b], q * 2);
      });
      ri.set([0, 1, 2, 0, 2, 3].map(j => i * 4 + j), i * 6);
    }
    const streets = buffer({ position: [3, rp], aLane: [4, lane], aRule: [4, rule], aEnds: [2, ends] }, ri);
    show(new THREE.Mesh(streets, material(roadVertex, kerbFragment, { ...added, side: THREE.DoubleSide })), -1.9);
    show(new THREE.Mesh(streets, material(roadVertex, roadFragment, { ...over, side: THREE.DoubleSide })), -1.8);

    // --- Lights and traffic ---
    const few = lowPower ? 2 : 1;
    const points = { position: [], aMove: [], aLight: [], aMore: [] };
    const point = (x, y, z, colour, big, move = [0, 0, 0, 0], more = [0, 0]) => {
      points.position.push(x, y, z);
      points.aLight.push(...colour, big);
      points.aMove.push(...move);
      points.aMore.push(...more);
    };
    const [runs, kerbs, poles, walkers] = [[], [], [], []];
    const tar = tarOf(pieces);
    // Whether a building stands at a spot, nearby. (Each is looked for only in the squares of the map it reaches into.)
    const squares = new Map();
    const SQUARE = 24;
    solids.forEach(({ ring, base }) => {
      if (base >= 4 || Math.hypot(ring[0][0] - front, ring[0][1] - middle) >= 720) return;
      const [i0, i1, j0, j1] = [0, 1].flatMap(d => [Math.min, Math.max].map(f => Math.floor(f(...ring.map(p => p[d])) / SQUARE)));
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        const key = i * 4096 + j;
        if (squares.has(key)) squares.get(key).push(ring);
        else squares.set(key, [ring]);
      }
    });
    const built = (x, z) => squares.get(Math.floor(x / SQUARE) * 4096 + Math.floor(z / SQUARE))?.some(ring => within(ring, x, z)) ?? false;
    // (A car has all four corners on the tar, and none in a building.)
    const parks = (x, z, dx, dz) => [-2.5, 2.5].every(e => [-0.98, 0.98].every(w => {
      const [px, pz] = [x + dx * e - dz * w, z + dz * e + dx * w];
      return tar(px, pz) && !built(px, pz);
    }));
    for (const { x0, z0, dx, dz, l, half, lanes, one, big } of lines) {
      const [x1, z1] = [x0 + dx * l, z0 + dz * l];
      const seed = ((Math.abs(Math.round(-dz * x0 + dx * z0)) * 7919) % 997) / 997;
      const tone = seed > 0.7 ? [1.5, 0.76, 0.32] : [1.45, 1.15, 0.8];
      const far = s => Math.hypot(x0 + dx * s - front, z0 + dz * s - middle);
      for (let s = 16; s < l; s += 32 * few) {
        const away = far(s);
        if (away > 3200 && rand() < 0.5) continue;
        const [x, z] = [x0 + dx * s, z0 + dz * s];
        const high = big === 2 && wet(x, z) ? 42 : 8.5;
        [-1, 1].forEach(k => {
          // (The pole on the kerb, the light at the end of its arm; none in the middle of a crossing.)
          const near = away < 1100 && high < 9;
          const foot = [x - dz * k * (half + 0.55), z + dx * k * (half + 0.55)];
          if (near && tar(...foot)) return;
          const out = near ? half - 1.33 : half + 0.6;
          point(x - dz * k * out, G + high, z + dx * k * out, tone, 2.3);
          if (near && !built(...foot)) poles.push([...foot, Math.atan2(dz * k, -dx * k), 1]);
        });
      }
      const spacing = (big ? 21 : 46) * (l > 1200 ? 1 : 1.3) * few;
      if (Math.min(far(0), far(l), far(l / 2), far(l / 4), far((l * 3) / 4)) < 1900) runs.push({ x0, z0, dx, dz, l, half, lanes, one, big });
      // (Streets that never come near are only lights that go by.)
      else if (l > 45) for (let q = 0; q < lanes; q++) {
        const off = (q - (lanes - 1) / 2) * 3.3;
        const way = one || off > 0 || lanes === 1 ? 1 : -1; // (two-way streets keep to the right)
        const speed = (big === 2 ? between(15, 20) : big ? between(8, 12) : between(5, 8));
        const [sx, sz] = [way > 0 ? x0 : x1, way > 0 ? z0 : z1];
        const start = [sx - dz * off, sz + dx * off];
        for (let s = between(0, spacing); s < l - 6; s += Math.max(7.5, -Math.log(1 - rand() * 0.98) * spacing)) {
          const place = way > 0 ? s : l - s;
          if (far(place) > 3500 && rand() < 0.5) continue;
          point(start[0], G + 0.8, start[1], [between(0.6, 1.1), 0, 0], 2.7, [dx * way, dz * way, speed, s], [l, 0]);
        }
      }
      // On foot, up and down the pavements nearby, a block at a time.
      if (big !== 2 && !lowPower) [-1, 1].forEach(k => {
        const spot = (s, off) => [x0 + dx * s - dz * k * (half + off), z0 + dz * s + dx * k * (half + off)];
        const open = s => far(s) < 700 && [1.4, 4.2].every(off => !tar(...spot(s, off)) && !built(...spot(s, off)));
        for (let s = 2, from = -1; s < l; s += 2) {
          const free = open(s) && s + 2 < l;
          if (free && from < 0) from = s;
          if (free || from < 0) continue;
          const long = s - 2 - from;
          if (long > 16) for (let n = Math.round((long / (big ? 11 : 24)) * between(0.6, 1.3)); n > 0; n--) {
            const [x, z] = spot(from, between(1.5, 4.1));
            walkers.push({ pose: 'walk', x, z, run: [dx, dz, long, between(1.05, 1.6)] });
          }
          from = -1;
        }
      });
      // Parked along both kerbs, nearby.
      if (big !== 2) for (let s = 14; s < l - 14; s += between(5.6, 7.4)) {
        if (far(s) > 620) continue;
        [-1, 1].forEach(k => {
          if (rand() > (big ? 0.35 : 0.8)) return;
          const way = one || k > 0 ? 1 : -1;
          const spot = { x: x0 + dx * s - dz * k * (half - 1.15), z: z0 + dz * s + dx * k * (half - 1.15), dx: dx * way, dz: dz * way };
          if (parks(spot.x, spot.z, dx, dz)) kerbs.push(spot);
        });
      }
    }
    const lawns = [];
    let first = 0;
    map.parkPoints.forEach(m => {
      lawns.push(Array.from({ length: m }, (_, j) => [map.parkShape[(first + j) * 2] * Q + front, map.parkShape[(first + j) * 2 + 1] * Q + middle]));
      first += m;
    });
    // (Which way the nearest street lies.)
    const towards = (x, z) => {
      let [near, way] = [Infinity, [0, 1]];
      lines.forEach(({ x0, z0, dx, dz, l, half }) => {
        const s = Math.min(l, Math.max(0, (x - x0) * dx + (z - z0) * dz));
        const [u, v] = [x0 + dx * s - x, z0 + dz * s - z];
        const d = Math.hypot(u, v);
        if (d - half < near && d > 0.01 && s > 0 && s < l) [near, way] = [d - half, [u / d, v / d]];
      });
      return way;
    };
    // (None stands in the road.)
    green.trees = green.trees.filter(t => !tar(...t));
    const { standing: trees, look: lookAtTrees, load: loadTrees, ...planted } = buildPark({ ...green, tar, towards, lawns, walkers, poles, leaves, front, middle, lowPower, tools: { show, material, instanced, own, point, warm, ahead } });
    glades.forEach(([x, z]) => point(x, G + 4, z, [1.4, 1.1, 0.75], 1.8));
    buildRoofs({ roofs, rand, lowPower, close: ([x, z]) => Math.hypot(x - front, z - middle) < 420, tools: { show, material, ahead } }).lamps.forEach(l => point(...l, [1.5, 1.08, 0.62], 0.9));
    beacons.forEach((b, i) => point(...b, [2.2, 0.07, 0.035], 1.3, undefined, [0, 0.1 + ((i * 0.37) % 0.9)]));
    for (let i = 0; i < map.lights.length; i += 2 * few) {
      const c = rand();
      point(map.lights[i] + front, G + between(5, 14), map.lights[i + 1] + middle, c < 0.6 ? [1.3, 0.72, 0.34] : c < 0.93 ? [1.2, 1.05, 0.85] : [0.6, 0.85, 1.3], between(3.4, 6.5));
    }
    const dots = buffer({ position: [3, new Float32Array(points.position)], aMove: [4, new Float32Array(points.aMove)], aLight: [4, new Float32Array(points.aLight)], aMore: [2, new Float32Array(points.aMore)] });
    show(new THREE.Points(dots, material(pointVertex, pointFragment, added)), -1).onBeforeRender = renderer => {
      const target = renderer.getRenderTarget();
      uniforms.uPixels.value = target ? target.height : renderer.domElement.height;
    };
    plan = buildPlan({ solids, streets: pieces, parks: [...lawns, ...green.plots.slice(0, 1).map(p => p.ring)], land: { data: map.mask, size: H, x: mx + front, z: mz + middle, reach }, ground: G });
    park = { standing: trees, look: lookAtTrees, load: loadTrees };
    traffic = buildTraffic({ runs, kerbs, front, middle, lowPower, tools: { show, material, own, warm, ahead } });
    if (ahead) settle();
    return { buildings: count, vertices: v, points: points.aMore.length / 2, cars: traffic.count, parked: traffic.parked, tanks: tanks.length, ...planted };
  };

  let gone = false;
  // (For the weaker machines.) What a mirror on the floor shows of the city, drawn for it alone; and all the rest in a
  // group of its own, so that it can be left out of there. What doesn't move is given up by the page once the card has it.
  let mirrored = null;
  const rest = new THREE.Group();
  const heavens = new Set(root.children);
  const settle = () => {
    root.children.filter(o => !heavens.has(o) && o !== mirrored).forEach(o => rest.add(o));
    root.add(rest);
    // (three puts things in order by where they are, and only asks once they have been sent. All are measured first:
    // some share their corners.)
    const drawn = [];
    root.traverse(o => o.geometry && drawn.push(o));
    const known = new Map(); // (the towers all share one list of corners: measured once)
    drawn.forEach(o => {
      const it = o.isInstancedMesh ? o : o.geometry;
      if (it.boundingSphere) return;
      const corners = o.isInstancedMesh ? null : it.attributes.position;
      if (known.has(corners)) return (it.boundingSphere = known.get(corners).clone());
      it.computeBoundingSphere();
      if (corners) known.set(corners, it.boundingSphere);
    });
    rest.traverse(o => o.geometry && !Object.values(o.geometry.attributes).some(a => a.usage === THREE.DynamicDrawUsage) && handOver(o.geometry));
  };
  let traffic = null;
  let plan = null;
  let park = null;
  // The photographed surfaces, laid one behind the other in a single texture.
  const layered = (files, S) => Promise.all(files.map(name => new THREE.ImageLoader().loadAsync(`/textures/city/${name}`))).then(images => {
    const canvas = document.createElement('canvas');
    canvas.width = S;
    canvas.height = S * images.length;
    const pen = canvas.getContext('2d', { willReadFrequently: true });
    images.forEach((image, i) => pen.drawImage(image, 0, i * S, S, S));
    const photos = new THREE.DataArrayTexture(new Uint8Array(pen.getImageData(0, 0, S, S * images.length).data.buffer), S, S, images.length);
    photos.colorSpace = THREE.SRGBColorSpace;
    photos.wrapS = photos.wrapT = THREE.RepeatWrapping;
    photos.magFilter = THREE.LinearFilter;
    photos.minFilter = THREE.LinearMipmapLinearFilter;
    photos.generateMipmaps = true;
    photos.anisotropy = byTier(8, 4, 2);
    if (!isHigh) photos.onUpdate = () => (photos.image.data = null);
    photos.needsUpdate = true;
    own.push(photos);
    return { value: photos };
  });
  const surfaces = Promise.all([
    layered(PHOTOS.map(name => `${name}.jpg`), lowPower ? 256 : 512),
    layered(Object.keys(WALLS).map(name => `wall-${name}.webp`), byTier(1024, 512, 256))
  ]).then(([uPhoto, uWall]) => Object.assign(uniforms, { uPhoto, uWall }));
  const ready = Promise.all([fetch('/city/manhattan.bin').then(r => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`city: ${r.status}`)))), surfaces, new THREE.ImageLoader().loadAsync('/textures/city/leaves.webp')]).then(([file, , leaves]) => (gone ? null : build(file, leaves)));

  return {
    root,
    moon,
    ready,
    // What the telescope is turned on (metres; null: nobody is at it): drawn in full.
    look(view) {
      if (view) neighbour.load();
      traffic?.look(view);
      park?.look(view);
    },
    // All that is only seen through the telescope, fetched and made ready beforehand.
    // (On the weaker machines not beforehand, but when the telescope is first used: `look` asks for them.)
    load(renderer, eye) {
      drawer = { renderer, eye };
      if (!isHigh) return Promise.resolve();
      return Promise.all([neighbour.load(), moon.load(), traffic?.load(), park?.load()]);
    },
    // (For the weaker machines.) What `camera` is about to see from `eye` (metres; null: all there is), and whether
    // that is the floor's mirror.
    face: (camera, eye) => ahead?.face(camera, eye),
    mirror(on) {
      if (!ahead) return;
      rest.visible = !on;
      if (mirrored) mirrored.visible = on;
    },
    lit: () => isHigh || uniforms.uScan.value >= 9,
    traffic: () => traffic,
    trees: () => park.standing,
    // The map of it all (plan.js), once it has been read.
    plan: () => plan,
    update(dt, time) {
      traffic?.update(dt, time);
    },
    async prepare(renderer, rest) {
      if (gone || uniforms.uMirror.value) return;
      if (!isHigh) {
        const strip = await new THREE.ImageLoader().loadAsync('/textures/city/around.webp').catch(() => null);
        if (!strip || gone) return;
        const S = strip.height;
        const around = new THREE.CubeTexture(Array.from({ length: 6 }, (_, i) => {
          const face = document.createElement('canvas');
          face.width = face.height = S;
          face.getContext('2d').drawImage(strip, i * S, 0, S, S, 0, 0, S, S);
          return face;
        }));
        Object.assign(around, { colorSpace: THREE.SRGBColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, needsUpdate: true });
        own.push(around);
        renderer.initTexture(around);
        uniforms.uAround.value = around;
        uniforms.uMirror.value = 1;
        return;
      }
      const target = new THREE.WebGLCubeRenderTarget(512, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
      own.push(target);
      const scene = new THREE.Scene();
      const camera = new THREE.CubeCamera(1, 16000, target);
      camera.position.set(front + 165, -60, middle + 120); // (over Bryant Park: nothing near)
      camera.coordinateSystem = renderer.coordinateSystem;
      camera.updateCoordinateSystem();
      camera.updateMatrixWorld();
      // (As many lamps as there are in the office, unlit: the same shaders do.)
      let office = root;
      while (office.parent) office = office.parent;
      office.traverse(o => {
        if (!o.isLight) return;
        const lamp = new o.constructor();
        lamp.intensity = 0;
        lamp.castShadow = o.castShadow;
        scene.add(lamp);
      });
      // (A side at a time, the page free in between.)
      for (let side = 0; side < 6 && !gone; side++) {
        const parent = root.parent;
        const scan = uniforms.uScan.value;
        scene.add(root);
        uniforms.uScan.value = 10;
        scene.updateMatrixWorld(true);
        target.texture.generateMipmaps = side === 5;
        renderer.setRenderTarget(target, side);
        renderer.render(scene, camera.children[side]);
        renderer.setRenderTarget(null);
        uniforms.uScan.value = scan;
        parent?.add(root);
        await rest();
      }
      root.updateWorldMatrix(true, true);
      uniforms.uAround.value = target.texture;
      uniforms.uMirror.value = 1;
    },
    dispose() {
      gone = true;
      own.forEach(o => o.dispose());
    }
  };
}
