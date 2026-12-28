import * as THREE from 'three';
import { isHigh, isLow } from '../lib/tier';
import { armour, axle, baked, block, canvasTexture, cheek, disc, gear, hole, plate, ringOf, ringOfScrews, screwSet, slotHole, tube, turned } from './kit';
import { ballScrew, bearing, circlip, components, crossed, harmonic, materialsOf, planetary, servo, wheel, worm } from './armparts';

// A six-axis robot arm, part by part, in metres: a bolted base with its ring gear, a turret on a
// harmonic drive, the upper arm of two milled plates with spacers, an elbow driven by a visible gear
// pair, a cast forearm, a pitching wrist and a turning flange with a tool on it (a two-finger gripper
// or a screwdriver). Everything that would move does: the pinions turn with their joints, the two
// hydraulic rams slide in and out, the hoses follow, the fingers are driven by parallel links.
//
// Every joint turns about its own +y (yaw, roll) or +x (pitch: +y leans towards +z). All angles 0:
// the arm stands straight up.
export const L1 = 0.4;
export const L2 = 0.34;
const BASE_H = 0.118;
const SHOULDER_Y = 0.15;
export const SHOULDER_H = BASE_H + SHOULDER_Y;
const WRIST_Y = 0.052; // from the wrist's pitch axis to the tool flange
const RING_R = 0.095;
const PINION_R = 0.0125;
const ELBOW_GEAR_R = 0.045;
const ELBOW_PINION_R = 0.0135;
const FINGER = 0.046;
const LINK_REST = 0.0135;

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const labelTexture = (title, detail) =>
  canvasTexture(512, 128, (g, w, h) => {
    g.fillStyle = '#000';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#2f8fb0';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(4, h - 6);
    g.lineTo(w - 4, h - 6);
    g.stroke();
    g.fillStyle = '#dff7ff';
    g.font = "600 38px 'Space Grotesk', system-ui, sans-serif";
    g.fillText(title, 8, 50);
    g.fillStyle = '#5cc6e6';
    g.font = "500 27px 'JetBrains Mono', ui-monospace, monospace";
    g.fillText(detail, 8, 96, w - 16);
  });

/**
 * kit: makeKit(). tool: 'gripper' | 'driver'. holo: a material to draw all of it with (a hologram: no
 * screws, hoses or labels). accent: the enamel's colour material.
 */
export function buildArm(kit, { tool = 'gripper', holo = null, accent = null } = {}) {
  const { mats } = kit;
  const paint = accent ?? mats.titan;
  const root = new THREE.Group();
  const q3 = new THREE.Quaternion();
  const e3 = new THREE.Euler();
  const links = [];
  const link = (parent, y = 0, shift = 0) => {
    const group = new THREE.Group();
    group.position.y = y;
    parent.add(group);
    const l = { group, y, shift, parts: [], inside: [], screws: [], solid: null, loose: null, set: null };
    links.push(l);
    return l;
  };
  // A part of a link: where it sits (p), how it's turned (r), which way it comes off (e, metres).
  // `whole`: only a stand-in for what is really inside it, put in its place when the arm comes apart.
  const part = (l, geometry, material, p = [0, 0, 0], e = [0, 0, 0], r = [0, 0, 0], whole = false) => {
    l.parts.push({ whole, geometry, material: holo ?? material, p: new THREE.Vector3(...p), e: new THREE.Vector3(...e), r: new THREE.Euler(...r) });
  };
  const screws = (l, list) => l.screws.push(...list);

  // --- J0: the base, bolted to the bench ------------------------------------------------------------
  const base = link(root);
  part(base, turned([[0, 0], [0.128, 0], [0.13, 0.002], [0.13, 0.014], [0.127, 0.017], [0.1, 0.017], [0.097, 0.02], [0, 0.02]], 64), mats.alu);
  part(base, turned([[0, 0.02], [0.096, 0.02], [0.094, 0.03], [0.084, 0.05], [0.081, 0.085], [0.086, 0.094], [0, 0.094]], 64), mats.graphite, [0, 0, 0], [0, 0.05, 0]);
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    const rib = new THREE.Shape();
    rib.moveTo(0.078, 0.02);
    rib.lineTo(0.112, 0.02);
    rib.lineTo(0.088, 0.088);
    rib.lineTo(0.078, 0.088);
    rib.closePath();
    part(base, plate(rib, 0.005, 0.0008), mats.graphite, [0, 0, 0], [0, 0.05, 0], [0, a, 0]);
  }
  // The ring gear the turret drives itself round on, and the slewing bearing.
  part(base, gear(76, RING_R, 0.01, 0.07).rotateX(-Math.PI / 2), mats.steel, [0, 0.101, 0], [0, 0.066, 0]);
  part(base, ringOf(0.082, 0.05, 0.011, 0.001, 56), mats.chrome, [0, 0.106, 0], [0, 0.075, 0], [0, 0, 0], true);
  // Behind: the connector box, two glands, a status light.
  part(base, block(0.07, 0.044, 0.036, 0.004), mats.dark, [0, 0.045, -0.098], [0, 0, -0.07]);
  [-0.018, 0.018].forEach(x => {
    part(base, turned([[0, 0], [0.009, 0], [0.009, 0.008], [0.007, 0.01], [0.007, 0.018], [0.0055, 0.02], [0, 0.02]], 6), mats.steel, [x, 0.045, -0.116], [0, 0, -0.1], [-Math.PI / 2, 0, 0]);
    part(base, tube([[x, 0.045, -0.13], [x, 0.04, -0.155], [x * 1.6, 0.012, -0.165], [x * 2.4, 0.006, -0.2]], 0.005), mats.rubber, [0, 0, 0], [0, 0, -0.12]);
  });
  part(base, block(0.03, 0.004, 0.002, 0.0008), mats.cyan, [0, 0.062, -0.1165], [0, 0, -0.07]);
  screws(base, ringOfScrews(8, 0.113, [0, 0.017, 0], 'y', 0.0068, 0.07, 0.2));
  screws(base, ringOfScrews(16, 0.066, [0, 0.117, 0], 'y', 0.0032, 0.1));
  screws(base, [[-1, 0.03], [1, 0.03], [-1, 0.06], [1, 0.06]].map(([s, y]) => ({ p: [s * 0.029, y, -0.116], n: [0, 0, -1], r: 0.0026, d: 0.12 })));

  // --- J1: the turret ----------------------------------------------------------------------------------
  const turret = link(root, BASE_H, 0.15);
  part(turret, disc(0.09, 0.018, 0.002, 64), mats.alu);
  // The bracket and the servo that turns it, its pinion down on the ring gear.
  part(turret, block(0.058, 0.014, 0.075, 0.005), mats.alu, [0, 0.0095, -0.102], [0, 0, -0.03]);
  part(turret, disc(0.027, 0.012), mats.dark, [0, 0.0165, -0.1075], [0, 0.03, -0.05], [0, 0, 0], true);
  part(turret, disc(0.0245, 0.062, 0.002), mats.black, [0, 0.0285, -0.1075], [0, 0.06, -0.05], [0, 0, 0], true);
  for (let k = 0; k < 7; k++) part(turret, ringOf(0.0268, 0.02, 0.0032, 0.0006), mats.dark, [0, 0.034 + k * 0.0072, -0.1075], [0, 0.06, -0.05], [0, 0, 0], true);
  part(turret, disc(0.0245, 0.016, 0.003), mats.graphite, [0, 0.0905, -0.1075], [0, 0.11, -0.05], [0, 0, 0], true);
  part(turret, ringOf(0.0252, 0.02, 0.003), mats.cyan, [0, 0.0895, -0.1075], [0, 0.1, -0.05], [0, 0, 0], true);
  // Two cheeks carry the shoulder.
  const cheekShape = () => {
    const s = new THREE.Shape();
    s.moveTo(-0.066, 0.016);
    s.lineTo(0.062, 0.016);
    s.lineTo(0.05, 0.1);
    s.absarc(0, SHOULDER_Y, 0.0525, -0.35, Math.PI + 0.35, false);
    s.closePath();
    hole(s, 0, SHOULDER_Y, 0.026);
    slotHole(s, [[-0.042, 0.032], [-0.006, 0.032], [-0.03, 0.082]]);
    slotHole(s, [[0.008, 0.032], [0.044, 0.032], [0.032, 0.082]]);
    return s;
  };
  [-1, 1].forEach(side => {
    part(turret, cheek(cheekShape(), 0.012, 0.0012), paint, [side * 0.064, 0, 0], [side * 0.09, 0, 0]);
    part(turret, block(0.02, 0.012, 0.1, 0.003), mats.alu, [side * 0.049, 0.022, 0], [side * 0.05, 0, 0]);
    screws(turret, [-0.036, -0.012, 0.012, 0.036].map(z => ({ p: [side * 0.07, 0.024, z], n: [side, 0, 0], r: 0.0036, d: 0.16 })));
  });
  screws(turret, ringOfScrews(12, 0.079, [0, 0.018, 0], 'y', 0.0036, 0.05).filter(({ p }) => Math.abs(p[0]) < 0.036 || p[2] > 0.05));
  screws(turret, ringOfScrews(4, 0.0205, [0, 0.1065, -0.1075], 'y', 0.0022, 0.3));
  // Right: the shoulder servo, finned, with its lit ring. Left: the harmonic drive under its cover.
  part(turret, axle(0.047, 0.016), mats.alu, [0.078, SHOULDER_Y, 0], [0.13, 0, 0], [0, 0, 0], true);
  part(turret, axle(0.04, 0.06), mats.black, [0.116, SHOULDER_Y, 0], [0.19, 0, 0], [0, 0, 0], true);
  for (let k = 0; k < 8; k++) part(turret, ringOf(0.0438, 0.034, 0.0034, 0.0006).rotateZ(-Math.PI / 2), mats.dark, [0.0885 + k * 0.0068, SHOULDER_Y, 0], [0.19, 0, 0], [0, 0, 0], true);
  part(turret, axle(0.04, 0.014, 0.004), mats.graphite, [0.152, SHOULDER_Y, 0], [0.26, 0, 0], [0, 0, 0], true);
  part(turret, ringOf(0.0412, 0.034, 0.003).rotateZ(-Math.PI / 2), mats.cyan, [0.1435, SHOULDER_Y, 0], [0.24, 0, 0], [0, 0, 0], true);
  screws(turret, ringOfScrews(8, 0.0405, [0.086, SHOULDER_Y, 0], 'x', 0.0034, 0.105, 0.2).map(s => ({ ...s, r: 0.0032 })));
  screws(turret, ringOfScrews(6, 0.029, [0.159, SHOULDER_Y, 0], 'x', 0.0026, 0.46));
  part(turret, gear(60, 0.041, 0.006, 0.03).rotateY(-Math.PI / 2), mats.gold, [-0.076, SHOULDER_Y, 0], [-0.13, 0, 0], [0, 0, 0], true);
  part(turret, ringOf(0.05, 0.0415, 0.012).rotateZ(Math.PI / 2), mats.steel, [-0.07, SHOULDER_Y, 0], [-0.1, 0, 0], [0, 0, 0], true);
  part(turret, turned([[0, 0], [0.05, 0], [0.05, 0.004], [0.046, 0.009], [0.03, 0.011], [0.028, 0.014], [0, 0.014]], 56).rotateZ(Math.PI / 2), mats.alu, [-0.082, SHOULDER_Y, 0], [-0.31, 0, 0]);
  part(turret, disc(0.017, 0.002).rotateZ(Math.PI / 2), paint, [-0.0955, SHOULDER_Y, 0], [-0.35, 0, 0]);
  screws(turret, ringOfScrews(12, 0.044, [-0.0905, SHOULDER_Y, 0], '-x', 0.0028, 0.39));

  const pinion1 = new THREE.Group();
  pinion1.position.set(0, -0.012, -0.1075);
  turret.group.add(pinion1);
  const small = (parent, geometry, material) => {
    const mesh = new THREE.Mesh(geometry, holo ?? material);
    mesh.castShadow = !holo;
    parent.add(mesh);
    return mesh;
  };
  small(pinion1, gear(10, PINION_R, 0.011, 0.004).rotateX(-Math.PI / 2), mats.gold);
  small(pinion1, disc(0.0045, 0.03, 0.0005, 16).translate(0, -0.008, 0), mats.steel);

  // --- J2: the upper arm -------------------------------------------------------------------------------
  const upper = link(turret.group, SHOULDER_Y, 0.13);
  part(upper, axle(0.047, 0.094), mats.alu);
  part(upper, axle(0.024, 0.146, 0.002), mats.chrome);
  const armShape = () => {
    const s = new THREE.Shape();
    const R0 = 0.046;
    const R1 = 0.039;
    s.absarc(0, 0, R0, Math.PI - 0.12, Math.PI * 2 + 0.12, false);
    s.lineTo(0.031, L1 * 0.55);
    s.absarc(0, L1, R1, -0.25, Math.PI + 0.25, false);
    s.lineTo(-0.036, L1 * 0.5);
    s.closePath();
    hole(s, 0, 0, 0.022);
    hole(s, 0, L1, 0.017);
    slotHole(s, [[-0.026, 0.062], [0.026, 0.062], [0.021, 0.122], [-0.0235, 0.122]]);
    slotHole(s, [[-0.0225, 0.142], [0.0205, 0.142], [0.0185, 0.2], [-0.0215, 0.2]]);
    slotHole(s, [[-0.021, 0.22], [0.0185, 0.22], [0.0175, 0.278], [-0.0205, 0.278]]);
    return s;
  };
  [-1, 1].forEach(side => part(upper, cheek(armShape(), 0.009, 0.001), mats.shell, [side * 0.0385, 0, 0], [side * 0.1, 0, 0]));
  // Spacers between the plates, a screw into each end.
  const spacers = [[0.052, 0.02], [0.132, -0.018], [0.132, 0.016], [0.21, -0.016], [0.21, 0.014], [0.292, -0.016], [0.292, 0.014], [0.345, 0]];
  spacers.forEach(([y, z]) => part(upper, axle(0.0062, 0.068, 0.0008, 6), mats.steel, [0, y, z]));
  [-1, 1].forEach(side => screws(upper, spacers.map(([y, z]) => ({ p: [side * 0.043, y, z], n: [side, 0, 0], r: 0.0042, d: 0.15 }))));
  screws(upper, ringOfScrews(8, 0.034, [0.043, 0, 0], 'x', 0.0034, 0.15).filter(({ p }) => Math.abs(p[1]) < 0.033));
  // Inside: the elbow's controller board, its heatsink and the bus wiring.
  const own = materialsOf(kit);
  part(upper, block(0.05, 0.1, 0.0016, 0.0004), own.board, [0, 0.17, -0.004], [0, 0, 0.12]);
  if (!holo) components(kit).forEach(([g, m]) => part(upper, g, m, [0, 0.17, -0.0032], [0, 0, 0.12]));
  part(upper, block(0.02, 0.02, 0.004, 0.0008), mats.black, [0.006, 0.19, -0.0005], [0, 0, 0.16]);
  for (let k = 0; k < 6; k++) part(upper, block(0.034, 0.0016, 0.012, 0.0004), mats.alu, [-0.002, 0.13 + k * 0.0045, 0.0035], [0, 0, 0.16]);
  [[-0.018, 0.21], [-0.01, 0.21], [0.018, 0.155]].forEach(([x, y], i) => part(upper, disc(0.0036, 0.008, 0.0005, 16).rotateX(Math.PI / 2), i ? mats.copper : mats.gold, [x, y, -0.0025], [0, 0, 0.15]));
  part(upper, block(0.003, 0.012, 0.0012, 0.0004), mats.cyan, [0.02, 0.2, -0.0018], [0, 0, 0.12]);
  part(upper, tube([[-0.012, 0.03, 0], [-0.018, 0.08, 0.006], [-0.012, 0.12, 0.004]], 0.0028), mats.rubber);
  part(upper, tube([[0.004, 0.22, -0.002], [0.012, 0.27, 0.004], [0.006, 0.35, 0]], 0.0028), mats.copper);
  // The elbow servo on the right, its pinion ahead of the gear on the forearm.
  const pinionY = L1 - ELBOW_GEAR_R - ELBOW_PINION_R;
  part(upper, axle(0.0265, 0.01), mats.alu, [0.048, pinionY, 0], [0.13, 0, 0]);
  part(upper, axle(0.0235, 0.05), mats.black, [-0.069, pinionY, 0], [-0.17, 0, 0], [0, 0, 0], true);
  part(upper, axle(0.0265, 0.01), mats.alu, [-0.048, pinionY, 0], [-0.13, 0, 0], [0, 0, 0], true);
  for (let k = 0; k < 5; k++) part(upper, ringOf(0.0256, 0.019, 0.0032, 0.0005).rotateZ(-Math.PI / 2), mats.dark, [-0.087 + k * 0.0075, pinionY, 0], [-0.17, 0, 0], [0, 0, 0], true);
  part(upper, axle(0.0235, 0.011, 0.003), mats.graphite, [-0.0995, pinionY, 0], [-0.23, 0, 0], [0, 0, 0], true);
  part(upper, ringOf(0.0245, 0.019, 0.0026).rotateZ(-Math.PI / 2), mats.cyan, [-0.0955, pinionY, 0], [-0.215, 0, 0], [0, 0, 0], true);
  screws(upper, ringOfScrews(5, 0.0165, [-0.105, pinionY, 0], '-x', 0.0021, 0.4));
  screws(upper, ringOfScrews(6, 0.0215, [0.053, pinionY, 0], 'x', 0.0021, 0.18, 0.3));
  // Wiring loom to the elbow: three colours and two steel-braided lines clipped along the plates.
  [[mats.wireRed, 0.0], [mats.wireBlue, 0.0032], [mats.wireYellow, 0.0064]].forEach(([m, dz], i) =>
    part(upper, tube([[0.016, 0.05, 0.012 + dz], [0.022, 0.1, 0.02 + dz], [0.014 - i * 0.004, 0.17, 0.018 + dz], [0.02, 0.24, 0.02 + dz], [0.012, 0.3, 0.014 + dz], [0.004 + i * 0.004, 0.36, 0.018]], 0.0014, 40, 6), m, [0, 0, 0], [0, 0, 0.1])
  );
  [-1, 1].forEach(side => {
    part(upper, tube([[side * 0.048, 0.035, 0.022], [side * 0.05, 0.1, 0.03], [side * 0.05, 0.22, 0.026], [side * 0.05, 0.31, 0.03], [side * 0.044, 0.37, 0.034]], 0.0034, 40, 10), mats.braid, [0, 0, 0], [side * 0.13, 0, 0]);
    [0.1, 0.22].forEach(y => part(upper, block(0.008, 0.009, 0.014, 0.0015), mats.black, [side * 0.0475, y, 0.0275], [side * 0.12, 0, 0]));
    [[0.035, 0.022], [0.37, 0.034]].forEach(([y, z]) => part(upper, disc(0.0052, 0.012, 0.0008, 6), mats.gold, [side * (y > 0.2 ? 0.044 : 0.048), y - 0.006, z], [side * 0.13, 0, 0]));
    // A stiffening rib milled into each plate, and its serial plate.
    part(upper, block(0.0035, 0.24, 0.004, 0.001), mats.titan, [side * 0.0435, 0.17, -0.0275 + 0.0], [side * 0.11, 0, 0], [0.012, 0, 0]);
  });
  // The lugs the hydraulic rams pull on.
  [-1, 1].forEach(side => part(upper, block(0.014, 0.026, 0.022, 0.004), mats.steel, [side * 0.05, 0.172, -0.033], [side * 0.11, 0, 0]));

  const pinion2 = new THREE.Group();
  pinion2.position.set(0.0585, pinionY, 0);
  upper.group.add(pinion2);
  small(pinion2, gear(12, ELBOW_PINION_R, 0.009, 0.004).rotateY(-Math.PI / 2), mats.gold);
  small(pinion2, axle(0.0045, 0.02, 0.0005, 6), mats.steel);

  // --- J3: the forearm ---------------------------------------------------------------------------------
  const fore = link(upper.group, L1, 0.12);
  part(fore, axle(0.0335, 0.064), mats.alu);
  part(fore, axle(0.0155, 0.128, 0.002), mats.chrome);
  part(fore, gear(40, ELBOW_GEAR_R, 0.0085, 0.016, 6).rotateY(-Math.PI / 2), mats.gold, [0.0585, 0, 0], [0.1, 0, 0]);
  part(fore, disc(0.021, 0.005, 0.001, 6).rotateZ(-Math.PI / 2), mats.steel, [0.0635, 0, 0], [0.14, 0, 0]);
  part(fore, disc(0.021, 0.008, 0.001).rotateZ(Math.PI / 2), mats.steel, [-0.046, 0, 0], [-0.1, 0, 0]);
  screws(fore, ringOfScrews(6, 0.0285, [0.0628, 0, 0], 'x', 0.0026, 0.2, 0.25));
  // The casting: a neck out of the hub, a tapered barrel, a clamp round it.
  part(fore, turned([[0, 0.02], [0.026, 0.02], [0.03, 0.036], [0.034, 0.046], [0.034, 0.056], [0.0285, 0.06], [0.0275, 0.21], [0.033, 0.214], [0.033, 0.226], [0, 0.226]], 56), mats.dark);
  // Armour in overlapping plates, a gap all round each; the actuators run in the gaps.
  const GAPS = 3;
  [[0.064, 0.104, 0.0405], [0.108, 0.158, 0.0392], [0.162, 0.206, 0.0372]].forEach(([y0, y1, R], row) => {
    for (let k = 0; k < GAPS; k++) {
      const at = Math.PI / 2 + ((k + 0.5) / GAPS) * Math.PI * 2;
      const out = [Math.cos(at) * 0.07, 0, -Math.sin(at) * 0.07];
      part(fore, armour(R, R - 0.0045, y0, y1, at, 1.62), row === 1 ? mats.dark : mats.shell, [0, 0, 0], out);
      if (row === 1) part(fore, armour(R + 0.0012, R - 0.002, y0 + 0.014, y1 - 0.014, at, 0.9), mats.shell, [0, 0, 0], out.map(c => c * 1.3));
      screws(fore, [-0.66, 0.66].flatMap(da => [y0 + 0.006, y1 - 0.006].map(y => {
        const [cx, cz] = [Math.cos(at + da), -Math.sin(at + da)];
        return { p: [cx * R, y, cz * R], n: [cx, 0, cz], r: 0.0017, d: 0.12 };
      })));
    }
  });
  for (let k = 0; k < GAPS; k++) {
    const at = Math.PI / 2 + (k / GAPS) * Math.PI * 2;
    const [x, z] = [Math.cos(at) * 0.036, -Math.sin(at) * 0.036];
    part(fore, disc(0.0052, 0.078, 0.0008, 20), mats.black, [x, 0.062, z], [x * 2, 0, z * 2]);
    part(fore, ringOf(0.006, 0.0028, 0.006, 0.0006, 20), mats.gold, [x, 0.137, z], [x * 2, 0, z * 2], [0, 0, 0], true);
    part(fore, disc(0.0028, 0.072, 0.0004, 16), mats.chrome, [x, 0.14, z], [x * 2.6, 0.01, z * 2.6], [0, 0, 0], true);
    part(fore, block(0.011, 0.011, 0.011, 0.002), mats.steel, [x, 0.211, z], [x * 2, 0.01, z * 2], [0, at, 0]);
  }
  part(fore, ringOf(0.0352, 0.028, 0.0026), mats.cyan, [0, 0.1047, 0]);
  part(fore, ringOf(0.0345, 0.028, 0.0026), mats.cyan, [0, 0.1587, 0]);
  // The roll unit and the fork that holds the wrist.
  part(fore, turned([[0, 0.226], [0.031, 0.226], [0.033, 0.229], [0.033, 0.25], [0.03, 0.254], [0, 0.254]], 56), mats.alu, [0, 0, 0], [0, 0.07, 0]);
  screws(fore, ringOfScrews(8, 0.0334, [0, 0.24, 0], 'y', 0.0021, 0).map(({ p }) => ({ p, n: [p[0], 0, p[2]].map(c => c / 0.0334), r: 0.0021, d: 0.07 })));
  const forkShape = () => {
    const s = new THREE.Shape();
    s.moveTo(-0.024, 0.25);
    s.lineTo(0.024, 0.25);
    s.lineTo(0.023, L2 - 0.012);
    s.absarc(0, L2, 0.0245, -0.4, Math.PI + 0.4, false);
    s.closePath();
    hole(s, 0, L2, 0.011);
    slotHole(s, [[-0.013, 0.268], [0.013, 0.268], [0.011, 0.302], [-0.011, 0.302]]);
    return s;
  };
  [-1, 1].forEach(side => {
    part(fore, cheek(forkShape(), 0.008, 0.001), paint, [side * 0.0325, 0, 0], [side * 0.06, 0.08, 0]);
    part(fore, axle(0.0205, 0.018, 0.002), mats.black, [side * 0.0455, L2, 0], [side * 0.11, 0.04, 0], [0, 0, 0], true);
    part(fore, ringOf(0.0215, 0.016, 0.0024).rotateZ(-Math.PI / 2), mats.cyan, [side * 0.0485, L2, 0], [side * 0.12, 0.04, 0], [0, 0, 0], true);
    part(fore, axle(0.0205, 0.006, 0.002), mats.graphite, [side * 0.0565, L2, 0], [side * 0.14, 0.04, 0], [0, 0, 0], true);
    screws(fore, ringOfScrews(5, 0.0145, [side * 0.0592, L2, 0], side > 0 ? 'x' : '-x', 0.002, 0.34).map(s => ({ ...s, e: [0, 0.08, 0] })));
    screws(fore, [-0.013, 0.013].map(z => ({ p: [side * 0.0365, 0.2585, z], n: [side, 0, 0], r: 0.0024, d: 0.12, e: [0, 0.08, 0] })));
  });

  // --- J5: the wrist, pitching between the fork's tines ---------------------------------------------------
  const wrist = link(fore.group, L2, 0.1);
  part(wrist, axle(0.0235, 0.054), mats.alu);
  part(wrist, axle(0.0105, 0.078, 0.001), mats.chrome);
  part(wrist, turned([[0, 0.012], [0.021, 0.012], [0.0225, 0.026], [0.027, 0.033], [0.027, 0.047], [0.025, 0.049], [0, 0.049]], 48), mats.graphite);
  part(wrist, ringOf(0.0275, 0.02, 0.0026), mats.cyan, [0, 0.0385, 0]);

  // --- J6: the turning flange and the tool on it ------------------------------------------------------------
  const flange = link(wrist.group, WRIST_Y, tool === 'gripper' ? 0.13 : 0.17);
  const DOWN = tool === 'gripper' ? -0.075 : -0.12;
  part(flange, disc(0.03, 0.009, 0.0012), mats.steel, [0, -0.003, 0], [0, DOWN, 0]);
  screws(flange, ringOfScrews(6, 0.0235, [0, 0.006, 0], 'y', 0.0023, DOWN + 0.02));
  let toolLength;
  const fingers = [];
  let spindle = null;
  if (tool === 'gripper') {
    part(flange, block(0.062, 0.03, 0.044, 0.005), mats.dark, [0, 0.021, 0], [0, 0.03, 0]);
    part(flange, block(0.066, 0.011, 0.036, 0.003), paint, [0, 0.031, 0], [0, 0.05, 0]);
    part(flange, block(0.018, 0.012, 0.012, 0.002), mats.steel, [0, 0.04, 0], [0, 0.07, 0]);
    // Its eye: a camera with a lit ring, looking along the fingers.
    part(flange, axle(0.0115, 0.026, 0.001).rotateY(Math.PI / 2).rotateX(Math.PI / 2), mats.black, [0, 0.026, 0.031], [0, 0.02, 0.06]);
    part(flange, ringOf(0.0108, 0.007, 0.002), mats.cyan, [0, 0.038, 0.031], [0, 0.03, 0.07]);
    part(flange, disc(0.0068, 0.0016, 0.0005), mats.smoked, [0, 0.0378, 0.031], [0, 0.03, 0.07]);
    screws(flange, [-1, 1].flatMap(s => [-0.013, 0.013].map(z => ({ p: [s * 0.031, 0.018, z], n: [s, 0, 0], r: 0.0024, d: 0.07 }))));
    // Fingers: an outer and an inner link of the same length keep each fingertip upright as they swing.
    [-1, 1].forEach(side => {
      const outer = new THREE.Group();
      const inner = new THREE.Group();
      const tip = new THREE.Group();
      outer.position.set(side * 0.027, 0.033, 0);
      inner.position.set(side * 0.0135, 0.04, 0);
      flange.group.add(outer, inner, tip);
      const bar = (w, l) => {
        const s = new THREE.Shape();
        s.absarc(0, 0, w, Math.PI, Math.PI * 2, false);
        s.absarc(0, l, w, 0, Math.PI, false);
        s.closePath();
        return s;
      };
      [-1, 1].forEach(z => {
        small(outer, plate(bar(0.0055, FINGER), 0.004, 0.0006), mats.alu).position.z = z * 0.0135;
        small(outer, disc(0.0036, 0.0024, 0.0004, 6).rotateX(z * Math.PI / 2), mats.steel).position.set(0, 0, z * 0.0155);
        small(outer, disc(0.0036, 0.0024, 0.0004, 6).rotateX(z * Math.PI / 2), mats.steel).position.set(0, FINGER, z * 0.0155);
      });
      small(inner, plate(bar(0.0045, FINGER), 0.012, 0.0006), mats.dark);
      const jaw = new THREE.Shape();
      // Drawn for the right finger; mirrored by hand for the left (no negative scale).
      const J = [[-0.006, -0.006], [0.018, -0.012], [0.02, 0.004], [0.0, 0.034], [-0.0095, 0.034], [-0.0095, 0.004]].map(([x, y]) => [side * x, y]);
      (side > 0 ? J : J.slice().reverse()).forEach(([x, y], i) => (i ? jaw.lineTo(x, y) : jaw.moveTo(x, y)));
      jaw.closePath();
      small(tip, plate(jaw, 0.022, 0.0012), mats.graphite);
      small(tip, block(0.0045, 0.03, 0.024, 0.0012), mats.rubber).position.set(side * -0.0112, 0.0195, 0);
      for (let k = 0; k < 5; k++) small(tip, block(0.001, 0.0016, 0.022, 0.0004), mats.dark).position.set(side * -0.0136, 0.009 + k * 0.0052, 0);
      fingers.push({ side, outer, inner, tip });
    });
  } else {
    part(flange, disc(0.026, 0.012), mats.dark, [0, 0.006, 0], [0, 0.02, 0]);
    part(flange, disc(0.0225, 0.055, 0.002), mats.black, [0, 0.018, 0], [0, 0.05, 0]);
    for (let k = 0; k < 6; k++) part(flange, ringOf(0.0246, 0.019, 0.0032, 0.0005), mats.dark, [0, 0.023 + k * 0.0074, 0], [0, 0.05, 0]);
    part(flange, turned([[0, 0.073], [0.0225, 0.073], [0.0225, 0.079], [0.015, 0.092], [0.013, 0.1], [0, 0.1]]), paint, [0, 0, 0], [0, 0.09, 0]);
    part(flange, ringOf(0.0232, 0.018, 0.0028), mats.cyan, [0, 0.0735, 0], [0, 0.075, 0]);
    screws(flange, ringOfScrews(4, 0.0215, [0, 0.012, 0], 'y', 0.002, 0).map(({ p }) => ({ p: [p[0] * 1.21, 0.012, p[2] * 1.21], n: [p[0] / 0.0215, 0, p[2] / 0.0215], r: 0.002, d: 0.06 })));
    // A camera beside it, to find the screws.
    part(flange, block(0.016, 0.03, 0.016, 0.002), mats.graphite, [0, 0.055, 0.032], [0, 0.02, 0.06]);
    part(flange, ringOf(0.0062, 0.0035, 0.002), mats.cyan, [0, 0.07, 0.032], [0, 0.03, 0.06]);
    spindle = new THREE.Group();
    flange.group.add(spindle);
    small(spindle, turned([[0, 0.1], [0.0085, 0.1], [0.0085, 0.114], [0.0062, 0.118], [0, 0.118]], 6), mats.steel);
    small(spindle, ringOf(0.0095, 0.007, 0.005, 0.0006, 24), mats.gold).position.y = 0.105;
    small(spindle, turned([[0, 0.118], [0.0026, 0.118], [0.0026, 0.158], [0.0022, 0.16], [0, 0.16]], 6), mats.chrome);
  }

  // --- Put together: one mesh per material and link; the separate parts only for the exploded view -----------
  links.forEach(l => {
    if (l.parts.length) {
      l.solid = baked(l.parts.map(({ geometry, material, p, r }) => ({ geometry, material, matrix: new THREE.Matrix4().compose(p, q3.setFromEuler(r), new THREE.Vector3(1, 1, 1)) })));
      l.group.add(l.solid);
    }
    if (!holo && l.screws.length) {
      l.set = screwSet(kit, l.screws);
      l.group.add(l.set.heads, l.set.shanks, l.set.washers);
    }
  });
  // A joint's insides strung out along its axis: `from` the joint out to `to` (metres along dir), home between a and b.
  const TURN = { x: [0, 0, -Math.PI / 2], '-x': [0, 0, Math.PI / 2], y: [0, 0, 0], '-y': [Math.PI, 0, 0] };
  const notes = [];
  const stack = (l, origin, axis, pieces, [a, b], [from, to], { home = {}, say = {} } = {}) => {
    const dir = new THREE.Vector3(axis.endsWith('x') ? 1 : 0, axis.endsWith('y') ? 1 : 0, 0).multiplyScalar(axis.startsWith('-') ? -1 : 1);
    const length = pieces.reduce((sum, { h }) => sum + h, 0);
    const gap = (to - from - length) / Math.max(1, pieces.length - 1);
    let s = from;
    const o = new THREE.Vector3(...origin);
    pieces.forEach(({ key, h, parts }) => {
      const at = home[key] ?? a + ((s - from) / Math.max(1e-6, to - from - h)) * Math.max(0, b - a - h);
      parts.forEach(([geometry, material]) =>
        l.inside.push({ geometry, material, p: o.clone().addScaledVector(dir, at), e: dir.clone().multiplyScalar(s - at), r: new THREE.Euler(...TURN[axis]) })
      );
      if (say[key]) notes.push({ l, at: o.clone().addScaledVector(dir, s + h / 2), text: say[key] });
      s += h + gap;
    });
  };
  const loose = (l, list, p, e, r = [0, 0, 0]) => list.forEach(([geometry, material]) => l.inside.push({ geometry, material, p: new THREE.Vector3(...p), e: new THREE.Vector3(...e), r: new THREE.Euler(...r) }));
  const insides = function* () {
    const SERVO = { front: ['Rolamento 6004', 'esferas de aço 100Cr6'], rotor: ['Rotor', '10 ímanes NdFeB'], stator: ['Estator', '12 bobinas de cobre'], housing: ['Carcaça', 'alumínio alhetado'], encoder: ['Encoder ótico', 'disco de vidro · 23 bits'], pcb: ['Placa do encoder', 'EtherCAT'] };
    // J1: the crossed-roller bearing the whole arm turns on; the turret's own servo.
    yield;
    loose(base, crossed(kit, 0.082, 0.05, 0.011, 40, 0.012), [0, 0.106, 0], [0, 0.086, 0]);
    stack(turret, [0, 0.0165, -0.1075], 'y', servo(kit, 0.0245, 0.062), [0, 0.09], [0.03, 0.4], { home: { flange: 0, housing: 0.012, light: 0.073, cap: 0.074 } });
    yield;
    // J2: the shoulder's motor on the right, its harmonic drive on the left.
    stack(turret, [0.07, SHOULDER_Y, 0], 'x', servo(kit, 0.04, 0.06), [0.006, 0.076], [0.075, 0.535], { home: { flange: 0, housing: 0.016, light: 0.072, cap: 0.075 }, say: SERVO });
    stack(turret, [-0.064, SHOULDER_Y, 0], '-x', harmonic(kit, 0.05), [0, 0.018], [0.112, 0.31], {
      say: { crossed: ['Rolos cruzados', 'rolamento de saída'], spline: ['Coroa rígida', '102 dentes'], flex: ['Copo flexível', '100 dentes'], wave: ['Gerador de onda', 'came elíptica'] }
    });
    yield;
    // The shoulder's and the elbow's own bearings, with their retaining rings.
    [-1, 1].forEach(side => {
      const r = [0, 0, (-side * Math.PI) / 2];
      loose(upper, bearing(kit, 0.042, 0.0242, 0.013, 13), [side * 0.034, 0, 0], [side * 0.045, 0, 0], r);
      loose(upper, circlip(kit, 0.0275, 0.0016), [side * 0.05, 0, 0], [side * 0.052, 0, 0], r);
      loose(fore, bearing(kit, 0.029, 0.0157, 0.01, 11), [side * 0.02, 0, 0], [side * 0.05, 0, 0], r);
      loose(fore, circlip(kit, 0.0185, 0.0014), [side * 0.034, 0, 0], [side * 0.05, 0, 0], r);
    });
    yield;
    // J3: the elbow's motor.
    stack(upper, [-0.043, pinionY, 0], '-x', servo(kit, 0.0235, 0.05), [0.004, 0.058], [0.115, 0.46], { home: { flange: 0, housing: 0.01, light: 0.052, cap: 0.053 } });
    yield;
    // The forearm's three ball screws, and J4: what turns the wrist round.
    for (let k = 0; k < GAPS; k++) {
      const at = Math.PI / 2 + (k / GAPS) * Math.PI * 2;
      const [x, z] = [Math.cos(at) * 0.036, -Math.sin(at) * 0.036];
      loose(fore, ballScrew(kit, 0.0029, 0.078), [x, 0.135, z], [x * 2, 0.022, z * 2], [0, at, 0]);
      loose(fore, bearing(kit, 0.0056, 0.0026, 0.0034, 8), [x, 0.137, z], [x * 2, 0.009, z * 2]);
    }
    stack(fore, [0, 0.222, 0], 'y', [...harmonic(kit, 0.031).filter(({ key }) => ['flex', 'wave', 'spline'].includes(key)).reverse()], [0, 0.004], [0.008, 0.07]);
    yield;
    // J5: a motor on either side of the wrist, and the bearings it hangs in.
    [-1, 1].forEach(side => {
      stack(fore, [side * 0.0365, L2 + 0.0, 0], side > 0 ? 'x' : '-x', servo(kit, 0.0195, 0.018), [0.001, 0.02], [0.085, 0.36], { home: { flange: 0, housing: 0.001, light: 0.0105, cap: 0.017 } });
      loose(wrist, bearing(kit, 0.0185, 0.0107, 0.008, 10), [side * 0.017, 0, 0], [side * 0.034, 0, 0], [0, 0, (-side * Math.PI) / 2]);
      loose(wrist, circlip(kit, 0.0125, 0.0012), [side * 0.027, 0, 0], [side * 0.036, 0, 0], [0, 0, (-side * Math.PI) / 2]);
    });
    yield;
    l5.forEach(add => add());
  };
  // (The motors on the wrist rise with the fork.)
  const l5 = [
    () => fore.inside.forEach(p => Math.abs(p.p.y - L2) < 1e-6 && (p.e.y += 0.08)),
    () => {
      if (tool === 'gripper') {
        // The worm and the two wheels that open and close the fingers.
        loose(flange, worm(kit, 0.0055, 0.034), [0, 0.006, 0], [0, -0.052, 0]);
        [-1, 1].forEach(side => loose(flange, wheel(kit, 22, 0.0115, 0.006, 0.0032), [side * 0.0165, 0.02, 0.003], [side * 0.004, -0.044, 0], [Math.PI / 2, 0, 0]));
        loose(flange, bearing(kit, 0.0105, 0.003, 0.005, 8), [0, 0.006, 0], [0, -0.062, 0]);
      } else stack(flange, [0, 0.008, 0], 'y', planetary(kit, 0.0225), [0, 0.03], [-0.113, -0.012]);
    }
  ];
  // Everything that leaves the same way in the same material is one mesh.
  const separating = (function* () {
    // (A phone's come apart into what they are made of outside, and no further.)
    if (!isLow) yield* insides();
    for (const l of links) {
      yield;
      const apart = new THREE.Group();
      const sets = new Map();
      [...l.parts.filter(p => !p.whole), ...l.inside].forEach(({ geometry, material, p, e, r }) => {
        const key = `${material.uuid}|${e.toArray().map(v => v.toFixed(4))}`;
        if (!sets.has(key)) sets.set(key, { e, items: [] });
        sets.get(key).items.push({ geometry, material, matrix: new THREE.Matrix4().compose(p, q3.setFromEuler(r), new THREE.Vector3(1, 1, 1)) });
      });
      l.away = [...sets.values()].map(({ e, items }) => {
        const group = baked(items);
        apart.add(group);
        return { group, e };
      });
      apart.visible = false;
      l.group.add(apart);
      l.loose = apart;
    }
    notes.forEach(({ l, at, text }, i) => {
      const material = new THREE.MeshBasicMaterial({ map: labelTexture(...text), transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
      const holder = new THREE.Group();
      holder.position.copy(at);
      const low = 0.066 + (i % 3) * 0.031;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.112, 0.028), material);
      mesh.position.set(0.05, -low, 0.02);
      const line = new THREE.Mesh(new THREE.BoxGeometry(0.0008, low - 0.03, 0.0008), material.clone());
      line.material.map = null;
      line.position.set(-0.005, -(low + 0.03) / 2, 0.02);
      holder.add(mesh, line);
      // (Made while the arm is whole: not to be seen before it comes apart.)
      holder.visible = false;
      [mesh, line].forEach(m => (m.raycast = () => {}));
      l.group.add(holder);
      labels.push({ holder, material, line: line.material });
    });
    // (What they were made of: a hundred megabytes nobody asks for again.)
    if (!isHigh) links.forEach(l => (l.parts.length = l.inside.length = 0));
  })();

  // --- Hydraulic rams beside the upper arm: cylinder on the turret, rod on the arm's lug ----------------------
  const springs = [-1, 1].map(side => {
    const body = new THREE.Group();
    const rod = new THREE.Group();
    turret.group.add(body, rod);
    const x = side * 0.0505;
    body.position.x = rod.position.x = x;
    small(body, axle(0.0075, 0.014, 0.001, 24), mats.steel);
    small(body, disc(0.0125, 0.118, 0.0015, 28).translate(0, 0.008, 0), mats.titan);
    small(body, ringOf(0.0134, 0.008, 0.007, 0.001, 28).translate(0, 0.014, 0), mats.dark);
    small(body, ringOf(0.0134, 0.008, 0.007, 0.001, 28).translate(0, 0.104, 0), mats.dark);
    small(body, tube([[0, 0.02, -0.013], [0, 0.03, -0.021], [0, 0.09, -0.021], [0, 0.105, -0.013]], 0.0022, 24, 8), mats.chrome);
    small(body, ringOf(0.0136, 0.005, 0.01, 0.0012, 28).translate(0, 0.121, 0), mats.gold);
    small(rod, axle(0.0075, 0.014, 0.001, 24), mats.steel);
    small(rod, disc(0.0062, 0.135, 0.0005, 24).translate(0, -0.141, 0), mats.chrome);
    // (The piston, its seals and its nut: seen only when it is drawn out.)
    small(rod, disc(0.0104, 0.013, 0.0008, 28).translate(0, -0.148, 0), mats.alu);
    [-0.1455, -0.1405].forEach(y => small(rod, new THREE.TorusGeometry(0.0102, 0.0009, 8, 32).rotateX(Math.PI / 2).translate(0, y, 0), mats.rubber));
    small(rod, disc(0.0064, 0.005, 0.0005, 6).translate(0, -0.1532, 0), mats.steel);
    return { body, rod };
  });

  // --- Corrugated hoses, two of them: rings strung along a curve that follows the joints ----------------------
  const RINGS = 34;
  const hoses = [];
  if (!holo) {
    const ringGeometry = turned([[0.0066, -0.0052], [0.0094, -0.0022], [0.0094, 0.0022], [0.0066, 0.0052]], 16);
    [0, 1].forEach(() => {
      const mesh = new THREE.InstancedMesh(ringGeometry, mats.rubber, RINGS);
      mesh.frustumCulled = false;
      mesh.castShadow = true;
      mesh.raycast = () => {};
      turret.group.add(mesh);
      hoses.push(mesh);
    });
  }

  // --- What each part is, for the exploded view ----------------------------------------------------------------
  const labels = [];
  if (!holo) {
    [
      [base, 0.05, 1, 'J1 · Rolamento da base', 'coroa 76 dentes · 8× M8'],
      [turret, -0.02, -1, 'Servo da torre', '400 W · pinhão 10 dentes'],
      [turret, SHOULDER_Y + 0.075, 1, 'J2 · Motor do ombro', '750 W · redutor harmónico 100:1'],
      [upper, 0.17, -1, 'Braço superior', 'placas fresadas 7075-T6 · 16× M5'],
      [upper, pinionY, 1, 'J3 · Engrenagem do cotovelo', 'relação 40:12'],
      [fore, 0.14, -1, 'Antebraço', 'blindagem 7075 · 3 atuadores'],
      [fore, L2 + 0.11, 1, 'J5 · Pulso', '2 servos de 100 W'],
      [flange, 0.04, -1, tool === 'gripper' ? 'Garra paralela' : 'Aparafusadora', tool === 'gripper' ? '0–100 mm · câmara 4K' : '1200 rpm · hexagonal 4 mm']
    ].forEach(([l, y, side, title, detail]) => {
      const holder = new THREE.Group();
      holder.position.y = y;
      const material = new THREE.MeshBasicMaterial({ map: labelTexture(title, detail), transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.065), material);
      mesh.position.set(side * 0.43, 0.03, 0);
      const line = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.0012, 0.0012), material.clone());
      line.material.map = null;
      line.position.set(side * 0.235, 0.0015, 0);
      holder.add(mesh, line);
      holder.visible = false;
      [mesh, line].forEach(m => (m.raycast = () => {}));
      l.group.add(holder);
      labels.push({ holder, material, line: line.material });
    });
  }

  // --- Moving it --------------------------------------------------------------------------------------------------
  const joints = { yaw: 0, a: 0, b: 0, c: 0, roll: 0, grip: 0.03, spin: 0 };
  let apart = -1;
  const A = new THREE.Vector3();
  const B = new THREE.Vector3();
  const C = new THREE.Vector3();
  const D = new THREE.Vector3();
  const P = new THREE.Vector3();
  const T = new THREE.Vector3();
  const Y = new THREE.Vector3(0, 1, 0);
  const one = new THREE.Vector3();
  const matrix = new THREE.Matrix4();
  // A point of the upper arm / forearm (x, y, z in its own frame) in the turret's.
  const onUpper = (out, x, y, z) => {
    const c = Math.cos(joints.a);
    const s = Math.sin(joints.a);
    return out.set(x, upper.group.position.y + y * c - z * s, y * s + z * c);
  };
  const onFore = (out, x, y, z) => {
    onUpper(out, x, fore.group.position.y, 0);
    const c = Math.cos(joints.a + joints.b);
    const s = Math.sin(joints.a + joints.b);
    out.y += y * c - z * s;
    out.z += y * s + z * c;
    return out;
  };
  const string = (mesh, a, b, c, d, size) => {
    for (let i = 0; i < RINGS; i++) {
      const t = i / (RINGS - 1);
      const u = 1 - t;
      P.set(0, 0, 0).addScaledVector(a, u * u * u).addScaledVector(b, 3 * u * u * t).addScaledVector(c, 3 * u * t * t).addScaledVector(d, t * t * t);
      T.set(0, 0, 0).addScaledVector(a, -u * u).addScaledVector(b, u * u - 2 * u * t).addScaledVector(c, 2 * u * t - t * t).addScaledVector(d, t * t);
      const stretch = (T.length() * 3) / (RINGS - 1) / 0.0092;
      q3.setFromUnitVectors(Y, T.normalize());
      matrix.compose(P, q3, one.set(size, size * Math.max(0.6, stretch), size));
      mesh.setMatrixAt(i, matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
  /** Pose it: { yaw, a, b, c, roll } joint angles, grip (half the gap between the fingers), spin (the bit's turn). */
  const pose = next => {
    Object.assign(joints, next);
    const { yaw, a, b, c, roll, grip, spin } = joints;
    turret.group.rotation.y = yaw;
    pinion1.rotation.y = (yaw * RING_R) / PINION_R;
    upper.group.rotation.x = a;
    fore.group.rotation.x = b;
    pinion2.rotation.x = (-b * ELBOW_GEAR_R) / ELBOW_PINION_R;
    wrist.group.rotation.x = c;
    flange.group.rotation.y = roll;
    fingers.forEach(({ side, outer, inner, tip }) => {
      const angle = Math.asin(Math.min(0.95, Math.max(-0.3, (grip - LINK_REST + 0.0005) / FINGER)));
      outer.rotation.z = inner.rotation.z = -side * angle;
      tip.position.set(side * (0.027 + Math.sin(angle) * FINGER), 0.033 + Math.cos(angle) * FINGER, 0);
    });
    if (spindle) spindle.rotation.y = spin;
    springs.forEach(({ body, rod }, i) => {
      const x = (i ? 1 : -1) * 0.05;
      body.position.set(x, 0.034, -0.048);
      onUpper(A, x, 0.172, -0.045);
      rod.position.copy(A);
      const angle = Math.atan2(A.z - body.position.z, A.y - body.position.y);
      body.rotation.x = rod.rotation.x = angle;
    });
    if (hoses.length) {
      const size = Math.max(0.001, 1 - Math.max(0, apart) * 9);
      hoses.forEach(h => (h.visible = size > 0.01));
      A.set(-0.03, 0.03, -0.07);
      B.set(-0.05, 0.1, -0.17);
      onUpper(C, -0.03, 0.02, -0.13);
      onUpper(D, -0.022, 0.135, -0.04);
      string(hoses[0], A, B, C, D, size);
      onUpper(A, -0.022, 0.25, -0.036);
      onUpper(B, -0.03, 0.38, -0.115);
      onFore(C, -0.025, -0.02, -0.115);
      onFore(D, -0.014, 0.115, -0.042);
      string(hoses[1], A, B, C, D, size * 0.92);
    }
  };
  /** Take it apart (k: 0 whole … 1 every part out): the screws first, then the parts, then the joints. */
  const explode = k => {
    if (Math.abs(k - apart) < 1e-5) return;
    const was = apart;
    apart = k;
    if (k > 0) while (!separating.next().done);
    const out = smooth(0, 0.45, k);
    const off = smooth(0.28, 1, k);
    links.forEach(l => {
      l.set?.out(out);
      l.group.position.y = l.y + l.shift * off;
      if (!l.loose) return;
      l.solid.visible = k <= 0;
      l.loose.visible = k > 0;
      if (k > 0 || was > 0) l.away.forEach(({ group, e }) => group.position.copy(e).multiplyScalar(off));
    });
    const seen = smooth(0.7, 1, k);
    labels.forEach(({ holder, material, line }) => {
      holder.visible = seen > 0;
      material.color.setScalar(seen);
      line.color.setRGB(0.18 * seen, 0.56 * seen, 0.7 * seen);
    });
  };
  /** From the wrist's axis to the tool's tip, for this opening of the fingers. */
  const reach = (grip = joints.grip) => {
    if (tool !== 'gripper') return WRIST_Y + 0.16;
    const angle = Math.asin(Math.min(0.95, Math.max(-0.3, (grip - LINK_REST + 0.0005) / FINGER)));
    return WRIST_Y + 0.033 + Math.cos(angle) * FINGER + 0.026;
  };
  /**
   * Joint angles for the tool's tip at (x, y, z) from the base's foot, pointing `tilt` away from
   * straight up in the arm's plane (π: straight down), the fingers across `heading`.
   */
  const solve = (x, y, z, tilt = Math.PI, heading = 0, grip = joints.grip) => {
    const length = reach(grip);
    const yaw = Math.atan2(x, z);
    const r = Math.hypot(x, z) - Math.sin(tilt) * length;
    const h = y - Math.cos(tilt) * length - SHOULDER_H;
    const d = Math.min(L1 + L2 - 0.004, Math.max(0.16, Math.hypot(r, h)));
    const inner = Math.acos(Math.min(1, Math.max(-1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d))));
    const a = Math.atan2(r, h) - inner;
    const b = Math.PI - Math.acos(Math.min(1, Math.max(-1, (L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2))));
    return { yaw, a, b, c: tilt - a - b, roll: yaw - heading, grip };
  };
  /** Where the tip is now, from the base's foot. */
  const tipAt = out => {
    const { yaw, a, b, c } = joints;
    const length = reach();
    const r = Math.sin(a) * L1 + Math.sin(a + b) * L2 + Math.sin(a + b + c) * length;
    const y = SHOULDER_H + Math.cos(a) * L1 + Math.cos(a + b) * L2 + Math.cos(a + b + c) * length;
    return out.set(Math.sin(yaw) * r, y, Math.cos(yaw) * r);
  };
  explode(0);
  pose(solve(0, 0.35, 0.38));

  return {
    root,
    joints,
    // From the base to the tool, each hanging from the one before.
    chain: [root, ...links.slice(1).map(l => l.group)],
    hoses,
    // Its insides made ready beforehand, a little at a time: true once there is no more to do.
    prepare: () => separating.next().done,
    pose,
    solve,
    explode,
    tipAt,
    dispose() {
      root.traverse(o => o.geometry && o.geometry !== kit.screwHead && o.geometry !== kit.screwShank && o.geometry !== kit.washer && o.geometry.dispose());
      links.forEach(l => l.parts.forEach(p => p.geometry.dispose()));
      labels.forEach(({ material, line }) => {
        material.map.dispose();
        material.dispose();
        line.dispose();
      });
    }
  };
}
