import * as THREE from 'three';
import { buildRealHand } from './hand';
import { byTier, TOUCH } from '../lib/tier';

// The TV remote in the visitor's right hand (first person, in front of the camera): picked up from
// the sofa's arm, pointed at the TV, a button pressed (a little jab, the IR LED blinks), put back.
const M = metres => metres / 2.8;
const ease = t => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

const pose = (position, along, right) => {
  const y = new THREE.Vector3(...along).normalize();
  const x = new THREE.Vector3(...right);
  x.sub(y.clone().multiplyScalar(x.dot(y))).normalize();
  const z = new THREE.Vector3().crossVectors(x, y);
  return { position: new THREE.Vector3(...position), quaternion: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)) };
};
// Low on the right, pointing ahead and a little up, buttons up towards the eye.
// (On a phone a little higher: the buttons on the glass are along the bottom.)
const HOLD = pose([0.07, TOUCH ? -0.03 : -0.062, -0.19], [-0.12, 0.42, -0.9], [1, 0, 0.1]);
const BELOW = pose([0.09, -0.26, -0.17], [-0.1, 0.8, -0.6], [1, 0, 0.1]);

// How the hand lies round it (as in photographs of people using one): the remote slantwise across the
// palm, fingertips up over its left edge, the thumb's pad on the buttons. Radians.
export const HOLDING = {
  index: { bend: [-0.05, 1.08, 0.72], spread: -0.2 },
  middle: { bend: [0.194, 1.47, 0.75], spread: -0.007 },
  ring: { bend: [0.308, 1.306, 1.0], spread: 0.031 },
  little: { bend: [0.3, 1.68, 0.3], spread: 0.027 },
  thumb: { bend: [0.388, 0.602, 0.603], spread: -0.159, twist: -0.524 }
};
// The hand's own axes in the remote's: where the fingers point, where the palm faces; and its wrist (metres).
export const GRIP = { fingers: [-0.955, 0.69, 0], palm: [-0.175, 0.012, 0.95], wrist: [0.072, -0.068, -0.025] };
// The elbow, low on the right.
const ELBOW = new THREE.Vector3(0.2, -0.17, -0.02);

// The keys (metres on the face): x, y, width, height, sign, corner.
const [LONG, WIDE] = [0.178, 0.044];
const WHEEL = 0.006;
const digits = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'list', '0', 'info'];
const KEYS = [
  [-0.0135, 0.0785, 0.0085, 0.0085, 'power'], [0.0135, 0.0785, 0.0085, 0.0085, 'source'],
  ...digits.map((sign, i) => [((i % 3) - 1) * 0.0135, 0.0655 - Math.floor(i / 3) * 0.0098, 0.0105, 0.0066, sign, 0.0024]),
  [-0.0155, 0.0235, 0.0072, 0.0072, 'home'], [0.0155, 0.0235, 0.0072, 0.0072, 'menu'],
  [-0.0155, -0.0115, 0.0072, 0.0072, 'back'], [0.0155, -0.0115, 0.0072, 0.0072, 'exit'],
  [-0.0135, -0.0305, 0.0092, 0.0215, 'volume'], [0.0135, -0.0305, 0.0092, 0.0215, 'channel'],
  [0, -0.0245, 0.0084, 0.0072, 'mute'], [0, -0.0365, 0.0084, 0.0072, 'guide'],
  ...['rewind', 'play', 'forward'].map((sign, i) => [(i - 1) * 0.0135, -0.0505, 0.0105, 0.0066, sign, 0.0024]),
  ...['#a8322e', '#2f7d46', '#b89030', '#2f5fa0'].map((colour, i) => [(i - 1.5) * 0.0098, -0.0605, 0.0074, 0.0042, colour, 0.0016])
];
// Matt plastic: a grain finer than a tenth of a millimetre.
const grain = () => {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const d = g.createImageData(128, 128);
  for (let i = 0; i < d.data.length; i += 4) d.data.set([...Array(3).fill(110 + Math.random() * 70), 255], i);
  g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
};
// The body: a long loaf, its face nearly flat, its back rounded to lie in the hand, slimmer at the front.
const remoteBody = () => {
  const [rows, around] = [72, 72];
  const [position, uv, index] = [[], [], []];
  for (let i = 0; i <= rows; i++) {
    const t = (i / rows) * 2 - 1;
    const y = Math.sign(t) * (1 - (1 - Math.abs(t)) ** 2.2) * (LONG / 2);
    const end = Math.max(0, (Math.abs(y) - (LONG / 2 - 0.011)) / 0.011);
    const round = Math.sqrt(Math.max(0, 1 - end * end));
    const half = WIDE / 2 - 0.011 * (1 - round);
    const lip = Math.max(0, (Math.abs(y) - (LONG / 2 - 0.0035)) / 0.0035);
    const low = Math.sqrt(Math.max(0, 1 - lip * lip));
    for (let j = 0; j <= around; j++) {
      const a = (j / around) * Math.PI * 2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const n = s > 0 ? 7 : 3.2;
      const r = (Math.abs(c) ** n + Math.abs(s) ** n) ** (-1 / n);
      const deep = s > 0 ? 0.0078 : 0.0092 - 0.0012 * (y / LONG + 0.5);
      position.push(M(c * r * half * (0.86 + 0.14 * low)), M(y), M(s * r * deep * low));
      uv.push((a * 0.02) / 0.004, y / 0.004);
    }
  }
  for (let i = 0; i < rows; i++) for (let j = 0; j < around; j++) {
    const a = i * (around + 1) + j;
    index.push(a, a + around + 1, a + 1, a + 1, a + around + 1, a + around + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
};
const remoteFace = () => {
  const c = document.createElement('canvas');
  c.width = byTier(640, 640, 320);
  c.height = Math.round((c.width * LONG) / WIDE);
  const g = c.getContext('2d');
  g.fillStyle = '#2b2d32';
  g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = g.fillStyle = '#e8eaee';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const mm = c.width / (WIDE * 1000);
  const sign = {
    power: () => (g.arc(0, 0, 1.7 * mm, -1.1, 4.24), g.moveTo(0, -2.2 * mm), g.lineTo(0, -0.4 * mm)),
    source: () => (g.rect(-1.9 * mm, -1.4 * mm, 3.8 * mm, 2.8 * mm), g.moveTo(-3 * mm, 0), g.lineTo(0.4 * mm, 0), g.moveTo(-0.5 * mm, -0.8 * mm), g.lineTo(0.4 * mm, 0), g.lineTo(-0.5 * mm, 0.8 * mm)),
    home: () => (g.moveTo(-1.8 * mm, 0), g.lineTo(0, -1.7 * mm), g.lineTo(1.8 * mm, 0), g.moveTo(-1.2 * mm, -0.3 * mm), g.lineTo(-1.2 * mm, 1.6 * mm), g.lineTo(1.2 * mm, 1.6 * mm), g.lineTo(1.2 * mm, -0.3 * mm)),
    back: () => (g.moveTo(-0.4 * mm, -1.8 * mm), g.lineTo(-1.8 * mm, -0.6 * mm), g.lineTo(-0.4 * mm, 0.6 * mm), g.moveTo(-1.8 * mm, -0.6 * mm), g.lineTo(0.7 * mm, -0.6 * mm), g.arc(0.7 * mm, 0.5 * mm, 1.1 * mm, -1.57, 1.57), g.lineTo(-0.8 * mm, 1.6 * mm)),
    volume: () => (g.moveTo(-1.4 * mm, -6.4 * mm), g.lineTo(1.4 * mm, -6.4 * mm), g.moveTo(0, -7.8 * mm), g.lineTo(0, -5 * mm), g.moveTo(-1.4 * mm, 6.4 * mm), g.lineTo(1.4 * mm, 6.4 * mm), g.fillText('VOL', 0, 0)),
    channel: () => (g.moveTo(-1.5 * mm, -5.7 * mm), g.lineTo(0, -7.2 * mm), g.lineTo(1.5 * mm, -5.7 * mm), g.moveTo(-1.5 * mm, 5.7 * mm), g.lineTo(0, 7.2 * mm), g.lineTo(1.5 * mm, 5.7 * mm), g.fillText('CH', 0, 0)),
    mute: () => (g.moveTo(-1.8 * mm, -0.6 * mm), g.lineTo(-0.9 * mm, -0.6 * mm), g.lineTo(0.2 * mm, -1.6 * mm), g.lineTo(0.2 * mm, 1.6 * mm), g.lineTo(-0.9 * mm, 0.6 * mm), g.lineTo(-1.8 * mm, 0.6 * mm), g.closePath(), g.moveTo(1 * mm, -0.8 * mm), g.lineTo(2.2 * mm, 0.8 * mm), g.moveTo(2.2 * mm, -0.8 * mm), g.lineTo(1 * mm, 0.8 * mm)),
    menu: () => [-1.3, 0, 1.3].forEach(v => (g.moveTo(-1.7 * mm, v * mm), g.lineTo(1.7 * mm, v * mm))),
    list: () => [-1.3, 0, 1.3].forEach(v => (g.moveTo(-1.8 * mm, v * mm), g.lineTo(-1.6 * mm, v * mm), g.moveTo(-0.7 * mm, v * mm), g.lineTo(1.9 * mm, v * mm))),
    rewind: () => [-1.9, 0.1].forEach(v => (g.moveTo((v + 1.7) * mm, -1.4 * mm), g.lineTo(v * mm, 0), g.lineTo((v + 1.7) * mm, 1.4 * mm), g.closePath())),
    forward: () => [1.9, -0.1].forEach(v => (g.moveTo((v - 1.7) * mm, -1.4 * mm), g.lineTo(v * mm, 0), g.lineTo((v - 1.7) * mm, 1.4 * mm), g.closePath())),
    play: () => (g.moveTo(-1.9 * mm, -1.5 * mm), g.lineTo(0.2 * mm, 0), g.lineTo(-1.9 * mm, 1.5 * mm), g.closePath(), g.moveTo(1 * mm, -1.4 * mm), g.lineTo(1 * mm, 1.4 * mm), g.moveTo(2 * mm, -1.4 * mm), g.lineTo(2 * mm, 1.4 * mm))
  };
  KEYS.forEach(([x, y, , , name]) => {
    g.save();
    g.translate((x / WIDE + 0.5) * c.width, (0.5 - y / LONG) * c.height);
    if (name[0] === '#') {
      g.fillStyle = name;
      g.fillRect(-4.4 * mm, -2.7 * mm, 8.8 * mm, 5.4 * mm);
      return g.restore();
    }
    if (name === 'power') {
      g.fillStyle = '#b3221f';
      g.fillRect(-5 * mm, -5 * mm, 10 * mm, 10 * mm);
      g.fillStyle = '#fff';
    }
    g.lineWidth = 0.36 * mm;
    g.lineJoin = g.lineCap = 'round';
    g.font = `600 ${name.length === 1 ? 4.4 * mm : 2.1 * mm}px system-ui, sans-serif`;
    g.beginPath();
    if (sign[name]) (sign[name](), g.stroke());
    else g.fillText(name.length > 1 ? name.toUpperCase() : name, 0, 0.2 * mm);
    g.restore();
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};

// Printed on it: OK above, the maker's name below.
const brand = () => {
  const c = document.createElement('canvas');
  [c.width, c.height] = [512, 512];
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '700 170px system-ui, sans-serif';
  g.fillText('OK', 256, 132);
  g.font = '600 74px system-ui, sans-serif';
  g.letterSpacing = '14px';
  g.fillText('ALELUIA', 262, 384);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};

// The remote itself, also the one that lies on the sofa: along +y, buttons on +z.
export function buildRemote() {
  const body = new THREE.MeshStandardMaterial({ color: '#1d1e22', roughness: 1 });
  const key = new THREE.MeshStandardMaterial({ color: '#33363d', roughness: 0.42, metalness: 0.25 });
  const led = new THREE.MeshBasicMaterial({ color: '#2a0d0d', toneMapped: false });
  const materials = [body, key, led];

  const remote = new THREE.Group();
  const sheet = remoteFace();
  body.bumpMap = body.roughnessMap = grain();
  body.bumpScale = 0.6;
  const rubber = new THREE.MeshStandardMaterial({ map: sheet, color: '#a8a8a8', roughness: 0.62 });
  const plate = new THREE.MeshPhysicalMaterial({ color: '#08090b', roughness: 0.16, clearcoat: 0.6, clearcoatRoughness: 0.08 });
  const print = new THREE.MeshBasicMaterial({ map: brand(), transparent: true, depthWrite: false, color: '#9aa0a8' });
  const lens = new THREE.MeshPhysicalMaterial({ color: '#1a0508', roughness: 0.08 });
  materials.push(rubber, plate, print, lens);
  remote.add(new THREE.Mesh(remoteBody(), body));
  const add = (geometry, material, x, y, z) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(M(x), M(y), M(z));
    remote.add(mesh);
    return mesh;
  };
  const pill = (w, h, r, depth, bevel) => {
    const s = new THREE.Shape();
    const [x, y] = [w / 2 - bevel, h / 2 - bevel];
    const c = Math.min(r, x, y);
    s.moveTo(-x + c, -y).lineTo(x - c, -y).absarc(x - c, -y + c, c, -Math.PI / 2, 0).lineTo(x, y - c).absarc(x - c, y - c, c, 0, Math.PI / 2).lineTo(-x + c, y).absarc(-x + c, y - c, c, Math.PI / 2, Math.PI).lineTo(-x, -y + c).absarc(-x + c, -y + c, c, Math.PI, Math.PI * 1.5);
    return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 12 });
  };
  // The glossy face let into the matt body, a hair proud of it, and the rubber keys through it.
  const FACE = 0.0081;
  add(pill(WIDE - 0.0034, LONG - 0.0034, 0.0095, 0.0012, 0.0003).scale(M(1), M(1), M(1)), plate, 0, 0, FACE - 0.0015);
  KEYS.forEach(([x, y, w, h, , r = Math.min(w, h) / 2]) => {
    const g = pill(w, h, r, 0.0006, 0.0005);
    const [p, n, uv] = [g.attributes.position, g.attributes.normal, g.attributes.uv];
    // (Where each key is on the sheet of signs is where it is on the face; their tops a little domed.)
    for (let i = 0; i < p.count; i++) {
      uv.setXY(i, (p.getX(i) + x) / WIDE + 0.5, (p.getY(i) + y) / LONG + 0.5);
      if (n.getZ(i) > 0.9) n.setXYZ(i, (p.getX(i) / w) * 0.5, (p.getY(i) / h) * 0.5, 1);
    }
    n.needsUpdate = true;
    g.normalizeNormals();
    add(g.scale(M(1), M(1), M(1)), rubber, x, y, FACE - 0.0001);
  });
  // The wheel: a satin ring to tilt four ways, OK in the middle.
  const ring = [[0.0066, 0], [0.0066, 0.0012], [0.0072, 0.0017], [0.0098, 0.0013], [0.0122, 0.0017], [0.0127, 0.0012], [0.0127, 0]].reverse().map(([r, z]) => new THREE.Vector2(M(r), M(z)));
  add(new THREE.LatheGeometry(ring, 72), key, 0, WHEEL, FACE - 0.0002).rotation.x = Math.PI / 2;
  const middle = [[0, 0.0011], [0.0044, 0.0013], [0.0058, 0.0012], [0.0061, 0.0008], [0.0061, 0]].map(([r, z]) => new THREE.Vector2(M(r), M(z)));
  add(new THREE.LatheGeometry(middle, 48), key, 0, WHEEL, FACE - 0.0002).rotation.x = Math.PI / 2;
  const flat = (w, h, u, x, y, z) => {
    const g = new THREE.PlaneGeometry(M(w), M(h));
    const uv = g.attributes.uv;
    for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i), u[0] + (u[1] - u[0]) * uv.getY(i));
    add(g, print, x, y, z);
  };
  flat(0.008, 0.004, [0.5, 1], 0, WHEEL, FACE + 0.00125);
  flat(0.024, 0.012, [0, 0.5], 0, -0.0755, FACE + 0.00012);
  // The window at its front, the LED behind it.
  add(new THREE.SphereGeometry(M(0.0058), 24, 16).scale(1, 0.45, 0.62), lens, 0, LONG / 2 - 0.0012, 0.001);
  add(new THREE.SphereGeometry(M(0.0021), 14, 10), led, 0, LONG / 2 + 0.0008, 0.001);

  return {
    remote,
    led,
    dispose() {
      remote.traverse(o => o.geometry?.dispose());
      materials.forEach(m => {
        m.map?.dispose();
        m.bumpMap?.dispose();
        m.dispose();
      });
    }
  };
}

export function buildRemoteRig() {
  const root = new THREE.Group();
  root.visible = false;
  const { remote, led, dispose } = buildRemote();
  root.add(remote);

  // The hand: its mesh is fetched when first asked for.
  let hand = null;
  let asked = null;
  let gone = false;
  const ensureHand = () =>
    (asked ??= buildRealHand(HOLDING)
      .then(built => {
        if (gone) return built.dispose();
        hand = built;
        const z = new THREE.Vector3(...GRIP.fingers).normalize().negate();
        const y = new THREE.Vector3(...GRIP.palm);
        y.addScaledVector(z, -y.dot(z)).normalize();
        hand.group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(y, z), y, z));
        hand.group.position.set(...GRIP.wrist.map(M));
        hand.group.scale.setScalar(M(1));
        hand.group.traverse(o => o.layers.set(root.userData.layer ?? 0));
        remote.add(hand.group);
        // (The remote as a box in the hand's axes, for the shade it throws on the palm and fingers.)
        const back = hand.group.quaternion.clone();
        const at = new THREE.Vector3(...GRIP.wrist);
        const v = new THREE.Vector3();
        hand.shade(p => {
          v.copy(p).applyQuaternion(back).add(at);
          const [x, y, z] = [Math.abs(v.x) - WIDE / 2 + 0.005, Math.abs(v.y) - LONG / 2 + 0.005, Math.abs(v.z) - 0.0035];
          return Math.hypot(Math.max(x, 0), Math.max(y, 0), Math.max(z, 0)) + Math.min(0, Math.max(x, y, z)) - 0.005;
        });
      })
      .catch(error => console.warn(error)));
  const elbow = new THREE.Vector3();

  const state = { phase: 'idle', t: 0, holding: false, onDone: null, pressAt: -9 };
  const set = phase => {
    state.phase = phase;
    state.t = 0;
  };
  const lerp = (a, b, t) => {
    remote.position.lerpVectors(a.position, b.position, t);
    remote.quaternion.slerpQuaternions(a.quaternion, b.quaternion, t);
  };

  return {
    root,
    get holding() {
      return state.holding;
    },
    // Build the hand ahead of time (when the page is idle).
    prepare: ensureHand,
    // Draw everything on this layer (the camera's own, so mirrors don't show it).
    setLayer(layer) {
      root.userData.layer = layer;
      root.traverse(o => o.layers.set(layer));
    },
    pickUp() {
      if (state.holding) return;
      ensureHand();
      state.holding = true;
      root.visible = true;
      set('take');
    },
    // A button pressed: the hand jabs a little, the LED blinks.
    press(time) {
      if (!state.holding) return;
      state.pressAt = time;
    },
    putBack(onDone) {
      if (!state.holding || state.phase === 'away') return;
      state.onDone = onDone;
      set('away');
    },
    update(dt, time) {
      if (!root.visible) return;
      state.t += dt;
      const t = state.t;
      if (state.phase === 'take') {
        lerp(BELOW, HOLD, ease(t / 0.45));
        if (t >= 0.45) set('hold');
      } else if (state.phase === 'hold') {
        remote.position.copy(HOLD.position);
        remote.quaternion.copy(HOLD.quaternion);
        remote.position.y += Math.sin(time * 1.6) * 0.0018;
        remote.position.x += Math.sin(time * 0.8) * 0.001;
      } else if (state.phase === 'away') {
        lerp(HOLD, BELOW, ease(t / 0.35));
        if (t >= 0.35) {
          root.visible = false;
          state.holding = false;
          const done = state.onDone;
          state.onDone = null;
          set('idle');
          done?.();
          return;
        }
      }
      // The press: forwards and back in 0.18 s; the LED lit for a moment.
      const p = time - state.pressAt;
      if (p < 0.18) remote.translateY(Math.sin((p / 0.18) * Math.PI) * 0.012);
      led.color.set(p < 0.25 && Math.floor(p * 40) % 2 === 0 ? '#ff4040' : '#2a0d0d');
      if (hand) {
        // Fingers open to take it and close round it; the thumb goes down on the button.
        const open = state.phase === 'take' ? -0.7 * (1 - ease(t / 0.4)) : state.phase === 'away' ? -0.5 * ease(t / 0.35) : 0;
        const thumb = p < 0.22 ? Math.sin((p / 0.22) * Math.PI) * 0.35 : 0;
        hand.curl(open + 0.015 * Math.sin(time * 1.3), open * 0.6 + thumb);
        root.updateWorldMatrix(true, true);
        hand.reach(hand.group.worldToLocal(root.localToWorld(elbow.copy(ELBOW))));
      }
    },
    dispose() {
      gone = true;
      hand?.dispose();
      dispose();
    }
  };
}
