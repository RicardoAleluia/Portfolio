import * as THREE from 'three';
import { buildArm } from './arm';
import { axle, block, canvasTexture, disc, plate, ringOf, screwSet, turned } from './kit';
import { buildRoverPage, PAGE_H, PAGE_W } from './roverscreen';

// The guide: a low wheeled base with a robot arm on it, which goes round the office by itself and holds
// up a tablet saying what each place stands for in the portfolio. Clicked, it comes along with the
// visitor instead. In metres; its front is +z. It keeps to a loop with room all round (`way`), stops for
// people and for a chair left in its path.
const MONO = "'JetBrains Mono', ui-monospace, monospace";
const SANS = "'Space Grotesk', system-ui, sans-serif";
const LONG = 0.68;
const WIDE = 0.44;
const DECK = 0.33;
const WHEEL = 0.095;
const ARM_Z = -0.07;
const TAU = Math.PI * 2;
const turnTo = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** way: the loop, [{ x, z, stop?: { sign, title, go, text, face } }] — go: said on the way there, text: once there; face: the way to look there (radians). */
export function buildRover(kit, way = [{ x: 0, z: 0 }]) {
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
  const white = std({ color: '#c9ccd0', metalness: 0, roughness: 0.42 });
  const rubber = std({ color: '#121314', metalness: 0, roughness: 0.85 });
  const graphite = std({ color: '#2a2d31', metalness: 0.3, roughness: 0.5 });

  // --- The base ---------------------------------------------------------------------------------------------
  const outline = (w, l, r) => {
    const s = new THREE.Shape();
    const [a, b] = [w / 2, l / 2];
    s.moveTo(-a + r, -b);
    s.lineTo(a - r, -b);
    s.absarc(a - r, -b + r, r, -Math.PI / 2, 0);
    s.lineTo(a, b - r);
    s.absarc(a - r, b - r, r, 0, Math.PI / 2);
    s.lineTo(-a + r, b);
    s.absarc(-a + r, b - r, r, Math.PI / 2, Math.PI);
    s.lineTo(-a, -b + r);
    s.absarc(-a + r, -b + r, r, Math.PI, Math.PI * 1.5);
    return s;
  };
  const slab = (w, l, r, h, bevel) => plate(outline(w, l, r), h, bevel).rotateX(-Math.PI / 2);
  const layer = (w, l, r, y0, y1, material, bevel = 0.004) => put(slab(w, l, r, y1 - y0, bevel), material, 0, (y0 + y1) / 2, 0);
  layer(WIDE - 0.06, LONG - 0.05, 0.05, 0.05, 0.1, graphite);
  layer(WIDE, LONG, 0.075, 0.1, 0.135, rubber, 0.008); // the bumper all round: it stops if touched
  layer(WIDE - 0.018, LONG - 0.018, 0.068, 0.138, 0.24, white, 0.007);
  layer(WIDE - 0.034, LONG - 0.034, 0.06, 0.24, 0.252, mats.black, 0.001);
  layer(WIDE - 0.018, LONG - 0.018, 0.068, 0.264, 0.316, white, 0.007);
  layer(WIDE - 0.05, LONG - 0.05, 0.055, 0.316, DECK, mats.alu, 0.0015);
  // The line of light between its two halves: what it's doing, seen from anywhere.
  const status = basic({ color: '#7fe3ff', toneMapped: false });
  put(slab(WIDE - 0.024, LONG - 0.024, 0.065, 0.008, 0.001), status, 0, 0.258, 0, root);
  // Deck: a grid of threaded holes, T-slots along both sides.
  const holes = [];
  for (let i = -3; i <= 3; i++) for (let j = -5; j <= 5; j++) if (Math.hypot(i * 0.05, j * 0.055 - ARM_Z) > 0.15) holes.push([i * 0.05, j * 0.055]);
  holes.forEach(([x, z]) => put(new THREE.CircleGeometry(0.0042, 14).rotateX(-Math.PI / 2), mats.black, x, DECK + 0.0018, z));
  [-1, 1].forEach(s => put(block(0.008, 0.004, LONG - 0.12, 0.001), mats.black, s * 0.182, DECK + 0.0005, 0));
  // Laser scanner in front, cameras either side of it, a scanner behind.
  [[1, 0.0], [-1, 0.0]].forEach(([s]) => {
    put(block(0.2, 0.05, 0.014, 0.005), mats.blackGlass, 0, 0.19, s * (LONG / 2 - 0.006));
    [-0.065, 0.065].forEach(x => {
      put(axle(0.0115, 0.012, 0.001, 28).rotateY(Math.PI / 2), mats.dark, x, 0.19, s * (LONG / 2 + 0.002));
      put(new THREE.SphereGeometry(0.0075, 18, 12), mats.blackGlass, x, 0.19, s * (LONG / 2 + 0.005));
    });
  });
  put(turned([[0, 0], [0.038, 0], [0.04, 0.004], [0.04, 0.02], [0.036, 0.022], [0.036, 0.044], [0.04, 0.046], [0.04, 0.06], [0.034, 0.066], [0, 0.068]], 44), mats.black, 0, DECK, LONG / 2 - 0.085);
  put(turned([[0.0365, 0.0235], [0.0368, 0.0425]], 44), mats.blackGlass, 0, DECK, LONG / 2 - 0.085);
  // Emergency stops on the back corners.
  [-1, 1].forEach(s => {
    put(ringOf(0.021, 0.014, 0.006, 0.001, 32), std({ color: '#d9a514', metalness: 0, roughness: 0.5 }), s * 0.155, DECK, -LONG / 2 + 0.065);
    put(turned([[0, 0], [0.011, 0], [0.011, 0.012], [0.017, 0.015], [0.017, 0.022], [0.012, 0.027], [0, 0.028]], 32), std({ color: '#b3201a', metalness: 0, roughness: 0.4 }), s * 0.155, DECK, -LONG / 2 + 0.065);
  });
  // Its plate on the side.
  const name = tex(
    canvasTexture(768, 128, (g, w, h) => {
      g.fillStyle = '#c9ccd0';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#26282b';
      g.textBaseline = 'middle';
      g.font = `700 64px ${SANS}`;
      g.fillText('ALELUIA LABS', 6, h / 2 + 4);
      g.font = `500 34px ${MONO}`;
      g.fillStyle = '#6b7076';
      g.fillText('GUIA-01', 560, h / 2 + 8);
    })
  );
  name.anisotropy = 8;
  const plateMaterial = std({ color: '#ffffff', map: name, metalness: 0, roughness: 0.45 });
  [-1, 1].forEach(s => put(new THREE.PlaneGeometry(0.2, 0.0333).rotateY((s * Math.PI) / 2), plateMaterial, s * (WIDE / 2 - 0.0085), 0.293, 0, root));
  // Wheels: four, each driven; tread, rim, hub and its bolts.
  const wheels = [-1, 1].flatMap(s =>
    [-1, 1].map(e => {
      const w = new THREE.Group();
      w.position.set(s * (WIDE / 2 + 0.006), WHEEL, e * 0.215);
      root.add(w);
      const body = new THREE.Group();
      w.add(body);
      put(axle(WHEEL, 0.05, 0.007, 56), rubber, 0, 0, 0, body);
      for (let k = 0; k < 30; k++) {
        const a = (k / 30) * TAU;
        put(block(0.05, 0.004, 0.0075, 0.001, 1).rotateX(-a), rubber, 0, Math.cos(a) * WHEEL, -Math.sin(a) * -WHEEL, body);
      }
      put(axle(0.064, 0.054, 0.003, 44), mats.alu, 0, 0, 0, body);
      put(axle(0.05, 0.0555, 0.001, 44), mats.dark, 0, 0, 0, body);
      for (let k = 0; k < 5; k++) put(block(0.0565, 0.05, 0.013, 0.002).translate(0, 0.03, 0).rotateX((k / 5) * TAU), mats.alu, 0, 0, 0, body);
      put(axle(0.017, 0.061, 0.002, 28), mats.dark, 0, 0, 0, body);
      return { w, body, s };
    })
  );
  // Arches over them.
  wheels.forEach(({ w }) => put(block(0.05, 0.03, 0.225, 0.012, 3), graphite, w.position.x - Math.sign(w.position.x) * 0.004, 0.205, w.position.z));

  // --- The arm and the screen it holds ------------------------------------------------------------------------
  put(disc(0.12, 0.014, 0.002, 60), mats.titan, 0, DECK, ARM_Z);
  root.add(screwSet(kit, Array.from({ length: 8 }, (_, k) => ({ p: [Math.cos((k / 8) * TAU) * 0.108, DECK + 0.014, ARM_Z + Math.sin((k / 8) * TAU) * 0.108], n: [0, 1, 0], r: 0.0045, d: 0.04 }))).heads);
  const arm = buildArm(kit, { tool: 'gripper' });
  arm.root.position.set(0, DECK + 0.014, ARM_Z);
  root.add(arm.root);
  const GRIP = 0.02;
  const SW = 0.32;
  const SH = (SW * PAGE_H) / PAGE_W;
  const screen = new THREE.Group();
  arm.root.add(screen);
  const back = new THREE.Group();
  screen.add(back);
  // The tablet: one sheet of black glass to its edges in a thin tray of aluminium, a camera over the picture.
  put(plate(outline(SW + 0.02, SH + 0.024, 0.014), 0.009, 0.0022), mats.alu, 0, 0.002, 0.0185, back);
  put(plate(outline(SW + 0.0165, SH + 0.0205, 0.0125), 0.003, 0.0008), mats.blackGlass, 0, 0.002, 0.0236, back);
  put(ringOf(0.0021, 0.0013, 0.0004, 0.0001, 24).rotateX(Math.PI / 2), mats.dark, 0, SH / 2 + 0.0072, 0.0251, back);
  put(block(0.1, 0.075, 0.01, 0.004), mats.dark, 0, 0, 0.01, back);
  put(block(0.036, 0.036, 0.04, 0.004), mats.titan, 0, 0, -0.012, back);
  const page = buildRoverPage();
  put(new THREE.PlaneGeometry(SW, SH), basic({ map: tex(page.texture), toneMapped: false }), 0, 0, 0.0262, screen);
  const aim = put(new THREE.BoxGeometry(WIDE + 0.06, 1.0, LONG + 0.02), mats.black, 0, 0.5, 0, root);
  aim.visible = false;

  // --- Getting about --------------------------------------------------------------------------------------------
  const at = { x: way[0].x, z: way[0].z, yaw: way[0].stop?.face ?? 0, speed: 0, turn: 0 };
  let next = 0;
  let step = 1;
  let wait = 0;
  let spin = [0, 0];
  let mode = 'ronda';
  let idle = 0;
  const pose = { ...arm.joints };
  const eye = new THREE.Vector3();
  const tip = new THREE.Vector3();
  const [ax, ay, az] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const basis = new THREE.Matrix4();
  const count = way.length;
  const stops = way.filter(p => p.stop).map(p => p.stop);
  // How far along its round it is, in stops: 2.5 is halfway from the third to the fourth.
  const along = () => {
    let i = next;
    let [done, all] = [0, 0];
    let from = at;
    while (!way[i].stop) ((all += Math.hypot(way[i].x - from.x, way[i].z - from.z)), (from = way[i]), (i = (i + 1) % count));
    all += Math.hypot(way[i].x - from.x, way[i].z - from.z);
    const to = stops.indexOf(way[i].stop);
    let j = (i - 1 + count) % count;
    let long = Math.hypot(way[i].x - way[j].x, way[i].z - way[j].z);
    while (!way[j].stop) (([from, j] = [way[j], (j - 1 + count) % count]), (long += Math.hypot(way[j].x - from.x, way[j].z - from.z)));
    done = Math.min(1, Math.max(0, 1 - all / long));
    return (to - 1 + done + stops.length) % stops.length;
  };
  let hello = 0; // (seconds left of saying who it is, the first time somebody comes near; -1: said)
  const nearest = (x, z) => way.reduce((best, p, i) => (Math.hypot(p.x - x, p.z - z) < Math.hypot(way[best].x - x, way[best].z - z) ? i : best), 0);

  const hold = (tilt, yaw) => {
    // The screen sits in the fingers, square to the way the tool points.
    arm.tipAt(tip);
    az.set(Math.sin(tilt) * Math.sin(yaw), Math.cos(tilt), Math.sin(tilt) * Math.cos(yaw));
    ax.set(Math.cos(yaw), 0, -Math.sin(yaw));
    ay.crossVectors(az, ax);
    basis.makeBasis(ax, ay, az);
    screen.quaternion.setFromRotationMatrix(basis);
    screen.position.copy(tip);
  };

  const status1 = new THREE.Color();
  return {
    root,
    still,
    arm,
    screen,
    aim,
    wheels: wheels.map(w => w.body),
    at,
    get mode() {
      return mode;
    },
    toggle() {
      mode = mode === 'ronda' ? 'seguir' : 'ronda';
      wait = 0;
      step = 1;
      if (mode === 'ronda') next = nearest(at.x, at.z);
    },
    /** person: the visitor's eye, in the room's metres (or null); chair: { x, z }. */
    update(dt, time, person, chair) {
      dt = Math.min(dt, 0.1);
      const gap = person ? Math.hypot(person.x - at.x, person.z - at.z) : 99;
      const bearing = person ? Math.atan2(person.x - at.x, person.z - at.z) : 0;
      let goal = way[next];
      let arrived = false;
      if (mode === 'seguir' && person) {
        // To the point of the loop nearest the visitor, the short way round.
        const end = nearest(person.x, person.z);
        if (Math.hypot(goal.x - at.x, goal.z - at.z) < 0.14) {
          if (next === end) arrived = true;
          else {
            step = (end - next + count) % count <= count / 2 ? 1 : -1;
            next = (next + step + count) % count;
            goal = way[next];
          }
        }
        if (gap < 1.25) arrived = true;
      } else if (wait > 0) {
        wait -= dt;
        arrived = true;
        if (wait <= 0) next = (next + 1) % count;
      } else if (Math.hypot(goal.x - at.x, goal.z - at.z) < (goal.stop ? 0.05 : 0.16)) {
        if (goal.stop) (wait = 9), (arrived = true);
        else next = (next + 1) % count;
        goal = way[next];
      }
      const place = goal.stop && wait > 0 ? goal.stop : null;
      const to = Math.atan2(goal.x - at.x, goal.z - at.z);
      // In the way: somebody within an arm's length ahead, or the chair.
      const ahead = (x, z, reach) => {
        const d = Math.hypot(x - at.x, z - at.z);
        return d < reach && Math.cos(turnTo(to, Math.atan2(x - at.x, z - at.z))) > 0.35;
      };
      const person1 = person && ahead(person.x, person.z, 1.1);
      const blocked = !arrived && (person1 || (chair && ahead(chair.x, chair.z, 0.85)));
      let want = to;
      if (arrived) want = mode === 'seguir' ? bearing : place?.face ?? at.yaw;
      const off = turnTo(at.yaw, want);
      const go = arrived || blocked ? 0 : 0.46 * Math.max(0, Math.cos(off)) ** 6 * Math.min(1, 0.25 + Math.hypot(goal.x - at.x, goal.z - at.z) / 0.5);
      const swing = blocked ? 0 : Math.max(-1.1, Math.min(1.1, off * 2.4));
      at.speed += (go - at.speed) * (1 - Math.exp(-dt * (go < at.speed ? 9 : 2.6)));
      at.turn += (swing - at.turn) * (1 - Math.exp(-dt * 6));
      at.yaw += at.turn * dt;
      at.x += Math.sin(at.yaw) * at.speed * dt;
      at.z += Math.cos(at.yaw) * at.speed * dt;
      root.position.set(at.x, 0, at.z);
      root.rotation.y = at.yaw;
      spin = spin.map((a, i) => a + ((at.speed + (i ? 1 : -1) * -at.turn * (WIDE / 2)) / WHEEL) * dt);
      wheels.forEach(({ body, s }) => (body.rotation.x = spin[s > 0 ? 1 : 0]));

      // The screen: held up to whoever is near, else level ahead of it, a little alive.
      const greet = person && gap < 2.3;
      const breathe = Math.sin(time * 1.1) * 0.008;
      let [tx, ty, tz, tilt] = [0, 0.56 + breathe, 0.3, Math.PI * 0.42];
      if (greet) {
        const a = turnTo(at.yaw, bearing);
        const f = 0.32;
        [tx, ty, tz] = [Math.sin(a) * f, 0.7 + breathe, Math.cos(a) * f];
        const h = eye.copy(person).y - (DECK + ty);
        tilt = Math.atan2(Math.max(0.3, gap - f), h);
      } else if (place) {
        // Pointing its screen out into the room, from beside the thing it explains.
        const a = Math.sin(time * 0.5) * 0.5;
        [tx, ty, tz] = [Math.sin(a) * 0.32, 0.66 + breathe, Math.cos(a) * 0.32];
      }
      const aimed = arm.solve(tx, ty, tz, tilt, 0, GRIP);
      aimed.roll = 0;
      const ease = 1 - Math.exp(-dt * 3.2);
      pose.yaw += turnTo(pose.yaw, aimed.yaw) * ease;
      ['a', 'b', 'c', 'roll', 'grip'].forEach(k => (pose[k] += (aimed[k] - pose[k]) * ease));
      arm.pose(pose);
      hold(pose.a + pose.b + pose.c, pose.yaw);

      // What it says.
      idle = blocked ? idle + dt : 0;
      const coming = way.slice(next).concat(way).find(p => p.stop)?.stop;
      const which = stop => stops.indexOf(stop) + 1;
      if (greet && hello === 0) hello = 7;
      if (hello > 0) hello = Math.max(0, hello - dt) || -1;
      const say = (state, colour, sign, kicker, title, text) => page.show({ state, colour, sign, kicker, title, text, stops: stops.length, at: place ? which(place) - 1 : along() });
      const [CALM, WITH, HELD] = ['#7fdcff', '#86efac', '#ffc06a'];
      if (idle > 1.2) {
        if (person1) say('À espera', HELD, 'espera', 'Faz favor', 'Podes passar', 'Eu espero, sem pressa.');
        else say('À espera', HELD, 'espera', 'Preciso de ajuda', 'Não passo', 'A cadeira está no caminho. Afastas?');
      } else if (mode === 'seguir') {
        if (arrived) say('Contigo', WITH, 'contigo', 'Às ordens', 'Estou contigo', 'Anda à vontade, eu vou atrás. Clica para eu voltar à ronda.');
        else say('Contigo', WITH, 'contigo', 'Só um segundo', 'Já aí vou', 'Vai andando, eu apanho-te.');
      } else if (place) say('Visita guiada', CALM, place.sign, `Paragem ${which(place)} de ${stops.length}`, place.title, place.text);
      else if (hello > 0) say('Visita guiada', CALM, 'ola', 'Olá!', 'Sou o guia', 'Mostro-te o escritório do Ricardo. Clica em mim e vou contigo.');
      else if (coming) say('Visita guiada', CALM, coming.sign, 'A seguir', coming.title, coming.go);
      status1.set(blocked ? '#ffb050' : mode === 'seguir' ? '#8dffb0' : '#7fe3ff');
      status.color.lerp(status1, ease);
    },
    dispose: () => arm.dispose()
  };
}
