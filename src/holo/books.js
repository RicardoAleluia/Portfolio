import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { axle, block, canvasTexture, plate } from './kit';

// A row of hardback books, in metres, each made as a binder does it: a case of boards and a rounded spine folded
// from one cloth (or in a printed jacket), the joint pressed in beside the spine, the block of pages set back
// inside it, a headband at the top and the foot. What the spines say is printed on one sheet for all of them, with
// a second one for where the foil is. The row stands on y = 0 from x = 0 to the right, its spines towards +z.
const SERIF = "Georgia, 'Times New Roman', serif";
const SANS = "'Space Grotesk', system-ui, sans-serif";
const MONO = "'JetBrains Mono', ui-monospace, monospace";
const BOARD = 0.0026;
const FOIL = '#e0b566';
// [title, look, cloth, ink, thickness, height, depth]
const ROW = [
  ['Algoritmos', 'gilt', '#1d2b3c', FOIL, 0.041, 0.241, 0.168],
  ['Estruturas de Dados', 'gilt', '#1d2b3c', FOIL, 0.036, 0.241, 0.168],
  ['Sistemas Operativos', 'gilt', '#1d2b3c', FOIL, 0.044, 0.241, 0.168],
  ['TypeScript', 'jacket', '#e9e6df', '#1b1d21', 0.026, 0.229, 0.156],
  ['React', 'jacket', '#17191d', '#8fd9ee', 0.021, 0.229, 0.156],
  ['Node.js', 'jacket', '#2d4a3b', '#eef1ea', 0.024, 0.226, 0.155],
  ['Cibersegurança', 'gilt', '#4a2219', FOIL, 0.042, 0.218, 0.15],
  ['Bases de Dados', 'plain', '#8d8471', '#26231d', 0.033, 0.252, 0.172],
  ['Redes', 'plain', '#59262a', '#e8dcc6', 0.028, 0.234, 0.16],
  ['Python', 'jacket', '#dcd7cb', '#8a3a22', 0.03, 0.223, 0.152],
  ['Linux', 'plain', '#22252a', '#e9e6df', 0.022, 0.246, 0.17],
  ['Criptografia', 'gilt', '#33413c', FOIL, 0.029, 0.212, 0.145],
  ['Testes de Intrusão', 'plain', '#b9ab8f', '#2a2d33', 0.027, 0.232, 0.158]
];
const STACK = [
  ['Engenharia de Software', 'ribs', '#2a2f27', FOIL, 0.043, 0.25, 0.17],
  ['Design de Interfaces', 'jacket', '#ece9e2', '#20242a', 0.027, 0.236, 0.165],
  ['Inteligência Artificial', 'plain', '#6b3a2a', '#efe3cd', 0.026, 0.212, 0.15]
];

// The case cut across: from one fore-edge round the spine to the other, and back along its inside.
const caseShape = (t, d) => {
  const s = new THREE.Shape();
  const [x, back, joint] = [t / 2, -d / 2, d / 2 - 0.0095];
  const swell = 0.005 + t * 0.09; // how far the spine rounds out
  const press = 0.0013;
  // (y in the drawing is −z.)
  const line = inner => {
    const w = x - inner;
    const side = k => [[k * w, back], [k * w, joint], [k * (w - press), joint + 0.0032]];
    const n = 14;
    const bow = Array.from({ length: n + 1 }, (_, i) => {
      const a = (i / n) * 2 - 1;
      return [a * w, joint + 0.0066 - inner + swell * (1 - a * a) ** 0.62];
    });
    return [...side(-1), ...bow, ...side(1).reverse()];
  };
  [...line(0), ...line(BOARD).reverse()].forEach(([px, z], i) => s[i ? 'lineTo' : 'moveTo'](px, -z));
  s.closePath();
  return { shape: s, joint: joint + 0.004, front: joint + 0.0066 + swell };
};

const MM = 4000; // the sheet: pixels to a metre
const SHEET = [2048, 1056];

export function buildBooks(kit) {
  const { std, tex } = kit;
  const root = new THREE.Group();
  const all = [...ROW, ...STACK];
  // --- The sheet the spines are printed on ---
  let x = 6;
  const strips = all.map(([, , , , t]) => {
    const strip = { x, w: Math.round(t * MM) };
    x += strip.w + 22;
    return strip;
  });
  const scale = SHEET[0] / Math.max(SHEET[0], x);
  const paint = foilOnly => (g, W, H) => {
    // (The second sheet: green is roughness, blue is metal.)
    g.fillStyle = foilOnly ? 'rgb(0,220,0)' : '#808080';
    g.fillRect(0, 0, W, H);
    g.scale(scale, 1);
    all.forEach(([title, look, cloth, ink, t, h], i) => {
      const { x: sx, w } = strips[i];
      const tall = h * MM;
      const rough = look === 'jacket' ? 105 : 222;
      const foil = ink === FOIL;
      const inked = foilOnly ? (foil ? 'rgb(0,88,255)' : `rgb(0,${rough},0)`) : ink;
      g.save();
      g.translate(sx, H - tall);
      g.beginPath();
      g.rect(-11, -40, w + 22, tall + 40);
      g.clip();
      g.fillStyle = foilOnly ? `rgb(0,${rough},0)` : cloth;
      g.fillRect(-11, -40, w + 22, tall + 40);
      const rule = (y, thick, inset = 0) => (g.fillRect(inset, y, w - inset * 2, thick));
      g.fillStyle = inked;
      // The title runs up the spine, as on books here.
      const say = (text, from, to, size, font, weight = 600, spacing = 0) => {
        g.save();
        g.translate(w / 2, tall - from);
        g.rotate(-Math.PI / 2);
        g.textAlign = 'left';
        g.textBaseline = 'middle';
        g.letterSpacing = `${spacing}px`;
        let px = Math.min(size, w * 0.62);
        g.font = `${weight} ${px}px ${font}`;
        const wide = g.measureText(text).width;
        if (wide > to - from) g.font = `${weight} ${(px *= (to - from) / wide)}px ${font}`;
        g.fillText(text, 0, px * 0.05);
        g.restore();
      };
      const mark = (y, r) => {
        g.save();
        g.translate(w / 2, y);
        g.strokeStyle = inked;
        g.lineWidth = Math.max(2, r * 0.16);
        g.beginPath();
        g.moveTo(-r * 0.8, r * 0.75);
        g.lineTo(0, -r * 0.8);
        g.lineTo(r * 0.8, r * 0.75);
        g.moveTo(-r * 0.42, r * 0.16);
        g.lineTo(r * 0.42, r * 0.16);
        g.stroke();
        g.restore();
      };
      const small = Math.min(16, w * 0.18);
      if (look === 'gilt') {
        [[34, 7], [46, 2], [tall - 41, 7], [tall - 50, 2], [176, 2], [tall - 176, 2]].forEach(([y, k]) => rule(y, k));
        say(title, 214, tall - 206, 66, SERIF, 400, 2);
        mark(tall - 112, small * 1.4);
        // A lozenge between the rules at the top.
        g.save();
        g.translate(w / 2, 112);
        g.rotate(Math.PI / 4);
        g.strokeStyle = inked;
        g.lineWidth = 2.5;
        g.strokeRect(-small, -small, small * 2, small * 2);
        g.fillRect(-small * 0.4, -small * 0.4, small * 0.8, small * 0.8);
        g.restore();
      } else if (look === 'ribs') {
        [0.14, 0.32, 0.68, 0.86].forEach(k => (rule(tall * k - 13, 2.5), rule(tall * k + 11, 2.5)));
        [[20, 5], [tall - 25, 5]].forEach(([y, k]) => rule(y, k));
        say(title, tall * 0.35, tall * 0.65, 56, SERIF, 400, 1);
        mark(tall * 0.77, small * 1.3);
        mark(tall * 0.23, small * 1.3);
      } else if (look === 'jacket') {
        g.save();
        g.globalAlpha = foilOnly ? 0 : 1;
        rule(0, 118);
        g.restore();
        say(title, 150, tall - 180, 76, SANS, 700, 0);
        rule(tall - 104, 2, w * 0.25);
        mark(tall - 62, small * 1.3);
      } else {
        say(title, 170, tall - 96, 62, MONO, 600, 0);
        rule(tall - 132, 3, w * 0.22);
        mark(tall - 74, small * 1.3);
      }
      if (!foilOnly) {
        // The cloth takes a little less light along its joints, and has been handled at its ends.
        const s = g.createLinearGradient(0, 0, w, 0);
        [[0, 0.26], [0.14, 0], [0.86, 0], [1, 0.26]].forEach(([at, a]) => s.addColorStop(at, `rgba(0,0,0,${a})`));
        g.fillStyle = s;
        g.fillRect(0, 0, w, tall);
        [[0, 10], [tall, -10]].forEach(([y, by]) => {
          const e = g.createLinearGradient(0, y, 0, y + by);
          e.addColorStop(0, 'rgba(255,244,226,0.16)');
          e.addColorStop(1, 'rgba(255,244,226,0)');
          g.fillStyle = e;
          g.fillRect(0, Math.min(y, y + by), w, 10);
        });
      }
      g.restore();
    });
  };
  const map = tex(canvasTexture(...SHEET, paint(false)));
  const foil = tex(canvasTexture(...SHEET, paint(true), false));
  map.channel = foil.channel = 1;
  const printed = { map, roughnessMap: foil, metalnessMap: foil, roughness: 1, metalness: 1 };
  const { normalMap } = kit.surface('linen', 7, { normal: 0.55 });
  const cloth = std({ ...printed, normalMap, normalScale: new THREE.Vector2(0.55, 0.55) });
  const jacket = std(printed);
  const edges = tex(
    canvasTexture(256, 64, (g, w, h) => {
      g.fillStyle = '#e4dac3';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 128; i++) {
        const k = Math.sin(i * 12.9898) * 43758.5453;
        g.fillStyle = `rgba(96,78,48,${0.1 + 0.3 * (k - Math.floor(k))})`;
        g.fillRect(i * 2, 0, 1, h);
      }
    })
  );
  edges.wrapS = edges.wrapT = THREE.RepeatWrapping;
  edges.repeat.set(1 / 0.016, 1 / 0.05);
  const pages = std({ map: edges, metalness: 0, roughness: 0.92 });
  const band = std({ color: '#b9a37a', metalness: 0, roughness: 0.8 });

  // --- Binding ---
  [cloth, jacket, pages, band].forEach(m => (m.userData.kind = 'paper'));
  const parts = new Map([[cloth, []], [jacket, []], [pages, []], [band, []]]);
  const matrix = new THREE.Matrix4();
  const bind = (i, place) => {
    const [, look, , , t, h, d] = all[i];
    const { shape, joint, front } = caseShape(t, d);
    const { x: sx, w } = strips[i];
    const on = look === 'jacket' ? jacket : cloth;
    const add = (geometry, material, sheet = false) => {
      if (sheet) {
        // Where each corner lies on the printed sheet: on the spine's own strip, or on the bare cloth beside it.
        const { position: p, normal: n } = geometry.attributes;
        const at = new Float32Array(p.count * 2);
        for (let v = 0; v < p.count; v += 3) {
          const spine = [0, 1, 2].every(k => p.getZ(v + k) > joint - 1e-5) && n.getZ(v) + n.getZ(v + 1) + n.getZ(v + 2) > 0.6;
          for (let k = v; k < v + 3; k++) {
            const across = spine ? 1 + Math.min(1, Math.max(0, p.getX(k) / t + 0.5)) * (w - 2) : -7;
            at[k * 2] = ((sx + across) * scale) / SHEET[0];
            at[k * 2 + 1] = (Math.min(h, Math.max(0, p.getY(k))) * MM) / SHEET[1];
          }
        }
        geometry.setAttribute('uv1', new THREE.BufferAttribute(at, 2));
      }
      parts.get(material).push((geometry.index ? geometry.toNonIndexed() : geometry).applyMatrix4(place));
    };
    add(plate(shape, h, 0.0006, 4).rotateX(-Math.PI / 2).translate(0, h / 2, 0), on, true);
    const square = 0.0032;
    add(block(t - BOARD * 2 + 0.0004, h - square * 2, d - 0.0125, 0.0012).translate(0, h / 2, -0.0018), pages);
    [square + 0.0004, h - square - 0.0004].forEach(y => add(axle(0.0015, t - BOARD * 2 - 0.002, 0.0004, 10).translate(0, y, d / 2 - 0.0075), band));
    if (look === 'ribs') {
      // The cords it is sewn on, showing through the spine.
      const cord = new THREE.Shape();
      const n = 16;
      const bow = a => front - (front - joint - 0.0015) * (1 - (1 - a * a) ** 0.62);
      for (let k = 0; k <= n; k++) cord[k ? 'lineTo' : 'moveTo'](((k / n) * 2 - 1) * (t / 2 - 0.0004), -(bow((k / n) * 2 - 1) + 0.0012));
      for (let k = n; k >= 0; k--) cord.lineTo(((k / n) * 2 - 1) * (t / 2 - 0.003), -(bow((k / n) * 2 - 1) - 0.003));
      cord.closePath();
      [0.14, 0.32, 0.68, 0.86].forEach(k => add(plate(cord, 0.0036, 0.0012, 4).rotateX(-Math.PI / 2).translate(0, h * (1 - k), 0), on, true));
    }
  };
  // (Spines nearly in line, as a hand leaves them.)
  const FRONT = 0.086;
  const LEAN = 0.13;
  let at = 0;
  ROW.forEach(([, , , , t, h, d], i) => {
    const z = FRONT - d / 2 - (((i * 7) % 5) / 5) * 0.005;
    if (i < ROW.length - 1) {
      bind(i, matrix.makeTranslation(at + t / 2, 0, z));
      at += t + 0.0009;
      return;
    }
    // The last one leans on the row: on the edge of its neighbour, or with its own if it is the shorter.
    const low = ROW[i - 1][5];
    at += low < h ? low * Math.tan(LEAN) : h * Math.sin(LEAN);
    bind(i, new THREE.Matrix4().makeTranslation(at, 0, z).multiply(matrix.makeRotationZ(LEAN)).multiply(new THREE.Matrix4().makeTranslation(t / 2, 0, 0)));
    at += t;
  });
  // Then three lying flat, spines out, not quite square on one another.
  const lie = at + 0.045 + STACK[0][5] / 2;
  let high = 0;
  STACK.forEach(([, , , , t, h, d], i) => {
    const lay = new THREE.Matrix4().makeTranslation(lie, high + t / 2, FRONT - d / 2 - 0.004).multiply(matrix.makeRotationY([0.02, -0.05, 0.07][i]));
    bind(ROW.length + i, lay.multiply(new THREE.Matrix4().makeRotationZ(-Math.PI / 2)).multiply(new THREE.Matrix4().makeTranslation(0, -h / 2, 0)));
    high += t + 0.0004;
  });
  parts.forEach((list, material) => {
    const mesh = new THREE.Mesh(mergeGeometries(list), material);
    let from = 0;
    mesh.userData.parts = list.map(g => [from, ((from += g.attributes.position.count), g.attributes.position.count)]);
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
  });
  return root;
}
