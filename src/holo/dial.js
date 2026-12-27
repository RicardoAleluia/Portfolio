import * as THREE from 'three';
import { bakeGroup, block, canvasTexture, disc, glowParams, ringOf, turned } from './kit';

// A knob that turns from stop to stop, the first of them off: knurled aluminium on a plate of black glass, a line of
// light on it, a lamp at each stop. Metres; it lies flat, facing up, its first stop to the left of the visitor (+z).
const SWEEP = (Math.PI * 4) / 3;

export function buildDial(kit, parent, { colour, stops, at }) {
  const { mats, basic, tex } = kit;
  const group = new THREE.Group();
  parent.add(group);
  const put = (geometry, material, x = 0, y = 0, z = 0, on = group) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    on.add(m);
    return m;
  };
  const angle = i => -SWEEP / 2 + (i / (stops - 1)) * SWEEP;
  const own = new THREE.Color(colour);
  const still = new THREE.Group();
  group.add(still);
  put(disc(0.066, 0.012, 0.003, 72), mats.dark, 0, 0, 0, still);
  put(ringOf(0.066, 0.0636, 0.002, 0.0005, 72), mats.alu, 0, 0.012, 0, still);
  put(disc(0.0632, 0.002, 0.0006, 72), mats.blackGlass, 0, 0.0116, 0, still);
  bakeGroup(still);
  // The scale, a wedge that swells from nothing to its most; the sign for off at its thin end.
  const print = tex(
    canvasTexture(512, 512, (g, w) => {
      g.fillStyle = '#000';
      g.fillRect(0, 0, w, w);
      g.translate(w / 2, w / 2);
      g.fillStyle = g.strokeStyle = '#fff';
      const [from, to] = [angle(0) + 0.34, angle(stops - 1)];
      g.beginPath();
      for (let k = 0; k <= 60; k++) {
        const [a, r] = [from + ((to - from) * k) / 60, 176];
        g.lineTo(Math.sin(a) * r, -Math.cos(a) * r);
      }
      for (let k = 60; k >= 0; k--) {
        const [a, r] = [from + ((to - from) * k) / 60, 178 + (k / 60) * 18];
        g.lineTo(Math.sin(a) * r, -Math.cos(a) * r);
      }
      g.closePath();
      g.fill();
      const [x, y] = [Math.sin(angle(0)) * 190, -Math.cos(angle(0)) * 190];
      g.lineWidth = 5;
      g.lineCap = 'round';
      g.beginPath();
      g.arc(x, y, 15, -Math.PI / 2 + 0.6, Math.PI * 1.5 - 0.6);
      g.moveTo(x, y - 20);
      g.lineTo(x, y - 4);
      g.stroke();
    })
  );
  const light = basic({ ...glowParams, map: print, color: colour });
  put(new THREE.PlaneGeometry(0.126, 0.126).rotateX(-Math.PI / 2), light, 0, 0.0142, 0);
  const lamps = Array.from({ length: stops }, (_, i) => put(disc(0.0021, 0.0012, 0.0004, 16), basic({ color: colour, toneMapped: false }), Math.sin(angle(i)) * 0.056, 0.0137, -Math.cos(angle(i)) * 0.056));

  const knob = new THREE.Group();
  group.add(knob);
  const body = new THREE.Group();
  knob.add(body);
  put(turned([[0, 0.0136], [0.0345, 0.0136], [0.0345, 0.0165], [0.0318, 0.018], [0.0318, 0.0385], [0.0302, 0.0405], [0.026, 0.0412], [0.0245, 0.0402], [0, 0.0396]], 72), mats.alu, 0, 0, 0, body);
  for (let k = 0; k < 54; k++) {
    const a = (k / 54) * Math.PI * 2;
    put(block(0.0017, 0.0185, 0.0014, 0.0004), mats.titan, Math.sin(a) * 0.0321, 0.0282, Math.cos(a) * 0.0321, body).rotation.y = a;
  }
  bakeGroup(body);
  const line = basic({ color: colour, toneMapped: false });
  put(block(0.0022, 0.0012, 0.015, 0.0004), line, 0, 0.0409, -0.0195, knob);
  // (An easy box to aim at.)
  put(new THREE.BoxGeometry(0.15, 0.09, 0.15), mats.black, 0, 0.035, 0).visible = false;

  let turn = angle(at);
  return {
    group,
    // at: the stop it is to stand at; aimed: the crosshair is on it.
    update(dt, at, aimed) {
      turn += (angle(at) - turn) * (1 - Math.exp(-dt * 16));
      knob.rotation.y = -turn;
      const glow = aimed ? 1.25 : 0.8;
      light.color.copy(own).multiplyScalar(glow * (at ? 0.8 : 0.45));
      line.color.copy(own).multiplyScalar(at || aimed ? 1 : 0.45);
      lamps.forEach((l, i) => l.material.color.copy(own).multiplyScalar(i === at ? 1.2 : i && i < at ? 0.7 : 0.1));
    }
  };
}
