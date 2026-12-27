import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { armour, block, canvasTexture, disc, gear, plate, ringOf, turned } from './kit';

// What is inside the robot arms' joints, for when they are taken apart: every piece of a servo motor, of a
// harmonic drive, of the bearings, the ball screws and the planetary gears. In metres. Each comes as a list of
// [geometry, material] lying along +y, its foot at y = 0; `stack` strings them along a joint's axis.
const TAU = Math.PI * 2;
const plain = g => {
  const out = g.index ? g.toNonIndexed() : g;
  if (out.attributes.position.count === 0) return out;
  Object.keys(out.attributes).forEach(k => ['position', 'normal', 'uv'].includes(k) || out.deleteAttribute(k));
  return out;
};
const merge = list => {
  const g = mergeGeometries(list.map(plain));
  list.forEach(x => x.dispose());
  return g;
};
// n of a thing round the axis (made once when they are all alike).
const around = (n, make, turn = 0) => {
  const one = make.length ? null : plain(make());
  const g = merge(Array.from({ length: n }, (_, i) => (one ? one.clone() : make(i)).rotateY(turn + (i / n) * TAU)));
  one?.dispose();
  return g;
};
// Made once for both arms: the same list for the same measures (whoever takes it leaves it as it is).
const kept = new WeakMap();
const once = (name, make) => (kit, ...measures) => {
  if (!kept.has(kit)) kept.set(kit, new Map());
  const key = name + JSON.stringify(measures);
  const all = kept.get(kit);
  if (!all.has(key)) all.set(key, make(kit, ...measures));
  return all.get(key);
};
const lift = (list, y) => list.map(([g, m]) => [g.clone().translate(0, y, 0), m]);

const extra = new WeakMap();
const own = kit => {
  if (extra.has(kit)) return extra.get(kit);
  const { std, tex, mats } = kit;
  const board = tex(
    canvasTexture(256, 256, (g, w) => {
      g.fillStyle = '#0d3b2a';
      g.fillRect(0, 0, w, w);
      let seed = 5;
      const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
      g.lineWidth = 2;
      for (let i = 0; i < 90; i++) {
        let [x, y] = [Math.round(rand() * 32) * 8, Math.round(rand() * 32) * 8];
        g.strokeStyle = '#1f6b4c';
        g.beginPath();
        g.moveTo(x, y);
        for (let k = 0; k < 3; k++) {
          const l = (1 + Math.floor(rand() * 6)) * 8;
          const d = Math.floor(rand() * 8) * (Math.PI / 4);
          g.lineTo((x += Math.cos(d) * l), (y += Math.sin(d) * l));
        }
        g.stroke();
        g.fillStyle = '#c9a24a';
        g.beginPath();
        g.arc(x, y, 3, 0, 7);
        g.fill();
      }
    })
  );
  board.wrapS = board.wrapT = THREE.RepeatWrapping;
  board.repeat.set(26, 26);
  const made = {
    board: std({ color: '#ffffff', metalness: 0.1, roughness: 0.42, map: board }),
    winding: std({ color: '#c8642a', metalness: 0.85, roughness: 0.34 }),
    magnet: std({ color: '#c3c7cc', metalness: 1, roughness: 0.22 }),
    lamination: std({ color: '#565a61', metalness: 0.9, roughness: 0.5 }),
    brass: std({ color: '#c79a4a', metalness: 1, roughness: 0.36 }),
    seal: std({ color: '#7a2f1c', metalness: 0, roughness: 0.6 }),
    ball: std({ color: '#f4f6f8', metalness: 1, roughness: 0.08 }),
    ...mats
  };
  extra.set(kit, made);
  return made;
};

// Deep-groove ball bearing: two races with their grooves, the balls in a pressed brass cage.
export const bearing = once('bearing', (kit, R, r, w, n = 11) => {
  const m = own(kit);
  const t = R - r;
  const mid = (R + r) / 2;
  const b = Math.min(t * 0.29, w * 0.4);
  const groove = (from, to) => Array.from({ length: 7 }, (_, i) => {
    const a = -1 + (i / 6) * 2;
    return [from + (to - from) * Math.sqrt(1 - a * a * 0.96), w / 2 + a * b * 0.8];
  });
  const outer = [[mid + b * 0.72, 0], [R - t * 0.05, 0], [R, t * 0.05], [R, w - t * 0.05], [R - t * 0.05, w], [mid + b * 0.72, w], ...groove(mid + b * 0.72, mid + b * 1.0).reverse(), [mid + b * 0.72, 0]];
  const inner = [[r, 0], [mid - b * 0.72, 0], ...groove(mid - b * 0.72, mid - b * 1.0), [mid - b * 0.72, w], [r, w], [r, 0]];
  return [
    [merge([turned(outer, 56), turned(inner, 56)]), m.chrome],
    [around(n, () => new THREE.SphereGeometry(b, 14, 10).translate(mid, w / 2, 0)), m.ball],
    [merge([ringOf(mid + b * 0.45, mid - b * 0.45, w * 0.07, 0.0001, 56).translate(0, w * 0.5 - b * 1.02, 0), around(n, () => block(b * 0.7, b * 1.9, b * 0.35, b * 0.1, 1).translate(mid, w / 2, 0), Math.PI / n)]), m.brass]
  ];
});
// Crossed-roller bearing: a split outer ring held open round rollers set alternately this way and that.
export const crossed = once('crossed', (kit, R, r, w, n = 30, open = w * 0.9) => {
  const m = own(kit);
  const mid = (R + r) / 2;
  const s = (R - r) * 0.3;
  const half = [[mid + s * 0.2, 0], [R, 0], [R, w * 0.44], [mid + s * 0.75, w * 0.44], [mid + s * 0.2, w * 0.2], [mid + s * 0.2, 0]];
  const rollers = around(n, i => new THREE.CylinderGeometry(s * 0.62, s * 0.62, s * 1.2, 14).rotateZ(i % 2 ? Math.PI / 4 : -Math.PI / 4).translate(mid, open + w * 0.5, 0));
  return [
    [merge([turned(half, 64), turned(half.map(([x, y]) => [x, w - y]).reverse(), 64).translate(0, open * 2, 0)]), m.chrome],
    [turned([[r, 0], [mid - s * 0.2, 0], [mid - s * 0.2, w * 0.24], [mid - s * 0.85, w * 0.5], [mid - s * 0.2, w * 0.76], [mid - s * 0.2, w], [r, w], [r, 0]], 64).translate(0, open, 0), m.steel],
    [rollers, m.ball],
    [around(n, () => block(s * 0.5, w * 0.34, s * 0.34, s * 0.06, 1).translate(mid, open + w * 0.5, 0), Math.PI / n), m.brass]
  ];
});
// A retaining ring with its two eyes.
export const circlip = once('circlip', (kit, R, w = 0.0012) => {
  const s = new THREE.Shape();
  const [a, b] = [0.24, TAU - 0.24];
  s.absarc(0, 0, R, a, b, false);
  s.absarc(0, 0, R * 0.86, b, a, true);
  s.closePath();
  const eye = side => {
    const e = new THREE.Shape();
    e.absarc(R * 0.93 * Math.cos(0.27), side * R * 0.93 * Math.sin(0.27), R * 0.13, 0, TAU, false);
    const h = new THREE.Path();
    h.absarc(R * 0.93 * Math.cos(0.27), side * R * 0.93 * Math.sin(0.27), R * 0.05, 0, TAU, true);
    e.holes.push(h);
    return plate(e, w, w * 0.12, 10);
  };
  return [[merge([plate(s, w, w * 0.12, 40), eye(1), eye(-1)]).rotateX(-Math.PI / 2).translate(0, w / 2, 0), own(kit).steel]];
});
const oring = (kit, R, t = 0.0013) => [[new THREE.TorusGeometry(R, t, 10, 56).rotateX(Math.PI / 2).translate(0, t, 0), own(kit).rubber]];
// A spring washer: a thin ring in waves.
const waved = (kit, R, r) => {
  const g = ringOf(R, r, 0.0006, 0.0001, 72);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + 0.0009 * (1 + Math.sin(Math.atan2(p.getZ(i), p.getX(i)) * 4)));
  g.computeVertexNormals();
  return [[g, own(kit).steel]];
};
// A ring with teeth on its inside.
const ringGear = (teeth, r, R, thick) => {
  const s = new THREE.Shape();
  s.absarc(0, 0, R, 0, TAU, false);
  const m = (2 * r) / teeth;
  const h = new THREE.Path();
  for (let i = teeth; i > 0; i--) [[r + m, 0.32], [r - m * 0.9, 0.12], [r - m * 0.9, -0.12], [r + m, -0.32]].forEach(([rad, f], k) => {
    const a = ((i + f) / teeth) * TAU;
    h[i === teeth && !k ? 'moveTo' : 'lineTo'](Math.cos(a) * rad, Math.sin(a) * rad);
  });
  h.closePath();
  s.holes.push(h);
  return plate(s, thick, 0.0002, 48).rotateX(-Math.PI / 2).translate(0, thick / 2, 0);
};
const flat = (teeth, r, thick, bore, lighten) => gear(teeth, r, thick, bore, lighten).rotateX(-Math.PI / 2).translate(0, thick / 2, 0);

// --- A servo motor, from the arm outwards: R, L its housing's radius and length ---
const wholeServo = once('servo', (kit, R, L) => {
  const flange = R * 1.16;
  const m = own(kit);
  const shaft = R * 0.24;
  const rotorL = L * 0.66;
  const poles = 10;
  const slots = 12;
  // The stator's laminations: a ring with teeth pointing in, each spreading at its end.
  const [yoke, bore, neck] = [R * 0.84, R * 0.5, R * 0.68];
  const s = new THREE.Shape();
  s.absarc(0, 0, yoke, 0, TAU, false);
  const inside = new THREE.Path();
  for (let i = slots; i > 0; i--) {
    const at = f => ((i + f) / slots) * TAU;
    [[bore, 0.42], [bore, -0.42], [bore * 1.07, -0.42], [bore * 1.12, -0.17], [neck * 1.08, -0.13], [neck * 1.08, -0.87], [bore * 1.12, -0.83], [bore * 1.07, -0.58]].forEach(([rad, f], k) =>
      inside[i === slots && !k ? 'moveTo' : 'lineTo'](Math.cos(at(f)) * rad, Math.sin(at(f)) * rad)
    );
  }
  inside.closePath();
  s.holes.push(inside);
  const sheets = 9;
  const sheet = plain(plate(s, (rotorL / sheets) * 0.86, 0.00012, 18).rotateX(-Math.PI / 2));
  const stator = merge(Array.from({ length: sheets }, (_, i) => sheet.clone().translate(0, ((i + 0.5) * rotorL) / sheets, 0)));
  // Its coils: copper wire wound round each tooth, side by side.
  const wire = R * 0.024;
  const TURNS = 5;
  const coil = i => {
    const loops = [];
    for (let k = 0; k < TURNS; k++) {
      const rad = bore * 1.17 + (k / (TURNS - 1)) * (neck - bore) * 0.78;
      const half = rad * 0.115 + wire * 1.6 + k * R * 0.004;
      const [y0, y1] = [-wire * 1.4 - R * 0.05, rotorL + wire * 1.4 + R * 0.05];
      const c = new THREE.CatmullRomCurve3([[-half, y0 + half], [-half * 0.6, y0], [half * 0.6, y0], [half, y0 + half], [half, y1 - half], [half * 0.6, y1], [-half * 0.6, y1], [-half, y1 - half]].map(([z, y]) => new THREE.Vector3(rad, y, z)), true, 'catmullrom', 0.3);
      loops.push(new THREE.TubeGeometry(c, 28, wire * (1 + 0.1 * Math.sin(i * 3 + k)), 6, true));
    }
    return merge(loops);
  };
  const lead = (a, material) => [new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[neck, rotorL, 0], [neck, rotorL + R * 0.12, R * 0.06], [yoke * 0.98, rotorL + R * 0.24, R * 0.12], [yoke * 1.02, rotorL + R * 0.42, R * 0.1]].map(p => new THREE.Vector3(...p))), 16, wire * 1.25, 7).rotateY(a), material];
  // The rotor: shaft with its key, laminated core, magnets of alternate poles, balancing rings.
  const core = bore * 0.8;
  const over = R * 0.42;
  const rotor = [
    [merge([turned([[0, 0], [shaft * 0.72, 0], [shaft * 0.8, 0.0006], [shaft * 0.8, over * 0.45], [shaft, over * 0.45], [shaft, over + rotorL + over * 0.5], [shaft * 0.8, over + rotorL + over * 0.5], [shaft * 0.8, rotorL + over * 2], [0, rotorL + over * 2]], 36), block(shaft * 0.45, over * 0.36, shaft * 0.4, 0.0003, 1).translate(shaft * 0.72, over * 0.24, 0)]), m.chrome],
    [merge(Array.from({ length: 9 }, (_, i) => ringOf(core, shaft, (rotorL / 9) * 0.84, 0.0001, 40).translate(0, over + (i * rotorL) / 9, 0))), m.lamination],
    ...[0, 1].map(pole => [merge(Array.from({ length: poles / 2 }, (_, i) => armour(bore * 0.96, core * 1.005, over + rotorL * 0.03, over + rotorL * 0.97, ((i * 2 + pole) / poles) * TAU, (TAU / poles) * 0.86, 0.0002))), pole ? m.magnet : m.gold]),
    [merge([0, 1].map(k => ringOf(core * 0.92, shaft, R * 0.05, 0.0003, 40).translate(0, over + (k ? rotorL : -R * 0.05), 0))), m.brass]
  ];
  // The housing: a finned tube, its connector on one side.
  const fins = Math.max(5, Math.round(L / 0.0068));
  const housing = [
    [merge([ringOf(R * 0.97, R * 0.86, L, 0.0006, 56), ...Array.from({ length: fins }, (_, k) => ringOf(R * 1.09, R * 0.95, L * 0.055, 0.0004, 56).translate(0, L * (0.06 + (0.88 * k) / (fins - 1)) - L * 0.0275, 0))]), m.dark],
    [block(R * 0.3, L * 0.34, R * 0.42, R * 0.05).translate(R * 1.1, L * 0.62, 0), m.black],
    [around(1, () => merge([-1, 1].flatMap(a => [-1, 0, 1].map(b => new THREE.CylinderGeometry(R * 0.028, R * 0.028, R * 0.12, 8).rotateZ(Math.PI / 2).translate(R * 1.27, L * 0.62 + a * R * 0.09, b * R * 0.12))))), m.gold]
  ];
  // The encoder: a glass disc with its fine marks on a hub, and the board that reads it.
  const marks = 72;
  const encoder = [
    [ringOf(R * 0.62, shaft * 0.7, 0.0008, 0.0001, 56), m.glass],
    [merge([around(marks, i => block(R * (i % 6 ? 0.07 : 0.13), 0.0003, R * 0.024, 0.0001, 1).translate(R * (i % 6 ? 0.56 : 0.53), 0.0009, 0)), ringOf(R * 0.42, R * 0.4, 0.0004, 0.0001, 56).translate(0, 0.0007, 0), ringOf(R * 0.61, R * 0.6, 0.0004, 0.0001, 56).translate(0, 0.0007, 0)]), m.black],
    [turned([[shaft * 0.7, -0.0015], [R * 0.24, -0.0015], [R * 0.24, 0.002], [shaft * 0.7, 0.002], [shaft * 0.7, -0.0015]], 32), m.brass]
  ];
  const chip = (x, z, w, d, h = 0.0012) => block(w, h, d, 0.0002, 1).translate(x, 0.0016 + h / 2, z);
  const u = R * 0.1;
  const pcb = [
    [ringOf(R * 0.82, shaft * 0.9, 0.0016, 0.0002, 56), m.board],
    [merge([chip(R * 0.52, 0, u * 2.6, u * 2.6), chip(-R * 0.4, R * 0.36, u * 2, u * 1.4), chip(-R * 0.3, -R * 0.48, u * 1.6, u * 2), chip(R * 0.1, R * 0.56, u * 1.2, u * 1.2)]), m.black],
    [merge([...Array.from({ length: 16 }, (_, i) => chip(Math.cos(i * 1.9) * R * (0.4 + 0.3 * ((i * 0.37) % 1)), Math.sin(i * 1.9) * R * (0.4 + 0.3 * ((i * 0.37) % 1)), u * 0.36, u * 0.2, 0.0006)), ...[-1, 1].flatMap(a => Array.from({ length: 6 }, (_, k) => chip(R * 0.52 + (k - 2.5) * u * 0.42, a * u * 1.55, u * 0.16, u * 0.5, 0.0004)))]), m.magnet],
    [around(3, () => new THREE.CylinderGeometry(u * 0.42, u * 0.42, u * 1.1, 14).translate(R * 0.66, 0.0016 + u * 0.55, 0), 1.2), m.gold],
    [block(u * 2.4, u * 1.1, u * 1, 0.0003, 1).translate(-R * 0.62, 0.0016 + u * 0.55, 0), m.white === undefined ? m.black : m.ceramic]
  ];
  return [
    { key: 'flange', h: 0.01, parts: [[merge([ringOf(flange, shaft * 1.9, 0.0076, 0.001, 56), ringOf(R * 0.7, shaft * 1.9, 0.0024, 0.0004, 56).translate(0, 0.0076, 0), around(6, () => ringOf(R * 0.075, R * 0.045, 0.0012, 0.0002, 16).translate(R * 0.98, 0.0072, 0))]), m.alu]] },
    { key: 'seal', h: 0.004, parts: [[ringOf(shaft * 1.85, shaft * 1.35, 0.004, 0.0005, 48), m.seal], [ringOf(shaft * 1.36, shaft * 1.05, 0.0024, 0.0004, 48).translate(0, 0.0008, 0), m.rubber]] },
    { key: 'front', h: R * 0.24, parts: bearing(kit, R * 0.56, shaft * 1.02, R * 0.24, 9) },
    { key: 'clip', h: 0.0012, parts: circlip(kit, R * 0.3) },
    { key: 'rotor', h: rotorL + over * 2, parts: rotor },
    { key: 'stator', h: rotorL + R * 0.4, parts: lift([[stator, m.lamination], [around(slots, coil, 0), m.winding], lead(0.3, m.wireRed), lead(0.55, m.wireBlue), lead(0.8, m.wireYellow)], R * 0.1) },
    { key: 'housing', h: L, parts: housing },
    { key: 'spring', h: 0.0024, parts: waved(kit, R * 0.5, R * 0.36) },
    { key: 'rear', h: R * 0.2, parts: bearing(kit, R * 0.5, shaft * 0.82, R * 0.2, 9) },
    { key: 'encoder', h: 0.003, parts: encoder },
    { key: 'pcb', h: 0.005, parts: pcb },
    { key: 'oring', h: 0.0026, parts: oring(kit, R * 0.86) },
    { key: 'light', h: 0.003, parts: [[ringOf(R * 1.03, R * 0.85, 0.003, 0.0006, 56), m.cyan]] },
    { key: 'cap', h: R * 0.34, parts: [[turned([[R * 0.8, 0], [R, 0], [R, R * 0.22], [R * 0.88, R * 0.34], [0, R * 0.34], [0, R * 0.26], [R * 0.8, R * 0.26], [R * 0.8, 0]], 56), m.graphite]] }
  ];
});

// (Drawn once and scaled: every motor is the same kind; only what is as long as the motor is stretched.)
const scaled = (list, wide, long, stretched = []) =>
  list.map(({ key, h, parts }) => {
    const y = stretched.includes(key) ? long : wide;
    return { key, h: h * y, parts: parts.map(([g, m]) => [g.clone().scale(wide, y, wide), m]) };
  });
export const servo = (kit, R, L) => scaled(wholeServo(kit, 0.04, 0.06), R / 0.04, L / 0.06, ['rotor', 'stator', 'housing']);
export const harmonic = (kit, R) => scaled(wholeHarmonic(kit, 0.05), R / 0.05, R / 0.05);

// --- A harmonic drive: R its outer radius ---
const wholeHarmonic = once('harmonic', (kit, R) => {
  const m = own(kit);
  const r = R * 0.76;
  const cup = R * 0.62;
  const wall = 0.0007;
  const squash = list => list.map(([g, mat]) => [g.clone().scale(1.035, 1, 0.965), mat]);
  return [
    { key: 'crossed', h: R * 0.66, parts: crossed(kit, R, R * 0.62, R * 0.24, 34, R * 0.2) },
    { key: 'spline', h: R * 0.2, parts: [[merge([ringGear(102, r, R, R * 0.2)]), m.steel], [around(12, () => ringOf(R * 0.036, R * 0.02, 0.0004, 0.0001, 12).translate(R * 0.91, R * 0.2, 0)), m.black]] },
    // (A thin steel cup with fine teeth round its mouth, that bends as the oval cam turns in it.)
    { key: 'flex', h: cup, parts: squash([
      [turned([[r * 0.965 - wall, cup], [r * 0.965, cup], [r * 0.965, R * 0.1], [r * 0.9, 0.0008], [R * 0.36, 0], [R * 0.14, 0], [R * 0.14, 0.0032], [R * 0.36, 0.0032], [R * 0.4, 0.0016], [r * 0.88, 0.0022], [r * 0.965 - wall, R * 0.12], [r * 0.965 - wall, cup]], 72), m.chrome],
      [flat(100, r * 0.985, R * 0.17, r * 0.955).translate(0, cup - R * 0.18, 0), m.magnet],
      [around(8, () => ringOf(R * 0.04, R * 0.022, 0.0006, 0.0001, 14).translate(R * 0.26, 0.0032, 0)), m.black]
    ]) },
    { key: 'wave', h: R * 0.18, parts: [...squash(bearing(kit, r * 0.93, r * 0.7, R * 0.16, 21)), ...squash([[merge([ringOf(r * 0.7, R * 0.17, R * 0.15, 0.0008, 56)]), m.brass], [merge([ringOf(R * 0.24, R * 0.11, R * 0.24, 0.0006, 40), around(4, () => disc(R * 0.045, R * 0.03, 0.0004, 6).translate(R * 0.4, R * 0.15, 0))]), m.steel]])] },
    { key: 'clip', h: 0.0014, parts: circlip(kit, R * 0.34, 0.0014) },
    { key: 'oring', h: 0.0028, parts: oring(kit, R * 0.9, 0.0014) }
  ];
});

// --- One planetary stage: ring gear, three planets on their carrier, the sun ---
export const planetary = once('planetary', (kit, R) => {
  const m = own(kit);
  const [sun, planet] = [R * 0.24, R * 0.25];
  const at = sun + planet;
  return [
    { key: 'carrier', h: R * 0.5, parts: [[merge([ringOf(R * 0.72, R * 0.14, R * 0.14, 0.0005, 48), around(3, () => disc(R * 0.075, R * 0.5, 0.0003, 20).translate(at, 0, 0)), disc(R * 0.14, R * 0.12, 0.0003, 24)]), m.steel]] },
    { key: 'planets', h: R * 0.34, parts: [[around(3, () => flat(18, planet, R * 0.32, R * 0.1).translate(at, 0, 0)), m.brass], [around(3, () => ringOf(R * 0.1, R * 0.077, R * 0.35, 0.0002, 20).translate(at, 0, 0)), m.chrome]] },
    { key: 'sun', h: R * 0.5, parts: [[merge([flat(17, sun, R * 0.34, R * 0.09), turned([[0, -R * 0.12], [R * 0.1, -R * 0.12], [R * 0.1, R * 0.5], [0, R * 0.5]], 20)]), m.chrome]] },
    { key: 'ring', h: R * 0.36, parts: [[ringGear(54, sun + planet * 2, R, R * 0.36), m.dark]] },
    { key: 'bearing', h: R * 0.26, parts: bearing(kit, R * 0.8, R * 0.42, R * 0.26, 11) }
  ];
});
// --- A ball screw: `l` long, with its nut, the balls' return tube and a thrust bearing ---
export const ballScrew = once('ballScrew', (kit, r, l) => {
  const m = own(kit);
  const pitch = r * 0.62;
  const profile = [[0, 0], [r * 0.62, 0], [r * 0.62, l * 0.1]];
  const n = Math.floor((l * 0.84) / pitch);
  // (A true thread: a groove wound round the rod.)
  const thread = new THREE.CylinderGeometry(r, r, l * 0.84, 30, n * 6, true);
  const p = thread.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getZ(i), p.getX(i)) / TAU;
    const f = Math.cos((p.getY(i) / pitch + a) * TAU);
    const k = 1 - 0.13 * (0.5 + 0.5 * f);
    p.setX(i, p.getX(i) * k);
    p.setZ(i, p.getZ(i) * k);
  }
  thread.computeVertexNormals();
  return [
    [merge([thread.translate(0, l * 0.52, 0), turned([...profile, [0, l * 0.1]], 24), turned([[0, l * 0.94], [r * 0.7, l * 0.94], [r * 0.7, l], [0, l]], 24)]), m.chrome],
    [merge([ringOf(r * 1.9, r * 1.02, r * 4.4, 0.0005, 32).translate(0, l * 0.5, 0), ringOf(r * 2.7, r * 1.02, r * 0.9, 0.0004, 32).translate(0, l * 0.5, 0)]), m.dark],
    [new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[r * 1.6, l * 0.5 + r * 1.3, 0], [r * 2.3, l * 0.5 + r * 1.6, 0], [r * 2.3, l * 0.5 + r * 3.6, 0], [r * 1.6, l * 0.5 + r * 3.9, 0]].map(q => new THREE.Vector3(...q))), 18, r * 0.24, 8), m.brass]
  ];
});
// --- A worm and the wheels it turns (the gripper's drive) ---
export const worm = once('worm', (kit, r, l) => {
  const m = own(kit);
  const g = new THREE.CylinderGeometry(r, r, l * 0.6, 28, 60, false);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const rad = Math.hypot(p.getX(i), p.getZ(i));
    if (rad < r * 0.5) continue;
    const f = Math.cos((p.getY(i) / (l * 0.1) + Math.atan2(p.getZ(i), p.getX(i)) / TAU) * TAU);
    const k = 0.84 + 0.16 * Math.max(-1, Math.min(1, f * 1.6));
    p.setX(i, p.getX(i) * k);
    p.setZ(i, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  return [[merge([g.translate(0, l / 2, 0), disc(r * 0.5, l, 0.0003, 20)]), m.chrome]];
});
export const wheel = once('wheel', (kit, teeth, r, w, bore) => [[flat(teeth, r, w, bore), own(kit).brass], [ringOf(bore * 1.5, bore, w * 1.5, 0.0003, 28).translate(0, -w * 0.25, 0), own(kit).steel]]);
// --- What sits on a controller board (x, y across it, standing on z = 0) ---
export const components = kit => {
  const m = own(kit);
  const at = (g, x, y) => g.translate(x, y, 0);
  const legs = (x, y, w, h, n) => [-1, 1].flatMap(s => Array.from({ length: n }, (_, i) => block(0.0012, 0.0005, 0.0004, 0.0001, 1).translate(x + s * (w / 2 + 0.0005), y + ((i + 0.5) / n - 0.5) * h * 0.9, 0.0003)));
  return [
    [merge([[-0.008, 0.028, 0.013, 0.013], [0.014, 0.002, 0.008, 0.011], [-0.014, -0.004, 0.007, 0.007], [0.012, 0.04, 0.009, 0.006]].map(([x, y, w, h]) => at(block(w, h, 0.0016, 0.0002, 1).translate(0, 0, 0.0008), x, y))), m.black],
    [merge([...legs(-0.008, 0.028, 0.013, 0.013, 12), ...legs(0.014, 0.002, 0.008, 0.011, 9), ...legs(-0.014, -0.004, 0.007, 0.007, 6), ...Array.from({ length: 34 }, (_, i) => at(block(i % 3 ? 0.0016 : 0.0008, i % 3 ? 0.0008 : 0.0016, 0.0006, 0.0001, 1).translate(0, 0, 0.0003), -0.021 + ((i * 7) % 15) * 0.003, -0.018 + ((i * 11) % 23) * 0.0029))]), m.magnet],
    [merge([0, 1, 2, 3].map(i => at(disc(0.0021, 0.0052, 0.0003, 18).rotateX(Math.PI / 2), 0.0205, 0.012 + i * 0.0052))), m.wireBlue],
    [merge([at(block(0.02, 0.006, 0.006, 0.0005, 1).translate(0, 0, 0.003), 0, 0.0455), at(block(0.012, 0.005, 0.005, 0.0005, 1).translate(0, 0, 0.0025), -0.01, -0.046)]), m.ceramic]
  ];
};
export const materialsOf = own;
