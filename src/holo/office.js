import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { sections, stack } from '../content';
import { BALCONY, ROOM_DEPTH, ROOM_FRONT, ROOM_HALF, ROOM_HIGH } from '../layout';
import { buildChair } from './chair';
import { buildContact } from './contact';
import { buildCity } from './city';
import { buildDesk, MAIN } from './desk';
import { buildBin } from './bin';
import { buildSoundscape } from './soundscape';
import { buildDrawers } from './drawers';
import { buildHoloTable } from './holotable';
import { axle, bakeGroup, block, canvasTexture, disc, glowParams, makeKit, pad, plate, ringOf, screwSet, stitches, tube, turned } from './kit';
import { buildMark } from './lusora';
import { buildTelescope } from './telescope';
import { buildNinjato } from './ninja';
import { buildPinboard } from './pinboard';
import { AREAS } from '../areas';
import { buildBooks } from './books';
import { buildBreakables } from './breakables';
import { buildCard } from './card';
import { buildMovement } from './movement';
import { buildOlive, buildSnakePlant } from './plants';
import { buildPortrait } from './portrait';
import { buildReactor } from './reactor';
import { buildRemote } from './remote';
import { buildRover } from './rover';
import { buildCurtain, cityUniforms, scanUniforms, shellUniforms, sweepOver, TAIL } from './scan';
import { buildServers, RACK } from './servers';
import { makeDesktopScreen } from './pcscreen';
import { buildSofa, SOFA as SOFA_SIZE } from './sofa';
import { unshareDepth } from './cityglsl';
import { tvScreen } from './tv';
import { buildWorkcell } from './workcell';
import { buildWreck } from './wreck';
import { byTier, isHigh, isLow, TOUCH } from '../lib/tier';
import { weld } from '../lib/weld';

// Ricardo's office: a high-tech workshop where every piece stands for a part of the portfolio.
//   desk (three screens): the projects, what Ricardo studied, what they work with
//   robot bench: builds one technology of the stack after another
//   hologram table: a hologram for each project
//   felt boards over the desk: the drawings this portfolio was made from
//   energy core: how Ricardo works, step by step, a ring of it for each
//   lit shelves: the three areas of competence, a real thing for each
//   guide robot: goes round by itself and says what each place is
//   server rack: what the backend runs on, each machine named
//   contact panel by the door; TV: the portfolio on the big screen, from the sofa
//   and a balcony, 70 floors up, over New York at night
//
// Everything is modelled in metres in `room`, scaled to the scene's units (1 = 2.8 m). Origin: the
// floor at the middle of the back wall, +z out into the room.
const U = 2.8;
// One grid for everything: floor joints, wall panels, window frames, ceiling, furniture (metres).
const P = (ROOM_HALF * U) / 2.5;
const GAP = 0.011;
const M = metres => metres / U;
const MONO = "'JetBrains Mono', ui-monospace, monospace";
const SANS = "'Space Grotesk', system-ui, sans-serif";

const MIRRORED = 6; // (the layer of what the floor's mirror shows, on the weaker machines)
// Light a picture for the screen was made of, from its colours.
const UNDEVELOPED = `
      vec3 undeveloped(vec3 c) {
        c = mix(pow((c + 0.055) / 1.055, vec3(2.4)), c / 12.92, step(c, vec3(0.04045)));
        vec3 a = 1.0 - 0.983729 * c, b = 0.0245786 - 0.4329510 * c;
        return (sqrt(max(b * b + 4.0 * a * (0.000090537 + 0.238081 * c), 0.0)) - b) / (2.0 * a) * 0.6 / toneMappingExposure;
      }`;
// (What shows through and has two sides is drawn twice over, back and front, each with a shader of its own: once will do.)
const once = root => root.traverse(o => o.material && [o.material].flat().forEach(m => m.transparent && m.side === THREE.DoubleSide && (m.forceSinglePass = true)));

const itemOf = id => sections.flatMap(s => s.items ?? []).find(item => item.id === id);

export function buildSetup() {
  const lowPower = isLow;
  const group = new THREE.Group();
  // What the telescope can tell by name: where it stands (metres from this building's face), how tall.
  const SWORD_SCALE = 1.35;
  const SIGHTS = [
    ['Empire State Building', 782, 46, 443],
    ['One World Trade Center', 5348, 172, 541],
    ['Chrysler Building', 51, -546, 319],
    ['One Vanderbilt', 40, -242, 427],
    ['Bank of America Tower', 56, 333, 366],
    ['Grand Central Terminal', 49, -344, 46],
    ['30 Hudson Yards', 845, 1453, 395],
    ['Madison Square Garden', 896, 735, 45],
    ['Flatiron Building', 1661, -57, 88],
    ['MetLife Tower, Madison Square', 1546, -213, 213],
    ['The New York Times Building', 220, 786, 319],
    ['Macy’s, Herald Square', 686, 422, 51],
    ['Bryant Park', 178, 177, 2],
    ['Biblioteca Pública de Nova Iorque', 178, 50, 35],
    ['Times Square', 63, 573, 169],
    ['Escritório em frente, ainda com luz', 51.7, -207.5, 0, 0.1] // (last: at what height above our floor it is)
  ];
  const kit = makeKit();
  const { mats, std, basic, tex } = kit;

  const room = new THREE.Group();
  room.scale.setScalar(1 / U);
  group.add(room);
  const mesh = (parent, geometry, material, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };

  // The walls: smooth lacquered panels, light all round and dark behind the places to work.
  // (Satin lacquer: no grain, no marks.)
  const lacquer = { metalness: 0 };
  const panelLight = std({ color: '#85898f', roughness: 0.55, ...lacquer });
  const panelDark = std({ color: '#24272c', roughness: 0.5, ...lacquer });
  const plaster = std({ color: '#9b9ca0', metalness: 0, roughness: 0.95 });
  [panelLight, panelDark, plaster].forEach(m => (m.userData.kind = 'panel'));

  // --- The pieces that don't depend on the room's size ---------------------------------------------------------
  const desktop = makeDesktopScreen(M(MAIN.width), M(MAIN.height), M(MAIN.curve));
  const desk = buildDesk(kit, tex(desktop.texture));
  bakeGroup(desk.still);
  [desk.main, desk.left, desk.right].forEach(m => bakeGroup(m.userData.body));
  room.add(desk.root);
  const pinboard = buildPinboard(kit, { step: P, y: 2.36 });
  bakeGroup(pinboard.still);
  pinboard.root.position.z = 0.022;
  room.add(pinboard.root);
  const servers = buildServers(kit);
  bakeGroup(servers.still);
  room.add(servers.root);
  const core = buildReactor(kit, 2.8 * ROOM_HIGH);
  bakeGroup(core.still);
  room.add(core.root);
  const cell = buildWorkcell(kit);
  cell.root.rotation.y = Math.PI / 2;
  room.add(cell.root);
  const holo = buildHoloTable(kit);
  bakeGroup(holo.still);
  room.add(holo.root);
  // (The chair moves in room units.)
  const chair = new THREE.Group();
  const seat = buildChair(kit);
  bakeGroup(seat);
  seat.scale.setScalar(1 / U);
  chair.add(seat);
  chair.position.set(0, 0, 0.44);
  group.add(chair);

  // The guide robot's round: a loop with room all the way, and what it says at each stop.
  const half = ROOM_HALF * U;
  const rover = buildRover(kit, [
    { x: -half + 1.42, z: P * 3, stop: { sign: 'bancada', title: 'Bancada', go: 'Dois braços robóticos que nunca param. Vem ver.', text: 'Aqui montam-se as tecnologias que o Ricardo usa. Clica num braço.', face: Math.PI / 2 } },
    { x: -half + 1.75, z: P * 3.8 },
    { x: -half + 1.65, z: P * 5.2 },
    { x: -half + 1.2, z: P * 6, stop: { sign: 'areas', title: 'O que faz', go: 'Três áreas, da ideia ao produto no ar.', text: 'Interfaces e 3D, software e dados, IA e automação. Abre um cartão.', face: Math.PI / 2 } },
    { x: -half + 1.75, z: P * 5.1 },
    { x: -half + 2.5, z: P * 4.45 },
    { x: P * 0.3, z: P * 4.25 },
    { x: P * 0.75, z: P * 3.45, stop: { sign: 'projetos', title: 'Projetos', go: 'O melhor da sala, em holograma.', text: 'Passa de projeto nos botões da mesa e carrega em abrir.', face: -Math.PI / 2 } },
    { x: P * 0.75, z: P * 2.3 },
    { x: P * 1.45, z: P * 1.55 },
    { x: P * 1.95, z: P * 1.32, stop: { sign: 'servidores', title: 'Servidores', go: 'A parte que ninguém vê e de que tudo depende.', text: 'APIs, bases de dados e contentores. Clica para abrir o armário.', face: -Math.PI / 5 } },
    { x: P * 1.3, z: P * 1.75 },
    { x: 0, z: P * 1.8, stop: { sign: 'computador', title: 'Computador', go: 'Onde o Ricardo passa os dias.', text: 'Está ligado e podes mexer. Clica no ecrã do meio.', face: 0 } },
    { x: -P * 1.1, z: P * 1.95, stop: { sign: 'nucleo', title: 'Núcleo', go: 'Como nasce um projeto, passo a passo.', text: 'Seis anéis, seis passos: de ouvir a acompanhar. Clica para o ligar.', face: 0.55 } }
  ]);
  bakeGroup(rover.still);
  rover.wheels.forEach(w => bakeGroup(w));
  room.add(rover.root);

  // Soft dark under whatever stands on the floor.
  const shade = tex(
    canvasTexture(128, 128, (g, w) => {
      const s = g.createRadialGradient(w / 2, w / 2, 4, w / 2, w / 2, w / 2);
      s.addColorStop(0, 'rgba(0,0,0,0.85)');
      s.addColorStop(0.55, 'rgba(0,0,0,0.5)');
      s.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = s;
      g.fillRect(0, 0, w, w);
    })
  );
  const shadeMaterial = basic({ map: shade, transparent: true, depthWrite: false });
  shadeMaterial.userData.shade = true;
  const under = (parent, w, d, x = 0, z = 0) => {
    const m = mesh(parent, new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), shadeMaterial, x, 0.002, z);
    m.renderOrder = 1;
    m.layers.set(5);
    return m;
  };
  under(desk.root, 3.2, 1.7, 0, 0.5);
  under(servers.root, 1.05, 1.3);
  under(core.root, 1.5, 1.5);
  under(cell.root, 3.1, 1.6, 0, 0.45);
  under(holo.root, 1.5, 1.5);
  under(seat, 0.95, 0.95);
  under(rover.root, 0.95, 1.2);

  // --- The sofa, facing the TV (+z) -------------------------------------------------------------------------------
  const SOFA_W = SOFA_SIZE.width;
  const sofa = buildSofa(kit);
  bakeGroup(sofa);
  room.add(sofa);
  under(sofa, 2.7, 1.6, 0, 0.5);
  // The remote, on the arm at the right hand of whoever sits there.
  const remote = new THREE.Group();
  remote.position.set(-(SOFA_W / 2 - 0.095), SOFA_SIZE.arm + 0.006, 0.74);
  remote.rotation.y = Math.PI - 0.12;
  sofa.add(remote);
  {
    const { remote: body } = buildRemote();
    body.scale.setScalar(2.8);
    body.rotation.x = -Math.PI / 2;
    body.position.y = 0.0088;
    remote.add(body);
    const aim = mesh(remote, new THREE.BoxGeometry(0.1, 0.06, 0.21), mats.black, 0, 0.03, 0);
    aim.visible = false;
  }

  // --- Lit walnut shelves: the three areas of competence ----------------------------------------------------------------
  // Against the left wall, facing +x (built facing +z, then turned).
  const SHELF_W = 2.826;
  const BAY = (SHELF_W - 0.036) / 3;
  const shelves = new THREE.Group();
  shelves.rotation.y = Math.PI / 2;
  room.add(shelves);
  const plaque = (item, w = 0.5, h = 0.19) => {
    const map = tex(
      canvasTexture(768, Math.round((768 * h) / w), (g, cw, ch) => {
        g.fillStyle = '#000';
        g.fillRect(0, 0, cw, ch);
        g.fillStyle = '#7fe3ff';
        g.fillRect(0, 10, 6, ch - 20);
        g.font = `600 26px ${MONO}`;
        g.fillText(item.meta.toUpperCase(), 34, 46, cw - 50);
        g.fillStyle = '#ffffff';
        g.font = `600 58px ${SANS}`;
        g.fillText(item.title, 32, 114, cw - 50);
        g.fillStyle = '#ffc88a';
        g.font = `500 26px ${MONO}`;
        let x = 34;
        let y = 168;
        (item.tags ?? []).forEach(tag => {
          const tw = g.measureText(tag).width + 26;
          if (x + tw > cw - 10) (x = 34), (y += 40);
          if (y < ch - 4) g.fillText(tag, x, y);
          x += tw;
        });
      })
    );
    map.anisotropy = 8;
    return new THREE.Mesh(new THREE.PlaneGeometry(w, h), basic({ ...glowParams, map, side: THREE.DoubleSide }));
  };
  const niches = [];
  const movement = buildMovement(kit);
  const themes = []; // (each: the sign over the thing, and the card the thing turns into)
  const spinners = [];
  let portrait = null;
  {
    const S = new THREE.Group();
    shelves.add(S);
    const D = 0.42;
    mesh(S, block(SHELF_W, 0.1, D, 0.006), mats.dark, 0, 0.05, D / 2 + 0.03);
    mesh(S, block(SHELF_W, 0.045, D, 0.004), mats.walnut, 0, 2.38, D / 2 + 0.03);
    mesh(S, block(SHELF_W, 2.3, 0.02, 0.002), mats.walnut, 0, 1.25, 0.04);
    [0, 1, 2, 3].forEach(k => mesh(S, block(0.036, 2.26, D, 0.003), mats.walnut, -SHELF_W / 2 + 0.018 + k * BAY, 1.23, D / 2 + 0.03));
    [0, 1, 2].forEach(k => {
      const x = (k - 1) * BAY;
      mesh(S, block(BAY - 0.036, 0.03, D, 0.003), mats.walnut, x, 0.69, D / 2 + 0.03);
      mesh(S, block(BAY - 0.036, 0.026, D - 0.03, 0.003), mats.walnut, x, 1.62, D / 2 + 0.02);
      // Light let into the underside of each shelf.
      [1.604, 2.354].forEach(y => mesh(S, block(BAY - 0.12, 0.004, 0.012, 0.001), mats.warm, x, y, D - 0.03));
      mesh(S, block(BAY - 0.12, 0.004, 0.008, 0.001), mats.warm, x, 0.71, 0.06);
      // What it holds: a metal stand under a thing that turns.
      mesh(S, turned([[0, 0], [0.13, 0], [0.135, 0.005], [0.125, 0.03], [0.1, 0.035], [0, 0.035]], 56), mats.shell, x, 0.705, 0.25);
      mesh(S, ringOf(0.112, 0.106, 0.004, 0.0006, 56), mats.cyan, x, 0.739, 0.25);
      const thing = new THREE.Group();
      thing.position.set(x, 0.96, 0.25);
      shelves.add(thing);
      spinners.push(thing);
      const sign = plaque(AREAS[k], 0.62, 0.225);
      sign.position.set(x, 1.4, 0.36);
      shelves.add(sign);
      const card = buildCard(kit, shelves, AREAS[k], { size: [0.62, 0.8] });
      card.root.position.set(x, 1.16, 0.4);
      themes.push({ sign, card });
      const aim = mesh(shelves, new THREE.BoxGeometry(BAY - 0.08, 0.88, 0.36), mats.black, x, 1.15, 0.26);
      aim.visible = false;
      niches.push(aim);
    });
    // On the upper shelves: books, a clock that shows its works.
    const books = buildBooks(kit);
    books.position.set(-BAY - BAY / 2 + 0.09, 1.633, 0.24);
    shelves.add(books);
    movement.root.position.set(0, 1.633, 0.25);
    shelves.add(movement.root);
    // And Ricardo's portrait, framed (portrait.js), with its own soft shadow on the board.
    portrait = buildPortrait(kit, '/textures/retrato.webp');
    portrait.position.set(BAY, 1.633, 0.3);
    portrait.rotation.y = 0.06;
    shelves.add(portrait);
    const beneath = mesh(shelves, new THREE.PlaneGeometry(0.46, 0.26).rotateX(-Math.PI / 2), shadeMaterial, BAY, 1.6336, 0.25);
    beneath.castShadow = false;
    beneath.renderOrder = 1;
    bakeGroup(S);

    // 1. An interface in layers: panes of glass, each with its part of the page let into it.
    const glassy = std({ color: '#9fd8ee', metalness: 0, roughness: 0.05, transparent: true, opacity: 0.16, depthWrite: false });
    for (let k = 0; k < 4; k++) {
      const z = (k - 1.5) * 0.045;
      const y = (k - 1.5) * 0.012;
      mesh(spinners[0], block(0.32, 0.2, 0.005, 0.002), glassy, 0, y, z);
      [-1, 1].forEach(s => mesh(spinners[0], block(0.326, 0.005, 0.008, 0.0015), mats.alu, 0, y + s * 0.1, z));
      [-1, 1].forEach(s => mesh(spinners[0], block(0.005, 0.2, 0.008, 0.0015), mats.alu, s * 0.161, y, z));
      if (k === 0) for (let r = 0; r < 7; r++) mesh(spinners[0], block(0.07 + ((r * 5) % 4) * 0.04, 0.006, 0.002, 0.0006), r % 3 ? mats.cyan : mats.orange, -0.05 + ((r * 3) % 4) * 0.012, 0.075 - r * 0.023 + y, z + 0.003);
      if (k === 1) for (let r = 0; r < 6; r++) mesh(spinners[0], block(0.082, 0.066, 0.003, 0.003), r === 4 ? mats.orange : mats.dark, -0.1 + (r % 3) * 0.1, 0.042 - Math.floor(r / 3) * 0.084 + y, z + 0.003);
      if (k === 2) (mesh(spinners[0], block(0.28, 0.018, 0.003, 0.002), mats.cyan, 0, 0.076 + y, z + 0.003), mesh(spinners[0], block(0.07, 0.13, 0.003, 0.002), mats.titan, -0.105, -0.012 + y, z + 0.003), mesh(spinners[0], block(0.19, 0.08, 0.003, 0.002), mats.titan, 0.045, 0.013 + y, z + 0.003));
      if (k === 3) (mesh(spinners[0], ringOf(0.03, 0.025, 0.003, 0.0006, 36).rotateX(Math.PI / 2), mats.cyan, 0.09, 0.02 + y, z + 0.002), mesh(spinners[0], block(0.1, 0.014, 0.003, 0.002), mats.white, -0.07, 0.04 + y, z + 0.003), mesh(spinners[0], block(0.06, 0.022, 0.003, 0.004), mats.orange, -0.09, -0.03 + y, z + 0.003));
    }
    // 2. A server blade: board, memory, finned heat pipes, drives, connectors.
    const B = new THREE.Group();
    B.rotation.x = 0.55;
    spinners[1].add(B);
    const board = std({ color: '#0e3a2c', metalness: 0.15, roughness: 0.55 });
    mesh(B, block(0.4, 0.004, 0.24, 0.001), board, 0, 0, 0);
    mesh(B, block(0.42, 0.034, 0.006, 0.001), mats.alu, 0, 0.012, 0.123);
    [-1, 1].forEach(s => mesh(B, block(0.004, 0.034, 0.25, 0.001), mats.alu, s * 0.208, 0.012, 0));
    [-0.075, 0.075].forEach(x => {
      mesh(B, block(0.07, 0.005, 0.07, 0.001), mats.copper, x, 0.006, -0.02);
      for (let k = 0; k < 16; k++) mesh(B, block(0.0014, 0.026, 0.07, 0.0004), mats.alu, x - 0.034 + k * 0.0045, 0.02, -0.02);
      [-0.015, 0.015].forEach(z => mesh(B, axle(0.003, 0.078, 0.0008, 14), mats.copper, x, 0.028, -0.02 + z));
    });
    for (let k = 0; k < 12; k++) {
      const x = (k < 6 ? -0.18 : 0.125) + (k % 6) * 0.0105;
      mesh(B, block(0.003, 0.028, 0.11, 0.0006), k % 2 ? mats.black : board, x, 0.017, -0.02);
      mesh(B, block(0.0034, 0.004, 0.1, 0.0006), k % 3 ? mats.gold : mats.cyan, x, 0.032, -0.02);
    }
    for (let k = 0; k < 4; k++) (mesh(B, block(0.082, 0.024, 0.05, 0.002), mats.titan, -0.145 + k * 0.097, 0.015, 0.09), mesh(B, block(0.006, 0.004, 0.002, 0.0005), k === 2 ? mats.orange : mats.cyan, -0.115 + k * 0.097, 0.02, 0.127));
    for (let k = 0; k < 14; k++) mesh(B, disc(0.0036, 0.011, 0.0008, 14), k % 4 ? mats.alu : mats.black, -0.18 + k * 0.0275, 0.002, -0.095);
    // 3. A processor, opened: substrate, contacts, die with its blocks, the lid lifted off.
    const C = new THREE.Group();
    C.rotation.x = 0.6;
    spinners[2].add(C);
    mesh(C, block(0.22, 0.007, 0.22, 0.002), board, 0, 0, 0);
    const pin = new THREE.BoxGeometry(0.004, 0.006, 0.004).translate(0, 0.003, 0);
    const pins = new THREE.InstancedMesh(pin, mats.gold, 24 * 24);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < 576; i++) pins.setMatrixAt(i, m4.makeTranslation(-0.0978 + (i % 24) * 0.0085, -0.0092, -0.0978 + Math.floor(i / 24) * 0.0085));
    C.add(pins);
    const die = tex(
      canvasTexture(512, 512, (g, w) => {
        g.fillStyle = '#26303f';
        g.fillRect(0, 0, w, w);
        for (let i = 0; i < 260; i++) {
          const f = k => ((Math.sin((i + 1) * k) * 43758.5) % 1 + 1) % 1;
          g.fillStyle = `hsl(${190 + f(12.9) * 150}, ${30 + f(4.1) * 40}%, ${22 + f(7.7) * 34}%)`;
          g.fillRect(f(3.3) * w, f(9.1) * w, 8 + f(5.5) * 70, 6 + f(6.6) * 46);
        }
        g.strokeStyle = 'rgba(255,220,150,0.5)';
        for (let i = 0; i <= 8; i++) g.strokeRect((i * w) / 8, 0, 0.1, w), g.strokeRect(0, (i * w) / 8, w, 0.1);
      })
    );
    mesh(C, block(0.09, 0.006, 0.09, 0.0008), mats.dark, 0, 0.006, 0);
    mesh(C, new THREE.PlaneGeometry(0.088, 0.088).rotateX(-Math.PI / 2), std({ color: '#ffffff', map: die, metalness: 0.75, roughness: 0.22 }), 0, 0.0092, 0);
    for (let k = 0; k < 20; k++) mesh(C, block(0.007, 0.004, 0.004, 0.0008), k % 3 ? mats.black : mats.copper, (k < 10 ? -1 : 1) * 0.082, 0.005, -0.08 + (k % 10) * 0.0178);
    const lid = new THREE.Shape();
    lid.moveTo(-0.075, -0.075);
    [[0.075, -0.075], [0.075, 0.06], [0.06, 0.075], [-0.075, 0.075]].forEach(([x, y]) => lid.lineTo(x, y));
    lid.closePath();
    mesh(C, plate(lid, 0.008, 0.0016).rotateX(-Math.PI / 2), mats.alu, 0, 0.075, 0);
    spinners.forEach(s => bakeGroup(s));
  }
  // Drawers below, two under each area, with its tools in them.
  const shelfDrawers = buildDrawers(kit, shelves, [['ecras', 'esbocos'], ['discos', 'cabos'], ['ferramentas', 'memoria']].flatMap((pair, k) => pair.map((holds, i) => ({ id: `gaveta-${holds}`, x: (k - 1) * BAY, y: i ? 0.25 : 0.53, z: 0.445, width: BAY - 0.045, height: 0.27, depth: 0.37, holds }))));
  under(shelves, 3.3, 1.1, 0, 0.3);

  // --- The front wall's things (facing -z): TV over a console, the door, the contact panel --------
  const FOOT = 0.07;
  const TALL = ROOM_HIGH * U - FOOT - 0.05;
  const front = new THREE.Group();
  front.rotation.y = Math.PI; // (built facing +z: +x here is the room's -x)
  room.add(front);
  const tv = tvScreen();
  const TV_W = 2.2;
  const TV_H = (TV_W * 9) / 16;
  const TV_X = -P / 2;
  const TV_Y = 1.56;
  const tvLed = basic({ color: '#ff3b30', toneMapped: false });
  const tvPanel = mesh(front, new THREE.PlaneGeometry(TV_W, TV_H), basic({ map: tex(tv.texture), toneMapped: false, transparent: true, premultipliedAlpha: true }), TV_X, TV_Y, 0.0608);
  const tvFilm = mesh(front, tvPanel.geometry, basic({ map: tv.picture, toneMapped: false }), TV_X, TV_Y, 0.0602);
  tvFilm.visible = false;
  const tvSet = new THREE.Group();
  front.add(tvSet);
  tvSet.add(tvPanel, tvFilm);
  {
    const F = new THREE.Group();
    front.add(F);
    const set = new THREE.Group();
    tvSet.add(set);
    mesh(set, block(TV_W + 0.016, TV_H + 0.016, 0.02, 0.004), mats.black, TV_X, TV_Y, 0.05);
    mesh(set, block(TV_W + 0.022, TV_H + 0.022, 0.008, 0.003), mats.alu, TV_X, TV_Y, 0.044);
    mesh(set, block(1.1, 0.6, 0.03, 0.01), mats.dark, TV_X, TV_Y, 0.025);
    bakeGroup(set);
    // The wall behind it: two smooth walnut panels, grain upright, each to a square of the grid.
    [-1, 1].forEach(side => {
      const g = block(P - GAP, TALL, 0.026, 0.0025);
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i));
      mesh(F, g, mats.walnut, TV_X + (side * P) / 2, FOOT + TALL / 2, 0.013);
    });
    // The console, hung on the wall.
    const LONG = P * 2 - GAP;
    [0.317, 0.563].forEach(y => mesh(F, block(LONG, 0.014, 0.4, 0.003), mats.walnut, TV_X, y, 0.23));
    mesh(F, block(LONG, 0.26, 0.014, 0.003), mats.walnut, TV_X, 0.44, 0.037);
    [-1, -0.5, 0, 0.5, 1].forEach(k => mesh(F, block(0.018, 0.26, 0.392, 0.003), mats.walnut, TV_X + (k * (LONG - 0.018)) / 2, 0.44, 0.226));
    mesh(F, block(P * 2 - GAP, 0.02, 0.42, 0.004), mats.blackGlass, TV_X, 0.58, 0.235);
    mesh(F, block(P * 2 - 0.1, 0.005, 0.006, 0.001), mats.warm, TV_X, 0.306, 0.4);
    // Soundbar: woven cloth, metal ends.
    mesh(F, axle(0.036, 0.95, 0.004, 36), mats.weave, TV_X, 0.63, 0.13);
    [-1, 1].forEach(s => mesh(F, axle(0.0372, 0.02, 0.003, 36), mats.alu, TV_X + s * 0.48, 0.63, 0.13));
    bakeGroup(F);
    mesh(tvSet, disc(0.004, 0.002, 0.0004, 14).rotateX(Math.PI / 2), tvLed, TV_X + TV_W / 2 - 0.03, TV_Y - TV_H / 2 - 0.0035, 0.0605).userData.live = true;

  }
  const tvDrawers = buildDrawers(kit, front, ['jogo', 'som', 'ligacoes', 'cadernos'].map((holds, i) => ({ id: `gaveta-${holds}`, x: TV_X + ((i - 1.5) * P) / 2, y: 0.44, z: 0.434, width: P / 2 - 0.007, height: 0.236, depth: 0.37, holds })));
  // Over the TV: a black ninjatō on its mount.
  const ninjato = buildNinjato(kit);
  ninjato.root.position.set(TV_X, 2.68, 0.026);
  ninjato.root.scale.setScalar(SWORD_SCALE);
  front.add(ninjato.root);
  const swordSpot = ninjato.sword;
  // To the left of the TV: Lusora's mark, projected.
  const lusora = itemOf('lusora-produto');
  const mark = buildMark(kit, lusora);
  mark.root.position.set(-P * 2, 0, 0.36);
  front.add(mark.root);
  under(mark.root, 0.7, 0.7, 0, 0);
  // Out on the balcony, at its left corner: a telescope.
  const telescope = buildTelescope(kit);
  room.add(telescope.root);
  under(telescope.root, 1.1, 1.1, 0, 0);
  // At its other end, an olive tree; and under the TV, beside the soundbar, a small snake plant.
  const olive = buildOlive(kit);
  room.add(olive.root);
  under(olive.root, 0.85, 0.85, 0, 0);
  const snake = buildSnakePlant(kit);
  snake.root.position.set(TV_X + 0.8, 0.59, 0.24);
  front.add(snake.root);
  // On the floor to the right of the desk, the bin.
  const bin = buildBin(kit);
  bin.root.position.set(1.82, 0, 0.46);
  room.add(bin.root);
  under(bin.root, 0.46, 0.46, 0, 0);
  // The door: one smooth leaf in a thin black frame, a long pull on the side it opens from, a line of light over it.
  const DOOR_X = P;
  const contact = new THREE.Group();
  const plate1 = new THREE.Group();
  contact.add(plate1);
  let panel = null;
  {
    const F = new THREE.Group();
    front.add(F);
    [-1, 1].forEach(s => mesh(F, block(0.045, 2.36, 0.07, 0.004), mats.black, DOOR_X + s * 0.5, 1.18, 0.035));
    mesh(F, block(1.045, 0.045, 0.07, 0.004), mats.black, DOOR_X, 2.3375, 0.035);
    mesh(F, block(0.945, 2.3, 0.04, 0.003), panelDark, DOOR_X, 1.158, 0.03);
    mesh(F, block(0.93, 0.005, 0.006, 0.001), mats.warm, DOOR_X, 2.311, 0.062);
    mesh(F, axle(0.011, 1.1, 0.003, 24).rotateZ(Math.PI / 2), mats.alu, DOOR_X + 0.4, 1.12, 0.1);
    [0.68, 1.56].forEach(y => mesh(F, axle(0.007, 0.05, 0.001, 18).rotateY(Math.PI / 2), mats.alu, DOOR_X + 0.4, y, 0.075));
    // The contact panel beside it, in the middle of its square of the wall.
    front.add(contact);
    contact.position.set(P * 2, 1.5, 0);
    mesh(plate1, block(0.5, 0.84, 0.02, 0.006), mats.alu, 0, 0, 0.032);
    mesh(plate1, block(0.49, 0.83, 0.012, 0.004), mats.blackGlass, 0, 0, 0.038);
    bakeGroup(plate1);
    bakeGroup(F);
    panel = buildContact(kit, contact);
    mesh(contact, new THREE.BoxGeometry(0.52, 0.86, 0.06), mats.black, 0, 0, 0.03).visible = false;
  }

  // Who the core stands for.

  // --- The room itself, rebuilt to fit the window -------------------------------------------------------------------------
  const lighting = { ceiling: 1, level: { ceiling: 1, lamps: [] } };
  const opened = { vidro: 0, varanda: 0 };
  let dim = 0;
  let slid = 0;
  let plainFloor = lowPower;
  const floorMaterial = std({ color: '#a6a9ae', metalness: 0.05, roughness: 0.5, ...kit.surface('floor', 0.4, { normal: 0.06 }) });
  floorMaterial.userData.kind = 'stone';
  const smart = std({ color: '#0d1620', metalness: 0, roughness: 0.7, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide });
  // Outside: New York at night, 70 floors below, looking down 5th Avenue.
  const DEEP_M = (ROOM_DEPTH - ROOM_FRONT) * U;
  const city = buildCity({ front: ROOM_HALF * U + 0.2, middle: DEEP_M / 2, hole: { z0: P, z1: DEEP_M - P, top: ROOM_HIGH * U + 0.17 }, lowPower });
  room.add(city.root);
  // The balcony's small warm lights, and what they throw on the deck.
  const porch = basic({ color: '#ffcf96', toneMapped: false });
  const pools = basic({
    ...glowParams,
    map: tex(
      canvasTexture(128, 128, (g, w) => {
        const s = g.createRadialGradient(w / 2, w / 2, 2, w / 2, w / 2, w / 2);
        [[0, 0.5], [0.25, 0.34], [0.55, 0.11], [1, 0]].forEach(([at, v]) => s.addColorStop(at, `rgba(255,205,150,${v})`));
        g.fillStyle = '#000';
        g.fillRect(0, 0, w, w);
        g.fillStyle = s;
        g.fillRect(0, 0, w, w);
      })
    )
  });
  pools.color.setScalar(0.22);
  // Light falling down the walls from the line round the ceiling, and round the long lights.
  const fade = (w, h, stops, side) =>
    tex(
      canvasTexture(w, h, (g, cw, ch) => {
        const s = side ? g.createLinearGradient(0, 0, cw, 0) : g.createLinearGradient(0, 0, 0, ch);
        stops.forEach(([at, v]) => s.addColorStop(at, `rgb(${v},${v},${v})`));
        g.fillStyle = s;
        g.fillRect(0, 0, cw, ch);
      })
    );
  const wash = basic({ ...glowParams, map: fade(4, 256, [[0, 200], [0.06, 130], [0.2, 72], [0.5, 26], [1, 0]]) });
  const halo = basic({ ...glowParams, map: fade(256, 4, [[0, 0], [0.3, 18], [0.45, 70], [0.55, 70], [0.7, 18], [1, 0]], true) });
  const downlight = basic({ color: '#fff3df', toneMapped: false });
  const strips = basic({ color: '#eaf6ff', toneMapped: false });
  smart.userData.kind = 'glass';
  // (Clear, it is all but unseen, and yet lit like the rest over half the picture. On the weaker machines it has the
  // colour that comes to, until it is darkened.)
  const still = basic({ color: '#232729', transparent: true, opacity: 0.05, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  still.userData.kind = 'glass';
  const wall = { group: null, half: 0, depth: 0, height: 0, obstacles: [], mirror: null, switches: [], glass: [], panes: [], rails: [], door: null, doorway: [0, 0], closed: null, half0: 0 };
  const rest = {};
  const lights = new THREE.Group();
  group.add(lights);
  const hemi = new THREE.HemisphereLight('#dfeaf5', '#3a342e', 0.5);
  const sun = new THREE.DirectionalLight('#93a9d6', 0.16); // (what comes in from the night)
  const over = [0, 1].map(() => new THREE.PointLight('#fff2e0', 0.9, 3.4, 1.5));
  const spot = new THREE.SpotLight('#ffffff', 1.6, 2, 0.95, 0.6, 1.6);
  const coreGlow = new THREE.PointLight('#5fd0ff', 0.5, 1.2, 1.8);
  const tvGlow = new THREE.PointLight('#7fb7ff', 0, 1, 2);
  lights.add(hemi, sun, sun.target, ...over, spot, spot.target, coreGlow, tvGlow);
  if (!lowPower) {
    spot.castShadow = true;
    spot.shadow.mapSize.set(1024, 1024);
    spot.shadow.camera.near = 0.1;
    spot.shadow.camera.far = 1.7;
    spot.shadow.bias = -0.0004;
    spot.shadow.normalBias = 0.002;
    spot.shadow.radius = 4;
  }

  // --- What the sword can break ---------------------------------------------------------------------------------------------------
  let clock = 0;
  city.root.userData.spared = ninjato.root.userData.spared = true;
  const wreck = buildWreck(kit, room, { elsewhere: [chair], roaming: () => [rover.root, ...cell.arms.map(arm => arm.root)] });
  const breakables = buildBreakables({ wreck, desk, tv, tvSet, tvPanel, servers, core, cell, holo, rover, chair, sofa, remote, contact, plate: plate1, mark, telescope, olive, snake, bin, pinboard, clock: movement.root, portrait, spinners, areas: AREAS, lighting, now: () => clock });

  // The polished floor's mirror: blurred, stronger at a glancing look, broken up by the floor's own wear.
  // (On the weaker machines a smaller picture, taken every other frame, without what is too small to tell in it; and
  // taken as though for the screen, so that nothing needs a second shader of its own just for this. The mirror then
  // undoes what the screen's colours went through: three's ACES curve, but for its two mixing matrices.)
  const TAPS = byTier(30, 14, 14);
  const mirrorShader = {
    name: 'FloorMirror',
    uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, tWear: { value: null }, uScan: { value: 0 }, uTop: { value: 0 } },
    vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vWorld;
      void main() { vUv = textureMatrix * vec4(position, 1.0); vWorld = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform sampler2D tDiffuse; uniform sampler2D tWear; uniform float uScan; uniform float uTop; varying vec4 vUv; varying vec3 vWorld;${isHigh ? '' : UNDEVELOPED}
      void main() {
        if (uTop - vWorld.y > uScan) discard;
        float there = smoothstep(0.0, 0.7, uScan - uTop + vWorld.y);
        vec2 uv = vUv.xy / vUv.w;
        float wear = texture2D(tWear, vWorld.xz * 1.54).g;
        float d = distance(cameraPosition, vWorld);
        vec2 r = vec2(0.0045, 0.0085) * (0.5 + wear) / (0.45 + d);
        vec3 sum = vec3(0.0);
        for (int i = 0; i < ${TAPS}; i++) {
          float a = float(i) * 2.39996;
          sum += min(${isHigh ? '' : 'undeveloped'}(texture2D(tDiffuse, uv + vec2(cos(a), sin(a)) * sqrt((float(i) + 0.5) / ${TAPS}.0) * r * 2.2).rgb), vec3(3.0));
        }
        vec3 look = normalize(cameraPosition - vWorld);
        float f = 0.1 + 0.62 * pow(1.0 - max(look.y, 0.0), 3.0);
        gl_FragColor = vec4(sum / ${TAPS}.0 * f * (1.15 - wear * 0.6) * there, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  };

  // Whether the glass wall is in the picture (mirrored: in what the floor gives back). Seen from inside, the city can
  // be nowhere else; from the balcony it is all round.
  const [wayOut, view, onto, corner] = [new THREE.Box3(), new THREE.Frustum(), new THREE.Matrix4(), new THREE.Vector3()];
  const seesOut = (camera, mirrored = false) => {
    if (!wall.half) return true;
    const W = wall.half * U;
    if (room.worldToLocal(corner.setFromMatrixPosition(camera.matrixWorld)).x > W - 0.4) return true;
    wayOut.makeEmpty();
    for (const x of [W - 0.05, W + 0.3]) for (const y of [-0.05, wall.height * U + 0.05]) for (const z of [P - 0.1, wall.depth * U - P + 0.1]) wayOut.expandByPoint(room.localToWorld(corner.set(x, mirrored ? -y : y, z)));
    return view.setFromProjectionMatrix(onto.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)).intersectsBox(wayOut);
  };
  const fitWall = (halfUnits, frontUnits = 3.15, ceilingUnits = 1) => {
    if (Math.abs(halfUnits - wall.half) < 1e-3 && Math.abs(frontUnits - wall.depth) < 1e-3 && Math.abs(ceilingUnits - wall.height) < 1e-3) return;
    Object.assign(wall, { half: halfUnits, depth: frontUnits, height: ceilingUnits });
    if (wall.group) {
      wreck.forget(wall.group);
      room.remove(wall.group);
      wall.group.traverse(o => o.isMesh && o.geometry.dispose());
      wall.mirror?.dispose();
    }
    const W = halfUnits * U;
    const F = frontUnits * U;
    const H = ceilingUnits * U;
    const G = new THREE.Group();
    wall.group = G;
    room.add(G);
    const S = new THREE.Group();
    G.add(S);
    const put = (geometry, material, x, y, z) => mesh(S, geometry, material, x, y, z);

    // Floor: polished concrete in slabs, jointed on the room's grid.
    const floor = mesh(G, new THREE.PlaneGeometry(W * 2, F).rotateX(-Math.PI / 2), floorMaterial, 0, 0, F / 2);
    const uv = floor.geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * W * 2, uv.getY(i) * F);
    floor.receiveShadow = true;
    if (!plainFloor) {
      const mirror = new Reflector(new THREE.PlaneGeometry(W * 2, F), { textureWidth: byTier(768, 512, 512), textureHeight: byTier(432, 288, 288), multisample: isHigh ? 4 : 0, clipBias: 0.002, shader: mirrorShader });
      if (!isHigh) mirror.getRenderTarget().texture.type = THREE.UnsignedByteType;
      Object.assign(mirror.material, { ...glowParams, toneMapped: true });
      // (Reflector copies the uniforms: these two are shared.)
      Object.assign(mirror.material.uniforms, { uScan: scanUniforms.uScan, uTop: scanUniforms.uTop });
      mirror.material.uniforms.tWear.value = floorMaterial.roughnessMap;
      mirror.rotation.x = -Math.PI / 2;
      mirror.position.set(0, 0.0012, F / 2);
      mirror.renderOrder = 2;
      mirror.layers.set(5);
      // (Its camera wants the plain matrix, not the one that shares the depth buffer with the city.)
      const reflect = mirror.onBeforeRender;
      const shared = new THREE.Matrix4();
      let turn = false;
      mirror.onBeforeRender = function (renderer, scene, camera) {
        // (Coming in: nothing stands on the floor yet, then every other picture of it will do.)
        if (scanned && (scanUniforms.uScan.value < -5 || (turn = !turn))) return;
        if (!isHigh) {
          if (!scanned && (turn = !turn)) return;
          const picture = this.getRenderTarget();
          if (!picture.isXRRenderTarget) {
            // (Its colours told only once the card has made room for it, or the card would convert them as well.)
            renderer.initRenderTarget(picture);
            picture.isXRRenderTarget = true;
            picture.texture.colorSpace = renderer.outputColorSpace;
          }
          this.getReflectionCamera(camera).layers.set(MIRRORED);
          city.mirror(true);
        }
        shared.copy(camera.projectionMatrix);
        unshareDepth(camera.projectionMatrix);
        const { visible } = city.root;
        city.root.visible = seesOut(camera, true) && city.lit();
        // (Where everything is has just been worked out for the picture this one is part of.)
        const { matrixWorldAutoUpdate } = scene;
        scene.matrixWorldAutoUpdate = false;
        reflect.call(this, renderer, scene, camera);
        scene.matrixWorldAutoUpdate = matrixWorldAutoUpdate;
        city.root.visible = visible;
        city.mirror(false);
        camera.projectionMatrix.copy(shared);
      };
      G.add(mirror);
      wall.mirror = mirror;
    }
    const across = [-1.5, -0.5, 0.5, 1.5].map(k => k * P);
    const along = [1, 2, 3, 4, 5, 6, 7].map(k => k * P);
    along.forEach(z => put(block(W * 2, 0.002, 0.006, 0.0005), mats.black, 0, 0.0006, z));
    across.forEach(x => put(block(0.006, 0.002, F, 0.0005), mats.black, x, 0.0006, F / 2));
    // A thick woven rug before the sofa, bound at its edge.
    const RUG = [P / 2, P * 6.25, P * 2, P * 1.5];
    put(block(RUG[2], 0.02, RUG[3], 0.009, 3), mats.weave, RUG[0], 0.011, RUG[1]);
    [-1, 1].forEach(s => (put(block(RUG[2] + 0.02, 0.022, 0.03, 0.008), mats.leather, RUG[0], 0.012, RUG[1] + (s * RUG[3]) / 2), put(block(0.03, 0.022, RUG[3] + 0.02, 0.008), mats.leather, RUG[0] + (s * RUG[2]) / 2, 0.012, RUG[1])));

    // Ceiling: smooth, on the same grid, with two long lights set into its joints and a line of light round the edge.
    put(new THREE.BoxGeometry(W * 2, 0.04, F), plaster, 0, H + 0.02, F / 2);
    along.forEach(z => put(block(W * 2, 0.002, GAP, 0.0005), mats.black, 0, H - 0.0006, z));
    [-0.5, 0.5].forEach(k => put(block(GAP, 0.002, F, 0.0005), mats.black, k * P, H - 0.0006, F / 2));
    [-1.5, 1.5].forEach(k => {
      put(block(0.12, 0.012, F - P * 2, 0.003), mats.black, k * P, H - 0.005, F / 2);
      mesh(G, new THREE.BoxGeometry(0.08, 0.004, F - P * 2 - 0.04), strips, k * P, H - 0.0115, F / 2);
      mesh(G, new THREE.PlaneGeometry(1.5, F - P * 2 + 1).rotateX(Math.PI / 2), wash, k * P, H - 0.003, F / 2).material = halo;
    });
    [[W * 2, 0.03, 0, 0.03], [W * 2, 0.03, 0, F - 0.03], [0.03, F, -W + 0.03, F / 2], [0.03, F, W - 0.03, F / 2]].forEach(([w, d, x, z]) => mesh(G, new THREE.BoxGeometry(w, 0.006, d), downlight, x, H - 0.004, z));

    // Walls: full-height panels, one to each square of the grid, over a recessed black foot.
    // `dark`: the panels behind the desk and the bench; `skip`: where something else covers the wall.
    const FOOT = 0.07;
    const panels = (count, place, { from = 0, dark = [], skip = [] } = {}) => {
      for (let k = 0; k < count; k++) {
        if (skip.includes(k)) continue;
        place(block(P - GAP, H - FOOT - 0.05, 0.022, 0.0025), dark.includes(k) ? panelDark : panelLight, from + (k + 0.5) * P, FOOT + (H - FOOT - 0.05) / 2, 0.011);
      }
    };
    const washed = (length, x, z, turn) => {
      const m = mesh(G, new THREE.PlaneGeometry(length, 1.7).rotateY(turn), wash, x, H - 0.85, z);
      m.renderOrder = 1;
    };
    put(new THREE.BoxGeometry(W * 2 + 0.2, H, 0.05), mats.black, 0, H / 2, -0.025);
    put(new THREE.BoxGeometry(W * 2 + 0.2, H, 0.05), mats.black, 0, H / 2, F + 0.025);
    put(new THREE.BoxGeometry(0.05, H, F), mats.black, -W - 0.025, H / 2, F / 2);
    panels(5, (g, m, u, y, o) => put(g, m, u, y, o), { from: -W, dark: [1, 2, 3] });
    panels(8, (g, m, u, y, o) => put(g.rotateY(Math.PI / 2), m, -W + o, y, u), { dark: [2, 3] });
    panels(5, (g, m, u, y, o) => put(g.rotateY(Math.PI), m, u, y, F - o), { from: -W, skip: [2, 3] });
    washed(W * 2, 0, 0.024, 0);
    washed(W * 2, 0, F - 0.024, Math.PI);
    washed(F, -W + 0.024, F / 2, Math.PI / 2);

    // The right wall is glass, from the desk to the sofa: frames, two rails, a balcony outside, the city.
    const [z0, z1] = [P, F - P];
    [[0, z0], [z1, F]].forEach(([a, b]) => {
      put(new THREE.BoxGeometry(0.05, H, b - a), mats.black, W + 0.025, H / 2, (a + b) / 2);
      panels(1, (g, m, u, y, o) => put(g.rotateY(-Math.PI / 2), m, W - o, y, u), { from: a });
      washed(P, W - 0.024, (a + b) / 2, -Math.PI / 2);
    });
    [[z0, P * 4], [P * 5, z1]].forEach(([a, b]) => put(block(0.2, FOOT, b - a, 0.004), mats.black, W + 0.1, FOOT / 2, (a + b) / 2));
    put(block(0.2, 0.05, z1 - z0, 0.004), mats.black, W + 0.1, H - 0.025, (z0 + z1) / 2);
    const bays = 6;
    for (let k = 0; k <= bays; k++) {
      const z = z0 + ((z1 - z0) * k) / bays;
      put(block(0.12, H - FOOT - 0.05, 0.05, 0.004), mats.black, W + 0.06, FOOT + (H - FOOT - 0.05) / 2, z);
    }
    // Smart glass in every bay but the fifth, where the pane slides aside on its own track, outside.
    const GLASS_H = H - FOOT - 0.05;
    const DOOR = [P * 4, P * 5];
    wall.glass = [1, 2, 3, 5, 6].map(k => [P * k, P * (k + 1)]).map(([a, b]) => {
      const pane = mesh(G, new THREE.PlaneGeometry(b - a, GLASS_H).rotateY(-Math.PI / 2), smart, W + 0.06, FOOT + GLASS_H / 2, (a + b) / 2);
      pane.renderOrder = -3;
      return pane;
    });
    wall.panes = [...wall.glass];
    {
      const D = new THREE.Group();
      const body = new THREE.Group();
      D.add(body);
      const [w, h] = [P + 0.03, H - 0.085];
      [-1, 1].forEach(s => mesh(body, block(0.036, h, 0.055, 0.003), mats.black, 0, 0, s * (w / 2 - 0.0275)));
      [-1, 1].forEach(s => mesh(body, block(0.036, 0.055, w, 0.003), mats.black, 0, s * (h / 2 - 0.0275), 0));
      // A long pull, inside and out.
      [-1, 1].forEach(s => {
        mesh(body, axle(0.009, 0.7, 0.002, 20).rotateZ(Math.PI / 2), mats.alu, s * 0.045, -0.5, P / 2 - 0.075);
        [-0.26, 0.26].forEach(y => mesh(body, axle(0.006, 0.03, 0.001, 14), mats.alu, s * 0.03, -0.5 + y, P / 2 - 0.075));
      });
      bakeGroup(body);
      const pane = mesh(D, new THREE.PlaneGeometry(w - 0.1, h - 0.1).rotateY(-Math.PI / 2), smart);
      pane.renderOrder = -3;
      wall.panes.push(pane);
      D.position.set(W + 0.16, 0.025 + h / 2, (DOOR[0] + DOOR[1]) / 2);
      G.add(D);
      wall.door = D;
      wall.doorway = DOOR;
      put(block(0.2, 0.014, P, 0.003), mats.alu, W + 0.1, 0.006, P * 4.5);
      [0.06, 0.145, 0.175].forEach(x => put(block(0.006, 0.006, x > 0.1 ? P * 2 : P, 0.001), mats.black, W + x, 0.0142, x > 0.1 ? P * 4 : P * 4.5));
    }

    // --- The balcony: decking, a glass rail, a canopy with small lights over it, and the city below ---
    {
      const [x0, x1] = [W + 0.2, W + BALCONY * U];
      const length = z1 - z0;
      const mid = (z0 + z1) / 2;
      const boards = 16;
      const pitch = (x1 - x0) / boards;
      put(new THREE.BoxGeometry(x1 - x0 + 0.12, 0.2, length + 0.12), plaster, (x0 + x1) / 2 + 0.06, -0.15, mid);
      put(new THREE.BoxGeometry(x1 - x0, 0.01, length), mats.black, (x0 + x1) / 2, -0.036, mid);
      for (let k = 0; k < boards; k++) put(block(pitch - 0.006, 0.028, length - 0.01, 0.003), mats.walnut, x0 + (k + 0.5) * pitch, -0.014, mid);
      // The rail: panes let into a metal shoe, on the room's grid, under a round handrail.
      const RAIL = 1.1;
      const clear = isHigh
        ? std({ color: '#a9c2cc', metalness: 0, roughness: 0.04, transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide })
        : basic({ color: '#9eb0b4', transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
      if (!isHigh) clear.userData.kind = 'glass';
      const edge = std({ color: '#2c4441', metalness: 0, roughness: 0.3 });
      wall.rails = [];
      const run = (x, z, long, turned90) => {
        const geometry = block(0.012, RAIL - 0.09, long - 0.016, 0.001);
        const g = mesh(G, turned90 ? geometry.rotateY(Math.PI / 2) : geometry, clear, x, 0.05 + (RAIL - 0.09) / 2, z);
        g.renderOrder = -3.5;
        wall.rails.push(g);
        [-1, 1].forEach(s => put(new THREE.BoxGeometry(0.0125, RAIL - 0.092, 0.0012), edge, x + (turned90 ? s * (long / 2 - 0.0085) : 0), 0.05 + (RAIL - 0.09) / 2, z + (turned90 ? 0 : s * (long / 2 - 0.0085))));
      };
      for (let k = 0; k < bays; k++) run(x1, z0 + (k + 0.5) * P, P);
      const half = (x1 - x0) / 2;
      [z0, z1].forEach(z => [0.5, 1.5].forEach(k => run(x0 + k * half, z, half, true)));
      put(block(0.06, 0.1, length + 0.06, 0.004), mats.alu, x1, 0.03, mid);
      put(axle(0.021, length + 0.04, 0.002, 28).rotateY(Math.PI / 2), mats.alu, x1, RAIL, mid);
      [z0, z1].forEach(z => {
        put(block(x1 - x0, 0.1, 0.06, 0.004), mats.alu, (x0 + x1) / 2, 0.03, z);
        put(axle(0.021, x1 - x0, 0.002, 28), mats.alu, (x0 + x1) / 2, RAIL, z);
        put(new THREE.SphereGeometry(0.0212, 24, 16), mats.alu, x1, RAIL, z);
      });
      telescope.root.position.set(x1 - 0.52, 0, z0 + 0.62);
      olive.root.position.set(x1 - 0.62, 0, z1 - 0.62);
      wall.rail = x1;
      // A thin warm line under the handrail and along the foot of the glass wall.
      mesh(G, new THREE.BoxGeometry(0.006, 0.004, length - 0.1), porch, x1, RAIL - 0.0225, mid);
      mesh(G, new THREE.BoxGeometry(0.004, 0.006, length - 0.1), porch, x0 + 0.003, 0.03, mid);
      // The canopy.
      const DEEP = 1.15;
      put(block(DEEP, 0.16, length + 0.2, 0.004), panelDark, x0 + DEEP / 2 - 0.02, H + 0.08, mid);
      for (let k = 0; k < bays; k++) {
        const z = z0 + (k + 0.5) * P;
        put(ringOf(0.05, 0.036, 0.006, 0.001, 36), mats.alu, x0 + 0.62, H - 0.002, z);
        mesh(G, new THREE.CircleGeometry(0.036, 28).rotateX(Math.PI / 2), porch, x0 + 0.62, H - 0.0015, z);
        const pool = mesh(G, new THREE.PlaneGeometry(2.3, 2.3).rotateX(-Math.PI / 2), pools, x0 + 1.16, 0.003, z);
        pool.renderOrder = -4;
      }
    }

    // Light switches: by the desk and by the door.
    wall.switches = [[-W, 1.12, P * 1.5, Math.PI / 2], [-P * 1.5 - 0.16, 1.12, F, Math.PI]].map(([x, y, z, turn]) => {
      const g = new THREE.Group();
      g.position.set(x, y, z);
      g.rotation.y = turn;
      G.add(g);
      mesh(g, block(0.09, 0.13, 0.014, 0.005), mats.alu, 0, 0, 0.032);
      const rocker = mesh(g, block(0.05, 0.08, 0.012, 0.004), mats.black, 0, 0, 0.042);
      mesh(rocker, block(0.02, 0.003, 0.002, 0.0005), mats.warm, 0, 0.026, 0.0062);
      g.userData.rocker = rocker;
      mesh(g, new THREE.BoxGeometry(0.24, 0.28, 0.08), mats.black, 0, 0, 0.04).visible = false; // (easier to aim at)
      return g;
    });
    bakeGroup(S);
    if (!isHigh) once(G);
    breakables.room({ panes: [...wall.panes, ...wall.rails], switches: wall.switches });

    // --- Everything in its place ---
    // (Core and servers stand either side of the desk; bench and table face each other; sofa and TV too.)
    core.root.position.set(-P * 2, 0, P / 2);
    const RACK_Z = 0.06 + RACK.depth / 2;
    servers.root.position.set(P * 2, 0, RACK_Z);
    const CELL_Z = P * 3;
    cell.root.position.set(-W + 0.024, 0, CELL_Z);
    const TABLE = [P * 1.5, CELL_Z];
    holo.root.position.set(TABLE[0], 0, TABLE[1]);
    const SOFA = [P / 2, F - 3.95];
    sofa.position.set(SOFA[0], 0, SOFA[1]);
    const SHELF_Z = P * 6;
    shelves.position.set(-W + 0.025, 0, SHELF_Z);
    front.position.set(0, 0, F - 0.024);

    const box = (x0, x1, z0b, z1b, extra) => ({ x0: M(x0), x1: M(x1), z0: M(z0b), z1: M(z1b), ...extra });
    wall.obstacles = [
      box(-1.38, 1.38, 0, 0.8),
      box(0.8, 1.38, 0.7, 1.1),
      box(1.66, 1.98, 0.3, 0.62),
      box(-1.38, -0.8, 0.7, 1.1),
      box(-W, core.root.position.x + 0.47, 0, P / 2 + 0.47),
      box(P * 2 - RACK.width / 2, W, 0, RACK_Z + RACK.depth / 2 + 0.03),
      box(-W, -W + 0.9, CELL_Z - 1.28, CELL_Z + 1.28),
      box(TABLE[0] - 0.55, TABLE[0] + 0.55, TABLE[1] - 0.55, TABLE[1] + 0.55),
      box(SOFA[0] - SOFA_W / 2, SOFA[0] + SOFA_W / 2, SOFA[1], SOFA[1] + 0.95),
      box(-W, -W + 0.5, SHELF_Z - SHELF_W / 2, SHELF_Z + SHELF_W / 2),
      box(-P / 2, P * 1.5, F - 0.46, F),
      box(P * 2 - 0.17, P * 2 + 0.17, F - 0.56, F),
      box(telescope.root.position.x - 0.36, telescope.root.position.x + 0.36, telescope.root.position.z - 0.36, telescope.root.position.z + 0.36),
      box(olive.root.position.x - 0.27, olive.root.position.x + 0.27, olive.root.position.z - 0.27, olive.root.position.z + 0.27),
      // The glass wall, and either end of the balcony beyond it.
      ...[[0, P], [F - P, F], ...Array.from({ length: bays + 1 }, (_, k) => [z0 + ((z1 - z0) * k) / bays - 0.03, z0 + ((z1 - z0) * k) / bays + 0.03])].map(([a, b]) => box(W - 0.02, W + 0.22, a, b)),
      box(W, W + 4, -1, z0),
      box(W, W + 4, z1, F + 1)
    ];
    // (A bay lets one through once its pane is broken: the fifth, when the door has been slid aside, too.)
    wall.bays = wall.glass.map(pane => ({ pane, box: box(W - 0.02, W + 0.22, pane.position.z - P / 2, pane.position.z + P / 2) }));
    wall.closed = box(W - 0.02, W + 0.22, P * 4, P * 5);
    rest.sofa = { middle: SOFA[0], aside: 0.44, eye: [SOFA[0], 1.12, SOFA[1] + 0.42], out: [SOFA[0], SOFA[1] + 1.3] };
    rest.look = [-TV_X, TV_Y, F];

    // Lights, in room units.
    over[0].position.set(0, M(H - 1.1), M(2.9));
    over[1].position.set(0, M(H - 1.1), M(F - 3.4));
    sun.position.set(M(W + 5), M(2.6), M(F / 2 + 1.5));
    sun.target.position.set(0, M(0.6), M(F / 2));
    spot.position.set(M(-W + 1.5), M(H - 0.2), M(CELL_Z + 0.35));
    spot.target.position.set(M(-W + 0.4), M(0.75), M(CELL_Z));
    coreGlow.position.set(M(core.root.position.x + 0.45), M(1.4), M(1.1));
    tvGlow.position.set(M(-TV_X), M(TV_Y), M(F - 0.7));
  };

  // --- What can be used, and what for ---------------------------------------------------------------------------------------
  // (label: what a click does; after a line break, smaller, a word more about it.)
  const target = (id, label, object, item) => ({
    id,
    get label() {
      return typeof label === 'function' ? label() : label;
    },
    get object() {
      return typeof object === 'function' ? object() : object;
    },
    get item() {
      return typeof item === 'function' ? item() : item;
    }
  });
  // (The table's projects open on a board of their own, over the glass.)
  const opensBoard = it => Object.defineProperty(it, 'card', { get: () => (holo.on ? 'cartao-projeto' : undefined) });
  const atTable = words => () => (holo.on ? words() : 'A mesa está desligada');
  const targets = [
    target('comando', 'Pegar no comando', remote),
    target('braco-trabalhar', 'Pôr os braços a montar', cell.buttons.trabalhar.group),
    target('braco-seguir', 'Pôr os braços a seguir-me', cell.buttons.seguir.group),
    target('braco-desmontar', () => (cell.mode === 'desmontar' ? 'Voltar a juntar as peças' : 'Ver os braços peça por peça'), cell.buttons.desmontar.group),
    target('braco-desligar', () => (cell.mode === 'desligar' ? 'Ligar os braços' : 'Desligar os braços'), cell.buttons.desligar.group),
    opensBoard(target('projeto', () => `${holo.project.title}\nVer como foi feito`, () => holo.on && holo.sign)),
    target('mesa-antes', atTable(() => 'Projeto anterior'), holo.keys.antes.group),
    target('mesa-parar', atTable(() => (holo.turning ? 'Parar a rotação' : 'Voltar a rodar')), holo.keys.parar.group),
    opensBoard(target('mesa-abrir', atTable(() => `${holo.project.title}\nVer como foi feito`), holo.keys.abrir.group)),
    target('mesa-menor', atTable(() => (holo.smallest ? 'Tamanho mínimo' : 'Reduzir')), holo.keys.menor.group),
    target('mesa-maior', atTable(() => (holo.largest ? 'Tamanho máximo' : 'Ampliar')), holo.keys.maior.group),
    target('mesa-ligar', () => (holo.on ? 'Desligar a mesa de projetos' : 'Ligar a mesa de projetos'), holo.keys.ligar.group),
    target('mesa-seguinte', atTable(() => 'Projeto seguinte'), holo.keys.seguinte.group),
    opensBoard(target('holograma', () => (holo.on ? `${holo.project.title}\nVer como foi feito` : 'Ligar a mesa de projetos'), holo.root)),
    // (High up, over the desk: from as far as one stands to look at it.)
    Object.assign(target('cortica', 'Ver os planos deste portfolio', pinboard.aim), { reach: M(3.6) }),
    target('formacao', 'Ver a minha formação', desk.left),
    target('competencias', 'Ver as minhas competências', desk.right),
    target('projetos', 'Usar o computador', desk.main),
    target('guia', () => (rover.mode === 'ronda' ? 'Chamar o robô\nVai contigo e explica a sala' : 'Mandar o robô de volta\nContinua a volta pela sala'), rover.aim),
    Object.assign(target('servidores', 'Servidores\nVer o que corre aqui', servers.aim), { card: 'cartao-servidores' }),
    target('nucleo', () => (core.open ? 'Fechar o núcleo' : 'Núcleo\nVer como trabalho'), core.aim),
    // (Switched off there is no card to open: a click brings it back.)
    Object.defineProperty(target('lusora-marca', () => (mark.stop ? `${lusora.title}\nVer o que é` : 'Ligar o holograma'), mark.aim), 'card', { get: () => (mark.stop ? 'cartao-lusora' : undefined) }),
    Object.assign(target('lusora-botao', () => `Holograma ${['desligado', 'pequeno', 'normal', 'grande', 'muito grande'][mark.stop]}\n${TOUCH ? 'Toca para mudar' : 'Clica ou usa a roda para mudar'}`, mark.dial.group), { turns: by => mark.turn(by) }),
    ...AREAS.map((a, i) => Object.assign(target(a.id, `${a.title}\nVer o que faço`, niches[i]), { card: `cartao-${a.id}` })),
    ...[shelfDrawers, tvDrawers].flatMap(set => set.list.map(d => target(d.id, () => `${d.open ? 'Fechar' : 'Abrir'} a gaveta`, d.aim))),
    target('contactos', 'Ver os meus contactos', contact),
    target('balde', 'Deitar fora um rascunho', bin.aim),
    target('cadeira', 'Sentar na cadeira', chair),
    ...[0, 1].map(i => target(`interruptor-${i}`, () => `${lighting.ceiling ? 'Apagar' : 'Acender'} as luzes`, () => wall.switches[i])),
    // (Read and used from the sofa too.)
    Object.assign(target('tv', () => tv.label, tvPanel), { reach: M(4.4) }),
    ...[0, 1, 2, 3, 4].map(i => target('vidro', () => (opened.vidro ? 'Clarear os vidros' : 'Escurecer os vidros'), () => wall.glass[i]?.layers.mask && wall.glass[i])),
    target('varanda', () => (opened.varanda ? 'Fechar a porta da varanda' : 'Abrir a porta da varanda'), () => wall.door),
    target('planta-varanda', 'Regar a oliveira', olive.aim),
    target('planta-tv', 'Regar a planta', snake.aim),
    target('espada', 'Pegar na espada', ninjato.root),
    target('telescopio', 'Espreitar pelo telescópio', telescope.root),
    target('sofa', 'Sentar no sofá', sofa)
  ];
  const held = { comando: false };
  const names = new Map([
    [desk.root, 'a secretária e os ecrãs'], [chair, 'a cadeira'], [servers.root, 'os servidores'], [core.root, 'o núcleo de energia'],
    [cell.root, 'os braços robóticos'], [holo.root, 'a mesa de projetos'], [rover.root, 'o robô-guia'], [sofa, 'o sofá'], [shelves, 'a estante'],
    [pinboard.root, 'o quadro dos planos'], [front, 'a televisão e a porta'], [olive.root, 'a oliveira da varanda'], [city.root, 'a cidade']
  ]);
  // (yaw: the way one faces to look at it.)
  const leantInTo = (of, yaw = Math.PI) => ({
    rows: of.rows,
    whole: of.whole,
    hover: of.hover,
    open: of.open,
    copied: of.copied,
    photos: of.rows,
    yaw,
    get frame() {
      group.updateWorldMatrix(true, true);
      const { x, y, z } = of.root.position;
      const centre = group.worldToLocal(of.root.parent.localToWorld(new THREE.Vector3(x, y, z + of.face)));
      return { centre: centre.toArray(), width: M(of.size[0]), height: M(of.size[1]) };
    }
  });
  let aimed = null;
  let scanned = null;
  let outThere = true; // (whether the city was in the last picture)
  const sounds = buildSoundscape({ core, cell, rover, servers, holo, mark, clock: movement.root, chair, drawers: [shelfDrawers, tvDrawers], wall, bin, tv });
  const traffic = { dt: 0, turn: 0 };
  // The entry: when each part of it begins and how long it takes (seconds).
  const ENTRY = { shell: [0, 1.7], things: [1.75, 2.0] };
  const curtain = buildCurtain();
  curtain.userData.spared = true;
  room.add(curtain);
  let [arrived, spread, glowing] = [1, 0, 1];
  const waiting = [];
  // Screws, keys and hoses are too small to tell in the floor's mirror: it skips them.
  group.traverse(o => o.isInstancedMesh && o.layers.set(5));
  if (!isHigh) once(group);
  // For the weaker machines, once all of it stands: the same shapes told more briefly (weld.js), no shadow from what is
  // smaller than a finger, and in the floor's mirror only what is big enough to be told in it.
  const slim = async rest => {
    const list = [];
    const walk = o => {
      if (o === city.root || o.userData.wreck) return;
      if (o.geometry?.attributes.position && !o.isReflector) list.push(o);
      o.children.forEach(walk);
    };
    walk(group);
    const joined = new Set();
    const size = new THREE.Vector3();
    let since = performance.now();
    for (const o of list) {
      const g = o.geometry;
      if (o.isMesh && !g.index && g.attributes.position.usage === THREE.StaticDrawUsage && weld(g).index) joined.add(g);
      // (The sword takes things apart by their parts: a shape all of one piece is one.)
      if (joined.has(g) && !o.isInstancedMesh) o.userData.parts ??= [[0, g.index.count]];
      if (!g.boundingSphere) g.computeBoundingSphere();
      const reach = (g.boundingSphere.radius * o.getWorldScale(size).x * U) / (group.getWorldScale(size).x || 1);
      if (o.isMesh && !o.isInstancedMesh && reach < 0.03) o.castShadow = false;
      if (o.layers.mask & 1 && reach > 0.055 && ![o.material].flat().some(m => m.userData.shade)) o.layers.enable(MIRRORED);
      if (performance.now() - since > 8) (await rest(), (since = performance.now()));
    }
    let scene = group;
    while (scene.parent) scene = scene.parent;
    scene.traverse(o => o.isLight && o.layers.enable(MIRRORED));
    city.root.children.forEach(o => o.layers.enable(MIRRORED));
  };
  const eyeWorld = new THREE.Vector3();
  const visitor = new THREE.Vector3();
  const fromHere = new THREE.Vector3();

  return {
    group,
    // The city takes a moment to arrive; `prepare` draws what its glass reflects.
    ready: city.ready,
    prepare: (renderer, rest) => city.prepare(renderer, rest),
    // Whether the glass wall stands between the eye and a place (world): then it can't be used from there, unless
    // it is reached through the open door.
    behindGlass(eye, place) {
      const [a, b] = [room.worldToLocal(fromHere.copy(eye)), room.worldToLocal(visitor.copy(place))];
      const x = wall.half * U + 0.1;
      if (a.x > x === b.x > x) return false;
      const z = a.z + ((b.z - a.z) * (x - a.x)) / (b.x - a.x);
      // (Or through a pane that is no longer there.)
      if (wall.glass.some(p => !p.layers.mask && Math.abs(z - p.position.z) < P / 2)) return false;
      return !((slid > 0.8 || !wall.panes.at(-1).layers.mask) && z > wall.doorway[0] && z < wall.doorway[1]);
    },
    // What an object is part of, for the loading screen to say.
    nameOf(o) {
      for (let up = o; up; up = up.parent) if (names.has(up)) return names.get(up);
      return null;
    },
    // What is only seen later on: the cars, trees and window of the telescope, the insides of the arms.
    // (rest: called between one piece and the next, so that the page stays alive.)
    // (The weaker machines do each of these when it is first asked for: the telescope's when one looks through it, the
    // arms' insides when they are to come apart, what the sword needs when one goes to take it.)
    async load(renderer, camera, rest) {
      await city.load(renderer, camera);
      if (isHigh) {
        for (const arm of cell.arms) while (!arm.prepare()) await rest();
        await wreck.load(rest);
      } else {
        cell.warm = () => {
          let scene = group;
          while (scene.parent) scene = scene.parent;
          cell.root.traverse(o => {
            if (!o.isMesh || !o.castShadow || o.isInstancedMesh) return;
            if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
            if (o.geometry.boundingSphere.radius < 0.03) o.castShadow = false;
          });
          return renderer.compileAsync(cell.root, camera, scene).catch(() => {});
        };
        await slim(rest);
      }
      await holo.mirror({ room, things: [desk.root, servers.root, core.root, cell.root, holo.still, sofa, shelves, bin.root, telescope.root, olive.root], hung: [pinboard.root, front], shell: wall.group, robot: rover.root, chair: seat, half: wall.half * U, deep: wall.depth * U, high: wall.height * U, out: wall.rail, panel: P, rest });
      // (Not waited for: it goes on in the pauses, once one is inside.)
      if (isHigh) wreck.study(() => new Promise(done => (window.requestIdleCallback ? requestIdleCallback(done, { timeout: 400 }) : setTimeout(done, 30))));
    },
    targets,
    chair,
    sword: swordSpot,
    swordScale: SWORD_SCALE,
    screenCentre: new THREE.Vector3(0, M(MAIN.y), M(MAIN.z)),
    screen: desk.screen,
    screenSize: [M(MAIN.width), M(MAIN.height)],
    screenCurve: M(MAIN.curve),
    fitWall,
    // It draws its own walls, floor and ceiling: nothing of the ray-traced room shows.
    get obstacles() {
      const { x, z } = rover.at;
      const shut = (wall.bays ?? []).filter(b => b.pane.layers.mask).map(b => b.box);
      if (wall.closed && slid <= 0.8 && wall.panes.at(-1).layers.mask) shut.push(wall.closed);
      return [...wall.obstacles, ...shut, { x0: M(x - 0.3), x1: M(x + 0.3), z0: M(z - 0.3), z1: M(z + 0.3) }];
    },
    tv,
    held,
    wreck,
    // How strongly the scene's environment (a real workshop, photographed) lights things now.
    get ambient() {
      return 0.14 + 0.72 * lighting.level.ceiling;
    },
    // What is only told from near, once the visitor is in (the weaker machines; warm(meshes): their shaders are ready).
    refine: warm => movement.refine(warm),
    // Lighter to draw, for slower machines: no mirror in the floor.
    simplify(on = true) {
      if (wall.mirror) wall.mirror.visible = wall.mirror.userData.wanted = !on;
      plainFloor = lowPower || on;
    },
    // Draws what `camera` sees: the city only if there is a way out to it in the picture.
    draw(renderer, scene, camera) {
      camera.updateMatrixWorld();
      city.root.visible = seesOut(camera) && city.lit();
      if (city.root.visible) city.face(camera, room.worldToLocal(corner.setFromMatrixPosition(camera.matrixWorld)));
      renderer.render(scene, camera);
      outThere = city.root.visible;
      city.root.visible = true;
    },
    // A plant to water (group's own units): where the water goes, and where to stand for it.
    pot(id) {
      const plant = { 'planta-varanda': olive, 'planta-tv': snake }[id];
      if (!plant) return null;
      const { x, z } = room.worldToLocal(plant.root.getWorldPosition(new THREE.Vector3()));
      const y = plant === snake ? 0.59 + plant.soil.y : plant.soil.y;
      // (From the middle of the balcony; from the room.)
      const [dx, dz, far] = plant === snake ? [0, -1, 0.72] : [-0.62, -0.785, 0.9];
      return { soil: new THREE.Vector3(M(x + dx * plant.soil.r), M(y), M(z + dz * plant.soil.r)), stand: new THREE.Vector3(M(x + dx * far), M(Math.min(1.5, y + 0.78)), M(z + dz * far)), water: plant.water };
    },
    // What the crosshair is on (a target's id, or null).
    // ray: the way it looks (the TV is told where on it). tapped: with a finger, which needs no remote.
    aimAt(id, ray, tapped = false) {
      aimed = id;
      if (id !== 'tv') return tv.point(null, null, Boolean(held.comando));
      const [from, to] = [ray.at(0, new THREE.Vector3()), ray.at(1, new THREE.Vector3())].map(p => tvPanel.worldToLocal(p));
      const k = from.z / (from.z - to.z);
      tv.point((from.x + (to.x - from.x) * k) / TV_W + 0.5, (from.y + (to.y - from.y) * k) / TV_H + 0.5, tapped || Boolean(held.comando));
    },
    toggle(id, time = 0) {
      const done = this.work(id, time);
      if (done) sounds.toggled(id, opened);
      return done;
    },
    work(id, time) {
      if (id === 'tv') tv.click(time);
      else if (id === 'balde') bin.toss(eyeWorld);
      else if (id.startsWith('interruptor-')) lighting.ceiling = lighting.ceiling ? 0 : 1;
      else if (id.startsWith('braco-')) cell.press(id.slice(6));
      else if (id === 'nucleo') core.toggle();
      else if (id === 'holograma') holo.next();
      else if (id === 'lusora-botao') mark.turn(1, true);
      else if (id === 'lusora-marca') mark.stop || mark.turn(2);
      else if (id.startsWith('mesa-')) holo.press(id.slice(5));
      else if (id === 'guia') rover.toggle();
      else if (id === 'vidro' || id === 'varanda') opened[id] = opened[id] ? 0 : 1;
      else return shelfDrawers.toggle(id) || tvDrawers.toggle(id);
      return true;
    },
    // Where to sit: on the side of it that is pointed at (at: a place in the world).
    restSpot(id, at = null) {
      const spotAt = rest[id];
      if (!spotAt) return null;
      const side = at && room.worldToLocal(visitor.copy(at)).x > spotAt.middle ? 1 : -1;
      const v = ([x, y, z], aside = 0) => new THREE.Vector3(M(x + aside), M(y), M(z));
      const aside = side * spotAt.aside;
      return { side, eye: v(spotAt.eye, aside), look: v(rest.look), out: v([spotAt.out[0], 0, spotAt.out[1]], aside) };
    },
    // The three screens on the desk, from left to right: where each is, how it is turned, its size (room units).
    screens: ['formacao', 'projetos', 'competencias'].map((id, i) => {
      const s = [desk.left, desk.main, desk.right][i].userData.screen;
      return { id, object: s, page: desk.sides[id], size: s.userData.size.map(M), curve: M(s.userData.curve), turn: s.userData.turn };
    }),
    // The telescope: where the eye goes behind it, what it sees from its lens, and the sights it can name.
    telescope: {
      pose: telescope.pose,
      set: telescope.set,
      eye() {
        const { yaw } = telescope.pose;
        const { x, z } = telescope.root.position;
        return new THREE.Vector3(x - Math.cos(yaw) * 0.72, telescope.pivot + 0.22, Math.max(1.75, z - Math.sin(yaw) * 0.72)).applyMatrix4(room.matrixWorld);
      },
      // (Just past the rail, so that nothing of the balcony is in the way.)
      lens() {
        const { x, z } = telescope.root.position;
        return new THREE.Vector3(Math.max(x + 0.3, wall.rail + 0.12), telescope.pivot, z).applyMatrix4(room.matrixWorld);
      },
      moon: city.moon,
      // Turned on something (field: the angle seen across; null: nobody is at it).
      look(yaw, pitch, field) {
        const { x, z } = telescope.root.position;
        // (The floor's mirror would go on drawing the whole city a second time, unseen.)
        if (wall.mirror) wall.mirror.visible = !field && (isHigh || wall.mirror.userData.wanted !== false);
        city.look(field ? { x: Math.max(x + 0.3, wall.rail + 0.12), y: telescope.pivot, z, yaw, pitch, field } : null);
      },
      // The map in the corner of its view (once the city is there).
      drawPlan(canvas, yaw, pitch, field, dt) {
        const { x, z } = telescope.root.position;
        return city.plan()?.draw(canvas, { x: Math.max(x + 0.3, wall.rail + 0.12), y: telescope.pivot, z }, yaw, pitch, field, dt) ?? null;
      },
      sight(yaw, pitch, reach) {
        const lunar = city.moon.place(yaw, pitch);
        if (lunar) return lunar;
        const { x, z } = telescope.root.position;
        let best = null;
        SIGHTS.forEach(([name, sx, sz, high, level]) => {
          const [dx, dz] = [sx + ROOM_HALF * U + 0.2 - x, sz + DEEP_M / 2 - z];
          const away = Math.hypot(dx, dz);
          if (dx < 20) return;
          const [side, up] = [Math.atan2(dz, dx) - yaw, (level === undefined ? [0.3, 0.55, 0.8, 0.98].map(k => high * k - 280) : [level]).map(h => Math.atan2(h - telescope.pivot, away) - pitch)];
          const off = Math.min(...up.map(u => Math.hypot(side * Math.cos(pitch), u)));
          // (Of two in line, the nearer hides the other.)
          const score = off + 0.02 * Math.log(away);
          if (off < reach && (!best || score < best.score)) best = { name, away, score };
        });
        return best && { name: best.name, away: best.away };
      }
    },
    // The contact panel: leant in to like the boards, its rows clicked.
    panel: leantInTo({ ...panel, root: contact }),
    // The cards: the one Lusora's mark turns into, and those of the shelves' three things.
    'cartao-lusora': leantInTo(mark.card),
    'cartao-projeto': Object.defineProperty(leantInTo(holo.board), 'yaw', { get: () => holo.board.yaw }),
    // The servers' console, slid out of the rack.
    'cartao-servidores': leantInTo(servers.console, 0),
    ...Object.fromEntries(AREAS.map((a, i) => [`cartao-${a.id}`, leantInTo(themes[i].card, -Math.PI / 2)])),
    // The boards over the desk, all of them and sheet by sheet (what the visitor can lean in to).
    board: {
      yaw: 0,
      frame: { centre: pinboard.frame.centre.map((v, i) => M(v + (i === 2 ? 0.022 : 0))), width: M(pinboard.frame.width), height: M(pinboard.frame.height) },
      photos: pinboard.sheets.map(s => ({ mesh: s.mesh, name: s.name, centre: s.centre.map((v, i) => M(v + (i === 2 ? 0.022 : 0))), width: M(s.width), height: M(s.height) }))
    },
    // eye: the visitor's (world), for the arms that follow and the signs that turn to them.
    update(dt, time, eye) {
      clock = time;
      const k = 1 - Math.exp(-dt * 6);
      const L = lighting.level;
      L.ceiling += (lighting.ceiling - L.ceiling) * k;
      dim += (opened.vidro - dim) * (1 - Math.exp(-dt * 2.2));
      smart.opacity = 0.05 + 0.91 * dim;
      if (!isHigh && !scanned) {
        const [worn, wear] = dim > 0.004 ? [still, smart] : [smart, still];
        wall.panes.forEach(pane => pane.material === worn && (pane.material = wear));
      }
      // (The pane runs at a steady pace, easing in and out.)
      slid = Math.min(1, Math.max(0, slid + (opened.varanda ? dt : -dt) / 1.3));
      if (wall.door) wall.door.position.z = (wall.doorway[0] + wall.doorway[1]) / 2 - P * slid * slid * (3 - 2 * slid);
      hemi.intensity = 0.14 + 0.75 * L.ceiling;
      sun.intensity = 0.16 * (1 - 0.92 * dim);
      over.forEach(l => (l.intensity = 2.1 * L.ceiling));
      spot.intensity = (0.35 + 1.35 * L.ceiling) * (0.3 + 0.7 * cell.on);
      downlight.color.set('#fff3df').multiplyScalar(0.04 + 0.96 * L.ceiling);
      wash.color.set('#ffeedb').multiplyScalar(0.34 * L.ceiling);
      halo.color.set('#eaf2ff').multiplyScalar(0.6 * L.ceiling);
      strips.color.set('#eaf6ff').multiplyScalar(0.04 + 0.96 * L.ceiling);
      coreGlow.intensity = (0.5 + 0.12 * Math.sin(time * 5) + 2.2 * core.flash) * glowing * (breakables.coreBurns ? 1 : 0);
      spot.shadow.intensity = arrived;
      const world = eye ? eyeWorld.copy(eye) : null;
      // (Drawn before whatever glows in the room, or it would hide it; after it, seen from the balcony.)
      const outside = world && world.x / (group.scale.x || 1) > wall.half + 0.03;
      wall.panes.forEach(p => {
        p.renderOrder = outside ? 9 : -3;
        p.children.forEach(c => (c.renderOrder = p.renderOrder + 0.2));
      });
      cell.update(dt, time, world);
      holo.update(dt, time, cell.arms[0].joints, world, aimed?.startsWith('mesa-') ? aimed.slice(5) : null, rover.root, world ? room.worldToLocal(visitor.copy(world)) : null, { x: chair.position.x * U, z: chair.position.z * U, turn: chair.rotation.y });
      core.update(time, breakables.coreBurns ? 1 : 0, dt, world);
      mark.update(time, dt, aimed === 'lusora-botao');
      servers.update(time);
      shelfDrawers.update(dt);
      tvDrawers.update(dt);
      if (bin.update(dt)) sounds.landed();
      // (While the room is coming in, the traffic far below moves on every third picture.)
      // (On the weaker machines always on every other, or third, and not at all while nobody can see it.)
      traffic.dt += dt;
      if (++traffic.turn % (scanned ? 3 : byTier(1, 2, 3)) === 0 && (isHigh || outThere)) (city.update(traffic.dt, time), (traffic.dt = 0));
      if (group.visible && breakables.roverGoes) rover.update(dt, time, world ? room.worldToLocal(visitor.copy(world)) : null, { x: chair.position.x * U, z: chair.position.z * U });
      desk.update();
      pinboard.update(L.ceiling);
      panel.update(dt);
      spinners.forEach((s, i) => {
        const { sign, card } = themes[i];
        card.update(dt);
        const sway = Math.sin(time * 0.35 + i * 1.4) * 0.75;
        s.rotation.y = sway + (Math.PI / 2 - sway) * card.gone;
        s.visible = !card.up;
        s.scale.set(1, 1, 1).multiplyScalar(1 - 0.6 * card.gone);
        sign.material.color.setScalar(1 - card.gone);
      });
      remote.visible = !held.comando;
      wall.switches.forEach(s => (s.userData.rocker.rotation.x = (L.ceiling - 0.5) * 0.24));
      olive.update(time, dt);
      movement.update(time);
      snake.update(time, dt);
      tv.update(time, world ? tvPanel.worldToLocal(visitor.copy(world)).length() : 4);
      if (tv.film && tvFilm.material.map !== tv.film) {
        tvFilm.material.map = tv.film;
        tvFilm.material.needsUpdate = true;
      }
      tvFilm.visible = Boolean(tv.film);
      tvLed.color.set(tv.on ? '#202020' : '#ff3b30');
      tvGlow.color.copy(tv.tint);
      tvGlow.intensity += ((tv.on ? 0.5 + 0.4 * (1 - L.ceiling) : 0) - tvGlow.intensity) * k;
    },
    // What is heard: from where the camera is (seated: in the chair, which rolls).
    hear(dt, camera, seated) {
      sounds.update(dt, { dim, seated });
      // The night: through the glass, through the open door (the nearer to it, the clearer), or out in it.
      const { x, z } = room.worldToLocal(visitor.copy(camera.position));
      const door = wall.half * U;
      const middle = wall.doorway ? (wall.doorway[0] + wall.doorway[1]) / 2 : 0;
      // (A broken pane is an open window.)
      const gap = wall.glass.reduce((most, p) => (p.layers.mask || !arrived ? most : Math.max(most, Math.min(0.8, 1.5 / (1 + Math.hypot(x - door, z - p.position.z))))), slid * Math.min(0.8, 1.5 / (1 + Math.hypot(x - door, z - middle))));
      const open = x > door ? 1 : gap;
      sounds.hear(camera, open, arrived);
    },
    paintScreen: desktop.paint,
    // All of it there (y = 10), or that far down from the ceiling.
    setScan(y, time) {
      scanUniforms.uScan.value = y;
      cityUniforms.uScan.value = y;
      scanUniforms.uTime.value = time;
    },
    // Which part of the coming in is on: 'shell' (the room), 'things' (what stands in it), or none.
    get forming() {
      return scanned ? (scanUniforms.uScan.value < -5 ? 'shell' : 'things') : null;
    },
    // Coming in: `since` seconds after the visitor asked to. The first scan goes from the
    // door to the wall behind the desk, painting them over the grid room, and the second comes down
    // through all that stands in the room. Each runs on until the last of its traces has gone, so nothing jumps.
    // Returns { covered: nothing shows behind the room any more, usable: things can be reached for, done }.
    comeIn(since, time, eye) {
      const part = ([from, long]) => Math.min(1, Math.max(0, (since - from) / long));
      const k = group.scale.x / U; // (world units to a metre)
      const high = ROOM_HIGH * U;
      const things = part(ENTRY.things);
      const end = () => {
        scanned?.end();
        scanned = null;
        curtain.visible = false;
        waiting.splice(0).forEach(([o, mask]) => (o.layers.mask = mask));
        shellUniforms.uLine.value = -100;
        [arrived, glowing] = [1, 1];
        this.setScan(10, time);
      };
      if (things >= 1) {
        end();
        return { covered: true, usable: true, done: true };
      }
      if (!scanned) {
        scanned = sweepOver(wall.group);
        spread = wall.depth * U + 0.1;
      }
      scanUniforms.uTop.value = group.position.y + high * k;
      shellUniforms.uFrom.value = group.position.z + wall.depth * group.scale.x + 0.05 * k;
      scanned.follow();
      // (What lies behind the visitor and at their feet, out of sight, goes by in a moment.)
      const seen = Math.min(spread, (shellUniforms.uFrom.value - eye.z) / k + 3.2);
      const shell = part(ENTRY.shell);
      const gone = shell < 0.1 ? (shell / 0.1) * seen : seen + ((shell - 0.1) / 0.9) * (spread + TAIL - seen);
      const rise = -0.05 + things * (high + TAIL + 0.1);
      const soft = (a, b, x) => ((x = Math.min(1, Math.max(0, (x - a) / (b - a)))), x * x * (3 - 2 * x));
      shellUniforms.uScan.value = shell >= 1 ? 1e3 : gone * k;
      cityUniforms.uScan.value = 10;
      curtain.visible = shell < 1;
      curtain.scale.set(wall.half * U * 2 + 0.04, ROOM_HIGH * U + 0.04, wall.depth * U + 0.2);
      curtain.position.set(0, (ROOM_HIGH * U) / 2, (wall.depth * U) / 2);
      scanUniforms.uScan.value = things > 0 ? rise * k : -10;
      scanUniforms.uTime.value = time;
      shellUniforms.uLine.value = things > 0 ? group.position.y + (high - rise) * k : -100;
      // What the things throw on the room, shade and light, comes with them.
      arrived = soft(0.8, high + 0.3, rise);
      glowing = soft(0.5, 1.9, rise);
      // (Until the second begins nothing else is there at all, not even what shines by itself.)
      // (Their lamps stay: with another number of lights every material would have to be built anew.)
      if (things > 0) waiting.splice(0).forEach(([o, mask]) => (o.layers.mask = mask));
      else if (waiting.length) {
        // What the scan cuts away whole can be back before it, a few at a time: the card takes them up without a pause.
        const left = Math.max(1, (ENTRY.things[0] - 0.1 - since) * 60);
        for (let n = Math.ceil(waiting.hidden / left); n > 0 && waiting.hidden > 0; n--, waiting.hidden--) {
          const [o, mask] = waiting.shift();
          o.layers.mask = mask;
        }
      } else {
        const cutWhole = o => [o.material].flat().every(m => m.customProgramCacheKey?.().startsWith('scan-in'));
        room.children.forEach(child => {
          if (child === wall.group || child === city.root || child === curtain) return;
          child.traverse(o => {
            if (!(o.isMesh || o.isSprite || o.isPoints || o.isLine)) return;
            waiting.push([o, o.layers.mask]);
            o.layers.mask = 0;
          });
        });
        const [hidden, others] = [waiting.filter(([o]) => cutWhole(o)), waiting.filter(([o]) => !cutWhole(o))];
        waiting.splice(0, waiting.length, ...hidden, ...others);
        waiting.hidden = hidden.length;
      }
      return { covered: shell >= 1, usable: false, done: false };
    },
    height: ROOM_HIGH,
    dispose() {
      cell.dispose();
      city.dispose();
      tv.dispose();
      rover.dispose();
      wall.mirror?.dispose();
      group.traverse(o => o.geometry?.dispose?.());
      kit.dispose();
    }
  };
}
