import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { patch } from './scan';
import { onLang, speaks } from '../i18n';
import { byTier, isHigh, isLow } from '../lib/tier';

// The workshop's kit: machined shapes, real materials and socket-head screws, all in metres. The arms,
// the bench, the suits, the reactor and the hologram table are put together from it.

export const seeded = seed => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

// (On a phone no painted picture has more than so many points: it is laid out as ever, on a smaller sheet.)
const POINTS = byTier(Infinity, Infinity, 768 * 768, 512 * 512);
export const shrunk = (g, k) => {
  const { setTransform, reset } = g;
  g.setTransform = (a, b, c, d, e, f) => setTransform.call(g, a * k, b * k, c * k, d * k, e * k, f * k);
  g.reset = () => (reset?.call(g), g.setTransform(1, 0, 0, 1, 0, 0));
  g.setTransform(1, 0, 0, 1, 0, 0);
};

// (stays: something else is painted on it later on.)
export const canvasTexture = (width, height, paint, colour = true, stays = false) => {
  const canvas = document.createElement('canvas');
  const k = Math.min(1, Math.sqrt(POINTS / (width * height)));
  const lay = () => {
    canvas.width = k < 1 ? Math.round(width * k) : width;
    canvas.height = k < 1 ? Math.round(height * k) : height;
  };
  const texture = new THREE.CanvasTexture(canvas);
  if (colour) texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  // The weaker machines paint it when the card asks for it, and don't keep it once the card has it (there are hundreds,
  // and each would be there twice over). Asked for again, it is painted again.
  if (!isHigh && !stays) {
    canvas.width = canvas.height = 0;
    let g = null;
    let away = 0;
    let words = false;
    Object.defineProperty(texture.source, 'data', {
      configurable: true,
      get() {
        if (!canvas.width) {
          lay();
          if (g) g.setTransform(1, 0, 0, 1, 0, 0);
          else (g = canvas.getContext('2d')), k < 1 && shrunk(g, k);
          words = speaks(() => paint(g, width, height));
        }
        window.clearTimeout(away);
        away = window.setTimeout(() => (canvas.width = canvas.height = 0), 600);
        return canvas;
      },
      set() {}
    });
    onLang(() => words && (texture.needsUpdate = true));
    return texture;
  }
  lay();
  const g = canvas.getContext('2d');
  if (k < 1) shrunk(g, k);
  // (What has words on it is painted again in the other language.)
  if (speaks(() => paint(g, width, height)))
    onLang(() => {
      g.reset?.();
      paint(g, width, height);
      texture.needsUpdate = true;
    });
  return texture;
};

// Texture coordinates in metres, seen square on from whichever side a face looks to (so the photographed
// surfaces keep their real scale on every part, whatever its shape).
export const metric = geometry => {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  if (!g.attributes.normal) g.computeVertexNormals();
  const p = g.attributes.position;
  const uv = new Float32Array(p.count * 2);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i);
    b.fromBufferAttribute(p, i + 1).sub(a);
    c.fromBufferAttribute(p, i + 2).sub(a);
    b.cross(c);
    const [x, y, z] = [Math.abs(b.x), Math.abs(b.y), Math.abs(b.z)];
    for (let k = 0; k < 3; k++) {
      const n = i + k;
      const [px, py, pz] = [p.getX(n), p.getY(n), p.getZ(n)];
      const [u, v] = y > x && y > z ? [px, pz] : x > z ? [pz, py] : [px, py];
      uv[n * 2] = u + 0.37;
      uv[n * 2 + 1] = v + 0.19;
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
};

// The same shape is asked for over and over (a screw, a spacer, a rail): it is worked out once, then copied.
const known = new Map();
const copied = from => {
  const g = new THREE.BufferGeometry();
  Object.entries(from.attributes).forEach(([name, a]) => g.setAttribute(name, new THREE.BufferAttribute(a.array.slice(), a.itemSize, a.normalized)));
  if (from.index) g.setIndex(new THREE.BufferAttribute(from.index.array.slice(), 1));
  return g;
};
const once = (name, make) => (...asked) => {
  const key = `${name}${JSON.stringify(asked)}`;
  if (!known.has(key)) known.set(key, make(...asked));
  return copied(known.get(key));
};
/** All is built: the shapes kept for copying can go. */
export const forgetShapes = () => known.clear();

// How finely round things are made: on a good card just as they were drawn; on the others no finer than can be told
// from close by. `slip`: how far a facet may stray from the true curve (metres). (Never under a dozen: `crease` would
// take their joints for edges.)
const slip = byTier(0, 0.00012, 0.0004);
const around = (r, segments) => (isHigh ? segments : Math.min(segments, Math.max(12, Math.ceil(Math.PI / Math.acos(1 - Math.min(1, slip / Math.max(r, 1e-6)))))));
// (The steps of an edge that is broken by `r`: the smallest take one, and on a phone none.)
const steps = (r, s) => (isHigh || r >= byTier(0, 0.006, 0.014) ? s : isLow && r < 0.0016 ? 0 : Math.min(s, 1));

// --- Shapes ---------------------------------------------------------------------------------------------
const crease = (geometry, angle = 0.55) => toCreasedNormals(geometry, angle);
// Turned on a lathe: profile [[radius, y], …] from the bottom up, edges kept crisp.
const lathed = (profile, segments = 48) => metric(crease(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(Math.max(r, 1e-5), y)), around(Math.max(...profile.map(([r]) => r)), segments))));
export const turned = once('lathe', lathed);
// A cylinder standing on y = 0 with chamfered edges.
export const disc = (r, h, c = 0.0015, segments = 48) => turned([[0, 0], [r - c, 0], [r, c], [r, h - c], [r - c, h], [0, h]], segments);
// The same, lying along x and centred.
export const axle = (r, length, c = 0.0015, segments = 40) => disc(r, length, c, segments).translate(0, -length / 2, 0).rotateZ(-Math.PI / 2);
export const ringOf = (R, r, h, c = 0.001, segments = 48) => turned([[r, 0], [R - c, 0], [R, c], [R, h - c], [R - c, h], [r, h], [r, 0]], segments);
const boxed = (w, h, d, r = 0.004, s = 2) => {
  const n = steps(r, s);
  return metric(n ? new RoundedBoxGeometry(w, h, d, n, Math.min(r, w / 2.01, h / 2.01, d / 2.01)) : new THREE.BoxGeometry(w, h, d));
};
export const block = once('box', boxed);
// A plate cut from a drawing (THREE.Shape), `thick` deep and centred, edges broken.
export const plate = (shape, thick, bevel = 0.001, curveSegments = 24) => {
  const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(1e-4, thick - bevel * 2), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: steps(bevel, 2) || 1, curveSegments: isHigh ? curveSegments : Math.ceil(curveSegments * byTier(1, 0.6, 0.4)) });
  return metric(g.translate(0, 0, -Math.max(1e-4, thick - bevel * 2) / 2));
};
// A plate drawn as (z, y), standing in the arm's plane.
export const cheek = (shape, thick, bevel) => plate(shape, thick, bevel).rotateY(-Math.PI / 2);
export const hole = (shape, x, y, r) => {
  const path = new THREE.Path();
  path.absarc(x, y, r, 0, Math.PI * 2, true);
  shape.holes.push(path);
  return shape;
};
export const slotHole = (shape, points) => {
  const path = new THREE.Path();
  // Rounded corners: each corner cut by a curve.
  const n = points.length;
  points.forEach(([x, y], i) => {
    const [px, py] = points[(i + n - 1) % n];
    const [nx, ny] = points[(i + 1) % n];
    const k = 0.22;
    const ax = x + (px - x) * k;
    const ay = y + (py - y) * k;
    if (i) path.lineTo(ax, ay);
    else path.moveTo(ax, ay);
    path.quadraticCurveTo(x, y, x + (nx - x) * k, y + (ny - y) * k);
  });
  path.closePath();
  shape.holes.push(path);
  return shape;
};
// A spur gear (pitch radius r), lying in xy, centred on z.
export const gear = (teeth, r, thick, bore = r * 0.3, lighten = 0) => {
  const m = (2 * r) / teeth;
  const tip = r + m * 0.95;
  const root = r - m * 1.15;
  const shape = new THREE.Shape();
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * Math.PI * 2;
    const p = (Math.PI * 2) / teeth;
    [[root, -0.32], [r, -0.25], [tip, -0.11], [tip, 0.11], [r, 0.25], [root, 0.32]].forEach(([rad, f], k) => {
      const x = Math.cos(a + f * p) * rad;
      const y = Math.sin(a + f * p) * rad;
      if (i || k) shape.lineTo(x, y);
      else shape.moveTo(x, y);
    });
  }
  shape.closePath();
  hole(shape, 0, 0, bore);
  for (let k = 0; k < lighten; k++) {
    const a = (k / lighten) * Math.PI * 2;
    hole(shape, Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, r * 0.17);
  }
  return plate(shape, thick, Math.min(0.0006, thick / 6), 12);
};
const spline = (sections, t) => {
  const f = t * (sections.length - 1);
  const i = Math.min(sections.length - 2, Math.floor(f));
  const u = f - i;
  const at = k => sections[Math.min(sections.length - 1, Math.max(0, k))];
  return at(0).map((_, c) => {
    const [a, b, d, e] = [at(i - 1)[c], at(i)[c], at(i + 1)[c], at(i + 2)[c]];
    return 0.5 * (2 * b + (d - a) * u + (2 * a - 5 * b + 4 * d - e) * u * u + (3 * b - a - 3 * d + e) * u * u * u);
  });
};
// A shell through `sections` [y, x, z, rx, rz] between two angles (0 = +x, π/2 = front), `thick` proud
// of them. `n`: how square it is (2 = an ellipse).
export const shell = (sections, from, to, thick, { n = 2.4, rows = 14, cols = 18, trim = 0 } = {}) => {
  const point = (u, v, off) => {
    const [y, cx, cz, rx, rz] = spline(sections, v);
    // Corners cut: the plate narrows a little at its top and bottom.
    const cut = trim * Math.max(0, Math.abs(v - 0.5) * 2 - 0.7) * 3.3;
    const a = from + cut + (to - from - 2 * cut) * u;
    const c = Math.cos(a);
    const s = Math.sin(a);
    return [cx + Math.sign(c) * Math.abs(c) ** (2 / n) * (rx + off), y, cz + Math.sign(s) * Math.abs(s) ** (2 / n) * (rz + off)];
  };
  const tri = [];
  const nor = [];
  const quad = (a, b, c, d, na, nb, nc, nd) => {
    tri.push(...a, ...b, ...c, ...a, ...c, ...d);
    nor.push(...na, ...nb, ...nc, ...na, ...nc, ...nd);
  };
  const normal = (u, v, off, flip) => {
    const e = 1e-3;
    const p = new THREE.Vector3(...point(Math.min(1, u + e), v, off)).sub(new THREE.Vector3(...point(Math.max(0, u - e), v, off)));
    const q = new THREE.Vector3(...point(u, Math.min(1, v + e), off)).sub(new THREE.Vector3(...point(u, Math.max(0, v - e), off)));
    const m = q.cross(p).normalize().multiplyScalar(flip);
    return [m.x, m.y, m.z];
  };
  const flat = (a, b, c) => {
    const m = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)).cross(new THREE.Vector3(...c).sub(new THREE.Vector3(...a))).normalize();
    return [m.x, m.y, m.z];
  };
  const edge = (a, b, c, d) => {
    const m = flat(a, b, c);
    quad(a, b, c, d, m, m, m, m);
  };
  const B = 0.0025; // the plates' edges are broken
  const off = (u, v) => thick - (Math.min(u, 1 - u) * cols < 0.5 || Math.min(v, 1 - v) * rows < 0.5 ? B : 0);
  const U = Array.from({ length: cols + 1 }, (_, i) => i / cols);
  const V = Array.from({ length: rows + 1 }, (_, i) => i / rows);
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const q = [[U[i], V[j]], [U[i], V[j + 1]], [U[i + 1], V[j + 1]], [U[i + 1], V[j]]];
      quad(...q.map(([u, v]) => point(u, v, off(u, v))), ...q.map(([u, v]) => normal(u, v, thick, 1)));
    }
    edge(point(0, V[j], 0), point(0, V[j + 1], 0), point(0, V[j + 1], thick - B), point(0, V[j], thick - B));
    edge(point(1, V[j], thick - B), point(1, V[j + 1], thick - B), point(1, V[j + 1], 0), point(1, V[j], 0));
  }
  for (let i = 0; i < cols; i++) {
    edge(point(U[i], 1, thick - B), point(U[i], 1, 0), point(U[i + 1], 1, 0), point(U[i + 1], 1, thick - B));
    edge(point(U[i], 0, 0), point(U[i], 0, thick - B), point(U[i + 1], 0, thick - B), point(U[i + 1], 0, 0));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(tri, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return metric(g);
};
// Upholstery: a rounded block w x h x d, its front (+z) filled out by `crown` and drawn in along seams at
// the heights `seams` (and `across`, at those x).
export const pad = (w, h, d, { r = Math.min(w, h, d) * 0.45, crown = d * 0.18, seams = [], across = [], tuck = 0.012 } = {}) => {
  const step = (size, n) => Math.max(6, Math.min(56, Math.round(size / n)));
  const g = new THREE.BoxGeometry(w, h, d, step(w, across.length ? 0.008 : 0.02), step(h, seams.length ? 0.006 : 0.02), 8);
  const p = g.attributes.position;
  const q = new THREE.Vector3();
  const inner = new THREE.Vector3();
  const clamp = (v, m) => Math.min(m, Math.max(-m, v));
  for (let i = 0; i < p.count; i++) {
    q.fromBufferAttribute(p, i);
    const [x, y] = [q.x / (w / 2), q.y / (h / 2)];
    inner.set(clamp(q.x, w / 2 - r), clamp(q.y, h / 2 - r), clamp(q.z, d / 2 - r));
    q.sub(inner);
    if (q.lengthSq() > 1e-12) q.setLength(r);
    q.add(inner);
    if (q.z > 0) {
      const k = Math.min(1, q.z / (d / 2));
      q.z += k * crown * Math.sqrt(Math.max(0, (1 - x * x) * (1 - y * y)));
      seams.forEach(at => (q.z -= k * tuck * Math.exp(-(((q.y - at) / 0.0085) ** 2)) + k * tuck * 0.5 * Math.exp(-(((q.y - at) / 0.03) ** 2))));
      across.forEach(at => (q.z -= k * tuck * Math.exp(-(((q.x - at) / 0.0095) ** 2)) + k * tuck * 0.5 * Math.exp(-(((q.x - at) / 0.034) ** 2))));
    }
    p.setXYZ(i, q.x, q.y, q.z);
  }
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  const smooth = mergeVertices(g, 1e-5);
  smooth.computeVertexNormals();
  return metric(smooth);
};
// Stitching: thread in short lengths along a line of points.
export const stitches = (points, pitch = 0.007, r = 0.0007) => {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
  const n = Math.max(2, Math.round(curve.getLength() / pitch));
  const list = [];
  const up = new THREE.Vector3(0, 1, 0);
  const turn = new THREE.Quaternion();
  for (let i = 0; i < n; i++) {
    const g = new THREE.CapsuleGeometry(r, pitch * 0.55, 1, 5).toNonIndexed();
    g.applyQuaternion(turn.setFromUnitVectors(up, curve.getTangentAt((i + 0.5) / n)));
    const at = curve.getPointAt((i + 0.5) / n);
    list.push(g.translate(at.x, at.y, at.z));
  }
  return mergeGeometries(list);
};
export const tube = (points, r, segments = 24, radial = 10) => metric(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), segments, r, isHigh ? radial : Math.min(radial, r < 0.004 ? 6 : 8), false));
// A curved armour plate: a piece `sweep` wide (radians, centred on angle `at`) of a ring, from y0 to y1.
export const armour = (R, r, y0, y1, at, sweep, bevel = 0.0009) => {
  const s = new THREE.Shape();
  s.absarc(0, 0, R, at - sweep / 2, at + sweep / 2, false);
  s.absarc(0, 0, r, at + sweep / 2, at - sweep / 2, true);
  s.closePath();
  return plate(s, y1 - y0, bevel, 20).rotateX(-Math.PI / 2).translate(0, (y0 + y1) / 2, 0);
};

// --- Screws ---------------------------------------------------------------------------------------------
// Socket-head cap screws of head radius 1 (scaled by each instance): the head stands on y = 0 with its
// hexagon in it; the threaded shank goes down from there (only seen once unscrewed).
const HEX = 0.56;
export const screwHead = () => {
  const ring = new THREE.Shape();
  ring.absarc(0, 0, 1, 0, Math.PI * 2, false);
  const hex = new THREE.Path();
  for (let k = 0; k <= 6; k++) hex[k ? 'lineTo' : 'moveTo'](Math.cos((k * Math.PI) / 3) * HEX, -Math.sin((k * Math.PI) / 3) * HEX);
  ring.holes.push(hex);
  const wall = new THREE.ExtrudeGeometry(ring, { depth: 0.95, bevelEnabled: true, bevelSize: 0.1, bevelThickness: 0.1, bevelOffset: -0.1, bevelSegments: 1, curveSegments: byTier(14, 9, 6) }).rotateX(-Math.PI / 2);
  const floor = new THREE.CircleGeometry(HEX * 1.15, 6).rotateX(-Math.PI / 2).translate(0, 0.4, 0).toNonIndexed();
  const tint = (g, v) => g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(v), 3));
  tint(wall, 1);
  tint(floor, 0.12);
  return mergeGeometries([wall, floor]);
};
export const screwShank = () => {
  const profile = [[0, -5.2], [0.35, -5.2]];
  for (let k = 0; k < 13; k++) profile.push([0.44, -5 + k * 0.34], [0.58, -4.83 + k * 0.34]);
  profile.push([0.55, 0], [0, 0]);
  return turned(profile, 10);
};
const UP = new THREE.Vector3(0, 1, 0);
// n screws on a circle of radius R round `centre`, heads towards `axis` ('x', 'y', 'z' or '-x' …).
export const ringOfScrews = (n, R, centre, axis, r, d = 0.08, turn = 0) =>
  Array.from({ length: n }, (_, i) => {
    const a = turn + (i / n) * Math.PI * 2;
    const c = Math.cos(a) * R;
    const s = Math.sin(a) * R;
    const sign = axis.startsWith('-') ? -1 : 1;
    const letter = axis.at(-1);
    const [x, y, z] = centre;
    if (letter === 'x') return { p: [x, y + c, z + s], n: [sign, 0, 0], r, d };
    if (letter === 'y') return { p: [x + c, y, z + s], n: [0, sign, 0], r, d };
    return { p: [x + c, y + s, z], n: [0, 0, sign], r, d };
  });

const v = new THREE.Vector3();
const q = new THREE.Quaternion();
const turnQ = new THREE.Quaternion();
const s3 = new THREE.Vector3();
const m4 = new THREE.Matrix4();
/** A set of screws in one draw call: { heads, shanks, out(k) }, k = 0 driven home … 1 out and away. */
export function screwSet(kit, list) {
  const heads = new THREE.InstancedMesh(kit.screwHead, kit.mats.screw, list.length);
  const shanks = new THREE.InstancedMesh(kit.screwShank, kit.mats.steel, list.length);
  // (A flat washer and a split spring washer under every head, seen once it is out.)
  const washers = new THREE.InstancedMesh(kit.washer, kit.mats.chrome, list.length * 2);
  [heads, shanks, washers].forEach(mesh => {
    mesh.raycast = () => {};
    mesh.frustumCulled = false;
  });
  heads.castShadow = false;
  const base = list.map(({ n }, i) => new THREE.Quaternion().setFromUnitVectors(UP, new THREE.Vector3(...n).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(UP, i * 1.7)));
  const out = k => {
    list.forEach(({ p: at, n, r, d = 0.08, e }, i) => {
      // (e: it also goes along with the part it holds.)
      const p = e ? at.map((c, j) => c + e[j] * k) : at;
      v.set(p[0] + n[0] * d * k, p[1] + n[1] * d * k, p[2] + n[2] * d * k);
      q.copy(base[i]).multiply(turnQ.setFromAxisAngle(UP, k * 26));
      m4.compose(v, q, s3.setScalar(r));
      heads.setMatrixAt(i, m4);
      shanks.setMatrixAt(i, m4);
      [0.62, 0.8].forEach((f, j) => {
        v.set(p[0] + n[0] * (d * k * f), p[1] + n[1] * (d * k * f), p[2] + n[2] * (d * k * f));
        washers.setMatrixAt(i * 2 + j, m4.compose(v, base[i], s3.set(r * (j ? 0.86 : 1.12), r * (j ? 1.7 : 1), r * (j ? 0.86 : 1.12))));
      });
    });
    washers.instanceMatrix.needsUpdate = true;
    heads.instanceMatrix.needsUpdate = shanks.instanceMatrix.needsUpdate = true;
    shanks.visible = washers.visible = k > 0.001;
  };
  out(0);
  return { heads, shanks, washers, out };
}

// --- Fewer draw calls -----------------------------------------------------------------------------------
const plain = geometry => {
  const g = geometry.index ? geometry.toNonIndexed() : copied(geometry);
  Object.keys(g.attributes).forEach(name => ['position', 'normal', 'uv'].includes(name) || g.deleteAttribute(name));
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  g.morphAttributes = {};
  return g;
};
/** One mesh per material out of `items` ({ geometry, material, matrix }). */
export function baked(items) {
  const group = new THREE.Group();
  const byMaterial = new Map();
  items.forEach(({ geometry, material, matrix }) => {
    if (!byMaterial.has(material)) byMaterial.set(material, []);
    const g = plain(geometry);
    if (matrix) g.applyMatrix4(matrix);
    byMaterial.get(material).push(g);
  });
  byMaterial.forEach((list, material) => {
    const mesh = new THREE.Mesh(mergeGeometries(list), material);
    // (Where each part begins and how many corners it has: wreck.js takes them apart again.)
    let from = 0;
    mesh.userData.parts = list.map(g => {
      const { count } = g.attributes.position;
      from += count;
      return [from - count, count];
    });
    list.forEach(g => g.dispose());
    mesh.castShadow = mesh.receiveShadow = !material.transparent && !material.isMeshBasicMaterial;
    group.add(mesh);
  });
  return group;
}
/** Merge a finished group's meshes by material, in place (skips anything under `keep`, instanced or hidden). */
export function bakeGroup(root, keep = []) {
  root.updateMatrixWorld(true);
  const inverse = root.matrixWorld.clone().invert();
  const items = [];
  const gone = [];
  const walk = o => {
    if (keep.includes(o) || o.userData.live) return;
    if (o.isMesh && !o.isInstancedMesh && !Array.isArray(o.material) && o.visible && o.layers.mask === 1) {
      items.push({ geometry: o.geometry, material: o.material, matrix: inverse.clone().multiply(o.matrixWorld) });
      gone.push(o);
    }
    o.children.forEach(walk);
  };
  walk(root);
  const mirrored = items.some(({ matrix }) => matrix.determinant() < 0);
  if (mirrored) console.warn('bakeGroup: mirrored part');
  const group = baked(items);
  gone.forEach(o => {
    if (o.children.length) {
      o.geometry.dispose();
      o.geometry = new THREE.BufferGeometry();
    } else {
      o.parent.remove(o);
      o.geometry.dispose();
    }
  });
  root.add(group);
  return group;
}

// --- Materials ------------------------------------------------------------------------------------------
export function makeKit() {
  const materials = [];
  const textures = [];
  const std = params => {
    const m = patch(new THREE.MeshStandardMaterial(params));
    materials.push(m);
    return m;
  };
  const basic = params => {
    const m = patch(new THREE.MeshBasicMaterial(params));
    materials.push(m);
    return m;
  };
  const own = material => (materials.push(material), material);
  const tex = t => (textures.push(t), t);
  const repeat = (t, x, y = x) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(x, y);
    return t;
  };
  // Photographed surfaces (public/textures/pbr: CC0, ambientCG and Poly Haven), `perMetre` tiles a metre.
  const loader = new THREE.TextureLoader();
  const photo = (file, perMetre, colour = false) => {
    const t = tex(loader.load(`/textures/pbr/${file}.jpg`));
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(perMetre, perMetre);
    if (colour) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };
  const surface = (name, perMetre, { colour = true, normal = 0 } = {}) => ({
    ...(colour ? { map: photo(`${name}_c`, perMetre, true) } : {}),
    roughnessMap: photo(`${name}_r`, perMetre),
    ...(normal ? { normalMap: photo(`${name}_n`, perMetre), normalScale: new THREE.Vector2(normal, normal) } : {})
  });
  const brushed = surface('brushed', 5, { normal: 0.25 });
  const cast = surface('alu', 4, { normal: 0.25 });
  const steel = surface('steel', 4);
  const iron = surface('iron', 3);
  const carbon = surface('carbon', 14, { normal: 0.5 });
  const leather = surface('leather', 2.2, { normal: 0.7 });
  // (Roughness multiplies the photographed map.)
  const mats = {
    steel: std({ color: '#eef0f2', metalness: 1, roughness: 0.9, ...iron }),
    chrome: std({ color: '#f2f4f6', metalness: 1, roughness: 0.32, roughnessMap: cast.roughnessMap }),
    alu: std({ color: '#ffffff', metalness: 1, roughness: 0.78, ...brushed }),
    // Bead-blasted, clear-anodised aluminium: the milled parts and the armour.
    shell: std({ color: '#a4a9b1', metalness: 1, roughness: 1.05, map: brushed.map, roughnessMap: cast.roughnessMap, normalMap: brushed.normalMap, normalScale: new THREE.Vector2(0.25, 0.25) }),
    // Dark: blackened steel, titanium, cast iron.
    dark: std({ color: '#7d828a', metalness: 1, roughness: 0.95, ...steel }),
    titan: std({ color: '#8b8478', metalness: 1, roughness: 0.62, map: brushed.map, roughnessMap: brushed.roughnessMap, normalMap: brushed.normalMap, normalScale: new THREE.Vector2(0.4, 0.4) }),
    graphite: std({ color: '#6a6e75', metalness: 0.9, roughness: 1.15, ...steel }),
    black: std({ color: '#15161a', metalness: 0.55, roughness: 0.95, roughnessMap: steel.roughnessMap }),
    amber: std({ color: '#c8741a', metalness: 0.75, roughness: 0.9, roughnessMap: steel.roughnessMap }),
    crimson: std({ color: '#7a0f14', metalness: 0.85, roughness: 0.7, roughnessMap: steel.roughnessMap }),
    gold: std({ color: '#d8a552', metalness: 1, roughness: 0.62, roughnessMap: brushed.roughnessMap }),
    copper: std({ color: '#d27a4c', metalness: 1, roughness: 0.6, roughnessMap: brushed.roughnessMap }),
    rubber: std({ color: '#0d0d0f', metalness: 0, roughness: 0.86 }),
    screw: std({ color: '#a7acb3', metalness: 1, roughness: 0.34, vertexColors: true }),
    carbon: std({ color: '#ffffff', metalness: 0.3, roughness: 0.75, ...carbon }),
    leather: std({ color: '#ffffff', metalness: 0, roughness: 0.95, ...leather }),
    weave: std({ color: '#7d828c', metalness: 0, roughness: 1, ...surface('weave', 5, { normal: 0.25 }) }),
    walnut: std({ color: '#ffffff', metalness: 0, roughness: 1.35, ...surface('walnut', 1.15, { normal: 0.3 }) }),
    thread: std({ color: '#cbb48e', metalness: 0, roughness: 0.8 }),
    ceramic: std({ color: '#e9e6df', metalness: 0, roughness: 0.22 }),
    // Clear black glass, kept clean.
    blackGlass: std({ color: '#030405', metalness: 0, roughness: 0.13 }),
    glass: std({ color: '#bfe3f2', metalness: 0, roughness: 0.03, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide }),
    smoked: std({ color: '#0b1016', metalness: 0.2, roughness: 0.06, transparent: true, opacity: 0.86 }),
    cyan: basic({ color: '#7fe3ff', toneMapped: false }),
    white: basic({ color: '#eef8ff', toneMapped: false }),
    warm: basic({ color: '#ffcf8f', toneMapped: false }),
    orange: basic({ color: '#ff9a3c', toneMapped: false }),
    red: basic({ color: '#ff4a3c', toneMapped: false }),
    // Woven steel braid and coloured wires.
    braid: std({ color: '#b6bac0', metalness: 1, roughness: 0.5 }),
    wireRed: std({ color: '#a31a16', metalness: 0, roughness: 0.5 }),
    wireBlue: std({ color: '#174a8c', metalness: 0, roughness: 0.5 }),
    wireYellow: std({ color: '#b98a16', metalness: 0, roughness: 0.5 })
  };
  const head = screwHead();
  const shank = screwShank();
  const washer = ringOf(1, 0.58, 0.15, 0.03, 24);
  return {
    mats,
    std,
    basic,
    tex,
    photo,
    surface,
    own,
    repeat,
    screwHead: head,
    screwShank: shank,
    washer,
    dispose() {
      materials.forEach(m => m.dispose());
      textures.forEach(t => t.dispose());
      head.dispose();
      shank.dispose();
      washer.dispose();
    }
  };
}

// A glow: light added to what's behind it, without touching the canvas's own transparency.
export const glowParams = {
  transparent: true,
  depthWrite: false,
  toneMapped: false,
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneFactor,
  blendSrcAlpha: THREE.ZeroFactor,
  blendDstAlpha: THREE.OneFactor
};
