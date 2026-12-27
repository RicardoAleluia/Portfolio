import * as THREE from 'three';
import { axle, bakeGroup, block, disc, ringOf, tube } from './kit';

// The drawers under the shelves and under the TV: each a real box on runners, lined in felt, that slides
// out, with the tools of the trade in it. Metres; fronts face +z, x from the drawer's middle.
const TRAVEL = 0.3;

/**
 * fronts: [{ id, x, y, z (of the front's middle), width, height, depth (back from the front), holds }]
 * in `parent`. Returns { list: [{ id, aim, open }], toggle(id), update(dt) }.
 */
export function buildDrawers(kit, parent, fronts) {
  const { mats, std } = kit;
  const felt = std({ color: '#1b1d21', metalness: 0, roughness: 1 });
  const foam = std({ color: '#2a2c30', metalness: 0, roughness: 1 });
  const board = std({ color: '#0e3a2c', metalness: 0.15, roughness: 0.55 });
  const paper = std({ color: '#d9d6cd', metalness: 0, roughness: 0.9 });
  const blue = std({ color: '#1f4f86', metalness: 0, roughness: 0.6 });
  const put = (g, geometry, material, x = 0, y = 0, z = 0, turn = 0) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    m.rotation.y = turn;
    g.add(m);
    return m;
  };
  // Lying flat, y up from the felt; w × d is the room there is.
  const phone = (g, x, z, turn, w = 0.075, l = 0.155) => {
    put(g, block(w, 0.008, l, 0.004), mats.alu, x, 0.004, z, turn);
    put(g, block(w - 0.004, 0.0012, l - 0.004, 0.0005), mats.blackGlass, x, 0.0084, z, turn);
  };
  const coil = (g, material, x, z, R = 0.05, r = 0.003) => {
    const points = [];
    for (let i = 0; i <= 64; i++) {
      const a = (i / 64) * Math.PI * 2 * 4;
      const k = R * (1 + 0.05 * Math.sin(i * 1.7));
      points.push([x + Math.cos(a) * k, r + (i / 64) * r * 5 + 0.002, z + Math.sin(a) * k * 0.82]);
    }
    points.push([x + R * 1.35, r, z + R * 0.7]);
    put(g, tube(points, r, 180, 8), material);
    put(g, block(0.018, 0.009, 0.026, 0.002), mats.black, x + R * 1.35, 0.005, z + R * 0.78, 0.3);
    put(g, block(0.012, 0.005, 0.012, 0.001), mats.alu, x + R * 1.38, 0.005, z + R * 0.78 + 0.018, 0.3);
    [-1, 1].forEach(s => put(g, ringOf(r * 5, r * 4, 0.008, 0.001, 18).rotateX(Math.PI / 2), mats.rubber, x + s * R, r * 3, z));
  };
  const stick = (g, x, z, turn, material) => {
    put(g, block(0.018, 0.008, 0.045, 0.002), material, x, 0.005, z, turn);
    put(g, block(0.012, 0.0045, 0.014, 0.0006), mats.alu, x + Math.sin(turn) * 0.028, 0.005, z + Math.cos(turn) * 0.028, turn);
  };
  const HOLDS = {
    // Interfaces: the phones and the tablet that pages are tried on.
    ecras(g, w) {
      put(g, block(w * 0.94, 0.012, 0.3, 0.004), foam, 0, 0.006, 0);
      const s = new THREE.Group();
      s.position.y = 0.0125;
      g.add(s);
      put(s, block(0.18, 0.0065, 0.25, 0.003), mats.alu, -w * 0.3, 0.0033, 0);
      put(s, block(0.174, 0.0012, 0.244, 0.0005), mats.blackGlass, -w * 0.3, 0.007, 0);
      phone(s, -0.03, 0.02, 0);
      phone(s, 0.075, 0.02, 0, 0.07, 0.145);
      phone(s, 0.17, 0.02, 0, 0.079, 0.165);
      put(s, axle(0.0045, 0.16, 0.001, 18), mats.ceramic, w * 0.36, 0.0046, 0.03, Math.PI / 2 - 0.05);
    },
    // Interfaces: sketchbook, pens, a fan of colour cards.
    esbocos(g, w) {
      put(g, block(0.15, 0.016, 0.21, 0.004), mats.leather, -w * 0.3, 0.008, 0, 0.06);
      put(g, block(0.146, 0.012, 0.206, 0.001), paper, -w * 0.3 + 0.004, 0.008, 0.001, 0.06);
      ['#1f6f8b', '#2f9e8f', '#e2b04a', '#d9722e', '#b23a48', '#5b3a72', '#26364d'].forEach((color, i) => {
        const card = block(0.045, 0.0012, 0.17, 0.0005).translate(0, 0, -0.065);
        put(g, card, std({ color, metalness: 0, roughness: 0.6 }), 0.05, 0.002 + i * 0.0014, 0.09, -0.75 + i * 0.25);
      });
      put(g, disc(0.006, 0.004, 0.001, 20), mats.alu, 0.05, 0.011, 0.09);
      [mats.black, mats.alu, blue, mats.black].forEach((m, i) => (put(g, axle(0.0048, 0.14, 0.0015, 18), m, w * 0.33 + i * 0.016, 0.005, 0, Math.PI / 2), put(g, axle(0.0049, 0.012, 0.001, 18), mats.gold, w * 0.33 + i * 0.016, 0.005, 0.03, Math.PI / 2)));
    },
    // Backend: spare drives in foam.
    discos(g, w) {
      put(g, block(w * 0.94, 0.02, 0.3, 0.004), foam, 0, 0.01, 0);
      for (let i = 0; i < 5; i++) {
        const x = (i - 2) * w * 0.182;
        put(g, block(0.102, 0.026, 0.147, 0.003), i % 2 ? mats.black : mats.alu, x, 0.024, 0);
        put(g, block(0.09, 0.0008, 0.1, 0.0003), paper, x, 0.0375, 0.012);
        put(g, block(0.09, 0.0009, 0.02, 0.0003), i % 2 ? blue : mats.crimson, x, 0.0377, 0.052);
        for (let k = 0; k < 9; k++) put(g, block(0.004, 0.0009, 0.018, 0.0002), mats.black, x - 0.032 + k * 0.006 + (k % 3) * 0.001, 0.0378, 0.0);
      }
    },
    // Backend: network cables, coiled.
    cabos(g, w) {
      coil(g, mats.wireBlue, -w * 0.32, 0);
      coil(g, mats.wireYellow, -w * 0.02, 0.01, 0.055);
      coil(g, mats.black, w * 0.28, -0.01, 0.052, 0.0034);
    },
    // Systems: precision screwdrivers and tweezers for opening machines.
    ferramentas(g, w) {
      put(g, block(w * 0.94, 0.012, 0.3, 0.004), foam, 0, 0.006, 0);
      for (let i = 0; i < 8; i++) {
        const x = -w * 0.38 + i * 0.045;
        put(g, axle(0.0065, 0.085, 0.002, 12), i % 3 ? mats.black : mats.amber, x, 0.018, 0.05, Math.PI / 2);
        put(g, axle(0.0066, 0.016, 0.001, 18), mats.alu, x, 0.018, -0.002, Math.PI / 2);
        put(g, axle(0.002, 0.09, 0.0005, 12), mats.chrome, x, 0.018, -0.05, Math.PI / 2);
      }
      [-1, 1].forEach(s => put(g, block(0.006, 0.002, 0.13, 0.0008), mats.steel, w * 0.25 + s * 0.006, 0.016, 0, s * 0.05));
      put(g, block(0.09, 0.03, 0.06, 0.006), mats.dark, w * 0.38, 0.026, 0.05);
      for (let i = 0; i < 12; i++) put(g, disc(0.003, 0.008, 0.0006, 6), mats.alu, w * 0.38 - 0.032 + (i % 6) * 0.013, 0.041, 0.04 + Math.floor(i / 6) * 0.02);
    },
    // Systems: memory, a small computer, sticks to start one from.
    memoria(g, w) {
      for (let i = 0; i < 4; i++) {
        const z = -0.09 + i * 0.045;
        put(g, block(0.133, 0.0025, 0.03, 0.0006), board, -w * 0.28, 0.003, z);
        for (let k = 0; k < 8; k++) put(g, block(0.0115, 0.002, 0.014, 0.0004), mats.black, -w * 0.28 - 0.053 + k * 0.0151, 0.005, z - 0.003);
        put(g, block(0.126, 0.0027, 0.003, 0.0003), mats.gold, -w * 0.28, 0.003, z + 0.0135);
      }
      put(g, block(0.085, 0.003, 0.056, 0.001), board, 0.04, 0.006, -0.03, 0.12);
      [[-0.02, 0.0, 0.016, 0.004], [0.008, 0.012, 0.012, 0.003]].forEach(([x, z, s, h]) => put(g, block(s, h, s, 0.0006), mats.alu, 0.04 + x, 0.009, -0.03 + z, 0.12));
      [-0.018, 0.0, 0.018].forEach(z => put(g, block(0.018, 0.014, 0.014, 0.001), mats.alu, 0.078, 0.014, -0.034 + z, 0.12));
      [[0.02, 0.07, 0.3, mats.crimson], [0.06, 0.075, -0.2, mats.black], [0.1, 0.066, 0.1, mats.alu]].forEach(a => stick(g, ...a));
      coil(g, mats.ceramic, w * 0.36, 0, 0.042, 0.0024);
    },
    // Under the TV: a pad to play with.
    jogo(g) {
      const c = new THREE.Group();
      c.rotation.y = 0.15;
      g.add(c);
      put(c, block(0.1, 0.034, 0.07, 0.015, 4), mats.black, 0, 0.022, -0.012);
      [-1, 1].forEach(s => {
        put(c, block(0.046, 0.036, 0.1, 0.017, 4), mats.black, s * 0.055, 0.022, 0.012, s * 0.28);
        put(c, disc(0.011, 0.01, 0.002, 24), mats.rubber, s * 0.026, 0.04, 0.014);
        put(c, ringOf(0.0125, 0.0105, 0.004, 0.0008, 24), mats.dark, s * 0.026, 0.039, 0.014);
        put(c, block(0.036, 0.012, 0.014, 0.005), mats.dark, s * 0.05, 0.028, -0.048);
      });
      [[0, 1], [0, -1], [1, 0], [-1, 0]].forEach(([a, b], i) => put(c, disc(0.0044, 0.004, 0.001, 18), [mats.cyan, mats.alu, mats.orange, mats.alu][i], 0.052 + a * 0.011, 0.039, -0.016 + b * 0.011));
      put(c, block(0.026, 0.004, 0.0085, 0.001), mats.dark, -0.052, 0.04, -0.016);
      put(c, block(0.0085, 0.004, 0.026, 0.001), mats.dark, -0.052, 0.04, -0.016);
    },
    // Headphones, folded flat.
    som(g) {
      const arc = Array.from({ length: 17 }, (_, i) => [Math.cos((i / 16) * Math.PI) * 0.082, 0.02, -0.02 - Math.sin((i / 16) * Math.PI) * 0.085]);
      put(g, tube(arc, 0.007, 60, 12), mats.leather);
      [-1, 1].forEach(s => {
        put(g, disc(0.04, 0.02, 0.006, 40), mats.black, s * 0.078, 0.002, 0.03);
        put(g, ringOf(0.039, 0.02, 0.014, 0.006, 40), mats.leather, s * 0.078, 0.021, 0.03);
        put(g, disc(0.021, 0.004, 0.001, 30), mats.weave, s * 0.078, 0.021, 0.03);
      });
    },
    // Leads for the screen.
    ligacoes(g) {
      coil(g, mats.black, -0.12, 0, 0.055, 0.0036);
      coil(g, mats.braid, 0.08, 0.01, 0.05, 0.0028);
    },
    // Notebooks.
    cadernos(g) {
      [[mats.leather, 0], [blue, 1], [mats.dark, 2]].forEach(([m, i]) => {
        put(g, block(0.15, 0.014, 0.21, 0.003), m, -0.06 + i * 0.006, 0.007 + i * 0.0145, 0, -0.05 + i * 0.05);
        put(g, block(0.147, 0.01, 0.2065, 0.001), paper, -0.058 + i * 0.006, 0.007 + i * 0.0145, 0.0005, -0.05 + i * 0.05);
      });
      put(g, axle(0.005, 0.14, 0.0015, 18), mats.alu, 0.09, 0.006, 0.01, Math.PI / 2 - 0.2);
    }
  };

  const list = fronts.map(({ id, x, y, z, width, height, depth, holds }) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    const body = new THREE.Group();
    g.add(body);
    put(body, block(width, height, 0.022, 0.003), mats.walnut);
    put(body, block(Math.min(0.3, width * 0.4), 0.016, 0.018, 0.004), mats.alu, 0, height / 2 - 0.035, 0.015);
    put(body, block(Math.min(0.3, width * 0.4), 0.004, 0.02, 0.001), mats.black, 0, height / 2 - 0.045, 0.012);
    // The box behind the front: sides, back, floor under felt, runners.
    const [w, h, d] = [width - 0.04, height - 0.08, depth - 0.03];
    const low = -height / 2 + 0.02;
    [-1, 1].forEach(s => (put(body, block(0.012, h, d, 0.002), mats.walnut, s * (w / 2 - 0.006), low + h / 2, -d / 2 - 0.011), put(body, block(0.008, 0.03, d, 0.002), mats.alu, s * (w / 2 + 0.005), low + h * 0.4, -d / 2 - 0.011)));
    put(body, block(w - 0.024, h, 0.012, 0.002), mats.walnut, 0, low + h / 2, -d - 0.005);
    put(body, block(w - 0.02, 0.008, d, 0.001), mats.walnut, 0, low + 0.004, -d / 2 - 0.011);
    put(body, block(w - 0.026, 0.004, d - 0.014, 0.001), felt, 0, low + 0.01, -d / 2 - 0.011);
    // (Towards the front, where it shows when open.)
    const inside = new THREE.Group();
    inside.position.set(0, low + 0.012, -0.17);
    body.add(inside);
    HOLDS[holds](inside, w);
    bakeGroup(body);
    const aim = put(g, new THREE.BoxGeometry(width, height, 0.05), mats.black, 0, 0, 0.012);
    aim.visible = false;
    const top = put(aim, new THREE.BoxGeometry(width - 0.03, height * 0.7, TRAVEL), mats.black, 0, -height * 0.12, -TRAVEL / 2);
    top.visible = false;
    return { id, aim, group: g, z, open: 0, at: 0 };
  });
  return {
    list,
    toggle(id) {
      const drawer = list.find(d => d.id === id);
      if (!drawer) return false;
      drawer.open = drawer.open ? 0 : 1;
      return true;
    },
    update(dt) {
      list.forEach(d => {
        if (d.at === d.open) return;
        d.at += (d.open - d.at) * (1 - Math.exp(-dt * 7));
        if (Math.abs(d.open - d.at) < 0.002) d.at = d.open;
        d.group.position.z = d.z + TRAVEL * d.at;
      });
    }
  };
}
