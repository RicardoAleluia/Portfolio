import * as THREE from 'three';
import { canvasTexture, seeded } from './kit';

// What a blade leaves behind, material by material: the look of a cut in a surface (its depth worked out at every
// pixel, so that one looks down into it), and of what is inside a thing that has been cut through.

const NOISE = /* glsl */ `
  float cutHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float cutNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(cutHash(i), cutHash(i + vec2(1.0, 0.0)), f.x), mix(cutHash(i + vec2(0.0, 1.0)), cutHash(i + vec2(1.0, 1.0)), f.x), f.y);
  }`;

// The insides of a machine, for whatever is hollow: a board and its parts, cables, a bracket. 20 cm across.
const drawGuts = (g, w) => {
  const rand = seeded(77);
  const any = (a, b) => a + rand() * (b - a);
  g.fillStyle = '#121316';
  g.fillRect(0, 0, w, w);
  const part = (x, y, a, b, fill, high = 'rgba(255,255,255,0.16)') => {
    g.fillStyle = 'rgba(0,0,0,0.6)';
    g.fillRect(x + 3, y + 4, a, b);
    g.fillStyle = fill;
    g.fillRect(x, y, a, b);
    g.fillStyle = high;
    g.fillRect(x, y, a, 1.5);
    g.fillRect(x, y, 1.5, b);
  };
  // Sheet steel behind, with its holes.
  for (let i = 0; i < 5; i++) part(any(-40, w), any(-40, w), any(90, 260), any(60, 180), ['#4d5157', '#383b40', '#5d6168'][i % 3]);
  [[20, 40, 230, 190], [270, 250, 220, 230], [300, 20, 180, 120]].forEach(([x, y, a, b]) => {
    part(x, y, a, b, '#0f3b2a', 'rgba(120,220,170,0.25)');
    g.strokeStyle = 'rgba(58,140,100,0.75)';
    g.lineWidth = 1.2;
    for (let i = 0; i < 34; i++) {
      let [u, v] = [x + any(6, a - 6), y + any(6, b - 6)];
      g.beginPath();
      g.moveTo(u, v);
      for (let k = 0; k < 3; k++) {
        if (rand() < 0.5) u = Math.min(x + a - 4, Math.max(x + 4, u + any(-60, 60)));
        else v = Math.min(y + b - 4, Math.max(y + 4, v + any(-60, 60)));
        g.lineTo(u, v);
      }
      g.stroke();
    }
    for (let i = 0; i < 5; i++) {
      const [u, v, c, d] = [x + any(8, a - 50), y + any(8, b - 40), any(18, 44), any(14, 34)];
      g.fillStyle = '#b9bcc0';
      for (let k = 2; k < c - 2; k += 4) (g.fillRect(u + k, v - 3, 2, 3), g.fillRect(u + k, v + d, 2, 3));
      part(u, v, c, d, '#17181b');
    }
    for (let i = 0; i < 26; i++) part(x + any(4, a - 12), y + any(4, b - 9), 7, 4, ['#8a6b43', '#c8c2b4', '#1c1d20'][Math.floor(rand() * 3)]);
    for (let i = 0; i < 4; i++) {
      const [u, v, r] = [x + any(14, a - 14), y + any(14, b - 14), any(7, 12)];
      const s = g.createRadialGradient(u - r * 0.3, v - r * 0.3, 1, u, v, r);
      s.addColorStop(0, '#e4e6ea');
      s.addColorStop(0.75, '#8d9198');
      s.addColorStop(1, '#1c2c55');
      g.fillStyle = s;
      g.beginPath();
      g.arc(u, v, r, 0, 7);
      g.fill();
    }
  });
  // Cables, in bundles.
  for (let b = 0; b < 4; b++) {
    const [x0, y0, x1, y1] = [any(0, w), any(0, w), any(0, w), any(0, w)];
    ['#a3231d', '#1b1c1f', '#c79a1c', '#23539c', '#d9d9d6', '#1b1c1f'].slice(0, 3 + (b % 4)).forEach((c, i) => {
      const line = (wide, style, off = 0) => {
        g.lineWidth = wide;
        g.strokeStyle = style;
        g.beginPath();
        g.moveTo(x0 + i * 6 + off, y0 + off);
        g.bezierCurveTo(x0 + 80 + i * 6 + off, y0 + 120 + off, x1 - 90 + i * 7 + off, y1 - 60 + off, x1 + i * 6 + off, y1 + off);
        g.stroke();
      };
      line(8, 'rgba(0,0,0,0.5)', 2.5);
      line(5.5, c);
      line(1.4, 'rgba(255,255,255,0.3)', -1.2);
    });
  }
};

/** row: how each material opens. wide, deep: half the opening and how far down it goes (m), of a cut and of a thrust. */
export const OPENS = {
  wood: { row: 0, wide: 0.0042, deep: 0.017, lip: 2.8 },
  metal: { row: 1, wide: 0.0016, deep: 0.0018, lip: 1.7 },
  fabric: { row: 2, wide: 0.0095, deep: 0.034, lip: 1.7 },
  panel: { row: 3, wide: 0.0036, deep: 0.011, lip: 3 },
  stone: { row: 4, wide: 0.003, deep: 0.0035, lip: 3 },
  plastic: { row: 5, wide: 0.0026, deep: 0.008, lip: 2.2 },
  paper: { row: 6, wide: 0.0022, deep: 0.004, lip: 1.5 },
  ceramic: { row: 4, wide: 0.0025, deep: 0.004, lip: 3 },
  glass: { row: 5, wide: 0.0018, deep: 0.003, lip: 2 },
  leaf: { row: 6, wide: 0.002, deep: 0.002, lip: 1.5 },
  earth: { row: 0, wide: 0.008, deep: 0.02, lip: 2 }
};

export function buildCutLook(kit) {
  const { std, tex, mats } = kit;
  const loader = new THREE.TextureLoader();
  const load = (name, colour, metres) => {
    const t = tex(loader.load(`/textures/pbr/${name}.jpg`));
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1 / metres, 1 / metres);
    t.anisotropy = 8;
    if (colour) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const [foam, foamN, board, boardN] = [load('foam_c', true, 0.17), load('foam_n', false, 0.17), load('board_c', true, 0.24), load('board_n', false, 0.24)];
  const guts = tex(canvasTexture(512, 512, drawGuts));
  guts.wrapS = guts.wrapT = THREE.MirroredRepeatWrapping;
  guts.anisotropy = 8;

  // --- A cut in a surface. cut: half the opening there, how deep, the material's row, how far across from the middle (m);
  // across: the way that is; uv: how far along (m), how light its cloth is ---
  const groove = std({ color: '#ffffff', metalness: 0, roughness: 0.9, side: THREE.DoubleSide, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  groove.userData.own = {
    key: 'groove-1',
    compile: shader => {
      shader.uniforms.uFoam = { value: foam };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 cut;\nattribute vec3 across;\nvarying vec4 vCut;\nvarying vec3 vAcross;\nvarying float vAlong;\nvarying float vCloth;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCut = cut;\nvAcross = normalMatrix * across;\nvAlong = uv.x;\nvCloth = uv.y;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nuniform sampler2D uFoam;\nvarying vec4 vCut;\nvarying vec3 vAcross;\nvarying float vAlong;\nvarying float vCloth;\n${NOISE}`)
        .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
          float cutRough = 0.9;
          float cutMetal = 0.0;
          vec3 cutNormal;
          {
            float X = vCut.w, Y = vAlong, D = max(vCut.y, 1e-4);
            int row = int(vCut.z + 0.5);
            vec3 T = normalize(vAcross), N = normalize(vNormal);
            vec3 E = -normalize(vViewPosition);
            if (dot(E, N) > 0.0) N = -N;
            vec3 B = cross(N, T);
            vec3 d = vec3(dot(E, T), dot(E, B), min(dot(E, N), -0.05));
            // Its edges: torn in wood, chipped in lacquer, clean in metal and cloth.
            float torn = row == 0 ? 0.62 : row == 3 ? 0.55 : row == 4 ? 0.6 : row == 2 ? 0.22 : 0.16;
            float often = row == 2 ? 90.0 : row == 0 ? 150.0 : 260.0;
            float wR = vCut.x * (1.0 - torn * cutNoise(vec2(Y * often, 3.7))) + 1e-5;
            float wL = vCut.x * (1.0 - torn * cutNoise(vec2(Y * often, 17.3))) + 1e-5;
            // Where the look goes in, down one side or the other.
            float tR = -D * (1.0 - X / wR) / (d.z - D * d.x / wR);
            float tL = -D * (1.0 + X / wL) / (d.z + D * d.x / wL);
            bool right = tR > 0.0 && X + d.x * tR >= 0.0;
            float t = right ? tR : tL;
            float deep = clamp(-d.z * t, 0.0, D);
            float k = deep / D;
            float along = Y + d.y * t;
            vec3 wall = right ? normalize(vec3(-D, 0.0, wR)) : normalize(vec3(D, 0.0, wL));
            float edge = min(wR - X, X + wL);
            float open = smoothstep(-fwidth(X), fwidth(X) * 0.5, edge);
            float out1 = clamp(-edge / vCut.x, 0.0, 4.0);
            vec3 inner, lip;
            float lipped = 0.0;
            float dark = 0.12 + 0.88 * exp(-deep / (vCut.x * 2.2));
            if (row == 0) {
              float fibre = cutNoise(vec2(along * 70.0, deep * 1700.0)) * 0.6 + cutNoise(vec2(along * 260.0, deep * 5200.0)) * 0.4;
              inner = mix(vec3(0.53, 0.29, 0.13), vec3(0.24, 0.11, 0.045), k) * (0.55 + 0.9 * fibre);
              wall.y += (fibre - 0.5) * 0.7;
              // Veneer lifted off along the grain.
              float bare = cutNoise(vec2(Y * 34.0, X * 900.0)) * 0.65 + cutNoise(vec2(Y * 130.0, X * 2600.0)) * 0.35;
              lipped = smoothstep(0.0, 0.1, bare - 0.36 - out1 * 0.21);
              lip = vec3(0.5, 0.28, 0.13) * (0.6 + 0.7 * cutNoise(vec2(Y * 90.0, X * 6000.0)));
            } else if (row == 1) {
              float drag = cutNoise(vec2(along * 14.0, deep * 26000.0));
              inner = vec3(0.78, 0.8, 0.83) * (0.7 + 0.4 * drag);
              dark = mix(1.0, 0.45, k);
              cutMetal = 1.0;
              cutRough = 0.2 + 0.25 * drag;
              lipped = 1.0 - smoothstep(0.12, 0.42, out1);
              lip = vec3(0.86, 0.88, 0.9);
            } else if (row == 2) {
              float thread = cutNoise(vec2(along * 1500.0, deep * 700.0));
              vec3 cloth = vec3(1.0, 0.98, 0.94) * vCloth * (0.45 + 0.7 * thread);
              vec3 stuffed = texture2D(uFoam, vec2(along, deep) * 5.9).rgb * vec3(0.72, 0.68, 0.58);
              inner = mix(cloth, stuffed, smoothstep(0.0011, 0.0021, deep + 0.0009 * thread));
              dark = 0.07 + 0.93 * exp(-deep / (vCut.x * 1.15));
              wall = normalize(wall + vec3(0.0, 0.5 * (thread - 0.5), 0.35));
              lip = vec3(0.0);
              lipped = 0.45 * exp(-out1 * 5.0);
            } else if (row == 3) {
              float grit = cutNoise(vec2(along, deep) * 900.0) * 0.6 + cutNoise(vec2(along, deep) * 2600.0) * 0.4;
              inner = mix(vec3(0.72, 0.72, 0.7), vec3(0.36, 0.24, 0.14) * (0.65 + 0.6 * grit), smoothstep(0.0007, 0.0012, deep));
              // Lacquer comes away in flakes, down to its primer.
              float flake = cutNoise(vec2(Y, X) * 210.0) * 0.7 + cutNoise(vec2(Y, X) * 640.0) * 0.3;
              lipped = smoothstep(0.0, 0.03, flake - 0.3 - out1 * 0.24);
              lip = vec3(0.66, 0.66, 0.64) * (0.85 + 0.25 * grit);
            } else if (row == 4) {
              float grit = cutNoise(vec2(along, deep) * 700.0);
              inner = vec3(0.42, 0.41, 0.39) * (0.6 + 0.7 * grit);
              float dust = cutNoise(vec2(Y, X) * 420.0);
              lipped = smoothstep(0.1, 0.6, dust - out1 * 0.3) * 0.75;
              lip = vec3(0.55, 0.54, 0.51);
            } else if (row == 5) {
              inner = vec3(0.075, 0.078, 0.083) * (0.7 + 0.6 * cutNoise(vec2(along * 40.0, deep * 4000.0)));
              cutRough = 0.55;
              lipped = 0.5 * exp(-out1 * 2.6) * (0.5 + 0.5 * cutNoise(vec2(Y * 300.0, X * 300.0)));
              lip = vec3(0.5, 0.52, 0.54);
            } else {
              inner = vec3(0.02);
              lipped = 1.0 - smoothstep(0.2, 0.5, out1);
              lip = vec3(0.8, 0.78, 0.74);
            }
            diffuseColor = vec4(mix(lip, inner * dark, open), max(open, lipped));
            if (diffuseColor.a < 0.004) discard;
            wall = mix(vec3(0.0, 0.0, 1.0), wall, open);
            cutNormal = normalize(T * wall.x + B * wall.y + N * wall.z);
          }`)
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nroughnessFactor = cutRough;\nmetalnessFactor = cutMetal;')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = cutNormal;');
    }
  };

  // --- What is inside ---
  const board1 = std({ color: '#d8c9b4', map: board, normalMap: boardN, normalScale: new THREE.Vector2(1.6, 1.6), metalness: 0, roughness: 0.95 });
  const padding = std({ color: '#b3a88c', map: foam, normalMap: foamN, normalScale: new THREE.Vector2(1.5, 1.5), metalness: 0, roughness: 1 });
  // Metal just cut: bright, with the marks of the edge all one way.
  const bright = std({ color: '#d3d6da', metalness: 1, roughness: 0.3 });
  bright.userData.own = {
    key: 'bright-1',
    compile: shader => {
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vCutUv;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCutUv = uv;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec2 vCutUv;\n${NOISE}`)
        .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
          float drag = cutNoise(vec2(vCutUv.x * 60.0, vCutUv.y * 5200.0)) * 0.6 + cutNoise(vec2(vCutUv.x * 25.0, vCutUv.y * 1500.0)) * 0.4;
          roughnessFactor = 0.16 + 0.42 * drag;
          diffuseColor.rgb *= 0.78 + 0.3 * drag;`);
    }
  };
  const grey = std({ color: '#43464b', metalness: 0, roughness: 0.62 });
  const stone = std({ color: '#a19d95', metalness: 0, roughness: 1, normalMap: boardN, normalScale: new THREE.Vector2(2, 2) });
  const pages = std({ color: '#e6dfcd', metalness: 0, roughness: 0.95 });
  pages.userData.own = {
    key: 'pages-1',
    compile: shader => {
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vCutUv;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCutUv = uv;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec2 vCutUv;\n${NOISE}`)
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 0.74 + 0.3 * cutNoise(vec2(vCutUv.x * 2600.0, vCutUv.y * 6.0));');
    }
  };
  // Potting soil cut through: dark, with roots that wander through it, bark, pebbles and white perlite.
  const soilMap = tex(new THREE.TextureLoader().load('/textures/plants/soil.webp'));
  soilMap.colorSpace = THREE.SRGBColorSpace;
  soilMap.wrapS = soilMap.wrapT = THREE.RepeatWrapping;
  soilMap.repeat.set(6, 6);
  const withUv = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vCutUv;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCutUv = uv;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vCutUv;\n${NOISE}`);
  };
  const soil = std({ color: '#b9aca0', map: soilMap, normalMap: boardN, normalScale: new THREE.Vector2(2.4, 2.4), metalness: 0, roughness: 1 });
  soil.userData.own = {
    key: 'soil-1',
    compile: shader => {
      withUv(shader);
      shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
          {
            vec2 p = vCutUv;
            diffuseColor.rgb *= 0.55 + 0.75 * cutNoise(p * 90.0) * (0.6 + 0.8 * cutNoise(p * 330.0));
            // (Roots: where a slow noise passes through its middle; thick ones few, fine ones many.)
            vec2 q = p + 0.012 * vec2(cutNoise(p * 60.0), cutNoise(p * 60.0 + 7.0));
            float thick = abs(cutNoise(q * 17.0) - 0.5) / 17.0, fine = abs(cutNoise(q * 46.0 + 3.0) - 0.5) / 46.0;
            float root = max(1.0 - smoothstep(0.0004, 0.0008, thick), 0.8 * (1.0 - smoothstep(0.00022, 0.0005, fine))) * step(0.36, cutNoise(p * 24.0 + 11.0));
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.36, 0.26, 0.155) * (0.7 + 0.5 * cutNoise(p * 700.0)), root);
            vec2 cell = floor(p / 0.013), at = fract(p / 0.013) - 0.5;
            float r = cutHash(cell + 0.5);
            vec2 off = (vec2(cutHash(cell + 1.5), cutHash(cell + 2.5)) - 0.5) * 0.5;
            float grain = step(0.72, r) * (1.0 - smoothstep(0.10, 0.16, length((at - off) * vec2(1.0, 1.4)) - 0.10 * (r - 0.72)));
            diffuseColor.rgb = mix(diffuseColor.rgb, r > 0.9 ? vec3(0.70, 0.68, 0.63) : r > 0.81 ? vec3(0.26, 0.24, 0.22) : vec3(0.20, 0.11, 0.055), grain);
          }`);
    }
  };
  // Green wood: pale, in fine lines. And the flesh of a leaf.
  const sap = std({ color: '#d2b483', normalMap: boardN, normalScale: new THREE.Vector2(0.5, 0.5), metalness: 0, roughness: 0.85 });
  sap.userData.own = {
    key: 'sap-1',
    compile: shader => {
      withUv(shader);
      shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 0.62 + 0.30 * cutNoise(vec2(vCutUv.x * 1500.0, vCutUv.y * 60.0)) + 0.25 * cutNoise(vCutUv * 190.0);');
    }
  };
  const flesh = std({ color: '#8fae5e', metalness: 0, roughness: 0.5 });
  // A machine's inside, some way behind the cut.
  const hollow = std({ color: '#ffffff', metalness: 0.25, roughness: 0.55 });
  hollow.userData.own = {
    key: 'hollow-1',
    compile: shader => {
      shader.uniforms.uGuts = { value: guts };
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vCutUv;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCutUv = uv;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vCutUv;\nuniform sampler2D uGuts;').replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
          {
            vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition);
            vec2 ux = dFdx(vCutUv), uy = dFdy(vCutUv);
            vec3 N = normalize(vNormal), E = -normalize(vViewPosition);
            if (dot(E, N) > 0.0) N = -N;
            float det = ux.x * uy.y - ux.y * uy.x;
            vec3 T = (px * uy.y - py * ux.y) * sign(det), B = (py * ux.x - px * uy.x) * sign(det);
            vec2 go = vec2(dot(E, normalize(T + 1e-9)), dot(E, normalize(B + 1e-9))) / max(0.25, -dot(E, N));
            vec3 near = texture2D(uGuts, (vCutUv + go * 0.008) * 5.0).rgb;
            vec3 far = texture2D(uGuts, (vCutUv + go * 0.026) * 4.1 + 0.37).rgb;
            float front = smoothstep(0.03, 0.12, max(near.r, max(near.g, near.b)));
            diffuseColor.rgb = mix(far * 0.35, near * 0.85, front);
          }`);
    }
  };

  // band: how thick the skin of a thing is, seen from its cut side (m); bare: in the colour of what is inside, not its own.
  const INSIDE = {
    wood: { inner: board1, band: 0.0012 },
    fabric: { inner: padding, band: 0.0024 },
    metal: { inner: bright, hollow, band: 0.0022, bare: bright },
    plastic: { inner: grey, hollow, band: 0.0022, bare: grey },
    panel: { inner: board1, band: 0.001 },
    stone: { inner: stone, band: 0 },
    ceramic: { inner: stone, band: 0.0008 },
    paper: { inner: pages, band: 0 },
    earth: { inner: soil, band: 0 },
    trunk: { inner: sap, band: 0.0016 },
    leaf: { inner: flesh, band: 0.0002 }
  };
  return { groove, inside: kind => (kind === 'glass' ? null : INSIDE[kind] ?? INSIDE.plastic), materials: [groove, board1, padding, bright, grey, stone, pages, soil, sap, flesh, hollow] };
}
