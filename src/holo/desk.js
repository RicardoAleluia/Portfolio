import * as THREE from 'three';
import { profile } from '../content';
import { axle, block, canvasTexture, disc, gear, glowParams, pad, plate, ringOf, ringOfScrews, screwSet, shell, stitches, tube, turned } from './kit';
import { curvedSheet } from './platform';
import { sideScreen } from './sidescreens';
import { lang, locale } from '../i18n';

// The command desk, in metres, built up from its parts: a top in three armoured segments with live
// glass let into them, legs with levelling rams, three curved screens each on a jointed arm of its own,
// the keyboard key by key. Back edge at z = 0.06; the visitor sits at +z.
export const TOP = 0.742;
const U = 2.8; // metres in a room unit
const MONO = "'JetBrains Mono', ui-monospace, monospace";
const SANS = "'Space Grotesk', system-ui, sans-serif";

export const MAIN = { width: 0.95, height: 0.392, curve: 1.9, y: TOP + 0.33, z: 0.27 };
const SIDE = { width: 0.66, height: 0.392, curve: 1.25, angle: 0.56 };

const CENTRE = [[-0.62, 0.06], [0.62, 0.06], [0.62, 0.7], [0.5, 0.78], [-0.5, 0.78], [-0.62, 0.7]];
const WING = [[0.634, 0.06], [1.36, 0.06], [1.36, 0.98], [1.25, 1.08], [0.93, 1.08], [0.8, 0.97], [0.72, 0.76], [0.634, 0.71]];

const bend = (geometry, R) => {
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = p.getX(i) / R;
    const z = p.getZ(i);
    p.setXYZ(i, (R - z) * Math.sin(t), p.getY(i), R - (R - z) * Math.cos(t));
  }
  geometry.computeVertexNormals();
  return geometry;
};

// What's drawn in the glass of the desktop.
const paintGlass = S => (g, w, h) => {
  const X = x => (x + 1.4) * S;
  const Y = z => z * S;
  g.fillStyle = '#010305';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(70,170,215,0.1)';
  g.lineWidth = 1;
  g.beginPath();
  for (let x = -1.4; x <= 1.4; x += 0.04) (g.moveTo(X(x), 0), g.lineTo(X(x), h));
  for (let z = 0; z <= 1.15; z += 0.04) (g.moveTo(0, Y(z)), g.lineTo(w, Y(z)));
  g.stroke();
  const arc = (x, z, r, a, b, colour, width) => {
    g.strokeStyle = colour;
    g.lineWidth = width;
    g.beginPath();
    g.arc(X(x), Y(z), r * S, a, b);
    g.stroke();
  };
  const blue = 'rgba(120,222,255,0.85)';
  const dim = 'rgba(120,222,255,0.35)';
  // Round the keyboard and the mouse.
  g.strokeStyle = blue;
  g.lineWidth = 2;
  [[-0.2, 0.46, 0.34, 0.2], [0.19, 0.46, 0.2, 0.22]].forEach(([x, z, a, b]) => {
    const c = 0.03 * S;
    const [x0, y0, x1, y1] = [X(x), Y(z), X(x + a), Y(z + b)];
    g.beginPath();
    [[x0, y0, 1, 1], [x1, y0, -1, 1], [x1, y1, -1, -1], [x0, y1, 1, -1]].forEach(([px, py, sx, sy]) => (g.moveTo(px + sx * c, py), g.lineTo(px, py), g.lineTo(px, py + sy * c)));
    g.stroke();
  });
  [-1, 1].forEach(s => {
    const [x, z] = [s * 1.02, 0.74];
    [0.2, 0.165, 0.1].forEach((r, i) => arc(x, z, r, 0, Math.PI * 2, i ? dim : blue, i ? 1.5 : 3));
    arc(x, z, 0.183, 0.4, 1.9, blue, 9);
    arc(x, z, 0.183, 3.5, 4.4, 'rgba(255,180,92,0.9)', 9);
    for (let k = 0; k < 72; k++) {
      const a = (k * Math.PI) / 36;
      g.strokeStyle = k % 6 ? dim : blue;
      g.lineWidth = k % 6 ? 1 : 2.5;
      g.beginPath();
      g.moveTo(X(x + Math.cos(a) * 0.207), Y(z + Math.sin(a) * 0.207));
      g.lineTo(X(x + Math.cos(a) * 0.222), Y(z + Math.sin(a) * 0.222));
      g.stroke();
    }
    g.fillStyle = '#eafaff';
    g.textAlign = 'center';
    g.font = `600 ${0.026 * S}px ${MONO}`;
    g.fillText(s < 0 ? 'FORMAÇÃO' : 'SKILLS', X(x), Y(z) - 2);
    g.font = `500 ${0.017 * S}px ${MONO}`;
    g.fillStyle = 'rgba(120,222,255,0.8)';
    g.fillText(s < 0 ? 'ecrã esquerdo' : 'ecrã direito', X(x), Y(z + 0.028));
  });
  g.textAlign = 'center';
  g.font = `600 ${0.018 * S}px ${MONO}`;
  g.fillStyle = 'rgba(120,222,255,0.8)';
  g.fillText('A L E L U I A   L A B S', X(0), Y(0.735));
};

export function buildDesk(kit, mainTexture) {
  const { mats, std, basic, tex } = kit;
  const root = new THREE.Group();
  const still = new THREE.Group();
  root.add(still);
  const put = (geometry, material, x = 0, y = 0, z = 0, parent = still) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  const screws = [];

  // --- The top: three segments, each in layers ---------------------------------------------------------------
  const shapeOf = (points, inset) => {
    const cx = points.reduce((a, p) => a + p[0], 0) / points.length;
    const cz = points.reduce((a, p) => a + p[1], 0) / points.length;
    const halfX = Math.max(...points.map(p => Math.abs(p[0] - cx)));
    const halfZ = Math.max(...points.map(p => Math.abs(p[1] - cz)));
    const s = new THREE.Shape();
    points.forEach(([x, z], i) => s[i ? 'lineTo' : 'moveTo'](cx + (x - cx) * (1 - inset / halfX), -(cz + (z - cz) * (1 - inset / halfZ))));
    s.closePath();
    return s;
  };
  const S = 760;
  const drawing = tex(canvasTexture(Math.round(2.8 * S), Math.round(1.15 * S), paintGlass(S)));
  drawing.anisotropy = 8;
  const glass = std({ color: '#04070a', metalness: 0.1, roughness: 0.16, emissive: '#ffffff', emissiveMap: drawing, emissiveIntensity: 0.7 });
  const mirrorX = points => points.map(([x, z]) => [-x, z]).reverse();
  [CENTRE, WING, mirrorX(WING)].forEach((points, k) => {
    const layer = (inset, top, thick, material, bevel) => put(plate(shapeOf(points, inset), thick, bevel).rotateX(-Math.PI / 2), material, 0, TOP + top - thick / 2, 0);
    layer(0.02, -0.0008, 0.006, mats.black, 0.001);
    layer(0, -0.004, 0.02, mats.shell, 0.003);
    layer(0.012, -0.024, 0.005, mats.cyan, 0.0004);
    layer(0.004, -0.029, 0.018, mats.dark, 0.003);
    layer(0.06, -0.047, 0.03, k ? mats.carbon : mats.dark, 0.008);
    const flat = new THREE.ShapeGeometry(shapeOf(points, 0.026)).rotateX(-Math.PI / 2);
    const p = flat.attributes.position;
    for (let i = 0; i < p.count; i++) flat.attributes.uv.setXY(i, (p.getX(i) + 1.4) / 2.8, 1 - p.getZ(i) / 1.15);
    put(flat, glass, 0, TOP, 0);
  });
  // The joints between them: hinge knuckles with their pins.
  [-1, 1].forEach(s =>
    [0.16, 0.38, 0.6].forEach(z => {
      put(axle(0.011, 0.05, 0.001, 20).rotateY(Math.PI / 2), mats.titan, s * 0.627, TOP - 0.018, z);
      put(axle(0.0055, 0.064, 0.001, 14).rotateY(Math.PI / 2), mats.gold, s * 0.627, TOP - 0.018, z);
    })
  );
  // Armoured lips over the front edge.
  put(block(0.42, 0.034, 0.02, 0.005), mats.titan, 0, TOP - 0.021, 0.784);
  [-0.18, -0.06, 0.06, 0.18].forEach(x => screws.push({ p: [x, TOP - 0.021, 0.794], n: [0, 0, 1], r: 0.0042, d: 0.08 }));
  [-1, 1].forEach(s => {
    put(block(0.022, 0.04, 0.5, 0.005), mats.titan, s * 1.362, TOP - 0.023, 0.5);
    [0.3, 0.5, 0.7].forEach(z => screws.push({ p: [s * 1.373, TOP - 0.023, z], n: [s, 0, 0], r: 0.005, d: 0.08 }));
  });

  // --- What carries it ---------------------------------------------------------------------------------------------
  const strut = (a, b, w, d, material, parent = still) => {
    const A = new THREE.Vector3(...a);
    const B = new THREE.Vector3(...b);
    const mesh = put(block(w, A.distanceTo(B), d, Math.min(w, d) * 0.22), material, 0, 0, 0, parent);
    mesh.position.copy(A).add(B).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize());
    return mesh;
  };
  [-1, 1].forEach(s => {
    const x = s * 1.12;
    put(block(0.2, 0.026, 0.86, 0.006), mats.dark, x, 0.016, 0.55);
    // A knee: two links meet at a geared joint, held by a pair of rams.
    [-0.055, 0.055].forEach(o => {
      strut([x + o, 0.05, 0.28], [x + o, 0.37, 0.52], 0.018, 0.1, mats.shell);
      strut([x + o, 0.37, 0.52], [x + o, 0.67, 0.3], 0.018, 0.09, mats.shell);
      strut([x + o * 1.25, 0.09, 0.31], [x + o * 1.25, 0.33, 0.49], 0.006, 0.035, mats.cyan);
    });
    put(axle(0.062, 0.1, 0.003, 44), mats.dark, x, 0.37, 0.52);
    put(axle(0.036, 0.17, 0.002, 36), mats.gold, x, 0.37, 0.52);
    put(gear(30, 0.056, 0.012).rotateY(Math.PI / 2), mats.titan, x + s * 0.079, 0.37, 0.52);
    screws.push(...ringOfScrews(6, 0.022, [x + s * 0.0862, 0.37, 0.52], 'x', 0.0038).map(q => ({ ...q, n: [s, 0, 0] })));
    [-0.03, 0.03].forEach(o => {
      put(tube([[0, 0.05, 0.86], [0, 0.4, 0.8]], 0.016, 2, 24), mats.titan, x + o, 0, 0);
      put(tube([[0, 0.4, 0.8], [0, 0.69, 0.75]], 0.009, 2, 20), mats.chrome, x + o, 0, 0);
      put(ringOf(0.019, 0.009, 0.016, 0.002, 24), mats.gold, x + o, 0.392, 0.801).rotation.x = -0.17;
    });
    put(block(0.16, 0.05, 0.12, 0.008), mats.dark, x, 0.68, 0.3);
    put(block(0.12, 0.03, 0.09, 0.006), mats.dark, x, 0.685, 0.745);
    put(tube([[x, 0.6, 0.12], [x * 0.9, 0.45, 0.1], [x * 0.6, 0.5, 0.1], [x * 0.3, 0.52, 0.12], [0, 0.5, 0.14]], 0.014, 48, 12), mats.braid);
  });
  // The middle: a drum with the desk's power supply, ribbed, bolted to the floor.
  put(turned([[0, 0], [0.2, 0], [0.205, 0.006], [0.205, 0.04], [0.17, 0.06], [0.13, 0.1], [0.13, 0.52], [0.16, 0.6], [0.2, 0.66], [0, 0.66]], 56), mats.dark, 0, 0, 0.26);
  for (let k = 0; k < 5; k++) put(ringOf(0.146, 0.125, 0.03, 0.004, 48), k % 2 ? mats.titan : mats.shell, 0, 0.13 + k * 0.078, 0.26);
  [0.17, 0.326, 0.482].forEach(y => put(ringOf(0.1335, 0.12, 0.006, 0.001, 48), mats.cyan, 0, y + 0.006, 0.26));
  screws.push(...ringOfScrews(8, 0.187, [0, 0.0405, 0.26], 'y', 0.007));

  // --- Screens ---------------------------------------------------------------------------------------------------------
  const lit = [];
  const monitor = (size, map, x, y, z, angle, id) => {
    const m = new THREE.Group();
    m.position.set(x, y, z);
    m.rotation.y = angle;
    root.add(m);
    const body = new THREE.Group();
    m.add(body);
    const { width: w, height: h, curve: R } = size;
    const on = (geometry, material, px = 0, py = 0, pz = 0) => put(geometry, material, px, py, pz, body);
    const slab = (sw, sh, sd, dz, dy = 0) => bend(new THREE.BoxGeometry(sw, sh, sd, 40, 1, 1).translate(0, 0, dz), R).translate(0, dy, 0);
    on(slab(w + 0.012, h + 0.012, 0.01, -0.0075), mats.black);
    on(slab(w + 0.022, h + 0.022, 0.012, -0.0165), mats.titan);
    on(slab(w * 0.78, h * 0.76, 0.026, -0.034), mats.shell);
    on(slab(w * 0.7, 0.012, 0.004, -0.048, h * 0.24), mats.cyan);
    for (let k = 0; k < 6; k++) on(slab(w * 0.5, 0.007, 0.004, -0.0485, -h * 0.12 - k * 0.014), mats.black);
    // The chin: a sensor bar.
    on(slab(w * 0.3, 0.014, 0.018, -0.01, -h / 2 - 0.0125), mats.dark);
    on(slab(w * 0.1, 0.003, 0.002, 0, -h / 2 - 0.0125), mats.cyan);
    // Corners, each held by two screws.
    [-1, 1].forEach(sx =>
      [-1, 1].forEach(sy => {
        const t = ((w / 2 - 0.028) / R) * sx;
        const corner = on(block(0.066, 0.02, 0.026, 0.003), mats.titan, Math.sin(t) * R, sy * (h / 2 + 0.006), R - Math.cos(t) * R - 0.008);
        corner.rotation.y = -t;
        const side = ((w / 2 + 0.006) / R) * sx;
        const up = on(block(0.014, 0.06, 0.026, 0.003), mats.titan, Math.sin(side) * R, sy * (h / 2 - 0.018), R - Math.cos(side) * R - 0.008);
        up.rotation.y = -side;
      })
    );
    // The hub on its back.
    on(axle(0.06, 0.03, 0.003, 44).rotateY(Math.PI / 2), mats.dark, 0, 0, -0.062);
    on(ringOf(0.05, 0.043, 0.004, 0.0006, 44).rotateX(-Math.PI / 2), mats.cyan, 0, 0, -0.077);
    // The picture, in room units under a scale (the live page is laid over it).
    const scaled = new THREE.Group();
    scaled.scale.setScalar(U);
    m.add(scaled);
    const picture = basic({ map, toneMapped: false });
    const screen = put(bend(new THREE.PlaneGeometry(w / U, h / U, 64, 1), R / U), picture, 0, 0, 0, scaled);
    screen.userData.live = true;
    screen.renderOrder = 1;
    Object.assign(screen.userData, { size: [w, h], curve: R, turn: angle }); // (metres)
    lit.push(screen);
    m.userData = { screen, id, body };
    // Its arm: a turning foot on the desk, two links, a joint at each end.
    const foot = [Math.sin(angle) * 0.0, TOP - y, -0.13];
    on(turned([[0, 0], [0.062, 0], [0.064, 0.003], [0.064, 0.012], [0.05, 0.018], [0.036, 0.034], [0, 0.034]], 48), mats.shell, ...foot);
    on(gear(36, 0.05, 0.01).rotateX(-Math.PI / 2), mats.titan, foot[0], foot[1] + 0.028, foot[2]);
    const knee = [0, foot[1] + 0.2, -0.2];
    const low = [0, foot[1] + 0.06, -0.13];
    const high = [0, 0, -0.09];
    [-0.026, 0.026].forEach(o => {
      strut([o, low[1], low[2]], [o, knee[1], knee[2]], 0.01, 0.042, mats.shell, body);
      strut([o * 0.72, knee[1], knee[2]], [o * 0.72, high[1], high[2]], 0.009, 0.036, mats.titan, body);
    });
    strut([0, low[1], low[2]], [0, knee[1], knee[2]], 0.02, 0.014, mats.chrome, body);
    [[low, 0.024], [knee, 0.026], [high, 0.022]].forEach(([p, r]) => {
      on(axle(r, 0.07, 0.002, 32), mats.black, ...p);
      on(axle(r * 0.5, 0.078, 0.001, 24), mats.gold, ...p);
      on(ringOf(r + 0.001, r - 0.003, 0.003, 0.0005, 32).rotateZ(-Math.PI / 2), mats.cyan, p[0] + 0.0345, p[1], p[2]);
    });
    on(tube([[0.02, foot[1] + 0.03, -0.15], [0.035, foot[1] + 0.13, -0.21], [0.03, knee[1] + 0.05, -0.2], [0.02, -0.02, -0.08]], 0.005, 30, 8), mats.rubber);
    return m;
  };
  // The side screens meet the middle one's edges and turn in round the seat.
  const edge = (half, R) => [R * Math.sin(half / R), R * (1 - Math.cos(half / R))];
  const [mx, mz] = edge(MAIN.width / 2 + 0.014, MAIN.curve);
  const [ex, ez] = edge(SIDE.width / 2 + 0.014, SIDE.curve);
  const sx = mx + 0.004 + ex * Math.cos(SIDE.angle) + ez * Math.sin(SIDE.angle);
  const sz = MAIN.z + mz + ex * Math.sin(SIDE.angle) - ez * Math.cos(SIDE.angle);
  const main = monitor(MAIN, mainTexture, 0, MAIN.y, MAIN.z, 0, 'projetos');
  const sides = { formacao: sideScreen('formacao'), competencias: sideScreen('competencias') };
  const left = monitor(SIDE, tex(sides.formacao.texture), -sx, MAIN.y, sz, SIDE.angle, 'formacao');
  // Its part that moves, a picture laid over the other.
  const { live } = sides.formacao;
  {
    const { screen } = left.userData;
    const [w, h] = [SIDE.width / U, screen.userData.size[1] / U];
    const flat = new THREE.PlaneGeometry(w * live.w, h * live.h, 48, 1).translate(w * (live.x + live.w / 2 - 0.5), h * (0.5 - live.y - live.h / 2), 0.0005 / U);
    const part = put(bend(flat, SIDE.curve / U), basic({ map: tex(live.texture), toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 0, 0, 0, screen.parent);
    part.renderOrder = 1.5;
    part.raycast = () => {};
    part.userData.live = true;
  }
  const right = monitor(SIDE, tex(sides.competencias.texture), sx, MAIN.y, sz, -SIDE.angle, 'skills');

  // Over them, in light: whose lab this is, and the time there.
  const hud = document.createElement('canvas');
  hud.width = 1536;
  hud.height = 256;
  const hudMap = tex(new THREE.CanvasTexture(hud));
  hudMap.colorSpace = THREE.SRGBColorSpace;
  put(curvedSheet(1.5, 0.25, 2.1), basic({ ...glowParams, map: hudMap, side: THREE.DoubleSide }), 0, MAIN.y + 0.36, MAIN.z - 0.02, root);
  put(tube([-1, -0.5, 0, 0.5, 1].map(k => [k * 0.62, 0, 1.92 - Math.sqrt(1.92 ** 2 - (k * 0.62) ** 2)]), 0.0045, 40, 10), mats.alu, 0, MAIN.y + 0.225, MAIN.z - 0.04);
  let minute = -1;
  const paintHud = () => {
    const now = new Date();
    const zone = { timeZone: profile.timeZone };
    const at = now.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit', ...zone });
    if (at + lang() === minute) return;
    minute = at + lang();
    const g = hud.getContext('2d');
    g.fillStyle = '#000';
    g.fillRect(0, 0, 1536, 256);
    const say = (text, x, y, size, colour, align, weight = 500, font = MONO) => {
      g.font = `${weight} ${size}px ${font}`;
      g.fillStyle = colour;
      g.textAlign = align;
      g.fillText(text, x, y);
    };
    say(profile.fullName, 768, 104, 58, '#ffffff', 'center', 600, SANS);
    say(profile.role.toUpperCase(), 768, 156, 28, '#7fe3ff', 'center', 600);
    say(profile.status, 768, 204, 24, '#ffc88a', 'center');
    say(at, 40, 118, 78, '#dff6ff', 'left', 600);
    say(profile.location.toUpperCase(), 44, 156, 22, '#7fe3ff', 'left');
    say(now.toLocaleDateString(locale(), { day: '2-digit', month: 'short', ...zone }), 1496, 118, 60, '#dff6ff', 'right', 600);
    say(now.toLocaleDateString(locale(), { weekday: 'long', ...zone }).toUpperCase(), 1492, 156, 22, '#7fe3ff', 'right');
    g.strokeStyle = 'rgba(127,227,255,0.7)';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(330, 226);
    g.lineTo(480, 226);
    g.lineTo(510, 240);
    g.lineTo(1026, 240);
    g.lineTo(1056, 226);
    g.lineTo(1206, 226);
    g.stroke();
    hudMap.needsUpdate = true;
  };
  paintHud();

  // --- On the desk ------------------------------------------------------------------------------------------------------------
  // The keyboard: a milled tray, a lit bed, every key a piece of its own.
  put(block(0.312, 0.012, 0.118, 0.004), mats.shell, -0.03, TOP + 0.008, 0.56);
  put(block(0.3, 0.003, 0.1, 0.001), mats.cyan, -0.03, TOP + 0.0135, 0.56);
  const caps = [];
  const pitch = 0.0193;
  [15, 15, 14, 13].forEach((n, r) => {
    const total = 15 * pitch;
    const w = total / n;
    for (let c = 0; c < n; c++) caps.push([-total / 2 + (c + 0.5) * w, (r - 2) * pitch, w]);
  });
  [[-0.132, 1.35], [-0.105, 1.35], [-0.078, 1.35], [-0.0, 6.6], [0.078, 1.35], [0.105, 1.35], [0.132, 1.35]].forEach(([x, w]) => caps.push([x, 2 * pitch, w * pitch]));
  const capGeometry = block(0.0166, 0.0085, 0.0166, 0.0028);
  const keys = new THREE.InstancedMesh(capGeometry, mats.black, caps.length);
  const m4 = new THREE.Matrix4();
  caps.forEach(([x, z, w], i) => keys.setMatrixAt(i, m4.makeScale(w / pitch, 1, 1).setPosition(-0.03 + x, TOP + 0.019, 0.56 + z)));
  root.add(keys);
  // The mouse.
  const mouse = new THREE.Group();
  mouse.position.set(0.29, TOP + 0.001, 0.57);
  mouse.rotation.y = -0.12;
  still.add(mouse);
  put(shell([[0, 0, 0, 0.029, 0.056], [0.012, 0, 0, 0.031, 0.058], [0.027, 0, 0.004, 0.026, 0.045], [0.037, 0, 0.008, 0.013, 0.024], [0.039, 0, 0.008, 0.001, 0.002]], 0, Math.PI * 2, 0, { cols: 36, rows: 18, n: 2.3 }), mats.black, 0, 0, 0, mouse);
  put(axle(0.0085, 0.007, 0.001, 24), mats.gold, 0, 0.0275, -0.03, mouse);
  put(shell([[0.0075, 0, 0, 0.0305, 0.0575], [0.01, 0, 0, 0.0308, 0.0578]], 0, Math.PI * 2, 0.0008, { cols: 36, rows: 2, n: 2.3 }), mats.cyan, 0, 0, 0, mouse);
  // An energy cell from the bench, in its cradle; a mug.
  put(turned([[0, 0], [0.05, 0], [0.052, 0.004], [0.046, 0.016], [0.036, 0.02], [0, 0.02]], 48), mats.shell, -0.44, TOP, 0.55);
  put(turned([[0, 0.02], [0.032, 0.02], [0.032, 0.03], [0.026, 0.032], [0.026, 0.07], [0.032, 0.072], [0.032, 0.082], [0.01, 0.084], [0, 0.084]], 40), mats.titan, -0.44, TOP, 0.55);
  put(ringOf(0.0275, 0.02, 0.03, 0.001, 40), mats.cyan, -0.44, TOP + 0.036, 0.55);
  put(turned([[0, 0], [0.034, 0], [0.037, 0.004], [0.038, 0.09], [0.036, 0.092], [0.034, 0.088], [0.033, 0.01], [0, 0.008]], 44), mats.black, 0.47, TOP, 0.6);
  put(turned([[0, 0.074], [0.0335, 0.074]], 36), std({ color: '#1c0d06', roughness: 0.08 }), 0.47, TOP, 0.6);
  put(new THREE.TorusGeometry(0.024, 0.0052, 10, 28, Math.PI).rotateZ(-Math.PI / 2), mats.black, 0.507, TOP + 0.047, 0.6);

  const heads = screwSet(kit, screws).heads;
  root.add(heads);
  return { root, still, main, left, right, sides, screen: main.userData.screen, lit, update: paintHud };
}

/** The compute tower beside the desk: blades of processors in glass, cooled by lit water. */
export function buildTower(kit) {
  const { mats, basic } = kit;
  const root = new THREE.Group();
  const still = new THREE.Group();
  root.add(still);
  const put = (geometry, material, x = 0, y = 0, z = 0, parent = still) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  const [W, H, D] = [0.52, 1.5, 0.56];
  const screws = [];
  put(block(W + 0.06, 0.07, D + 0.06, 0.012), mats.dark, 0, 0.035, 0);
  put(block(W + 0.03, 0.05, D + 0.03, 0.012), mats.shell, 0, H - 0.025, 0);
  put(block(W, H - 0.12, 0.02, 0.004), mats.dark, 0, H / 2, -D / 2 + 0.01);
  put(block(W - 0.03, H - 0.14, 0.012, 0.002), mats.carbon, 0, H / 2, -D / 2 + 0.026);
  [-1, 1].forEach(sx =>
    [-1, 1].forEach(sz => {
      put(block(0.04, H - 0.11, 0.04, 0.007), mats.shell, sx * (W / 2 - 0.01), H / 2, sz * (D / 2 - 0.01));
      if (sz > 0) [0.12, 0.5, 0.9, 1.3].forEach(y => screws.push({ p: [sx * (W / 2 - 0.01), y, D / 2 + 0.0105], n: [0, 0, 1], r: 0.0058, d: 0.08 }));
    })
  );
  const lamps = [];
  for (let k = 0; k < 7; k++) {
    const y = 0.56 + k * 0.118;
    put(block(W - 0.09, 0.05, D - 0.12, 0.004), k % 2 ? mats.dark : mats.titan, 0, y, -0.01);
    put(block(W - 0.2, 0.014, 0.004, 0.001), mats.black, -0.04, y, D / 2 - 0.068);
    for (let j = 0; j < 12; j++) put(block(0.004, 0.022, D - 0.2, 0.0008), mats.alu, -0.17 + j * 0.022, y + 0.035, -0.02);
    const lamp = basic({ color: '#7fe3ff', toneMapped: false });
    put(block(0.03, 0.006, 0.003, 0.001), lamp, 0.17, y, D / 2 - 0.066, root);
    lamps.push(lamp);
    put(axle(0.006, 0.04, 0.001, 14).rotateY(Math.PI / 2), mats.gold, 0.2, y + 0.012, D / 2 - 0.075);
  }
  // Water: up one side, through the blades, down the other.
  const water = basic({ color: '#38c6ff', toneMapped: false });
  [[-0.215, 0.2], [0.215, 0.2], [-0.215, 0.16]].forEach(([x, z], i) => put(tube([[x, 0.12, z], [x, 0.5, z], [x * (i === 2 ? 0.94 : 1), 0.9, z], [x, H - 0.08, z]], 0.0075, 24, 12), water));
  put(turned([[0, 0], [0.05, 0], [0.05, 0.02], [0.044, 0.024], [0.044, 0.2], [0.05, 0.204], [0.05, 0.224], [0, 0.224]], 40), mats.glass, 0.13, 0.16, 0.14);
  put(disc(0.041, 0.15, 0.001, 36), water, 0.13, 0.172, 0.14);
  // Three fans breathe at the foot.
  const fans = [-0.13].map(x => {
    put(ringOf(0.112, 0.1, 0.03, 0.004, 52).rotateX(Math.PI / 2), mats.black, x + 0.02, 0.27, D / 2 - 0.08);
    put(ringOf(0.1, 0.096, 0.006, 0.0008, 52).rotateX(Math.PI / 2), mats.cyan, x + 0.02, 0.27, D / 2 - 0.05);
    const fan = new THREE.Group();
    fan.position.set(x + 0.02, 0.27, D / 2 - 0.062);
    root.add(fan);
    put(disc(0.028, 0.02, 0.003, 28).rotateX(Math.PI / 2), mats.titan, 0, 0, -0.01, fan);
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2;
      const blade = put(block(0.066, 0.034, 0.003, 0.001), mats.graphite, Math.cos(a) * 0.06, Math.sin(a) * 0.06, 0, fan);
      blade.rotation.set(0, 0, a);
      blade.rotateX(0.6);
    }
    return fan;
  });
  put(block(W - 0.02, H - 0.13, 0.006, 0.001), mats.glass, 0, H / 2, D / 2 + 0.004, root).renderOrder = 4;
  root.add(screwSet(kit, screws).heads);
  return {
    root,
    still,
    fans,
    update(time) {
      fans.forEach(f => (f.rotation.z = -time * 9));
      lamps.forEach((lamp, i) => lamp.color.set(Math.sin(time * (3 + i * 1.7) + i * i) > 0.1 ? '#7fe3ff' : '#12394a'));
    }
  };
}
