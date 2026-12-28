import * as THREE from 'three';
import { layout } from './slice';
import { scanUniforms } from './scan';
import { glowParams } from './kit';
import { byTier } from '../lib/tier';

// The room in small, in light: made from the very meshes that stand in it, their corners gathered on a grid so that what
// is left is light enough to draw twice. The guide robot and the visitor move about in it as they do in the real one.
// In the room's metres; whoever holds it makes it small.
const GRID = byTier(0.021, 0.03, 0.042); // (corners nearer to each other than this become one, m)
const LEAST = 0.04; // (parts smaller than this are left out)
const RADIUS = 0.47; // (how far it reaches from the middle of the table, at its smallest, m)

const isLight = m => m.isMeshBasicMaterial || (m.emissiveIntensity > 0.2 && m.emissive?.getHex());
const skip = m => m.isShaderMaterial || m.transparent || m.blending !== THREE.NormalBlending || m.userData.shade || Array.isArray(m);

// Whether a triangle of the grid has come up before in the same part: the numbers of its corners, in order, looked up in
// a table that is kept from one part to the next.
const table = { size: 0, a: null, b: null, c: null, at: null, round: 0 };
const newRound = many => {
  if (table.size < many * 2) {
    table.size = 1 << 17; // (the largest parts all but fit in it: hardly ever made anew)
    while (table.size < many * 2) table.size *= 2;
    for (const k of ['a', 'b', 'c']) table[k] = new Float64Array(table.size);
    table.at = new Int32Array(table.size);
    table.round = 0;
  }
  table.round++;
};
const comeUp = (p, q, r) => {
  let t;
  if (p > q) (t = p), (p = q), (q = t);
  if (q > r) (t = q), (q = r), (r = t);
  if (p > q) (t = p), (p = q), (q = t);
  const { a, b, c, at, round, size } = table;
  let slot = Math.imul(Math.imul(Math.imul(p, 73856093) ^ q, 19349663) ^ r, 83492791);
  slot = (slot ^ (slot >>> 15)) & (size - 1);
  while (at[slot] === round) {
    if (a[slot] === p && b[slot] === q && c[slot] === r) return true;
    slot = (slot + 1) & (size - 1);
  }
  (a[slot] = p), (b[slot] = q), (c[slot] = r), (at[slot] = round);
  return false;
};

// Where on the grid each corner of the mesh in hand falls, as a single number (0: not worked out yet).
let corners = new Float64Array(0);

// (Neither is needed once the model stands.)
const letGo = () => {
  corners = new Float64Array(0);
  Object.assign(table, { size: 0, a: null, b: null, c: null, at: null });
};

// Adds one mesh to what `pick` says of each of its parts: { position, tone }, or nothing; dim: how much of its tone stays.
// box: the part's corners in the model's metres. matrix: the mesh's frame to the model's.
const gather = (mesh, matrix, pick, grid = GRID) => {
  const { geometry, material } = mesh;
  const { array, stride, offset } = layout(geometry.attributes.position);
  const index = geometry.index?.array ?? null;
  const e = matrix.elements;
  const { r = 0.5, g = 0.5, b = 0.5 } = material.color ?? {};
  // (Light, wood and cloth keep something of what they are.)
  const plain = material.map ? 0.75 : Math.min(1, 0.48 + (r * 0.3 + g * 0.6 + b * 0.1) * 0.8);
  const shines = isLight(material);
  const total = index ? index.length : geometry.attributes.position.count;
  const [e0, e1, e2, , e4, e5, e6, , e8, e9, e10, , e12, e13, e14] = e;
  const every = geometry.attributes.position.count;
  if (corners.length < every) corners = new Float64Array(every);
  else corners.fill(0, 0, every);
  const cornerOf = v => {
    const k = v * stride + offset;
    const [px, py, pz] = [array[k], array[k + 1], array[k + 2]];
    const x = Math.round((e0 * px + e4 * py + e8 * pz + e12) / grid);
    const y = Math.round((e1 * px + e5 * py + e9 * pz + e13) / grid);
    const z = Math.round((e2 * px + e6 * py + e10 * pz + e14) / grid);
    return (corners[v] = (x + 2000) * 16e6 + (y + 2000) * 4000 + z + 2000);
  };
  const tell = (out, at) => {
    const x = Math.floor(at / 16e6);
    const y = Math.floor((at - x * 16e6) / 4000);
    out.position.push((x - 2000) * grid, (y - 2000) * grid, (at - x * 16e6 - y * 4000 - 2000) * grid);
  };
  (mesh.userData.parts ?? [[0, total]]).forEach(([from, many]) => {
    const box = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
    const step = Math.max(1, Math.floor(many / 240));
    for (let i = from; i < from + many; i += step) {
      const k = (index ? index[i] : i) * stride + offset;
      const [px, py, pz] = [array[k], array[k + 1], array[k + 2]];
      for (let c = 0; c < 3; c++) {
        const v = e[c] * px + e[4 + c] * py + e[8 + c] * pz + e[12 + c];
        (box[c] = Math.min(box[c], v)), (box[3 + c] = Math.max(box[3 + c], v));
      }
    }
    const [, middle, longest] = [0, 1, 2].map(c => box[3 + c] - box[c]).sort((p, q) => p - q);
    if (longest < LEAST) return;
    const where = pick(box);
    if (!where) return;
    const { out, dim = 1 } = where;
    // (A line or a lamp is light; a lit surface as wide as a table is only a surface.)
    const tone = shines && middle < 0.16 ? 2 : (shines ? 0.9 : plain) * dim;
    newRound(many / 3);
    for (let t = from; t + 2 < from + many; t += 3) {
      const [a, b, c] = index ? [index[t], index[t + 1], index[t + 2]] : [t, t + 1, t + 2];
      const p = corners[a] || cornerOf(a);
      const q = corners[b] || cornerOf(b);
      const r = corners[c] || cornerOf(c);
      if (p === q || q === r || p === r || comeUp(p, q, r)) continue;
      (tell(out, p), tell(out, q), tell(out, r), out.tone.push(tone, tone, tone));
    }
  });
};

// Leaves: every other one, half as large again, flat.
const foliage = (mesh, matrix, out) => {
  mesh.geometry.computeBoundingBox();
  const { min, max } = mesh.geometry.boundingBox;
  const size = max.clone().sub(min);
  const flat = ['x', 'y', 'z'].sort((p, q) => size[p] - size[q])[0];
  const [u, v] = ['x', 'y', 'z'].filter(k => k !== flat);
  const [at, p, middle] = [new THREE.Matrix4(), new THREE.Vector3(), min.clone().add(max).multiplyScalar(0.5)];
  for (let i = 0; i < mesh.count; i += 2) {
    mesh.getMatrixAt(i, at);
    at.premultiply(matrix);
    const four = [[-1, 0], [0, -1], [1, 0], [0, 1]].map(([a, b]) => {
      p.copy(middle);
      p[u] += a * size[u] * 0.75;
      p[v] += b * size[v] * 0.75;
      return p.applyMatrix4(at).toArray();
    });
    [0, 1, 2, 0, 2, 3].forEach(k => (out.position.push(...four[k]), out.tone.push(0.8)));
  }
};

// What has a picture on it, and not a texture that repeats: a screen, a sheet of paper, a photograph.
const pictureOf = m => {
  const map = m.emissiveMap ?? m.map;
  return map && map.wrapS === THREE.ClampToEdgeWrapping && map.repeat.x === 1 && !m.transparent ? map : null;
};

/**
 * things: what stands in the room; hung: what hangs on the walls, or partly; shell: walls, floor, glass and balcony; rover:
 * the robot, on its own; room: their frame; half: the room's half width, deep, high: its size, out: how far the balcony
 * goes (x), panel: how wide the wall's panels are (m).
 * Returns { root, make(rest) (called once the room is all there; rest: waits for the next frame), update(…) }.
 */
export function buildTwin(kit, { uniforms }) {
  const { own } = kit;
  const root = new THREE.Group();
  const shader = (colour, bright, show = { value: 1 }) =>
    own(
      new THREE.ShaderMaterial({
        // (Light over a dark body, so that it reads as well before the lit city as before a wall.)
        transparent: true,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        side: THREE.DoubleSide,
        uniforms: { ...uniforms, uShow: show, uColor: { value: new THREE.Color(colour) }, uLit: { value: new THREE.Color('#ffb45c') }, uBright: { value: bright }, uScan: scanUniforms.uScan, uTop: scanUniforms.uTop },
        vertexShader: `attribute float tone; varying vec3 vE; varying float vY; varying float vH; varying float vTone;
          void main() {
            vec4 p = modelViewMatrix * vec4(position, 1.0);
            vE = p.xyz; vH = position.y; vTone = tone; vY = (modelMatrix * vec4(position, 1.0)).y;
            gl_Position = projectionMatrix * p;
          }`,
        // Seen as a model of blue glass: lit from above, brighter where it turns away, with fine rows running up it.
        fragmentShader: `varying vec3 vE; varying float vY; varying float vH; varying float vTone;
          uniform vec3 uColor; uniform vec3 uLit; uniform float uBright; uniform float uTime; uniform float uLevel; uniform float uScan; uniform float uTop; uniform float uShow;
          void main() {
            vec3 n = normalize(cross(dFdx(vE), dFdy(vE)));
            vec3 up = normalize((viewMatrix * vec4(0.35, 1.0, 0.25, 0.0)).xyz);
            float day = max(dot(n, up), 0.0);
            float rim = pow(1.0 - abs(dot(n, normalize(-vE))), 2.2);
            float rows = 0.9 + 0.1 * sin(vH * 170.0 - uTime * 5.0);
            float band = exp(-pow((fract(vH * 0.22 - uTime * 0.09) - 0.5) * 22.0, 2.0));
            float glow = step(1.5, vTone);
            float k = (0.1 + 0.62 * day + 0.5 * rim) * mix(0.4, 1.0, min(vTone, 1.0)) * rows + 0.14 * band;
            vec3 c = mix(uColor * k * uBright, uLit * 0.95, glow);
            float on = uShow * uLevel * smoothstep(0.03, 0.4, uScan - uTop + vY);
            gl_FragColor = vec4(c * on, 0.82 * on);
          }`
      })
    );
  const hide = own(new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
  const model = shader('#5fd0ff', 1.25);
  const bot = shader('#ffc27a', 1.7);
  const lines = own(new THREE.LineBasicMaterial({ ...glowParams, color: '#2f8fb4' }));
  const faint = own(new THREE.LineBasicMaterial({ ...glowParams, color: '#123c50' }));
  const ground = kit.basic({ color: '#02070b', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  const you = kit.basic({ ...glowParams, color: '#ffb45c' });
  // What lies behind something of the model is not seen through it: it is drawn once for its depth, then for its light.
  const solid = (parent, out, material) => {
    if (!out.tone.length) return;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(out.position, 3));
    geometry.setAttribute('tone', new THREE.Float32BufferAttribute(out.tone, 1));
    [[hide, 2], [material, 3]].forEach(([m, order]) => {
      const mesh = new THREE.Mesh(geometry, m);
      mesh.renderOrder = order;
      mesh.userData.spared = true;
      parent.add(mesh);
    });
  };
  // The four walls, whole: each is there only while one looks at its inner side, as in a doll's house, and with it go the
  // things that hang on it.
  const walls = [[0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0]].map(n => {
    const group = new THREE.Group();
    const show = { value: 0 };
    root.add(group);
    return { group, show, n: new THREE.Vector3(...n), from: new THREE.Vector3(), out: { position: [], tone: [] }, body: shader('#5fd0ff', 1.25, show), line: own(new THREE.LineBasicMaterial({ ...glowParams, color: '#2f8fb4' })) };
  });
  // The screens and the papers show here what they show there.
  const pictures = [];
  const picture = (source, matrix, parent, show) => {
    const material = own(
      new THREE.ShaderMaterial({
        transparent: true,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        uniforms: { ...uniforms, uShow: show, uMap: { value: pictureOf(source.material) }, uScan: scanUniforms.uScan, uTop: scanUniforms.uTop },
        // (A little nearer than it is: what holds it has had its corners moved.)
        vertexShader: `varying vec2 vAt; varying float vY;
          void main() {
            vec4 p = modelViewMatrix * vec4(position, 1.0);
            vAt = uv; vY = (modelMatrix * vec4(position, 1.0)).y;
            p.xyz -= normalize(p.xyz) * 0.03 * length(modelViewMatrix[0].xyz);
            gl_Position = projectionMatrix * p;
          }`,
        fragmentShader: `varying vec2 vAt; varying float vY; uniform sampler2D uMap; uniform float uLevel; uniform float uShow; uniform float uScan; uniform float uTop;
          void main() {
            vec3 c = texture2D(uMap, vAt).rgb;
            float grey = dot(c, vec3(0.3, 0.59, 0.11));
            float on = uShow * uLevel * smoothstep(0.03, 0.4, uScan - uTop + vY);
            gl_FragColor = vec4((mix(c, vec3(0.37, 0.8, 1.0) * grey, 0.4) * 0.95 + vec3(0.02, 0.075, 0.11)) * on, 0.95 * on);
          }`
      })
    );
    const mesh = new THREE.Mesh(source.geometry, material);
    mesh.matrixAutoUpdate = false;
    mesh.matrix.copy(matrix);
    mesh.renderOrder = 3;
    mesh.userData.spared = true;
    mesh.layers.set(5); // (not in the floor's mirror)
    parent.add(mesh);
    pictures.push({ mesh, source, show });
  };
  const glass = own(new THREE.MeshBasicMaterial({ ...glowParams, color: '#0a2632', side: THREE.DoubleSide }));
  const rover = new THREE.Group();
  const seat = new THREE.Group();
  const here = new THREE.Group();
  root.add(rover, seat, here);
  {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.27, 40).rotateX(-Math.PI / 2), you);
    ring.position.y = 0.03;
    const pin = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.36, 20).rotateX(Math.PI), you);
    pin.position.y = 2.1;
    here.add(ring, pin);
    here.userData = { ring, pin };
    here.children.forEach(m => ((m.renderOrder = 4), (m.userData.spared = true)));
  }
  const [inverse, m] = [new THREE.Matrix4(), new THREE.Matrix4()];
  const [seen, toEye] = [new THREE.Vector3(), new THREE.Vector3()];
  return {
    root,
    async make({ room, things, hung, shell, robot, chair, half, deep, high, out, panel, rest }) {
      room.updateWorldMatrix(true, true);
      inverse.copy(room.matrixWorld).invert();
      const middle = [(out - half) / 2, deep / 2];
      const small = RADIUS / Math.hypot((out + half) / 2, deep / 2);
      root.scale.setScalar(small);
      root.position.set(-middle[0] * small, 0.05, -middle[1] * small);
      const [back, front, left, right] = walls;
      front.from.z = deep;
      left.from.x = -half;
      right.from.x = half;
      const all = { position: [], tone: [] };
      let since = performance.now();
      const take = async (object, frame, pick, { grid, pics = true, leaves = all } = {}) => {
        object.updateWorldMatrix(true, true);
        const list = [];
        const walk = x => {
          if (!x.visible || x.userData.wreck || x.userData.spared) return;
          if (x.isInstancedMesh) x.material.userData.kind === 'leaf' && foliage(x, m.multiplyMatrices(frame, x.matrixWorld), leaves);
          else if (x.isMesh && x.layers.mask & 1 && !skip(x.material) && x.geometry.attributes.position) list.push(x);
          x.children.forEach(walk);
        };
        walk(object);
        for (const x of list) {
          m.multiplyMatrices(frame, x.matrixWorld);
          if (pics && x.geometry.attributes.uv && pictureOf(x.material)) {
            x.geometry.computeBoundingBox();
            box3.copy(x.geometry.boundingBox).applyMatrix4(m);
            const [, wide, long] = box3.getSize(size).toArray().sort((p, q) => p - q);
            if (wide > 0.1 && long > 0.16) {
              const where = pick([...box3.min.toArray(), ...box3.max.toArray()]);
              const wall = where && walls.find(w => w.out === where.out);
              if (where) picture(x, m, wall ? wall.group : root, wall ? wall.show : whole);
              continue;
            }
          }
          gather(x, m, pick, grid);
          if (performance.now() - since > 5) (await rest(), (since = performance.now()));
        }
      };
      const whole = { value: 1 };
      const [box3, size] = [new THREE.Box3(), new THREE.Vector3()];
      const stands = { out: all };
      const wallAt = ([x0, , z0, x1, , z1], near) => (z1 < near ? back : z0 > deep - near ? front : x1 < -half + near ? left : x0 > half - 0.05 && x1 < half + 0.25 ? right : null);
      for (const thing of things) await take(thing, inverse, () => stands);
      // (What stands on the floor stays when its wall goes.)
      for (const thing of hung)
        await take(thing, inverse, box => {
          const wall = (box[1] > 0.7 || box[4] - box[1] > 1) && wallAt(box, 0.5);
          return wall ? { out: wall.out } : stands;
        });
      await take(
        shell,
        inverse,
        box => {
          const [x0, y0, z0, x1, y1, z1] = box;
          // (Not the ceiling, nor the canopy: one looks in from above. The floor is drawn apart.)
          if ((y0 + y1) / 2 > high - 0.12 || (x1 - x0 > 6 && z1 - z0 > 10) || (y1 < 0.004 && x0 < half)) return null;
          const wall = wallAt(box, 0.1);
          if (wall && (wall !== right || z1 - z0 > 1.2)) return y1 - y0 > 1 || wall !== right ? { out: wall.out, dim: y1 - y0 > 1 ? 0.55 : 1 } : stands;
          return { out: all, dim: y1 < 0.06 && x1 - x0 > 0.1 && z1 - z0 > 0.1 ? 0.26 : 1 };
        },
        { pics: false }
      );
      solid(root, all, model);
      walls.forEach(w => solid(w.group, w.out, w.body));
      // (These two go about the room, and here too.)
      for (const [object, parent, material, grid] of [[robot, rover, bot, GRID], [chair, seat, model, 0.017]]) {
        const alone = { position: [], tone: [] };
        object.updateWorldMatrix(true, true);
        await take(object, object.matrixWorld.clone().invert(), () => ({ out: alone }), { grid, pics: false, leaves: alone });
        solid(parent, alone, material);
      }
      letGo();
      const add = (it, parent, order) => {
        it.renderOrder = order;
        it.userData.spared = true;
        parent.add(it);
      };
      add(new THREE.Mesh(new THREE.PlaneGeometry(half * 2, deep).rotateX(-Math.PI / 2).translate(0, -0.03, deep / 2), ground), root, 1);
      // The floor with its panels, the edge of every wall, the panes of the glass one and of the balcony's rail.
      const net = [];
      for (let x = -half; x <= half + 0.01; x += panel) net.push(x, 0, 0, x, 0, deep);
      for (let z = 0; z <= deep + 0.01; z += panel) net.push(-half, 0, z, half, 0, z);
      const rim = [-half, 0, 0, half, 0, 0, half, 0, 0, half, 0, deep, half, 0, deep, -half, 0, deep, -half, 0, deep, -half, 0, 0];
      const frame = (a, b) => [...a, ...b, a[0], high, a[2], b[0], high, b[2], ...a, a[0], high, a[2], ...b, b[0], high, b[2]];
      const corners = [[-half, 0, 0], [half, 0, 0], [half, 0, deep], [-half, 0, deep]];
      const lineOf = (list, material, parent) => {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(list, 3));
        add(new THREE.LineSegments(g, material), parent, 3);
      };
      lineOf(net, faint, root);
      lineOf(rim, lines, root);
      [[back, 0, 1], [front, 3, 2], [left, 0, 3], [right, 1, 2]].forEach(([w, a, b]) => lineOf(frame(corners[a], corners[b]), w.line, w.group));
      const panes = [[half + 0.06, panel, half + 0.06, deep - panel, high - 0.05], [out, panel, out, deep - panel, 1.08], [half + 0.2, panel, out, panel, 1.08], [half + 0.2, deep - panel, out, deep - panel, 1.08]];
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(panes.flatMap(([x0, z0, x1, z1, y]) => [x0, 0.05, z0, x1, 0.05, z1, x1, y, z1, x0, 0.05, z0, x1, y, z1, x0, y, z0]), 3));
      add(new THREE.Mesh(g, glass), root, 4);
      this.triangles = [all, ...walls.map(w => w.out)].reduce((n, o) => n + o.tone.length / 3, 0);
      this.pictures = pictures.length;
    },
    // at: { x, z } of the robot, and which way it faces; visitor: the same of whoever looks (the room's metres).
    // chair: { x, z, turn }, the same way; eye: where it is seen from (world).
    update(time, level, at, visitor, chair, eye) {
      if (eye) {
        root.updateWorldMatrix(true, false);
        const from = root.worldToLocal(seen.copy(eye));
        walls.forEach(({ group, show, n, from: foot, line }) => {
          toEye.copy(from).sub(foot);
          show.value = THREE.MathUtils.smoothstep(toEye.dot(n) / Math.hypot(toEye.x, toEye.z), -0.02, 0.14);
          group.visible = show.value > 0;
          line.color.set('#2f8fb4').multiplyScalar(level * show.value);
          // (Going, it no longer hides what is behind it.)
          group.children.forEach(x => x.material === hide && (x.visible = show.value > 0.6));
        });
      }
      pictures.forEach(({ mesh, source }) => {
        mesh.visible = source.visible && Boolean(source.layers.mask & 1);
        mesh.material.uniforms.uMap.value = pictureOf(source.material);
      });
      if (at) (rover.position.copy(at.position), rover.quaternion.copy(at.quaternion));
      if (chair) (seat.position.set(chair.x, 0, chair.z), (seat.rotation.y = chair.turn));
      here.visible = Boolean(visitor);
      if (visitor) here.position.set(visitor.x, 0, visitor.z);
      const { ring, pin } = here.userData;
      ring.scale.setScalar(1 + 0.25 * Math.sin(time * 3));
      pin.position.y = 2.1 + 0.08 * Math.sin(time * 3);
      you.color.set('#ffb45c').multiplyScalar(level);
      lines.color.set('#2f8fb4').multiplyScalar(level);
      faint.color.set('#1d5a76').multiplyScalar(level);
      glass.color.set('#0a2632').multiplyScalar(level);
      ground.opacity = 0.9 * level;
    }
  };
}
