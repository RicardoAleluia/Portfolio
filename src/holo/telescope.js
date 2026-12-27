import * as THREE from 'three';
import { axle, bakeGroup, block, disc, ringOf, tube, turned } from './kit';

// A refractor on a wooden tripod, at the left corner of the balcony: to look at the city through.
// Metres; its foot at the origin; aimed along +x (the tube's own axis), y up.
const PIVOT = 1.36;
// (How far it turns: to the left until our own building is in the way.)
export const LIMIT = { left: -1.95, right: 1.6, down: -1.15, up: 0.75 };

export function buildTelescope(kit) {
  const { mats, std } = kit;
  const root = new THREE.Group();
  const stand = new THREE.Group();
  const head = new THREE.Group(); // turns
  const aim = new THREE.Group(); // tips
  root.add(stand, head);
  head.position.y = PIVOT;
  head.add(aim);
  const put = (parent, geometry, material, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  const between = (parent, a, b, geometry, material) => {
    // (The shape stands along y, one long: it is laid from a to b.)
    const [p, q] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
    const m = put(parent, geometry(p.distanceTo(q)), material);
    m.position.copy(p).add(q).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.sub(p).normalize());
    return m;
  };
  const enamel = std({ color: '#e4e2dc', metalness: 0.05, roughness: 0.26 }); // white, baked on
  const coated = std({ color: '#122a33', metalness: 0.6, roughness: 0.06, emissive: '#06121a' }); // the lens, with its green-blue bloom

  // --- Tripod: three legs of walnut in two lengths, clamps, spikes, a tray for the eyepieces ---
  const TOP = 1.16;
  for (let i = 0; i < 3; i++) {
    const a = Math.PI + (i * Math.PI * 2) / 3; // (one leg towards whoever looks)
    const out = r => [Math.cos(a) * r, Math.sin(a) * r];
    const at = (r, y, side = 0) => [out(r)[0] - Math.sin(a) * side, y, out(r)[1] + Math.cos(a) * side];
    const [r0, r1, r2] = [0.075, 0.30, 0.43];
    [-1, 1].forEach(s => {
      const rail = between(stand, at(r0, TOP - 0.02, s * 0.034), at(r1, 0.42, s * 0.026), l => block(0.03, l, 0.017, 0.003), mats.walnut);
      rail.rotateY(0);
    });
    between(stand, at(0.215, 0.67), at(r2, 0.028), l => block(0.03, l, 0.024, 0.003), mats.walnut);
    // Collars and the clamp that sets the length.
    [[0.30, 0.42], [0.216, 0.68], [0.092, TOP - 0.075]].forEach(([r, y], k) => {
      const c = between(stand, at(r - 0.006, y + 0.018), at(r + 0.006, y - 0.018), l => block(0.036, l, k === 2 ? 0.088 : 0.078, 0.004), mats.black);
      c.updateMatrix();
    });
    const knob = put(stand, turned([[0, 0], [0.004, 0], [0.004, 0.02], [0.017, 0.022], [0.019, 0.028], [0.017, 0.036], [0, 0.038]], 20), mats.black);
    knob.position.set(...at(0.30, 0.42, 0.038));
    knob.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)));
    // Foot: a rubber cup over a steel point.
    between(stand, at(r2 - 0.012, 0.062), at(r2 + 0.006, 0.0), l => turned([[0, 0], [0.018, 0], [0.021, 0.006], [0.016, l - 0.004], [0.013, l], [0, l]], 24).translate(0, -l / 2, 0).rotateX(Math.PI), mats.rubber);
    // The hinge at the head.
    const pin = put(stand, axle(0.007, 0.1, 0.001, 20), mats.steel, ...at(r0, TOP - 0.02));
    pin.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)));
    // The spreader's arm.
    between(stand, at(0.03, 0.62), at(0.232, 0.62), l => block(0.014, l, 0.004, 0.001), mats.alu);
  }
  put(stand, turned([[0, 0], [0.085, 0], [0.09, 0.004], [0.09, 0.026], [0.07, 0.034], [0.045, 0.042], [0.045, 0.075], [0, 0.075]], 48), mats.black, 0, TOP - 0.012, 0);
  put(stand, ringOf(0.0905, 0.086, 0.004, 0.0008, 48), mats.gold, 0, TOP + 0.002, 0);
  put(stand, disc(0.15, 0.006, 0.0015, 64), mats.black, 0, 0.62, 0);
  put(stand, ringOf(0.151, 0.146, 0.012, 0.001, 64), mats.alu, 0, 0.62, 0);
  // Eyepieces waiting on the tray.
  [[0.07, 0.04, 0.028, 0.07], [-0.02, 0.088, 0.02, 0.055], [0.0, -0.08, 0.024, 0.062]].forEach(([x, z, r, h]) => {
    put(stand, turned([[0, 0], [0.0158, 0], [0.0158, h * 0.4], [r, h * 0.42], [r, h * 0.86], [r * 0.82, h], [r * 0.45, h], [r * 0.4, h - 0.006], [0, h - 0.006]], 32), mats.black, x, 0.626, z);
    put(stand, ringOf(r + 0.0004, r - 0.002, 0.003, 0.0005, 32), mats.gold, x, 0.626 + h * 0.52, z);
    put(stand, disc(r * 0.4, 0.001, 0.0002, 24), coated, x, 0.626 + h - 0.0055, z);
  });
  bakeGroup(stand);

  // --- The mount: a fork's one arm, worm wheels, slow-motion knobs on flexible cables ---
  put(head, turned([[0, 0], [0.047, 0], [0.05, 0.003], [0.05, 0.034], [0.042, 0.042], [0, 0.042]], 48), mats.shell, 0, TOP + 0.065 - PIVOT, 0);
  put(head, ringOf(0.0505, 0.046, 0.006, 0.0008, 60), mats.black, 0, TOP + 0.078 - PIVOT, 0);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    put(head, new THREE.BoxGeometry(0.0006, i % 6 ? 0.0025 : 0.0045, 0.0012), mats.gold, Math.cos(a) * 0.0506, TOP + 0.081 - PIVOT, Math.sin(a) * 0.0506).rotation.y = -a;
  }
  put(head, block(0.06, 0.15, 0.022, 0.006), mats.shell, 0, -0.045, 0.075);
  put(head, block(0.06, 0.022, 0.085, 0.006), mats.shell, 0, -0.105, 0.042);
  put(head, axle(0.032, 0.03, 0.002, 48).rotateY(Math.PI / 2), mats.black, 0, 0, 0.078);
  put(head, axle(0.02, 0.012, 0.001, 32).rotateY(Math.PI / 2), mats.alu, 0, 0, 0.097);
  [[-0.05, 0.02, 0.092, -0.21, -0.05, 0.12], [-0.05, -0.1, 0.03, -0.24, -0.13, 0.055]].forEach(([x, y, z, x1, y1, z1]) => {
    put(head, axle(0.008, 0.035, 0.001, 20), mats.alu, x + 0.012, y, z);
    put(head, tube([[x, y, z], [x - 0.05, y, z], [(x + x1) / 2, (y + y1) / 2 - 0.01, (z + z1) / 2], [x1, y1, z1]], 0.0045, 20, 10), mats.braid);
    const k = put(head, axle(0.011, 0.045, 0.003, 14), mats.rubber, x1 - 0.018, y1, z1);
    k.rotation.z = Math.atan2(y - y1, x - x1) * 0.6;
  });
  bakeGroup(head, [aim]);

  // --- The tube: white enamel, black rings, the lens in its cell under a dew shield ---
  const along = (profile, material, segments = 64) => put(aim, turned(profile, segments).rotateZ(-Math.PI / 2), material); // [radius, x]
  along([[0.0, -0.36], [0.0475, -0.36], [0.0475, 0.33], [0.0, 0.33]], enamel);
  along([[0.0475, 0.318], [0.0545, 0.322], [0.0545, 0.335], [0.059, 0.338], [0.059, 0.53], [0.0575, 0.533], [0.0555, 0.533], [0.0555, 0.345], [0.047, 0.342]], enamel);
  along([[0.0592, 0.505], [0.0602, 0.507], [0.0602, 0.53], [0.0592, 0.5325]], mats.black);
  along([[0.0548, 0.322], [0.0556, 0.324], [0.0556, 0.33], [0.0548, 0.332]], mats.gold);
  along([[0.0, 0.352], [0.03, 0.351], [0.046, 0.346]], coated);
  along([[0.046, 0.344], [0.0552, 0.344], [0.0552, 0.352], [0.046, 0.352]], mats.black);
  // Focuser: rack and pinion with a big and a fine wheel, then the diagonal and its eyepiece.
  along([[0.0, -0.43], [0.028, -0.43], [0.03, -0.425], [0.033, -0.395], [0.0485, -0.375], [0.0505, -0.37], [0.0505, -0.345], [0.0475, -0.342]], mats.black);
  along([[0.0, -0.52], [0.0255, -0.52], [0.0255, -0.43]], mats.chrome);
  along([[0.026, -0.525], [0.0305, -0.523], [0.0305, -0.5], [0.026, -0.498]], mats.black);
  put(aim, block(0.034, 0.024, 0.06, 0.003), mats.black, -0.405, -0.036, 0);
  [-1, 1].forEach(s => {
    put(aim, axle(0.02, 0.016, 0.002, 36).rotateY(Math.PI / 2), mats.alu, -0.405, -0.04, s * 0.045);
    put(aim, axle(0.0145, 0.004, 0.001, 32).rotateY(Math.PI / 2), mats.black, -0.405, -0.04, s * 0.0545);
    if (s > 0) put(aim, axle(0.011, 0.014, 0.0015, 28).rotateY(Math.PI / 2), mats.gold, -0.405, -0.04, 0.063);
  });
  put(aim, block(0.05, 0.05, 0.048, 0.008), mats.black, -0.545, 0.004, 0);
  put(aim, block(0.044, 0.001, 0.04, 0.0004), mats.alu, -0.573, -0.012, 0).rotation.z = Math.PI / 4;
  put(aim, turned([[0, 0.0], [0.0215, 0.0], [0.0215, 0.02], [0.019, 0.022], [0.019, 0.034], [0.0235, 0.036], [0.0235, 0.075], [0.021, 0.082], [0.0, 0.082]], 40), mats.black, -0.545, 0.028, 0);
  put(aim, ringOf(0.0239, 0.02, 0.003, 0.0005, 40), mats.gold, -0.545, 0.07, 0);
  put(aim, turned([[0.0, 0.0], [0.009, 0.0], [0.013, 0.001], [0.0225, 0.001], [0.0245, 0.006], [0.0235, 0.014], [0.021, 0.014], [0.017, 0.004], [0.009, 0.002]], 40), mats.rubber, -0.545, 0.109, 0);
  put(aim, disc(0.009, 0.0008, 0.0002, 24), coated, -0.545, 0.1105, 0);
  // Two rings hold it on a dovetail bar; each is closed with a knurled screw.
  [-0.095, 0.095].forEach(x => {
    put(aim, ringOf(0.0555, 0.0476, 0.022, 0.0015, 56).rotateZ(-Math.PI / 2), mats.black, x - 0.011, 0, 0);
    put(aim, block(0.022, 0.02, 0.014, 0.002), mats.black, x, 0.06, 0);
    put(aim, axle(0.006, 0.022, 0.0015, 16).rotateY(Math.PI / 2), mats.alu, x, 0.06, 0.016);
  });
  put(aim, block(0.26, 0.04, 0.012, 0.002), mats.shell, 0, 0, 0.061);
  // The finder: a small telescope of its own, on a shoe.
  const finder = (profile, material) => put(aim, turned(profile, 40).rotateZ(-Math.PI / 2), material, 0, 0.083, -0.045);
  put(aim, block(0.05, 0.03, 0.012, 0.002), mats.black, -0.22, 0.052, -0.03).rotation.x = -0.55;
  [-0.25, -0.19].forEach(x => put(aim, ringOf(0.0235, 0.0205, 0.007, 0.0008, 40).rotateZ(-Math.PI / 2), mats.black, x, 0.083, -0.045));
  finder([[0, -0.33], [0.011, -0.33], [0.012, -0.325], [0.012, -0.29], [0.0145, -0.285], [0.0145, -0.13], [0.0195, -0.115], [0.0195, -0.07], [0.018, -0.068], [0.018, -0.09], [0, -0.09]], enamel);
  finder([[0, -0.0895], [0.0178, -0.0895]], coated);
  finder([[0.0148, -0.286], [0.0155, -0.284], [0.0155, -0.272], [0.0148, -0.27]], mats.black);
  // A small plate, engraved by its owner.
  const label = put(aim, new THREE.PlaneGeometry(0.075, 0.0115), std({
    metalness: 0.9, roughness: 0.42,
    map: kit.tex((() => {
      const c = document.createElement('canvas');
      [c.width, c.height] = [768, 118];
      const g = c.getContext('2d');
      g.fillStyle = '#c9a25c';
      g.fillRect(0, 0, 768, 118);
      g.strokeStyle = 'rgba(40,25,5,0.6)';
      g.lineWidth = 4;
      g.strokeRect(10, 10, 748, 98);
      g.fillStyle = '#2a1c08';
      g.font = '600 52px "Segoe UI", sans-serif';
      g.textAlign = 'center';
      g.fillText('ALELUIA  90 / 900', 384, 78);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      return t;
    })())
  }), 0.2, 0.0, 0.0481);
  label.userData.live = true;
  bakeGroup(aim);

  // (Left pointing at the lit crown of the Empire State Building.)
  const pose = { yaw: 0.0635, pitch: 0.055 };
  const set = (yaw, pitch) => {
    pose.yaw = Math.max(LIMIT.left, Math.min(LIMIT.right, yaw));
    pose.pitch = Math.max(LIMIT.down, Math.min(LIMIT.up, pitch));
    head.rotation.y = -pose.yaw;
    aim.rotation.z = pose.pitch;
    return pose;
  };
  set(pose.yaw, pose.pitch);
  return { root, pose, set, pivot: PIVOT };
}
