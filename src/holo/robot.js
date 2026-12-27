import * as THREE from 'three';
import { addMesh, buildPad } from './materials';

/**
 * The guide: no longer a robot, just a hologram over its projector. A faceted crystal (an
 * icosahedron, its edges drawn in light) with a glowing core, floating inside two tilted rings that
 * orbit it, each carrying a small light.
 *
 * It keeps the parts the scene animates (see HoloScene's pose): `head` is the crystal (it turns to
 * look at the cursor, and the speech bubble hangs off it), `arms` are the two rings' tilts, `core`
 * and `tip` are lights that pulse, `spin(time)` turns the rings and the crystal. Origin at the floor.
 */
export const buildRobot = mats => {
  const { body, glow } = mats;
  const root = new THREE.Group();
  const { pad, cone } = buildPad(mats);
  root.add(pad);

  const bot = new THREE.Group();
  root.add(bot);

  const CENTRE = 0.36;
  const RADIUS = 0.105;

  // Crystal: faint faces, bright edges, a core of light.
  const head = new THREE.Group();
  head.position.set(0, CENTRE, 0);
  bot.add(head);
  const crystal = new THREE.Group();
  head.add(crystal);
  const faces = new THREE.IcosahedronGeometry(RADIUS, 0);
  addMesh(crystal, faces, body);
  const edges = new THREE.EdgesGeometry(faces);
  const p = edges.attributes.position;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const strut = new THREE.CylinderGeometry(0.0022, 0.0022, 1, 6);
  for (let i = 0; i < p.count; i += 2) {
    a.fromBufferAttribute(p, i);
    b.fromBufferAttribute(p, i + 1);
    const edge = addMesh(crystal, strut, glow, [(a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2]);
    edge.scale.set(1, a.distanceTo(b), 1);
    edge.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  }
  // Light at every vertex.
  const node = new THREE.SphereGeometry(0.0055, 12, 8);
  const seen = new Set();
  for (let i = 0; i < p.count; i++) {
    a.fromBufferAttribute(p, i);
    const key = a.toArray().map(v => v.toFixed(3)).join();
    if (seen.has(key)) continue;
    seen.add(key);
    addMesh(crystal, node, glow, a.toArray());
  }
  const core = addMesh(head, new THREE.SphereGeometry(0.03, 24, 16), glow);

  // Two rings orbiting the crystal at different tilts, each with a light running round it.
  const arms = [-1, 1].map((side, i) => {
    const tilt = new THREE.Group();
    tilt.position.set(0, CENTRE, 0);
    bot.add(tilt);
    const spinner = new THREE.Group();
    spinner.rotation.x = Math.PI / 2 + side * 0.5;
    tilt.add(spinner);
    const r = RADIUS * (1.55 + i * 0.25);
    addMesh(spinner, new THREE.TorusGeometry(r, 0.0024, 8, 96), glow);
    addMesh(spinner, new THREE.SphereGeometry(0.009, 14, 10), glow, [r, 0, 0]);
    tilt.userData.spinner = spinner;
    return tilt;
  });

  // A small light hovering above, like a beacon.
  const tip = addMesh(bot, new THREE.OctahedronGeometry(0.011, 0), glow, [0, CENTRE + RADIUS * 2.1, 0]);

  const spin = time => {
    crystal.rotation.y = time * 0.35;
    crystal.rotation.x = Math.sin(time * 0.4) * 0.25;
    arms.forEach((tilt, i) => (tilt.userData.spinner.rotation.z = time * (i ? -0.8 : 0.55)));
    tip.rotation.y = time * 1.5;
  };

  return { root, pad, cone, bot, head, eyes: [], tip, core, arms, spin };
};
