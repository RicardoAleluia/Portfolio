import * as THREE from 'three';
import { stack } from '../content';
import { buildRows } from './rows';
import { axle, bakeGroup, block, canvasTexture, disc, plate, screwSet, shrunk, tube, turned } from './kit';
import { t } from '../i18n';
import { byTier } from '../lib/tier';

// The server rack, in metres: a 19-inch cabinet, 40 units high, behind a glass door. From the top: patch
// panel, switch and their cables; servers with their drives, each named after what Ricardo runs on it;
// storage; two power units with a display. Clicked, its door swings open and the console slides out of the rack: a
// keyboard and a screen with the rack on it, to look into each machine. Faces +z; origin on the floor under its middle.
const UNIT = 0.04445;
const FACE = 0.4826;
const MONO = "'JetBrains Mono', ui-monospace, monospace";
export const RACK = { width: 0.6, height: 2.0, depth: 0.82 };

export function buildServers(kit) {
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
  const [W, H, D] = [RACK.width, RACK.height, RACK.depth];
  const paint = std({ color: '#17181a', metalness: 0.35, roughness: 0.56 });
  const inside = std({ color: '#0c0d0e', metalness: 0.3, roughness: 0.7 });
  const zinc = std({ color: '#b6babd', metalness: 1, roughness: 0.42 });
  const face = std({ color: '#232527', metalness: 0.55, roughness: 0.5 });
  const pale = std({ color: '#8f9498', metalness: 0.9, roughness: 0.42 });
  const black = std({ color: '#0a0b0c', metalness: 0, roughness: 0.55 });
  // Punched steel: round holes in rows, 5 mm apart.
  const punched = (() => {
    const map = tex(
      canvasTexture(128, 128, (g, w) => {
        g.fillStyle = '#3a3d40';
        g.fillRect(0, 0, w, w);
        g.fillStyle = '#020303';
        for (let j = 0; j < 4; j++) for (let i = -1; i < 5; i++) {
          g.beginPath();
          g.arc((i + (j % 2 ? 0.5 : 0) + 0.5) * 32, (j + 0.5) * 32, 11.5, 0, Math.PI * 2);
          g.fill();
        }
      })
    );
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(50, 50);
    map.anisotropy = 16;
    return std({ color: '#ffffff', map, metalness: 0.5, roughness: 0.5 });
  })();

  // --- The cabinet -------------------------------------------------------------------------------------------
  put(block(W, 0.05, D, 0.004), paint, 0, 0.055, 0);
  put(block(W, 0.04, D, 0.004), paint, 0, H - 0.02, 0);
  [-1, 1].forEach(s => {
    put(block(0.018, H - 0.12, D - 0.004, 0.003), paint, s * (W / 2 - 0.009), H / 2 + 0.02, 0);
    // The side panel, pressed, with its two locks.
    put(block(0.006, H - 0.2, D - 0.09, 0.002), paint, s * (W / 2 + 0.002), H / 2 + 0.02, 0);
    put(axle(0.011, 0.006, 0.001, 24), zinc, s * (W / 2 + 0.006), H - 0.2, -0.28);
    [-1, 1].forEach(z => {
      put(block(0.05, H - 0.1, 0.03, 0.004), paint, s * (W / 2 - 0.03), H / 2 + 0.02, z * (D / 2 - 0.016));
      put(turned([[0, 0], [0.024, 0], [0.026, 0.004], [0.026, 0.01], [0.009, 0.014], [0.009, 0.034], [0, 0.034]], 28), zinc, s * (W / 2 - 0.05), 0, z * (D / 2 - 0.06));
    });
  });
  put(block(W - 0.04, H - 0.1, 0.01, 0.002), punched, 0, H / 2 + 0.02, -D / 2 + 0.008);
  put(block(W - 0.1, 0.004, D - 0.2, 0.001), punched, 0, H + 0.001, 0);
  // Mounting rails, square-holed and numbered.
  const Y0 = 0.1;
  const Z = D / 2 - 0.1; // the plane the units are bolted to
  const rail = tex(
    canvasTexture(64, 4096, (g, w, h) => {
      g.fillStyle = '#25272a';
      g.fillRect(0, 0, w, h);
      const u = h / 42;
      for (let k = 0; k < 42; k++) {
        const y = h - (k + 1) * u;
        g.fillStyle = '#030303';
        [0.16, 0.5, 0.84].forEach(t => g.fillRect(14, y + t * u - 10, 20, 20));
        g.fillStyle = '#9aa0a6';
        g.font = '600 20px sans-serif';
        g.fillText(String(k + 1), 38, y + 0.5 * u + 7);
        g.fillRect(0, y, w, 1.5);
      }
    })
  );
  rail.anisotropy = 16;
  const railed = std({ color: '#ffffff', map: rail, metalness: 0.4, roughness: 0.55 });
  [-1, 1].forEach(s => {
    const g = new THREE.PlaneGeometry(0.03, UNIT * 42);
    if (s > 0) g.attributes.uv.array.forEach((_, i, a) => i % 2 === 0 && (a[i] = 1 - a[i]));
    put(g, railed, s * (FACE / 2 + 0.013), Y0 + UNIT * 21, Z - 0.002);
    put(block(0.03, UNIT * 42, 0.003, 0.0005), paint, s * (FACE / 2 + 0.013), Y0 + UNIT * 21, Z - 0.005);
    put(block(0.003, UNIT * 42, 0.05, 0.0005), paint, s * (FACE / 2 + 0.028), Y0 + UNIT * 21, Z - 0.03);
  });
  put(block(FACE, UNIT * 42, 0.004, 0.001), inside, 0, Y0 + UNIT * 21, Z - 0.055);

  // --- What lights up: a few groups that flicker each in its own time ---------------------------------------------
  const lights = Array.from({ length: 9 }, () => basic({ color: '#000000', toneMapped: false }));
  const TINT = ['#4dff9a', '#4dff9a', '#4dff9a', '#ffb84d', '#5cc8ff', '#4dff9a', '#ffb84d', '#5cc8ff', '#4dff9a'];
  const groups = lights.map(() => []);
  const led = (k, x, y, z, w = 0.0022, h = 0.0022) => groups[k % lights.length].push([x, y, z, w, h]);
  const screws = [];

  const label = (text, w, h, x, y, z) => {
    const map = tex(
      canvasTexture(512, Math.round((512 * h) / w), (g, cw, ch) => {
        g.fillStyle = '#e9ebec';
        g.fillRect(0, 0, cw, ch);
        g.fillStyle = '#15171a';
        g.textBaseline = 'middle';
        g.font = `600 ${Math.round(ch * 0.6)}px ${MONO}`;
        g.fillText(text, 18, ch / 2 + 2, cw - 30);
      })
    );
    map.anisotropy = 16;
    return put(new THREE.PlaneGeometry(w, h), std({ color: '#ffffff', map, metalness: 0, roughness: 0.7 }), x, y, z, root);
  };

  // --- Units. `at`: their lowest rack unit; `n`: how many they take ------------------------------------------------
  const plateOf = (at, n, material = face, depth = 0.5) => {
    const y = Y0 + (at + n / 2) * UNIT;
    put(block(FACE, n * UNIT - 0.0012, 0.004, 0.0008), material, 0, y, Z + 0.002);
    put(block(0.44, n * UNIT - 0.003, depth, 0.002), zinc, 0, y, Z - 0.06 - depth / 2 + 0.05);
    [-1, 1].forEach(s => (n > 1 ? [-1, 1] : [0]).forEach(t => screws.push({ p: [s * (FACE / 2 - 0.0085), y + t * (n * UNIT * 0.5 - 0.0085), Z + 0.0045], n: [0, 0, 1], r: 0.0042, d: 0.04 })));
    return y;
  };
  const blank = (at, n) => plateOf(at, n, paint, 0.02);
  const handle = (x, y, h) => {
    put(block(0.008, h, 0.006, 0.002), pale, x, y, Z + 0.028);
    [-1, 1].forEach(t => put(block(0.008, 0.006, 0.026, 0.002), pale, x, y + t * (h / 2 - 0.003), Z + 0.016));
  };
  // A server: ears, drives in their caddies (each with a vented front, a latch and two lights).
  const server = (at, n, cols, rows, name, seed) => {
    const y = plateOf(at, n);
    const [w, h] = [0.424, n * UNIT - 0.006];
    put(block(w, h, 0.02, 0.001), inside, 0, y, Z + 0.004);
    const [cw, ch] = [(w - 0.004) / cols, (h - 0.003) / rows];
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        const x = -w / 2 + 0.002 + (c + 0.5) * cw;
        const v = y - h / 2 + 0.0015 + (r + 0.5) * ch;
        const empty = (c * 7 + r * 5 + seed) % 11 === 0;
        put(block(cw - 0.0016, ch - 0.0016, 0.012, 0.0012), empty ? black : face, x, v, Z + 0.016);
        const wide = cw > ch;
        if (wide) {
          put(block(cw * 0.6, ch * 0.62, 0.002, 0.0006), punched, x - cw * 0.12, v, Z + 0.0222);
          put(block(0.007, ch * 0.72, 0.005, 0.0015), pale, x + cw / 2 - 0.009, v, Z + 0.0235);
          put(block(0.004, 0.008, 0.002, 0.0006), black, x + cw / 2 - 0.009, v, Z + 0.0262);
          if (!empty) (led(c + r * 3 + seed, x + cw / 2 - 0.0165, v + ch * 0.2, Z + 0.0225), led((c * 5 + r + seed * 2) % 3, x + cw / 2 - 0.0165, v - ch * 0.05, Z + 0.0225));
        } else {
          put(block(cw * 0.66, ch * 0.56, 0.002, 0.0006), punched, x, v - ch * 0.04, Z + 0.0222);
          put(block(cw * 0.7, 0.006, 0.005, 0.0012), pale, x, v - ch / 2 + 0.007, Z + 0.0235);
          if (!empty) (led(c + seed, x - cw * 0.18, v + ch / 2 - 0.005, Z + 0.0225), led((c * 5 + seed * 2) % 3, x + cw * 0.14, v + ch / 2 - 0.005, Z + 0.0225));
        }
      }
    }
    [-1, 1].forEach(s => put(block(0.026, h, 0.024, 0.003), black, s * 0.2245, y, Z + 0.014));
    // Power button and port on one ear, the pulls on both.
    put(disc(0.0042, 0.002, 0.0005, 24).rotateX(Math.PI / 2), pale, -0.2245, y + h / 2 - 0.012, Z + 0.026);
    led(4, -0.2245, y + h / 2 - 0.0225, Z + 0.0265, 0.006, 0.0014);
    if (n > 1) [-1, 1].forEach(s => handle(s * 0.2255, y - 0.004, h * 0.5));
    label(name, 0.07, 0.0105, -0.15, y + (n * UNIT) / 2 - 0.0082, Z + 0.0262);
  };

  // Two power units: vents, a small display.
  const readout = document.createElement('canvas');
  readout.width = 384;
  readout.height = 160;
  const readoutMap = tex(new THREE.CanvasTexture(readout));
  readoutMap.colorSpace = THREE.SRGBColorSpace;
  const lcd = basic({ map: readoutMap, toneMapped: false });
  [0, 3].forEach((at, k) => {
    const y = plateOf(at, 3, black, 0.6);
    put(block(0.43, 3 * UNIT - 0.008, 0.026, 0.004), black, 0, y, Z + 0.016);
    [-1, 1].forEach(s => put(block(0.13, 3 * UNIT - 0.04, 0.002, 0.0006), punched, s * 0.135, y, Z + 0.03));
    put(block(0.112, 0.062, 0.006, 0.003), pale, 0, y + 0.012, Z + 0.029);
    put(new THREE.PlaneGeometry(0.102, 0.0425), lcd, 0, y + 0.016, Z + 0.0325, root);
    [-1, 0, 1].forEach(b => put(block(0.014, 0.006, 0.004, 0.0015), face, b * 0.024, y - 0.013, Z + 0.032));
    led(k ? 0 : 8, 0.046, y - 0.013, Z + 0.0325, 0.004, 0.004);
  });
  // Storage, then the servers.
  const pick = name => stack.find(s => s === name) ?? name;
  server(6, 4, 4, 5, 'backup-01', 3);
  blank(10, 1);
  server(11, 2, 24, 1, pick('PostgreSQL').toLowerCase(), 5);
  server(13, 2, 24, 1, pick('MongoDB').toLowerCase(), 8);
  blank(15, 1);
  server(16, 2, 4, 3, pick('Node.js').toLowerCase(), 1);
  server(18, 2, 4, 3, 'rest-api', 6);
  server(20, 1, 10, 1, pick('Docker').toLowerCase() + '-01', 4);
  server(21, 1, 10, 1, pick('Docker').toLowerCase() + '-02', 9);
  server(22, 1, 10, 1, pick('Linux').toLowerCase() + '-build', 2);
  blank(23, 1);
  server(24, 2, 4, 3, 'lusora-prod', 7);
  server(26, 2, 4, 3, 'portfolio', 2);
  // The console: a drawer one unit high with a keyboard, and the screen that lies folded in it.
  blank(29, 1);
  const drawer = new THREE.Group();
  drawer.position.y = Y0 + 28.5 * UNIT;
  root.add(drawer);
  const [LONG, TALL] = [0.42, 0.28];
  {
    const tray = new THREE.Group();
    drawer.add(tray);
    put(block(FACE, UNIT - 0.0012, 0.006, 0.0012), face, 0, 0, Z + 0.004, tray);
    put(block(0.12, 0.008, 0.012, 0.003), pale, 0, 0, Z + 0.012, tray);
    [-1, 1].forEach(s => {
      put(disc(0.0045, 0.003, 0.0008, 20).rotateX(Math.PI / 2), pale, s * (FACE / 2 - 0.012), 0, Z + 0.007, tray);
      put(block(0.004, 0.026, 0.46, 0.001), zinc, s * 0.217, -0.004, Z - 0.23, tray);
    });
    put(block(0.432, 0.003, 0.34, 0.001), inside, 0, -0.016, Z - 0.17, tray);
    // Keys, in five rows, and a touchpad.
    [15, 14, 13, 12].forEach((many, r) => {
      const wide = 0.27 / many;
      for (let k = 0; k < many; k++) put(block(wide - 0.0022, 0.004, 0.0145, 0.001, 1), black, -0.205 + (k + 0.5) * wide, -0.011, Z - 0.128 + r * 0.0165, tray);
    });
    [[0.05, -0.18], [0.12, -0.092], [0.09, 0.016]].forEach(([w, x]) => put(block(w, 0.004, 0.0145, 0.001, 1), black, x, -0.011, Z - 0.062, tray));
    put(block(0.105, 0.002, 0.07, 0.002), black, 0.14, -0.013, Z - 0.095, tray);
    bakeGroup(tray);
  }
  const lid = new THREE.Group();
  lid.position.set(0, -0.004, Z - 0.3);
  drawer.add(lid);
  const screen = document.createElement('canvas');
  const fine = byTier(1, 1, 0.5);
  [screen.width, screen.height] = [1680 * fine, 1120 * fine];
  if (fine < 1) shrunk(screen.getContext('2d'), fine);
  const picture = tex(new THREE.CanvasTexture(screen));
  picture.colorSpace = THREE.SRGBColorSpace;
  picture.anisotropy = 8;
  const shine = basic({ map: picture, color: '#000000', toneMapped: false });
  {
    const shell = new THREE.Group();
    lid.add(shell);
    put(block(LONG + 0.008, TALL + 0.012, 0.01, 0.003), black, 0, TALL / 2 + 0.008, 0, shell);
    put(axle(0.005, 0.3, 0.001, 18), pale, 0, 0, 0, shell);
    bakeGroup(shell);
    put(new THREE.PlaneGeometry(LONG - 0.008, TALL - 0.008), shine, 0, TALL / 2 + 0.008, 0.0056, lid);
  }

  // Patch panel, cable tidy and switch, twice over.
  const ports = (at, lit) => {
    const y = Y0 + (at + 0.5) * UNIT;
    const map = tex(
      canvasTexture(2048, 176, (g, w, h) => {
        g.fillStyle = lit ? '#1b1d20' : '#101113';
        g.fillRect(0, 0, w, h);
        for (let k = 0; k < 24; k++) {
          for (let r = 0; r < (lit ? 2 : 1); r++) {
            const x = 90 + k * 74 + Math.floor(k / 6) * 22;
            const top = lit ? 14 + r * 78 : 56;
            g.fillStyle = '#8c9196';
            g.fillRect(x - 3, top - 3, 64, 70);
            g.fillStyle = '#050505';
            g.beginPath();
            g.moveTo(x, top);
            g.lineTo(x + 58, top);
            g.lineTo(x + 58, top + 46);
            g.lineTo(x + 44, top + 46);
            g.lineTo(x + 44, top + 64);
            g.lineTo(x + 14, top + 64);
            g.lineTo(x + 14, top + 46);
            g.lineTo(x, top + 46);
            g.closePath();
            g.fill();
            g.fillStyle = '#c79a3a';
            for (let c = 0; c < 8; c++) g.fillRect(x + 8 + c * 5.6, top + 1, 2.6, 13);
            if (!lit) {
              g.fillStyle = '#d6d9dc';
              g.font = '600 22px sans-serif';
              g.textAlign = 'center';
              g.fillText(String(k + 1), x + 29, 38);
            }
          }
        }
      })
    );
    map.anisotropy = 16;
    put(new THREE.PlaneGeometry(0.44, 0.0378), std({ color: '#ffffff', map, metalness: 0.2, roughness: 0.5 }), 0, y, Z + (lit ? 0.0165 : 0.0046), root);
    const px = k => -0.22 + ((90 + k * 74 + Math.floor(k / 6) * 22 + 29) / 2048) * 0.44;
    return { y, px };
  };
  const cords = [std({ color: '#1f4f86', metalness: 0, roughness: 0.5 }), std({ color: '#c9ccd0', metalness: 0, roughness: 0.5 }), std({ color: '#26282b', metalness: 0, roughness: 0.55 })];
  const rubber = std({ color: '#d5d8db', metalness: 0, roughness: 0.35 });
  [30, 34].forEach((at, set) => {
    // Switch below, tidy with its rings in the middle, panel above.
    plateOf(at, 1);
    put(block(0.442, UNIT - 0.004, 0.02, 0.001), face, 0, Y0 + (at + 0.5) * UNIT, Z + 0.006);
    const low = ports(at, true);
    const bar = plateOf(at + 1, 1, paint, 0.02);
    [-0.17, -0.085, 0, 0.085, 0.17].forEach(x => {
      const ring = new THREE.Shape();
      ring.moveTo(-0.02, -0.018);
      [[0.02, -0.018], [0.02, 0.018], [-0.02, 0.018]].forEach(([a, b]) => ring.lineTo(a, b));
      ring.closePath();
      const cut = new THREE.Path();
      cut.moveTo(-0.017, -0.015);
      [[0.017, -0.015], [0.017, 0.015], [-0.017, 0.015]].forEach(([a, b]) => cut.lineTo(a, b));
      cut.closePath();
      ring.holes.push(cut);
      put(plate(ring, 0.005, 0.0008).rotateY(Math.PI / 2), black, x, bar, Z + 0.026);
    });
    plateOf(at + 2, 1, black, 0.04);
    const high = ports(at + 2, false);
    for (let k = 0; k < 24; k++) {
      if ((k * 5 + set * 3) % 7 === 0) continue;
      const row = k % 2;
      const a = [high.px(k), high.y - 0.004, Z + 0.012];
      const b = [low.px(k), low.y + (row ? 0.0095 : -0.0085), Z + 0.022];
      const material = cords[set ? (k > 17 ? 1 : 0) : k > 11 ? 2 : 1];
      const out = 0.03 + ((k * 13) % 5) * 0.004;
      put(tube([a, [a[0], a[1] - 0.002, Z + out], [a[0] + 0.002, (a[1] + b[1]) / 2, Z + out + 0.012], [b[0], b[1] + 0.002, Z + out + 0.006], b], 0.0026, 22, 7), material);
      put(block(0.0105, 0.009, 0.016, 0.0015, 1), rubber, ...a);
      put(block(0.0105, 0.009, 0.016, 0.0015, 1), rubber, ...b);
      led((k * 7 + set) % 9 === 3 ? 0 : (k * 7 + set) % 9, low.px(k) - 0.004, low.y + (row ? 0.0195 : 0.001), Z + 0.0175, 0.0028, 0.0014);
      led(1, low.px(k) + 0.004, low.y + (row ? 0.0195 : 0.001), Z + 0.0175, 0.0028, 0.0014);
    }
  });
  blank(33, 1);
  blank(37, 2);
  blank(39, 3);

  // --- The door: glass in a thin frame, a swing handle, hinges ------------------------------------------------------------
  // (It turns on its hinges, on the left.)
  const front = D / 2 + 0.012;
  const swing = new THREE.Group();
  swing.position.set(-W / 2 - 0.004, 0, front);
  root.add(swing);
  const leaf = new THREE.Group();
  leaf.position.set(-swing.position.x, 0, -front);
  swing.add(leaf);
  const door = new THREE.Group();
  leaf.add(door);
  [-1, 1].forEach(s => put(block(0.034, H - 0.1, 0.018, 0.003), paint, s * (W / 2 - 0.018), H / 2 + 0.025, front, door));
  [0.09, H - 0.042].forEach(y => put(block(W - 0.004, 0.034, 0.018, 0.003), paint, 0, y, front, door));
  put(block(0.018, 0.13, 0.012, 0.004), black, W / 2 - 0.018, 1.05, front + 0.012, door);
  put(block(0.01, 0.09, 0.012, 0.004), pale, W / 2 - 0.018, 1.04, front + 0.02, door);
  put(disc(0.005, 0.003, 0.0008, 20).rotateX(Math.PI / 2), pale, W / 2 - 0.018, 1.1, front + 0.017, door);
  [0.25, 1.05, 1.8].forEach(y => put(disc(0.006, 0.05, 0.001, 18), pale, -W / 2 - 0.004, y, front));
  const pane = put(new THREE.PlaneGeometry(W - 0.07, H - 0.15), std({ color: '#0c1116', metalness: 0, roughness: 0.12, transparent: true, opacity: 0.16, depthWrite: false }), 0, H / 2 + 0.025, front + 0.002, leaf);
  pane.renderOrder = 4;
  let dead = false;
  // A strip of light inside the frame, so what's in it can be seen.
  const strip = basic({ color: '#e8f3ff', toneMapped: false });
  [-1, 1].forEach(s => put(block(0.004, H - 0.24, 0.006, 0.001), strip, s * (W / 2 - 0.041), H / 2 + 0.02, front - 0.02, door));
  bakeGroup(door);

  groups.forEach((list, k) => {
    if (!list.length) return;
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 0.0008), lights[k], list.length);
    const m = new THREE.Matrix4();
    list.forEach(([x, y, z, w, h], i) => mesh.setMatrixAt(i, m.makeScale(w, h, 1).setPosition(x, y, z)));
    mesh.frustumCulled = false;
    root.add(mesh);
  });
  root.add(screwSet(kit, screws).heads);

  // --- What the console says ---------------------------------------------------------------------------------------------
  // The rack itself, unit by unit, down the left: each to be clicked. Beside it, the one chosen: how it is doing, what it
  // is for, and its place on the way from the visitor to the data and back.
  // [name, what it is, its part in the whole, drives across, drives down, rack units, how hard it works]
  const MACHINES = [
    ['portfolio', 'Esta sala', 'Entrega este escritório a quem o visita: a página, as texturas e a cidade lá fora, já comprimidas.', 4, 2, 2, 0.3],
    ['lusora-prod', 'A Lusora, em produção', 'Onde as pessoas usam a Lusora. Só chega aqui o que já passou nos testes.', 4, 2, 2, 0.5],
    ['linux-build', 'Compila, testa e publica', 'Cada alteração ao código é compilada e testada aqui. Se falhar, não sai.', 10, 1, 1, 0.62],
    ['docker', 'Os serviços, cada um na sua caixa', 'Duas máquinas iguais. Se uma parar, a outra fica com o trabalho.', 10, 1, 1, 0.45],
    ['rest-api', 'Os pedidos das aplicações', 'A única porta para os dados: vê quem pede, o que pode ver, e só depois responde.', 4, 2, 2, 0.48],
    ['mongodb', 'Dados em documentos', 'Conteúdos e registos que mudam de forma: textos, catálogos, eventos.', 24, 1, 2, 0.34],
    ['postgresql', 'Dados com relações entre si', 'Clientes, encomendas, faturas. O que não se pode perder nem repetir.', 24, 1, 2, 0.4],
    ['backup-01', 'Cópias de segurança', 'Guarda cópias noutro sítio e ensaia a reposição: uma cópia só conta depois de se ter conseguido repor.', 4, 3, 3, 0.18]
  ];
  // The way: [machine, x, y] of each stop (of the drawing's 1000 × 200) and the roads between them.
  const STOPS = { visitante: [80, 67], portfolio: [300, 22], 'lusora-prod': [300, 112], 'rest-api': [540, 67], postgresql: [770, 22], mongodb: [770, 112], 'backup-01': [935, 67] };
  const ROADS = [['visitante', 'portfolio'], ['visitante', 'lusora-prod'], ['portfolio', 'rest-api'], ['lusora-prod', 'rest-api'], ['rest-api', 'postgresql'], ['rest-api', 'mongodb'], ['postgresql', 'backup-01'], ['mongodb', 'backup-01']];
  // (The two that carry the others.)
  const UNDER = { 'docker': ['portfolio', 'lusora-prod', 'rest-api'], 'linux-build': ['portfolio', 'lusora-prod', 'rest-api'] };
  const [CW, CH] = [1680, 1120];
  const back = { id: 'voltar', back: true, left: CW - 332, top: CH - 118, high: 78, wide: 268 / CW };
  const RACKED = { x: 56, y: 64, w: 560, unit: 64, gap: 6 };
  let [chosen, written] = [0, 0];
  let high = RACKED.y + 18;
  const units = MACHINES.map(([name, , , , , n], k) => {
    const row = { id: name, pick: () => ((chosen = k), (written = -9)), left: RACKED.x + 18, top: high, high: n * RACKED.unit - RACKED.gap, wide: (RACKED.w - 36) / CW };
    high += n * RACKED.unit;
    return row;
  });
  const SANS = "'Space Grotesk', system-ui, sans-serif";
  const INK = { ground: '#0c1015', panel: '#141a21', steel: '#262d35', edge: '#3a444f', dark: '#0a0d11', text: '#f4f7f9', soft: '#a7b4bf', cyan: '#5cc8ff', green: '#4dff9a', amber: '#ffb84d' };
  const wave = (k, what, t) => 0.5 + 0.24 * Math.sin(t * (0.21 + what * 0.09) + k * 2.1 + what) + 0.16 * Math.sin(t * (0.83 + what * 0.31) + k * 1.3) + 0.1 * Math.sin(t * (2.7 + k * 0.13) + what * 4);
  const levels = (k, t) => {
    const busy = MACHINES[k][6];
    return [Math.min(0.97, busy * (0.55 + 0.9 * wave(k, 0, t))), 0.28 + busy * 0.55 + 0.05 * wave(k, 1, t * 0.4), Math.min(1, busy * (0.3 + 1.25 * wave(k, 2, t)))];
  };
  const write = time => {
    const g = screen.getContext('2d');
    const say = (text, x, y, size, colour, weight = 500, font = SANS, align = 'left') => {
      g.font = `${weight} ${size}px ${font}`;
      g.fillStyle = colour;
      g.textAlign = align;
      g.fillText(text, x, y);
      g.textAlign = 'left';
    };
    const box = (x, y, w, h, r, fill, edge, thick = 2) => {
      g.beginPath();
      g.roundRect(x, y, w, h, r);
      if (fill) (g.fillStyle = fill), g.fill();
      if (edge) (g.strokeStyle = edge), (g.lineWidth = thick), g.stroke();
    };
    g.fillStyle = INK.ground;
    g.fillRect(0, 0, CW, CH);
    // --- The rack
    const last = units[units.length - 1];
    box(RACKED.x, RACKED.y, RACKED.w, last.top + last.high + 18 - RACKED.y, 10, INK.dark, INK.edge, 3);
    units.forEach(({ left, top, high: h }, k) => {
      const [name, , , across, down] = MACHINES[k];
      const w = RACKED.w - 36;
      const on = k === chosen;
      box(left, top, w, h, 6, on ? '#17405a' : INK.steel, on ? INK.cyan : INK.edge, on ? 4 : 2);
      // Its drives, each with its light.
      const [dx, dw] = [left + 268, w - 284];
      const [cw, ch] = [dw / across, (h - 16) / down];
      for (let c = 0; c < across; c++)
        for (let r = 0; r < down; r++) {
          const [x, y] = [dx + c * cw + 2, top + 8 + r * ch + 2];
          box(x, y, cw - 4, ch - 4, 3, on ? '#0c2434' : INK.dark);
          const lit = Math.sin(time * (3.1 + ((c * 7 + r * 5 + k * 3) % 9) * 1.9) + c * 2.3 + r * 1.7) > 0.1 - MACHINES[k][6];
          g.fillStyle = lit ? ((c * 5 + r + k) % 11 === 0 ? INK.amber : INK.green) : '#1b3a2b';
          if (across > 12) g.fillRect(x + 2, y + ch - 14, cw - 8, 4);
          else g.fillRect(x + cw - 16, y + ch / 2 - 5, 6, 6);
        }
      say(name, left + 20, top + h / 2 + 11, 32, on ? '#ffffff' : '#d5dde3', 600, MONO);
    });
    // --- The one chosen
    const [name, what, part] = MACHINES[chosen];
    const X = RACKED.x + RACKED.w + 64;
    const wide = CW - X - 64;
    say(what, X, 122, Math.min(64, 64 * Math.min(1, 27 / what.length)), INK.text, 600);
    g.fillStyle = INK.green;
    g.beginPath();
    g.arc(X + 10, 168, 9, 0, 7);
    g.fill();
    say(`${name}, ligado`, X + 34, 180, 34, INK.soft, 400);
    const now = levels(chosen, time);
    const cw = (wide - 56) / 3;
    [['Processador', `${Math.round(now[0] * 100)}%`], ['Memória', `${Math.round(now[1] * 100)}%`], ['Rede', `${Math.round(now[2] * 620)} Mb/s`]].forEach(([head, value], i) => {
      const x = X + i * (cw + 28);
      const [y, h] = [232, 250];
      box(x, y, cw, h, 12, INK.panel);
      say(head, x + 22, y + 44, 29, INK.soft, 400);
      say(value, x + 22, y + 102, 50, INK.text, 600);
      // The last minute of it.
      g.save();
      g.beginPath();
      g.roundRect(x, y, cw, h, 12);
      g.clip();
      const colour = now[i] > 0.82 ? INK.amber : INK.cyan;
      g.beginPath();
      for (let s = 0; s <= 60; s++) g.lineTo(x + (cw * s) / 60, y + h - 10 - 112 * levels(chosen, time - (60 - s) * 0.5)[i]);
      g.strokeStyle = colour;
      g.lineWidth = 4;
      g.stroke();
      g.lineTo(x + cw, y + h);
      g.lineTo(x, y + h);
      g.globalAlpha = 0.15;
      g.fillStyle = colour;
      g.fill();
      g.restore();
    });
    g.font = `400 36px ${SANS}`;
    let [line, y] = ['', 552];
    t(part).split(' ').forEach(word => {
      if (g.measureText(`${line} ${word}`).width > wide) (say(line, X, y, 36, '#dbe3e9', 400), (y += 50), (line = word));
      else line = line ? `${line} ${word}` : word;
    });
    say(line, X, y, 36, '#dbe3e9', 400);
    // The way of a request, with what is on the road.
    const [mx, my, mw, mh] = [X, 690, wide, 250];
    const k = mw / 1000;
    const spot = id => [mx + STOPS[id][0] * k, my + 40 + STOPS[id][1] * 1.35];
    const part2 = UNDER[name] ?? [name];
    ROADS.forEach(([from, to], i) => {
      const [a, b] = [spot(from), spot(to)];
      const mine = part2.includes(from) || part2.includes(to);
      const bend = t => {
        const u = t * t * (3 - 2 * t);
        return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * u];
      };
      g.beginPath();
      for (let s = 0; s <= 24; s++) g.lineTo(...bend(s / 24));
      g.strokeStyle = mine ? INK.cyan : '#33404b';
      g.lineWidth = mine ? 4 : 3;
      g.stroke();
      [0, 0.5].forEach(o => {
        // (There, and back.)
        const t = (time * 0.42 + i * 0.31 + o) % 1;
        const [x, py] = bend(o ? 1 - t : t);
        g.fillStyle = o ? INK.green : '#ffffff';
        g.globalAlpha = mine ? 1 : 0.35;
        g.beginPath();
        g.arc(x, py, 6.5, 0, 7);
        g.fill();
        g.globalAlpha = 1;
      });
    });
    Object.keys(STOPS).forEach(id => {
      const [x, y2] = spot(id);
      const mine = part2.includes(id);
      g.font = `600 25px ${MONO}`;
      const w = g.measureText(id).width + 30;
      box(x - w / 2, y2 - 25, w, 50, 9, mine ? '#17405a' : INK.panel, mine ? INK.cyan : INK.edge, mine ? 3 : 2);
      say(id, x, y2 + 9, 25, mine ? '#ffffff' : INK.soft, 600, MONO, 'center');
    });
    say('Valores de demonstração', X, back.top + 50, 27, '#7f8c97', 400);
    box(back.left, back.top, back.wide * CW, back.high, 12, INK.panel, INK.edge);
    say('Voltar à sala', back.left + (back.wide * CW) / 2, back.top + 51, 34, INK.text, 600, SANS, 'center');
    picture.needsUpdate = true;
  };
  // Where the screen stands once it is out: what the visitor leans in to.
  // (Out in front of the cables that hang from the units above.)
  const PULL = 0.41;
  const stand = new THREE.Group();
  stand.position.set(0, drawer.position.y + lid.position.y + TALL / 2 + 0.008, lid.position.z + PULL + 0.006);
  root.add(stand);
  const list = buildRows(kit, stand, [...units, back], { WIDE: LONG - 0.008, HIGH: TALL - 0.008, W: CW, H: CH, face: 0.002, light: '#1b3a4a' });
  write(0);
  const aim = put(new THREE.BoxGeometry(W, H, D), mats.black, 0, H / 2, 0, root);
  aim.visible = false;
  let [open, out, was] = [false, 0, 0];
  const between = (a, b) => {
    const t = Math.min(1, Math.max(0, (out - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };

  let drawn = -9;
  const colours = TINT.map(c => new THREE.Color(c));
  return {
    root,
    still,
    aim,
    pane,
    // Its lights gone out for good, or back.
    kill: on => (dead = on),
    console: {
      root: stand,
      rows: list.rows,
      whole: list.whole,
      hover: list.hover,
      face: 0,
      size: [LONG, TALL],
      open(on) {
        if (!on) list.hover(-1);
        open = on;
      }
    },
    update(time) {
      const dt = Math.min(0.1, Math.max(0, time - was));
      was = time;
      if (open || out > 0) {
        out = Math.min(1, Math.max(0, out + (open ? dt / 1.7 : -dt / 1.4)));
        // The door, then the drawer, then the screen stands up and comes on.
        swing.rotation.y = -1.95 * between(0, 0.5);
        drawer.position.z = PULL * between(0.3, 0.72);
        lid.rotation.x = (Math.PI / 2) * (1 - between(0.62, 0.95));
        const on = between(0.86, 1);
        shine.color.setScalar(on);
        list.update(dt, on);
        if (Math.abs(time - written) > 1 / 24) (write(time), (written = time));
      }
      lights.forEach((l, i) => {
        // Steady, slow, or busy: as traffic would have it.
        const on = i < 2 || (i < 5 ? Math.sin(time * (2.1 + i) + i * 2) > -0.6 : Math.sin(time * (17 + i * 5.3)) * Math.sin(time * (3.1 + i * 1.7) + i) > -0.12);
        l.color.copy(colours[i]).multiplyScalar(dead ? (i === 4 && Math.sin(time * 31) * Math.sin(time * 7.3) > 0.5 ? 0.8 : 0.01) : on ? 1 : 0.07);
      });
      if (time - drawn < 1) return;
      drawn = time;
      const g = readout.getContext('2d');
      g.fillStyle = '#0a2a4a';
      g.fillRect(0, 0, 384, 160);
      g.fillStyle = '#dff1ff';
      g.font = `600 34px ${MONO}`;
      g.fillText('ONLINE', 20, 48);
      g.fillText(`${230 + Math.round(Math.sin(time * 0.7))} V`, 236, 48);
      g.font = `500 26px ${MONO}`;
      g.fillText('CARGA', 20, 96);
      g.strokeStyle = '#dff1ff';
      g.lineWidth = 3;
      g.strokeRect(120, 74, 244, 26);
      g.fillRect(124, 78, 236 * (0.44 + 0.04 * Math.sin(time * 0.4)), 18);
      g.fillText('BATERIA 100%', 20, 140);
      readoutMap.needsUpdate = true;
    }
  };
}
