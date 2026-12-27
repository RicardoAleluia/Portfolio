import * as THREE from 'three';
import { patch } from './scan';
import { axle, block, canvasTexture, cheek, disc, glowParams, plate, ringOf, ringOfScrews, tube, turned } from './kit';

// The fabrication platform the arms stand on, in metres: a faceted metal slab with a live glass top,
// carried by two waisted pylons with a power unit slung between them, in front of an armoured wall with a
// light gantry. Everything here is still; what moves is in workcell.js.
export const PLATFORM = { width: 2.5, depth: 0.82, height: 0.86 };
const MONO = "'JetBrains Mono', ui-monospace, monospace";

// The slab's outline seen from above (y is towards the wall), drawn in by `inset`.
const outline = inset => {
  const kx = 1 - inset / 1.25;
  const ky = 1 - inset / 0.41;
  const s = new THREE.Shape();
  [[-1.25, 0.41], [-1.25, -0.2], [-1.08, -0.41], [-0.42, -0.41], [-0.36, -0.385], [0.36, -0.385], [0.42, -0.41], [1.08, -0.41], [1.25, -0.2], [1.25, 0.41]].forEach(([x, y], i) => s[i ? 'lineTo' : 'moveTo'](x * kx, y * ky));
  s.closePath();
  return s;
};

// What the glass top shows: measuring grid, targets round every station and the lanes between them.
const paintTop = (at, bases, S) => (g, w, h) => {
  const X = x => (x + PLATFORM.width / 2) * S;
  const Y = z => (z + PLATFORM.depth / 2) * S;
  g.fillStyle = '#010305';
  g.fillRect(0, 0, w, h);
  const line = (points, colour, width = 1.5) => {
    g.strokeStyle = colour;
    g.lineWidth = width;
    g.beginPath();
    points.forEach(([x, z], i) => g[i ? 'lineTo' : 'moveTo'](X(x), Y(z)));
    g.stroke();
  };
  const arc = (x, z, r, from, to, colour, width = 1.5) => {
    g.strokeStyle = colour;
    g.lineWidth = width;
    g.beginPath();
    g.arc(X(x), Y(z), r * S, from, to);
    g.stroke();
  };
  const say = (text, x, z, colour = 'rgba(150,228,255,0.75)', size = 11, align = 'left') => {
    g.fillStyle = colour;
    g.font = `500 ${size}px ${MONO}`;
    g.textAlign = align;
    g.fillText(text, X(x), Y(z));
  };
  for (let x = -1.25; x <= 1.25; x += 0.05) line([[x, -0.41], [x, 0.41]], `rgba(70,170,215,${Math.abs((x * 4) % 1) < 0.02 ? 0.2 : 0.075})`, 1);
  for (let z = -0.4; z <= 0.4; z += 0.05) line([[-1.25, z], [1.25, z]], 'rgba(70,170,215,0.075)', 1);
  // The arms' reach, with degree marks.
  bases.forEach(([x, z], i) => {
    const tint = i ? '255,176,84' : '110,215,255';
    [0.16, 0.34, 0.52].forEach((r, k) => arc(x, z, r, 0, Math.PI * 2, `rgba(${tint},${0.5 - k * 0.14})`, k ? 1 : 2));
    for (let d = 0; d < 360; d += 5) {
      const a = (d * Math.PI) / 180;
      const long = d % 30 === 0 ? 0.022 : 0.01;
      line([[x + Math.cos(a) * 0.17, z + Math.sin(a) * 0.17], [x + Math.cos(a) * (0.17 + long), z + Math.sin(a) * (0.17 + long)]], `rgba(${tint},0.6)`, 1);
    }
  });
  // Lanes from each station to the fixture, bent like a circuit's tracks.
  const [fx, fz] = at.fixture;
  Object.entries(at).forEach(([id, [x, z]]) => {
    if (id === 'fixture') return;
    const colour = id === 'exit' ? 'rgba(255,170,80,0.8)' : 'rgba(110,220,255,0.75)';
    const k = ['lid', 'core', 'housing'].indexOf(id);
    [-0.004, 0, 0.004].forEach(o => {
      const thick = o ? 0.8 : 2;
      if (id === 'exit') return line([[x + o, z + 0.078], [x + o, fz - 0.118]], colour, thick);
      if (k < 0) {
        const bend = Math.abs(z - fz);
        return line([[x - 0.078, z + o], [fx + 0.115 + bend, z + o], [fx + 0.115, fz + o]], colour, thick);
      }
      // (Those of the parts leave at the front and run side by side.)
      const [low, end] = [z + 0.104 + k * 0.013 + o, fz + (k - 1) * 0.013 + o];
      line([[x - o, z + 0.078], [x - o, low - 0.016], [x - o + 0.016, low], [fx - 0.115 - (low - end), low], [fx - 0.115, end]], colour, thick);
    });
    arc(x, z, 0.075, -0.5, 0.9, colour, 3);
    arc(x, z, 0.075, Math.PI - 0.5, Math.PI + 0.9, colour, 3);
  });
  [['housing', 'CARCAÇA'], ['core', 'NÚCLEO'], ['lid', 'TAMPA'], ['feeder', 'M4 × 12'], ['exit', 'SAÍDA']].forEach(([id, text]) => say(text, at[id][0], at[id][1] - 0.088, undefined, 11, 'center'));
  arc(fx, fz, 0.1, 0, Math.PI * 2, 'rgba(170,238,255,0.95)', 2.5);
  arc(fx, fz, 0.118, 0.3, 1.2, 'rgba(110,220,255,0.8)', 5);
  arc(fx, fz, 0.118, 0.3 + Math.PI, 1.2 + Math.PI, 'rgba(110,220,255,0.8)', 5);
};

export function buildPlatform(kit, { at, bases }) {
  const { mats, std, basic, tex } = kit;
  const still = new THREE.Group();
  const screws = [];
  const { width: W, depth: D, height: H } = PLATFORM;
  const Z = D / 2 + 0.02;
  const put = (geometry, material, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    still.add(mesh);
    return mesh;
  };

  // --- The slab, in layers ---------------------------------------------------------------------------------
  const layer = (inset, top, thick, material, bevel = 0.002) => put(plate(outline(inset), thick, bevel).rotateX(-Math.PI / 2), material, 0, H + top - thick / 2, Z);
  layer(0.012, -0.001, 0.008, mats.black, 0.001);
  layer(0, -0.008, 0.026, mats.shell, 0.004);
  layer(0.014, -0.034, 0.006, mats.cyan, 0.0005);
  layer(0.004, -0.04, 0.03, mats.dark, 0.004);
  layer(0.07, -0.07, 0.045, mats.carbon, 0.012);
  const S = 820;
  const flat = new THREE.ShapeGeometry(outline(0.02)).rotateX(-Math.PI / 2);
  const p = flat.attributes.position;
  for (let i = 0; i < p.count; i++) flat.attributes.uv.setXY(i, p.getX(i) / W + 0.5, 0.5 - p.getZ(i) / D);
  const drawing = tex(canvasTexture(Math.round(W * S), Math.round(D * S), paintTop(at, bases, S)));
  drawing.anisotropy = 8;
  put(flat, std({ color: '#04070a', metalness: 0.1, roughness: 0.16, emissive: '#ffffff', emissiveMap: drawing, emissiveIntensity: 0.85 }), 0, H, Z);
  // Milled corner blocks bolted over the rim.
  [-1, 1].forEach(s => {
    const corner = put(block(0.24, 0.05, 0.026, 0.005), mats.titan, s * 1.166, H - 0.033, Z + 0.306);
    corner.rotation.y = s * 0.89;
    put(block(0.03, 0.05, 0.3, 0.005), mats.titan, s * 1.246, H - 0.033, Z - 0.16);
    [-0.1, 0, 0.1].forEach(o => screws.push({ p: [s * 1.261, H - 0.033, Z - 0.16 + o], n: [s, 0, 0], r: 0.005, d: 0.08 }));
  });

  // --- Pylons ------------------------------------------------------------------------------------------------
  const pylon = grow => {
    const s = new THREE.Shape();
    [[-0.32, 0.03], [0.3, 0.03], [0.3, 0.065], [0.12, 0.27], [0.1, 0.48], [0.29, 0.75], [-0.33, 0.75], [-0.17, 0.48], [-0.15, 0.27], [-0.32, 0.065]].forEach(([z, y], i) => s[i ? 'lineTo' : 'moveTo'](z * grow, 0.39 + (y - 0.39) * (grow > 1 ? 1 : grow)));
    s.closePath();
    return s;
  };
  [-1, 1].forEach(s => {
    const x = s * 0.8;
    put(cheek(pylon(0.94), 0.2, 0.004), mats.carbon, x, 0, Z);
    [-1, 1].forEach(o => put(cheek(pylon(1), 0.022, 0.004), mats.shell, x + o * 0.108, 0, Z));
    [-1, 1].forEach(o => {
      put(block(0.004, 0.26, 0.012, 0.001), mats.cyan, x + o * 0.1205, 0.38, Z - 0.03);
      put(block(0.006, 0.3, 0.034, 0.002), mats.black, x + o * 0.1185, 0.38, Z - 0.03);
      [[-0.27, 0.71], [0.24, 0.71], [-0.27, 0.07], [0.25, 0.07], [-0.13, 0.52], [0.08, 0.27]].forEach(([z, y]) => screws.push({ p: [x + o * 0.119, y, Z + z], n: [o, 0, 0], r: 0.0065, d: 0.08 }));
    });
    // The foot, and the two rams that level the slab.
    put(block(0.34, 0.03, 0.68, 0.006), mats.dark, x, 0.017, Z);
    [-0.055, 0.055].forEach(o => {
      put(tube([[0, 0.09, 0.27], [0, 0.42, 0.215]], 0.021, 2, 28), mats.titan, x + o, 0, Z);
      put(tube([[0, 0.42, 0.215], [0, 0.76, 0.158 + 0.0]], 0.0115, 2, 24), mats.chrome, x + o, 0, Z);
      put(ringOf(0.0245, 0.011, 0.02, 0.002, 28), mats.gold, x + o, 0.408, Z + 0.216).rotation.x = -0.165;
      put(axle(0.02, 0.05, 0.002, 28), mats.steel, x + o, 0.085, Z + 0.271);
    });
  });

  // --- The power unit slung underneath ---------------------------------------------------------------------------
  const Y = 0.5;
  const hazes = [];
  // (A pinched thread of plasma in a haze of its own light.)
  put(turned(Array.from({ length: 61 }, (_, i) => [i % 60 ? 0.012 + 0.006 * Math.cos((i / 60) * Math.PI * 8) : 0, (i / 60 - 0.5) * 0.7]), 32).rotateZ(Math.PI / 2), mats.white, 0, Y, Z);
  [[0.028, 0.3], [0.045, 0.16], [0.068, 0.09]].forEach(([r, k]) => {
    const haze = basic({ ...glowParams, color: '#000000' });
    hazes.push({ haze, k });
    put(axle(r, 0.44, 0.001, 40), haze, 0, Y, Z);
  });
  put(axle(0.105, 0.42, 0.001, 56), mats.glass, 0, Y, Z);
  [-0.21, -0.105, 0, 0.105, 0.21].forEach(x => put(ringOf(0.118, 0.1, 0.016, 0.003, 56).rotateZ(Math.PI / 2), x ? mats.dark : mats.gold, x + 0.008, Y, Z));
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + 0.3;
    put(axle(0.0065, 0.5, 0.001, 14), mats.chrome, 0, Y + Math.cos(a) * 0.112, Z + Math.sin(a) * 0.112);
  }
  [-1, 1].forEach(s => {
    const cap = turned([[0, 0], [0.125, 0], [0.132, 0.008], [0.132, 0.05], [0.12, 0.062], [0.12, 0.09], [0.13, 0.1], [0.13, 0.15], [0.085, 0.2], [0.06, 0.21], [0.06, 0.45], [0, 0.45]], 56).rotateZ((-s * Math.PI) / 2);
    put(cap, mats.shell, s * 0.24, Y, Z);
    put(ringOf(0.123, 0.11, 0.006, 0.001, 56).rotateZ((-s * Math.PI) / 2), mats.cyan, s * 0.312, Y, Z);
    screws.push(...ringOfScrews(8, 0.112, [s * 0.24, Y, Z], 'x', 0.006).map(q => ({ ...q, n: [-s, 0, 0] })));
    // Coolant and power: hard chrome lines, armoured hoses up into the slab.
    [0.05, 0.085].forEach((o, i) => put(tube([[s * 0.4, Y + 0.1, o], [s * (0.42 + i * 0.03), Y + 0.17, o + 0.02], [s * (0.36 + i * 0.03), Y + 0.22, o + 0.03], [s * 0.34, Y + 0.3, o + 0.03]], 0.008, 30, 12), i ? mats.copper : mats.chrome, 0, 0, Z));
    put(tube([[s * 0.36, Y - 0.1, -0.05], [s * 0.42, Y - 0.24, -0.06], [s * 0.6, Y - 0.38, -0.04], [s * 0.72, Y - 0.42, -0.02]], 0.017, 40, 14), mats.braid, 0, 0, Z);
    put(block(0.05, 0.2, 0.1, 0.008), mats.dark, s * 0.31, Y + 0.18, Z);
  });

  // --- The light gantry ------------------------------------------------------------------------
  // Ribs that rise from behind the slab and bend out over it, holding the light: high enough that the arms,
  // taken apart, stay under it.
  const LIFT = 0.92;
  [-1, 1].forEach(s => {
    const rib = new THREE.Shape();
    [[0.03, 0.75], [0.1, 0.75], [0.085, 1.7 + LIFT], [0.17, 1.98 + LIFT], [0.62, 2.1 + LIFT], [0.62, 2.135 + LIFT], [0.13, 2.09 + LIFT], [0.03, 1.86 + LIFT]].forEach(([z, y], i) => rib[i ? 'lineTo' : 'moveTo'](z, y));
    rib.closePath();
    put(cheek(rib, 0.05, 0.004), mats.shell, s * 1.16, 0, 0);
    put(cheek(rib, 0.03, 0.002), mats.dark, s * 1.115, 0, 0);
    put(tube([[s * 1.09, 0.9, 0.06], [s * 1.09, 1.7 + LIFT, 0.055], [s * 1.09, 1.97 + LIFT, 0.13], [s * 1.09, 2.07 + LIFT, 0.5]], 0.01, 40, 10), mats.braid);
    [0.9, 1.25, 1.6, 1.95, 2.3].forEach(y => screws.push({ p: [s * 1.1855, y, 0.062], n: [s, 0, 0], r: 0.007, d: 0.08 }));
  });
  put(block(2.38, 0.035, 0.12, 0.008), mats.dark, 0, 2.115 + LIFT, 0.56);
  put(block(2.2, 0.008, 0.012, 0.002), mats.white, 0, 2.096 + LIFT, 0.52);
  put(block(2.2, 0.008, 0.012, 0.002), mats.white, 0, 2.096 + LIFT, 0.6);
  [-0.64, 0, 0.64].forEach(x => {
    put(ringOf(0.17, 0.135, 0.022, 0.004, 64), mats.shell, x, 2.06 + LIFT, 0.56);
    put(ringOf(0.163, 0.142, 0.004, 0.001, 64), mats.white, x, 2.0575 + LIFT, 0.56);
    put(disc(0.02, 0.05, 0.002, 24), mats.titan, x, 2.05 + LIFT, 0.56);
    put(block(0.28, 0.01, 0.02, 0.002), mats.titan, x, 2.075 + LIFT, 0.56);
  });
  return { still, screws, Z, H, hazes };
}

// A curved sheet of light standing over the slab's back edge: `w` wide, bent to radius R.
export const curvedSheet = (w, h, R) => {
  const g = new THREE.PlaneGeometry(w, h, 48, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, R - Math.sqrt(R * R - p.getX(i) ** 2));
  g.computeVertexNormals();
  return g;
};

// The drawing of a part in light: its edges, and a faint skin.
export const inLight = (geometry, colour, { basic }) => {
  const g = new THREE.Group();
  const lines = new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 24), patch(new THREE.LineBasicMaterial({ ...glowParams, color: new THREE.Color(colour).multiplyScalar(0.4) })));
  g.add(lines, new THREE.Mesh(geometry, basic({ ...glowParams, color: new THREE.Color(colour).multiplyScalar(0.012), side: THREE.DoubleSide })));
  return g;
};
