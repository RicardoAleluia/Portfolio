import * as THREE from 'three';
import { profile, projects } from '../content';
import { buildArm } from './arm';
import { patch, scanUniforms } from './scan';
import { buildProjectBoard } from './projectboard';
import { buildTwin } from './twin';
import { buildSegment, SIGNS as COMMON, strip } from './keys';
import { block, canvasTexture, disc, glowParams, plate, ringOf, ringOfScrews, screwSet, turned } from './kit';
import { onLang } from '../i18n';

// The hologram table, in metres: a drum of metal with a glass top, and what it projects: the live twin
// one hologram a project (content.js → projects), its name over it. Its keys are on a console that runs round the rim to
// where the visitor stands: the project before, stop or turn, smaller, larger, open it, switch it all off or on, the next
// one (a click on the table too).

export function buildHoloTable(kit) {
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
  const H = 0.86;
  put(turned([[0, 0], [0.44, 0], [0.45, 0.01], [0.45, 0.05], [0.4, 0.08], [0.24, 0.16], [0.2, 0.3], [0.2, 0.48], [0.27, 0.62], [0.5, 0.74], [0.5, 0.75], [0, 0.75]], 8), mats.dark);
  put(turned([[0, 0.74], [0.56, 0.74], [0.6, 0.765], [0.62, 0.79], [0.62, 0.84], [0.605, H], [0.52, H], [0.52, 0.85], [0, 0.85]], 96), mats.shell);
  put(ringOf(0.6235, 0.61, 0.01, 0.001, 96), mats.cyan, 0, 0.805, 0);
  for (let k = 0; k < 8; k++) {
    const a = ((k + 0.5) / 8) * Math.PI * 2;
    const rib = put(block(0.035, 0.4, 0.06, 0.006), mats.titan, Math.cos(a) * 0.215, 0.4, Math.sin(a) * 0.215);
    rib.rotation.y = -a + Math.PI / 2;
  }
  const dial = tex(
    canvasTexture(1024, 1024, (g, w) => {
      g.fillStyle = '#01060a';
      g.fillRect(0, 0, w, w);
      g.translate(w / 2, w / 2);
      g.strokeStyle = 'rgba(127,227,255,0.8)';
      [490, 430, 330, 210, 90].forEach((r, i) => {
        g.lineWidth = i % 2 ? 1.5 : 3;
        g.beginPath();
        g.arc(0, 0, r, 0, Math.PI * 2);
        g.stroke();
      });
      for (let k = 0; k < 180; k++) {
        g.save();
        g.rotate((k * Math.PI) / 90);
        g.lineWidth = k % 15 ? 1.5 : 4;
        g.beginPath();
        g.moveTo(k % 15 ? 468 : 440, 0);
        g.lineTo(486, 0);
        g.stroke();
        if (k % 15 === 0) {
          g.fillStyle = 'rgba(200,244,255,0.85)';
          g.font = "500 20px 'JetBrains Mono', ui-monospace, monospace";
          g.translate(400, 0);
          g.rotate(Math.PI / 2);
          g.textAlign = 'center';
          g.fillText(String(k * 2).padStart(3, '0'), 0, 0);
        }
        g.restore();
      }
    })
  );
  const glassTop = std({ color: '#04070a', roughness: 0.16, metalness: 0.1, emissive: '#ffffff', emissiveMap: dial, emissiveIntensity: 0.7 });
  const top = put(new THREE.CircleGeometry(0.52, 96).rotateX(-Math.PI / 2), glassTop, 0, H - 0.004, 0);
  top.userData.live = true;
  const lens = basic({ color: '#eef8ff', toneMapped: false });
  put(disc(0.05, 0.012, 0.003, 40), lens, 0, H - 0.006, 0);
  // The track let into the rim, and the console that runs in it.
  put(ringOf(0.5995, 0.5275, 0.0025, 0.0005, 128), mats.black, 0, H - 0.001, 0);
  [0.526, 0.6].forEach(r => put(ringOf(r + 0.0012, r - 0.0012, 0.003, 0.0004, 128), mats.alu, 0, H - 0.0005, 0));
  const deck = new THREE.Group();
  deck.position.y = H;
  root.add(deck);
  const HALF = 0.768;
  put(plate(strip(0.53, 0.597, HALF), 0.009, 0.0018, 48).rotateX(-Math.PI / 2), mats.dark, 0, 0.0065, 0, deck);
  put(plate(strip(0.5975, 0.5995, HALF - 0.03), 0.004, 0.0004, 48).rotateX(-Math.PI / 2), mats.cyan, 0, 0.0065, 0, deck);
  const screws = screwSet(kit, [-1, 1].flatMap(s => [0.54, 0.587].map(r => ({ p: [Math.sin(s * (HALF - 0.02)) * r, 0.011, Math.cos(s * (HALF - 0.02)) * r], n: [0, 1, 0], r: 0.0032, d: 0.006 }))));
  deck.add(screws.heads);
  const line = (g, ...points) => {
    g.beginPath();
    points.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y));
    g.stroke();
  };
  const wedge = (g, ...points) => (line(g, ...points), g.fill());
  const SIGNS = {
    ...COMMON,
    antes: g => (g.fillRect(-28, -26, 8, 52), wedge(g, [22, -26], [-16, 0], [22, 26])),
    seguinte: g => (g.fillRect(20, -26, 8, 52), wedge(g, [-22, -26], [16, 0], [-22, 26])),
    parar: g => [-13, 13].forEach(x => g.fillRect(x - 5, -26, 10, 52)),
    rodar: g => {
      g.beginPath();
      g.arc(0, 0, 28, -0.4, Math.PI * 1.45);
      g.stroke();
      line(g, [14, -14], [26, -11], [32, -23]);
    },
    abrir: g => (line(g, [6, -26], [-26, -26], [-26, 26], [26, 26], [26, -4]), line(g, [-2, 4], [28, -28]), line(g, [12, -28], [28, -28], [28, -12]))
  };
  const EACH = 0.203; // (radians a key)
  const keys = Object.fromEntries(
    // Its size on the left, the projects in the middle, open and off on the right.
    [['menor', 'REDUZIR'], ['maior', 'AMPLIAR'], ['antes', 'ANTERIOR'], ['parar', 'PARAR'], ['seguinte', 'SEGUINTE'], ['abrir', 'ABRIR', '#ffb45c'], ['ligar', 'DESLIGAR', '#ff8a6c']].map(([id, label, colour = '#6fdcff'], i) => {
      const key = buildSegment(kit, deck, { label, colour, sign: SIGNS[id], angle: (i - 3) * EACH + (i < 2 ? -0.03 : i > 4 ? 0.03 : 0), half: EACH / 2 - 0.003 });
      key.group.position.y = 0.011;
      return [id, key];
    })
  );

  // Light with a shape: edges seen side-on are bright, faint rows run up through it.
  const uniforms = { uTime: { value: 0 }, uLevel: { value: 1 }, uScan: scanUniforms.uScan, uTop: scanUniforms.uTop };
  const beamOf = colour =>
    kit.own(
      new THREE.ShaderMaterial({
        ...glowParams,
        uniforms: { ...uniforms, uColor: { value: new THREE.Color(colour) } },
        vertexShader: `varying vec3 vN; varying vec3 vE; varying float vY;
          void main() {
            vec4 p = modelViewMatrix * vec4(position, 1.0);
            vN = normalMatrix * normal; vE = -p.xyz; vY = (modelMatrix * vec4(position, 1.0)).y;
            gl_Position = projectionMatrix * p;
          }`,
        fragmentShader: `varying vec3 vN; varying vec3 vE; varying float vY;
          uniform vec3 uColor; uniform float uTime; uniform float uLevel; uniform float uScan; uniform float uTop;
          void main() {
            float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vE))), 1.7);
            float rows = 0.75 + 0.25 * sin(vY * 1500.0 - uTime * 6.0);
            float band = exp(-pow((fract(vY * 0.9 - uTime * 0.16) - 0.5) * 26.0, 2.0));
            float k = (0.055 + 0.62 * rim) * rows + 0.22 * band;
            gl_FragColor = vec4(uColor * k * uLevel * smoothstep(0.03, 0.4, uScan - uTop + vY), 1.0);
          }`
      })
    );
  const blue = beamOf('#4cc9ff');
  const amber = beamOf('#ffae57');
  const shows = [0, 1, 2, 3].map(() => {
    const g = new THREE.Group();
    g.position.y = H + 0.05;
    root.add(g);
    return g;
  });
  const arm = buildArm(kit, { tool: 'gripper', holo: blue });
  arm.root.scale.setScalar(0.72);
  shows[0].add(arm.root);
  // An app in layers: the page, its parts, the code behind.
  const layers = [];
  {
    const at = new THREE.Group();
    at.position.y = 0.36;
    at.rotation.x = -0.35;
    shows[1].add(at);
    for (let k = 0; k < 4; k++) {
      const g = new THREE.Group();
      at.add(g);
      layers.push(g);
      const add = (geometry, material, x, y) => {
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.set(x, y, 0);
        g.add(mesh);
      };
      const main = k % 2 ? amber : blue;
      [-1, 1].forEach(s => {
        add(block(0.5, 0.005, 0.008, 0.001), main, 0, s * 0.155);
        add(block(0.005, 0.31, 0.008, 0.001), main, s * 0.25, 0);
      });
      if (k === 0) for (let r = 0; r < 9; r++) add(block(0.12 + ((r * 7) % 5) * 0.05, 0.009, 0.004, 0.001), blue, -0.09 + ((r * 3) % 4) * 0.02, 0.12 - r * 0.029);
      if (k === 1) for (let r = 0; r < 6; r++) add(block(0.13, 0.1, 0.005, 0.004), amber, -0.155 + (r % 3) * 0.155, 0.06 - Math.floor(r / 3) * 0.125);
      if (k === 2) (add(block(0.44, 0.03, 0.006, 0.003), blue, 0, 0.12), add(block(0.12, 0.22, 0.006, 0.003), blue, -0.16, -0.02), add(block(0.29, 0.13, 0.006, 0.003), blue, 0.075, 0.025), add(block(0.29, 0.07, 0.006, 0.003), blue, 0.075, -0.095));
      if (k === 3) (add(ringOf(0.05, 0.042, 0.005, 0.001, 40).rotateX(Math.PI / 2), amber, 0.13, 0.01), add(block(0.18, 0.024, 0.006, 0.003), amber, -0.11, 0.05), add(block(0.13, 0.012, 0.006, 0.003), amber, -0.135, 0.01));
    }
  }
  const seen = new THREE.Vector3();
  const orbits = [];
  {
    const R = 0.27;
    const globe = new THREE.Group();
    globe.position.y = 0.42;
    globe.rotation.z = 0.41;
    shows[2].add(globe);
    const lines = [];
    const ring = (point, n = 72) => {
      for (let i = 0; i < n; i++) lines.push(...point((i / n) * Math.PI * 2), ...point(((i + 1) / n) * Math.PI * 2));
    };
    for (let k = 1; k < 9; k++) {
      const a = (k / 9) * Math.PI;
      ring(t => [Math.cos(t) * Math.sin(a) * R, Math.cos(a) * R, Math.sin(t) * Math.sin(a) * R]);
    }
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI;
      ring(t => [Math.cos(t) * Math.cos(a) * R, Math.sin(t) * R, Math.cos(t) * Math.sin(a) * R]);
    }
    const net = new THREE.BufferGeometry();
    net.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
    globe.add(new THREE.LineSegments(net, kit.own(patch(new THREE.LineBasicMaterial({ ...glowParams, color: '#1a5a74' })))));
    globe.add(new THREE.Mesh(new THREE.SphereGeometry(R * 0.985, 48, 32), blue));
    [[0.36, 0.5, 0.8], [0.41, -0.7, -0.55], [0.46, 1.2, 0.4]].forEach(([r, tilt, speed]) => {
      const o = new THREE.Group();
      o.position.y = 0.42;
      o.rotation.set(tilt, 0, tilt * 0.5);
      o.add(new THREE.Mesh(new THREE.TorusGeometry(r, 0.0012, 6, 96).rotateX(Math.PI / 2), amber));
      const sat = new THREE.Mesh(new THREE.OctahedronGeometry(0.013), basic({ ...glowParams, color: '#ffd08a' }));
      sat.position.x = r;
      const turn = new THREE.Group();
      turn.add(sat);
      o.add(turn);
      shows[2].add(o);
      orbits.push({ turn, speed });
    });
    orbits.globe = globe;
  }
  // This very room, in small (twin.js): made of what stands in it, once that is all there (`mirror`).
  const twin = buildTwin(kit, { uniforms });
  shows[3].add(twin.root);
  // What is being shown, written over it.
  const caption = document.createElement('canvas');
  caption.width = 768;
  caption.height = 224;
  const captionMap = tex(new THREE.CanvasTexture(caption));
  captionMap.colorSpace = THREE.SRGBColorSpace;
  const sign = put(new THREE.PlaneGeometry(0.72, 0.21), basic({ ...glowParams, map: captionMap, side: THREE.DoubleSide }), 0, H + 0.98, 0, root);
  // (A smoked pane behind the words, so they read against the sea too.)
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.24), basic({ color: '#05080c', transparent: true, opacity: 0.74, depthWrite: false, side: THREE.DoubleSide }));
  pane.position.z = -0.004;
  pane.renderOrder = -1;
  sign.add(pane);
  const write = i => {
    const g = caption.getContext('2d');
    const { title, meta, tags = [] } = projects[i];
    g.fillStyle = '#000';
    g.fillRect(0, 0, 768, 224);
    g.textAlign = 'center';
    g.fillStyle = '#7fe3ff';
    g.font = "600 24px 'JetBrains Mono', ui-monospace, monospace";
    g.fillText(`PROJETO ${i + 1} / ${projects.length} · ${meta}`, 384, 40);
    g.fillStyle = '#ffffff';
    g.font = "600 66px 'Space Grotesk', system-ui, sans-serif";
    g.fillText(title, 384, 116, 740);
    g.fillStyle = '#ffc88a';
    g.font = "500 28px 'JetBrains Mono', ui-monospace, monospace";
    g.fillText(tags.join(' · '), 384, 170, 740);
    g.fillStyle = '#7fe3ff';
    g.fillRect(184, 200, 400, 2);
    captionMap.needsUpdate = true;
  };
  const shownFor = i => (projects[i].id === 'portfolio' ? 3 : i % 3);
  const coneMap = tex(
    canvasTexture(4, 64, (g, w, h) => {
      const s = g.createLinearGradient(0, h, 0, 0);
      s.addColorStop(0, '#5a5a5a');
      s.addColorStop(1, '#000000');
      g.fillStyle = s;
      g.fillRect(0, 0, w, h);
    })
  );
  const cone = put(new THREE.CylinderGeometry(0.62, 0.46, 0.9, 64, 1, true).translate(0, H + 0.45, 0), basic({ ...glowParams, map: coneMap, color: '#2a6f8c', side: THREE.DoubleSide }), 0, 0, 0, root);
  const first = Math.max(0, projects.findIndex(p => p.id === 'portfolio'));
  const state = { show: first, next: first, level: 0, turning: true, pace: 1, turn: 0, zoom: 0, size: 1, low: 1, faces: null, wants: 0, on: true, power: 1 };
  const SIZES = [1, 1.4, 1.9, 2.5];
  const go = by => (state.next = (state.next + by + projects.length) % projects.length);
  write(first);
  onLang(() => write(state.show));
  // The board: over the glass, turned to whoever opened it.
  const stand = new THREE.Group();
  stand.position.y = H + 0.74;
  root.add(stand);
  const github = profile.links.find(l => l.id === 'github')?.href ?? '';
  const board = buildProjectBoard(kit, stand, { projects, go, code: { value: github.replace(/^https?:\/\//, ''), href: github } });
  root.traverse(o => o.isMesh && (o.material === blue || o.material === amber) && (o.castShadow = o.receiveShadow = false));
  return {
    root,
    still,
    top: H,
    glass: top,
    sign,
    get project() {
      return projects[state.next];
    },
    board: {
      ...board,
      get root() {
        return board.root;
      },
      get yaw() {
        return -Math.atan2(Math.sin(stand.rotation.y), Math.cos(stand.rotation.y));
      },
      open(on) {
        if (on && !board.isOpen) {
          stand.rotation.y = state.toEye ?? state.faces ?? 0;
          board.show(state.next);
          keys.abrir.press();
        }
        board.open(on);
      }
    },
    /** Makes the model of the room, now that it is all there. */
    mirror: how => twin.make(how),
    twin,
    keys,
    get on() {
      return state.on;
    },
    get turning() {
      return state.turning;
    },
    // How large it is shown: 0 … the last of SIZES.
    get smallest() {
      return state.zoom === 0;
    },
    get largest() {
      return state.zoom === SIZES.length - 1;
    },
    // (Off, a click on it switches it on.)
    next() {
      if (state.on) go(1);
      else this.press('ligar');
    },
    press(id) {
      if (!keys[id]) return false;
      if (!state.on && id !== 'ligar') return true;
      keys[id].press();
      if (id === 'ligar') {
        state.on = !state.on;
        keys.ligar.say(state.on ? 'DESLIGAR' : 'LIGAR', SIGNS.ligar);
      }
      if (id === 'antes') go(-1);
      if (id === 'seguinte') go(1);
      if (id === 'parar') {
        state.turning = !state.turning;
        keys.parar.say(state.turning ? 'PARAR' : 'RODAR', SIGNS[state.turning ? 'parar' : 'rodar']);
      }
      if (id === 'maior' || id === 'menor') state.zoom = Math.min(SIZES.length - 1, Math.max(0, state.zoom + (id === 'maior' ? 1 : -1)));
      return true;
    },
    // twin: the joints of the arm it mirrors; eye: where the visitor's eyes are (world).
    // aimed: the key the crosshair is on, if any.
    update(dt, time, joints, eye, aimed, robot, visitor, chair) {
      board.update(dt);
      const there = 1 - board.gone;
      const going = state.show !== state.next;
      state.level = Math.min(1, Math.max(0, state.level + (going ? -3.4 : 1.5) * dt));
      if (going && state.level <= 0) {
        state.show = state.next;
        write(state.show);
      }
      // Off, what it shows sinks into the glass, then the glass goes dark; on, the other way round.
      state.power = Math.min(1, Math.max(0, state.power + (state.on ? 1.3 : -1.6) * dt));
      const { power } = state;
      const rise = power * power * (3 - 2 * power);
      shows.forEach((g, i) => (g.visible = power > 0 && i === shownFor(state.show) && there > 0.02));
      sign.visible = cone.visible = power > 0 && there > 0.02;
      glassTop.emissiveIntensity = 0.04 + 0.66 * rise;
      lens.color.set('#eef8ff').multiplyScalar(0.05 + (shows[3].visible ? 0.2 : 0.95) * rise);
      uniforms.uTime.value = time;
      uniforms.uLevel.value = state.level * rise * there * (0.93 + 0.07 * Math.sin(time * 23) * Math.sin(time * 3.7));
      if (shownFor(state.show) === 0 && joints) arm.pose(joints);
      if (shows[3].visible) twin.update(time, state.level * rise * there, robot, visitor, chair, eye);
      sign.material.color.setScalar(state.level * rise * there);
      pane.material.opacity = 0.74 * rise * there;
      if (eye) {
        root.worldToLocal(seen.copy(eye));
        const at = Math.atan2(seen.x, seen.z);
        sign.rotation.y = at;
        state.toEye = at;
        // The console comes round once the visitor has gone well to one side of it, then stays where it is.
        const off = a => Math.atan2(Math.sin(a), Math.cos(a));
        if (state.faces === null) state.faces = state.wants = at;
        if (Math.abs(off(at - state.wants)) > 0.2 && Math.hypot(seen.x, seen.z) < 3) state.wants = at;
        const left = off(state.wants - state.faces);
        state.faces += Math.sign(left) * Math.min(Math.abs(left), dt * Math.min(1.7, 0.08 + Math.abs(left) * 3.2));
        deck.rotation.y = state.faces;
      }
      Object.entries(keys).forEach(([id, key]) => key.update(dt, id === aimed, id === 'ligar' || (state.on && !((id === 'menor' && state.zoom === 0) || (id === 'maior' && state.zoom === SIZES.length - 1)))));
      const soft = 1 - Math.exp(-dt * 5);
      state.pace += ((state.turning ? 1 : 0) - state.pace) * soft;
      state.size += (SIZES[state.zoom] - state.size) * soft;
      state.turn += dt * state.pace;
      const { turn, size } = state;
      shows.forEach(g => g.scale.set(size * (0.6 + 0.4 * rise) * (0.4 + 0.6 * there), size * Math.max(0.001, rise * there), size * (0.6 + 0.4 * rise) * (0.4 + 0.6 * there)));
      // (Its name over it, larger too, and never into the ceiling.)
      const words = 1 + (size - 1) * 0.3;
      sign.scale.setScalar(words);
      // (The room is low: its name comes down to it.)
      state.low += ((shownFor(state.show) === 3 ? 1 : 0) - state.low) * soft;
      const { low } = state;
      sign.position.y = Math.min(H + (0.98 + (size - 1) * 0.95) * (1 - low) + (0.56 + (size - 1) * 0.34) * low, 3.22 - 0.12 * words);
      const beam = size * (1 - 0.45 * low) * Math.max(0.001, rise);
      cone.scale.set(1 + (size - 1) * 0.2, beam, 1 + (size - 1) * 0.2);
      cone.position.y = H * (1 - beam);
      shows[0].rotation.y = turn * 0.18;
      shows[1].rotation.y = Math.sin(turn * 0.5) * 0.8;
      layers.forEach((g, k) => (g.position.z = (k - 1.5) * (0.055 + 0.045 * Math.sin(turn * 0.8))));
      shows[3].rotation.y = turn * 0.22;
      orbits.globe.rotation.y = turn * 0.25;
      orbits.forEach(({ turn: orbit, speed }) => (orbit.rotation.y = turn * speed));
      cone.material.color.set('#2a6f8c').multiplyScalar((0.75 + 0.25 * state.level) * rise);
    }
  };
}
