import * as THREE from 'three';
import { axle, block, canvasTexture, disc, plate, ringOf, stitches, tube, turned } from './kit';

// The chair, in metres: a black gaming chair. A tall bucket back with wings and belt slots, a seat with
// raised sides, neck and lumbar cushions, arms that slide, a gas lift and a five-star base on twin
// castors. It faces -z (whoever sits looks that way); origin on the floor under the lift.
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
// A value read off [at, value] points, eased between them.
const along = points => {
  const curve = points.map(([, v]) => v);
  return x => {
    let i = 0;
    while (i < points.length - 2 && x > points[i + 1][0]) i++;
    const [x0, x1] = [points[i][0], points[i + 1][0]];
    const t = Math.min(1, Math.max(0, (x - x0) / (x1 - x0)));
    const m = k => (k <= 0 || k >= points.length - 1 ? 0 : (curve[k + 1] - curve[k - 1]) / (points[k + 1][0] - points[k - 1][0]));
    const h = x1 - x0;
    return (2 * t ** 3 - 3 * t ** 2 + 1) * curve[i] + (t ** 3 - 2 * t ** 2 + t) * h * m(i) + (3 * t ** 2 - 2 * t ** 3) * curve[i + 1] + (t ** 3 - t ** 2) * h * m(i + 1);
  };
};

/**
 * An upholstered body: a cushion `length` long whose section changes along it.
 * width(h): half its width; front(h, u): how proud its face is at u (-1..1 across); back(h): its back;
 * spine(h): { at: [y, z], face: [y, z] } the middle line and the way the face looks; cap: rounding of its ends.
 */
const body = ({ length, width, front, back, spine, cap }) => {
  const ends = h => {
    const t = Math.min(1, Math.min(h, length - h) / cap);
    return Math.sqrt(Math.max(0, 1 - (1 - t) ** 2));
  };
  // The point at height h, u across, on the face (side 1) or the back (side -1), `off` proud of it.
  const point = (h, u, side, off = 0) => {
    const e = ends(h);
    const w = width(h) - cap * 0.75 * (1 - e);
    const edge = Math.max(0, 1 - Math.abs(u) ** 3.4) ** 0.42;
    const d = side * ((side > 0 ? front(h, u) : back(h)) * edge * (0.12 + 0.88 * e) + off);
    const { at, face } = spine(h);
    return [w * u, at[0] + face[0] * d, at[1] + face[1] * d];
  };
  const mesh = (rows = 90, cols = 84) => {
    const position = [];
    const index = [];
    for (let r = 0; r <= rows; r++) {
      // (Closer together at the ends, where it rounds off.)
      const h = (length * (1 - Math.cos((r / rows) * Math.PI))) / 2;
      for (let c = 0; c < cols; c++) {
        const a = (c / cols) * Math.PI * 2;
        const u = Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.62;
        position.push(...point(h, u, Math.sin(a) >= 0 ? 1 : -1));
      }
    }
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const [i, j, k, l] = [r * cols + c, r * cols + ((c + 1) % cols), (r + 1) * cols + c, (r + 1) * cols + ((c + 1) % cols)];
        index.push(i, j, k, j, l, k);
      }
    }
    [0, rows].forEach(r => {
      for (let c = 1; c < cols - 1; c++) index.push(...(r ? [r * cols, r * cols + c, r * cols + c + 1] : [0, c + 1, c]));
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    g.setIndex(index);
    return finish(g);
  };
  // A piece of cloth or a print laid on it: u0..u1 across, h0..h1 along.
  const patch = (h0, h1, u0, u1, side, off, nu = 30, nh = 60) => {
    const g = new THREE.PlaneGeometry(1, 1, nu, nh);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const [a, b] = [p.getX(i) + 0.5, p.getY(i) + 0.5];
      p.setXYZ(i, ...point(h0 + (h1 - h0) * b, side > 0 ? u1 + (u0 - u1) * a : u0 + (u1 - u0) * a, side, off));
    }
    return g;
  };
  return { point, mesh, patch };
};
// Outward normals and leather in real size: seen from the front and from the sides alike.
const finish = g => {
  g.computeVertexNormals();
  g.computeBoundingBox();
  const c = g.boundingBox.getCenter(new THREE.Vector3());
  const [p, n] = [g.attributes.position, g.attributes.normal];
  let out = 0;
  for (let i = 0; i < p.count; i += 7) out += (p.getX(i) - c.x) * n.getX(i) + (p.getY(i) - c.y) * n.getY(i) + (p.getZ(i) - c.z) * n.getZ(i);
  if (out < 0) {
    const index = g.index.array;
    for (let i = 0; i < index.length; i += 3) [index[i], index[i + 1]] = [index[i + 1], index[i]];
    g.computeVertexNormals();
  }
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    uv[i * 2] = p.getX(i) + p.getZ(i) * 0.5;
    uv[i * 2 + 1] = p.getY(i) + p.getZ(i) * 0.8;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
};

export function buildChair(kit) {
  const { mats, std, tex } = kit;
  const root = new THREE.Group();
  const put = (geometry, material, x = 0, y = 0, z = 0, parent = root) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  const grain = { normalMap: mats.leather.normalMap, roughnessMap: mats.leather.roughnessMap, metalness: 0 };
  const hide = std({ color: '#1a1b1e', roughness: 0.82, ...grain, normalScale: new THREE.Vector2(0.35, 0.35) });
  const cloth = std({ color: '#0f1012', metalness: 0, roughness: 0.95, normalMap: mats.weave.normalMap, normalScale: new THREE.Vector2(0.2, 0.2), side: THREE.DoubleSide });
  const plastic = std({ color: '#131417', metalness: 0, roughness: 0.42 });
  const piping = std({ color: '#2b2d31', metalness: 0, roughness: 0.5 });
  [hide, cloth].forEach(m => (m.userData.kind = 'fabric'));
  const thread = std({ color: '#6d7177', metalness: 0, roughness: 0.8 });

  // --- The back: a bucket, narrow at the waist, wide at the shoulders, with the head rest in one piece ------------
  const LEAN = 0.2;
  const TALL = 0.86;
  const lumbar = along([[0, 0], [0.18, 0.03], [0.42, 0.006], [0.62, 0], [0.86, 0.02]]);
  const wings = along([[0, 0.038], [0.2, 0.05], [0.5, 0.058], [0.62, 0.034], [0.7, 0.016], [0.86, 0.012]]);
  const back = body({
    length: TALL,
    cap: 0.07,
    width: along([[0, 0.232], [0.2, 0.24], [0.4, 0.262], [0.53, 0.276], [0.61, 0.255], [0.68, 0.196], [0.75, 0.168], [0.86, 0.158]]),
    front: (h, u) => 0.042 + wings(h) * smooth(0.5, 0.86, Math.abs(u)),
    back: () => 0.046,
    spine: h => ({ at: [0.47 + h * Math.cos(LEAN), 0.225 + h * Math.sin(LEAN) - lumbar(h)], face: [Math.sin(LEAN), -Math.cos(LEAN)] })
  });
  put(back.mesh(), hide);
  put(back.patch(0.075, 0.585, -0.5, 0.5, 1, 0.0012), cloth);
  const line = (part, points, side, off = 0.0005) => points.map(([h, u]) => part.point(h, u, side, off));
  const run = (h0, h1, u, n = 16) => Array.from({ length: n + 1 }, (_, i) => [h0 + ((h1 - h0) * i) / n, typeof u === 'function' ? u(i / n) : u]);
  [-1, 1].forEach(s => {
    // Piping round the middle panel, stitching beside it; on the back, the two long seams.
    put(tube(line(back, run(0.07, 0.59, s * 0.51), 1), 0.0028, 90, 8), piping);
    put(stitches(line(back, run(0.07, 0.59, s * 0.56), 1), 0.008, 0.0008), thread);
    put(tube(line(back, run(0.05, 0.6, t => s * (0.66 - 0.06 * t)), -1), 0.0022, 90, 8), piping);
    put(stitches(line(back, run(0.05, 0.6, t => s * (0.7 - 0.06 * t)), -1), 0.008, 0.0008), thread);
  });
  const level = (h, u, side) => Array.from({ length: 17 }, (_, i) => [h, -u + (2 * u * i) / 16]);
  put(tube(line(back, level(0.59, 0.51), 1), 0.0028, 60, 8), piping);
  put(tube(line(back, level(0.07, 0.51), 1), 0.0028, 60, 8), piping);
  put(tube(line(back, level(0.6, 0.6), -1), 0.0022, 60, 8), piping);
  put(stitches(line(back, level(0.612, 0.6), -1), 0.008, 0.0008), thread);

  // The belt slots at the neck: moulded rims, dark inside, front and back.
  const slot = grow => {
    const shape = new THREE.Shape();
    const [w, h] = [0.036 + grow, 0.011 + grow];
    shape.absarc(w - h, 0, h, -Math.PI / 2, Math.PI / 2, false);
    shape.absarc(-(w - h), 0, h, Math.PI / 2, (Math.PI * 3) / 2, false);
    shape.closePath();
    return shape;
  };
  const rim = slot(0.007);
  rim.holes.push(slot(0));
  const hole = std({ color: '#020203', metalness: 0, roughness: 1 });
  [-1, 1].forEach(s =>
    [1, -1].forEach(side => {
      const u = s * 0.5;
      const at = new THREE.Vector3(...back.point(0.655, u, side, 0.001));
      const g = new THREE.Group();
      g.position.copy(at);
      // (Flat on the surface there.)
      const [a, b] = [new THREE.Vector3(...back.point(0.655, u + 0.12, side)), new THREE.Vector3(...back.point(0.675, u, side))];
      const X = a.sub(at).normalize();
      const N = X.clone().cross(b.sub(at)).normalize();
      if (N.z * side > 0) N.negate(), X.negate();
      g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, N.clone().cross(X), N));
      g.rotateZ(-s * side * 0.32 * (X.x > 0 ? 1 : -1) * side);
      root.add(g);
      put(plate(rim, 0.012, 0.003), plastic, 0, 0, 0.001, g);
      put(plate(slot(0.002), 0.004, 0.0005), hole, 0, 0, 0.0005, g);
    })
  );

  // --- The name, sewn in grey: across the shoulders behind, small on the head cushion ------------------------------
  const sewn = (text, size) => {
    const map = tex(
      canvasTexture(1024, 192, (g, w, h) => {
        g.clearRect(0, 0, w, h);
        g.fillStyle = '#b9bdc3';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.font = `700 ${size}px 'Space Grotesk', system-ui, sans-serif`;
        g.letterSpacing = '18px';
        g.fillText(text, w / 2 + 9, h / 2);
      })
    );
    map.anisotropy = 8;
    return std({ color: '#ffffff', map, transparent: true, depthWrite: false, roughness: 0.75, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2 });
  };
  const label = put(back.patch(0.5, 0.56, -0.58, 0.58, -1, 0.0015, 40, 4), sewn('ALELUIA', 128));
  label.geometry.computeVertexNormals();

  // --- Cushions: neck and lumbar, on their straps ----------------------------------------------------------------------
  const cushion = (h, w, tall, deep) => {
    const { at, face } = { at: back.point(h, 0, 1), face: [Math.sin(LEAN), -Math.cos(LEAN)] };
    const part = body({
      length: tall,
      cap: tall * 0.34,
      width: () => w,
      front: (_, u) => deep * (1 - 0.18 * u * u),
      back: () => 0.012,
      spine: k => ({ at: [at[1] + (k - tall / 2) * Math.cos(LEAN) + face[0] * 0.012, at[2] + (k - tall / 2) * Math.sin(LEAN) + face[1] * 0.012], face })
    });
    put(part.mesh(44, 64), hide);
    put(tube(line(part, Array.from({ length: 25 }, (_, i) => [tall / 2, -0.985 + (1.97 * i) / 24]), 1), 0.0016, 70, 6), piping);
    return part;
  };
  cushion(0.735, 0.125, 0.13, 0.052);
  cushion(0.17, 0.145, 0.19, 0.05);
  [-1, 1].forEach(s => put(tube([back.point(0.7, s * 0.7, 1, 0.004), back.point(0.7, s * 1, 1, 0.004), back.point(0.7, s * 0.8, -1, 0.002), back.point(0.7, 0, -1, 0.002)], 0.0045, 40, 8), cloth));

  // --- The seat: raised sides, a front that falls away under the knees -------------------------------------------------
  const DEEP = 0.52;
  const seat = body({
    length: DEEP,
    cap: 0.06,
    width: along([[0, 0.25], [0.12, 0.264], [0.4, 0.262], [0.52, 0.24]]),
    front: (h, u) => 0.05 + (0.034 * smooth(0, 0.16, h) + 0.004) * smooth(0.52, 0.86, Math.abs(u)),
    back: () => 0.042,
    spine: h => ({ at: [0.452 - 0.03 * (1 - smooth(0, 0.16, h)) - 0.012 * smooth(0.1, 0.5, h), -0.275 + h], face: [1, 0] })
  });
  put(seat.mesh(), hide);
  put(seat.patch(0.06, 0.45, -0.52, 0.52, 1, 0.0012), cloth);
  [-1, 1].forEach(s => {
    put(tube(line(seat, run(0.055, 0.455, s * 0.53), 1), 0.0028, 70, 8), piping);
    put(stitches(line(seat, run(0.055, 0.455, s * 0.58), 1), 0.008, 0.0008), thread);
  });
  put(tube(line(seat, level(0.055, 0.53), 1), 0.0028, 50, 8), piping);

  // --- Where back meets seat: steel plates under round covers, the recliner's lever -------------------------------------
  [-1, 1].forEach(s => {
    // (The plate runs under the seat and up inside the back's edge.)
    put(block(0.014, 0.05, 0.2, 0.006), plastic, s * 0.262, 0.428, 0.13);
    put(axle(0.05, 0.03, 0.009, 48), plastic, s * 0.272, 0.468, 0.225);
    put(axle(0.032, 0.034, 0.003, 40), mats.dark, s * 0.273, 0.468, 0.225);
    put(axle(0.008, 0.038, 0.002, 6), mats.chrome, s * 0.273, 0.468, 0.225);
  });
  put(block(0.016, 0.026, 0.15, 0.008, 3), plastic, -0.3, 0.47, 0.15).rotation.x = 0.25;

  // --- Arms: a bracket from under the seat, a sleeve, a column, a soft top that slides --------------------------------------
  [-1, 1].forEach(s => {
    const x = s * 0.322;
    put(block(0.12, 0.018, 0.07, 0.006), plastic, s * 0.265, 0.415, 0.02);
    put(block(0.03, 0.17, 0.066, 0.01, 3), plastic, x, 0.49, 0.02);
    put(block(0.02, 0.12, 0.046, 0.006), mats.dark, x, 0.6, 0.02);
    put(block(0.012, 0.022, 0.03, 0.004), mats.titan, x + s * 0.012, 0.545, 0.02);
    put(block(0.07, 0.02, 0.17, 0.008, 3), plastic, x, 0.655, 0.0);
    const top = body({
      length: 0.27,
      cap: 0.034,
      width: along([[0, 0.044], [0.12, 0.05], [0.27, 0.046]]),
      front: (h, u) => 0.02 - 0.004 * smooth(0, 1, 1 - Math.abs(u)),
      back: () => 0.012,
      spine: h => ({ at: [0.677, -0.15 + h], face: [1, 0] })
    });
    put(top.mesh(40, 48), std({ color: '#141518', roughness: 0.72, metalness: 0 }), x, 0, 0);
  });

  // --- Underneath: the tilt box and its paddles, the gas lift in its sleeves ---------------------------------------------------
  put(block(0.24, 0.05, 0.3, 0.012, 3), plastic, 0, 0.388, 0.0);
  put(block(0.4, 0.012, 0.34, 0.004), mats.dark, 0, 0.414, 0.0);
  put(axle(0.026, 0.09, 0.005, 40).rotateY(Math.PI / 2), plastic, 0, 0.38, -0.18);
  put(tube([[0.1, 0.385, -0.02], [0.2, 0.38, -0.02], [0.27, 0.372, -0.02]], 0.0055, 20, 12), mats.dark);
  put(block(0.07, 0.01, 0.034, 0.004), plastic, 0.285, 0.37, -0.02);
  put(disc(0.0145, 0.12, 0.001, 32), mats.chrome, 0, 0.255, 0);
  put(turned([[0, 0.09], [0.036, 0.09], [0.036, 0.17], [0.034, 0.174], [0.03, 0.174], [0.03, 0.235], [0.028, 0.239], [0.0245, 0.239], [0.0245, 0.285], [0.022, 0.289], [0, 0.289]], 56), plastic);

  // --- The base: five arched legs in one casting, twin castors under hoods --------------------------------------------------------
  put(turned([[0, 0.062], [0.05, 0.062], [0.056, 0.068], [0.056, 0.104], [0.046, 0.116], [0, 0.116]], 56), plastic);
  const leg = new THREE.Shape();
  leg.moveTo(0.03, 0.066);
  leg.quadraticCurveTo(0.17, 0.08, 0.315, 0.062);
  leg.lineTo(0.33, 0.066);
  leg.lineTo(0.332, 0.078);
  leg.quadraticCurveTo(0.2, 0.112, 0.03, 0.114);
  leg.closePath();
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + Math.PI / 2;
    const arm = new THREE.Group();
    arm.rotation.y = -a;
    root.add(arm);
    // (Wider at the hub than at the wheel.)
    const g = plate(leg, 0.05, 0.007, 20);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) * (1.15 - 1.5 * Math.max(0, p.getX(i) - 0.05)));
    g.computeVertexNormals();
    put(g, plastic, 0, 0, 0, arm);
    const castor = new THREE.Group();
    castor.position.set(0.312, 0, 0);
    castor.rotation.y = 0.6 + k * 1.1;
    arm.add(castor);
    put(disc(0.0055, 0.03, 0.001, 16), mats.chrome, 0, 0.046, 0, castor);
    [-1, 1].forEach(s => {
      put(axle(0.029, 0.019, 0.006, 40), mats.rubber, s * 0.0165, 0.029, 0.012, castor);
      put(axle(0.018, 0.021, 0.002, 32), plastic, s * 0.0165, 0.029, 0.012, castor);
      put(ringOf(0.0185, 0.016, 0.002, 0.0005, 32).rotateZ((-s * Math.PI) / 2), mats.titan, s * 0.026, 0.029, 0.012, castor);
    });
    put(block(0.012, 0.042, 0.05, 0.005), plastic, 0, 0.036, 0.008, castor);
    put(block(0.05, 0.008, 0.036, 0.0035), plastic, 0, 0.06, 0.004, castor);
  }
  return root;
}
