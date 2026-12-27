import * as THREE from 'three';
import { block, canvasTexture, disc, glowParams, ringOf, ringOfScrews, screwSet, tube, turned } from './kit';
import { t } from '../i18n';

// The lab's energy core, in metres: a floor-to-ceiling column in which magnet rings hold a braid of
// plasma. Clicked, it discharges: the plasma strikes one ring after another from the foot up. Each stays lit, and under it a
// step of how Ricardo works is written on a sheet of clear glass round the front of the column; clicked again, it settles. Origin on the floor; `ceiling`: the room's height.
const STEPS = [
  ['Ouvir', 'Perceber o problema antes de escrever código.'],
  ['Desenhar', 'Esboços e protótipos para experimentar cedo.'],
  ['Construir', 'Interface, servidor e dados, peça por peça.'],
  ['Testar', 'Falhas, desempenho e segurança, antes de publicar.'],
  ['Publicar', 'Servidores, domínio e cópias de segurança.'],
  ['Acompanhar', 'Corrigir, medir e melhorar depois da entrega.']
];
const FIRST = 0.25; // (seconds from the click to the first ring; then from each to the next)
const EACH = 0.3;
// Whether it was left on: it stays so if the room is built again.
let left = false;

export function buildReactor(kit, ceiling = 2.8) {
  const { mats, basic, tex } = kit;
  const root = new THREE.Group();
  const still = new THREE.Group();
  root.add(still);
  const put = (geometry, material, x = 0, y = 0, z = 0, parent = still) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  const LOW = 0.62;
  const HIGH = 2.2;
  put(turned([[0, 0], [0.46, 0], [0.47, 0.01], [0.47, 0.06], [0.43, 0.09], [0.4, 0.12], [0.4, 0.4], [0.43, 0.44], [0.43, 0.52], [0.39, 0.58], [0.3, LOW], [0, LOW]], 80), mats.shell);
  put(turned([[0, ceiling], [0, HIGH], [0.3, HIGH], [0.39, HIGH + 0.05], [0.43, HIGH + 0.11], [0.43, HIGH + 0.2], [0.4, HIGH + 0.24], [0.4, ceiling]], 80), mats.shell);
  // Its skirting where it meets the ceiling, as at the foot: a stepped collar, a line of light under it.
  put(turned([[0.39, ceiling - 0.13], [0.4, ceiling - 0.13], [0.43, ceiling - 0.1], [0.44, ceiling - 0.085], [0.47, ceiling - 0.07], [0.47, ceiling - 0.012], [0.462, ceiling - 0.002], [0.39, ceiling - 0.002]], 80), mats.shell);
  put(ringOf(0.474, 0.46, 0.008, 0.001, 80), mats.cyan, 0, ceiling - 0.045, 0);
  put(ringOf(0.434, 0.42, 0.012, 0.001, 80), mats.cyan, 0, 0.474, 0);
  put(ringOf(0.434, 0.42, 0.012, 0.001, 80), mats.cyan, 0, HIGH + 0.15, 0);
  for (let k = 0; k < 8; k++) {
    const a = ((k + 0.5) / 8) * Math.PI * 2;
    const rib = put(block(0.05, 0.3, 0.09, 0.008), k % 2 ? mats.dark : mats.titan, Math.cos(a) * 0.41, 0.26, Math.sin(a) * 0.41);
    rib.rotation.y = -a + Math.PI / 2;
    // Guide rods up the outside of the glass.
    if (k % 2) put(disc(0.0065, HIGH - LOW, 0.001, 18), mats.black, Math.cos(a) * 0.345, LOW, Math.sin(a) * 0.345);
    if (k % 2) [LOW, HIGH - 0.05].forEach(y => put(disc(0.022, 0.05, 0.004, 20), mats.gold, Math.cos(a) * 0.345, y, Math.sin(a) * 0.345));
  }
  // Magnet rings, wound in copper.
  for (let k = 0; k < 6; k++) {
    const y = LOW + 0.16 + k * 0.245;
    put(ringOf(0.262, 0.2, 0.05, 0.008, 72), k % 2 ? mats.dark : mats.shell, 0, y, 0);
    put(ringOf(0.27, 0.255, 0.022, 0.003, 72), mats.copper, 0, y + 0.014, 0);
    put(ringOf(0.203, 0.197, 0.012, 0.001, 64), mats.white, 0, y + 0.019, 0);
    for (let j = 0; j < 4; j++) {
      const a = (j / 4) * Math.PI * 2 + 0.6;
      put(block(0.075, 0.02, 0.03, 0.004), mats.titan, Math.cos(a) * 0.3, y + 0.025, Math.sin(a) * 0.3).rotation.y = -a;
    }
  }
  const screws = screwSet(kit, [...ringOfScrews(16, 0.36, [0, 0.596, 0], 'y', 0.008), ...ringOfScrews(12, 0.45, [0, 0.077, 0], 'y', 0.009)]);
  root.add(screws.heads);

  // The plasma: three strands braided round each other, in a haze.
  const strands = [0, 1, 2].map(k => {
    const points = Array.from({ length: 34 }, (_, i) => {
      const t = i / 33;
      const r = 0.075 * Math.sin(t * Math.PI) ** 0.6;
      const a = t * 11 + (k * Math.PI * 2) / 3;
      return [Math.cos(a) * r, LOW + t * (HIGH - LOW), Math.sin(a) * r];
    });
    const material = basic({ ...glowParams, color: '#000000' });
    const mesh = put(tube(points, 0.009, 160, 8), material, 0, 0, 0, root);
    return { mesh, material };
  });
  const hazes = [[0.03, 0.5], [0.07, 0.16], [0.115, 0.085], [0.165, 0.05]].map(([r, k]) => {
    const material = basic({ ...glowParams, color: '#000000' });
    const mesh = put(new THREE.CylinderGeometry(r, r, HIGH - LOW, 40, 1, true).translate(0, (HIGH + LOW) / 2, 0), material, 0, 0, 0, root);
    return { mesh, material, k };
  });
  const sparks = [];
  for (let k = 0; k < 3; k++) sparks.push(put(new THREE.TorusGeometry(0.13, 0.0035, 8, 56).rotateX(Math.PI / 2), basic({ ...glowParams, color: '#000000' }), 0, LOW, 0, root));
  const glass = put(new THREE.CylinderGeometry(0.325, 0.325, HIGH - LOW, 72, 1, true), mats.glass, 0, (HIGH + LOW) / 2, 0, root);
  glass.renderOrder = 4;
  glass.userData.tube = true;
  // --- The discharge: arcs from the plasma to each ring, which stays lit, and the step it stands for ---
  const PITCH = 0.245;
  const ringAt = k => LOW + 0.172 + k * PITCH; // (the first step on the lowest ring)
  const bands = STEPS.map((_, k) =>
    [[0.2745, 0.2705, 0.034, 1], [0.2, 0.1965, 0.034, 0.8], [0.262, 0.2, 0.004, 0.32]].map(([out, inside, tall, much]) => {
      const band = put(ringOf(out, inside, tall, 0.0008, 72), basic({ ...glowParams, color: '#000000' }), 0, ringAt(k) - (tall > 0.01 ? 0.004 : -0.03), 0, root);
      return { band, much };
    })
  );
  const [ARCS, PIECES] = [5, 9];
  const arcs = new THREE.BufferGeometry();
  arcs.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ARCS * PIECES * 36), 3).setUsage(THREE.DynamicDrawUsage));
  const arcLight = basic({ ...glowParams, color: '#000000', side: THREE.DoubleSide });
  const arcMesh = put(arcs, arcLight, 0, 0, 0, root);
  arcMesh.frustumCulled = false;
  arcMesh.visible = false;
  const [a, b, side, up] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  // (A new path each time it strikes: thin crossed ribbons, so that it shows from everywhere.)
  const strike = y => {
    const at = arcs.attributes.position;
    let n = 0;
    const push = v => at.setXYZ(n++, v.x, v.y, v.z);
    for (let k = 0; k < ARCS; k++) {
      const way = Math.random() * Math.PI * 2;
      const from = y + (Math.random() - 0.5) * 0.3;
      a.set(0, from, 0);
      for (let i = 1; i <= PIECES; i++) {
        const t = i / PIECES;
        const loose = i < PIECES ? 0.03 : 0;
        const r = 0.2 * t;
        b.set(Math.cos(way) * r + (Math.random() - 0.5) * loose, from + (y - from) * t + (Math.random() - 0.5) * loose, Math.sin(way) * r + (Math.random() - 0.5) * loose);
        const wide = 0.0022 * (1.3 - t);
        [side.set(0, wide, 0), up.set(-Math.sin(way) * wide, 0, Math.cos(way) * wide)].forEach(o => {
          const [p, q, r2, s] = [a.clone().sub(o), a.clone().add(o), b.clone().add(o), b.clone().sub(o)];
          [p, q, r2, p, r2, s].forEach(push);
        });
        a.copy(b);
      }
    }
    at.needsUpdate = true;
  };
  // The glass: a curved sheet standing between the two collars, outside the guide rods, that turns to face the visitor.
  // On it one line runs down the steps, a bead of light for each.
  const [R, HALF] = [0.374, 1.02]; // (its radius; how far round it goes, each way, in radians)
  const [WIDE, HALF_TEXT] = [1500, 0.8];
  const HIGH_TEXT = Math.round((WIDE * PITCH) / (2 * HALF_TEXT * R));
  const fan = new THREE.Group();
  root.add(fan);
  const sheet = (radius, half, tall) => {
    const g = new THREE.CylinderGeometry(radius, radius, tall, 48, 1, true, -half, half * 2);
    return g;
  };
  const smoke = put(sheet(R, HALF, HIGH - LOW - 0.012), basic({ color: '#0a2634', transparent: true, opacity: 0, depthWrite: false }), 0, (HIGH + LOW) / 2, 0, fan);
  smoke.renderOrder = 6;
  const rims = [-1, 1].map(s => {
    const rim = put(new THREE.CylinderGeometry(0.0022, 0.0022, HIGH - LOW - 0.012, 8).translate(Math.sin(s * HALF) * R, (HIGH + LOW) / 2, Math.cos(HALF) * R), basic({ ...glowParams, color: '#000000' }), 0, 0, 0, fan);
    rim.renderOrder = 7;
    return rim.material;
  });
  const LINE = 74; // (px from the picture's left edge to the line)
  const MIDDLE = Math.round(HIGH_TEXT * 0.4);
  const paint = (g, w, h, k) => {
    const [title, text] = STEPS[k];
    g.clearRect(0, 0, w, h);
    // The line, up from the bead before and on to the one after.
    g.fillStyle = 'rgba(127, 227, 255, 0.55)';
    const [upper, lower] = [k === STEPS.length - 1 ? MIDDLE : 0, k ? h : MIDDLE];
    g.fillRect(LINE - 2, upper, 4, lower - upper);
    const halo = g.createRadialGradient(LINE, MIDDLE, 0, LINE, MIDDLE, 62);
    halo.addColorStop(0, 'rgba(127, 227, 255, 0.75)');
    halo.addColorStop(1, 'rgba(127, 227, 255, 0)');
    g.fillStyle = halo;
    g.fillRect(LINE - 62, MIDDLE - 62, 124, 124);
    // (Letters in the glass itself: white, with a soft shade round them so that they read against the plasma.)
    g.shadowColor = 'rgba(1, 14, 22, 0.95)';
    g.shadowBlur = 34;
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(LINE, MIDDLE, 17, 0, Math.PI * 2);
    g.fill();
    g.font = "600 134px 'Space Grotesk', system-ui, sans-serif";
    [0, 1, 2].forEach(() => g.fillText(title, 176, MIDDLE + 45));
    g.fillStyle = '#eef8fd';
    g.font = "500 60px 'Space Grotesk', system-ui, sans-serif";
    const write = (line, at) => [0, 1, 2].forEach(() => g.fillText(line, 182, at));
    let [row, y] = ['', MIDDLE + 130];
    t(text).split(' ').forEach(word => {
      if (g.measureText(`${row} ${word}`).width > w - 200) (write(row, y), (y += 66), (row = word));
      else row = row ? `${row} ${word}` : word;
    });
    write(row, y);
    g.shadowColor = 'transparent';
    g.shadowBlur = 0;
  };
  const signs = STEPS.map((_, k) => {
    const map = tex(canvasTexture(WIDE, HIGH_TEXT, (g, w, h) => paint(g, w, h, k)));
    map.anisotropy = 8;
    document.fonts?.ready.then(() => (paint(map.image.getContext('2d'), WIDE, HIGH_TEXT, k), (map.needsUpdate = true)));
    const words = put(sheet(R + 0.002, HALF_TEXT, PITCH), basic({ map, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }), 0, ringAt(k) - 0.1, 0, fan);
    words.renderOrder = 8;
    return words;
  });
  const aim = put(new THREE.BoxGeometry(0.9, ceiling - 0.02, 0.9), mats.black, 0, ceiling / 2, 0, root);
  aim.visible = false;
  const state = { on: left, much: STEPS.map(() => (left ? 1 : 0)), since: 0, clock: 0, struck: left ? STEPS.length : 0, flash: 0, dark: 0 };
  const seen = new THREE.Vector3();
  const CYAN = new THREE.Color('#7fe3ff');
  const HOT = new THREE.Color('#bdf3ff');
  const COOL = new THREE.Color('#38bdf8');
  return {
    root,
    still,
    aim,
    glass,
    height: (LOW + HIGH) / 2,
    get open() {
      return state.on;
    },
    // How much brighter than usual it burns now (0…1).
    get on() {
      return state.on;
    },
    get flash() {
      return state.flash;
    },
    toggle() {
      state.on = left = !state.on;
      state.since = 0;
      // (It starts from the foot, whatever was still lit.)
      state.struck = state.on ? state.much.filter(m => m > 0.5).length : STEPS.length;
    },
    // level: 0 shut down .. 1 running; eye: the visitor's (world).
    update(time, level, dt = 0, eye = null) {
      state.since += dt;
      state.flash = Math.max(0, state.flash - dt * 2.4);
      if (state.on && state.struck < STEPS.length && state.since > FIRST + state.struck * EACH) {
        state.struck += 1;
        state.flash = 1;
        state.clock = 0;
      }
      const lit = state.on ? state.struck : 0;
      const going = state.much.some(m => m > 0);
      STEPS.forEach((_, k) => {
        // (Down from the top, one after the other.)
        const want = state.on ? k < lit : state.since < (STEPS.length - 1 - k) * 0.07;
        state.much[k] = Math.min(1, Math.max(0, state.much[k] + (want && (state.on || state.much[k] > 0) ? dt / 0.4 : -dt / 0.25)));
      });
      state.dark = Math.min(1, Math.max(0, state.dark + (state.on || going ? dt / 0.5 : -dt / 0.4)));
      fan.visible = state.dark > 0;
      if (!fan.visible) bands.flat().forEach(({ band }) => (band.visible = false));
      const newest = state.on ? state.struck - 1 : -1;
      arcMesh.visible = state.flash > 0.02 && newest >= 0;
      if (arcMesh.visible) {
        state.clock -= dt;
        if (state.clock <= 0) (strike(ringAt(newest)), (state.clock = 0.045));
        arcLight.color.copy(HOT).multiplyScalar(state.flash * (0.6 + 0.4 * Math.random()));
      }
      if (fan.visible) {
        const dark = state.dark * state.dark * (3 - 2 * state.dark);
        if (eye) {
          root.worldToLocal(seen.copy(eye));
          const off = Math.atan2(seen.x, seen.z) - fan.rotation.y;
          const turn = Math.atan2(Math.sin(off), Math.cos(off));
          fan.rotation.y += state.dark < 0.1 ? turn : turn * Math.min(1, dt * 6);
        }
        smoke.material.opacity = 0.34 * dark;
        rims.forEach(m => m.color.copy(CYAN).multiplyScalar(0.55 * dark));
        signs.forEach((words, k) => {
          const m = state.much[k];
          words.visible = m > 0;
          const come = m * m * (3 - 2 * m);
          words.material.opacity = come;
          bands[k].forEach(({ band, much }) => {
            band.visible = m > 0;
            band.material.color.copy(CYAN).multiplyScalar(come * much * (0.95 + (k === newest ? 1.1 * state.flash : 0) + 0.07 * Math.sin(time * 5 + k)));
          });
        });
      }
      // (Calmer behind the words, but for each strike.)
      level *= 1 - 0.66 * state.dark + 0.7 * state.flash;
      strands.forEach(({ mesh, material }, k) => {
        mesh.rotation.y = time * (1.4 + 0.1 * k);
        const s = 0.55 + 0.45 * level + 0.9 * state.flash + 0.08 * Math.sin(time * 7 + k * 2);
        mesh.scale.set(s, 1, s);
        material.color.copy(HOT).multiplyScalar(level * (0.8 + 0.2 * Math.sin(time * 9 + k)));
      });
      hazes.forEach(({ mesh, material, k }, i) => {
        const s = 1 + 0.05 * Math.sin(time * 3 + i);
        mesh.scale.set(s, 1, s);
        material.color.copy(COOL).multiplyScalar(k * level);
      });
      sparks.forEach((mesh, k) => {
        const t = (time * 0.38 + k / 3) % 1;
        mesh.position.y = LOW + t * (HIGH - LOW);
        mesh.material.color.copy(COOL).multiplyScalar(level * Math.sin(t * Math.PI));
      });
    }
  };
}
