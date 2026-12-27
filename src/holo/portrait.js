import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { block, canvasTexture, disc, metric } from './kit';

// Ricardo's portrait on the shelf, framed as a framer does it: four lengths of moulding cut at 45° and glued,
// a mount of thick white card with its window cut on the bevel, the print behind it, glass before it, and at
// the back a board held by turn-clips and the strut it leans on. Metres; it stands on y = 0, facing +z.
const PRINT = [0.24, 0.32]; // what shows of the print
const CARD = 0.03; // the mount round it
const DEEP = 0.0022; // the card's thickness
// The moulding, cut through: [out from the inner edge, forwards], from the rebate round the front to the back.
const MOULDING = [
  [0, 0.003], [0, 0.0098], [0.0006, 0.0112], [0.002, 0.0118], [0.0034, 0.0114], [0.0042, 0.0102], [0.005, 0.0099], [0.0062, 0.0108],
  [0.0085, 0.0136], [0.0112, 0.0157], [0.0142, 0.0168], [0.017, 0.0166], [0.0189, 0.0153], [0.0199, 0.0132], [0.02, 0.0112], [0.02, -0.0085], [0.0192, -0.0095], [0.004, -0.0095]
];

// One picture's rim, all round, in four pieces whose grain runs along each.
const mitred = (w, h) => {
  const position = [];
  const uv = [];
  let round = 0;
  const run = MOULDING.map(([u, z], i) => (round += i ? Math.hypot(u - MOULDING[i - 1][0], z - MOULDING[i - 1][1]) : 0));
  for (let side = 0; side < 4; side++) {
    const flat = side % 2 === 0; // (bottom and top; the others stand)
    const [along, across] = flat ? [w / 2, h / 2] : [h / 2, w / 2];
    const turn = (side * Math.PI) / 2;
    const [c, s] = [Math.round(Math.cos(turn)), Math.round(Math.sin(turn))];
    const at = (i, end) => {
      const [u, z] = MOULDING[i];
      const x = end * (along + u);
      const y = -(across + u);
      position.push(x * c - y * s, x * s + y * c, z);
      // (Each length from another part of the plank.)
      uv.push(x + side * 0.73, run[i] + side * 0.217);
    };
    for (let i = 0; i + 1 < MOULDING.length; i++) [[i, -1], [i, 1], [i + 1, 1], [i, -1], [i + 1, 1], [i + 1, -1]].reverse().forEach(p => at(...p));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return toCreasedNormals(g, 0.7);
};

export function buildPortrait(kit, url) {
  const { mats, std, basic, tex } = kit;
  const root = new THREE.Group();
  const lean = new THREE.Group();
  root.add(lean);
  const put = (geometry, material, x = 0, y = 0, z = 0, parent = lean) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const [pw, ph] = PRINT;
  const [w, h] = [pw + 2 * CARD, ph + 2 * CARD];
  const rim = 0.02;
  const mid = h / 2 + rim;
  lean.rotation.x = -0.17;
  lean.position.y = 0.0095 * Math.sin(0.17);

  // Oak, stained black and waxed: the grain still shows in the light.
  const oak = std({ color: '#3a332d', metalness: 0, roughness: 0.82, map: mats.walnut.map, roughnessMap: mats.walnut.roughnessMap, normalMap: mats.walnut.normalMap, normalScale: new THREE.Vector2(0.55, 0.55) });
  put(mitred(w, h), oak, 0, mid);
  // The hairline where two lengths meet.
  const cut = basic({ color: '#050404' });
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sy]) => {
    const points = MOULDING.slice(1, 15);
    const p = [];
    points.forEach(([u, z], i) => {
      if (!i) return;
      const [u0, z0] = points[i - 1];
      const t = 0.00011;
      const v = (a, b, k) => [sx * (w / 2 + a) + sx * k * t, mid + sy * (h / 2 + a) - sy * k * t, b + 0.00008];
      const [a, b, c, d] = [v(u0, z0, -1), v(u0, z0, 1), v(u, z, 1), v(u, z, -1)];
      p.push(...(sx * sy > 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c]).flat());
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.computeVertexNormals();
    put(g, cut).castShadow = false;
  });

  // The mount: soft white card, faintly toothed; its core, whiter, shows in the slanting cut.
  const tooth = tex(
    canvasTexture(256, 256, (g, s) => {
      const d = g.createImageData(s, s);
      let seed = 7;
      for (let i = 0; i < s * s; i++) {
        seed = (seed * 16807) % 2147483647;
        const v = 243 + (seed % 9);
        d.data.set([v, v, v, 255], i * 4);
      }
      g.putImageData(d, 0, 0);
    })
  );
  tooth.wrapS = tooth.wrapT = THREE.RepeatWrapping;
  tooth.repeat.set(9, 9);
  const card = new THREE.Shape([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y]) => new THREE.Vector2(x * 1.004, y * 1.004)));
  card.holes.push(new THREE.Path([[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([x, y]) => new THREE.Vector2(x * (pw / 2 + DEEP), y * (ph / 2 + DEEP)))));
  put(metric(new THREE.ShapeGeometry(card)), std({ color: '#ded9cf', metalness: 0, roughness: 0.96, map: tooth }), 0, mid, DEEP);
  const slope = [];
  [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]].forEach(([ax, ay, bx, by]) => {
    const out = (x, y) => [x * (pw / 2 + DEEP), y * (ph / 2 + DEEP), DEEP];
    const into = (x, y) => [(x * pw) / 2, (y * ph) / 2, 0.0002];
    const [a, b, c, d] = [out(ax, ay), out(bx, by), into(bx, by), into(ax, ay)];
    slope.push(...a, ...b, ...c, ...a, ...c, ...d);
  });
  const bevel = new THREE.BufferGeometry();
  bevel.setAttribute('position', new THREE.Float32BufferAttribute(slope, 3));
  bevel.computeVertexNormals();
  put(bevel, std({ color: '#f7f5f0', metalness: 0, roughness: 0.9 }), 0, mid);

  // The print, on satin paper.
  const picture = tex(new THREE.TextureLoader().load(url));
  picture.colorSpace = THREE.SRGBColorSpace;
  picture.anisotropy = 16;
  put(new THREE.PlaneGeometry(pw + 0.002, ph + 0.002), std({ color: '#efece6', metalness: 0, roughness: 0.5, map: picture }), 0, mid, 0.0001);
  // What the moulding shades of the mount, and the mount of the print: light comes from above.
  const dim = (W, H, reach, much) => {
    const at = 1024 / Math.max(W, H);
    const shade = tex(
      canvasTexture(Math.round(W * at), Math.round(H * at), (g, cw, ch) => {
        const strip = (x0, y0, x1, y1, a) => {
          const s = g.createLinearGradient(x0, y0, x1, y1);
          [[0, 1], [0.25, 0.55], [0.55, 0.2], [1, 0]].forEach(([k, v]) => s.addColorStop(k, `rgba(14,10,6,${a * v})`));
          g.fillStyle = s;
          g.fillRect(0, 0, cw, ch);
        };
        const r = reach * at;
        strip(0, 0, 0, r * 1.7, much);
        strip(0, 0, r, 0, much * 0.6);
        strip(cw, 0, cw - r, 0, much * 0.6);
        strip(0, ch, 0, ch - r * 0.5, much * 0.4);
      })
    );
    return basic({ map: shade, transparent: true, depthWrite: false });
  };
  const quiet = m => ((m.castShadow = m.receiveShadow = false), m);
  quiet(put(new THREE.PlaneGeometry(pw, ph), dim(pw, ph, 0.004, 0.5), 0, mid, 0.0004)).renderOrder = 1;
  quiet(put(new THREE.PlaneGeometry(w, h), dim(w, h, 0.012, 0.55), 0, mid, DEEP + 0.0002)).renderOrder = 2;
  // The glass (a framer's, treated: it shines little) only adds what it gives back to what lies behind.
  const glass = std({ color: '#000000', metalness: 0, roughness: 0.06, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  const before = quiet(put(new THREE.PlaneGeometry(w, h), glass, 0, mid, 0.0052));
  before.renderOrder = 3;
  before.userData.solid = true;
  root.userData.glass = before;

  // The back.
  const board = std({ color: '#5b4630', metalness: 0, roughness: 0.95 });
  put(block(w + 0.006, h + 0.006, 0.003, 0.0004), board, 0, mid, -0.0045);
  [[-1, -0.6], [1, -0.6], [-1, 0.6], [1, 0.6], [-0.5, 1], [0.5, 1]].forEach(([x, y]) => {
    const side = Math.abs(x) === 1;
    const [cx, cy] = [side ? x * (w / 2 + 0.004) : x * (w / 2), mid + (side ? y * (h / 2) : y * (h / 2 + 0.004))];
    put(block(side ? 0.022 : 0.007, side ? 0.007 : 0.022, 0.0008, 0.0002), mats.gold, cx, cy, -0.0104);
    put(disc(0.0022, 0.0012, 0.0004, 16).rotateX(-Math.PI / 2), mats.chrome, cx + (side ? x * 0.007 : 0), cy + (side ? 0 : 0.007), -0.0106);
  });
  // The strut, covered in black velvet, hinged near the top and splayed until it stands.
  const velvet = std({ color: '#121113', metalness: 0, roughness: 1 });
  const leg = new THREE.Group();
  const [hinge, splay] = [0.27, 0.42];
  leg.position.set(0, hinge, -0.0105);
  leg.rotation.x = splay;
  lean.add(leg);
  const long = (hinge * Math.cos(0.17)) / Math.cos(splay - 0.17);
  const cutOut = new THREE.Shape([[-0.018, 0], [0.018, 0], [0.034, -long], [-0.034, -long]].map(([x, y]) => new THREE.Vector2(x, y)));
  put(metric(new THREE.ExtrudeGeometry(cutOut, { depth: 0.0025, bevelEnabled: true, bevelThickness: 0.0004, bevelSize: 0.0004, bevelSegments: 1 })), velvet, 0, 0, -0.003, leg);
  put(block(0.038, 0.014, 0.0014, 0.0004), mats.gold, 0, 0.003, -0.0034, leg);
  return root;
}
