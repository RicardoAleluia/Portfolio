import * as THREE from 'three';
import { axle, bakeGroup, block, canvasTexture, disc, plate, seeded, turned } from './kit';

// A black ninjatō, drawn, over its scabbard, on a steel mount on the wall. In metres, at its real size. The
// sword's own frame: the guard at the origin, the blade along +x, the edge up (+y), one face towards +z.
const BLADE = 0.64;
const GRIP = 0.255;

// A solid drawn along x: at each station a ring of points [y, z], joined to the next; `hard`: corners
// kept sharp between the ring's sides.
// 'sides': kept sharp only between the ring's sides, smooth along each.
const loft = (stations, hard, caps = [true, true]) => {
  const [position, uv] = [[], []];
  const n = stations[0].ring.length;
  const around = stations.map(({ ring }) => {
    const s = [0];
    for (let i = 1; i <= n; i++) s.push(s[i - 1] + Math.hypot(ring[i % n][0] - ring[i - 1][0], ring[i % n][1] - ring[i - 1][1]));
    return s;
  });
  const strip = [];
  const vertex = (k, i, side = -1) => {
    const { x, ring } = stations[k];
    strip.push(side);
    position.push(Array.isArray(x) ? x[i % n] : x, ...ring[i % n]);
    uv.push(Array.isArray(x) ? x[i % n] : x, around[k][i]);
  };
  for (let k = 1; k < stations.length; k++) for (let i = 0; i < n; i++) [[k - 1, i], [k - 1, i + 1], [k, i + 1], [k - 1, i], [k, i + 1], [k, i]].forEach(a => vertex(...a, i));
  caps.forEach((on, e) => {
    if (!on) return;
    const k = e ? stations.length - 1 : 0;
    for (let i = 1; i < n - 1; i++) (e ? [0, i, i + 1] : [0, i + 1, i]).forEach(j => vertex(k, j));
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  if (hard !== true) {
    // (Normals shared by neighbours within 35°.)
    const at = new Map();
    const [p, m] = [g.attributes.position, g.attributes.normal];
    const flat = m.array.slice();
    for (let i = 0; i < p.count; i++) {
      const key = [p.getX(i), p.getY(i), p.getZ(i)].map(v => Math.round(v * 1e5)).join() + (hard ? `|${strip[i]}` : '');
      at.set(key, [...(at.get(key) ?? []), i]);
    }
    const [a, b] = [new THREE.Vector3(), new THREE.Vector3()];
    at.forEach(list => list.forEach(i => {
      a.fromArray(flat, i * 3);
      const sum = new THREE.Vector3();
      list.forEach(j => b.fromArray(flat, j * 3).dot(a) > 0.82 && sum.add(b));
      sum.normalize().toArray(m.array, i * 3);
    }));
  }
  return g;
};
const oval = (a, b, n = 28, power = 2.3) =>
  Array.from({ length: n }, (_, i) => {
    const t = (i / n) * Math.PI * 2;
    const f = v => Math.sign(v) * Math.abs(v) ** (2 / power);
    return [f(Math.cos(t)) * a, f(Math.sin(t)) * b];
  });

// Relief: a normal map from a drawing of heights (light is high), `deep` in the picture's own pixels.
const relief = (width, height, deep, paint, wrap = true) => {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [width, height];
  const g = canvas.getContext('2d', { willReadFrequently: true });
  paint(g, width, height);
  const from = g.getImageData(0, 0, width, height).data;
  const image = g.createImageData(width, height);
  const h = (x, y) => (wrap ? from[(((y + height) % height) * width + ((x + width) % width)) * 4] : from[(Math.min(height - 1, Math.max(0, y)) * width + Math.min(width - 1, Math.max(0, x))) * 4]) / 255;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const [dx, dy] = [(h(x - 1, y) - h(x + 1, y)) * deep * 0.5, (h(x, y + 1) - h(x, y - 1)) * deep * 0.5];
    const l = Math.hypot(dx, dy, 1);
    image.data.set([(dx / l) * 127.5 + 127.5, (dy / l) * 127.5 + 127.5, 127.5 / l + 127.5, 255], (y * width + x) * 4);
  }
  g.putImageData(image, 0, 0);
  const t = new THREE.CanvasTexture(canvas);
  t.anisotropy = 8;
  if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
};

export function buildNinjato(kit) {
  const { mats, std, tex, basic } = kit;
  const rand = seeded(77);
  const root = new THREE.Group();
  const sword = new THREE.Group();
  const saya = new THREE.Group();
  const mount = new THREE.Group();
  root.add(mount, saya, sword);
  const put = (parent, geometry, material, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // --- The blade: blackened steel, its grain showing, down to a misty temper line; then white, down to the edge ---
  // (Across the picture: the edge at the top row, the back at the bottom.)
  const TIP = 0.044;
  const temper = x => 0.255 + 0.042 * Math.sin(x * 31 + 1.4 * Math.sin(x * 9)) + 0.026 * Math.sin(x * 74 + 2 * Math.sin(x * 23)) + 0.012 * Math.sin(x * 190);
  const paintBlade = ({ body, grain, white, mist, line, point }) =>
    canvasTexture(4096, 256, (g, w, h) => {
      const curve = grow => {
        g.beginPath();
        g.moveTo(0, -20);
        // (At the point the line turns back round it.)
        for (let x = 0; x <= w; x += 4) g.lineTo(x, h * (temper(x / w) + grow));
        g.lineTo(w, -20);
        g.closePath();
      };
      g.fillStyle = body;
      g.fillRect(0, 0, w, h);
      // (The folded steel's grain: long wandering lines.)
      g.lineWidth = 1;
      for (let i = 0; i < 520; i++) {
        const [x, y, l] = [rand() * w, h * (0.2 + 0.8 * rand()), 120 + rand() * 420];
        g.strokeStyle = `rgba(${grain},${0.05 + rand() * 0.1})`;
        g.beginPath();
        g.moveTo(x, y);
        g.bezierCurveTo(x + l * 0.3, y + (rand() - 0.5) * 14, x + l * 0.7, y + (rand() - 0.5) * 14, x + l, y + (rand() - 0.5) * 6);
        g.stroke();
      }
      // The mist, then the white, then the bright line between them with its sparks and its "feet".
      [[0.075, 26, 0.3], [0.035, 13, 0.5], [0, 5, 1]].forEach(([grow, blur, alpha]) => {
        g.save();
        g.filter = `blur(${blur}px)`;
        g.globalAlpha = alpha;
        curve(grow);
        g.fillStyle = blur > 6 ? mist : white;
        g.fill();
        g.restore();
      });
      g.save();
      g.filter = 'blur(1.6px)';
      g.strokeStyle = line;
      g.lineWidth = 3;
      g.beginPath();
      for (let x = 0; x <= w; x += 4) g.lineTo(x, h * temper(x / w));
      g.stroke();
      for (let i = 0; i < 260; i++) {
        const x = rand() * w;
        g.globalAlpha = 0.1 + rand() * 0.25;
        g.fillStyle = body;
        g.fillRect(x, h * (temper(x / w) - 0.1 * rand() - 0.02), 2 + rand() * 3, h * 0.09);
      }
      g.restore();
      for (let i = 0; i < 5000; i++) {
        const x = rand() * w;
        g.fillStyle = line;
        g.globalAlpha = rand() * 0.45;
        g.fillRect(x, h * temper(x / w) + (rand() + rand() - 0.75) * 16, 1.3, 1.3);
      }
      g.globalAlpha = 1;
      // The point is polished apart, across a hard line.
      const at = w * (1 - TIP / BLADE);
      const shine = g.createLinearGradient(at, 0, w, 0);
      shine.addColorStop(0, point);
      shine.addColorStop(1, white);
      g.globalAlpha = 0.5;
      g.fillStyle = shine;
      g.fillRect(at, 0, w - at, h);
      g.globalAlpha = 0.9;
      g.fillStyle = line;
      g.fillRect(at - 1.5, 0, 3, h * 0.66);
      // The edge itself, honed.
      g.globalAlpha = 1;
      g.fillStyle = line;
      g.fillRect(0, 0, w, h * 0.022);
      // (Honing marks, almost too fine to see.)
      for (let x = 0; x < w; x += 2) {
        g.fillStyle = `rgba(0,0,0,${0.045 * rand()})`;
        g.fillRect(x, 0, 1, h);
      }
    });
  const map = tex(paintBlade({ body: '#26272c', grain: '150,156,168', white: '#c4c9cf', mist: '#8b9098', line: '#f4f6f8', point: '#8d929a' }));
  // (Roughness in green, metal in blue.)
  const rough = tex(paintBlade({ body: 'rgb(0,74,255)', grain: '0,120,255', white: 'rgb(0,96,255)', mist: 'rgb(0,88,255)', line: 'rgb(0,40,255)', point: 'rgb(0,34,255)' }));
  rough.colorSpace = THREE.NoColorSpace;
  [map, rough].forEach(t => (t.anisotropy = 16));
  const steel = std({ color: '#ffffff', metalness: 1, roughness: 1, map, roughnessMap: rough });
  {
    const W = 0.0295;
    const T = 0.0068;
    const stations = [];
    const smooth = (a, b, v) => THREE.MathUtils.smoothstep(v, a, b);
    for (let k = 0; k <= 96; k++) {
      const u = k / 96;
      // The straight part, then the point: its edge sweeps up to meet the back.
      const x = u < 0.6 ? (u / 0.6) * (BLADE - TIP) : BLADE - TIP + ((u - 0.6) / 0.4) * TIP;
      const tip = Math.max(0, (x - BLADE + TIP) / TIP);
      const w = W * (1 - 0.16 * (x / BLADE));
      const t = T * (1 - 0.22 * (x / BLADE)) * (1 - 0.8 * tip);
      const back = -W / 2 - 0.004 * (1 - (2 * x) / BLADE) ** 2 + 0.004;
      const edge = back + w * Math.sqrt(Math.max(0.0004, 1 - tip ** 1.7));
      const ridge = Math.min(back + w * 0.38, back + (edge - back) * 0.62);
      const spine = back + 0.0013 * (1 - 0.7 * tip);
      // The groove, between the ridge and the back; it runs out in a rounded end short of the point.
      const run = 1 - smooth(BLADE * 0.86, BLADE * 0.875, x);
      const [g0, g1, deep] = [spine + (ridge - spine) * 0.2, spine + (ridge - spine) * 0.8, 0.00125 * run];
      const mid = (g0 + g1) / 2;
      const half = ((g1 - g0) / 2) * Math.sqrt(Math.max(0.02, 1 - smooth(BLADE * 0.85, BLADE * 0.875, x) ** 2));
      const flat = y => t * (0.42 + 0.08 * ((y - spine) / (ridge - spine)));
      const face = [[ridge, t / 2], [mid + half, flat(mid + half)], [mid + half * 0.72, flat(mid) - deep * 0.8], [mid, flat(mid) - deep], [mid - half * 0.72, flat(mid) - deep * 0.8], [mid - half, flat(mid - half)], [spine, t * 0.42]];
      stations.push({ x, ring: [[edge, 0], ...face, [back, 0], ...face.map(([y, z]) => [y, -z]).reverse()] });
    }
    const g = loft(stations, 'sides');
    // Texture: along the blade, and from the edge (0) to the back (1) as wide as the blade is there.
    const [p, uv] = [g.attributes.position, g.attributes.uv];
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const tip = Math.max(0, (x - BLADE + TIP) / TIP);
      const w = W * (1 - 0.16 * (x / BLADE));
      const back = -W / 2 - 0.004 * (1 - (2 * x) / BLADE) ** 2 + 0.004;
      const edge = back + w * Math.sqrt(Math.max(0.0004, 1 - tip ** 1.7));
      uv.setXY(i, x / BLADE, 1 - THREE.MathUtils.clamp((edge - p.getY(i)) / w, 0, 1));
    }
    put(sword, g, steel);
  }
  // Collar, washers, the square guard with its cut-outs.
  // (The collar is filed slantwise, stepped where it takes the scabbard; the washers' rims are milled.)
  const filed = tex(relief(128, 128, 5, (g, w) => {
    g.fillStyle = '#888';
    g.fillRect(0, 0, w, w);
    for (let i = -w; i < w * 2; i += 8) {
      g.strokeStyle = i % 16 ? '#5c5c5c' : '#404040';
      g.lineWidth = 2.4;
      g.beginPath();
      g.moveTo(i, 0);
      g.lineTo(i + w, w);
      g.stroke();
    }
  }));
  filed.repeat.set(110, 110);
  const collar = std({ color: '#d9a650', metalness: 1, roughness: 0.3, normalMap: filed });
  put(sword, loft([{ x: 0.0036, ring: oval(0.0166, 0.0056, 40, 5) }, { x: 0.0128, ring: oval(0.0163, 0.0053, 40, 5) }, { x: 0.0136, ring: oval(0.0158, 0.0048, 40, 5) }]), collar);
  put(sword, loft([{ x: 0.0132, ring: oval(0.0159, 0.0049, 40, 5) }, { x: 0.0308, ring: oval(0.0154, 0.0045, 40, 5) }, { x: 0.0316, ring: oval(0.0148, 0.004, 40, 5) }]), mats.gold);
  const milled = (a, b) => oval(a, b, 180).map(([y, z], i) => [y * (i % 2 ? 1 : 0.982), z * (i % 2 ? 1 : 0.982)]);
  [-1, 1].forEach(s => {
    put(sword, loft([{ x: s * 0.0034 - 0.0007, ring: milled(0.0206, 0.0126) }, { x: s * 0.0034 + 0.0007, ring: milled(0.0206, 0.0126) }]), mats.copper);
    put(sword, loft([{ x: s * 0.0046 - 0.0005, ring: oval(0.0192, 0.0113, 60) }, { x: s * 0.0046 + 0.0005, ring: oval(0.0192, 0.0113, 60) }]), mats.gold);
  });
  // The guard: hammered iron with a raised rim, four openings, a gold wire let into both faces.
  const hammered = tex(relief(256, 256, 7, (g, w) => {
    g.fillStyle = '#909090';
    g.fillRect(0, 0, w, w);
    for (let i = 0; i < 420; i++) {
      const [x, y, r] = [rand() * w, rand() * w, 7 + rand() * 15];
      [-w, 0, w].forEach(dx => [-w, 0, w].forEach(dy => {
        const b = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
        b.addColorStop(0, 'rgba(70,70,70,0.55)');
        b.addColorStop(0.75, 'rgba(110,110,110,0.3)');
        b.addColorStop(0.92, 'rgba(190,190,190,0.25)');
        b.addColorStop(1, 'rgba(144,144,144,0)');
        g.fillStyle = b;
        g.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
      }));
    }
  }));
  hammered.repeat.set(26, 26);
  const iron = std({ color: '#3a3b40', metalness: 1, roughness: 0.62, normalMap: hammered });
  {
    const outline = (S, r, notch, make = new THREE.Shape()) => {
      const round = [];
      [[1, 0], [0, 1], [-1, 0], [0, -1]].forEach(([dx, dy]) => {
        const [nx, ny] = [dy, -dx]; // (outward)
        const p = (along, out) => [dx * along + nx * out, dy * along + ny * out];
        round.push([p(-S + r, S), p(-0.007, S), p(0, S - notch * 2), p(0.007, S), p(S - r, S), p(S, S), p(S, S - r)]);
      });
      make.moveTo(...round[0][0]);
      round.forEach(([, a, b, c, d, e, f]) => {
        make.lineTo(...a);
        make.quadraticCurveTo(...b, ...c);
        make.lineTo(...d);
        make.quadraticCurveTo(...e, ...f);
      });
      return make;
    };
    const s = outline(0.0362, 0.009, 0.0034);
    [-1, 1].forEach(a => [-1, 1].forEach(b => {
      const h = new THREE.Path();
      h.moveTo(a * 0.0145, b * 0.0285);
      h.lineTo(a * 0.0262, b * 0.0285);
      h.quadraticCurveTo(a * 0.0285, b * 0.0285, a * 0.0285, b * 0.0262);
      h.lineTo(a * 0.0285, b * 0.0145);
      h.quadraticCurveTo(a * 0.0255, b * 0.0255, a * 0.0145, b * 0.0285);
      s.holes.push(h);
    }));
    put(sword, plate(s, 0.0046, 0.0007).rotateY(Math.PI / 2), iron, -0.0023, 0, 0);
    const rim = outline(0.0368, 0.0095, 0.0034);
    rim.holes.push(outline(0.0334, 0.0072, 0.0034, new THREE.Path()));
    put(sword, plate(rim, 0.0066, 0.0013).rotateY(Math.PI / 2), iron, -0.0033, 0, 0);
    const wire = outline(0.0326, 0.0068, 0.0034);
    wire.holes.push(outline(0.0319, 0.0064, 0.0034, new THREE.Path()));
    put(sword, plate(wire, 0.005, 0.0001).rotateY(Math.PI / 2), mats.gold, -0.0025, 0, 0);
  }

  // --- The grip: black ray skin under a flat black silk braid, crossed ten times, over two ornaments ---
  const half = x => {
    const u = Math.min(1, Math.max(0, x / GRIP));
    return [0.0158 - 0.0016 * Math.sin(u * Math.PI), 0.0104 - 0.0008 * Math.sin(u * Math.PI)];
  };
  const [G0, G1] = [0.012, GRIP - 0.006];
  // (Ray skin: packed beads of all sizes; the larger ones, seen between the braid, are really there.)
  const beads = [];
  for (let i = 0; i < 2600; i++) {
    const [x, y, r] = [rand() * 256, rand() * 256, i < 260 ? 6 + rand() * 4 : 2.6 + rand() * 3];
    if (beads.every(b => Math.hypot(Math.abs(b[0] - x) > 128 ? 256 - Math.abs(b[0] - x) : b[0] - x, Math.abs(b[1] - y) > 128 ? 256 - Math.abs(b[1] - y) : b[1] - y) > (b[2] + r) * 0.82)) beads.push([x, y, r]);
  }
  const paintSkin = (ground, stops) => (g, w) => {
    g.fillStyle = ground;
    g.fillRect(0, 0, w, w);
    beads.forEach(([x, y, r]) => [-w, 0, w].forEach(dx => [-w, 0, w].forEach(dy => {
      const b = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
      stops.forEach(([at, c]) => b.addColorStop(at, c));
      g.fillStyle = b;
      g.beginPath();
      g.arc(x + dx, y + dy, r, 0, 7);
      g.fill();
    })));
  };
  const skinMap = tex(canvasTexture(256, 256, paintSkin('#08080a', [[0, '#3b3c41'], [0.75, '#222328'], [1, '#0c0c0e']])));
  const skinRelief = tex(relief(256, 256, 9, paintSkin('#000', [[0, '#fff'], [0.4, '#dcdcdc'], [0.75, '#8a8a8a'], [1, '#101010']])));
  skinMap.wrapS = skinMap.wrapT = THREE.RepeatWrapping;
  [skinMap, skinRelief].forEach(t => t.repeat.set(52, 52));
  const ray = std({ color: '#ffffff', metalness: 0, roughness: 0.3, map: skinMap, normalMap: skinRelief });
  const rings = (from, to, grow, n) => Array.from({ length: n + 1 }, (_, i) => {
    const x = from + ((to - from) * i) / n;
    const [a, b] = half(x);
    return { x: -x, ring: oval(a + grow, b + grow).reverse() };
  });
  put(sword, loft(rings(G0, G1, 0, 12)), ray);
  // The peg through grip and tang, of smoked bamboo, in its little gilt eye.
  [-1, 1].forEach(s => {
    put(sword, disc(0.0034, 0.0012, 0.0004, 28).rotateX((s * Math.PI) / 2), mats.gold, -0.0465, 0, s * 0.0097);
    put(sword, disc(0.0024, 0.0014, 0.0003, 24).rotateX((s * Math.PI) / 2), std({ color: '#5a3a1e', metalness: 0, roughness: 0.5 }), -0.0465, 0, s * 0.0098);
  });
  // (Silk plaited flat: rows of slanting stitches meeting along the middle, a cord down either side.)
  const plait = (dark, light, edge) => (g, w) => {
    g.fillStyle = dark;
    g.fillRect(0, 0, w, w);
    const n = 16;
    const step = w / n;
    for (let j = -1; j <= n; j++) for (let k = 0; k < 4; k++) [-1, 1].forEach(s => {
      const y = w / 2 + s * (k + 0.5) * w * 0.105;
      const x = (j + (k % 2 ? 0.5 : 0) + 0.25) * step;
      g.save();
      g.translate(x, y);
      g.rotate(s * 0.62);
      const b = g.createLinearGradient(0, -w * 0.045, 0, w * 0.045);
      b.addColorStop(0, dark);
      b.addColorStop(0.5, light);
      b.addColorStop(1, dark);
      g.fillStyle = b;
      g.beginPath();
      g.ellipse(0, 0, step * 0.66, w * 0.046, 0, 0, 7);
      g.fill();
      g.restore();
    });
    [0.045, 0.955].forEach(v => {
      for (let j = 0; j < n * 2; j++) {
        g.fillStyle = j % 2 ? edge : light;
        g.beginPath();
        g.ellipse((j + 0.5) * step * 0.5, v * w, step * 0.32, w * 0.04, 0.5, 0, 7);
        g.fill();
      }
    });
  };
  const silkMap = tex(canvasTexture(256, 256, plait('#0a0a0c', '#2b2c32', '#1d1e23')));
  const silkRelief = tex(relief(256, 256, 8, plait('#000', '#fff', '#bbb')));
  silkMap.wrapS = silkMap.wrapT = THREE.RepeatWrapping;
  const silk = std({ color: '#ffffff', metalness: 0, roughness: 0.62, map: silkMap, normalMap: silkRelief });
  {
    // Two bands wind opposite ways; where they cross, on either face, one rides over the other, pinched.
    const PITCH = 0.0232;
    const TURNS = Math.floor((G1 - G0 - 0.012) / PITCH);
    const STEPS = 72;
    const band = way => {
      const [p, uv, index] = [[], [], []];
      const total = TURNS * STEPS;
      const SEC = [[-1, -0.2], [-0.97, 0.62], [-0.84, 1], [-0.4, 0.92], [0.4, 0.92], [0.84, 1], [0.97, 0.62], [1, -0.2]];
      const N = SEC.length;
      const centre = i => {
        const t = i / STEPS;
        const a = way * t * Math.PI * 2;
        const x = G0 + 0.006 + t * PITCH;
        const [h, d] = half(x);
        // a = 0: the front face's middle (z), quarter turns: edge and back.
        const c = Math.cos(a);
        const f = v => Math.sign(v) * Math.abs(v) ** (2 / 2.3);
        const over = Math.floor(t + 0.25) % 2 ? way : -way; // (alternating)
        const lift = 0.0011 * Math.max(0, Math.abs(c) - 0.55) / 0.45 * (over > 0 ? 1.7 : 0);
        return { x, y: f(Math.sin(a)) * (h + lift), z: f(c) * (d + lift), n: new THREE.Vector3(0, Math.sin(a) / h, c / d).normalize(), pinch: Math.max(0, (Math.abs(c) - 0.8) / 0.2) };
      };
      for (let i = 0; i <= total; i++) {
        const [a, b, q] = [centre(i - 0.5), centre(i + 0.5), centre(i)];
        const along = new THREE.Vector3(b.x - a.x, b.y - a.y, b.z - a.z).normalize();
        const side = new THREE.Vector3().crossVectors(along, q.n).normalize();
        const w = 0.0046 * (1 - 0.42 * q.pinch);
        const high = 0.0013 * (1 + 0.55 * q.pinch);
        SEC.forEach(([s, up], j) => {
          p.push(-(q.x + side.x * s * w + q.n.x * up * high), q.y + side.y * s * w + q.n.y * up * high, q.z + side.z * s * w + q.n.z * up * high);
          uv.push(i * 0.085, 0.5 + s * 0.5);
        });
        if (i) for (let j = 0; j < N - 1; j++) {
          const [m, o] = [(i - 1) * N + j, i * N + j];
          index.push(m, o, m + 1, m + 1, o, o + 1);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(index);
      g.computeVertexNormals();
      return g;
    };
    silk.side = THREE.DoubleSide;
    [1, -1].forEach(way => put(sword, band(way), silk));
    // Under the braid, on either face, a spray of bamboo in gold: jointed stem, veined leaves.
    const leaf = (l, w) => {
      const s = new THREE.Shape();
      s.moveTo(0, 0);
      s.bezierCurveTo(l * 0.2, w, l * 0.65, w * 0.8, l, 0);
      s.bezierCurveTo(l * 0.65, -w * 0.8, l * 0.2, -w, 0, 0);
      const g = plate(s, 0.0009, 0.0004, 14);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + 0.0011 * (1 - Math.abs(p.getY(i)) / w) + 0.0006 * Math.sin((p.getX(i) / l) * Math.PI));
      g.computeVertexNormals();
      return g;
    };
    [[0.088, 1], [0.158, -1]].forEach(([x, s]) => {
      const z = half(x)[1] + 0.0002;
      const group = [];
      for (let i = 0; i < 4; i++) {
        group.push([axle(0.0011, 0.0082, 0.0003, 14), (i - 1.5) * 0.0086, 0, 0.0008]);
        group.push([new THREE.SphereGeometry(0.0015, 12, 8).scale(0.6, 1, 1), (i - 1.5) * 0.0086 + 0.0043, 0, 0.0008]);
      }
      [[0.5, 0.011, 0.0021, -0.008], [-0.45, 0.012, 0.0022, -0.001], [0.42, 0.012, 0.0021, 0.004], [-0.6, 0.009, 0.0018, 0.009]].forEach(([a, l, w, at]) => group.push([leaf(l, w).rotateZ(a), at, 0, 0.0009]));
      group.forEach(([g, gx, gy, gz]) => put(sword, s < 0 ? g.rotateY(Math.PI) : g, mats.gold, -x + s * gx, gy + 0.0005, s * (z + gz)));
    });
  }
  // Collar and pommel in blackened iron, with a gilt line; the cord's knot.
  // (Their ground is punched with rows of tiny beads.)
  const punched = tex(relief(128, 128, 6, (g, w) => {
    g.fillStyle = '#111';
    g.fillRect(0, 0, w, w);
    for (let i = 0; i < 9; i++) for (let j = -1; j < 9; j++) {
      const [x, y] = [(i + 0.5) * 16, (j + (i % 2) / 2 + 0.5) * 16];
      const b = g.createRadialGradient(x, y, 0, x, y, 8);
      b.addColorStop(0, '#fff');
      b.addColorStop(0.6, '#bbb');
      b.addColorStop(1, 'rgba(17,17,17,0)');
      g.fillStyle = b;
      g.fillRect(x - 8, y - 8, 16, 16);
    }
  }));
  punched.repeat.set(125, 125);
  const cap = std({ color: '#33343a', metalness: 1, roughness: 0.34, normalMap: punched });
  put(sword, loft(rings(0.0055, 0.0165, 0.0022, 4)), cap);
  put(sword, loft(rings(0.0155, 0.0172, 0.0026, 2)), mats.gold);
  put(sword, loft([...rings(GRIP - 0.012, GRIP - 0.001, 0.0022, 4), { x: -GRIP - 0.0022, ring: oval(0.0148, 0.0096).reverse() }, { x: -GRIP - 0.0035, ring: oval(0.011, 0.0065).reverse() }]), cap);
  put(sword, loft(rings(GRIP - 0.0135, GRIP - 0.0118, 0.0026, 2)), mats.gold);
  // (The braid's end goes through the pommel's gilt eyes and is knotted on either side.)
  [-1, 1].forEach(s => {
    put(sword, new THREE.TorusGeometry(0.0038, 0.0008, 10, 28), mats.gold, -GRIP + 0.0052, 0, s * 0.0118);
    put(sword, new THREE.SphereGeometry(0.0034, 18, 12).scale(1, 1.2, 0.55), silk, -GRIP + 0.0052, 0, s * 0.0122);
    put(sword, new THREE.TorusKnotGeometry(0.0022, 0.0009, 60, 8, 2, 3).scale(1, 1.15, 0.6), silk, -GRIP + 0.0052, 0, s * 0.0134);
  });

  // --- The scabbard: deep black lacquer, horn mouth, iron chape, the cord tied to its knob ---
  const lacquer = std({ color: '#050506', metalness: 0, roughness: 0.1 });
  const horn = std({ color: '#17130f', metalness: 0, roughness: 0.32 });
  const LONG = BLADE + 0.035;
  const tube = (from, to, grow = 0, n = 10) => Array.from({ length: n + 1 }, (_, i) => ({ x: from + ((to - from) * i) / n, ring: oval(0.0196 - 0.0022 * ((from + ((to - from) * i) / n) / LONG) + grow, 0.0132 - 0.001 * ((from + ((to - from) * i) / n) / LONG) + grow, 36, 2.5) }));
  put(saya, loft(tube(0.012, LONG - 0.02, 0, 14)), lacquer);
  put(saya, loft(tube(0, 0.0125, 0.0007, 2)), horn);
  put(saya, loft(tube(0.085, 0.0905, 0.0006, 2)), mats.gold);
  put(saya, loft([...tube(LONG - 0.05, LONG - 0.004, 0.0007, 4), { x: LONG, ring: oval(0.0145, 0.009, 36, 2.5) }]), cap);
  put(saya, loft(tube(LONG - 0.0525, LONG - 0.049, 0.0011, 2)), mats.gold);
  // (The slot in the mouth.)
  put(saya, block(0.0012, 0.028, 0.0072, 0.0005), mats.rubber, -0.0002, 0, 0);
  const KNOB = 0.115;
  put(saya, block(0.034, 0.013, 0.0095, 0.004, 3), horn, KNOB, 0.0005, 0.0165);
  // The flat braided cord: twice round, a knot, two tasselled ends.
  const cordAlong = (points, w = 0.0042, t = 0.0011) => {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
    const n = points.length * 12;
    const [p, uv, index] = [[], [], []];
    for (let i = 0; i <= n; i++) {
      const at = curve.getPoint(i / n);
      const dir = curve.getTangent(i / n);
      const out = new THREE.Vector3(0, at.y, at.z * 1.6 + 1e-4).normalize();
      const side = new THREE.Vector3().crossVectors(dir, out).normalize();
      const up = new THREE.Vector3().crossVectors(side, dir);
      [[-1, 0], [-0.7, 1], [0.7, 1], [1, 0], [0.7, -1], [-0.7, -1]].forEach(([a, b]) => {
        const v = at.clone().addScaledVector(side, a * w).addScaledVector(up, b * t);
        p.push(v.x, v.y, v.z);
        uv.push(i * 0.12, 0.5 + a * 0.5);
      });
      if (i) for (let j = 0; j < 6; j++) {
        const [m, o, k] = [(i - 1) * 6 + j, i * 6 + j, (j + 1) % 6];
        index.push(m, o, (i - 1) * 6 + k, (i - 1) * 6 + k, o, i * 6 + k);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    g.computeVertexNormals();
    return g;
  };
  const cordSilk = std({ color: '#c3c3cc', metalness: 0, roughness: 0.8, map: silkMap, normalMap: silkRelief, side: THREE.DoubleSide });
  const wound = [];
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI * 2 * 3;
    wound.push([KNOB + 0.026 + (i / 40) * 0.032, Math.cos(a) * 0.0212, Math.sin(a) * 0.0148]);
  }
  put(saya, cordAlong(wound), cordSilk);
  put(saya, cordAlong([[KNOB + 0.026, 0.0212, 0], [KNOB + 0.012, 0.016, 0.014], [KNOB, 0.006, 0.0235], [KNOB - 0.012, -0.009, 0.0185], [KNOB + 0.008, -0.019, 0.011], [KNOB + 0.03, -0.0215, 0.0005]]), cordSilk);
  // (The two ends hang from the last turn.)
  [0, 1].forEach(i => {
    const x = KNOB + 0.058 + i * 0.009;
    const l = 0.135 + i * 0.03;
    put(saya, cordAlong([[x - 0.006, 0.006, 0.0165], [x, -0.012, 0.0172], [x + 0.002, -0.035, 0.0155], [x + 0.003 + i * 0.004, -l * 0.7, 0.0135], [x + 0.004 + i * 0.005, -l, 0.013]]), cordSilk);
    put(saya, axle(0.0042, 0.008, 0.001, 14).rotateZ(Math.PI / 2), mats.gold, x + 0.004 + i * 0.005, -l - 0.003, 0.013);
    for (let k = 0; k < 16; k++) put(saya, new THREE.CylinderGeometry(0.0006, 0.0008, 0.03, 5), cordSilk, x + 0.004 + i * 0.005 + Math.cos(k * 2.4) * 0.0009 * Math.sqrt(k), -l - 0.021, 0.013 + Math.sin(k * 2.4) * 0.0009 * Math.sqrt(k)).rotation.z = Math.cos(k * 2.4) * 0.05;
  });
  put(saya, new THREE.SphereGeometry(0.0085, 18, 12).scale(1.15, 0.85, 0.7), cordSilk, KNOB + 0.058, 0.002, 0.0172);

  // --- The mount: a blackened plate standing off the wall, warm light behind it, four padded hooks ---
  const [GAP, OUT] = [0.15, 0.085]; // between the two; how far off the wall they hang
  const X0 = -0.19; // (centred: the sword is longer to the right of its guard)
  sword.position.set(X0, GAP / 2, OUT);
  saya.position.set(X0 + 0.012, -GAP / 2, OUT);
  put(mount, block(0.62, 0.27, 0.008, 0.004), mats.dark, 0, 0, 0.026);
  put(mount, block(0.6, 0.25, 0.018, 0.003), mats.black, 0, 0, 0.012);
  const warm = mats.warm;
  [-1, 1].forEach(s => put(mount, block(0.58, 0.004, 0.006, 0.001), warm, 0, s * 0.127, 0.014));
  const hook = (x, y, w, h) => {
    // A flat bar out from the plate and up in front, lined with leather.
    put(mount, block(0.022, 0.007, OUT + w - 0.02, 0.002), mats.dark, x, y - h - 0.007, 0.03 + (OUT + w - 0.02) / 2);
    put(mount, block(0.022, h + 0.03, 0.006, 0.0025), mats.dark, x, y - h + (h + 0.03) / 2 - 0.0095, OUT + w + 0.007);
    put(mount, block(0.019, 0.0032, w * 2 + 0.006, 0.001), mats.leather, x, y - h - 0.002, OUT);
    put(mount, block(0.019, h + 0.02, 0.0026, 0.001), mats.leather, x, y - h + (h + 0.02) / 2 - 0.004, OUT + w + 0.0032);
    put(mount, block(0.04, 0.034, 0.005, 0.002), mats.dark, x, y - h - 0.008, 0.032);
  };
  // (Under the grip and well along the blade; the scabbard likewise.)
  hook(X0 - 0.075, GAP / 2, 0.0125, 0.0188);
  hook(X0 + 0.42, GAP / 2, 0.0042, 0.0168);
  hook(X0 + 0.055, -GAP / 2, 0.0145, 0.0202);
  hook(X0 + 0.42, -GAP / 2, 0.014, 0.0198);
  [mount, saya, sword].forEach(g => bakeGroup(g));
  // The light it throws on the wall, above and below.
  const wash = basic({
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    blending: THREE.AdditiveBlending,
    map: tex(
      canvasTexture(256, 128, (g, w, h) => {
        g.fillStyle = '#000';
        g.fillRect(0, 0, w, h);
        g.save();
        g.translate(w / 2, h / 2);
        g.scale(w / h, 1);
        const b = g.createRadialGradient(0, 0, h * 0.08, 0, 0, h * 0.5);
        [[0, 0.62], [0.35, 0.34], [0.7, 0.09], [1, 0]].forEach(([at, v]) => b.addColorStop(at, `rgba(255,190,120,${v})`));
        g.fillStyle = b;
        g.fillRect(-w, -h, w * 2, h * 2);
        g.restore();
      })
    )
  });
  wash.color.setScalar(0.42);
  const glow = put(root, new THREE.PlaneGeometry(1.7, 0.85), wash, 0, 0, 0.002);
  glow.castShadow = glow.receiveShadow = false;
  glow.userData.live = true;
  return { root, sword, saya };
}
