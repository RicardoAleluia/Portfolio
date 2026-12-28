import * as THREE from 'three';
import { isHigh } from '../lib/tier';
import { buildArm } from './arm';
import { axle, bakeGroup, block, canvasTexture, disc, glowParams, plate, ringOf, ringOfScrews, screwSet, tube, turned } from './kit';
import { buildKey } from './keys';
import { buildPlatform, curvedSheet, inLight, PLATFORM } from './platform';

// The robot cell, in metres: a fabrication platform with two arms that build an energy cell together, over and
// over. The left one (gripper) brings the housing, the core and the lid; the right one (screwdriver)
// takes four screws from the feeder and drives them home; the finished cell lights up, goes to the
// way out and sinks away, and new parts come up. Buttons on the bench: work, follow the
// visitor, come apart, and the switch. Origin on the floor, against the wall; +z out into the room.
export const BENCH = PLATFORM;

const TRAY = 0.026; // how high the parts float over their stations
const FIXTURE = 0.02;
const BASE = { x: 0.64, z: -0.1 };
// (The parts wait in a row, centred before the left arm, the screws before the right one; the finished cell leaves from the middle, at the back.)
const AT = { fixture: [0, 0.07], housing: [-BASE.x - 0.16, 0.2], core: [-BASE.x, 0.2], lid: [-BASE.x + 0.16, 0.2], feeder: [BASE.x, 0.2], exit: [0, -0.17] };
const HOLES = [0, 1, 2, 3].map(i => {
  const a = Math.PI / 4 + (i * Math.PI) / 2;
  return [Math.cos(a) * 0.035, Math.sin(a) * 0.035];
});
const LID_TOP = 0.062;
const OPEN = 0.055;
const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export function buildWorkcell(kit) {
  const { mats, std, basic, tex } = kit;
  const root = new THREE.Group();
  const { still, screws: screwList, Z, H, hazes } = buildPlatform(kit, { at: AT, bases: [[-BASE.x, BASE.z], [BASE.x, BASE.z]] });
  root.add(still);
  const put = (geometry, material, x = 0, y = 0, z = 0, parent = still) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  // --- The live display: a curved sheet of light over the back edge ---------------------------------------------
  const display = document.createElement('canvas');
  display.width = 1536;
  display.height = 384;
  const displayMap = tex(new THREE.CanvasTexture(display));
  displayMap.colorSpace = THREE.SRGBColorSpace;
  displayMap.anisotropy = 4;
  // It hangs between two rods that rise from the bench beside the ribs and bend out with them. Switched off, it rides
  // up them and lies down over the lamps, out of the way.
  const panel = new THREE.Group();
  root.add(panel);
  const screen = put(curvedSheet(2, 0.5, 3.2), basic({ ...glowParams, map: displayMap, side: THREE.DoubleSide }), 0, 0, 0.005, panel);
  put(curvedSheet(2.03, 0.53, 3.2), std({ color: '#06121a', metalness: 0, roughness: 0.05, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }), 0, 0, 0, panel).renderOrder = -1;
  const RUNNER = [1.06, 0.02]; // where its runners are, from its middle: aside, forward
  {
    const frame = new THREE.Group();
    panel.add(frame);
    const bow = x => 3.2 - Math.sqrt(3.2 ** 2 - x ** 2);
    [-0.268, 0.268].forEach(y => put(tube([-1, -0.5, 0, 0.5, 1].map(k => [k * 1.02, y, bow(k * 1.02)]), 0.005, 40, 10), mats.alu, 0, 0, 0, frame));
    [-1, 1].forEach(s => {
      const edge = bow(1.02);
      put(block(0.012, 0.548, 0.016, 0.003), mats.titan, s * 1.02, 0, edge, frame);
      put(tube([[s * 1.022, 0, edge], [s * 1.045, 0, 0.085], [s * RUNNER[0], 0, RUNNER[1]]], 0.0075, 16, 12), mats.titan, 0, 0, 0, frame);
      // The runner: a split block round the rod, on a pin, with a clamp screw.
      put(block(0.034, 0.06, 0.034, 0.005), mats.dark, s * RUNNER[0], 0, RUNNER[1], frame);
      [-0.024, 0.024].forEach(y => put(ringOf(0.0165, 0.0095, 0.012, 0.002, 28), mats.gold, s * RUNNER[0], y + (y > 0 ? 0.004 : -0.016), RUNNER[1], frame));
      put(axle(0.006, 0.042, 0.001, 20), mats.steel, s * RUNNER[0], 0, RUNNER[1], frame);
    });
    bakeGroup(frame);
  }
  // Its way: [forward, up, turned over (radians)] of its middle; it clears the wall, the ceiling and the lamps.
  const way = (() => {
    const curve = new THREE.CatmullRomCurve3(
      [[0.08, H + 0.6, 0], [0.08, 2, 0], [0.08, 2.5, 0], [0.08, 2.82, 0], [0.087, 2.95, 0.12], [0.115, 3.03, 0.35], [0.19, 3.095, 0.77], [0.28, 3.17, 1.26], [0.36, 3.235, Math.PI / 2]].map(p => new THREE.Vector3(...p)),
      false,
      'centripetal'
    );
    const points = curve.getSpacedPoints(160);
    return t => {
      const at = Math.min(159.999, Math.max(0, t * 160));
      return points[Math.floor(at)].clone().lerp(points[Math.floor(at) + 1], at % 1);
    };
  })();
  const hang = t => {
    const { x: z, y, z: over } = way(t);
    panel.position.set(0, y, z);
    panel.rotation.x = over;
  };
  hang(0);
  // The rods, where the runners pass; feet on the bench, stays to the ribs, a stop at the end.
  [-1, 1].forEach(s => {
    const x = s * RUNNER[0];
    const rod = [...Array(41).keys()].map(k => {
      const { x: z, y, z: over } = way(k / 40);
      return [x, y - RUNNER[1] * Math.sin(over), z + RUNNER[1] * Math.cos(over)];
    });
    put(tube([[x, H - 0.02, rod[0][2]], [x, H + 0.3, rod[0][2]], ...rod], 0.009, 160, 16), mats.chrome);
    put(turned([[0, 0], [0.022, 0], [0.024, 0.004], [0.022, 0.012], [0.013, 0.02], [0.013, 0.034], [0, 0.034]], 32), mats.dark, x, H - 0.004, rod[0][2]);
    [1.0, 1.95, 2.6].forEach(y => put(block(0.05, 0.026, 0.026, 0.004), mats.dark, s * 1.077, y, 0.09));
    const end = rod[40];
    put(new THREE.SphereGeometry(0.014, 20, 14), mats.dark, ...end);
  });

  // --- On the glass: the fixture, the floating stations, the screw feeder --------------------------------------------
  const top = new THREE.Group();
  top.position.set(0, H, Z);
  root.add(top);
  const fixed = new THREE.Group();
  top.add(fixed);
  const set = (geometry, material, x, y, z) => put(geometry, material, x, y, z, fixed);
  const topScrews = [];
  const [cx, cz] = AT.fixture;
  set(turned([[0, 0], [0.09, 0], [0.092, 0.003], [0.088, 0.009], [0.07, 0.013], [0, 0.013]], 72), mats.shell, cx, 0, cz);
  set(disc(0.052, FIXTURE, 0.0015), mats.dark, cx, 0, cz);
  set(ringOf(0.0585, 0.053, 0.0145, 0.0008), mats.cyan, cx, 0, cz);
  topScrews.push(...ringOfScrews(6, 0.077, [cx, 0.0105, cz], 'y', 0.004));
  // Three jaws that centre the part.
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + 0.52;
    const jaw = set(block(0.03, 0.016, 0.014, 0.002), mats.titan, cx + Math.cos(a) * 0.0635, 0.021, cz + Math.sin(a) * 0.0635);
    jaw.rotation.y = -a;
  }
  // The stations: a ring of coils and a shaft of light that holds the part up.
  const beamMap = tex(
    canvasTexture(4, 64, (g, w, h) => {
      const s = g.createLinearGradient(0, h, 0, 0);
      s.addColorStop(0, 'rgb(150,150,150)');
      s.addColorStop(0.4, 'rgb(45,45,45)');
      s.addColorStop(1, 'rgb(0,0,0)');
      g.fillStyle = s;
      g.fillRect(0, 0, w, h);
    })
  );
  const beams = {};
  ['housing', 'core', 'lid', 'exit'].forEach(id => {
    const [x, z] = AT[id];
    set(ringOf(0.06, 0.047, 0.007, 0.002, 64), mats.shell, x, 0, z);
    set(disc(0.047, 0.003, 0.0003), mats.black, x, 0, z);
    set(ringOf(0.045, 0.0425, 0.0042, 0.0004, 64), id === 'exit' ? mats.orange : mats.cyan, x, 0, z);
    set(ringOf(0.022, 0.0205, 0.0042, 0.0004, 48), id === 'exit' ? mats.orange : mats.cyan, x, 0, z);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      set(disc(0.0062, 0.0062, 0.001, 20), mats.copper, x + Math.cos(a) * 0.032, 0, z + Math.sin(a) * 0.032);
    }
    const material = basic({ ...glowParams, map: beamMap, color: id === 'exit' ? '#ff9a3c' : '#6fdcff', side: THREE.DoubleSide });
    put(new THREE.CylinderGeometry(0.041, 0.044, 0.11, 48, 1, true).translate(0, 0.059, 0), material, x, 0, z, top);
    beams[id] = { material, colour: material.color.clone() };
  });
  // The feeder: a magnetic cartridge.
  const [fx, fz] = AT.feeder;
  set(block(0.112, 0.022, 0.086, 0.004), mats.shell, fx, 0.011, fz);
  set(block(0.098, 0.028, 0.072, 0.003), mats.black, fx, 0.016, fz);
  set(block(0.114, 0.003, 0.088, 0.001), mats.cyan, fx, 0.0055, fz);
  set(block(0.06, 0.03, 0.034, 0.004), mats.titan, fx, 0.015, fz + 0.065);
  for (let k = 0; k < 4; k++) set(block(0.005, 0.0012, 0.022, 0.0004), mats.orange, fx - 0.018 + k * 0.012, 0.0304, fz + 0.065);

  // Left: finished cells kept in glass. Right: the cell taken apart in light.
  const RACK = [-0.24, -0.1, 0.04].map(z => [-1.06, z]);
  const stored = RACK.map(([x, z]) => {
    set(turned([[0, 0], [0.052, 0], [0.054, 0.004], [0.05, 0.018], [0.042, 0.022], [0, 0.022]], 48), mats.shell, x, 0, z);
    set(ringOf(0.0525, 0.049, 0.004, 0.0005), mats.cyan, x, 0.0195, z);
    set(turned([[0, 0.15], [0.042, 0.15], [0.05, 0.156], [0.05, 0.168], [0.03, 0.178], [0, 0.178]], 48), mats.dark, x, 0, z);
    set(ringOf(0.041, 0.0385, 0.13, 0.0005), mats.glass, x, 0.021, z);
    set(turned([[0.02, 0.05], [0.03, 0.052], [0.03, 0.066], [0.02, 0.068]], 40), mats.titan, x, 0, z);
    set(turned([[0.02, 0.104], [0.03, 0.106], [0.03, 0.12], [0.02, 0.122]], 40), mats.titan, x, 0, z);
    for (let k = 0; k < 4; k++) set(disc(0.002, 0.13, 0.0002, 10), mats.gold, x + Math.cos(k * 1.571 + 0.4) * 0.027, 0.021, z + Math.sin(k * 1.571 + 0.4) * 0.027);
    const glow = basic({ color: '#1d4a5a', toneMapped: false });
    put(disc(0.0165, 0.076, 0.004, 32), glow, x, 0.049, z, top);
    return glow;
  });
  const model = new THREE.Group();
  model.position.set(1.0, 0.09, -0.02);
  top.add(model);
  set(turned([[0, 0], [0.095, 0], [0.098, 0.004], [0.09, 0.016], [0.066, 0.02], [0.062, 0.012], [0, 0.012]], 72), mats.shell, 1.0, 0, -0.02);
  set(ringOf(0.06, 0.055, 0.0145, 0.0006), mats.cyan, 1.0, 0, -0.02);
  set(disc(0.022, 0.016, 0.002), mats.white, 1.0, 0, -0.02);
  const cone = put(new THREE.CylinderGeometry(0.12, 0.05, 0.34, 48, 1, true).translate(0, 0.185, 0), basic({ ...glowParams, map: beamMap, color: '#2f6f88', side: THREE.DoubleSide }), 1.0, 0, -0.02, top);
  const layers = [
    [turned([[0.036, 0.008], [0, 0.008], [0, 0], [0.045, 0], [0.045, 0.012], [0.0425, 0.014], [0.0425, 0.036], [0.045, 0.038], [0.045, 0.05], [0.036, 0.05], [0.036, 0.008]], 28), '#7fe3ff', 0],
    [turned([[0, 0], [0.0335, 0], [0.0335, 0.005], [0.024, 0.005], [0.024, 0.031], [0.0335, 0.031], [0.0335, 0.036], [0.0125, 0.036], [0.0125, 0.058], [0, 0.058]], 24), '#ffc06a', 0.062],
    [ringOf(0.045, 0.0142, 0.012, 0.0012, 28), '#7fe3ff', 0.132]
  ].map(([geometry, colour, y]) => {
    const part = inLight(geometry, colour, kit);
    part.userData.y = y;
    model.add(part);
    return part;
  });
  model.scale.setScalar(1.35);

  // What turns round the fixture, and the ring that scans the finished cell.
  const dial = put(
    new THREE.PlaneGeometry(0.34, 0.34).rotateX(-Math.PI / 2),
    basic({
      ...glowParams,
      map: tex(
        canvasTexture(512, 512, (g, w) => {
          g.fillStyle = '#000';
          g.fillRect(0, 0, w, w);
          g.translate(w / 2, w / 2);
          g.strokeStyle = '#7fe3ff';
          for (let k = 0; k < 72; k++) {
            g.rotate((Math.PI * 2) / 72);
            g.lineWidth = k % 6 ? 1.5 : 4;
            g.beginPath();
            g.moveTo(k % 6 ? 226 : 216, 0);
            g.lineTo(238, 0);
            g.stroke();
          }
          g.lineWidth = 7;
          [0, 2.1, 4.2].forEach(a => {
            g.beginPath();
            g.arc(0, 0, 200, a, a + 1.2);
            g.stroke();
          });
        })
      )
    }),
    cx,
    0.0015,
    cz,
    top
  );
  const scanner = new THREE.Group();
  scanner.position.set(cx, 0, cz);
  put(ringOf(0.082, 0.0795, 0.0016, 0.0003, 72), basic({ ...glowParams, color: '#b8f4ff' }), 0, 0, 0, scanner);
  put(new THREE.RingGeometry(0.046, 0.08, 72).rotateX(-Math.PI / 2), basic({ ...glowParams, color: '#1c5468', side: THREE.DoubleSide }), 0, 0.0008, 0, scanner);
  scanner.visible = false;
  top.add(scanner);
  bakeGroup(still);
  bakeGroup(fixed);
  const benchScrews = screwSet(kit, [...screwList, ...topScrews.map(s => ({ ...s, p: [s.p[0], s.p[1] + H, s.p[2] + Z] }))]);
  root.add(benchScrews.heads);

  // --- The buttons ------------------------------------------------------------------------------------------------------
  const MODES = [
    ['trabalhar', 'MONTAR', '#5cf0b0'],
    ['seguir', 'SEGUIR-ME', '#6fdcff'],
    ['desmontar', 'DESMONTAR', '#ffb45c'],
    ['desligar', 'DESLIGAR', '#ff7d6b']
  ];
  // Four pads in the glass, each with its sign standing over it in light.
  const SIGNS = {
    trabalhar: g => {
      g.beginPath();
      for (let k = 0; k <= 6; k++) g[k ? 'lineTo' : 'moveTo'](Math.cos((k * Math.PI) / 3) * 34, Math.sin((k * Math.PI) / 3) * 34);
      g.moveTo(14, 0);
      g.arc(0, 0, 14, 0, Math.PI * 2);
      g.stroke();
    },
    seguir: g => {
      g.beginPath();
      g.arc(0, 0, 11, 0, Math.PI * 2);
      [0, 1, 2, 3].forEach(k => {
        const a = (k * Math.PI) / 2;
        g.moveTo(Math.cos(a + 0.35) * 32, Math.sin(a + 0.35) * 32);
        g.arc(0, 0, 32, a + 0.35, a + 1.22);
        g.moveTo(Math.cos(a) * 24, Math.sin(a) * 24);
        g.lineTo(Math.cos(a) * 40, Math.sin(a) * 40);
      });
      g.stroke();
    },
    desmontar: g => {
      [-26, 0, 26].forEach(y => {
        g.beginPath();
        g.ellipse(0, y, 34, 11, 0, 0, Math.PI * 2);
        g.stroke();
      });
    },
    desligar: g => {
      g.beginPath();
      g.arc(0, 4, 29, -Math.PI / 2 + 0.62, Math.PI * 1.5 - 0.62);
      g.moveTo(0, -36);
      g.lineTo(0, -2);
      g.stroke();
    }
  };
  const desk = new THREE.Group();
  desk.position.set(0, 0, 0.332);
  top.add(desk);
  const buttons = {};
  MODES.forEach(([id, label, colour], i) => {
    buttons[id] = buildKey(kit, desk, { label, colour, sign: SIGNS[id] });
    buttons[id].group.position.x = (i - 1.5) * 0.115;
  });

  // --- What they build --------------------------------------------------------------------------------------------------------
  const energy = basic({ color: '#1d4a5a', toneMapped: false });
  const pieces = new THREE.Group();
  top.add(pieces);
  const piece = () => {
    const g = new THREE.Group();
    pieces.add(g);
    return g;
  };
  const housing = piece();
  put(turned([[0, 0], [0.043, 0], [0.045, 0.002], [0.045, 0.012], [0.0425, 0.014], [0.0425, 0.036], [0.045, 0.038], [0.045, 0.049], [0.0442, 0.05], [0.036, 0.05], [0.036, 0.008], [0, 0.008]], 64), mats.alu, 0, 0, 0, housing);
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    put(block(0.004, 0.018, 0.004, 0.001), mats.dark, Math.cos(a) * 0.0428, 0.025, Math.sin(a) * 0.0428, housing).rotation.y = -a;
  }
  const core = piece();
  put(disc(0.0335, 0.005, 0.001), mats.copper, 0, 0, 0, core);
  put(disc(0.0335, 0.005, 0.001), mats.copper, 0, 0.031, 0, core);
  put(disc(0.024, 0.026, 0.001), energy, 0, 0.005, 0, core);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    put(disc(0.0028, 0.027, 0.0003, 12), mats.gold, Math.cos(a) * 0.029, 0.0045, Math.sin(a) * 0.029, core);
  }
  put(turned([[0, 0.036], [0.0125, 0.036], [0.0125, 0.055], [0.011, 0.058], [0, 0.058]], 32), mats.steel, 0, 0, 0, core);
  put(disc(0.0085, 0.0012, 0.0003, 32), energy, 0, 0.0575, 0, core);
  const lid = piece();
  {
    const s = new THREE.Shape();
    s.absarc(0, 0, 0.045, 0, Math.PI * 2, false);
    [[0, 0, 0.0142], ...HOLES.map(([x, z]) => [x, -z, 0.0032])].forEach(([x, y, r]) => {
      const h = new THREE.Path();
      h.absarc(x, y, r, 0, Math.PI * 2, true);
      s.holes.push(h);
    });
    put(plate(s, 0.012, 0.0012, 48).rotateX(-Math.PI / 2).translate(0, 0.006, 0), mats.titan, 0, 0, 0, lid);
    put(ringOf(0.0245, 0.0215, 0.0006, 0.0002), energy, 0, 0.0121, 0, lid);
  }
  const bolts = HOLES.map(() => {
    const g = piece();
    put(kit.screwHead.clone(), mats.screw, 0, 0, 0, g);
    put(kit.screwShank.clone(), mats.steel, 0, 0, 0, g);
    g.scale.setScalar(0.0046);
    return g;
  });
  [housing, core].forEach(g => bakeGroup(g));
  pieces.traverse(o => o.isMesh && (o.castShadow = !o.material.isMeshBasicMaterial));
  const boltHome = i => [fx - 0.02 + (i % 2) * 0.04, 0.03, fz - 0.018 + Math.floor(i / 2) * 0.036];
  const parts = [housing, core, lid, ...bolts];
  const reset = rise => {
    const y = TRAY - (1 - rise) * 0.13;
    housing.position.set(AT.housing[0], y, AT.housing[1]);
    core.position.set(AT.core[0], y, AT.core[1]);
    lid.position.set(AT.lid[0], y, AT.lid[1]);
    bolts.forEach((b, i) => {
      const [x, by, z] = boltHome(i);
      b.position.set(x, by - (1 - rise) * 0.05, z);
    });
  };

  // --- The arms --------------------------------------------------------------------------------------------------------------------
  const make = (tool, x) => {
    const arm = buildArm(kit, { tool });
    arm.root.position.set(x, 0, BASE.z);
    top.add(arm.root);
    const home = { x: x * 0.8, y: 0.36, z: 0.2, grip: 0.03, tilt: Math.PI };
    return { arm, x, home, at: { ...home }, from: { ...home }, spin: 0, hold: null, joints: null, blend: 1, pace: 1.3, side: Math.sign(x), apart: 0 };
  };
  const left = make('gripper', -BASE.x);
  const right = make('driver', BASE.x);
  const both = [left, right];
  const jointsFor = (who, at) => who.arm.solve(at.x - who.x, at.y, at.z - BASE.z, at.tilt, 0, at.grip);

  // --- The work, step by step ----------------------------------------------------------------------------------------------------------
  const HIGH = 0.2;
  const steps = [];
  let note = '';
  const step = (who, to, seconds, extra = {}) => steps.push({ who, to, seconds, note, ...extra });
  // Down on a piece, close, and up with it; `grab`: the tip's height above the piece's foot.
  const fetch = (piece, [x, z], y, grab, grip) => {
    step(left, { x, y: HIGH, z, grip: OPEN }, 0.95);
    step(left, { x, y: y + grab, z }, 0.6);
    step(left, { grip }, 0.3, { end: () => (left.hold = { pieces: [piece].flat(), y: grab }) });
    step(left, { x, y: HIGH, z }, 0.5);
  };
  const place = ([x, z], y, grab) => {
    step(left, { x, y: HIGH, z }, 0.85);
    step(left, { x, y: y + grab, z }, 0.7);
    step(left, { grip: OPEN }, 0.28, { start: () => (left.hold = null) });
    step(left, { x, y: HIGH, z }, 0.45);
  };
  note = 'A trazer a carcaça';
  fetch(housing, AT.housing, TRAY, 0.03, 0.0452);
  place(AT.fixture, FIXTURE, 0.03);
  note = 'A inserir o núcleo';
  fetch(core, AT.core, TRAY, 0.05, 0.0125);
  place(AT.fixture, FIXTURE + 0.008, 0.05);
  note = 'A assentar a tampa';
  fetch(lid, AT.lid, TRAY, 0.007, 0.0452);
  place(AT.fixture, FIXTURE + 0.05, 0.007);
  step(left, { ...left.home, grip: 0.03 }, 0.7);
  bolts.forEach((bolt, i) => {
    const [bx, by, bz] = boltHome(i);
    const [hx, hz] = HOLES[i];
    const x = AT.fixture[0] + hx;
    const z = AT.fixture[1] + hz;
    const seat = FIXTURE + LID_TOP;
    const bit = 0.0022; // how far above the head's foot the bit stands
    note = `A apertar o parafuso ${i + 1} de 4`;
    step(right, { x: bx, y: by + 0.08, z: bz }, i ? 0.6 : 0.9);
    step(right, { x: bx, y: by + bit, z: bz }, 0.4, { end: () => (right.hold = { pieces: [bolt], y: bit }) });
    step(right, { x: bx, y: by + 0.08, z: bz }, 0.35);
    step(right, { x, y: seat + 0.07, z }, 0.6);
    step(right, { x, y: seat + 0.021 + bit, z }, 0.32);
    step(right, { x, y: seat + bit, z }, 0.95, { turns: 9, linear: true, end: () => (right.hold = null) });
    step(right, { x, y: seat + 0.07, z }, 0.35);
  });
  step(right, { ...right.home }, 0.8);
  note = 'A testar a célula de energia';
  step(left, { x: AT.fixture[0], y: HIGH + 0.06, z: AT.fixture[1], grip: OPEN }, 1.3, { power: 1 });
  note = 'A entregar a célula';
  fetch([housing, core, lid, ...bolts], AT.fixture, FIXTURE, 0.03, 0.0452);
  place(AT.exit, TRAY, 0.03);
  step(left, { ...left.home, grip: 0.03 }, 0.7);
  note = 'Peças novas a subir';
  step(left, {}, 1.1, { sink: true });
  step(left, {}, 0.9, { rise: true });

  let index = 0;
  let clock = 0;
  let mode = 'trabalhar';
  let power = 0;
  let built = 0;
  let lift = 0; // how far up the rods the display is
  const tip = new THREE.Vector3();
  const seen = new THREE.Vector3();
  const begin = () => {
    const s = steps[index];
    clock = 0;
    s.who.from = { ...s.who.at };
    s.start?.();
    if (s.power) power = 1;
    if (s.rise) {
      power = 0;
      reset(0);
    }
  };
  reset(1);
  begin();
  // From the pose an arm is in now, gently to what it is to do next.
  const setOff = (who, pace, wait = 0) => {
    who.joints = { ...who.arm.joints };
    who.pace = pace;
    who.blend = -wait / pace;
  };
  const changeMode = next => {
    if (next === mode) next = 'trabalhar';
    if ((next === 'desligar') !== (mode === 'desligar')) buttons.desligar.say(next === 'desligar' ? 'LIGAR' : 'DESLIGAR', SIGNS.desligar);
    mode = next;
    both.forEach(who => setOff(who, 1.9));
  };
  const apartGroups = new Map();
  let [sinceStart, readied, frame] = [0, 0, 0];
  let openable = isHigh; // (their insides are made)

  const work = dt => {
    const s = steps[index];
    const { who } = s;
    clock += dt;
    const t = Math.min(1, clock / s.seconds);
    const k = s.linear ? t : ease(t);
    Object.keys(who.at).forEach(key => {
      if (s.to[key] !== undefined) who.at[key] = who.from[key] + (s.to[key] - who.from[key]) * k;
    });
    if (s.turns) who.spin = -t * s.turns * Math.PI * 2;
    if (s.sink) parts.forEach(p => {
      if (!apartGroups.has(p)) apartGroups.set(p, p.position.y);
      p.position.y = apartGroups.get(p) - k * 0.14;
    });
    if (s.rise) reset(k);
    if (t >= 1) {
      s.end?.();
      if (s.turns) who.spin = 0;
      if (s.sink) {
        apartGroups.clear();
        built += 1;
      }
      index = (index + 1) % steps.length;
      begin();
    }
  };

  // The display: each arm's joints on dials at the sides, the work and its steps in the middle. It is light
  // added to the room, so black is clear.
  let drawnAt = -1;
  const MONO = "'JetBrains Mono', ui-monospace, monospace";
  const chapters = [...new Set(steps.map(s => s.note))];
  const draw = time => {
    if (time - drawnAt < 0.14) return;
    drawnAt = time;
    const g = display.getContext('2d');
    const w = display.width;
    const h = display.height;
    g.fillStyle = '#000';
    g.fillRect(0, 0, w, h);
    const say = (text, x, y, size, colour, align = 'left', font = MONO, weight = 500) => {
      g.font = `${weight} ${size}px ${font}`;
      g.fillStyle = colour;
      g.textAlign = align;
      g.fillText(text, x, y);
    };
    const arc = (x, y, r, a, b, colour, width) => {
      g.strokeStyle = colour;
      g.lineWidth = width;
      g.beginPath();
      g.arc(x, y, r, Math.min(a, b), Math.max(a, b));
      g.stroke();
    };
    both.forEach(({ arm }, i) => {
      const x0 = i ? w - 470 : 30;
      const tint = i ? '#ffb45c' : '#7fe3ff';
      const dim = i ? 'rgba(255,180,92,0.22)' : 'rgba(127,227,255,0.22)';
      say(i ? 'BRAÇO B' : 'BRAÇO A', x0, 46, 26, '#ffffff', 'left', MONO, 600);
      say(i ? 'APARAFUSADORA' : 'GARRA', x0 + 440, 46, 18, tint, 'right');
      g.fillStyle = dim;
      g.fillRect(x0, 60, 440, 2);
      ['yaw', 'a', 'b', 'c', 'roll'].forEach((key, j) => {
        const angle = Math.atan2(Math.sin(arm.joints[key]), Math.cos(arm.joints[key]));
        const x = x0 + 66 + (j % 3) * 154;
        const y = 134 + Math.floor(j / 3) * 142;
        arc(x, y, 46, 0, Math.PI * 2, dim, 9);
        arc(x, y, 46, -Math.PI / 2, -Math.PI / 2 + angle, tint, 9);
        arc(x, y, 56, 0, Math.PI * 2, dim, 1.5);
        say(`${((angle * 180) / Math.PI).toFixed(0)}°`, x, y + 8, 24, '#ffffff', 'center', MONO, 600);
        say(`J${j + 1}`, x + 50, y - 40, 16, tint);
      });
      // The load on the motors, as a trace.
      const x = x0 + 330;
      g.strokeStyle = tint;
      g.lineWidth = 2;
      g.beginPath();
      for (let k = 0; k <= 50; k++) {
        const t = time * 2 + k * 0.16;
        const v = Math.sin(t + i) * 0.5 + Math.sin(t * 2.7 + i * 2) * 0.3 + Math.sin(t * 6.1) * 0.12;
        g[k ? 'lineTo' : 'moveTo'](x - 10 + k * 2.4, 272 - v * 30);
      }
      g.stroke();
      say('CARGA', x - 10, 334, 16, tint);
    });
    // The middle.
    const mid = w / 2;
    const doing = mode === 'seguir' ? 'A seguir o visitante' : steps[index].note;
    say('CÉLULA DE MONTAGEM', mid, 40, 18, '#7fe3ff', 'center');
    say(doing, mid, 104, 34, '#ffffff', 'center', "'Space Grotesk', system-ui, sans-serif", 600);
    const done = mode === 'trabalhar' ? (index + clock / steps[index].seconds) / steps.length : 0;
    const [x0, x1] = [mid - 250, mid + 250];
    for (let k = 0; k < 50; k++) {
      g.fillStyle = k / 50 < done ? '#7fe3ff' : 'rgba(127,227,255,0.18)';
      g.fillRect(x0 + k * 10, 146, 7, 16);
    }
    const now = chapters.indexOf(steps[index].note);
    chapters.forEach((_, k) => {
      const x = x0 + 14 + (k * (x1 - x0 - 28)) / (chapters.length - 1);
      const on = mode === 'trabalhar' && k <= now;
      arc(x, 208, 9, 0, Math.PI * 2, on ? '#7fe3ff' : 'rgba(127,227,255,0.3)', 3);
      if (on && k < now) {
        g.fillStyle = '#7fe3ff';
        g.beginPath();
        g.arc(x, 208, 5, 0, Math.PI * 2);
        g.fill();
      }
    });
    [['MONTADAS', String(built).padStart(3, '0')], ['CICLO', `${Math.round(done * 100)}%`], ['ENERGIA', power ? '98%' : '0%']].forEach(([name, value], k) => {
      const x = mid + (k - 1) * 180;
      say(value, x, 306, 44, k === 2 && power ? '#ffd08a' : '#dff6ff', 'center', MONO, 600);
      say(name, x, 338, 16, '#7fe3ff', 'center');
    });
    displayMap.needsUpdate = true;
  };

  // --- The bench's lights ---------------------------------------------------------------------------------------------------
  // All that glows on the bench and over it goes out together while the arms are in pieces: the display, the lamps,
  // the stations. Not the buttons, which put the arms together again, nor the arms with their labels.
  const lit = { value: 1 };
  const switched = new Map(); // (the kit's own glowing materials are the whole room's: the bench has its copies)
  const shared = new Set(Object.values(mats));
  const switchable = material => {
    if (switched.has(material)) return switched.get(material);
    const mine = shared.has(material) ? kit.own(material.clone()) : material;
    const [compile, key] = [material.onBeforeCompile, material.customProgramCacheKey.call(material)];
    mine.onBeforeCompile = (shader, renderer) => {
      compile.call(mine, shader, renderer);
      shader.uniforms.uLit = lit;
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uLit;')
        .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.rgb *= uLit;');
    };
    mine.customProgramCacheKey = () => `${key}-lit`;
    mine.needsUpdate = true;
    switched.set(material, mine);
    return mine;
  };
  const printed = []; // (what is printed in light on the glass)
  const wire = o => {
    if (o === desk || both.some(({ arm }) => arm.root === o)) return;
    const m = o.material;
    if (m?.isMeshBasicMaterial || m?.isLineBasicMaterial) o.material = switchable(m);
    else if (m?.emissiveMap) printed.push({ material: m, full: m.emissiveIntensity });
    o.children.forEach(wire);
  };
  wire(root);

  return {
    root,
    buttons,
    screen,
    panel,
    bases: both.map(({ x }) => x),
    arms: both.map(({ arm }) => arm),
    get mode() {
      return mode;
    },
    // For the ears: the arms are coming apart or together; the display is going up or down its rods.
    get splitting() {
      return both.some(who => who.apart > 0 && who.apart < 1);
    },
    get sliding() {
      return lift > 0 && lift < 1;
    },
    // 1 switched on … 0 off, for the lamp over it.
    get on() {
      return mode === 'desligar' || lift > 0 ? lit.value : 1;
    },
    press(id) {
      if (!buttons[id]) return false;
      buttons[id].press();
      changeMode(id);
      return true;
    },
    // visitor: where their eyes are, in the bench-top's frame maker (world position), or null.
    update(dt, time, visitor) {
      // (What is inside the arms, got ready while nobody is asking for it: a piece every few frames.)
      sinceStart += dt;
      // (On the weaker machines when somebody does ask: they come apart once it is all there.)
      if (readied < 2 && (isHigh ? sinceStart > 1.5 && (frame = (frame + 1) % 9) === 0 : mode === 'desmontar') && both[readied].arm.prepare() && ++readied === 2 && !isHigh) Promise.resolve(this.warm?.()).then(() => (openable = true));
      both.forEach(who => (who.blend = Math.min(1, who.blend + dt / who.pace)));
      const ready = both.every(who => who.blend >= 1 && who.apart <= 0);
      if (mode === 'trabalhar' && ready) work(dt);
      if (visitor) top.worldToLocal(seen.copy(visitor));
      both.forEach((who, i) => {
        const wantApart = mode === 'desmontar' && openable && (who.blend >= 1 || who.apart > 0) ? 1 : 0;
        const wasApart = who.apart > 0;
        who.apart = Math.min(1, Math.max(0, who.apart + Math.sign(wantApart - who.apart) * Math.min(Math.abs(wantApart - who.apart), dt / 3.2)));
        // (The last screw is in: a breath, then back to work, one arm after the other.)
        if (wasApart && who.apart <= 0) setOff(who, 2.2, 0.25 + i * 0.35);
        let goal;
        if (mode === 'desmontar' || who.apart > 0) goal = { yaw: -who.side * 0.12, a: 0, b: 0, c: 0, roll: 0, grip: 0.045 };
        // (Switched off: folded over its own foot.)
        else if (mode === 'desligar') goal = jointsFor(who, { x: who.x - who.side * 0.2, y: 0.15, z: 0.02, tilt: Math.PI, grip: 0.012 });
        else if (mode === 'seguir' && visitor) {
          // The wrist hangs back over the shoulder's height; the tool looks the visitor in the eye.
          const dx = seen.x - who.x;
          const dz = seen.z - BASE.z;
          const away = Math.max(0.35, Math.hypot(dx, dz));
          const sway = Math.sin(time * 0.9 + i * 1.7);
          const r = 0.3 + 0.03 * sway;
          const h = 0.52 + 0.035 * Math.cos(time * 1.3 + i);
          const tiltTo = Math.atan2(away - r, seen.y - h);
          const reachOut = 0.18;
          const f = r + Math.sin(tiltTo) * reachOut;
          goal = who.arm.solve((dx / away) * f, h + Math.cos(tiltTo) * reachOut, (dz / away) * f, tiltTo, 0, 0.03 + 0.024 * Math.sin(time * 2.4));
          goal.roll = 0.5 * Math.sin(time * 0.7 + i * 2);
        } else goal = jointsFor(who, who.at);
        if (who.blend < 1 && who.joints) {
          const k = ease(Math.max(0, who.blend));
          Object.keys(goal).forEach(key => {
            const from = who.joints[key] ?? goal[key];
            const by = key === 'grip' ? goal[key] - from : Math.atan2(Math.sin(goal[key] - from), Math.cos(goal[key] - from));
            goal[key] = from + by * k;
          });
        }
        who.arm.pose({ ...goal, spin: who.spin });
        who.arm.explode(who.apart);
        if (who.hold) {
          who.arm.tipAt(tip);
          const [first] = who.hold.pieces;
          const dx = who.x + tip.x - first.position.x;
          const dy = tip.y - who.hold.y - first.position.y;
          const dz = BASE.z + tip.z - first.position.z;
          who.hold.pieces.forEach(p => {
            p.position.x += dx;
            p.position.y += dy;
            p.position.z += dz;
            if (who === right) p.rotation.y = who.spin;
          });
        }
      });
      energy.color.lerp(power ? ENERGY_ON : ENERGY_OFF, 1 - Math.exp(-dt * (power ? 3 : 8)));
      MODES.forEach(([id]) => buttons[id].update(dt, id === 'desligar' ? mode !== id : mode === id));
      // The platform's own life.
      Object.entries(beams).forEach(([id, { material, colour }], i) => material.color.copy(colour).multiplyScalar(0.62 + 0.14 * Math.sin(time * 2.6 + i * 1.3)));
      hazes.forEach(({ haze, k }, i) => haze.color.copy(PLASMA).multiplyScalar(k * (0.85 + 0.25 * Math.sin(time * 3.1 + i) * Math.sin(time * 1.7))));
      dial.rotation.y = -time * (mode === 'trabalhar' ? 0.5 : 0.12);
      scanner.visible = mode === 'trabalhar' && power > 0;
      if (scanner.visible) scanner.position.y = 0.055 + 0.045 * Math.sin(time * 5);
      model.rotation.y = time * 0.45;
      const open = 0.5 + 0.5 * Math.sin(time * 0.6);
      layers.forEach(part => (part.position.y = part.userData.y * (0.72 + 0.28 * open)));
      cone.material.color.setRGB(0.19, 0.44, 0.53).multiplyScalar(0.7 + 0.1 * Math.sin(time * 4.3));
      stored.forEach((glow, i) => glow.color.copy(ENERGY_OFF).lerp(ENERGY_ON, (built > 2 ? 1 : i < built + 1 ? 1 : 0) * (0.72 + 0.18 * Math.sin(time * 1.8 + i))));
      // (Off: first the lights, then the display goes up the rods; on, it comes down and then lights.)
      const off = mode === 'desligar';
      if (off ? lit.value < 0.04 && lift < 1 : lift > 0) {
        lift = Math.min(1, Math.max(0, lift + (off ? dt : -dt) / 3.4));
        hang(ease(lift));
      }
      lit.value += ((off || mode === 'desmontar' || lift > 0 ? 0 : 1) - lit.value) * (1 - Math.exp(-dt * 3.2));
      printed.forEach(({ material, full }) => (material.emissiveIntensity = full * lit.value));
      if (lit.value > 0.01) draw(time);
    },
    dispose() {
      both.forEach(({ arm }) => arm.dispose());
      root.traverse(o => o.isMesh && o.geometry !== kit.screwHead && o.geometry !== kit.screwShank && o.geometry !== kit.washer && o.geometry.dispose());
    }
  };
}
const PLASMA = new THREE.Color('#58cfff');
const ENERGY_ON = new THREE.Color('#b8f4ff');
const ENERGY_OFF = new THREE.Color('#1d4a5a');
