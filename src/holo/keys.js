import * as THREE from 'three';
import { canvasTexture, disc, glowParams, plate, ringOf } from './kit';

// A key let into a bench or a table, in metres: a metal ring with a lit edge, smoked glass that goes down when it is
// pressed, and its sign standing over it in light. `sign(g)` draws the sign round (0, 0), some 40 pixels each way.
export function buildKey(kit, parent, { label, colour, sign }) {
  const { mats, basic, tex } = kit;
  const group = new THREE.Group();
  parent.add(group);
  const put = (geometry, material, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(0, y, z);
    group.add(mesh);
    return mesh;
  };
  const paint = (c, w, h, text, draw) => {
    c.fillStyle = '#000';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = c.fillStyle = '#fff';
    c.lineWidth = 5;
    c.save();
    c.translate(w / 2, 70);
    draw(c);
    c.restore();
    c.fillStyle = '#fff';
    c.font = "600 30px 'JetBrains Mono', ui-monospace, monospace";
    c.textAlign = 'center';
    c.fillText(text, w / 2, 168);
  };
  put(ringOf(0.027, 0.0225, 0.005, 0.0015), mats.titan);
  const cap = basic({ color: colour, toneMapped: false });
  put(ringOf(0.0222, 0.0195, 0.0045, 0.0005), cap);
  const press = put(disc(0.019, 0.007, 0.002), mats.smoked);
  const map = tex(canvasTexture(256, 192, (c, w, h) => paint(c, w, h, label, sign), true, true));
  const light = basic({ ...glowParams, map, side: THREE.DoubleSide });
  put(new THREE.PlaneGeometry(0.1, 0.075), light, 0.058, -0.008).rotation.x = -0.5;
  // (An easy box to aim at.)
  put(new THREE.BoxGeometry(0.108, 0.11, 0.07), mats.black, 0.05).visible = false;
  const own = new THREE.Color(colour);
  let down = 0;
  return {
    group,
    press: () => (down = 1),
    // Another word and sign on it.
    say(text, draw) {
      paint(map.image.getContext('2d'), 256, 192, text, draw);
      map.needsUpdate = true;
    },
    // full: whether what it stands for is on.
    update(dt, full) {
      down = Math.max(0, down - dt * 4);
      press.position.y = -0.004 * down;
      cap.color.copy(own).multiplyScalar(full ? 1 : 0.3 + 0.7 * down);
      light.color.copy(own).multiplyScalar(full ? 1 : 0.42 + 0.58 * down);
    }
  };
}

const line = (g, ...points) => {
  g.beginPath();
  points.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y));
  g.stroke();
};
/** The signs that more than one console has. */
export const SIGNS = {
  menor: g => line(g, [-24, 0], [24, 0]),
  maior: g => (line(g, [-24, 0], [24, 0]), line(g, [0, -24], [0, 24])),
  ligar: g => {
    g.beginPath();
    g.arc(0, 2, 23, -Math.PI / 2 + 0.6, Math.PI * 1.5 - 0.6);
    g.stroke();
    line(g, [0, -28], [0, -4]);
  }
};

/** A curved strip that keys stand on, from one angle to the other (0: +z), lying flat: r, R its edges. */
export const strip = (r, R, half) => {
  const s = new THREE.Shape();
  s.absarc(0, 0, R, -Math.PI / 2 - half, -Math.PI / 2 + half, false);
  s.absarc(0, 0, r, -Math.PI / 2 + half, -Math.PI / 2 - half, true);
  s.closePath();
  return s;
};

// A key of a curved console: a segment of black glass, flush with its neighbours, its sign and its name lit from under
// the glass, a line of light round it that comes up when it is aimed at. `parent`'s origin is the middle of the curve;
// radii: its inner and outer edge.
export function buildSegment(kit, parent, { label, colour, sign, angle, half, radii: [KEY_IN, KEY_OUT] = [0.5355, 0.5915] }) {
  const { mats, basic, tex } = kit;
  const group = new THREE.Group();
  group.rotation.y = angle;
  parent.add(group);
  const lying = (geometry, material, y, on = group) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.y = y;
    on.add(mesh);
    return mesh;
  };
  const middle = (KEY_IN + KEY_OUT) / 2;
  const edge = basic({ color: colour, toneMapped: false });
  lying(plate(strip(KEY_IN, KEY_OUT, half), 0.002, 0.0004, 16).rotateX(-Math.PI / 2), edge, 0.001);
  const cap = new THREE.Group();
  group.add(cap);
  lying(plate(strip(KEY_IN + 0.0011, KEY_OUT - 0.0011, half - 0.0021), 0.004, 0.0009, 16).rotateX(-Math.PI / 2), mats.blackGlass, 0.0024, cap);
  const paint = (g, w, h, text, draw) => {
    g.fillStyle = '#000';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = g.fillStyle = '#fff';
    g.lineWidth = 4.5;
    g.lineCap = g.lineJoin = 'round';
    g.save();
    g.translate(w / 2, 92);
    g.scale(2, 2);
    draw(g);
    g.restore();
    g.font = "600 42px 'JetBrains Mono', ui-monospace, monospace";
    g.textAlign = 'center';
    g.fillText(text, w / 2, 228, 490);
  };
  const map = tex(canvasTexture(512, 256, (g, w, h) => paint(g, w, h, label, sign), true, true));
  const light = basic({ ...glowParams, map });
  lying(new THREE.PlaneGeometry(0.1, 0.05).rotateX(-Math.PI / 2), light, 0.0049, cap).position.z = middle;
  const aim = lying(new THREE.BoxGeometry(2 * half * middle, 0.03, KEY_OUT - KEY_IN), mats.black, 0.01);
  aim.position.z = middle;
  aim.visible = false;
  const own = new THREE.Color(colour);
  let [down, near] = [0, 0];
  return {
    group,
    press: () => (down = 1),
    say(text, draw) {
      paint(map.image.getContext('2d'), 512, 256, text, draw);
      map.needsUpdate = true;
    },
    // aimed: the crosshair is on it; can: whether there is anything for it to do.
    update(dt, aimed, can = true) {
      down = Math.max(0, down - dt * 4);
      near += ((aimed && can ? 1 : 0) - near) * (1 - Math.exp(-dt * 14));
      cap.position.y = -0.0018 * down;
      edge.color.copy(own).multiplyScalar(Math.max(0.1 + 0.9 * near, down));
      light.color.copy(own).multiplyScalar(can ? 0.8 + 0.4 * Math.max(near, down) : 0.22);
    }
  };
}
