import * as THREE from 'three';
import { isHigh } from '../lib/tier';
import { buildCutLook, OPENS } from './cutlook';
import { feelPart, forgetPart, hullOf, touching } from './hull';
import { block, canvasTexture, seeded } from './kit';
import { buildPhysics } from './physics';
import { openings } from './seal';
import { layout, slice } from './slice';
import { play } from './sounds';

// What the sword does to the office. A blow is a fan of rays from the eye, as wide as the blade's way (a thrust: a
// narrow one); whatever they meet first is hit there. Each material answers in its own way: wood opens in a groove with
// splinters, cloth shows its stuffing, metal throws sparks, glass cracks and then falls in pieces, paper is cut and
// floats down (cutlook.js: what the cuts look like; physics.js: what the pieces come to rest on). Small parts come off, and what has been hit often enough falls in two, cut where the blade went. Nothing
// is lost for good: `repair` puts it all back.
// Everything here is in the room's metres.
const [FAN, RAYS] = [0.29, 33]; // (half the angle a cut goes through; into how many rays it is divided)
const REACH = { cut: 1.95, stab: 2.1 };
const SMALL = 0.62; // (a part no longer than this can be knocked off what it belongs to)
const CHUNK = 48; // (triangles boxed together, for the rays)
const G = 9.8;
const [CHIPS, SPARKS, PUFFS, MARKS, PIECES] = [300, 150, 14, 90, 96];

// How each material answers: what stands up out of the cut, what flies off (colours, how many, their shape), and the
// sounds of the blow and of a piece falling.
const chip = (many, colours, shape = [1, 0.6, 1], size = 0.009, drag = 0) => ({ many, colours, shape, size, drag });
const KINDS = {
  wood: { tuft: 'splinter', chips: chip(16, ['#b98652', '#8a5a30', '#5d3a1f', '#d3a673'], [0.35, 0.3, 2.6], 0.011), sound: ['madeira', 0.6], fall: 'cai-madeira' },
  metal: { sparks: 26, chips: chip(3, ['#9aa0a8', '#5d6269'], [1, 0.3, 1], 0.005), sound: ['metal', 0.42], fall: 'cai-metal', hard: 1 },
  fabric: { tuft: 'thread', chips: chip(16, ['#b9ab86', '#a99a74', '#c6b992'], [1, 0.8, 1], 0.0065, 5), sound: ['tecido', 0.55], fall: null },
  panel: { dust: '#b9bcc0', chips: chip(14, ['#d9dadc', '#a5a8ad', '#6e7278'], [1, 0.3, 1], 0.009), sound: ['madeira', 0.5, 0.82], fall: 'cai-madeira' },
  stone: { sparks: 8, dust: '#a7a59f', chips: chip(12, ['#9c9b97', '#73726f'], [1, 0.7, 1], 0.007), sound: ['metal', 0.3, 0.8], fall: 'loica', hard: 1 },
  plastic: { chips: chip(9, ['#26282c', '#3a3d42', '#17181a'], [1, 0.4, 1], 0.008), sound: ['madeira', 0.42, 1.35], fall: 'cai-madeira' },
  paper: { chips: chip(6, ['#f2efe6', '#e6e2d6'], [1.4, 0.08, 1], 0.011, 7), sound: ['papel', 0.7], fall: null },
  ceramic: { chips: chip(16, ['#dcd8ce', '#c4bfb3', '#efece4'], [1, 0.35, 1], 0.011), sound: ['loica', 0.5], fall: 'loica' },
  glass: { chips: chip(12, ['#cfe6ee', '#e8f4f8', '#9fc4d0'], [1, 0.25, 1], 0.009), sound: ['racha', 0.6], fall: 'racha', hard: 1 },
  leaf: { chips: chip(8, ['#4a6b34', '#64823f', '#37512a'], [0.5, 0.08, 1.8], 0.014, 6), sound: ['papel', 0.4, 0.8], fall: null },
  earth: { chips: chip(16, ['#3b2a1d', '#543c29', '#241910'], [1, 0.8, 1], 0.009), sound: ['tecido', 0.35, 0.7], fall: null }
};
// Cracks run out from where it was struck, and others join them round it.
const drawCracks = (g, w) => {
  const rand = seeded(90210);
  g.clearRect(0, 0, w, w);
  const c = w / 2;
  const spokes = [];
  const N = 17;
  const line = (points, width, alpha) => {
    [[width * 2.6, `rgba(0,0,0,${alpha * 0.35})`, 1.5], [width, `rgba(236,248,255,${alpha})`, 0]].forEach(([lw, style, off]) => {
      g.lineWidth = lw;
      g.strokeStyle = style;
      g.beginPath();
      points.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x + off, y + off));
      g.stroke();
    });
  };
  for (let i = 0; i < N; i++) {
    let a = ((i + rand() * 0.7) / N) * Math.PI * 2;
    const points = [[c, c]];
    const long = c * (0.45 + rand() * 0.53);
    for (let r = 0; r < long; ) {
      r += 10 + rand() * 34;
      a += (rand() - 0.5) * 0.13;
      points.push([c + Math.cos(a) * Math.min(r, long), c + Math.sin(a) * Math.min(r, long)]);
    }
    spokes.push(points);
    points.slice(1).forEach((p, k) => line([points[k], p], 2.6 * (1 - k / points.length) + 0.7, 0.95 - (0.6 * k) / points.length));
    if (rand() < 0.8) {
      const from = points[Math.floor(points.length * (0.3 + rand() * 0.4))];
      const b = a + (rand() < 0.5 ? 0.6 : -0.6);
      line([from, [from[0] + Math.cos(b) * c * 0.16, from[1] + Math.sin(b) * c * 0.16], [from[0] + Math.cos(b + 0.1) * c * 0.3, from[1] + Math.sin(b + 0.1) * c * 0.3]], 1.1, 0.6);
    }
  }
  [0.05, 0.1, 0.17, 0.27, 0.4].forEach((r, ring) =>
    spokes.forEach((s, i) => {
      if (rand() < 0.16 + ring * 0.13) return;
      const pick = points => points.reduce((best, p) => (Math.abs(Math.hypot(p[0] - c, p[1] - c) - r * c) < Math.abs(Math.hypot(best[0] - c, best[1] - c) - r * c) ? p : best));
      const at = points => {
        const p = pick(points);
        const k = (r * c * (0.9 + rand() * 0.2)) / (Math.hypot(p[0] - c, p[1] - c) || 1);
        return [c + (p[0] - c) * k, c + (p[1] - c) * k];
      };
      line([at(s), at(spokes[(i + 1) % N])], 1.5 - ring * 0.15, 0.8 - ring * 0.1);
    })
  );
  // Crushed white where it was hit.
  const s = g.createRadialGradient(c, c, 0, c, c, w * 0.035);
  s.addColorStop(0, 'rgba(245,252,255,0.95)');
  s.addColorStop(0.5, 'rgba(235,246,252,0.5)');
  s.addColorStop(1, 'rgba(235,246,252,0)');
  g.fillStyle = s;
  g.fillRect(0, 0, w, w);
};
// What a broken screen shows: columns stuck in one colour, and ink where the cells burst.
const drawDead = (g, w, h) => {
  const rand = seeded(1234);
  g.clearRect(0, 0, w, h);
  for (let i = 0; i < 26; i++) {
    g.fillStyle = ['#ff2bd6', '#27ff7a', '#2bb8ff', '#ffffff', '#ffe14a', '#000000'][Math.floor(rand() * 6)];
    g.globalAlpha = 0.5 + rand() * 0.5;
    g.fillRect((0.12 + rand() ** 1.5 * 0.8) * w, 0, rand() < 0.2 ? 7 : 1.5, h);
  }
  g.globalAlpha = 1;
  // (First its violet edge, then the ink itself over all of that.)
  const spots = Array.from({ length: 60 }, () => [w * (0.34 + (rand() + rand()) * 0.15), h * (0.36 + (rand() + rand()) * 0.13), h * (0.02 + rand() ** 2 * 0.17)]);
  [['rgba(70,30,130,0.5)', 1.14, 0.7], ['rgba(3,2,8,1)', 1, 0.86]].forEach(([tone, k, hard]) =>
    spots.forEach(([x, y, r0]) => {
      const r = r0 * k;
      const s = g.createRadialGradient(x, y, r * hard, x, y, r);
      s.addColorStop(0, tone);
      s.addColorStop(1, tone.replace(/[\d.]+\)$/, '0)'));
      g.fillStyle = s;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    })
  );
};

const isGlow = m => m.isShaderMaterial || m.blending === THREE.AdditiveBlending || m.blending === THREE.CustomBlending || m.userData.shade || (m.isMeshBasicMaterial && m.transparent);

/**
 * room: the group in metres. elsewhere: what else stands in the room, but not in `room`. roaming(): what moves about by
 * itself (things that fall must be told where it is).
 */
export function buildWreck(kit, room, { elsewhere = [], roaming = () => [] } = {}) {
  const everything = visit => [...room.children, ...elsewhere].forEach(visit);
  const { std, basic, tex, mats } = kit;
  const root = new THREE.Group();
  // (On the weaker machines not until somebody goes for the sword: `arm`.)
  let able = isHigh;
  if (able) room.add(root);
  const mesh = (geometry, material, parent = root) => {
    const m = new THREE.Mesh(geometry, material);
    m.userData.wreck = true;
    parent.add(m);
    return m;
  };

  // --- Materials: made (and compiled) with the rest of the room, on samples nobody sees ------------------------------
  const over = { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 };
  const look = buildCutLook(kit);
  const crackMap = tex(canvasTexture(1024, 1024, drawCracks));
  crackMap.anisotropy = 8;
  const crackMaterial = basic({ color: '#dfeaf0', map: crackMap, side: THREE.DoubleSide, ...over, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const deadMaterial = basic({ map: tex(canvasTexture(1024, 512, drawDead)), toneMapped: false, side: THREE.DoubleSide, ...over });
  const offMaterial = std({ color: '#040507', metalness: 0.1, roughness: 0.14, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const shardMaterial = std({ color: '#cfe4ec', metalness: 0, roughness: 0.04, transparent: true, opacity: 1, depthWrite: false, side: THREE.DoubleSide });
  // Broken glass: next to nothing seen flat on, its broken edges bright and a little green. (rim: 1 on an edge's face;
  // how far out from the middle of the shard.)
  shardMaterial.userData.own = { key: 'shard', compile: shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 rim;\nvarying vec2 vRim;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRim = rim;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vRim;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float outline = smoothstep(1.0 - 1.6 * fwidth(vRim.y), 1.0, vRim.y) * (1.0 - vRim.x);
        float slant = 1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition)));
        diffuseColor.rgb = mix(vec3(0.16, 0.21, 0.21), vec3(0.42, 0.68, 0.6), max(outline, vRim.x));
        diffuseColor.a = max(0.07 + 0.34 * pow(slant, 4.0), max(outline * 0.3, vRim.x * 0.55));`);
  } };
  // Splinters, loose threads and torn wires, each in its own colour.
  const fringe = std({ color: '#ffffff', vertexColors: true, metalness: 0, roughness: 0.9, side: THREE.DoubleSide });
  const kindOf = material => {
    if (material.userData.kind) return material.userData.kind;
    const known = { walnut: 'wood', leather: 'fabric', weave: 'fabric', rubber: 'plastic', ceramic: 'ceramic', blackGlass: 'glass', glass: 'glass', smoked: 'glass', carbon: 'plastic', thread: 'fabric' };
    const name = Object.keys(known).find(k => mats[k] === material);
    if (name) return known[name];
    if (material.isMeshBasicMaterial) return 'plastic';
    if (material.transparent && material.opacity < 0.7) return 'glass';
    return material.metalness > 0.45 ? 'metal' : 'plastic';
  };
  // (solidly: of a thing that is no machine: no boards and cables in it, however thick it is.)
  const solidly = material => {
    const core = coreOf(material);
    return core && { ...core, hollow: null };
  };
  const coreOf = material => {
    if (isGlow(material) || (material.transparent && !material.userData.kind)) return null;
    const kind = kindOf(material);
    const inside = look.inside(material.userData.inside ?? kind);
    return inside && { kind, ...inside };
  };

  // --- Chips, sparks and dust: a fixed number of each, used again and again ------------------------------------------------
  const nothing = new THREE.Matrix4().makeScale(0, 0, 0);
  const pool = (geometry, material, many) => {
    const it = new THREE.InstancedMesh(geometry, material, many);
    for (let i = 0; i < many; i++) (it.setMatrixAt(i, nothing), it.setColorAt(i, new THREE.Color('#ffffff')));
    it.frustumCulled = false;
    it.userData.wreck = true;
    root.add(it);
    return { mesh: it, next: 0, live: new Map(), high: new Map() };
  };
  const nugget = new THREE.IcosahedronGeometry(1, 0);
  {
    const p = nugget.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
      const k = 0.72 + 0.4 * Math.abs(Math.sin(x * 7.3 + y * 3.1 + z * 5.7));
      p.setXYZ(i, x * k, y * k, z * k);
    }
    nugget.computeVertexNormals();
  }
  const chips = pool(nugget, std({ color: '#ffffff', metalness: 0, roughness: 0.8 }), CHIPS);
  chips.mesh.castShadow = true;
  const sparks = pool(new THREE.BoxGeometry(1, 1, 1), basic({ color: '#ffffff', toneMapped: false }), SPARKS);
  const puffMap = tex(
    canvasTexture(128, 128, (g, w) => {
      const rand = seeded(8);
      g.clearRect(0, 0, w, w);
      for (let i = 0; i < 26; i++) {
        const [a, r, s] = [rand() * 6.3, rand() * w * 0.22, w * (0.1 + rand() * 0.17)];
        const [x, y] = [w / 2 + Math.cos(a) * r, w / 2 + Math.sin(a) * r];
        const c = g.createRadialGradient(x, y, 0, x, y, s);
        c.addColorStop(0, 'rgba(255,255,255,0.2)');
        c.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = c;
        g.fillRect(0, 0, w, w);
      }
    })
  );
  const puffs = Array.from({ length: PUFFS }, () => {
    const it = mesh(new THREE.PlaneGeometry(1, 1), basic({ map: puffMap, transparent: true, depthWrite: false, opacity: 0 }));
    it.visible = false;
    it.renderOrder = 12;
    it.layers.set(5);
    return { it, t: 1, life: 1, from: 0.1, to: 0.4, dark: 0.4, v: new THREE.Vector3() };
  });
  let puffed = 0;
  const [a, b, c, o, w1] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const [q, m4, colour] = [new THREE.Quaternion(), new THREE.Matrix4(), new THREE.Color()];
  const any = (k = 1) => (Math.random() - 0.5) * 2 * k;
  const pick = list => list[Math.floor(Math.random() * list.length)];

  const throwChip = (at, velocity, size, shape, tint, drag = 0) => {
    const i = (chips.next = (chips.next + 1) % CHIPS);
    chips.high.delete(i);
    const s = size * (0.45 + Math.random() * 1.1);
    chips.live.set(i, { p: at.clone(), v: velocity.clone(), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(any(3), any(3), any(3))), w: new THREE.Vector3(any(14), any(14), any(14)), s: new THREE.Vector3(...shape).multiplyScalar(s), drag, still: 0 });
    chips.mesh.setColorAt(i, tint.isColor ? tint : colour.set(tint));
    chips.mesh.instanceColor.needsUpdate = true;
  };
  const throwSpark = (at, velocity, tint = '#ffd27a') => {
    const i = (sparks.next = (sparks.next + 1) % SPARKS);
    sparks.live.set(i, { p: at.clone(), v: velocity.clone(), t: 0, life: 0.25 + Math.random() * 0.5, hot: new THREE.Color(tint) });
  };
  const puff = (at, tint, { from = 0.06, to = 0.32, life = 0.9, dark = 0.4, rise = 0.12 } = {}) => {
    const p = puffs[(puffed = (puffed + 1) % PUFFS)];
    Object.assign(p, { t: 0, life, from, to, dark });
    p.v.set(any(0.12), rise + any(0.04), any(0.12));
    p.it.position.copy(at);
    p.it.material.color.set(tint);
    p.it.rotation.z = any(3);
    p.it.visible = true;
  };
  // out: the way things fly off (a unit vector), along: the way the blade went.
  const burst = (at, out, along, { many, colours, shape, size, drag }, k = 1) => {
    for (let i = 0; i < many * k; i++) throwChip(at, a.copy(out).multiplyScalar(0.5 + Math.random() * 1.5).addScaledVector(along, 0.3 + Math.random() * 1.3).add(b.set(any(0.7), 0.4 + Math.random() * 1.1, any(0.7))), size, shape, pick(colours), drag);
  };
  const shower = (at, out, along, many, tints = ['#ffe2a0', '#ffc255', '#ff9a3c', '#fff6df']) => {
    for (let i = 0; i < many; i++) throwSpark(at, a.copy(out).multiplyScalar(0.6 + Math.random() * 2.6).addScaledVector(along, 0.5 + Math.random() * 2.8).add(b.set(any(1.3), Math.random() * 1.7, any(1.3))), pick(tints));
  };

  // --- What things fall on, and against ------------------------------------------------------------------------------------------
  const physics = buildPhysics({
    everything: visit => everything(x => x !== root && visit(x)),
    solid: x => x.isMesh && !x.isInstancedMesh && Boolean(x.layers.mask & 1) && !Array.isArray(x.material) && !x.isReflector && (!isGlow(x.material) || Boolean(x.userData.solid || x.userData.thing?.pane)),
    toRoom: x => toRoom(x)
  });

  // --- Pieces: solid things that fall --------------------------------------------------------------------------------------------------
  const pieces = [];
  let sputters = [];
  const box3 = new THREE.Box3();
  const freed = ({ group, box, hulls }, { kind = 'metal', sheet = false, still = false, of = null, home = null, whole = false, foot = null, stands = false, pins = null, local = false, from = null, plain = false } = {}) => {
    root.add(group);
    const piece = {
      group, size: box.getSize(new THREE.Vector3()).max(a.setScalar(0.004)), hulls, kind, sheet, still, of, whole, foot, stands, pins, local, from, plain, fixed: still,
      v: new THREE.Vector3(), w: new THREE.Vector3(), age: 0, rung: false, body: null, flung: false,
      // (Where it goes back to: from its own frame to the room's, when all was whole.)
      home: home ?? new THREE.Matrix4().makeTranslation(group.position.x, group.position.y, group.position.z)
    };
    // (A sheet of paper: which way it faces, in its own frame.)
    if (sheet) piece.face = ['x', 'y', 'z'].reduce((best, k) => (piece.size[k] < piece.size[best] ? k : best), 'x');
    group.userData.piece = piece;
    pieces.push(piece);
    return piece;
  };
  // Held to the wall behind it by one pin (the room's place) only, a sheet swings round it (radians) and hangs there.
  const hang = (piece, pin, angle) => (piece.swing = { pin: pin.clone(), angle, t: 0, from: piece.group.position.clone(), turned: piece.group.quaternion.clone() });
  const drop = piece => {
    const at = pieces.indexOf(piece);
    if (at < 0) return; // (gone already)
    pieces.splice(at, 1);
    physics.lose(piece.body);
    piece.body = null;
    piece.group.removeFromParent();
    piece.group.traverse(x => {
      if (!x.geometry || x.userData.lent) return;
      // (What it shares with others is not its to throw away.)
      if (x.userData.shares) Object.keys(x.geometry.attributes).forEach(k => x.geometry.deleteAttribute(k));
      x.geometry.dispose();
    });
  };
  // Everything can be cut again and again; when there are too many bits, the least of those lying about goes.
  // (keep: not that one, it is about to be cut.)
  const thin = (keep = null) => {
    while (pieces.length >= PIECES) {
      // (Those at rest first. Blow upon blow nothing ever rests: then any that has been down for a while.)
      const loose = pieces.filter(p => !p.fixed && !p.whole && p !== keep);
      const idle = loose.filter(p => p.still);
      const spare = idle.length ? idle : loose.filter(p => p.age > 0.8);
      if (!spare.length) return;
      drop(spare.reduce((least, p) => (p.size.length() < least.size.length() ? p : least)));
    }
  };
  const land = (piece, speed) => {
    if (piece.rung || speed < 0.7) return;
    piece.rung = true;
    const { fall } = KINDS[piece.kind] ?? {};
    const big = piece.size.length();
    if (fall) play(fall === 'racha' ? 'racha-1' : fall, { at: room.localToWorld(piece.group.position.clone()), volume: Math.min(0.6, 0.16 + big * 0.35), rate: big > 0.6 ? 0.85 : big > 0.25 ? 1 : 1.35, near: 1.8, every: 0.12 });
  };
  const swing = (piece, dt) => {
    const { pin, angle, from, turned } = piece.swing;
    const t = (piece.swing.t += dt);
    const done = t > 1.1;
    const now = angle * (done ? 1 : 1 - Math.exp(-4.5 * t) * Math.cos(11 * t));
    q.setFromAxisAngle(o.set(0, 0, 1), now);
    piece.group.position.copy(from).sub(pin).applyQuaternion(q).add(pin);
    piece.group.position.z += 0.0016 * Math.min(1, t * 6);
    piece.group.quaternion.copy(q).multiply(turned);
    if (done) piece.swing = null;
  };
  // The dark under what has fallen: soft, and gone as it leaves the ground.
  const SHADES = 40;
  const shadeMap = tex(
    canvasTexture(128, 128, (g, w) => {
      const s = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
      [[0, 1], [0.35, 0.82], [0.62, 0.42], [0.85, 0.1], [1, 0]].forEach(([k, v]) => s.addColorStop(k, `rgba(0,0,0,${v})`));
      g.clearRect(0, 0, w, w);
      g.fillStyle = s;
      g.fillRect(0, 0, w, w);
    })
  );
  const pools = Array.from({ length: SHADES }, () => {
    const it = mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), basic({ map: shadeMap, transparent: true, depthWrite: false, opacity: 0, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    it.visible = false;
    it.renderOrder = 1;
    return it;
  });
  const corner = new THREE.Vector3();
  const shades = () => {
    const own = pieces.filter(p => !p.fixed && !p.sheet && p.size.length() > 0.09).sort((x, y) => y.size.length() - x.size.length());
    pools.forEach((pool, i) => {
      const piece = own[i];
      pool.visible = Boolean(piece?.body);
      if (!pool.visible) return;
      if (piece.body.isSleeping() && pool.userData.of === piece && pool.userData.done) return;
      const { group, size } = piece;
      // (How wide it is as it lies now.)
      const [ex, ey, ez] = [0, 1, 2].map(k => {
        corner.set(0, 0, 0);
        ['x', 'y', 'z'].forEach(axis => ((o.set(0, 0, 0)[axis] = size[axis] / 2), o.applyQuaternion(group.quaternion), corner.setComponent(k, corner.getComponent(k) + Math.abs(o.getComponent(k)))));
        return corner.getComponent(k);
      });
      const low = group.position.y - ey;
      const down = physics.below(o.set(group.position.x, low + 0.012, group.position.z), 1.2, piece.body);
      const gap = down === null ? 1 : Math.max(0, down - 0.012);
      pool.position.set(group.position.x, down === null ? 0.003 : low + 0.012 - down + 0.003, group.position.z);
      pool.scale.set(ex * 2.25 + 0.05 + gap * 0.3, 1, ez * 2.25 + 0.05 + gap * 0.3);
      pool.material.opacity = 0.62 * Math.max(0, 1 - gap / 0.8);
      Object.assign(pool.userData, { of: piece, done: piece.body.isSleeping() });
    });
  };
  const fall = dt => {
    pieces.forEach(piece => piece.swing && swing(piece, dt));
    if (!physics.ready) return;
    let loose = false;
    let made = 0;
    [...pieces].sort((x, y) => x.fixed - y.fixed).forEach(piece => {
      const { group, v, w, sheet, face } = piece;
      if (piece.swing) return;
      if (!piece.body) {
        // (What stays can wait for a frame with nothing else to make.)
        if (piece.fixed && made) return;
        made += 1;
        piece.body = physics.body(group, piece.hulls, piece);
      }
      if (piece.fixed) return;
      const { body } = piece;
      if (!piece.flung) (body.setLinvel(v, true), body.setAngvel(w, true), (piece.flung = true));
      if (body.isSleeping()) {
        // (Come to rest with nothing under it: caught on something. It is shaken loose, a few times at most.)
        if (piece.checked) return;
        piece.checked = true;
        const out = (piece.shaken ?? 0) < 6 && physics.rests(body);
        if (!out) return;
        piece.shaken = (piece.shaken ?? 0) + 1;
        physics.slip(body, out);
        Object.assign(piece, { age: 0.2, grips: false });
      }
      piece.checked = false;
      loose = true;
      piece.age += dt;
      if (piece.age > 0.75 && !piece.grips) (physics.grip(body, piece.kind), (piece.grips = true));
      if (sheet) {
        // Paper: the air holds it by its face and lets it slip along its edge, so it swings as it comes down.
        v.copy(body.linvel());
        w.copy(body.angvel());
        const n = a.set(0, 0, 0);
        n[face] = 1;
        n.applyQuaternion(group.quaternion);
        const through = v.dot(n);
        const held = 1 - Math.exp(-dt * (4 + 9 * Math.abs(through)));
        v.addScaledVector(n, -through * held).multiplyScalar(1 - 0.5 * dt);
        w.addScaledVector(b.crossVectors(n, v), through * dt * 7).multiplyScalar(1 - 2.6 * dt).clampLength(0, 7);
        body.setLinvel(v, true);
        body.setAngvel(w, true);
      }
      piece.was = body.linvel().y;
    });
    shades();
    if (!loose) return;
    physics.refresh(roaming());
    physics.step(dt);
    pieces.forEach(piece => {
      if (piece.fixed || !piece.body) return;
      const at = piece.body.translation();
      piece.group.position.set(at.x, at.y, at.z);
      const turned = piece.body.rotation();
      piece.group.quaternion.set(turned.x, turned.y, turned.z, turned.w);
      const now = piece.body.linvel().y;
      if (piece.was < -0.7 && now - piece.was > 0.45) land(piece, -piece.was);
      piece.still = piece.body.isSleeping();
    });
  };
  // What was held up until now falls too.
  const letGo = piece => {
    if (!piece.fixed) return;
    physics.lose(piece.body);
    Object.assign(piece, { body: null, fixed: false, swing: null, grips: false });
  };
  const wake = piece => Object.assign(piece, { still: false, flung: false, age: 0, rung: false });

  // --- Glass falling in pieces: one mesh a pane, each shard moved by hand --------------------------------------------------------------
  const falls = [];
  const clip = (polygon, inside, meet) => {
    const out = [];
    polygon.forEach((p, i) => {
      const from = polygon[(i + polygon.length - 1) % polygon.length];
      const [x, y] = [inside(from), inside(p)];
      if (x !== y) out.push(meet(from, p));
      if (y) out.push(p);
    });
    return out;
  };
  // at: where it was struck, across and up from its middle; [w, h]: its size; onto(x, y, out, normal): where a point of
  // it is in the room and which way the glass faces there; push: the way the blow went.
  const shatter = ({ at: [hx, hy], size: [w, h], onto, push, thick = 0.006, fine = 1 }) => {
    const spokes = Math.round(15 * fine);
    const rings = [0, 0.05, 0.11, 0.2, 0.32, 0.48, 0.7, 1, 1.45, 2.1, 3.2, 5];
    const turns = Array.from({ length: spokes }, (_, i) => ((i + Math.random() * 0.75) / spokes) * Math.PI * 2);
    const jag = rings.map(r => turns.map(() => r * (0.86 + Math.random() * 0.28)));
    const corner = (i, k) => {
      const t = turns[k % spokes] + rings[i] * 0.05 * Math.sin(k * 5.1 + i);
      return [hx + Math.cos(t) * jag[i][k % spokes], hy + Math.sin(t) * jag[i][k % spokes]];
    };
    const [positions, shards, rims] = [[], [], []];
    // (No sheet of it stays bigger than a hand or two.)
    const broken = shape => {
      const [p, r] = shape.reduce((best, p) => shape.reduce((b, r) => (Math.hypot(p[0] - r[0], p[1] - r[1]) > Math.hypot(b[0][0] - b[1][0], b[0][1] - b[1][1]) ? [p, r] : b), best), [shape[0], shape[1]]);
      const long = Math.hypot(p[0] - r[0], p[1] - r[1]);
      if (long < 0.2 + Math.random() * 0.2) return [shape];
      const k = 0.38 + Math.random() * 0.24;
      const [x, y] = [p[0] + (r[0] - p[0]) * k, p[1] + (r[1] - p[1]) * k];
      const t = Math.atan2(r[1] - p[1], r[0] - p[0]) + any(0.55);
      const far = q => (q[0] - x) * Math.cos(t) + (q[1] - y) * Math.sin(t);
      return [1, -1].flatMap(s => {
        const part = clip(shape, q => far(q) * s >= 0, (q, z) => {
          const m = far(q) / (far(q) - far(z));
          return [q[0] + (z[0] - q[0]) * m, q[1] + (z[1] - q[1]) * m];
        });
        return part.length < 3 ? [] : part.length === shape.length && long < 0.05 ? [part] : broken(part);
      });
    };
    const normal = new THREE.Vector3();
    for (let i = 0; i + 1 < rings.length; i++)
      for (let k = 0; k < spokes; k++) {
        let shape = i ? [corner(i, k), corner(i + 1, k), corner(i + 1, k + 1), corner(i, k + 1)] : [[hx, hy], corner(1, k), corner(1, k + 1)];
        [[0, -w / 2, 1], [0, w / 2, -1], [1, -h / 2, 1], [1, h / 2, -1]].forEach(([d, edge, s]) => {
          shape = clip(shape, p => (p[d] - edge) * s >= 0, (p, r) => {
            const t = (edge - p[d]) / (r[d] - p[d]);
            return [p[0] + (r[0] - p[0]) * t, p[1] + (r[1] - p[1]) * t];
          });
        });
        if (shape.length < 3) continue;
        broken(shape).forEach(shape => {
          const mid = shape.reduce((s, p) => [s[0] + p[0] / shape.length, s[1] + p[1] / shape.length], [0, 0]);
          const centre = onto(...mid, new THREE.Vector3(), normal);
          const sides = [1, -1].map(s => shape.map(p => onto(...p, new THREE.Vector3(), a).addScaledVector(normal, (s * thick) / 2).sub(centre)));
          const from = positions.length / 3;
          const add = (...points) => points.forEach(p => positions.push(p.x, p.y, p.z));
          const heart = [1, -1].map(s => normal.clone().multiplyScalar((s * thick) / 2));
          shape.forEach((_, j) => {
            const e = (j + 1) % shape.length;
            add(heart[0], sides[0][j], sides[0][e], heart[1], sides[1][e], sides[1][j]);
            rims.push(0, 0, 0, 1, 0, 1, 0, 0, 0, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1);
            add(sides[0][j], sides[1][j], sides[1][e], sides[0][j], sides[1][e], sides[0][e]);
          });
          const far = Math.hypot(mid[0] - hx, mid[1] - hy);
          shards.push({
            from, to: positions.length / 3, p: centre, home: centre.clone(), n: normal.clone(), q: new THREE.Quaternion(),
            wait: far * 0.22 + Math.random() * 0.06,
            v: push.clone().multiplyScalar((1.7 * Math.random() + 0.5) / (1 + far * 4)).add(b.set(any(0.35), 0.2 * Math.random(), any(0.35))),
            w: new THREE.Vector3(any(4), any(3), any(4)).multiplyScalar(1 / (0.5 + far)), down: false, still: false
          });
        });
      }
    const rest = new Float32Array(positions);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(rest.length), 3).setUsage(THREE.DynamicDrawUsage));
    const flat = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(rest, 3));
    flat.computeVertexNormals();
    const normals = flat.attributes.normal.array;
    geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(normals), 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((rest.length / 3) * 2), 2));
    geometry.setAttribute('rim', new THREE.BufferAttribute(new Float32Array(rims), 2));
    const it = mesh(geometry, shardMaterial);
    it.frustumCulled = false;
    it.renderOrder = 3;
    it.receiveShadow = true;
    const fall = { it, shards, rest, normals, busy: true, rung: 0 };
    falls.push(fall);
    writeShards(fall);
    // (The floor can only hold so much.)
    if (falls.length > 9) falls.splice(0, 1).forEach(f => (f.it.removeFromParent(), f.it.geometry.dispose()));
  };
  const writeShards = ({ it, shards, rest, normals }) => {
    const [p, n] = [it.geometry.attributes.position, it.geometry.attributes.normal];
    shards.forEach(s => {
      if (s.still && s.written) return;
      s.written = s.still;
      m4.makeRotationFromQuaternion(s.q);
      const e = m4.elements;
      for (let i = s.from * 3; i < s.to * 3; i += 3) {
        const [x, y, z, u, v, w] = [rest[i], rest[i + 1], rest[i + 2], normals[i], normals[i + 1], normals[i + 2]];
        p.array[i] = e[0] * x + e[4] * y + e[8] * z + s.p.x;
        p.array[i + 1] = e[1] * x + e[5] * y + e[9] * z + s.p.y;
        p.array[i + 2] = e[2] * x + e[6] * y + e[10] * z + s.p.z;
        n.array[i] = e[0] * u + e[4] * v + e[8] * w;
        n.array[i + 1] = e[1] * u + e[5] * v + e[9] * w;
        n.array[i + 2] = e[2] * u + e[6] * v + e[10] * w;
      }
    });
    p.needsUpdate = n.needsUpdate = true;
  };
  const stepShards = (fall, dt) => {
    let moving = 0;
    fall.shards.forEach(s => {
      if (s.still) return;
      moving += 1;
      if ((s.wait -= dt) > 0) return;
      s.v.y -= G * dt;
      const turn = s.w.length();
      if (turn > 1e-4) s.q.premultiply(q.setFromAxisAngle(a.copy(s.w).divideScalar(turn), turn * dt));
      const hit = physics.meets(s.p, s.v.x * dt, s.v.y * dt - 0.004, s.v.z * dt);
      if (!hit) {
        s.p.addScaledVector(s.v, dt);
        if (s.down) s.q.slerp(s.flat, 0.2);
        return;
      }
      s.p.addScaledVector(s.v, dt * hit.t);
      if (hit.y < 0.6) {
        // Off the side of something, and on down.
        const into = s.v.x * hit.x + s.v.y * hit.y + s.v.z * hit.z;
        s.v.addScaledVector(c.set(hit.x, hit.y, hit.z), -1.25 * into);
        s.p.addScaledVector(c, 0.002);
        if ((s.stuck = (s.stuck ?? 0) + 1) > 90) s.still = true;
        return;
      }
      // Down, it tips over and lies flat on whatever is there.
      if (!s.down) {
        s.down = true;
        s.lay = 0;
        s.v.set(s.v.x * 0.5 + any(0.35), 0.25 + Math.random() * 0.5, s.v.z * 0.5 + any(0.35));
        const n = a.copy(s.n).applyQuaternion(s.q);
        const up = b.set(hit.x, hit.y, hit.z);
        s.flat = new THREE.Quaternion().setFromUnitVectors(n, n.dot(up) < 0 ? up.negate() : up).multiply(s.q);
        s.p.y += 0.004;
        if (fall.rung++ === 4) play('parte-2', { at: room.localToWorld(s.p.clone()), volume: 0.4, near: 2, every: 0.2 });
      } else {
        s.lay = Math.min(1, s.lay + dt * 5);
        s.q.slerp(s.flat, s.lay);
        s.v.set(s.v.x, 0, s.v.z).multiplyScalar(Math.exp(-dt * 7));
        s.w.set(0, 0, 0);
        s.p.y += 0.0042 + Math.random() * 0.0005;
        if (s.lay >= 1 && s.v.length() < 0.1) s.still = true;
      }
    });
    fall.busy = moving > 0;
    writeShards(fall);
  };

  // --- Marks -------------------------------------------------------------------------------------------------------------------------------------
  const marks = [];
  const inverse = new THREE.Matrix4();
  const toRoom = object => new THREE.Matrix4().multiplyMatrices(inverse, object.matrixWorld);
  // (on: of each part of the mark, where the part of the object it lies on begins.)
  const put = (object, geometry, material, order, parts, on) => {
    const it = mesh(geometry, material, object);
    it.matrixWorld.copy(object.matrixWorld); // (it may be cut again before the next picture is drawn)
    Object.assign(it.userData, { parts, on });
    it.layers.mask = object.layers.mask;
    it.renderOrder = order;
    it.receiveShadow = true;
    it.userData.mark = true;
    marks.push(it);
    if (marks.length > MARKS) remove(marks.shift());
    return it;
  };
  const remove = it => {
    it.removeFromParent();
    if (!it.userData.lent) it.geometry.dispose();
  };
  // Along `line` ([{ p, n }], the room's metres) on the surface of `object`, opened as its kind is (hole: a thrust).
  const gash = (object, line, kind, hole = false) => {
    if (line.length < 2) return;
    const { row, wide, deep, lip } = OPENS[kind];
    const matrix = toRoom(object);
    const back = matrix.clone().invert();
    const turn = new THREE.Matrix3().setFromMatrix4(back);
    const [position, normal, uv, cut, across, index] = [[], [], [], [], [], []];
    const lengths = [0];
    for (let i = 1; i < line.length; i++) lengths.push(lengths[i - 1] + line[i].p.distanceTo(line[i - 1].p));
    const long = lengths[lengths.length - 1];
    if (long < 0.004) return;
    const from = Math.random() * 40;
    const [open, down] = [wide * (0.8 + Math.random() * 0.5) * (hole ? 1.25 : 1), deep * (0.8 + Math.random() * 0.4) * (hole ? 3 : 1)];
    colour.set(tintOf(object.material));
    const light = colour.r * 0.3 + colour.g * 0.6 + colour.b * 0.1;
    const sides = [];
    line.forEach(({ p, n }, i) => {
      const along = a.subVectors(line[Math.min(line.length - 1, i + 1)].p, line[Math.max(0, i - 1)].p).normalize();
      const side = new THREE.Vector3().crossVectors(along, n).normalize();
      sides.push(side);
      // (Widest in the middle, closing to nothing at either end; the point goes in deepest where the blow was hardest.)
      const taper = Math.max(0.03, Math.sin(Math.PI * Math.min(1, Math.max(0, lengths[i] / long)))) ** (hole ? 0.55 : 0.5);
      [-1, 1].forEach(s => {
        const x = s * open * taper * lip;
        const at = b.copy(p).addScaledVector(side, x).addScaledVector(n, 0.0011).applyMatrix4(back);
        position.push(at.x, at.y, at.z);
        const up = c.copy(n).applyMatrix3(turn).normalize();
        normal.push(up.x, up.y, up.z);
        const over = c.copy(side).applyMatrix3(turn).normalize();
        across.push(over.x, over.y, over.z);
        uv.push(from + lengths[i], light);
        cut.push(open * taper, down * taper, row, x);
      });
      if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('cut', new THREE.Float32BufferAttribute(cut, 4));
    g.setAttribute('across', new THREE.Float32BufferAttribute(across, 3));
    g.setIndex(index);
    const owner = i => partAt(object, line[i].corner)?.[0] ?? 0;
    put(object, g, look.groove, 2, line.slice(1).map((_, i) => [i * 6, 6]), line.slice(1).map((_, i) => owner(i + 1)));
    const { tuft } = KINDS[kind];
    if (!tuft || hole) return;
    // What stands up out of it: splinters along its edges, or threads.
    const hairs = [];
    const whose = [];
    const many = Math.min(tuft === 'thread' ? 34 : 22, Math.round(long / (tuft === 'thread' ? 0.011 : 0.022)));
    for (let k = 0; k < many; k++) {
      const s = (0.05 + 0.9 * ((k + Math.random()) / many)) * long;
      const i = Math.max(1, lengths.findIndex(l => l >= s));
      const { n } = line[i];
      const side = Math.random() < 0.5 ? -1 : 1;
      const half = open * Math.sin((Math.PI * s) / long) ** 0.5;
      const at = line[i - 1].p.clone().lerp(line[i].p, (s - lengths[i - 1]) / (lengths[i] - lengths[i - 1] || 1)).addScaledVector(sides[i], side * half * 0.92);
      const along = line[i].p.clone().sub(line[i - 1].p).normalize();
      whose.push(owner(i));
      if (tuft === 'thread') hairs.push(hair(at, new THREE.Vector3().addScaledVector(sides[i], -side * (0.2 + Math.random())).addScaledVector(along, any(0.9)).addScaledVector(n, 0.15 + Math.random() * 0.5), 0.004 + Math.random() * 0.011, 0.00022, tintOf(object.material, 1.5), 0.6));
      else hairs.push(hair(at, new THREE.Vector3().addScaledVector(along, any(1.5)).addScaledVector(n, 0.12 + Math.random() * 0.45).addScaledVector(sides[i], side * Math.random() * 0.3), 0.006 + Math.random() ** 2 * 0.024, 0.0006 + Math.random() * 0.0008, pick(PALE), 0.06));
    }
    const stubble = tufts(hairs, back);
    put(object, stubble, fringe, 0, stubble.userData.parts, whose).castShadow = true;
  };
  const PALE = ['#c89a66', '#b98652', '#d9b382', '#9a6a3e'];
  const tintOf = (material, k = 1) => `#${colour.copy(material.color ?? colour.set('#555555')).multiplyScalar(material.map ? 0.32 * k : k).getHexString()}`;
  // A splinter, a thread, a wire: from `at`, leaning along `way`, so long and so thick, bent by `droop`.
  const hair = (at, way, long, thick, tint, droop, tip = null) => ({ at, way: way.normalize().clone(), long, thick, tint, droop, tip });
  const tufts = (hairs, back = null) => {
    const [position, tints, index, parts] = [[], [], [], []];
    const [p, dir, u, v] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    hairs.forEach(({ at, way, long, thick, tint, droop, tip }) => {
      const steps = droop > 0.3 ? 5 : 1;
      parts.push([index.length, steps * 24]);
      const bend = new THREE.Vector3(any(1), any(1) - 0.6, any(1)).multiplyScalar(droop);
      p.copy(at);
      dir.copy(way);
      for (let k = 0; k <= steps; k++) {
        const t = k / steps;
        u.set(Math.abs(dir.y) > 0.9 ? 1 : 0, Math.abs(dir.y) > 0.9 ? 0 : 1, 0).cross(dir).normalize();
        v.crossVectors(dir, u);
        const r = thick * (tip ? 1 : 1 - 0.85 * t);
        colour.set(tip && k === steps ? tip : tint);
        const first = position.length / 3;
        for (let i = 0; i < 4; i++) {
          const angle = (i / 4) * Math.PI * 2;
          const corner = c.copy(p).addScaledVector(u, Math.cos(angle) * r).addScaledVector(v, Math.sin(angle) * r * (droop < 0.1 ? 0.45 : 1));
          if (back) corner.applyMatrix4(back);
          position.push(corner.x, corner.y, corner.z);
          tints.push(colour.r, colour.g, colour.b);
          if (k) index.push(first - 4 + i, first - 4 + ((i + 1) % 4), first + i, first + i, first - 4 + ((i + 1) % 4), first + ((i + 1) % 4));
        }
        p.addScaledVector(dir, long / steps);
        dir.addScaledVector(bend, 1 / steps).normalize();
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((position.length / 3) * 2), 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(tints, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    g.userData.parts = parts;
    return g;
  };
  // Along the outlines of a cut that went right through, on one of its two sides (out: the way that side looks).
  const WIRES = ['#a3231d', '#1c1d20', '#c79a1c', '#23539c', '#dcdcd8', '#1c1c1f'];
  const frayed = (half, out) => {
    const hairs = [];
    const [p, r] = [new THREE.Vector3(), new THREE.Vector3()];
    half.rims.forEach(({ kind, material, roomy, area, faces, loop, at }) => {
      if (roomy) {
        // Torn cables sticking out of it, their copper bare.
        const many = Math.min(9, 2 + Math.round(area * 260));
        for (let i = 0; i < many && hairs.length < 260; i++) {
          const [x, y, z] = pick(faces);
          const [s, t] = [Math.random(), Math.random()];
          const spot = { x: x.x + (y.x - x.x) * s * (1 - t) + (z.x - x.x) * t * s, y: x.y + (y.y - x.y) * s * (1 - t) + (z.y - x.y) * t * s };
          hairs.push(hair(at(spot, new THREE.Vector3()).addScaledVector(out, -0.002), out.clone().add(b.set(any(0.7), any(0.7), any(0.7))), 0.012 + Math.random() * 0.035, 0.0009 + Math.random() * 0.0006, pick(WIRES), 1.1, '#c8743a'));
        }
        return;
      }
      if (kind !== 'wood' && kind !== 'fabric') return;
      for (let i = 0; i < loop.length && hairs.length < 260; i++) {
        at(loop[i], p);
        at(loop[(i + 1) % loop.length], r);
        const long = p.distanceTo(r);
        const many = long * (kind === 'wood' ? 75 : 150);
        for (let k = Math.random(); k < many; k++) {
          const spot = p.clone().lerp(r, Math.random());
          if (kind === 'wood') hairs.push(hair(spot, out.clone().multiplyScalar(0.5 + Math.random()).add(b.set(any(0.5), any(0.5), any(0.5))), 0.004 + Math.random() ** 3 * 0.034, 0.0005 + Math.random() * 0.0011, pick(PALE), 0.05));
          else hairs.push(hair(spot, out.clone().multiplyScalar(0.4 + Math.random() * 0.6).add(b.set(any(0.8), any(0.6) - 0.3, any(0.8))), 0.003 + Math.random() ** 2 * 0.016, 0.00024, tintOf(material, 1.4), 0.9));
        }
      }
    });
    if (!hairs.length) return;
    const g = tufts(hairs);
    const it = mesh(g.translate(-half.group.position.x, -half.group.position.y, -half.group.position.z), fringe, half.group);
    it.userData.mark = true;
    it.userData.parts = g.userData.parts;
    it.castShadow = true;
  };

  // A sheet lying on `object`, as it does: cracks round `hit` as far across as `size`, or a dead picture over all of it.
  const cover = (object, material, lift, order, hit = null, size = 1) => {
    const source = object.geometry;
    const g = new THREE.BufferGeometry();
    const p = source.attributes.position.clone();
    const n = source.attributes.normal;
    const matrix = toRoom(object);
    const scale = matrix.getMaxScaleOnAxis();
    const uv = new Float32Array(p.count * 2);
    const turn = new THREE.Matrix3().getNormalMatrix(matrix);
    let [across, up] = [null, null];
    if (hit) {
      across = new THREE.Vector3(0, 1, 0).cross(hit.n);
      if (across.lengthSq() < 1e-3) across.set(1, 0, 0);
      across.normalize();
      up = new THREE.Vector3().crossVectors(hit.n, across);
    }
    const tilt = Math.random() * 6.3;
    const [cos, sin] = [Math.cos(tilt), Math.sin(tilt)];
    for (let i = 0; i < p.count; i++) {
      const away = a.fromBufferAttribute(n, i);
      const facing = hit ? b.copy(away).applyMatrix3(turn).dot(hit.n) : 1;
      if (hit) {
        const at = c.fromBufferAttribute(p, i).applyMatrix4(matrix).sub(hit.p);
        const [x, y] = [at.dot(across) / size, at.dot(up) / size];
        // (Round the back of a tube it is not seen.)
        uv[i * 2] = Math.abs(facing) > 0.05 || !object.userData.tube ? 0.5 + x * cos - y * sin : 9;
        uv[i * 2 + 1] = 0.5 + x * sin + y * cos;
      } else (uv[i * 2] = source.attributes.uv.getX(i)), (uv[i * 2 + 1] = source.attributes.uv.getY(i));
      const s = facing < 0 ? -1 : 1;
      p.setXYZ(i, p.getX(i) + (away.x * lift * s) / scale, p.getY(i) + (away.y * lift * s) / scale, p.getZ(i) + (away.z * lift * s) / scale);
    }
    g.setAttribute('position', p);
    g.setAttribute('normal', n.clone());
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    if (source.index) g.setIndex(source.index.clone());
    const it = mesh(g, material, object);
    it.matrixWorld.copy(object.matrixWorld);
    it.userData.parts = object.userData.parts ?? [[0, source.index ? source.index.count : p.count]];
    it.userData.on = it.userData.parts.map(([from]) => from);
    it.renderOrder = order;
    it.receiveShadow = true;
    it.userData.mark = true;
    marks.push(it);
    return it;
  };

  // --- Where the blade meets things ------------------------------------------------------------------------------------------------------
  const boxed = new WeakMap(); // (geometry → its triangles, CHUNK at a time, each with its box)
  const chunksOf = geometry => {
    let it = boxed.get(geometry);
    if (it) return it;
    const { array, stride, offset } = layout(geometry.attributes.position);
    const index = geometry.index?.array ?? null;
    const corners = index ? index.length : geometry.attributes.position.count;
    const many = Math.ceil(corners / 3 / CHUNK);
    const boxes = new Float32Array(many * 6);
    for (let k = 0; k < many; k++) {
      let [x0, y0, z0, x1, y1, z1] = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
      const end = Math.min(corners, (k + 1) * CHUNK * 3);
      for (let i = k * CHUNK * 3; i < end; i++) {
        const at = (index ? index[i] : i) * stride + offset;
        const [x, y, z] = [array[at], array[at + 1], array[at + 2]];
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
        if (z < z0) z0 = z;
        if (z > z1) z1 = z;
      }
      boxes.set([x0, y0, z0, x1, y1, z1], k * 6);
    }
    it = { array, stride, offset, index, corners, many, boxes };
    boxed.set(geometry, it);
    return it;
  };
  // The nearest of its triangles a ray meets before `most` (both in its own frame): { t, corner } or null.
  const pierce = (geometry, from, way, most) => {
    const { array, stride, offset, index, corners, many, boxes } = chunksOf(geometry);
    const [ix, iy, iz] = [1 / (way.x || 1e-12), 1 / (way.y || 1e-12), 1 / (way.z || 1e-12)];
    let [best, corner] = [most, -1];
    for (let k = 0; k < many; k++) {
      const i = k * 6;
      let [near, far] = [0, best];
      let [t0, t1] = [(boxes[i] - from.x) * ix, (boxes[i + 3] - from.x) * ix];
      near = Math.max(near, Math.min(t0, t1));
      far = Math.min(far, Math.max(t0, t1));
      [t0, t1] = [(boxes[i + 1] - from.y) * iy, (boxes[i + 4] - from.y) * iy];
      near = Math.max(near, Math.min(t0, t1));
      far = Math.min(far, Math.max(t0, t1));
      [t0, t1] = [(boxes[i + 2] - from.z) * iz, (boxes[i + 5] - from.z) * iz];
      near = Math.max(near, Math.min(t0, t1));
      far = Math.min(far, Math.max(t0, t1));
      if (near > far + 1e-6) continue;
      const end = Math.min(corners, (k + 1) * CHUNK * 3);
      for (let j = k * CHUNK * 3; j < end; j += 3) {
        const p0 = (index ? index[j] : j) * stride + offset;
        const p1 = (index ? index[j + 1] : j + 1) * stride + offset;
        const p2 = (index ? index[j + 2] : j + 2) * stride + offset;
        const [ax, ay, az] = [array[p0], array[p0 + 1], array[p0 + 2]];
        const [e1x, e1y, e1z] = [array[p1] - ax, array[p1 + 1] - ay, array[p1 + 2] - az];
        const [e2x, e2y, e2z] = [array[p2] - ax, array[p2 + 1] - ay, array[p2 + 2] - az];
        const [px, py, pz] = [way.y * e2z - way.z * e2y, way.z * e2x - way.x * e2z, way.x * e2y - way.y * e2x];
        const det = e1x * px + e1y * py + e1z * pz;
        if (det > -1e-14 && det < 1e-14) continue;
        const [sx, sy, sz] = [from.x - ax, from.y - ay, from.z - az];
        const u = (sx * px + sy * py + sz * pz) / det;
        if (u < 0 || u > 1) continue;
        const [qx, qy, qz] = [sy * e1z - sz * e1y, sz * e1x - sx * e1z, sx * e1y - sy * e1x];
        const v = (way.x * qx + way.y * qy + way.z * qz) / det;
        if (v < 0 || u + v > 1) continue;
        const t = (e2x * qx + e2y * qy + e2z * qz) / det;
        if (t > 1e-6 && t < best) (best = t), (corner = j);
      }
    }
    return corner < 0 ? null : { t: best, corner };
  };
  // Everything solid within `reach` of the eye: [{ mesh, matrix, back }].
  const around = (eye, reach, keep = null) => {
    const list = [];
    const walk = object => {
      if (!object.visible || object.userData.wreck || object.userData.spared) return;
      if (object.isMesh && !object.isInstancedMesh && object.layers.mask & 1 && !Array.isArray(object.material) && (!isGlow(object.material) || object.userData.solid) && object.geometry.attributes.position?.count > 2 && !object.isReflector) {
        const { geometry } = object;
        if (!geometry.boundingBox) geometry.computeBoundingBox();
        const matrix = toRoom(object);
        if (box3.copy(geometry.boundingBox).applyMatrix4(matrix).distanceToPoint(eye) < reach && (!keep || box3.intersectsBox(keep))) list.push({ mesh: object, matrix, back: matrix.clone().invert() });
      }
      object.children.forEach(walk);
    };
    everything(walk);
    return list;
  };

  // --- Things, and what becomes of them ------------------------------------------------------------------------------------------------------
  // (By default: marked, and small parts knocked off.)
  const things = new Set();
  const thing = (object, how = {}) => {
    const it = { object, ids: [], hits: 0, cutAt: Infinity, brokenAt: Infinity, broken: false, ...how };
    object.userData.thing = it;
    things.add(it);
    return it;
  };
  const thingOf = object => {
    for (let up = object; up && up !== room; up = up.parent) if (up.userData.thing || up.userData.piece) return up.userData.thing ?? up.userData.piece;
    return null;
  };
  const hidden = []; // [object, its layers]
  // (shadow: what it threw on the floor goes too.)
  const hide = (object, shadow = false) =>
    object.traverse(x => {
      if (!(x.isMesh || x.isPoints || x.isLine || x.isSprite) || !x.layers.mask || (!shadow && x.material?.userData?.shade && x.layers.mask !== 1)) return;
      hidden.push([x, x.layers.mask]);
      x.layers.mask = 0;
      physics.away(x);
    });
  const emptied = []; // [geometry, attribute, first number, the numbers, where the part begins]
  const empty = (geometry, [from, count]) => {
    // (Where triangles share their corners, it is the list of them that is emptied: lib/weld.js.)
    const { index } = geometry;
    if (index) {
      emptied.push([geometry, index, from, index.array.slice(from, from + count), from]);
      forgetPart(geometry, from);
      index.array.fill(index.array[from], from, from + count);
      index.addUpdateRange(from, count);
      index.needsUpdate = true;
      return;
    }
    const { array, stride } = geometry.attributes.position;
    const [i, long] = [from * (stride ?? 3), count * 3];
    emptied.push([geometry, geometry.attributes.position, i, array.slice(i, i + long), from]);
    forgetPart(geometry, from);
    for (let k = i; k < i + long; k += 3) array.copyWithin(k, i, i + 3);
    geometry.attributes.position.addUpdateRange(i, long);
    geometry.attributes.position.needsUpdate = true;
  };
  const popped = []; // [instanced mesh, which, its matrix]
  const pop = (it, i, matrix) => {
    popped.push([it, i, matrix.clone()]);
    it.setMatrixAt(i, nothing);
    it.instanceMatrix.needsUpdate = true;
  };

  // The parts of an object as the slicer wants them.
  // (all: what shines of itself too, a photograph for one.)
  const sourcesOf = (object, all = false) => {
    const list = [];
    const walk = x => {
      if (!x.visible || x.userData.spared) return;
      const solid = x.isInstancedMesh ? x.layers.mask : x.layers.mask & 1;
      if (x.isMesh && solid && !Array.isArray(x.material) && (all || !isGlow(x.material) || x.userData.mark) && x.geometry.attributes.position) list.push({ mesh: x, matrix: toRoom(x) });
      x.children.forEach(walk);
    };
    walk(object);
    return list;
  };
  const kickOff = (piece, plane, side, blow, k = 1) => {
    // (Down along the cut it goes, if it lies on it; and a little off it.)
    if (plane) {
      const slope = b.set(0, -1, 0).projectOnPlane(plane.normal);
      a.copy(plane.normal).multiplyScalar(side * 0.35 * k).addScaledVector(slope, plane.normal.y * side > 0.1 ? 0.95 : 0.2);
    } else a.set(0, 0, 0);
    piece.v.copy(a).addScaledVector(blow.way, 0.5 * k).addScaledVector(blow.along, 0.35 * k);
    piece.v.y += 0.15;
    piece.w.crossVectors(blow.way, blow.along).multiplyScalar(any(1) + 0.8).addScaledVector(blow.along, any(1.2)).multiplyScalar(Math.min(3, 0.45 / Math.max(0.12, piece.size.length())));
  };
  // Of things made of links that hang one from the next, only the link that was struck is cut: those before it stay with
  // the foot, those after it come away (a plane goes on for ever, and would leave bits of them in the air).
  const linked = (sources, chain, along, plane, hit) => {
    const groups = chain.map(g => [g].flat());
    const spots = groups.map(([g]) => new THREE.Vector3().setFromMatrixPosition(toRoom(g)));
    spots.push(new THREE.Vector3(0, 0.1, 0).applyMatrix4(toRoom(groups.at(-1)[0])));
    const sideOf = p => (plane.distanceToPoint(p) > 0 ? 1 : 0);
    const link = new THREE.Line3();
    const near = (p, i) => link.set(spots[i], spots[i + 1]).closestPointToPoint(p, true, a).distanceTo(p);
    let cut = -1;
    groups.forEach((_, i) => {
      if (sideOf(spots[i]) !== sideOf(spots[i + 1]) && (cut < 0 || near(hit.p, i) < near(hit.p, cut))) cut = i;
    });
    const of = object => {
      for (let up = object; up; up = up.parent) {
        const i = groups.findIndex(g => g.includes(up));
        if (i >= 0) return i;
      }
      return 0;
    };
    const missed = cut < 0; // (only a corner of the link came off)
    if (missed) cut = of(hit.mesh);
    const stays = sideOf(spots[missed ? 0 : cut]);
    const goes = i => (i === cut ? undefined : missed || i < cut ? stays : 1 - stays);
    sources.forEach(s => {
      s.side = along?.includes(s.mesh) ? p => goes(groups.reduce((best, _, i) => (near(p, i) < near(p, best) ? i : best), 0)) : goes(of(s.mesh));
    });
    return stays;
  };
  // A bare cord (the piping of a cushion): nothing holds it in shape once it is off, so it is not kept.
  const cord = ({ group, hulls }) => {
    if (hulls.length > 4) return false;
    let [area, volume] = [0, 0];
    const [p, r, s, x] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    group.children.forEach(({ isInstancedMesh, matrix, geometry }) => {
      if (isInstancedMesh) return;
      const { index } = geometry;
      const { position } = geometry.attributes;
      const many = index ? index.count : position.count;
      const corner = (out, i) => out.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(matrix);
      for (let i = 0; i + 2 < many; i += 3) {
        corner(p, i), corner(r, i + 1), corner(s, i + 2);
        volume += p.dot(x.crossVectors(r, s)) / 6;
        area += x.crossVectors(r.sub(p), s.sub(p)).length() / 2;
      }
    });
    return Math.abs(volume) < area * 0.0027;
  };
  // In two, where the blade went. `foot`: a place (the room's) the half that stays is fixed at; none: the lower one stays.
  const sever = (object, blow, { kind, foot = null, both = false, sheet = false, home = null, still = null, chain = null, along = null, hit = null, local = false, stands = false, pins = null, from = null, plain = false } = {}) => {
    room.updateWorldMatrix(true, false);
    thin(object.userData.piece);
    const sources = sourcesOf(object);
    const held = chain && hit ? linked(sources, chain, along, blow.plane, hit) : -1;
    if (local && hit && foot) {
      // (Too big a thing for one blow: only what the blade itself went through.)
      const rest = blow.plane.distanceToPoint(foot) > 0 ? 1 : 0;
      const swept = [];
      for (let k = -3; k <= 3; k++) {
        const ray = blow.way.clone().addScaledVector(blow.along, Math.tan((k / 3) * blow.half)).normalize();
        for (let t = hit.t - 0.12; t < hit.t + 0.4; t += 0.05) swept.push(blow.eye.clone().addScaledVector(ray, t));
      }
      const met = ({ low, high }) => swept.some(p => p.x > low[0] && p.x < high[0] && p.y > low[1] && p.y < high[1] && p.z > low[2] && p.z < high[2]);
      sources.forEach(s => Object.assign(s, { met, rest }));
    }
    const halves = slice(sources, blow.plane, plain ? solidly : coreOf);
    const whole3 = halves.flat().reduce((box, half) => box.union(half.box), new THREE.Box3()).getSize(new THREE.Vector3());
    hide(object, stands);
    // Which side its foot is on (or, of a thing without one, the lower), and what there still hangs from it.
    let stays = -1;
    const { normal: out } = blow.plane;
    const low = list => Math.min(...list.map(({ box }) => box.min.y));
    const tall = list => list.reduce((sum, { box }) => sum + box.getSize(a).length(), 0);
    if (held >= 0) stays = held;
    else if (foot) stays = blow.plane.distanceToPoint(foot) > 0 ? 1 : 0;
    else if (halves[0].length && halves[1].length) stays = low(halves[0]) < low(halves[1]) - 0.02 ? 0 : low(halves[1]) < low(halves[0]) - 0.02 ? 1 : tall(halves[0]) > tall(halves[1]) ? 0 : 1;
    let root0 = null;
    // (Only what the foot itself is on: anything else there has nothing to hold it.)
    const footed = ({ hulls }) => !foot || hulls.some(({ low: l, high: h }) => foot.distanceTo(b.set(Math.min(h[0], Math.max(l[0], foot.x)), Math.min(h[1], Math.max(l[1], foot.y)), Math.min(h[2], Math.max(l[2], foot.z)))) < 0.12);
    if (!both && still !== false && halves[stays]?.length) root0 = halves[stays].reduce((best, it) => ((foot ? it.box.distanceToPoint(foot) < best.box.distanceToPoint(foot) - 1e-4 : it.box.min.y < best.box.min.y) ? it : best));
    if (root0 && !footed(root0)) root0 = null;
    return halves.flatMap((list, side) =>
      list.map(half => {
        const long = half.box.getSize(a).length();
        // (What is pinned up stays wherever a pin still holds it.)
        const mine = pins?.filter(p => blow.plane.distanceToPoint(p) > 0 === side > 0 && half.box.distanceToPoint(p) < 0.012);
        const stay = mine ? mine.length > 0 && long > 0.1 : half === root0 && !stands;
        // (Too little to be worth keeping, or too many already.)
        if (long < 0.012 || (!stay && long < 0.07 && pieces.length >= PIECES)) return null;
        if (kind === 'fabric' && half !== root0 && long > 0.1 && cord(half)) return null;
        const into = home ? home.clone().multiply(m4.makeTranslation(half.group.position.x, half.group.position.y, half.group.position.z)) : null;
        frayed(half, side ? out.clone().negate() : out);
        // (What stands on its own feet stays only for as long as it can.)
        const piece = freed(half, { kind, sheet, still: stay, home: into, foot, stands, pins: mine, local, from, plain });
        // (Small things fly apart; of big ones only the half that is cut off slides away.)
        const light = 1 + Math.max(0, 1.4 - 3.2 * whole3.length());
        if (mine ? !stay : side !== stays) kickOff(piece, blow.plane, side ? 1 : -1, blow, light);
        if (!stay && !sheet && light > 1.1) {
          const apart = new THREE.Vector3(out.x, 0, out.z).normalize().multiplyScalar((side ? 1 : -1) * (light - 0.55));
          if (side === stays) piece.v.addScaledVector(apart, 0.45);
          else {
            piece.v.multiplyScalar(0.6).add(apart).setY(Math.max(piece.v.y, 0.7 * light));
            piece.w.crossVectors(new THREE.Vector3(0, 1, 0), apart).multiplyScalar(3.2).add(new THREE.Vector3(any(1.5), any(1.5), any(1.5)));
          }
        }
        return piece;
      })
    ).filter(Boolean);
  };

  // --- One blow ----------------------------------------------------------------------------------------------------------------------------------------
  const api = {
    thing,
    root,
    // A place in the world, in the room's metres (changed in place).
    inRoom: p => room.worldToLocal(p),
    // Sparks from there for so long (s), and smoke.
    sputter(at, seconds = 3, smoke = true) {
      sputters.push({ at: at.clone(), left: seconds, smoke });
      play('faisca', { at: room.localToWorld(at.clone()), volume: 0.4, near: 1.5, every: 0.3 });
    },
    crack: (object, hit, size = 0.9) => cover(object, crackMaterial, 0.0022, object.renderOrder + 0.2, hit, size),
    // A screen gone wrong, then gone dark.
    fault: object => cover(object, deadMaterial, 0.0012, object.renderOrder + 0.1),
    dark: object => cover(object, offMaterial, 0.0008, object.renderOrder + 0.05),
    shatter,
    hang,
    // A pane (flat, or a tube: `userData.tube`) falls in pieces from where it was hit.
    shatterPane(object, hit, blow, fine = 1) {
      const { geometry } = object;
      if (!geometry.boundingBox) geometry.computeBoundingBox();
      const matrix = toRoom(object);
      const local = hit.p.clone().applyMatrix4(matrix.clone().invert());
      const middle = geometry.boundingBox.getCenter(new THREE.Vector3());
      const size = geometry.boundingBox.getSize(new THREE.Vector3());
      const turn = new THREE.Matrix3().getNormalMatrix(matrix);
      const out = { push: blow.way, fine };
      if (object.userData.tube) {
        const r = size.x / 2;
        const from = Math.atan2(local.x - middle.x, local.z - middle.z);
        const angle = (x, y, p, n) => {
          const t = from + x / r;
          n.set(Math.sin(t), 0, Math.cos(t));
          p.set(middle.x + n.x * r, middle.y + y, middle.z + n.z * r).applyMatrix4(matrix);
          n.applyMatrix3(turn).normalize();
          return p;
        };
        shatter({ ...out, at: [0, local.y - middle.y], size: [Math.PI * 2 * r, size.y], onto: angle });
      } else {
        const flat = ['x', 'y', 'z'].reduce((best, k) => (size[k] < size[best] ? k : best), 'x');
        const [u, v] = ['x', 'y', 'z'].filter(k => k !== flat);
        const onto = (x, y, p, n) => {
          p.copy(middle);
          p[u] += x;
          p[v] += y;
          n.set(0, 0, 0)[flat] = 1;
          n.applyMatrix3(turn).normalize();
          return p.applyMatrix4(matrix);
        };
        shatter({ ...out, at: [local[u] - middle[u], local[v] - middle[v]], size: [size[u], size[v]], onto });
      }
      hide(object);
      const big = size.x * size.y + size.y * size.z + size.x * size.z > 1.2;
      play(big ? 'vidraca' : 'parte-1', { at: room.localToWorld(hit.p.clone()), volume: big ? 0.75 : 0.6, near: 2.4 });
    },
    hide,
    puff,
    burst: (at, blow, kind, k = 1) => burst(at, a.copy(blow.way).negate().clone(), blow.along, KINDS[kind].chips, k),
    sever,
    /** An object let go of as it is. */
    free(object, blow, how = {}) {
      const [[all]] = slice(sourcesOf(object, how.whole), null, coreOf, true);
      hide(object);
      if (!all) return null;
      const piece = freed(all, how);
      kickOff(piece, null, 1, blow);
      return piece;
    }
  };

  // The part of `object` (a merged mesh) this corner belongs to, or null if there is only one.
  const partAt = (object, corner) => {
    const { parts } = object.userData;
    if (!parts) return null;
    let [low, high] = [0, parts.length - 1];
    while (low < high) {
      const mid = (low + high + 1) >> 1;
      if (parts[mid][0] <= corner) low = mid;
      else high = mid - 1;
    }
    return parts[low];
  };
  const partBox = (object, matrix, range, out) => {
    out.makeEmpty();
    const { array, stride, offset } = layout(object.geometry.attributes.position);
    const index = object.geometry.index?.array ?? null;
    const [from, count] = range ?? [0, index ? index.length : object.geometry.attributes.position.count];
    for (let i = from; i < from + count; i++) {
      const at = (index ? index[i] : i) * stride + offset;
      out.expandByPoint(a.set(array[at], array[at + 1], array[at + 2]).applyMatrix4(matrix));
    }
    return out;
  };
  const tired = new Map(); // (how often each part has been hit: `mesh id|where it begins`)
  // Knocks the part that was hit off, and with it what is fixed on it; the bigger ones fall in two.
  const knock = (hit, blow, kind) => {
    const object = hit.mesh;
    const range = partAt(object, hit.corner);
    if (!range && object.geometry.index) return false;
    thin();
    if (pieces.length >= PIECES) return false;
    const box = partBox(object, hit.matrix, range, new THREE.Box3());
    const size = box.getSize(new THREE.Vector3());
    const long = Math.max(size.x, size.y, size.z);
    if (long > SMALL || object.userData.fast) return false;
    const key = `${object.id}|${range?.[0] ?? 0}`;
    const times = (tired.get(key) ?? 0) + 1;
    tired.set(key, times);
    if (times < (long < 0.22 ? 1 : 2)) return false;
    const wide = box.clone().expandByScalar(0.006);
    const deep = long < 0.22 ? box.clone().expandByScalar(0.0005) : null; // (what reaches into a small one is fixed on it too: a mug's handle)
    // (What was cut before and lies about there is none of it, though it belongs to no thing either.)
    const base = thingOf(object);
    const taken = [];
    around(box.getCenter(new THREE.Vector3()), long, wide).forEach(({ mesh: other, matrix }) => {
      if (thingOf(other) !== base || other.userData.fast) return;
      const ranges = [];
      (other.userData.parts ?? (other.geometry.index ? [] : [[0, other.geometry.attributes.position.count]])).forEach(r => {
        const mine = other === object && r[0] === (range?.[0] ?? 0);
        const at = mine ? box : partBox(other, matrix, r, box3);
        if (!mine && !((wide.containsPoint(at.getCenter(b)) || (deep && !deep.isEmpty() && deep.intersectsBox(at))) && at.getSize(c).length() < size.length() * 1.05 && at.getSize(c).length() > 0)) return;
        ranges.push(r);
      });
      if (ranges.length) taken.push([other, ranges, matrix]);
    });
    if (!taken.length) return false;
    takeOff(taken, blow, { plane: long > 0.16 && blow.kind === 'cut' ? blow.plane : null, kind, of: thingOf(object) });
    return true;
  };
  // Parts of merged meshes ([mesh, its ranges, its matrix]) come away from where they were, with the marks and the screws on them.
  // of: the thing they were part of; blow: null, if they only fall.
  const takeOff = (taken, blow, { plane = null, kind, of = null }) => {
    const sources = taken.map(([it, ranges, matrix]) => ({ mesh: it, ranges, matrix, torn: true }));
    const wiped = [];
    const off = [];
    taken.forEach(([it, ranges, matrix]) => {
      const starts = new Set(ranges.map(r => r[0]));
      hullsOf(it, matrix).forEach(({ start, hull }) => starts.has(start) && off.push(hull));
      it.children.forEach(mark => {
        const { on, parts } = mark.userData;
        if (!mark.userData.mark || !on || !mark.layers.mask) return;
        const mine = parts.filter((_, i) => starts.has(on[i]));
        if (mine.length) (sources.push({ mesh: mark, ranges: mine, matrix }), wiped.push([mark, mine]));
      });
    });
    const studs = studsOn(off, of);
    sources.push(...studs);
    const halves = slice(sources, plane, of && !of.plain ? coreOf : solidly);
    taken.forEach(([from, ranges]) => {
      if (!lacks.has(from)) lacks.set(from, new Set());
      ranges.forEach(r => (empty(from.geometry, r), lacks.get(from).add(r[0]), physics.away(from, from.userData.parts ? r[0] : null)));
    });
    wiped.forEach(([mark, mine]) => {
      const { index } = mark.geometry;
      if (index) mine.forEach(([from, many]) => index.array.fill(index.array[from], from, from + many));
      else mine.forEach(([from, many]) => {
        const { array } = mark.geometry.attributes.position;
        for (let k = from * 3; k < (from + many) * 3; k += 3) array.copyWithin(k, from * 3, from * 3 + 3);
      });
      (index ?? mark.geometry.attributes.position).needsUpdate = true;
    });
    studs.forEach(({ mesh: it, which }) => which.forEach(i => (it.getMatrixAt(i, m4), pop(it, i, m4))));
    gone.push(...off);
    const parted = halves[0].length && halves[1].length;
    halves.forEach((list, side) =>
      list.forEach(half => {
        if (half.box.getSize(a).length() < 0.012 || pieces.length >= PIECES + 8) return;
        if (parted) frayed(half, plane.normal.clone().multiplyScalar(side ? -1 : 1));
        const piece = freed(half, { kind, plain: !of || of.plain });
        if (blow) kickOff(piece, parted ? plane : null, side ? 1 : -1, blow, 1.2);
      })
    );
  };

  // --- What held what up -------------------------------------------------------------------------------------------------------------------------------
  // Every part of the room as its hull, found once; and which parts are no longer there.
  const known = new WeakMap(); // mesh → { of (its matrix then), box, list: [{ start, count, hull }] }
  const lacks = new Map(); // mesh → where its parts that are gone begin
  let gone = []; // (the hulls of what this blow took away)
  const hullsOf = (it, matrix) => {
    const was = known.get(it);
    if (was && was.of.elements.every((x, i) => Math.abs(x - matrix.elements[i]) < 1e-4)) return was.list;
    const { geometry } = it;
    const lie = layout(geometry.attributes.position);
    const box = new THREE.Box3();
    const list = [];
    (it.userData.parts ?? [[0, geometry.index ? geometry.index.count : geometry.attributes.position.count]]).forEach(([start, count]) => {
      if (lacks.get(it)?.has(start)) return;
      const hull = hullOf(feelPart(geometry, lie, start, count), matrix.elements);
      if (!hull) return;
      list.push({ start, count, hull });
      box.expandByPoint(a.fromArray(hull.low)).expandByPoint(a.fromArray(hull.high));
    });
    known.set(it, { of: matrix.clone(), box, list });
    return list;
  };
  // The small things there are many of (screws) that sit on these hulls: [{ mesh, matrix, which }].
  const dot = { points: new Float32Array(3), low: [0, 0, 0], high: [0, 0, 0] };
  const studsOn = (hulls, base) => {
    const list = [];
    if (!hulls.length) return list;
    const all = hulls.reduce((box, { low, high }) => box.expandByPoint(a.fromArray(low)).expandByPoint(a.fromArray(high)), new THREE.Box3()).expandByScalar(0.006);
    const walk = x => {
      if (!x.visible || x.userData.wreck || x.userData.spared) return;
      if (x.isInstancedMesh && x.layers.mask && !isGlow(x.material) && x.material.userData.kind !== 'leaf' && thingOf(x) === base) {
        const matrix = toRoom(x);
        const which = new Set();
        for (let i = 0; i < x.count; i++) {
          x.getMatrixAt(i, m4);
          if (Math.abs(m4.elements[0]) + Math.abs(m4.elements[1]) + Math.abs(m4.elements[2]) < 1e-9) continue;
          a.setFromMatrixPosition(m4).applyMatrix4(matrix);
          if (!all.containsPoint(a)) continue;
          a.toArray(dot.points), a.toArray(dot.low), a.toArray(dot.high);
          if (hulls.some(hull => touching(hull, dot, 0.005))) which.add(i);
        }
        if (which.size) list.push({ mesh: x, matrix, which });
      }
      x.children.forEach(walk);
    };
    everything(walk);
    return list;
  };
  // Is it something that holds others up by itself: big and part of the room, or on the floor, or pinned to the wall?
  const BIG = 0.75;
  // What touched what is gone, and now hangs from nothing, comes down as well; and what was on that, and so on.
  const settle = () => {
    for (let round = 0; gone.length && round < 6; round++) {
      const lost = gone;
      gone = [];
      const solids = [];
      const walk = x => {
        if (x === root || !x.visible || x.userData.wreck || x.userData.spared) return;
        if (x.isMesh && !x.isInstancedMesh && x.layers.mask & 1 && !Array.isArray(x.material) && (!isGlow(x.material) || x.userData.solid) && x.geometry.attributes.position?.count > 2 && !x.isReflector) {
          const matrix = toRoom(x);
          hullsOf(x, matrix);
          solids.push({ mesh: x, matrix, thing: thingOf(x), ...known.get(x) });
        }
        x.children.forEach(walk);
      };
      everything(walk);
      const props = pieces.filter(p => p.fixed).flatMap(whereabouts);
      const nodes = new Map(); // (a part of the room, or a thing with all its parts)
      const nodeOf = (solid, part) => {
        const key = solid.thing ?? `${solid.mesh.id}|${part.start}`;
        if (!nodes.has(key)) nodes.set(key, { thing: solid.thing, solid, part, hulls: solid.thing ? solids.filter(s => s.thing === solid.thing).flatMap(s => s.list.filter(p => !lacks.get(s.mesh)?.has(p.start)).map(p => p.hull)) : [part.hull] });
        return nodes.get(key);
      };
      const near = (hulls, gap) => {
        const found = new Set();
        const all = hulls.reduce((box, { low, high }) => box.expandByPoint(a.fromArray(low)).expandByPoint(a.fromArray(high)), new THREE.Box3()).expandByScalar(gap);
        solids.forEach(solid => {
          if (!all.intersectsBox(solid.box)) return;
          const without = lacks.get(solid.mesh);
          solid.list.forEach(part => {
            if (without?.has(part.start)) return;
            if (hulls.some(hull => hull !== part.hull && touching(hull, part.hull, gap))) found.add(nodeOf(solid, part));
          });
        });
        return found;
      };
      const holds = ({ thing: it, solid, hulls }) => (it ? Boolean(it.pins || it.pane) : hulls[0].size > BIG) || solid.mesh.userData.fast || hulls.some(h => h.low[1] < 0.02) || hulls.some(h => props.some(p => touching(h, p, 0.012)));
      const settled = new Map(); // node → whether it is held
      near(lost, 0.006).forEach(seed => {
        if (settled.has(seed)) return;
        const group = new Set([seed]);
        const queue = [seed];
        let held = false;
        while (queue.length && !held) {
          const node = queue.pop();
          if (settled.get(node) || holds(node) || group.size > 90) held = true;
          else near(node.hulls, 0.012).forEach(next => group.has(next) || (group.add(next), queue.push(next)));
        }
        group.forEach(node => settled.set(node, held));
        if (held) return;
        const loose = new Map();
        group.forEach(node => {
          if (node.thing) return release(node.thing, node.hulls);
          const { mesh: it, matrix } = node.solid;
          if (!loose.has(it)) loose.set(it, [it, [], matrix]);
          loose.get(it)[1].push([node.part.start, node.part.count]);
        });
        if (loose.size) takeOff([...loose.values()], null, { kind: kindOf([...loose.keys()][0].material) });
      });
    }
    gone = [];
  };
  // The hulls of a piece, where it is now.
  const whereabouts = ({ group, hulls }) =>
    hulls.map(({ points, size }) => {
      const at = new Float32Array(points.length);
      const [low, high] = [[1e9, 1e9, 1e9], [-1e9, -1e9, -1e9]];
      for (let i = 0; i < points.length; i += 3) {
        a.fromArray(points, i).applyQuaternion(group.quaternion).add(group.position).toArray(at, i);
        for (let k = 0; k < 3; k++) (low[k] = Math.min(low[k], at[i + k])), (high[k] = Math.max(high[k], at[i + k]));
      }
      return { points: at, size, low, high };
    });
  const hullsIn = object => sourcesOf(object).flatMap(({ mesh: x, matrix }) => (x.isInstancedMesh || x.userData.mark ? [] : hullsOf(x, matrix).filter(p => !lacks.get(x)?.has(p.start)).map(p => p.hull)));
  // A thing that nothing holds any more falls as it is.
  const release = (it, hulls) => {
    const { object } = it;
    if (!object.visible) return;
    it.before?.(null, { eye: b.set(0, 0, 0).clone(), way: new THREE.Vector3(0, -1, 0), along: new THREE.Vector3(), kind: 'cut' }, api);
    const whole = it.parts === false;
    const [list] = slice(sourcesOf(object, whole), null, it.plain ? solidly : coreOf, whole);
    hide(object, true);
    list.forEach(half => freed(half, { kind: it.kind ?? 'wood', whole, stands: true, local: it.local, from: it, plain: it.plain }));
    Object.assign(it, { hits: Math.max(it.hits, it.cutAt === Infinity ? 1 : it.cutAt), broken: true });
    gone.push(...hulls);
  };

  // The small things there are many of (keys, screws, leaves) the blade's way goes through.
  const sweep = (blow, main) => {
    let leaves = 0;
    const [at, tint] = [new THREE.Vector3(), new THREE.Color()];
    const far = main ? main.t + 0.03 : blow.reach;
    const walk = object => {
      if (!object.visible || object.userData.wreck || object.userData.spared) return;
      if (object.isInstancedMesh && object.layers.mask && !isGlow(object.material)) {
        const leaf = object.material.userData.kind === 'leaf';
        const reach = leaf ? blow.reach : far;
        const matrix = toRoom(object);
        if (object.boundingSphere === null) object.computeBoundingSphere();
        if (at.copy(object.boundingSphere.center).applyMatrix4(matrix).distanceTo(blow.eye) > reach + object.boundingSphere.radius * matrix.getMaxScaleOnAxis()) return;
        let n = 0;
        for (let i = 0; i < object.count && n < (leaf ? 90 : 14); i++) {
          object.getMatrixAt(i, m4);
          if (Math.abs(m4.elements[0]) + Math.abs(m4.elements[1]) + Math.abs(m4.elements[2]) < 1e-9) continue;
          at.setFromMatrixPosition(m4).applyMatrix4(matrix);
          if (Math.abs(blow.plane.distanceToPoint(at)) > (leaf ? 0.028 : 0.012)) continue;
          const away = a.subVectors(at, blow.eye);
          const t = away.length();
          if (t > reach || t < 0.15 || away.dot(blow.way) / t < Math.cos(blow.half)) continue;
          // (Only on what the blade itself met, not what lies behind it or in front.)
          if (!leaf && !blow.hits.some(h => h.p.distanceTo(at) < 0.035)) continue;
          const size = b.setFromMatrixScale(w1Matrix.multiplyMatrices(matrix, m4)).length() / 1.732;
          if (object.instanceColor) object.getColorAt(i, tint).multiply(object.material.color);
          else tint.copy(object.material.color);
          const r = (object.geometry.boundingSphere ?? (object.geometry.computeBoundingSphere(), object.geometry.boundingSphere)).radius * size;
          if (leaf) tint.set(pick(KINDS.leaf.chips.colours));
          throwChip(at, c.copy(blow.along).multiplyScalar(0.4 + Math.random()).addScaledVector(blow.way, -0.4 * Math.random()).add(b.set(any(0.4), 0.5 + Math.random() * 0.8, any(0.4))), Math.min(0.02, r * 0.75), leaf ? KINDS.leaf.chips.shape : [1, 0.6, 1], tint, leaf ? 6 : 0);
          pop(object, i, m4);
          n += 1;
          if (leaf) leaves += 1;
        }
      }
      object.children.forEach(walk);
    };
    everything(walk);
    return leaves;
  };
  const w1Matrix = new THREE.Matrix4();

  let mending = 0;
  let studied = 0;
  let arming = null;
  let harmed = false;
  const last = {};
  /**
   * The blade goes through. camera: the eye; roll: how the cut leans (radians); kind: 'cut' or 'stab'.
   * Returns what it met: { hard (0…1), t (how far, m) }, or null.
   */
  const strike = (camera, roll = 0, kind = 'cut') => {
    if (mending || !able) return null;
    room.updateWorldMatrix(true, false);
    room.traverseVisible(() => {}); // (their places are those of the last picture)
    inverse.copy(room.matrixWorld).invert();
    physics.refresh();
    const had = hidden.length + emptied.length;
    const eye = camera.getWorldPosition(new THREE.Vector3()).applyMatrix4(inverse);
    const turn = camera.getWorldQuaternion(new THREE.Quaternion());
    const stab = kind === 'stab';
    // (From the upper right to the lower left; a thrust: the flat of the blade nearly upright.)
    const lean = stab ? 1.25 + roll : 0.62 + roll;
    const across = new THREE.Vector3(-Math.cos(lean), -Math.sin(lean), 0);
    const reach = REACH[kind];
    const half = stab ? 0.02 : FAN;
    const rays = stab ? 9 : RAYS;
    const ways = Array.from({ length: rays }, (_, i) => new THREE.Vector3(0, 0, -1).addScaledVector(across, Math.tan(((i / (rays - 1)) * 2 - 1) * half)).normalize().applyQuaternion(turn));
    const way = new THREE.Vector3(0, 0, -1).applyQuaternion(turn);
    const along = across.clone().applyQuaternion(turn);
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(new THREE.Vector3().crossVectors(along, way).normalize(), eye);
    const blow = { eye, way, along, plane, kind, reach, half: half + 0.02, hits: [] };
    const near = around(eye, reach);
    const [from, to] = [new THREE.Vector3(), new THREE.Vector3()];
    const hits = ways.map(ray => {
      let best = null;
      near.forEach(({ mesh: object, matrix, back }) => {
        from.copy(eye).applyMatrix4(back);
        to.copy(ray).transformDirection(back);
        const scale = matrix.getMaxScaleOnAxis();
        const met = pierce(object.geometry, from, to, (best ? best.t : reach) / scale);
        if (met) best = { mesh: object, matrix, t: met.t * scale, corner: met.corner };
      });
      if (!best) return null;
      const { array, stride, offset } = layout(best.mesh.geometry.attributes.position);
      const index = best.mesh.geometry.index?.array;
      const [A, B, C] = [0, 1, 2].map(k => {
        const i = (index ? index[best.corner + k] : best.corner + k) * stride + offset;
        return new THREE.Vector3(array[i], array[i + 1], array[i + 2]).applyMatrix4(best.matrix);
      });
      best.p = eye.clone().addScaledVector(ray, best.t);
      best.n = B.sub(A).cross(C.sub(A)).normalize();
      if (best.n.dot(ray) > 0) best.n.negate();
      return best;
    });
    let main = null;
    hits.forEach((h, i) => {
      if (!h) return;
      h.score = h.t + 0.3 * Math.abs((i / (rays - 1)) * 2 - 1);
      if (!main || h.score < main.score) main = h;
    });
    blow.hits = hits.filter(h => h && main && h.t < main.t + 0.55);
    const leaves = stab ? 0 : sweep(blow, main);
    if (leaves > 5) {
      const tree = [...things].find(t => t.leafy);
      harmed = true;
      play('papel-2', { volume: 0.35, rate: 0.75, every: 0.1 });
      if (tree && (!main || thingOf(main.mesh) !== tree)) tree.onLeaves?.(leaves);
    }
    if (!main) return leaves > 5 ? { hard: 0, t: 1 } : null;
    harmed = true;

    // The marks: along everything the blade went over, a line for each surface.
    const kindAt = h => {
      const it = thingOf(h.mesh);
      return it?.kindOf?.(h) ?? (it?.group && it.kind === 'paper' ? 'paper' : kindOf(h.mesh.material));
    };
    let line = [];
    const lines = [];
    // (Between two places the blade met, is there anything? A mark must not hang over a gap.)
    const joined = (h0, h1) => {
      const back = h1.matrix.clone().invert();
      const scale = h1.matrix.getMaxScaleOnAxis();
      from.copy(eye).applyMatrix4(back);
      return [0.25, 0.5, 0.75].every(k => {
        const p = h0.p.clone().lerp(h1.p, k);
        const far = p.distanceTo(eye);
        const met = pierce(h1.mesh.geometry, from, to.copy(p).sub(eye).normalize().transformDirection(back), (far + 0.02) / scale);
        return met && Math.abs(met.t * scale - far) < 0.006;
      });
    };
    const close = () => (line.length && lines.push(line), (line = []));
    hits.forEach(h => {
      if (!h || !blow.hits.includes(h)) return close();
      const before = line[line.length - 1];
      if (before && (before.mesh !== h.mesh || before.p.distanceTo(h.p) > 0.12 || before.n.dot(h.n) < 0.35 || !joined(before, h))) close();
      line.push(h);
    });
    close();
    lines.forEach(list => {
      const k = kindAt(list[0]);
      const of = thingOf(list[0].mesh);
      if (k === 'glass' || of?.pane || of?.whole) return; // (glass cracks instead)
      if (list.length > 1) gash(list[0].mesh, list, k, stab);
    });

    // Each thing that was met, once, where the blade met it best.
    const met = new Map();
    blow.hits.forEach(h => {
      const it = thingOf(h.mesh) ?? 'room';
      if (!met.has(it) || met.get(it).score > h.score) met.set(it, h);
    });
    let hard = 0;
    [...met].sort((x, y) => x[1].score - y[1].score).slice(0, 5).forEach(([it, hit], order) => {
      const k = kindAt(hit);
      const { sparks: hot = 0, dust, chips: bits, sound: [name, volume, rate = 1], hard: stops = 0 } = KINDS[k];
      const out = hit.n;
      hard = Math.max(hard, stops);
      if (order < 3) {
        burst(hit.p, out, along, bits, stab ? 0.5 : 1);
        if (hot) shower(hit.p, out, along, stab ? hot / 2 : hot);
        if (dust) puff(hit.p.clone().addScaledVector(out, 0.03), dust, { to: 0.26, dark: 0.3 });
        const which = { madeira: 3, metal: 3, racha: 2, papel: 2 }[name];
        play(which ? `${name}-${1 + Math.floor(Math.random() * which)}` : name, { at: room.localToWorld(hit.p.clone()), volume: volume * (stab ? 0.75 : 1), rate: rate * (stab ? 1.15 : 1), near: 2, every: 0.03, wait: order * 0.02 });
      }
      if (it.group) {
        // A piece already lying there: cut again, or pushed. (Unless it has just made room for others.)
        if (!pieces.includes(it)) return;
        const long = Math.max(it.size.x, it.size.y, it.size.z);
        if (it.still || !it.sheet || !stab) {
          if (!stab && !it.whole && long > (it.sheet ? 0.03 : 0.05)) {
            const home = it.home.clone().multiply(m4.compose(it.group.position, it.group.quaternion, b.set(1, 1, 1)).clone().invert());
            if (it.fixed) gone.push(...whereabouts(it));
            const parts = sever(it.group, blow, { kind: it.kind, sheet: it.sheet, home, foot: it.local && !it.fixed ? it.group.position.clone() : it.foot, stands: it.stands, pins: it.fixed ? it.pins : null, local: it.local, hit, from: it.from, plain: it.plain, still: it.fixed && it.pins ? null : false });
            // (What was on its way goes on.)
            if (it.body && !it.fixed) parts.forEach(p => p.v.add(it.body.linvel()));
            it.from?.onSplit?.(it, blow, parts);
            it.group.traverse(x => x.layers && hidden.splice(0, hidden.length, ...hidden.filter(([y]) => y !== x)));
            drop(it);
          } else if (!it.fixed || !stab) (letGo(it), wake(it), it.v.copy(way).multiplyScalar(1.1).setY(1), it.w.set(any(5), any(5), any(5)));
        }
        return;
      }
      if (k === 'glass' && !it.pane && !it.glassy && hit.mesh.geometry.attributes.position.count < 30000) api.crack(hit.mesh, hit, 0.32);
      if (it === 'room') {
        knock(hit, blow, k);
        return;
      }
      if (it.broken && !it.after) return;
      // (A thrust goes in and comes out: it takes a cut to part a thing.)
      it.hits = stab ? Math.min(it.hits + 1, Math.max(it.cutAt - 1, it.hits)) : it.hits + 1;
      if (it.hits >= it.cutAt) {
        const kind = it.kind ?? k;
        it.broken = true;
        it.before?.(hit, blow, api);
        gone.push(...hullsIn(it.object));
        const parts = sever(it.object, blow, { kind, foot: it.foot?.() ?? null, both: it.both, sheet: it.sheet, chain: it.chain, along: it.along, local: it.local, stands: it.stands, pins: it.pins?.(), from: it, plain: it.plain, hit });
        it.onSplit?.(null, blow, parts);
        it.onCut?.(hit, blow, api, parts);
      } else {
        const gone = it.onHit?.(it.hits, hit, blow, api);
        if (it.hits >= it.brokenAt) it.broken = true;
        if (!gone && it.parts !== false && it.cutAt === Infinity) knock(hit, blow, k);
      }
    });
    if (gone.length) settle();
    // What was lying on it comes down with it.
    physics.stir();
    if (hidden.length + emptied.length > had || pieces.length) {
      chips.high.forEach((s, i) => chips.live.set(i, Object.assign(s, { v: new THREE.Vector3(), w: new THREE.Vector3(any(4), any(4), any(4)) })));
      chips.high.clear();
      falls.forEach(f => {
        f.shards.forEach(s => s.still && s.p.y > 0.05 && Object.assign(s, { still: false, written: false, down: false, stuck: 0, wait: 0 }));
        f.busy = true;
      });
    }
    Object.assign(last, { t: main.t, kind: kindAt(main), met: met.size });
    return { hard, t: main.t };
  };

  // --- As time goes by ------------------------------------------------------------------------------------------------------------------------------------
  const forward = new THREE.Vector3(0, 1, 0);
  const update = (dt, camera) => {
    if (!harmed) return;
    dt = Math.min(dt, 0.05);
    if (mending) mend(dt);
    if (chips.live.size) {
      chips.live.forEach((s, i) => {
        s.v.y -= G * dt;
        if (s.drag) {
          s.v.multiplyScalar(Math.exp(-s.drag * dt));
          s.v.x += any(0.6) * dt * 10;
          s.v.z += any(0.6) * dt * 10;
        }
        const turn = s.w.length();
        if (turn > 0.01) s.q.premultiply(q.setFromAxisAngle(a.copy(s.w).divideScalar(turn), turn * dt * (s.drag ? 0.35 : 1)));
        const hit = physics.meets(s.p, s.v.x * dt, s.v.y * dt, s.v.z * dt);
        s.p.addScaledVector(s.v, dt * (hit?.t ?? 1));
        if (hit) {
          const n = c.set(hit.x, hit.y, hit.z);
          const into = s.v.dot(n);
          s.p.addScaledVector(n, 0.001);
          if (hit.y > 0.6 && (into > -0.5 || s.drag)) {
            // (Lying flat, turned some way or other.)
            s.p.addScaledVector(n, s.s.y * 0.4);
            s.q.setFromAxisAngle(forward, i);
            chips.live.delete(i);
            if (s.p.y > 0.05) chips.high.set(i, s);
          } else (s.v.addScaledVector(n, -1.28 * into).multiplyScalar(0.62), s.w.multiplyScalar(0.5));
        }
        chips.mesh.setMatrixAt(i, m4.compose(s.p, s.q, s.s));
      });
      chips.mesh.instanceMatrix.needsUpdate = true;
    }
    if (sparks.live.size) {
      sparks.live.forEach((s, i) => {
        s.t += dt;
        if (s.t > s.life) {
          sparks.live.delete(i);
          sparks.mesh.setMatrixAt(i, nothing);
          return;
        }
        s.v.y -= G * 0.8 * dt;
        s.v.multiplyScalar(1 - 1.3 * dt);
        const hit = physics.meets(s.p, s.v.x * dt, s.v.y * dt, s.v.z * dt);
        s.p.addScaledVector(s.v, dt * (hit?.t ?? 1) * 0.98);
        if (hit) s.v.addScaledVector(a.set(hit.x, hit.y, hit.z), -1.4 * s.v.dot(a));
        const speed = s.v.length();
        const k = 1 - s.t / s.life;
        sparks.mesh.setMatrixAt(i, m4.compose(s.p, q.setFromUnitVectors(forward, a.copy(s.v).divideScalar(speed || 1)), b.set(0.0016 * k + 0.0005, 0.004 + Math.min(0.05, speed * 0.013) * k, 0.0016 * k + 0.0005)));
        sparks.mesh.setColorAt(i, colour.copy(s.hot).multiplyScalar(0.3 + 1.3 * k));
      });
      sparks.mesh.instanceMatrix.needsUpdate = sparks.mesh.instanceColor.needsUpdate = true;
    }
    puffs.forEach(p => {
      if (!p.it.visible) return;
      p.t += dt / p.life;
      if (p.t >= 1) return void (p.it.visible = false);
      p.it.position.addScaledVector(p.v, dt);
      p.it.scale.setScalar(p.from + (p.to - p.from) * Math.sqrt(p.t));
      p.it.material.opacity = p.dark * Math.min(1, p.t * 8) * (1 - p.t);
      p.it.quaternion.copy(camera.quaternion);
    });
    sputters = sputters.filter(s => {
      s.left -= dt;
      if (Math.random() < dt * 5) {
        shower(s.at, o.set(any(1), 0.6, any(1)).normalize().clone(), w1.set(0, 0, 0).clone(), 7, ['#cfeaff', '#ffffff', '#8fd0ff', '#ffe2a0']);
        play('faisca', { at: room.localToWorld(s.at.clone()), volume: 0.16, rate: 1.2 + Math.random() * 0.4, near: 1.2, every: 0.7, quiet: true });
      }
      if (s.smoke && Math.random() < dt * 2.4) puff(s.at, '#3a3c40', { from: 0.05, to: 0.5, life: 2.4, dark: 0.36, rise: 0.3 });
      return s.left > 0;
    });
    if (mending) return;
    fall(dt);
    falls.forEach(f => f.busy && stepShards(f, dt));
  };

  // --- And all is well again -------------------------------------------------------------------------------------------------------------------------------------
  const MEND = 0.95;
  const [home, turned, size1] = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3()];
  const mend = dt => {
    mending += dt / MEND;
    const k = Math.min(1, mending);
    const e = k * k * (3 - 2 * k);
    pieces.forEach(p => {
      p.start ??= { p: p.group.position.clone(), q: p.group.quaternion.clone() };
      p.home.decompose(home, turned, size1);
      p.group.position.lerpVectors(p.start.p, home, e);
      p.group.position.y += Math.sin(Math.PI * e) * 0.12 * Math.min(1, p.start.p.distanceTo(home));
      p.group.quaternion.slerpQuaternions(p.start.q, turned, e);
    });
    falls.forEach(f => {
      f.shards.forEach(s => {
        s.start ??= { p: s.p.clone(), q: s.q.clone() };
        s.p.lerpVectors(s.start.p, s.home, e);
        s.q.slerpQuaternions(s.start.q, turned.identity(), e);
        s.written = s.still = false;
      });
      writeShards(f);
    });
    if (k >= 1) restore();
  };
  const restore = () => {
    pools.forEach(pool => (pool.visible = false));
    [...pieces].forEach(drop);
    falls.splice(0).forEach(f => (f.it.removeFromParent(), f.it.geometry.dispose()));
    marks.splice(0).forEach(remove);
    physics.restore();
    chips.high.clear();
    [chips, sparks].forEach(p => {
      p.live.clear();
      for (let i = 0; i < p.mesh.count; i++) p.mesh.setMatrixAt(i, nothing);
      p.mesh.instanceMatrix.needsUpdate = true;
    });
    hidden.splice(0).reverse().forEach(([x, mask]) => (x.layers.mask = mask));
    emptied.splice(0).forEach(([geometry, attribute, i, numbers, from]) => {
      attribute.array.set(numbers, i);
      forgetPart(geometry, from);
      attribute.addUpdateRange(i, numbers.length);
      attribute.needsUpdate = true;
    });
    popped.splice(0).forEach(([it, i, matrix]) => (it.setMatrixAt(i, matrix), (it.instanceMatrix.needsUpdate = true)));
    tired.clear();
    lacks.forEach((_, it) => known.delete(it));
    lacks.clear();
    gone = [];
    sputters = [];
    things.forEach(t => {
      if (t.hits) t.onRepair?.();
      Object.assign(t, { hits: 0, broken: false });
    });
    mending = 0;
    harmed = false;
  };

  // The samples: one of each material on what it will be used for, so that nothing has to be compiled in the middle of a blow.
  {
    const sample = block(0.001, 0.001, 0.001, 0.0002, 1);
    [...look.materials, crackMaterial, deadMaterial, offMaterial, shardMaterial, fringe].forEach(material => {
      const it = mesh(sample, material);
      it.position.set(0, -3, 0);
      it.receiveShadow = it.castShadow = true;
      it.visible = false;
    });
  }

  return {
    ...api,
    strike,
    physics,
    /** Finds what of the things is open (seal.js), in good time and a little at a time: `turn` waits for a quiet moment. */
    async study(turn) {
      const solids = [...physics.entries.keys()];
      for (const it of solids) {
        if (!it.geometry.attributes.position || !it.parent) continue;
        hullsOf(it, toRoom(it));
        if ((studied += (it.userData.parts?.length ?? 1) * 40) > 6000) (await turn(), (studied = 0));
      }
      for (const { object } of [...things])
        for (const { mesh: it } of sourcesOf(object)) {
          if (it.isInstancedMesh) continue;
          const { index, attributes } = it.geometry;
          for (const [from, many] of it.userData.parts ?? [[0, index ? index.count : attributes.position.count]]) {
            if (!it.geometry.attributes.position) break;
            openings(it.geometry, layout(attributes.position), from, many);
            if ((studied += many) > 6000) (await turn(), (studied = 0));
          }
        }
    },
    /** (The weaker machines.) All that the sword needs, got ready once, when somebody goes for it: `eye`, from there on out. */
    arm(renderer, camera, scene, rest) {
      return (arming ??= (async () => {
        root.traverse(x => x.isInstancedMesh && x.layers.set(5));
        await renderer.compileAsync(root, camera, scene).catch(() => {});
        room.add(root);
        able = true;
        room.updateWorldMatrix(true, true);
        await this.load(rest, room.worldToLocal(camera.getWorldPosition(new THREE.Vector3())));
      })().catch(error => console.warn(error)));
    },
    /** Tells the solver of all that things can fall on (rest: called now and then, so that the page stays alive; from: the nearest to there first). */
    async load(rest, from = null) {
      room.updateWorldMatrix(true, true);
      inverse.copy(room.matrixWorld).invert();
      await physics.load(rest, from);
      // (And what the rays need, so that the first blow is as quick as any.)
      let since = performance.now();
      for (const { geometry } of physics.entries.keys()) {
        chunksOf(geometry);
        if (performance.now() - since > 4) (await rest(), (since = performance.now()));
      }
    },
    update,
    last,
    // All as it was, at once; and what is under `object` is no longer there to be broken (it is about to go).
    forget(object) {
      if (harmed) restore();
      things.forEach(t => {
        for (let up = t.object; up; up = up.parent) if (up === object) return void things.delete(t);
      });
    },
    // Whether a thing has been taken apart.
    lost: object => harmed && Boolean(object.userData.thing) && object.userData.thing.hits >= object.userData.thing.cutAt,
    get harmed() {
      return harmed;
    },
    get mending() {
      return mending > 0;
    },
    // (For the tests.)
    get count() {
      return { pieces: pieces.length, moving: pieces.filter(p => !p.still).length, falls: falls.length, marks: marks.length, hidden: hidden.length, emptied: emptied.length, popped: popped.length };
    },
    // Is what a click on this target would use broken?
    broken: id => harmed && [...things].some(t => t.broken && t.ids.includes(id)),
    repair() {
      if (!harmed || mending) return false;
      room.updateWorldMatrix(true, false);
      inverse.copy(room.matrixWorld).invert();
      mending = 1e-4;
      play('campo', { volume: 0.35, rate: 1.1 });
      return true;
    }
  };
}
