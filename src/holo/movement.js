import * as THREE from 'three';
import { profile } from '../content';
import { axle, bakeGroup, block, canvasTexture, disc, plate, ringOf, tube, turned } from './kit';
import { movementLight } from './movement-light';
import { KEY } from './scan';
import { isHigh } from '../lib/tier';

// A skeleton clock for the shelf above "IA e automação": work that goes on by itself. All that moves in it is geared for
// real (the centre wheel once an hour, the fourth once a minute, five beats a second) and its hands tell the time in
// Portugal. Metres; it stands on the origin and faces +z.
const TAU = Math.PI * 2;
const HIGH = 0.158; // (the middle of the dial above the shelf)
const RIM = 0.112;

// A wheel: `n` teeth of module `m`, crossed out into thin spokes.
const wheel = (n, m, thick, spokes = 5) => {
  const r = (n * m) / 2;
  const [tip, root] = [r + m * 0.9, r - m * 1.15];
  const shape = new THREE.Shape();
  for (let i = 0; i < n; i++)
    [[root, -0.3], [r, -0.23], [tip, -0.09], [tip, 0.09], [r, 0.23], [root, 0.3]].forEach(([d, f], k) => {
      const a = ((i + f) / n) * TAU;
      shape[i || k ? 'lineTo' : 'moveTo'](Math.cos(a) * d, Math.sin(a) * d);
    });
  shape.closePath();
  if (spokes) {
    const [inner, outer, half] = [Math.max(0.0042, r * 0.2), root - Math.max(0.0016, r * 0.085), Math.max(0.0006, r * 0.032)];
    for (let s = 0; s < spokes; s++) {
      const path = new THREE.Path();
      const [from, to] = [(s / spokes) * TAU, ((s + 1) / spokes) * TAU];
      const arc = (d, a, b, first) => {
        const off = Math.asin(Math.min(0.9, half / d));
        for (let i = 0; i <= 10; i++) {
          const at = a < b ? a + off + ((b - a - off * 2) * i) / 10 : a - off + ((b - a + off * 2) * i) / 10;
          path[first && !i ? 'moveTo' : 'lineTo'](Math.cos(at) * d, Math.sin(at) * d);
        }
      };
      arc(outer, from, to, true);
      arc(inner, to, from, false);
      path.closePath();
      shape.holes.push(path);
    }
  }
  return plate(shape, thick, Math.min(0.0003, thick / 5), 6);
};

export function buildMovement(kit) {
  const { mats, std, tex } = kit;
  const root = new THREE.Group();
  const still = new THREE.Group();
  root.add(still);
  // (What throws a shadow: filled in below, as the parts are made.)
  const throwers = { high: HIGH, wheels: [], disks: [], hoops: [], bars: [], hands: [] };
  const light = movementLight(throwers, KEY);
  const brass = light.on(std({ color: '#c79a55', metalness: 1, roughness: 0.24 }), 'round');
  const steel = light.on(std({ color: '#b4babf', metalness: 1, roughness: 0.22 }), 'round');
  const bridges = light.on(std({ color: '#c3c8cc', metalness: 1, roughness: 0.3 }), 'waves');
  const blued = light.on(std({ color: '#16296f', metalness: 1, roughness: 0.17 }), 'round');
  const black = light.on(std({ color: '#0b0c0e', metalness: 0.4, roughness: 0.6 }), 'plain');
  const ruby = light.on(std({ color: '#a10d28', metalness: 0, roughness: 0.05, emissive: '#30000a' }), 'plain');
  const wood = std({ color: '#c9b8a6', metalness: 0, roughness: 0.95, ...kit.surface('walnut', 2.2, { normal: 0.35 }) });
  wood.userData.kind = 'wood';
  const put = (geometry, material, x = 0, y = 0, z = 0, parent = still) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  const facing = g => g.rotateX(Math.PI / 2); // (what is turned about y, about z)

  // --- Base and pillars -------------------------------------------------------------------------------------------
  put(block(0.25, 0.018, 0.105, 0.004), wood, 0, 0.0125, 0);
  put(block(0.262, 0.004, 0.117, 0.0015), brass, 0, 0.0035, 0);
  [-1, 1].forEach(sx => [-1, 1].forEach(sz => put(turned([[0, 0], [0.006, 0], [0.007, 0.0015], [0, 0.0015]], 20), mats.black, sx * 0.115, 0, sz * 0.045)));
  const D = HIGH;
  [-1, 1].forEach(s => {
    const x = s * 0.088;
    put(turned([[0, 0], [0.0125, 0], [0.013, 0.002], [0.0125, 0.005], [0.0085, 0.007], [0.007, 0.011], [0.0052, 0.016], [0.0048, 0.04], [0.0052, 0.052], [0.0078, 0.056], [0.0078, 0.06], [0.0045, 0.063], [0, 0.063]], 96), brass, x, 0.0215, 0);
    const foot = D - Math.sqrt(RIM * RIM - x * x);
    put(block(0.009, Math.max(0.004, foot - 0.08), 0.009, 0.001), brass, x, (foot + 0.0845) / 2, 0);
  });

  // --- The frame: a ring behind, a bridge from it to each pivot, the dial's ring in front ---------------------------------
  const face = new THREE.Group();
  face.position.set(0, D, 0);
  root.add(face);
  const fixed = new THREE.Group();
  face.add(fixed);
  const on = (geometry, material, x = 0, y = 0, z = 0) => put(geometry, material, x, y, z, fixed);
  on(facing(ringOf(RIM, RIM - 0.0095, 0.004, 0.0006, 160)), brass, 0, 0, -0.024);
  throwers.hoops.push({ at: [0, 0], R: RIM, r: RIM - 0.0095, z: -0.024 }, { at: [0, 0], R: RIM + 0.0025, r: RIM - 0.0218, z: 0.0195 });
  for (let k = 0; k < 6; k++) {
    const a = ((k + 0.25) / 6) * TAU;
    const [x, y] = [Math.cos(a) * (RIM - 0.0048), Math.sin(a) * (RIM - 0.0048)];
    on(axle(0.0026, 0.044, 0.0004, 18).rotateY(Math.PI / 2), steel, x, y, -0.001);
    on(facing(turned([[0, 0], [0.0036, 0], [0.0036, 0.0011], [0.003, 0.0016], [0, 0.0016]], 22)), blued, x, y, 0.0243);
    on(block(0.0052, 0.0007, 0.0004, 0.0001), black, x, y, 0.0259).rotation.z = k * 1.1;
  }
  const dial = tex(
    canvasTexture(2048, 2048, (g, w) => {
      const c = w / 2;
      g.fillStyle = '#ece8df';
      g.fillRect(0, 0, w, w);
      const R = RIM + 0.0005;
      const px = metres => (metres / R) * c;
      g.translate(c, c);
      for (let k = 0; k < 60; k++) {
        g.save();
        g.rotate((k / 60) * TAU);
        g.fillStyle = '#14181d';
        const five = k % 5 === 0;
        g.fillRect(five ? -7 : -2.5, -px(RIM - 0.0012), five ? 14 : 5, px(five ? 0.0042 : 0.0028));
        g.restore();
      }
      g.fillStyle = '#14181d';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = "600 116px 'Space Grotesk', system-ui, sans-serif";
      for (let h = 1; h <= 12; h++) {
        const a = (h / 12) * TAU;
        const d = px(RIM - 0.0125);
        g.fillText(String(h), Math.sin(a) * d, -Math.cos(a) * d + 6);
      }
    })
  );
  dial.anisotropy = 8;
  {
    // (Flat, its picture laid straight over it.)
    const ring = new THREE.RingGeometry(RIM - 0.021, RIM - 0.0004, 120, 1);
    const at = ring.attributes.position;
    for (let i = 0; i < at.count; i++) ring.attributes.uv.setXY(i, 0.5 + at.getX(i) / (2 * RIM + 0.001), 0.5 + at.getY(i) / (2 * RIM + 0.001));
    on(ring, light.on(std({ color: '#f4f1ea', map: dial, metalness: 0, roughness: 0.2 }), 'plain'), 0, 0, 0.0244);
    on(facing(ringOf(RIM, RIM - 0.021, 0.003, 0.0004, 120)), brass, 0, 0, 0.0212);
    on(facing(ringOf(RIM + 0.0025, RIM - 0.0012, 0.0085, 0.0012, 120)), brass, 0, 0, 0.018);
    on(facing(ringOf(RIM - 0.0198, RIM - 0.0218, 0.0042, 0.0005, 120)), steel, 0, 0, 0.0217);
  }

  // --- The train. Each: [where, wheel's teeth, its module, its pinion's teeth and module, how far back] ------------------------
  const from = ([x, y], way, d) => [x + Math.cos(way) * d, y + Math.sin(way) * d];
  const centre = [0, 0];
  const M = [0.00105, 0.00112, 0.00096, 0.00086]; // (barrel to centre, centre to third, third to fourth, fourth to escape)
  const barrel = from(centre, -1.35, ((84 + 12) * M[0]) / 2);
  const third = from(centre, 0.5, ((75 + 10) * M[1]) / 2);
  const fourth = from(third, 2.35, ((64 + 8) * M[2]) / 2);
  const escape = from(fourth, 3.35, ((70 + 7) * M[3]) / 2);
  const balance = from(escape, 3.75, 0.0325);
  // (How fast each turns, in turns a second: neighbours the other way.)
  const RATE = { fourth: -1 / 60, third: 1 / 480, centre: -1 / 3600, barrel: (1 / 3600) * (12 / 84), escape: 1 / 6 };
  const parts = {};
  const turning = (id, [x, y], teeth, m, z, pinion, pm, pz, material = brass, spokes = 5) => {
    const g = new THREE.Group();
    g.position.set(x, y, 0);
    face.add(g);
    put(wheel(teeth, m, 0.0022, spokes), material, 0, 0, z, g);
    put(facing(ringOf(0.0042, 0.0012, 0.0036, 0.0003, 24)), steel, 0, 0, z, g);
    if (pinion) put(wheel(pinion, pm, Math.abs(z - pz) + 0.0032, 0), steel, 0, 0, (z + pz) / 2, g);
    put(axle(0.0011, 0.04, 0.0002, 12).rotateY(Math.PI / 2), steel, 0, 0, -0.004, g);
    bakeGroup(g);
    parts[id] = g;
    const r = (teeth * m) / 2;
    if (spokes) throwers.wheels.push({ at: [x, y], R: r, r: r - m * 1.15 - r * 0.085, z: z - 0.0011, spin: ['centre', 'third', 'fourth'].indexOf(id) });
    else throwers.disks.push({ at: [x, y], r, z: z - 0.0011 });
    return g;
  };
  turning('barrel', barrel, 84, M[0], -0.0165, 0, 0, 0, brass, 0);
  {
    // (The mainspring's drum, its lid with a ratchet and a blued screw.)
    const drum = new THREE.Group();
    parts.barrel.add(drum);
    put(facing(disc(0.036, 0.0068, 0.0008, 64)), brass, 0, 0, -0.0155, drum);
    put(facing(ringOf(0.031, 0.0288, 0.0008, 0.0002, 64)), steel, 0, 0, -0.0085, drum);
    put(wheel(32, 0.0011, 0.0014, 0), steel, 0, 0, -0.0078, drum);
    put(facing(turned([[0, 0], [0.0046, 0], [0.0046, 0.0009], [0.004, 0.0014], [0, 0.0014]], 24)), blued, 0, 0, -0.0072, drum);
    put(block(0.0066, 0.0008, 0.0004, 0.0001), black, 0, 0, -0.0058, drum);
    bakeGroup(drum);
  }
  turning('centre', centre, 75, M[1], -0.0045, 12, M[0], -0.0165);
  turning('third', third, 64, M[2], 0.0015, 10, M[1], -0.0045);
  turning('fourth', fourth, 70, M[3], 0.0072, 8, M[2], 0.0015);
  // The escape wheel: fifteen hooked teeth.
  {
    const shape = new THREE.Shape();
    const R = 0.0132;
    for (let i = 0; i < 15; i++)
      [[R * 0.74, 0], [R * 0.8, 0.42], [R, 0.62], [R * 1.02, 0.78], [R * 0.78, 0.72]].forEach(([d, f], k) => {
        const a = ((i + f) / 15) * TAU;
        shape[i || k ? 'lineTo' : 'moveTo'](Math.cos(a) * d, Math.sin(a) * d);
      });
    shape.closePath();
    for (let s = 0; s < 4; s++) {
      const hole = new THREE.Path();
      const a = (s / 4) * TAU;
      hole.absarc(Math.cos(a) * R * 0.44, Math.sin(a) * R * 0.44, R * 0.2, 0, TAU);
      shape.holes.push(hole);
    }
    const g = new THREE.Group();
    g.position.set(...escape, 0);
    face.add(g);
    put(plate(shape, 0.0014, 0.0002, 8), steel, 0, 0, 0.0126, g);
    put(wheel(7, M[3], 0.0085, 0), steel, 0, 0, 0.009, g);
    put(axle(0.0009, 0.034, 0.0002, 12).rotateY(Math.PI / 2), steel, 0, 0, 0, g);
    bakeGroup(g);
    parts.escape = g;
    throwers.disks.push({ at: escape, r: 0.0105, z: 0.0119 });
  }
  // The anchor that lets it by, tooth after tooth, and the balance that times it.
  const anchorAt = from(escape, 3.75, 0.0178);
  const anchor = new THREE.Group();
  anchor.position.set(...anchorAt, 0.0126);
  face.add(anchor);
  {
    const way = Math.atan2(escape[1] - anchorAt[1], escape[0] - anchorAt[0]);
    const arm = new THREE.Group();
    arm.rotation.z = way;
    anchor.add(arm);
    put(tube([[0.0085, 0.0098, 0], [0.003, 0.0062, 0], [0, 0, 0], [0.003, -0.0062, 0], [0.0085, -0.0098, 0]], 0.0009, 30, 8), steel, 0, 0, 0, arm);
    put(tube([[0, 0, 0], [-0.0118, 0, 0]], 0.0008, 6, 8), steel, 0, 0, 0, arm);
    [-1, 1].forEach(s => put(block(0.0034, 0.0013, 0.0022, 0.0002), ruby, 0.0094, s * 0.0097, 0, arm));
    put(facing(disc(0.0021, 0.002, 0.0003, 18)), steel, 0, 0, -0.001, arm);
    bakeGroup(arm);
  }
  const swing = new THREE.Group();
  swing.position.set(...balance, 0.0165);
  face.add(swing);
  {
    const R = 0.0205;
    put(facing(ringOf(R, R - 0.0021, 0.0026, 0.0003, 72)), brass, 0, 0, 0, swing);
    put(block(R * 2 - 0.003, 0.0019, 0.0014, 0.0003), brass, 0, 0, 0, swing);
    for (let k = 0; k < 10; k++) {
      const a = ((k + 0.5) / 10) * TAU;
      put(axle(0.001, 0.0028, 0.0002, 10).rotateZ(a), brass, Math.cos(a) * (R + 0.0012), Math.sin(a) * (R + 0.0012), 0, swing);
    }
    put(axle(0.0009, 0.02, 0.0002, 12).rotateY(Math.PI / 2), steel, 0, 0, -0.002, swing);
    bakeGroup(swing);
    throwers.hoops.push({ at: balance, R, r: R - 0.0021, z: 0.0152 });
  }
  // (Its spring breathes: it is drawn narrower and wider.)
  const spring = put(tube(Array.from({ length: 150 }, (_, i) => {
    const a = (i / 149) * TAU * 6;
    const r = 0.0021 + 0.0098 * (i / 149);
    return [Math.cos(a) * r, Math.sin(a) * r, 0];
  }), 0.00022, 420, 4), blued, 0, 0, 0.0034, swing);

  // --- Bridges: from the ring to each pivot, a ruby in a gold setting at its end ------------------------------------------
  const bridge = ([x, y], way, z, wide = 0.0072) => {
    // (As far as the ring's middle.)
    const [dx, dy] = [Math.cos(way), Math.sin(way)];
    const b = x * dx + y * dy;
    const R = RIM - 0.0048;
    const long = -b + Math.sqrt(b * b - (x * x + y * y) + R * R);
    const shape = new THREE.Shape();
    const h = wide / 2;
    shape.absarc(0, 0, h, Math.PI / 2, Math.PI * 1.5);
    shape.bezierCurveTo(long * 0.3, -h * 0.55, long * 0.6, -h * 0.55, long, -h);
    shape.lineTo(long, h);
    shape.bezierCurveTo(long * 0.6, h * 0.55, long * 0.3, h * 0.55, 0, h);
    const arm = on(plate(shape, 0.0026, 0.0005, 20), bridges, x, y, z);
    throwers.bars.push({ from: [x, y], to: [x + dx * long, y + dy * long], h: h * 0.8, z: z - 0.0013 });
    arm.rotation.z = way;
    on(facing(ringOf(0.0029, 0.0016, 0.0031, 0.0003, 28)), brass, x, y, z);
    on(facing(turned([[0, 0], [0.0017, 0], [0.0015, 0.0005], [0, 0.0009]], 22)), ruby, x, y, z + 0.0011);
    const [sx, sy] = [x + dx * (long - 0.001), y + dy * (long - 0.001)];
    if (z < 0) return;
    on(axle(0.002, z + 0.022, 0.0003, 16).rotateY(Math.PI / 2), steel, sx, sy, (z - 0.022) / 2);
    on(facing(turned([[0, 0], [0.0024, 0], [0.0024, 0.0007], [0.0019, 0.0011], [0, 0.0011]], 20)), blued, x + dx * long * 0.55, y + dy * long * 0.55, z + 0.0013);
  };
  [[barrel, -1.35], [centre, 2.9], [third, 0.35], [fourth, 1.3], [escape, 1.95], [balance, 2.75]].forEach(([at, way]) => bridge(at, way, -0.0245, 0.0095));
  bridge(third, 0.25, 0.0115);
  bridge(fourth, 1.2, 0.0152);
  bridge(balance, 2.7, 0.0236 - 0.0015, 0.0062);

  // --- The hands, in blued steel ----------------------------------------------------------------------------------------------
  const hand = (long, wide, z) => {
    const shape = new THREE.Shape();
    shape.moveTo(-wide * 0.35, -long * 0.16);
    shape.lineTo(wide * 0.35, -long * 0.16);
    shape.lineTo(wide * 0.5, long * 0.62);
    shape.lineTo(0, long);
    shape.lineTo(-wide * 0.5, long * 0.62);
    shape.closePath();
    const g = new THREE.Group();
    face.add(g);
    throwers.hands.push({ long, h: wide * 0.45, z: z - 0.0005 });
    put(plate(shape, 0.001, 0.0002, 4), blued, 0, 0, z, g);
    put(facing(disc(wide * 0.95, 0.0014, 0.0002, 28)), blued, 0, 0, z - 0.0007, g);
    bakeGroup(g);
    return g;
  };
  const hour = hand(0.056, 0.0058, 0.0262);
  const minute = hand(0.088, 0.0044, 0.0282);
  on(axle(0.0016, 0.036, 0.0003, 16).rotateY(Math.PI / 2), steel, 0, 0, 0.0125);
  on(facing(turned([[0, 0], [0.0026, 0], [0.0024, 0.001], [0, 0.0016]], 24)), brass, 0, 0, 0.0292);
  bakeGroup(fixed);
  bakeGroup(still);

  // Its shadow on the shelf's back and on the board it stands on.
  const shade = (strong, geometry, x, y, z) => {
    const m = std({ color: '#000000', map: blank, transparent: true, depthWrite: false, metalness: 0, roughness: 1 });
    m.userData.shade = true;
    const sheet = put(geometry, light.catcher(m, strong), x, y, z, root);
    sheet.renderOrder = 1;
    sheet.userData.live = true;
    sheet.visible = isHigh; // (a black sheet until its shader makes a shadow of it: see `refine`)
  };
  const blank = tex(canvasTexture(4, 4, (g, w, h) => ((g.fillStyle = '#fff'), g.fillRect(0, 0, w, h))));
  shade(0.72, new THREE.PlaneGeometry(0.6, 0.42), 0, 0.212, -0.1985);
  shade(0.6, new THREE.PlaneGeometry(0.6, 0.38).rotateX(-Math.PI / 2), 0, 0.0008, -0.012);

  // (How far Portugal's clock is ahead of UTC, looked up now and then.)
  const clock = new Intl.DateTimeFormat('en-GB', { timeZone: profile.timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  let [ahead, asked] = [0, -1e9];
  return {
    root,
    refine: warm => light.refine(root, warm),
    update(time) {
      const now = Date.now() / 1000;
      if (time - asked > 60) {
        asked = time;
        const [h, m] = clock.format(now * 1000).split(':').map(Number);
        ahead = Math.round((h * 60 + m - (Math.floor(now / 60) % 1440)) / 15) * 900;
      }
      const day = (now + ahead) % 86400;
      // Five beats a second: at each the train jumps one step and stands.
      const beat = time * 5;
      const k = Math.min(1, (beat % 1) / 0.28);
      const step = (Math.floor(beat) + k * k * (3 - 2 * k)) / 5;
      Object.entries(RATE).forEach(([id, rate]) => (parts[id].rotation.z = step * rate * TAU));
      const a = Math.sin(beat * Math.PI);
      swing.rotation.z = a * 2.3;
      spring.rotation.z = -a * 1.15;
      spring.scale.setScalar(1 + 0.07 * a);
      anchor.rotation.z = 0.11 * Math.tanh(a * 6);
      hour.rotation.z = -(day / 43200) * TAU;
      minute.rotation.z = -((day % 3600) / 3600) * TAU;
      face.updateWorldMatrix(true, false);
      light.uniforms.uClock.value.copy(face.matrixWorld).invert();
      light.uniforms.uSpin.value.set(...['centre', 'third', 'fourth'].map(id => parts[id].rotation.z % TAU));
      light.uniforms.uHands.value.set(hour.rotation.z, minute.rotation.z);
    }
  };
}
