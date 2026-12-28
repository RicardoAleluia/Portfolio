import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { subscribe } from './lib/loop';
import { mouseHeld, releaseMouse, takeMouse } from './lib/mouse';
import { byTier, isHigh, isLeast, isLow, TOUCH } from './lib/tier';
import './lib/textures';
import { buildPad, COLORS, FLOOR, makeMaterials, solidify } from './holo/materials';
import { forgetShapes } from './holo/kit';
import { buildSetup } from './holo/office';
import { buildNinjaRig } from './holo/ninjahand';
import { LENSES } from './holo/lenses';
import { shareDepth } from './holo/cityglsl';
import { buildSmooth } from './holo/smooth';
import { LIMIT } from './holo/telescope';
import { STRIPS } from './HoloDesktop';
import { buildRemoteRig } from './holo/remote';
import { buildWateringRig } from './holo/watering';
import { play, sustain } from './holo/sounds';
import { lensFor, roomLights } from './holo/roomLights';
import { TV_CHANNEL_COUNT } from './holo/tv';
import { buildTitleBeams } from './holo/title';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { buildRobot } from './holo/robot';
import { onLang } from './i18n';
import { buildModel, solidLook } from './holo/models';
import { PARTICLE_FRAG, PARTICLE_VERT, WALL_FRAG, WALL_VERT } from './holo/shaders';
import { ceilingLift, handover, landedAt, openness, UNFOLD_TIME, wallAngle, WALLS } from './lib/unfold';
import { createBugGame } from './holo/bugs';
import { roomObstacles } from './holo/obstacles';
import { ROOM_DEPTH, ROOM_FRONT, ROOM_HALF, ROOM_HIGH } from './layout';
import './HoloScene.css';

// Room coordinates match GridScan: viewport height = 1, floor at y = -0.5, the room extends
// into the screen (three.js -Z). The robot floats a fixed distance ahead of the camera.
const ROBOT_DEPTH = 1.1;
const WALK_SPEED = 0.9; // world units per second (WASD in space)
// The business card on the back wall at the end of the tunnel, and the exit button under it
// (heights above the floor, in the wall's own space).
const WALL_CARD_Y = 0.5; // centred on the wall
const WALL_CARD_SCALE = 4.6; // nearly the whole wall
// The exit button on the right wall: centre height above the floor, distance before the back
// wall, and its size on the wall (world units).
const WALL_BUTTON_Y = 0.45;
const WALL_BUTTON_BACK = 1.55;
const WALL_BUTTON_LENGTH = 0.95;
const WALL_BUTTON_HEIGHT = 0.2;

/** CSS matrix3d that maps a w×h element onto a screen quad (top-left, top-right, bottom-right, bottom-left). */
const quadTransform = (w, h, [x0, y0], [x1, y1], [x2, y2], [x3, y3]) => {
  const dx1 = x1 - x2;
  const dx2 = x3 - x2;
  const dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2;
  const dy2 = y3 - y2;
  const dy3 = y0 - y1 + y2 - y3;
  const det = dx1 * dy2 - dx2 * dy1 || 1e-9;
  const g = (dx3 * dy2 - dx2 * dy3) / det;
  const k = (dx1 * dy3 - dx3 * dy1) / det;
  const a = x1 - x0 + g * x1;
  const b = x3 - x0 + k * x3;
  const d = y1 - y0 + g * y1;
  const e = y3 - y0 + k * y3;
  const m = [a / w, d / w, 0, g / w, b / h, e / h, 0, k / h, 0, 0, 1, 0, x0, y0, 0, 1];
  return `matrix3d(${m.map(v => v.toFixed(6)).join(',')})`;
};
const ROBOT_SCALE = 0.9;
const ROBOT_HEIGHT = 0.6; // the guide hologram, beacon light included
const PAD_IN = 0.5;
const REVEAL_START = 0.5;
const REVEAL_TIME = 1.6;
const CLICK_RESET = 3.5;
const EXPLODE_AT = 10;
const EXPLODE_TOTAL = 3.1;
// The office starts scanning in (office.js: comeIn) this long after the visitor asks to enter.
const ENTRY_DELAY = 1.05; // (the title and its light have gone by then)
const SETUP_SCALE = 1; // true size: the room is 2.8 m high and the walking eye is at 1.65 m
const SHOWCASE_SCALE = 1.45;
const SHOWCASE_HEIGHT = 0.3;
const EYE = 1.25; // GridScan's eye distance (EYE_DISTANCE)
const DEFAULT_VIEW = { x: 0, y: 0, f: 1.25, z: 0 };

const clamp01 = v => Math.min(1, Math.max(0, v));
const smooth = (a, b, v) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

const makeLabelSprite = text => {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const font = '600 40px "JetBrains Mono", ui-monospace, monospace';
  ctx.font = font;
  const width = Math.ceil(ctx.measureText(text).width) + 44;
  canvas.width = width;
  canvas.height = 64;
  ctx.font = font;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255,255,255,0.1)';
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 2;
  ctx.fillRect(2, 2, width - 4, 60);
  ctx.strokeRect(2, 2, width - 4, 60);
  ctx.shadowColor = '#ffffff';
  ctx.shadowBlur = 10;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, 22, 34);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return { texture, aspect: width / 64 };
};

/**
 * Everything holographic in the tunnel, in one three.js scene drawn over GridScan:
 * the guide robot (+ reflection, particles, tech orbit), one hologram per item and, at the end,
 * the room unfolding into space.
 */
export default function HoloScene(props) {
  const mountRef = useRef(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return undefined;
    const { reduce = false, portals: portalDepths = [], stack = [], items = [] } = propsRef.current;

    // (A phone's chip smooths edges almost for nothing: it draws a small square at a time.)
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: isHigh || TOUCH, premultipliedAlpha: true, stencil: true });
    renderer.setClearColor(0x000000, 0);
    // (Asking each shader how it went holds the page up until it is done.)
    renderer.debug.checkShaderErrors = isHigh || import.meta.env.DEV;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = !isLow;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    mount.appendChild(renderer.domElement);
    const polish = isHigh || TOUCH ? null : buildSmooth(renderer);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera();
    const main = makeMaterials(false);
    const mirror = makeMaterials(true);
    const robot = buildRobot(main);
    const reflection = buildRobot(mirror);
    robot.root.scale.setScalar(ROBOT_SCALE);
    reflection.root.scale.set(ROBOT_SCALE, -ROBOT_SCALE, ROBOT_SCALE);
    scene.add(robot.root, reflection.root);
    robot.root.visible = reflection.root.visible = false;

    // Ricardo's desk setup against the back wall: it scans in (hologram, then solid, bottom up)
    // once the room has turned real after ENTRAR.
    const setup = buildSetup();
    setup.group.visible = false;
    scene.add(setup.group);
    // The entrance title: beams from the side walls meet in the middle and write it.
    const title = buildTitleBeams(TOUCH);
    scene.add(title.group);
    // The sword in the visitor's hands hangs off the camera (so the camera joins the scene).
    const swordRig = buildNinjaRig(setup.sword, setup.swordScale);
    camera.add(swordRig.root);
    swordRig.setLayer(3);
    const slash = new THREE.Object3D(); // (which way a tap sent it)
    swordRig.onStrike = (kind, roll) => setup.wreck.strike(TOUCH && kind !== 'stab' ? slash : camera, roll, kind);
    // Layers: 0 everything, 2 only what this camera sees, 3 the visitor's hands and what they hold.
    // The TV remote, likewise in hand once picked up from the sofa.
    const remoteRig = buildRemoteRig();
    camera.add(remoteRig.root);
    remoteRig.setLayer(3);
    // The watering can in the hand, over the plant being watered.
    const wateringRig = buildWateringRig();
    scene.add(wateringRig.root);
    wateringRig.setLayer(3);
    camera.layers.enable(2);
    camera.layers.enable(3);
    camera.layers.enable(5); // what the polished floor doesn't mirror
    scene.add(camera);
    // (What the visitor only holds later on: the weaker machines have it built after the coming in.)
    const rigs = [swordRig, remoteRig, wateringRig];
    if (!isHigh) [...rigs, robot, reflection].forEach(it => (it.root.userData.later = true));
    // Everything the loading screen makes ready.
    const everything = fn => {
      const walk = o => {
        if (o.userData.later) return;
        fn(o);
        o.children.forEach(walk);
      };
      walk(scene);
    };
    const pmrem = new THREE.PMREMGenerator(renderer);
    // The office's metal reflects a real workshop (a photograph all round, CC0 from Poly Haven).
    // Everything the visit needs is made ready behind the loading screen, so that nothing stands still
    // later on: the room put together, its shaders built, its pictures sent to the card, all of it drawn once.
    const told = (part, doing) => propsRef.current.onLoad?.(part, doing);
    // (A frame at a time: the screen has the card to itself in between.)
    const nextFrame = () => new Promise(resolve => {
      const id = setTimeout(resolve, 60);
      requestAnimationFrame(() => setTimeout(() => (clearTimeout(id), resolve()), 0));
    });
    // (On the weaker machines a frame takes long, and there are hundreds of small steps: as many to each as fit in it.)
    let working = performance.now();
    const rest = isHigh ? nextFrame : async () => {
      if (performance.now() - working < 16) return;
      await new Promise(resolve => setTimeout(resolve, 0));
      working = performance.now();
    };
    // Every shader asked for has been built (asking one for anything sooner would hold all up).
    const settled = async () => {
      while (!gone && renderer.info.programs.some(p => !p.isReady())) await new Promise(resolve => setTimeout(resolve, 30));
    };
    // (Too slow a connection: the visitor went in without waiting for all of it.)
    const over = () => gone || state.startedAt >= 0;
    // The pictures not sent to the card yet, each with all that is made of it.
    const sent = new Set();
    const pictures = () => {
      const found = new Map();
      const look = v => {
        if (!v?.isTexture || v.isRenderTargetTexture || v.isVideoTexture || sent.has(v)) return;
        if (!found.has(v.source)) found.set(v.source, new Set());
        found.get(v.source).add(v);
      };
      everything(o => [o.material].flat().forEach(m => {
        if (!m) return;
        Object.values(m).forEach(look);
        Object.values(m.uniforms ?? {}).forEach(u => look(u?.value));
      }));
      return [...found].map(([source, made]) => ({ source, made: [...made] }));
    };
    const isThere = image => (Array.isArray(image) ? image.length > 0 : image && (image.complete ?? true) && (image.width ?? 0) > 0);
    // A photograph is unpacked aside, not by the page's own thread (as handing over the <img> itself would have it).
    const unpacked = async ({ source, made }) => {
      const image = source.data;
      if (!(image instanceof HTMLImageElement) || !made.every(t => t.flipY === made[0].flipY && !t.premultiplyAlpha)) return null;
      try {
        const file = await (await fetch(image.currentSrc || image.src, { cache: 'force-cache' })).blob();
        const [w, h] = [image.naturalWidth, image.naturalHeight];
        const k = isLeast ? Math.min(1, 640 / Math.max(w, h)) : 1;
        const smaller = k < 1 ? { resizeWidth: Math.round(w * k), resizeHeight: Math.round(h * k), resizeQuality: 'medium' } : {};
        const bitmap = await createImageBitmap(file, { imageOrientation: made[0].flipY ? 'flipY' : 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none', ...smaller });
        return k < 1 || (bitmap.width === w && bitmap.height === h) ? bitmap : null;
      } catch {
        return null;
      }
    };
    const send = ({ source, made }, bitmap) => {
      const image = source.data;
      const flips = made.map(t => t.flipY);
      if (bitmap) (source.data = bitmap), made.forEach(t => (t.flipY = false)); // (it has been turned over already)
      made.forEach(t => (renderer.initTexture(t), sent.add(t)));
      if (!bitmap) return;
      source.data = image;
      made.forEach((t, i) => (t.flipY = flips[i]));
      bitmap.close();
    };
    // What decides which shader draws a thing: two alike need no second look.
    const kindOf = o => `${[o.material].flat().map(m => m.uuid)}|${o.type}|${o.isInstancedMesh}|${!!o.instanceColor}|${o.receiveShadow}|${Object.keys(o.geometry?.attributes ?? {})}`;
    // The weakest go without what only shows from close by: the grain of things, their varnish and nap.
    const plain = root => root.traverse(o => o.material && [o.material].flat().forEach(m => {
      if (m.isMeshStandardMaterial) Object.assign(m, { normalMap: null, bumpMap: null }, m.isMeshPhysicalMaterial && { clearcoat: 0, sheen: 0 });
    }));
    const warmUp = async () => {
      if (isLeast) plain(scene), setup.simplify(true);
      setup.fitWall(ROOM_HALF / SETUP_SCALE, (ROOM_DEPTH - ROOM_FRONT) / SETUP_SCALE, ROOM_HIGH / SETUP_SCALE);
      const target = new THREE.WebGLRenderTarget(64, 36, { type: THREE.HalfFloatType });
      // Twice over: what the polished floor mirrors is drawn into a picture, with shaders of its own.
      // (Not on the weaker machines: their mirror does with the screen's, see office.js.)
      const asked = [new Set(), new Set()];
      const sides = isHigh ? [null, target] : [null];
      const build = async (from, to) => {
        for (const [turn, into] of sides.entries()) {
          const things = [];
          everything(o => {
            if (!o.material) return;
            const kind = kindOf(o);
            if (!asked[turn].has(kind)) asked[turn].add(kind), things.push(o);
          });
          const all = things.length;
          while (things.length && !over()) {
            const name = !turn && setup.nameOf?.(things[0]);
            told(from + ((to - from) * (turn + 1 - things.length / all)) / sides.length, name ? `A montar ${name}` : undefined);
            const some = things.splice(0, 12);
            setup.group.visible = true;
            renderer.setRenderTarget(into);
            // (As much of a scene as `compile` looks at.)
            renderer.compile({ traverse: fn => some.forEach(fn), traverseVisible() {} }, camera, scene);
            renderer.setRenderTarget(null);
            setup.group.visible = false;
            await rest();
          }
        }
      };
      const bring = async (from, to) => {
        const queue = pictures();
        const all = queue.length;
        const until = performance.now() + 12000;
        const opening = new Map();
        while (queue.length && performance.now() < until) {
          // (Some are being unpacked while one is sent.)
          queue.slice(0, isLow ? 2 : 8).forEach(p => isThere(p.source.data) && !opening.has(p) && opening.set(p, unpacked(p)));
          const p = queue.shift();
          if (opening.has(p)) send(p, await opening.get(p));
          else queue.push(p);
          told(from + (to - from) * (1 - queue.length / all));
          await rest();
          if (over()) return;
        }
      };
      // The shaders are asked for first: they are built by the card's own workers, while the pictures are sent and
      // what the telescope shows is fetched and put together.
      const later = Promise.all([setup.load?.(renderer, camera, rest), ...(isHigh ? [remoteRig.prepare(), swordRig.prepare(), wateringRig.prepare()] : [])]);
      await build(0.2, 0.36);
      if (over()) return;
      told(0.36, 'A trazer as texturas');
      await bring(0.36, 0.52);
      if (over()) return;
      told(0.52, 'A afinar o telescópio');
      await later;
      if (over()) return;
      await build(0.54, 0.6);
      if (over()) return;
      await bring(0.6, 0.66);
      if (over()) return;
      told(0.66, 'A preparar metais, vidros e tecidos');
      await settled();
      if (over()) return;
      await painted;
      if (over()) return;
      told(0.76);
      // One drawing of everything there is, seen or not, has the card take in all the shapes too: some at a
      // time, on a layer of their own (28), the lamps with them so that no shader changes.
      const eye = new THREE.PerspectiveCamera(100, 16 / 9, 0.02, 6000);
      const place = setup.group.position.clone();
      const things = [];
      const lamps = [];
      const mirrored = new Set();
      everything(o => o.geometry && o.layers.mask === 1 && mirrored.add(o));
      everything(o => (o.isLight ? lamps : o.geometry ? things : []).push(o));
      eye.layers.set(28);
      const count = things.length;
      setup.group.position.set(0, 0, 0);
      setup.setScan(10, 0);
      // (Nothing moves meanwhile: where each thing is gets worked out once, not at every step.)
      scene.updateMatrixWorld(true);
      scene.matrixWorldAutoUpdate = false;
      const drawn = new Set();
      // (With the room's lamps there for all of it: without them the card would build many shaders over again, for nothing.)
      if (!isHigh) setup.group.visible = true;
      while (things.length) {
        const name = setup.nameOf?.(things.at(-1));
        told(0.76 + 0.16 * (1 - things.length / count), name ? `A pôr no lugar ${name}` : undefined);
        // (A few at a time of those a shader draws for the first time; the rest are only shapes to send.)
        const some = [];
        let points = 0;
        let fresh = 0;
        while (things.length && some.length < 40 && fresh < 6 && points < 120000) {
          const o = things.pop();
          points += o.geometry.attributes.position?.count ?? 0;
          const kind = kindOf(o);
          if (!drawn.has(kind)) drawn.add(kind), mirrored.add(o), fresh++;
          some.push(o);
        }
        const put = [];
        const show = o => (put.push([o, o.visible, o.frustumCulled, o.layers.mask]), (o.visible = true));
        some.forEach(o => {
          for (let up = o.parent; up; up = up.parent) if (!up.visible) show(up);
          show(o);
          o.frustumCulled = false;
          o.layers.enable(28);
        });
        lamps.forEach(o => (put.push([o, o.visible, o.frustumCulled, o.layers.mask]), o.layers.enable(28)));
        // (On the screen's side and, what the floor can mirror and one of each other kind, into a picture: the card finishes a shader anew for each.)
        renderer.setViewport(0, 0, 64, 36);
        renderer.render(scene, eye);
        renderer.setViewport(0, 0, size.width, size.height);
        if (isHigh) {
          some.forEach(o => mirrored.has(o) || o.layers.disable(28));
          renderer.setRenderTarget(target);
          renderer.render(scene, eye);
          renderer.setRenderTarget(null);
        }
        put.reverse().forEach(([o, visible, frustumCulled, mask]) => (Object.assign(o, { visible, frustumCulled }), (o.layers.mask = mask)));
        await rest();
        if (over()) break;
      }
      scene.matrixWorldAutoUpdate = true;
      if (!isHigh) setup.group.visible = false;
      if (over()) return;
      target.dispose();
      eye.layers.enableAll();
      // (The glass of the city's towers mirrors the rest of it: that picture is taken once.)
      told(0.92, 'A acender a cidade');
      await setup.prepare?.(renderer, rest);
      if (over()) return;
      told(0.95, 'A abrir a varanda');
      await rest();
      if (over()) return;
      // Then the room as it will be seen: all round, and out of the balcony through the telescope.
      setup.group.visible = true;
      for (const [yaw, pitch] of [[0, 0], [1.57, 0], [3.14, 0], [4.71, 0], [1.57, -0.7]]) {
        eye.position.set(yaw && pitch ? 2 : 0, 0.6, 1.6);
        eye.rotation.set(pitch, -yaw, 0, 'YXZ');
        eye.updateMatrixWorld();
        setup.update(0.016, 0, eye.position);
        renderer.shadowMap.needsUpdate = true;
        isHigh ? renderer.render(scene, eye) : setup.draw(renderer, scene, eye);
        await rest();
        if (over()) return;
      }
      // The coming in, once through: its materials are ready before it is asked for.
      eye.position.set(0, 0.6, 1.6);
      eye.rotation.set(0, 0, 0);
      eye.updateMatrixWorld();
      for (const since of [0, 0.3, 0.9, 1.74, 2.0, 2.4, 3.0]) {
        setup.comeIn(since, 0, eye.position);
        renderer.shadowMap.needsUpdate = true;
        isHigh ? renderer.render(scene, eye) : setup.draw(renderer, scene, eye);
        await rest();
        if (over()) return;
      }
      setup.setScan(10, 0);
      told(0.98);
      // (The weaker machines fetch what the telescope shows when somebody looks through it.)
      if (isHigh && setup.telescope) {
        for (const [yaw, pitch] of [[0.06, -0.35], [1.0, -0.6], [0.5, -0.9]]) {
          setup.group.updateWorldMatrix(true, true);
          setup.telescope.look(yaw, pitch, 0.075);
          setup.update(0.016, 0, null);
          eye.fov = (0.075 * 180) / Math.PI;
          eye.near = 1.5;
          eye.updateProjectionMatrix();
          eye.position.copy(setup.telescope.lens());
          eye.rotation.set(pitch, -(Math.PI / 2 + yaw), 0, 'YXZ');
          eye.updateMatrixWorld();
          renderer.render(scene, eye);
          await rest();
          if (over()) return;
        }
        setup.telescope.look(0, 0, null);
      }
      // (All put away for the scan to find, as it is at its beginning.)
      setup.comeIn(0, 0, eye.position);
      setup.group.visible = false;
      setup.group.position.copy(place);
      renderer.clear();
    };
    // (The weaker machines, once the visitor is in.) What was left for later, without holding anything up: shaders built
    // by the card's own workers, pictures sent one at a time.
    const afterwards = async () => {
      const warm = async meshes => {
        renderer.compile({ traverse: fn => meshes.forEach(o => o.traverse(fn)), traverseVisible() {} }, camera, scene);
        await settled();
      };
      await new Promise(resolve => setTimeout(resolve, 1500));
      for (const rig of rigs) {
        if (gone) return;
        await rig.prepare();
        delete rig.root.userData.later;
        await warm([rig.root]);
        for (const p of pictures()) {
          if (gone) return;
          if (isThere(p.source.data)) send(p, await unpacked(p));
          await nextFrame();
        }
      }
      if (!isLow && !gone) await setup.refine?.(warm);
    };
    // Another language chosen: what has been painted anew goes to the card now, one at a time, not all at the first step in.
    let unlisten = null;
    let round = 0;
    const freshen = async () => {
      const mine = ++round;
      const until = performance.now() + 5000;
      sent.clear();
      while (performance.now() < until) {
        await rest();
        for (const p of pictures()) {
          if (gone || state.enteredAt != null || mine !== round) return;
          p.made = p.made.filter(t => renderer.properties.get(t).__version !== t.version);
          if (!p.made.length || !isThere(p.source.data)) continue;
          send(p, await unpacked(p));
          p.made.forEach(t => sent.delete(t)); // (its drawing may still be on its way)
          await rest();
        }
      }
    };
    let workshop = null;
    let painted = null;
    let gone = false;
    // The workshop blurred for every roughness, as three's own generator does it, but a step at a time and with its
    // shaders built beforehand: what it would draw at once is noted down, then drawn. (Its picture can be asked
    // for from the start: `painted` says when it is finished.)
    const blurred = hdr => {
      const draw = pmrem._renderCube;
      if (typeof draw !== 'function' || typeof pmrem._compileMaterial !== 'function') return pmrem.fromEquirectangular(hdr);
      const steps = [];
      pmrem._renderCube = (into, level, material) => steps.push({ into, level, material, values: Object.entries(material.uniforms).map(([n, u]) => [n, u.value]) });
      const result = pmrem.fromEquirectangular(hdr);
      delete pmrem._renderCube;
      const before = new Set(renderer.info.programs);
      renderer.setRenderTarget(result);
      new Set(steps.map(s => s.material)).forEach(m => pmrem._compileMaterial(m));
      renderer.setRenderTarget(null);
      const own = renderer.info.programs.filter(p => !before.has(p));
      painted = (async () => {
        while (!gone && own.some(p => !p.isReady())) await new Promise(resolve => setTimeout(resolve, 30));
        for (const { into, level, material, values } of steps) {
          if (gone) break;
          values.forEach(([n, v]) => (material.uniforms[n].value = v));
          draw.call(pmrem, into, level, material);
          await rest();
        }
      })();
      return result;
    };
    told(0.02, 'A acender as luzes');
    new HDRLoader().load('/textures/workshop.hdr', async hdr => {
      if (!gone) {
        workshop = blurred(hdr);
        scene.environment = workshop.texture;
        told(0.1, 'A erguer os prédios de Manhattan');
        // (Without the city, should its map not come, the office opens all the same.)
        Promise.resolve(setup.ready)
          .catch(error => console.warn(error))
          .then(() => !gone && warmUp())
          .catch(error => console.warn(error))
          .then(() => {
            forgetShapes();
            if (gone) return;
            told(1, 'Tudo pronto');
            // (Nothing else is being fetched by now: the films may start.)
            if (!isLow) setup.tv.fetch();
            unlisten = onLang(freshen);
          });
      }
      await painted;
      hdr.dispose();
      pmrem.dispose();
    }, undefined, () => told(1));

    // --- Unfolding room ----------------------------------------------------------------------
    // At the end of the tunnel GridScan fades its walls out and these copies take over: the side
    // walls and the back wall fall outwards around their floor edges, the ceiling lifts away, and
    // a starfield appears around the floor, which is left floating in space.
    const unfold = new THREE.Group();
    scene.add(unfold);
    // Depth-only floor: stars below the horizon stay hidden under the (endless) floor.
    const floorMask = new THREE.Mesh(
      new THREE.PlaneGeometry(400, 400),
      new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: true, side: THREE.DoubleSide })
    );
    floorMask.rotation.x = -Math.PI / 2;
    floorMask.renderOrder = -3;
    scene.add(floorMask);
    const wallMaterial = () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uLine: { value: new THREE.Color('#4d4757') }, // GridScan's line colour
          uCell: { value: 0.125 },
          uSize: { value: new THREE.Vector2(1, 1) },
          uOpacity: { value: 0 },
          uCamZ: { value: 0 }
        },
        vertexShader: WALL_VERT,
        fragmentShader: WALL_FRAG,
        transparent: true,
        depthWrite: true, // even when invisible they hide the stars: the outside is always there
        side: THREE.DoubleSide
      });
    const makeWall = alongZ => {
      const pivot = new THREE.Group();
      const material = wallMaterial();
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
      mesh.renderOrder = -2;
      if (alongZ) mesh.rotation.y = Math.PI / 2;
      pivot.add(mesh);
      unfold.add(pivot);
      return { pivot, mesh, material };
    };
    const walls = { left: makeWall(true), right: makeWall(true), back: makeWall(false), ceiling: makeWall(false) };
    walls.ceiling.mesh.rotation.x = Math.PI / 2;

    const starField = (count, size, opacity) => {
      const rnd = (seed => () => ((seed = (seed * 16807) % 2147483647) / 2147483647))(count * 7 + 3);
      const positions = [];
      for (let i = 0; i < count; i++) {
        const u = -0.1 + rnd() * 1.1; // mostly above the horizon: the floor hides the rest
        const a = rnd() * Math.PI * 2;
        const s = Math.sqrt(1 - u * u);
        const r = 22 + rnd() * 14;
        positions.push(Math.cos(a) * s * r, u * r, Math.sin(a) * s * r);
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      const material = new THREE.PointsMaterial({
        size,
        sizeAttenuation: false,
        transparent: true,
        depthWrite: false,
        opacity: 0,
        color: 0xdff4ff,
        blending: THREE.AdditiveBlending
      });
      material.userData.max = opacity;
      const points = new THREE.Points(geometry, material);
      points.renderOrder = 2;
      return points;
    };
    // --- Bug asteroids (mini-game out in space) ------------------------------------------------
    const headPos = new THREE.Vector3();
    const bugs = createBugGame({
      scene,
      camera,
      reduce,
      onEvent: event => {
        if (event.type === 'leak') state.flinch = 1;
        propsRef.current.onGameEvent?.(event);
      }
    });
    if (propsRef.current.gameRef) {
      propsRef.current.gameRef.current = { start: () => bugs.start(), stop: () => bugs.stop(), isActive: () => bugs.active };
    }

    const stars = new THREE.Group();
    stars.add(starField(1400, 1.2, 0.7), starField(260, 2.2, 0.9), starField(40, 3.2, 1));
    scene.add(stars);

    // --- Showcase holograms (one per item) --------------------------------------------------
    const hitMaterial = new THREE.MeshBasicMaterial({ visible: false });
    const showcase = items.map((item, index) => {
      const mats = makeMaterials(false);
      const holder = new THREE.Group();
      const { pad, cone } = buildPad(mats, 0.2);
      holder.add(pad);
      const model = buildModel(mats, item);
      const box = new THREE.Box3().setFromObject(model.group);
      const width = model.fit ?? Math.max(0.2, box.max.x - box.min.x, box.max.z - box.min.z, box.max.y - box.min.y);
      // Once formed, the hologram turns into a solid, textured object.
      const solid = solidify(model.group, mats, solidLook(item));
      model.group.scale.setScalar(SHOWCASE_SCALE);
      model.group.position.y = SHOWCASE_HEIGHT;
      holder.add(model.group);
      const hit = new THREE.Mesh(new THREE.SphereGeometry(0.2 * SHOWCASE_SCALE, 12, 8), hitMaterial);
      hit.position.y = SHOWCASE_HEIGHT;
      holder.add(hit);
      holder.visible = false;
      if (item.wall) {
        // Stuck on the back wall: no projector, and it falls with the wall when the room opens.
        pad.visible = false;
        walls.back.pivot.add(holder);
      } else scene.add(holder);
      return { item, mats, model, solid, holder, pad, cone, hit, width, hover: 0, progress: 0, solidT: 0, minY: box.min.y, maxY: box.max.y, seed: index * 1.7 };
    });

    // --- Tech stack orbit ---------------------------------------------------------------------
    const orbit = new THREE.Group();
    orbit.position.y = 0.3;
    robot.root.add(orbit);
    const rings = [0, 1].map(ring => stack.filter((_, i) => i % 2 === ring).length || 1);
    const labels = stack.map((text, i) => {
      const { texture, aspect } = makeLabelSprite(text);
      const material = new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        blending: THREE.AdditiveBlending,
        opacity: 0
      });
      const sprite = new THREE.Sprite(material);
      sprite.scale.set(0.03 * aspect, 0.03, 1);
      orbit.add(sprite);
      return { sprite, material, texture, ring: i % 2, slot: Math.floor(i / 2) };
    });

    // --- Particles (explode / reassemble easter egg), in robot-local space -------------------
    const particleMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uColor: main.shared.uColor,
        uTime: main.shared.uTime,
        uOpacity: { value: 0 },
        uSize: { value: 0.006 },
        uPixel: { value: 1 }
      },
      vertexShader: PARTICLE_VERT,
      fragmentShader: PARTICLE_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const particles = { points: null, home: null, from: null, vel: null, captured: false };

    const pointer = { x: 0, y: 0, cx: -1, cy: -1, moved: false };
    const size = { width: 1, height: 1 };
    // Drawing detail, brought down a step at a time if the machine can't keep up in the office.
    const quality = { scale: 1, step: 0, sum: 0, frames: 0, quiet: 0, easy: 0, back: 0 };
    const setQuality = step => {
      quality.step = step;
      quality.easy = 0;
      quality.quiet = 3;
      // (The weaker machines' mirror costs next to nothing: it is the last to go.)
      setup.simplify(isLeast || step >= (isHigh ? 2 : 4));
      const scale = (isHigh ? [1, 0.8, 0.8, 0.65, 0.5] : [1, 0.88, 0.76, 0.65, 0.5])[step];
      if (scale === quality.scale) return;
      quality.scale = scale;
      resize();
    };
    const tmp = new THREE.Vector3();
    const inverseRoot = new THREE.Matrix4();
    const color = new THREE.Color();
    const palette = {
      normal: new THREE.Color(COLORS.normal),
      alert: new THREE.Color(COLORS.alert),
      angry: new THREE.Color(COLORS.angry)
    };
    const state = {
      watch: 0,
      watchPitch: 0,
      startedAt: -1,
      spoke: false,
      cleared: false,
      clicks: 0,
      lastClick: -10,
      anger: 0,
      flinch: 0,
      flash: 0,
      explodeAt: -1,
      solidT: 0,
      stack: 0,
      last: 0,
      robotX: null,
      hoverRobot: false,
      hoverItem: null
    };

    const resize = () => {
      size.width = Math.max(1, mount.clientWidth);
      size.height = Math.max(1, mount.clientHeight);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isLeast ? 1.2 : 1.5) * quality.scale);
      renderer.setSize(size.width, size.height, false);
    };
    const onLost = event => {
      event.preventDefault();
      propsRef.current.onLost?.();
    };
    if (!isHigh) renderer.domElement.addEventListener('webglcontextlost', onLost);
    const observer = new ResizeObserver(resize);
    observer.observe(mount);
    resize();

    // Off-axis projection through the screen window at the camera's depth, same as GridScan.
    const syncCamera = () => {
      const view = propsRef.current.viewRef?.current ?? DEFAULT_VIEW;
      const aspect = size.width / size.height;
      const camZ = view.z ?? 0;
      // (Through the telescope: from its lens, a narrow field, nothing near.)
      const scope = state.scope?.open ? state.scope : null;
      const near = scope ? 1.5 : 0.02;
      // (Upright, a phone would see a slit of the room: it is given a wider lens, once inside. The telescope's field
      // is round, so it goes by the shorter side.)
      if (TOUCH) {
        const wide = view.onAxis && roomLights.covered ? lensFor(aspect, view.f) : 1;
        roomLights.lens += (wide - roomLights.lens) * (Math.abs(wide - roomLights.lens) < 0.01 ? 1 : 0.06);
      }
      const f = scope ? (0.5 * (TOUCH ? Math.min(1, aspect) : 1)) / Math.tan(scope.field / 2) : view.f / roomLights.lens;
      const k = near / f;
      camera.position.set(view.x + (view.walkX ?? 0), view.y + (view.lift ?? 0), view.f - camZ);
      // First-person look (GridScan turns its rays the same way): yaw right +, pitch up +.
      camera.rotation.set(view.pitch ?? 0, -(view.yaw ?? 0), 0, 'YXZ');
      if (scope) {
        camera.position.copy(setup.telescope.lens());
        camera.rotation.set(scope.pitch, -(Math.PI / 2 + scope.yaw), 0, 'YXZ');
      }
      // The window is fixed in the room and the eye moves behind it (an off-axis view), except in
      // first person, where it is centred on the eye (as GridScan does).
      const ox = view.onAxis || scope ? 0 : view.x;
      const oy = view.onAxis || scope ? 0 : view.y;
      camera.projectionMatrix.makePerspective(
        (-0.5 * aspect - ox) * k,
        (0.5 * aspect - ox) * k,
        (0.5 - oy) * k,
        (-0.5 - oy) * k,
        near,
        6000 // (the city outside is as big as it looks)
      );
      // (The inverse, which picking aims with, is of the plain matrix; then half of the depth buffer goes to the city.)
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      shareDepth(camera.projectionMatrix);
      camera.updateMatrixWorld();
      return { aspect, camZ, f: view.f, roomDepth: view.roomDepth ?? 12, dolly: view.dolly ?? 0, panX: view.panX ?? 0, panZ: view.panZ ?? 0 };
    };

    // --- Picking --------------------------------------------------------------------------------
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const robotMeshes = [];
    robot.bot.traverse(o => o.isMesh && robotMeshes.push(o));
    // LUX also turns solid once formed: white glossy shell, dark visor and joints, and lamps (eyes,
    // core, hands) that keep following his mood colour. The floor reflection stays holographic.
    const robotSolid = solidify(robot.bot, main, {
      base: '#eef2f7', // white metal
      accent: '#0d1118', // dark glass visor and joints
      grain: 24,
      noise: 0.025,
      shine: 0.9,
      metal: 0.8,
      accentShine: 0.95,
      accentMetal: 0.4
    });
    robotSolid.lamp.uniforms.uBase = main.shared.uColor;
    const setRay = (cx, cy) => {
      ndc.set((cx / size.width) * 2 - 1, -(cy / size.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
    };
    const hitRobot = () =>
      robot.root.visible && robot.bot.visible && raycaster.intersectObjects(robotMeshes, false).length > 0;
    // Things react only from close by (world units: the room is 1 high, 2.8 m): REACH to use them, a
    // little less to put the sword back on its stand.
    // (On a touch screen one taps what one sees, without walking up to it first.)
    const REACH = (TOUCH ? 3.6 : 1.8) / 2.8;
    const HAND_REACH = TOUCH ? REACH : 0.62;
    // Where the visitor points at: the middle of the window (null), or, for a tap, where the finger was.
    const finger = { x: null, y: null, at: -1e9 };
    // Setup pieces under the crosshair (centre of the screen while the mouse is captured): the nearest
    // one within reach (not the chair while sitting in it).
    // Each target is aimed at by its box (measured once, in its own frame): the things themselves have
    // far too many triangles to test every frame.
    const boxes = new WeakMap();
    const boxOf = object => {
      let box = boxes.get(object);
      if (box) return box;
      object.updateWorldMatrix(true, true);
      const inverse = new THREE.Matrix4().copy(object.matrixWorld).invert();
      const m = new THREE.Matrix4();
      const part = new THREE.Box3();
      box = new THREE.Box3();
      object.traverse(o => {
        if (!o.isMesh || o.isInstancedMesh || !o.geometry.attributes.position) return;
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
        box.union(part.copy(o.geometry.boundingBox).applyMatrix4(m.multiplyMatrices(inverse, o.matrixWorld)));
      });
      const size = box.getSize(new THREE.Vector3()).multiply(object.getWorldScale(new THREE.Vector3()));
      box.userData = { size: size.length() };
      boxes.set(object, box);
      return box;
    };
    const localRay = new THREE.Ray();
    const inverse = new THREE.Matrix4();
    const entry = new THREE.Vector3();
    // How far along the ray it goes into the target's box, and out of it: [in, out], or null.
    const throughBox = object => {
      const box = boxOf(object);
      localRay.copy(raycaster.ray).applyMatrix4(inverse.copy(object.matrixWorld).invert());
      if (!localRay.intersectBox(box, entry)) return null;
      const inside = box.containsPoint(localRay.origin);
      const near = inside ? 0 : entry.applyMatrix4(object.matrixWorld).distanceTo(raycaster.ray.origin);
      return [near, near + box.userData.size * 0.6, box.userData.size];
    };
    const setupTarget = () => {
      if (!setup.group.visible || state.setupReady !== true) return null;
      setRay(finger.x ?? size.width / 2, finger.y ?? size.height / 2);
      const seated = propsRef.current.viewRef?.current?.seated;
      const hits = [];
      for (const target of setup.targets) {
        if (seated && target.id === 'cadeira') continue;
        if (remoteRig.holding && target.id === 'comando') continue;
        if (!target.object) continue;
        const hit = throughBox(target.object);
        if (!hit) continue;
        // (Not through the glass; the glass itself, and its door, from either side.)
        if (target.id !== 'vidro' && target.id !== 'varanda' && setup.behindGlass?.(raycaster.ray.origin, raycaster.ray.at(hit[0], tmp))) continue;
        hits.push({ target, near: hit[0], far: hit[1], size: hit[2] });
      }
      // The nearest, unless a smaller one sits on or in it (the remote on the sofa's arm).
      hits.sort((a, b) => a.near - b.near);
      let picked = hits[0] ?? null;
      hits.forEach(hit => {
        if (hit.size < picked.size && hit.near <= picked.far) picked = hit;
      });
      const best = picked?.target ?? null;
      const bestDistance = picked?.near ?? Infinity;
      state.aimDistance = bestDistance;
      // (What a finger points out may be anywhere in the room: one is taken to it.)
      return finger.x !== null || bestDistance <= (best?.reach ?? REACH) ? best : null;
    };
    // What the crosshair's label says: with the sword in hand only its stand (when near enough);
    // with the remote, the lights and the TV.
    // (What the sword needs is only got ready once somebody goes for it, on the weaker machines.)
    const sharpen = () => isHigh || setup.wreck.arm(renderer, camera, scene, rest);
    const aimLabel = () => {
      // (The TV goes on being pointed at for a while after a tap on it, as it is with the mouse on it.)
      const tapped = TOUCH && performance.now() - finger.at < 4000;
      if (!tapped) setup.aimAt(null);
      if (state.scope || state.watering) return null;
      if (state.board) return boardLabel();
      if (propsRef.current.viewRef?.current?.focusing) return null; // (on the way back)
      const target = setupTarget();
      if (!TOUCH) setup.aimAt(target?.id ?? null, raycaster.ray);
      if (target?.id === 'espada') sharpen();
      if (swordRig.holding) return target?.id === 'espada' && state.aimDistance < HAND_REACH ? 'Guardar a espada' : null;
      if (target?.id === 'tv' && !setup.wreck.broken('tv')) return target.label;
      if (target && setup.wreck.broken(target.id)) return TOUCH ? 'Está partido' : 'Está partido\nC para arranjar tudo';
      if (remoteRig.holding && (!target || target.item || target.id === 'tv' || target.id === 'vidro' || target.id === 'sofa' || target.id === 'cortica' || target.id.startsWith('planta-'))) {
        const resting = propsRef.current.viewRef?.current?.resting;
        if (target?.id === 'sofa' && !resting) return target.label;
        return setup.tv.on ? null : setup.tv.action;
      }
      return target?.label ?? null;
    };
    // Sitting on the sofa: where the eye goes, looking at the TV (room terms).
    const restInfo = id => {
      // (Sitting on it already, the seat beside is the one looked towards.)
      const at = raycaster.ray.at(Math.max(state.aimDistance ?? 0, 0.6 / 2.8), new THREE.Vector3());
      const spot = setup.restSpot(id, at);
      if (!spot) return null;
      setup.group.updateWorldMatrix(true, true);
      [spot.eye, spot.look, spot.out].forEach(v => v.applyMatrix4(setup.group.matrixWorld));
      const dx = spot.look.x - spot.eye.x;
      const dy = spot.look.y - spot.eye.y;
      const dz = spot.look.z - spot.eye.z;
      return {
        kind: id,
        side: (state.seatSide = spot.side),
        x: spot.eye.x,
        depth: -spot.eye.z,
        eyeY: spot.eye.y,
        yaw: Math.atan2(dx, -dz),
        pitch: Math.atan2(dy, Math.hypot(dx, dz)),
        out: { x: spot.out.x, depth: -spot.out.z }
      };
    };
    // The boards over the desk, the contact panel or Lusora's card, up close: state.board = { of ('board', or 'panel' or
    // 'cartao-…', which have rows to click), photo (the
    // sheet's number, or null for all of it), since }.
    // The view stays still; the mouse moves the crosshair (cursor: px from the middle of the window).
    const cursor = { x: 0, y: 0 };
    const moveCursor = (x, y) => {
      cursor.x = Math.min(size.width / 2 - 12, Math.max(12 - size.width / 2, x));
      cursor.y = Math.min(size.height / 2 - 12, Math.max(12 - size.height / 2, y));
      const style = document.documentElement.style;
      style.setProperty('--aim-x', `${cursor.x.toFixed(1)}px`);
      style.setProperty('--aim-y', `${cursor.y.toFixed(1)}px`);
    };
    const showBoard = (photo = null, of = state.board?.of ?? 'board') => {
      const thing = setup[of];
      const place = photo === null ? thing?.frame : thing?.photos[photo];
      if (!place) return;
      // (The servers' console slides out of the rack; a sheet is paper; the rest is light.)
      if (of === 'cartao-servidores') play('gaveta-abrir', { volume: 0.6, rate: 0.72, wait: 0.35 });
      else if (of.startsWith('cartao')) play('campo', { volume: 0.22, rate: 1.5 });
      else if (photo !== null) play('papel', { volume: 0.14, rate: 1.4 });
      state.board = { of, photo, since: performance.now() / 1000 };
      thing.open?.(true);
      moveCursor(0, 0);
      setup.group.updateWorldMatrix(true, true);
      tmp.set(...place.centre).applyMatrix4(setup.group.matrixWorld);
      const k = setup.group.scale.x;
      propsRef.current.onSetupClick?.(
        'cortica',
        { x: tmp.x, y: tmp.y, depth: -tmp.z, width: place.width * k, height: place.height * k, yaw: thing.yaw ?? Math.PI, fill: photo === null ? 0.9 : 0.84 },
        of.startsWith('cartao') ? (thing.rows.length > 1 ? 'cartao' : 'texto') : of === 'panel' ? 'painel' : photo === null ? 'quadro' : 'foto'
      );
    };
    const leaveBoard = () => {
      if (!state.board) return;
      if (state.board.of === 'cartao-servidores') play('gaveta-fechar', { volume: 0.5, rate: 0.85, wait: 0.3 });
      setup[state.board.of].open?.(false);
      state.board = null;
      propsRef.current.onSetupClick?.('cortica', null);
    };
    const rowed = () => (setup[state.board.of].rows ? setup[state.board.of] : null);
    const boardBack = () => (state.board.photo === null ? leaveBoard() : showBoard());
    // The photo under the crosshair (its number), or -1.
    const aimedPhoto = () => {
      const photos = setup[state.board.of]?.photos ?? [];
      setRay(size.width / 2 + cursor.x, size.height / 2 + cursor.y);
      const [hit] = raycaster.intersectObjects(photos.map(photo => photo.mesh), false);
      return hit ? photos.findIndex(photo => photo.mesh === hit.object) : -1;
    };
    const boardLabel = () => {
      const photo = aimedPhoto();
      // (The panel's rows light up instead.)
      if (rowed()) {
        rowed().hover(photo);
        return null;
      }
      // (Nothing over the photo being looked at: the hint below says how to go back.)
      if (photo < 0) return state.board.photo === null ? null : 'Voltar ao quadro';
      return photo === state.board.photo ? null : (setup.board.photos[photo].name ?? 'Ver a foto');
    };
    const clickPanel = () => {
      const panel = rowed();
      const row = panel.rows[aimedPhoto()];
      if (row) play('comando', { volume: 0.4 });
      if (!row) {
        // (Its black glass does nothing: one goes back by the wall around it, or by the button.)
        if (!raycaster.intersectObject(panel.whole, false).length) leaveBoard();
      } else if (row.back) leaveBoard();
      else if (row.pick) row.pick();
      else if (row.copy) navigator.clipboard?.writeText(row.copy).then(() => panel.copied()).catch(() => {});
      else {
        // (Another page may take the mouse: the visitor comes back to the panel as it was.)
        state.board.away = performance.now();
        if (row.href.startsWith('mailto:')) window.location.href = row.href;
        else window.open(row.href, '_blank', 'noopener');
      }
    };
    const clickBoard = () => {
      // (The second click of a double click doesn't undo the first.)
      if (performance.now() / 1000 - state.board.since < 0.45) return;
      if (rowed()) return clickPanel();
      const photo = aimedPhoto();
      if (photo >= 0 && photo !== state.board.photo) showBoard(photo);
      else boardBack();
    };
    const onBoardMove = event => {
      if (state.board && !TOUCH && mouseHeld()) moveCursor(cursor.x + event.movementX, cursor.y + event.movementY);
    };
    const onBoardKey = event => {
      if (!state.board || event.ctrlKey || event.metaKey || event.altKey) return;
      const key = event.key.toLowerCase();
      if (rowed() && ['arrowup', 'arrowdown', 'enter', 'tab'].includes(key)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        const { rows } = rowed();
        if (key === 'enter') return clickBoard();
        const to = key === 'arrowup' || event.shiftKey ? -1 : 1;
        const now = aimedPhoto();
        const row = rows[now < 0 ? (to > 0 ? 0 : rows.length - 1) : (now + to + rows.length) % rows.length];
        row.mesh.getWorldPosition(tmp).project(camera);
        return moveCursor((tmp.x * size.width) / 2, (-tmp.y * size.height) / 2);
      }
      const step = { arrowleft: -1, a: -1, arrowright: 1, d: 1 }[key];
      const back = [' ', 'e', 'w', 's', 'arrowup', 'arrowdown', 'backspace', 'escape'].includes(key);
      if (!step && !back) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.repeat) return;
      const count = setup.board.photos.length;
      if (back) boardBack();
      else if (rowed()) return;
      else showBoard(state.board.photo === null ? (step > 0 ? 0 : count - 1) : (state.board.photo + step + count) % count);
    };
    // Esc lets the mouse go: away from the board and the telescope too. The visitor is still in the room, so
    // the mouse is taken again as soon as the browser allows it: it refuses for a second after Esc, and then
    // may want a key or a click first.
    let stopTaking = null;
    const takeBack = () => {
      stopTaking?.();
      const take = event => {
        if (mouseHeld()) stopTaking?.();
        else if (event?.key !== 'Escape' && !event?.target?.closest?.('[data-ui]')) takeMouse();
      };
      const timers = [1300, 1900].map(ms => window.setTimeout(take, ms));
      window.addEventListener('keydown', take);
      window.addEventListener('pointerdown', take);
      stopTaking = () => {
        timers.forEach(window.clearTimeout);
        window.removeEventListener('keydown', take);
        window.removeEventListener('pointerdown', take);
        stopTaking = null;
      };
    };
    const onLockChange = () => {
      if (mouseHeld()) {
        stopTaking?.();
        return;
      }
      if (state.scope || state.board) takeBack();
      if (state.board && performance.now() - (state.board.away ?? -1e9) < 2500) state.board.away = null;
      else leaveBoard();
      leaveScope();
    };
    // The telescope: up to its eyepiece, then the view from its lens; mouse to aim, wheel to magnify.
    const lookThrough = () => {
      if (state.scope) return;
      setup.group.updateWorldMatrix(true, true);
      const eye = setup.telescope.eye();
      const { yaw, pitch } = setup.telescope.pose;
      state.scope = { yaw, pitch, wantYaw: yaw, wantPitch: pitch, lens: 0, zoom: 1, field: LENSES[0].field, back: null, since: performance.now() / 1000, open: false, told: '' };
      propsRef.current.onSetupClick?.('telescopio', { x: eye.x, y: eye.y, depth: -eye.z, eyeY: eye.y, yaw: Math.PI / 2 + yaw, pitch });
    };
    const leaveScope = () => {
      if (!state.scope) return;
      state.scope = null;
      setup.telescope.moon.look(null);
      setup.telescope.look(0, 0, null);
      propsRef.current.onScope?.(null);
      propsRef.current.onSetupClick?.('telescopio', null);
    };
    const turnScope = (dx, dy) => {
      const s = state.scope;
      if (!s?.open || !mouseHeld()) return;
      // (Across the field at the same pace whatever the power.)
      const pace = (s.field / (TOUCH ? Math.min(size.width, size.height) : size.height)) * 1.1;
      s.wantYaw = Math.min(LIMIT.right, Math.max(LIMIT.left, s.wantYaw + dx * pace));
      s.wantPitch = Math.min(LIMIT.up, Math.max(LIMIT.down, s.wantPitch - dy * pace));
    };
    const onScopeMove = event => TOUCH || turnScope(event.movementX, event.movementY);
    const onScopeWheel = event => {
      const s = state.scope;
      if (s?.open) s.zoom = Math.min(1.35, Math.max(LENSES[s.lens].closest, s.zoom * Math.exp(event.deltaY * 0.0012)));
    };
    // Another eyepiece. The last is for the Moon: the telescope goes to it by itself, and back.
    const changeLens = i => {
      const s = state.scope;
      if (!s?.open || !LENSES[i] || i === s.lens) return;
      play('botao', { volume: 0.5, rate: 0.7 });
      if (LENSES[i].moon) {
        s.back = [s.wantYaw, s.wantPitch];
        const { yaw, pitch } = setup.telescope.moon.at;
        [s.wantYaw, s.wantPitch] = [yaw, pitch];
      } else if (s.back) {
        [s.wantYaw, s.wantPitch] = s.back;
        s.back = null;
      }
      Object.assign(s, { lens: i, zoom: 1, field: LENSES[i].field });
    };
    const onScopeKey = event => {
      if (!state.scope || event.ctrlKey || event.metaKey || event.altKey) return;
      const key = event.key.toLowerCase();
      const step = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, 1], arrowdown: [0, -1] }[key];
      const zoom = { '+': -1, '=': -1, '-': 1 }[key];
      const lens = /^[1-9]$/.test(key) ? Number(key) - 1 : key === 'tab' ? (state.scope.lens + 1) % LENSES.length : -1;
      if (step && state.scope.open) {
        const s = state.scope;
        s.wantYaw = Math.min(LIMIT.right, Math.max(LIMIT.left, s.wantYaw + step[0] * s.field * 0.12));
        s.wantPitch = Math.min(LIMIT.up, Math.max(LIMIT.down, s.wantPitch + step[1] * s.field * 0.12));
      } else if (lens >= 0) changeLens(lens);
      else if (zoom) onScopeWheel({ deltaY: zoom * 180 });
      else if ([' ', 'e', 'w', 'a', 's', 'd', 'backspace', 'escape'].includes(key)) leaveScope();
      else return;
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    const updateScope = (dt, time) => {
      const s = state.scope;
      if (!s) return;
      if (!s.open && time - s.since > 0.9) s.open = true;
      // (A long way to go: at a motor's pace.)
      const far = Math.hypot(s.wantYaw - s.yaw, s.wantPitch - s.pitch) > Math.max(0.03, s.field);
      const k = 1 - Math.exp(-dt / (far ? 0.28 : 0.09));
      s.yaw += (s.wantYaw - s.yaw) * k;
      s.pitch += (s.wantPitch - s.pitch) * k;
      s.field += (LENSES[s.lens].field * s.zoom - s.field) * (1 - Math.exp(-dt / 0.16));
      setup.telescope.set(s.yaw, s.pitch);
      setup.telescope.moon.look(s.open ? s.field : null);
      setup.telescope.look(s.yaw, s.pitch, s.open ? s.field : null);
      if (!s.open) return;
      // (The map in the corner: a dozen times a second is enough for it.)
      const map = propsRef.current.planRef?.current;
      if (map && time - (s.mapped ?? -1) > 0.08) {
        s.found = setup.telescope.drawPlan(map, s.yaw, s.pitch, s.field, s.mapped ? time - s.mapped : 0);
        s.mapped = time;
      }
      const sight = setup.telescope.sight(s.yaw, s.pitch, Math.max(0.006, s.field * 0.3));
      const power = Math.round(LENSES[s.lens].power / s.zoom);
      const told = `${s.lens}|${power}|${sight?.name ?? ''}`;
      if (told === s.told) return;
      s.told = told;
      propsRef.current.onScope?.({ lens: s.lens, power, ...sight });
    };
    // Water a plant: up to its pot, the can in the hand, pour, put it away, straighten up.
    const waterPlant = id => {
      const pot = setup.pot(id);
      if (!pot || state.watering) return;
      setup.group.updateWorldMatrix(true, true);
      [pot.soil, pot.stand].forEach(at => at.applyMatrix4(setup.group.matrixWorld));
      const [dx, dy, dz] = [pot.soil.x - pot.stand.x, pot.soil.y - pot.stand.y, pot.soil.z - pot.stand.z];
      state.watering = { id, ...pot, started: false, since: performance.now() / 1000 };
      propsRef.current.onSetupClick?.(id, { x: pot.stand.x, y: pot.stand.y, depth: -pot.stand.z, eyeY: pot.stand.y, yaw: Math.atan2(dx, -dz), pitch: Math.atan2(dy + 0.05, Math.hypot(dx, dz)), look: true });
    };
    const updateWatering = (dt, time) => {
      const w = state.watering;
      // (Once the visitor is there, or after a moment.)
      if (w && !w.started && (camera.position.distanceTo(w.stand) < 0.02 || performance.now() / 1000 - w.since > 2.5)) {
        w.started = true;
        wateringRig.start(w.soil, w.water, () => {
          state.watering = null;
          propsRef.current.onSetupClick?.(w.id, null);
        });
      }
      wateringRig.update(dt, time, camera);
      sustain('regar', 'regar', 0.5 * wateringRig.flow, { soft: 0.08, loud: true });
    };
    // What the visitor's own body does: a step every so many metres walked, the sofa and the chair as they sit and rise.
    const body = { x: null, z: 0, gone: 0, foot: 0, seat: null, swings: 0 };
    const listenIn = (dt, view) => {
      const { x, z } = camera.position;
      const seat = view?.resting ? 'sofa' : view?.seated ? 'cadeira' : null;
      if (body.x !== null && !seat && !view?.focusing && !state.board && !state.scope) {
        const went = Math.hypot(x - body.x, z - body.z);
        // (Carried somewhere, not walking.)
        if (went < 0.12) body.gone += went;
        if (body.gone > 0.7 / 2.8) {
          body.gone = 0;
          body.foot = 1 + ((body.foot + Math.floor(Math.random() * 3)) % 4);
          play(`passo-${body.foot}`, { volume: 0.2, quiet: true });
        }
      }
      if (seat !== body.seat) play(seat ? 'sentar' : 'levantar', { volume: 0.4, rate: (seat ?? body.seat) === 'sofa' ? 1 : 1.2 });
      if (swordRig.swings !== body.swings) play(`golpe-${1 + (swordRig.swings % 3)}`, swordRig.move === 'stab' ? { volume: 0.3, rate: 1.35, wait: 0.06 } : { volume: 0.42, wait: 0.02 });
      Object.assign(body, { x, z, seat, swings: swordRig.swings });
      setup.hear(dt, camera, Boolean(seat));
    };
    const putSwordBack = () =>
      swordRig.putBack(() => {
        play('espada-guardar', { volume: 0.4 });
        setup.sword.visible = true;
        propsRef.current.onSword?.(false);
      });
    const putRemoteBack = () =>
      remoteRig.putBack(() => {
        setup.held.comando = false;
        propsRef.current.onRemote?.(false);
      });
    // The live desktop on the curved screen: it is cut into upright strips, and each gets the transform that
    // lays it on its own stretch of the glass (--pc-0, --pc-1…). Laid flat it is --pc-width × --pc-height,
    // the size it has at the middle of the screen.
    const corners = Array.from({ length: STRIPS + 1 }, () => [[0, 0], [0, 0]]);
    const placeScreen = () => {
      const [w, h] = setup.screenSize;
      const R = setup.screenCurve;
      setup.screen.updateWorldMatrix(true, false);
      const at = (u, sy) => {
        const t = ((u - 0.5) * w) / R;
        tmp.set(R * Math.sin(t), (sy * h) / 2, R * (1 - Math.cos(t))).applyMatrix4(setup.screen.matrixWorld).project(camera);
        return [((tmp.x + 1) / 2) * size.width, ((1 - tmp.y) / 2) * size.height];
      };
      let moved = 0;
      corners.forEach((pair, i) =>
        [1, -1].forEach((sy, k) => {
          const p = at(i / STRIPS, sy);
          moved = Math.max(moved, Math.abs(p[0] - pair[k][0]), Math.abs(p[1] - pair[k][1]));
          pair[k] = p;
        })
      );
      if (moved < 0.05) return;
      const [high, low] = [at(0.5, 1), at(0.5, -1)];
      const H = Math.round(Math.hypot(low[0] - high[0], low[1] - high[1]));
      const W = Math.round((H * w) / h / STRIPS) * STRIPS;
      const style = document.documentElement.style;
      style.setProperty('--pc-width', `${W}px`);
      style.setProperty('--pc-height', `${H}px`);
      for (let i = 0; i < STRIPS; i++) {
        const [a, b] = [corners[i], corners[i + 1]];
        style.setProperty(`--pc-${i}`, quadTransform(W / STRIPS, H, a[0], b[0], b[1], a[1]));
      }
    };
    // Where the edges of the desk's screen in view are in the window (CSS --screen-left, --screen-right): the
    // arrows to the next screens sit on them.
    const edges = [0, 0];
    const placeArrows = id => {
      const side = setup.screens?.find(s => s.id === id && s.turn);
      const object = side?.object ?? setup.screen;
      const [w, R] = side ? [side.size[0], side.curve] : [setup.screenSize[0], setup.screenCurve];
      object.updateWorldMatrix(true, false);
      [-1, 1].forEach((s, i) => {
        const t = R ? (s * w) / 2 / R : 0;
        tmp.set(R ? R * Math.sin(t) : (s * w) / 2, 0, R ? R * (1 - Math.cos(t)) : 0).applyMatrix4(object.matrixWorld).project(camera);
        const x = ((tmp.x + 1) / 2) * size.width;
        if (Math.abs(x - edges[i]) < 0.1) return;
        edges[i] = x;
        document.documentElement.style.setProperty(i ? '--screen-right' : '--screen-left', `${x.toFixed(1)}px`);
      });
    };
    // Where a click on a setup target leads: the chair's floor position and heading, or, for the
    // screens and the PC, the middle of the ultrawide (all in room terms: x, y, depth into the room).
    const setupInfo = id => {
      setup.group.updateWorldMatrix(true, true);
      if (id === 'cadeira') {
        setup.chair.getWorldPosition(tmp);
        return { x: tmp.x, depth: -tmp.z, yaw: -setup.chair.rotation.y };
      }
      const side = setup.screens?.find(s => s.id === id && s.turn);
      if (side) {
        side.object.getWorldPosition(tmp);
        const k = setup.group.scale.x;
        return { x: tmp.x, y: tmp.y, depth: -tmp.z, width: side.size[0] * k, height: side.size[1] * k, curve: side.curve * k, yaw: -side.turn, fill: 0.9 };
      }
      tmp.copy(setup.screenCentre).applyMatrix4(setup.group.matrixWorld);
      const [w, h] = setup.screenSize;
      return { x: tmp.x, y: tmp.y, depth: -tmp.z, width: w * setup.group.scale.x, height: h * setup.group.scale.x, curve: setup.screenCurve * setup.group.scale.x };
    };
    // The pointer (window px) on one of the side screens, or a key: see sidescreens.js, touch.
    setupInfo.touch = (id, what, x, y) => {
      const side = setup.screens.find(s => s.id === id);
      if (!side?.page) return null;
      if (x == null) return (play('comando', { volume: 0.3 }), side.page.touch(what));
      raycaster.setFromCamera(new THREE.Vector2((x / size.width) * 2 - 1, 1 - (y / size.height) * 2), camera);
      const layers = raycaster.layers.mask;
      raycaster.layers.enableAll();
      const [on] = raycaster.intersectObject(side.object, false);
      raycaster.layers.mask = layers;
      const done = on ? side.page.touch(what, on.uv.x, on.uv.y) : null;
      if (done && what === 'press') play('comando', { volume: 0.3 });
      return done;
    };
    setupInfo.broken = id => setup.wreck.broken(id);
    // For the fingers (Touch.jsx): a tap (window px), and, at the telescope, a drag and a pinch (how much closer).
    setupInfo.tap = (x, y) => {
      const p = propsRef.current;
      if (!p.active || !p.vanish || !mouseHeld()) return;
      Object.assign(finger, { x, y, at: performance.now() });
      if (state.board) moveCursor(x - size.width / 2, y - size.height / 2);
      use();
      finger.x = finger.y = null;
    };
    setupInfo.drag = (dx, dy) => turnScope(dx, dy);
    setupInfo.pinch = by => onScopeWheel({ deltaY: -Math.log(by) / 0.0012 });
    setupInfo.lens = i => changeLens(i);
    if (propsRef.current.setupRef) propsRef.current.setupRef.current = setupInfo;
    const hitItem = () => {
      const candidates = showcase.filter(s => s.holder.visible && s.progress > 0.6).map(s => s.hit);
      const [first] = raycaster.intersectObjects(candidates, false);
      return first ? showcase.find(s => s.hit === first.object) : null;
    };

    const explode = time => {
      state.explodeAt = time;
      particles.captured = false;
      if (reduce) return;
      robot.root.updateWorldMatrix(true, true);
      inverseRoot.copy(robot.root.matrixWorld).invert();
      let total = 0;
      robotMeshes.forEach(m => (total += m.geometry.attributes.position.count));
      const stride = Math.max(1, Math.ceil(total / byTier(2600, 2600, 900)));
      const home = [];
      robotMeshes.forEach(mesh => {
        const position = mesh.geometry.attributes.position;
        const matrix = new THREE.Matrix4().multiplyMatrices(inverseRoot, mesh.matrixWorld);
        for (let i = 0; i < position.count; i += stride) {
          tmp.fromBufferAttribute(position, i).applyMatrix4(matrix);
          home.push(tmp.x, tmp.y, tmp.z);
        }
      });
      const count = home.length / 3;
      const vel = new Float32Array(count * 3);
      const seed = new Float32Array(count);
      for (let i = 0; i < count; i++) {
        const x = home[i * 3];
        const y = home[i * 3 + 1] - 0.3;
        const z = home[i * 3 + 2];
        const len = Math.hypot(x, y, z) || 1;
        const speed = 0.35 + Math.random() * 0.9;
        vel[i * 3] = (x / len) * speed + (Math.random() - 0.5) * 0.3;
        vel[i * 3 + 1] = (y / len) * speed + 0.15 + Math.random() * 0.2;
        vel[i * 3 + 2] = (z / len) * speed + (Math.random() - 0.5) * 0.3;
        seed[i] = Math.random();
      }
      if (particles.points) {
        robot.root.remove(particles.points);
        particles.points.geometry.dispose();
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(home), 3));
      geometry.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
      particles.points = new THREE.Points(geometry, particleMaterial);
      particles.points.frustumCulled = false;
      particles.home = new Float32Array(home);
      particles.from = new Float32Array(home.length);
      particles.vel = vel;
      robot.root.add(particles.points);
    };

    const updateParticles = (e, dt) => {
      const points = particles.points;
      if (!points) return;
      const pos = points.geometry.attributes.position.array;
      if (e < 1.7) {
        const drag = Math.exp(-2.4 * dt);
        for (let i = 0; i < pos.length; i++) {
          pos[i] += particles.vel[i] * dt;
          particles.vel[i] *= drag;
        }
      } else {
        if (!particles.captured) {
          particles.from.set(pos);
          particles.captured = true;
        }
        const k = ease(clamp01((e - 1.7) / 1.25));
        for (let i = 0; i < pos.length; i++) pos[i] = particles.from[i] + (particles.home[i] - particles.from[i]) * k;
      }
      points.geometry.attributes.position.needsUpdate = true;
      particleMaterial.uniforms.uOpacity.value =
        smooth(0, 0.1, e) * (1 - smooth(EXPLODE_TOTAL - 0.15, EXPLODE_TOTAL, e));
    };

    // A button of the remote in the hand: the thumb goes down and the TV obeys.
    const pressRemote = (button, channel) => {
      const time = performance.now() / 1000;
      if (setup.wreck.broken('tv')) return void (remoteRig.press(time), play('comando', { volume: 0.4 }));
      if (button === 'channel') setup.tv.setChannel(channel, time);
      else setup.tv.press(button, time);
      remoteRig.press(time);
      play('comando', { volume: 0.4 });
    };

    const onPointerMove = event => {
      pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
      pointer.y = (event.clientY / window.innerHeight) * 2 - 1;
      pointer.cx = event.clientX;
      pointer.cy = event.clientY;
      // Over HTML (labels, terminal…) the UI owns the hover state.
      pointer.overUi = Boolean(event.target.closest?.('[data-ui]'));
      pointer.moved = true;
    };

    // (A fingertip is no crosshair: if there is nothing right under it, what is just beside it.)
    const underFinger = () => {
      const found = setupTarget();
      if (found || finger.x === null) return found;
      const { x, y } = finger;
      for (let i = 0; i < 8; i++) {
        finger.x = x + 16 * Math.cos((i * Math.PI) / 4);
        finger.y = y + 16 * Math.sin((i * Math.PI) / 4);
        const beside = setupTarget();
        if (beside) return beside;
      }
      Object.assign(finger, { x, y });
      return setupTarget();
    };
    // A click in the room, on whatever the crosshair points at (or a tap, on what is under the finger).
    const use = () => {
      const p = propsRef.current;
      if (state.board) {
        clickBoard();
        return;
      }
      if (state.scope) {
        if (state.scope.open && !TOUCH) leaveScope();
        return;
      }
      // Still stepping back from the boards or the panel: a hasty click must not open them again.
      if (p.viewRef?.current?.focusing) {
        if (!p.screen) p.onSetupClick?.('cortica', null);
        return;
      }
      if (state.watering) return;
      const time = performance.now() / 1000;
      const target = underFinger();
      if (finger.x !== null) {
        setup.aimAt(target?.id ?? null, raycaster.ray, true);
        // (The sword goes where the finger did.)
        slash.position.copy(raycaster.ray.origin);
        slash.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
        slash.lookAt(tmp.copy(raycaster.ray.origin).sub(raycaster.ray.direction));
        slash.updateMatrixWorld();
      }
      // Sword in hand: a click on its stand, close by, puts it back; any other is a swing (G too).
      if (swordRig.holding) {
        if (target?.id === 'espada' && state.aimDistance < HAND_REACH) putSwordBack();
        else swordRig.swing();
        return;
      }
      // (What the sword has broken no longer does anything.)
      if (target && setup.wreck.broken(target.id)) return;
      const resting = p.viewRef?.current?.resting;
      // Remote in hand: lamps, switches, doors and drawers still work; the sofa still
      // takes you; anything else is the remote's OK button (next channel, or OK in the streaming app).
      if (remoteRig.holding) {
        if (target?.id === 'sofa' && !resting) p.onSetupClick?.(target.id, restInfo(target.id));
        else if (target?.id === 'tv') {
          setup.toggle('tv', time);
          remoteRig.press(time);
        } else if (target && target.id !== 'vidro' && setup.toggle(target.id, time)) return;
        else if (!setup.tv.on) pressRemote('ok');
        return;
      }
      if (target?.id === 'espada') {
        setup.sword.visible = false;
        sharpen();
        swordRig.pickUp();
        play('espada-tirar', { volume: 0.4, wait: 0.15 });
        p.onSword?.(true);
      } else if (target?.item) {
        // It stands for a part of the portfolio: open it.
        window.setTimeout(releaseMouse, 0);
        p.onOpenItem?.(target.item);
      } else if (target?.id === 'telescopio') {
        lookThrough();
      } else if (target?.id === 'cortica') {
        showBoard(null, 'board');
      } else if (target?.id === 'contactos') {
        showBoard(null, 'panel');
      } else if (target?.card) {
        showBoard(null, target.card);
      } else if (target?.id.startsWith('planta-')) {
        waterPlant(target.id);
      } else if (target?.id === 'comando') {
        setup.held.comando = true;
        remoteRig.pickUp();
        p.onRemote?.(true);
      } else if (target?.id === 'sofa') {
        const was = state.seatSide;
        const info = restInfo(target.id);
        // (Seated, a click on the other seat moves over to it; on one's own, up.)
        if (resting === target.id && was === info.side) p.onSetupClick?.(null);
        else p.onSetupClick?.(target.id, info);
      } else if (target && setup.toggle(target.id, time)) {
        // Switched or opened in place.
      } else if (target) p.onSetupClick?.(target.id, setupInfo(target.id));
      else if (p.viewRef?.current?.seated && !TOUCH) p.onSetupClick?.(null);
    };

    const onPointerDown = event => {
      const p = propsRef.current;
      if (!p.active || state.startedAt < 0) return;
      // Sword in hand: the right button thrusts.
      if (event.button === 2 && p.vanish && swordRig.holding && mouseHeld() && !state.board && !state.scope && !state.watering && !p.viewRef?.current?.focusing) {
        swordRig.stab();
        return;
      }
      if (event.button !== 0) return;
      if (event.target.closest?.('[data-ui]')) return;
      // First person: clicks go to whatever the crosshair points at (only once the mouse is captured).
      if (p.vanish) {
        // (A finger's tap comes through Touch.jsx.)
        if (mouseHeld() && !TOUCH) use();
        return;
      }
      if (bugs.active) {
        robot.head.getWorldPosition(headPos);
        if (bugs.shoot(event.clientX, event.clientY, headPos, size)) state.shotAt = performance.now() / 1000;
      }
      // During the game (countdown included) clicks only shoot: LUX can't be poked or blown up.
      if (bugs.active || p.gameOn) return;
      setRay(event.clientX, event.clientY);
      const item = hitItem();
      if (item) {
        p.onOpenItem?.(item.item);
        return;
      }
      if (state.explodeAt >= 0 || p.vanish || !hitRobot()) return;
      const time = performance.now() / 1000;
      state.clicks = time - state.lastClick > CLICK_RESET ? 1 : state.clicks + 1;
      state.lastClick = time;
      state.flinch = 1;
      p.onRobotClick?.(state.clicks);
      if (state.clicks >= EXPLODE_AT) {
        state.clicks = 0;
        explode(time);
        p.onExplode?.();
      }
    };

    // WASD: out in space, between games, LUX can be walked around.
    const walk = { x: 0, z: 0, heading: 0, moving: 0, keys: new Set() };
    const WALK_KEYS = { w: 1, a: 1, s: 1, d: 1 };
    const typing = target => target?.closest?.('input, textarea, [contenteditable="true"]');
    const onKeyDown = event => {
      const key = event.key.toLowerCase();
      if (key === 'g' && swordRig.holding && !typing(event.target)) {
        putSwordBack();
        return;
      }
      // C: whatever the sword has broken is whole again.
      if (key === 'c' && propsRef.current.vanish && !event.repeat && !event.ctrlKey && !event.metaKey && !propsRef.current.pcOpen && !typing(event.target) && !state.board && !state.scope) {
        setup.wreck.repair();
        return;
      }
      if (!WALK_KEYS[key] || !propsRef.current.walk || typing(event.target) || event.ctrlKey || event.metaKey) return;
      walk.keys.add(key);
    };
    // The remote's keys: R puts it down, P is power, the numbers go to a channel, the arrows, Enter and
    // Backspace are its own buttons. Caught before anyone else, so the arrows don't walk (or get up
    // from the sofa) while it's in the hand.
    const REMOTE_KEYS = { arrowup: 'up', arrowdown: 'down', arrowleft: 'left', arrowright: 'right', enter: 'ok', backspace: 'back', p: 'power' };
    const onRemoteKey = event => {
      if (!remoteRig.holding || propsRef.current.pcOpen || typing(event.target) || event.ctrlKey || event.metaKey || event.altKey) return;
      const key = event.key.toLowerCase();
      const channel = /^[1-9]$/.test(key) ? Number(key) - 1 : -1;
      const known = key === 'r' || REMOTE_KEYS[key] || (channel >= 0 && channel < TV_CHANNEL_COUNT);
      if (!known) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.repeat && !key.startsWith('arrow')) return;
      if (key === 'r') putRemoteBack();
      else if (channel >= 0) pressRemote('channel', channel);
      else pressRemote(REMOTE_KEYS[key]);
    };
    const onKeyUp = event => walk.keys.delete(event.key.toLowerCase());
    // The wheel turns the knob that is aimed at; else, remote in hand, channel up and down.
    const onWheel = event => {
      if (!mouseHeld() || Math.abs(event.deltaY) < 1 || state.scope || state.board) return;
      const time = performance.now() / 1000;
      const { turns } = setupTarget() ?? {};
      if (turns) {
        if (time - state.wheelAt < 0.12) return;
        state.wheelAt = time;
        turns(event.deltaY < 0 ? 1 : -1);
        return;
      }
      if (!remoteRig.holding) return;
      if (time - state.wheelAt < 0.25) return;
      state.wheelAt = time;
      pressRemote(event.deltaY > 0 ? 'next' : 'prev');
    };
    const onBlur = () => walk.keys.clear();

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('mousemove', onBoardMove, { passive: true });
    window.addEventListener('mousemove', onScopeMove, { passive: true });
    window.addEventListener('wheel', onScopeWheel, { passive: true });
    window.addEventListener('keydown', onScopeKey, true);
    document.addEventListener('pointerlockchange', onLockChange);
    window.addEventListener('keydown', onBoardKey, true);
    window.addEventListener('keydown', onRemoteKey, true);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('blur', onBlur);

    const pose = (r, time, mood) => {
      const { wave, dance, flinch } = mood;
      const walking = mood.walking ?? 0;
      r.bot.position.y = reduce
        ? 0
        : dance
          ? Math.abs(Math.sin(time * 5)) * 0.05
          : Math.sin(time * 1.6) * 0.018 + 0.01 + walking * Math.abs(Math.sin(time * 9)) * 0.025;
      r.bot.position.x = flinch * Math.sin(time * 70) * 0.012;
      r.bot.rotation.y = dance ? Math.sin(time * 5) * 0.7 : mood.turn;
      // A little lean forward and sway while walking.
      r.bot.rotation.x = walking * 0.12;
      r.bot.rotation.z = flinch * Math.sin(time * 55) * 0.08 + (dance ? Math.sin(time * 10) * 0.08 : 0) + walking * Math.sin(time * 9) * 0.05;
      // Looks at the cursor, unless something more interesting happens (mood.gaze: yaw/pitch).
      const yaw = mood.gaze ? mood.gaze.yaw : pointer.x * 0.55;
      const pitch = mood.gaze ? mood.gaze.pitch : pointer.y * 0.3;
      r.head.rotation.y += (yaw - r.head.rotation.y) * 0.1;
      r.head.rotation.x += (pitch - r.head.rotation.x) * 0.1;
      r.head.rotation.z = dance ? Math.sin(time * 10) * 0.25 : Math.sin(time * 0.9) * 0.04;
      const [left, right] = r.arms;
      if (dance) {
        left.rotation.z = -2.3 - Math.sin(time * 10) * 0.6;
        right.rotation.z = 2.3 - Math.sin(time * 10) * 0.6;
      } else {
        left.rotation.z += (-0.14 - Math.sin(time * 1.3) * 0.04 - left.rotation.z) * 0.15;
        const target = wave ? 2.5 + Math.sin(time * 10) * 0.35 : mood.point ? 1.25 : 0.14 + Math.sin(time * 1.3 + 1) * 0.04;
        right.rotation.z += (target - right.rotation.z) * 0.15;
      }
      const blink = time % 4.2 < 0.12 ? 0.15 : 1;
      r.eyes.forEach(eye => {
        eye.scale.y = blink * (1 - mood.anger * 0.45);
        eye.rotation.z = (eye.position.x > 0 ? 1 : -1) * mood.anger * 0.6;
      });
      r.tip.scale.setScalar(0.8 + 0.4 * (0.5 + 0.5 * Math.sin(time * (4 + mood.anger * 14))));
      r.core.scale.setScalar(0.85 + 0.2 * Math.sin(time * 2.4));
      r.pad.scale.setScalar(mood.pad);
      r.cone.scale.y = 0.85 + Math.sin(time * 3) * 0.08;
      if (!reduce) r.spin?.(time);
    };

    const placeLabel = (el, x, y, z, opacity) => {
      tmp.set(x, y, z).project(camera);
      const px = (tmp.x * 0.5 + 0.5) * size.width;
      const py = (0.5 - tmp.y * 0.5) * size.height;
      el.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) translate(-50%, -100%)`;
      el.style.opacity = opacity.toFixed(3);
      el.style.visibility = opacity < 0.02 ? 'hidden' : 'visible';
    };

    const frame = now => {
      const p = propsRef.current;
      const time = now / 1000;
      const dt = state.last ? Math.min(0.05, Math.max(0, time - state.last)) : 1 / 60;
      if (state.cameIn && setup.group.visible && (!reduce || !isHigh) && state.last && time - state.last < 0.5) {
        quality.quiet += time - state.last;
        // (The coming in and the first seconds after it don't count; what was given up comes back once there is
        // room for it, though not over and over.)
        if (quality.quiet > 4) {
          quality.sum += time - state.last;
          quality.frames += 1;
          if (quality.frames >= 90) {
            const each = quality.sum / quality.frames;
            quality.sum = quality.frames = 0;
            quality.easy = each < 1 / 50 ? quality.easy + 1 : 0;
            // (A phone that saves its battery draws thirty a second, however little there is to draw.)
            if (each > 1 / (isLow ? 26 : 34) && quality.step < 4) setQuality(quality.step + 1);
            else if (quality.easy >= 3 && quality.step > 0 && quality.back < 3) {
              quality.back += 1;
              setQuality(quality.step - 1);
            }
          }
        }
      }
      state.last = time;
      updateScope(dt, time);
      const { aspect, camZ, f, roomDepth, dolly, panX, panZ } = syncCamera();
      if (!p.active) {
        if (!state.cleared) renderer.clear();
        state.cleared = true;
        return;
      }
      if (state.startedAt < 0) state.startedAt = time;
      const t = time - state.startedAt;

      // Screen layout: terminal column on the left, then the robot, then the holograms.
      // Positions are chosen in pixels and converted to world x at the object's depth.
      const inRoomSection = portalDepths.length > 0 && camZ > portalDepths[0] - 0.6;
      // Out in space LUX comes back to the middle to present the game, and only steps aside
      // (bubble closed) while it is being played.
      // (only once the room has started to open: before that the end of the tunnel is a section)
      const inSpace =
        portalDepths.length > 0 && camZ + dolly > portalDepths.at(-1) - 0.3 && (p.openRef?.current ?? 0) > 0;
      const inSection = inRoomSection && (!inSpace || Boolean(p.gameOn));
      const desktop = size.width >= 640; // terminal docked in the left column (see the anchor below)
      const termRight = desktop ? 16 + Math.min(330, Math.max(240, size.width * 0.26)) : 0;
      const toWorldX = (px, depth) => ((px - size.width / 2) / size.height) * (depth / EYE);
      const robotDepth = EYE + ROBOT_DEPTH;
      const homeX = aspect < 0.8 ? 0 : -Math.min(0.12, aspect * 0.06);
      const sectionX = desktop ? toWorldX(termRight + 80, robotDepth) : -(aspect / 2) * 0.55;
      // Always stand on the floor: keep the robot (and its pad) inside the corridor's walls.
      const floorEdge = Math.max(0, aspect / 2 - 0.24);
      // During the game LUX stands in the middle of the screen and the bugs converge on him.
      const targetX = inSpace && p.gameOn ? 0 : Math.max(-floorEdge, inSection ? sectionX : homeX);
      const regionLeft = desktop ? termRight + 170 : size.width * 0.1;
      const regionRight = size.width - (desktop ? 50 : 10);
      state.robotX = state.robotX === null ? targetX : state.robotX + (targetX - state.robotX) * (1 - Math.exp(-dt / 0.5));
      // Walking (WASD) in space: W goes away from the camera, S comes back; kept on screen.
      const canWalk = Boolean(p.walk) && inSpace;
      if (!canWalk) walk.keys.clear();
      const dx = (walk.keys.has('d') ? 1 : 0) - (walk.keys.has('a') ? 1 : 0);
      const dz = (walk.keys.has('w') ? 1 : 0) - (walk.keys.has('s') ? 1 : 0);
      const moving = dx !== 0 || dz !== 0;
      // walk.x/z are floor coordinates; the floor itself slides by (panX, panZ) when the view is
      // dragged, so on screen LUX sits at walk − pan.
      if (moving) {
        const len = Math.hypot(dx, dz);
        walk.x += (dx / len) * WALK_SPEED * dt;
        walk.z += (dz / len) * WALK_SPEED * dt;
        const relZ = Math.min(4, Math.max(-0.45, walk.z - panZ));
        walk.z = relZ + panZ;
        const edge = (aspect / 2) * 0.82 * ((robotDepth + relZ) / EYE);
        walk.x = Math.min(edge - state.robotX, Math.max(-edge - state.robotX, walk.x - panX)) + panX;
        // Face the way it walks (0 = towards the camera, PI = away).
        const target = Math.atan2(dx, -dz);
        let diff = target - walk.heading;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        walk.heading += diff * (1 - Math.exp(-dt / 0.12));
      } else if (!canWalk) {
        // Back in front of the camera (for the game, or when the room closes around us).
        const k = 1 - Math.exp(-dt / 0.6);
        walk.x += (panX - walk.x) * k;
        walk.z += (panZ - walk.z) * k;
      }
      if (!moving) walk.heading -= Math.atan2(Math.sin(walk.heading), Math.cos(walk.heading)) * (1 - Math.exp(-dt / 0.35));
      walk.moving += ((moving ? 1 : 0) - walk.moving) * (1 - Math.exp(-dt / 0.15));
      // The robot stays put when the camera eases back during the unfold (dolly).
      // …but never behind the back wall (the room's walls hide what is beyond them).
      robot.root.position.set(state.robotX + walk.x - panX, FLOOR, -Math.min(camZ + dolly + ROBOT_DEPTH + walk.z - panZ, roomDepth - 0.3));
      reflection.root.position.copy(robot.root.position);
      // The entrance shows the title (holo/title.js), not the guide.
      robot.root.visible = reflection.root.visible = false;

      // Materialize the robot: projector pad, then a scanline builds it from the floor up.
      const progress = reduce ? 1 : clamp01((t - REVEAL_START) / REVEAL_TIME);
      const reveal = progress >= 1 ? 10 : FLOOR + progress * ROBOT_HEIGHT * ROBOT_SCALE;
      const flicker = t < 2.4 && !reduce ? (Math.sin(time * 70) > -0.6 ? 1 : 0.35) : 1;
      const done = REVEAL_START + REVEAL_TIME;

      if (time - state.lastClick > CLICK_RESET) state.clicks = 0;
      state.anger += (state.clicks / EXPLODE_AT - state.anger) * (1 - Math.exp(-dt / 0.2));
      state.flinch *= Math.exp(-dt / 0.12);
      state.flash *= Math.exp(-dt / 0.25);
      const alert = p.mode === 'alert';
      const themeColor = alert ? palette.alert : palette.normal;
      color.copy(themeColor).lerp(palette.angry, state.anger * 0.85);
      main.shared.uColor.value.copy(color);
      mirror.shared.uColor.value.copy(color);

      // Hover from the 3D scene or from the HTML label.
      if (pointer.moved && !pointer.overUi) {
        pointer.moved = false;
        setRay(pointer.cx, pointer.cy);
        const item = hitItem();
        const id = item?.item.id ?? null;
        if (id !== state.hoverItem) {
          state.hoverItem = id;
          p.onHoverItem?.(id);
        }
        const hovering = Boolean(item) || (!p.vanish && hitRobot());
        if (hovering !== state.hoverRobot) {
          state.hoverRobot = hovering;
          document.documentElement.classList.toggle('is-robot-hover', hovering);
        }
      }
      const hoverId = p.hoverId ?? state.hoverItem;
      const focused = showcase.find(s => s.item.id === hoverId);

      const mood = {
        wave: !reduce && t > done && t < done + 2.6,
        dance: alert && !reduce,
        flinch: state.flinch,
        anger: state.anger,
        pad: Math.min(1, t / PAD_IN),
        point: (Boolean(focused) || time - (state.shotAt ?? -9) < 0.35) && !reduce,
        turn: (inSection && !(inSpace && p.gameOn) ? 0.35 : 0) * (1 - state.watch) + Math.PI * 0.9 * state.watch + walk.heading,
        walking: walk.moving,
        gaze: state.watch > 0.01 ? { yaw: 0, pitch: (state.watchPitch ?? 0) * state.watch } : null
      };
      // Solid pass: a second scan line once the hologram is complete (again after reassembling).
      // The guide is a hologram through and through: it never turns solid.
      state.solidT = 0;
      // ENTRAR: LUX leaves the way it came, top down: first the solid shell scans away, then the
      // hologram, then the projector pad folds up.
      if (p.vanish) state.vanishT = reduce ? 1 : Math.min(1, (state.vanishT ?? 0) + dt / 1.45);
      else state.vanishT = 0;
      const vanishT = state.vanishT;
      const shellOut = smooth(0, 1, clamp01(vanishT / 0.45));
      const holoOut = clamp01((vanishT - 0.3) / 0.5);
      const robotSolidK = smooth(0, 1, state.solidT) * (1 - shellOut);
      const robotLow = FLOOR + 0.12 * ROBOT_SCALE;
      const robotHigh = FLOOR + ROBOT_HEIGHT * ROBOT_SCALE + 0.02;
      robotSolid.shared.uSolidReveal.value =
        vanishT > 0
          ? shellOut >= 1 ? -10 : robotLow + (robotHigh - robotLow) * (1 - shellOut)
          : state.solidT <= 0 ? -10 : state.solidT >= 1 ? 10 : robotLow + (robotHigh - robotLow) * robotSolidK;
      const holoReveal = holoOut <= 0 ? reveal : holoOut >= 1 ? -10 : FLOOR + (ROBOT_HEIGHT * ROBOT_SCALE + 0.02) * (1 - holoOut);
      const vanishFlicker = vanishT > 0 && vanishT < 1 && !reduce ? (Math.sin(time * 63) > -0.3 ? 1 : 0.4) : 1;
      robotSolid.shared.uGlow.value.copy(color);
      [
        [main, 1 - 0.7 * robotSolidK],
        [mirror, 0.16]
      ].forEach(([mats, opacity]) => {
        mats.shared.uTime.value = time;
        mats.shared.uReveal.value = holoReveal;
        mats.shared.uOpacity.value = opacity * flicker * vanishFlicker * (1 + state.flash * 1.5);
      });
      mood.pad *= 1 - clamp01((vanishT - 0.4) / 0.3);
      if (vanishT >= 1) robot.root.visible = reflection.root.visible = false;
      // The title hangs where the guide used to stand, at the same depth.
      title.update({ t: t - 0.2, time, aspect, depth: -Math.min(camZ + dolly + (TOUCH ? 0.15 : ROBOT_DEPTH), roomDepth - 0.3), out: clamp01(vanishT / 0.7), reduce, hover: Boolean(p.enterRef?.current?.matches(':hover, :focus-visible')), over: [...(p.languagesRef?.current?.children ?? [])].map(b => b.matches(':hover, :focus-visible')) });

      // The room scans in first, then what stands in it.
      if (p.vanish) {
        if (state.enteredAt == null) (state.enteredAt = time), (state.entered = 0);
        // (On a clock of its own: should the computer be held up, the scan goes on from where it was instead of leaping.)
        else state.entered += Math.min(dt, 0.034);
        const since = reduce ? 1e3 : state.entered - ENTRY_DELAY;
        setup.group.visible = since > 0;
        const half = ROOM_HALF;
        const scale = SETUP_SCALE;
        setup.group.scale.setScalar(scale);
        setup.fitWall(half / scale, (ROOM_DEPTH - ROOM_FRONT) / scale, ROOM_HIGH / scale);
        setup.group.position.set(0, FLOOR, -roomDepth);
        roomObstacles.list = setup.obstacles.map(o => ({ x0: o.x0 * scale, x1: o.x1 * scale, d0: roomDepth - o.z1 * scale, d1: roomDepth - o.z0 * scale, sitThrough: o.sitThrough }));
        // The chair goes where the visitor rolled it.
        const chairAt = propsRef.current.viewRef?.current?.chair;
        if (chairAt) {
          setup.chair.position.set(chairAt.x / scale, 0, (roomDepth - chairAt.depth) / scale);
          setup.chair.rotation.y = -chairAt.yaw;
        }
        // Standing, the chair is in the way too (seated, it's under you).
        {
          const c = setup.chair.position;
          const r = 0.085;
          roomObstacles.list.push({ x0: (c.x - r) * scale, x1: (c.x + r) * scale, d0: roomDepth - (c.z + r) * scale, d1: roomDepth - (c.z - r) * scale, sitThrough: true });
        }
        // Lights, doors, drawers and the TV.
        setup.update(dt, time, camera.position);
        listenIn(dt, p.viewRef?.current);
        scene.environmentIntensity = setup.ambient;
        // (Shadows every other frame are plenty.)
        state.shadowTurn = !state.shadowTurn;
        // (None while the room is still empty, and seldom while things come in.)
        state.pictures = (state.pictures ?? 0) + 1;
        renderer.shadowMap.needsUpdate = setup.forming ? setup.forming === 'things' && state.pictures % 6 === 0 : state.shadowTurn;
        if (state.cameIn) setup.setScan(10, time);
        else {
          const { covered, usable, done } = setup.comeIn(Math.max(0, since), time, camera.position);
          roomLights.covered = covered;
          state.setupReady = usable;
          state.cameIn = roomLights.formed = done;
          if (done) p.onFormed?.();
          if (done && !isHigh && !state.after) (state.after = true), afterwards().catch(error => console.warn(error));
        }
        // While the PC is being used (or the camera is on its way to it), where its screen is in the
        // window (CSS --pc-*), so the live desktop sits exactly on it.
        const view = p.viewRef?.current;
        if (p.pcOpen || view?.focusing) placeScreen();
        if (p.screen) placeArrows(p.screen);
        setup.screens.forEach(({ id, page }) => page && (page.attend(p.screen === id), page.update(time)));
        // The screen's picture is painted as seen from where the camera stops to use the PC, so it
        // is repainted when that changes (window size, scale) and each minute for its clock. Soon
        // after the change, not on every frame of a window resize.
        const paintKey = `${size.width}x${size.height}:${scale.toFixed(4)}:${view?.f / roomLights.lens}:${Math.floor(Date.now() / 60000)}`;
        if (view?.f && paintKey !== state.paintKey) {
          if (paintKey !== state.paintWant) {
            state.paintWant = paintKey;
            state.paintAt = time + (state.paintKey ? 0.25 : 0);
          }
          if (time >= state.paintAt) {
            state.paintKey = paintKey;
            setup.paintScreen({ width: size.width, height: size.height, f: view.f / roomLights.lens, scale });
          }
        }
        // What the crosshair points at (for its label), reported only when it changes.
        const aimed = mouseHeld() ? aimLabel() : null;
        if (aimed !== state.aimed) {
          state.aimed = aimed;
          p.onAim?.(aimed);
        }
      } else {
        state.enteredAt = null;
        setup.group.visible = false;
        roomObstacles.list = [];
        roomLights.covered = roomLights.formed = state.cameIn = state.setupReady = false;
      }
      swordRig.update(dt, time);
      setup.wreck.update(dt, camera);
      if (setup.wreck.harmed !== Boolean(state.harmed)) {
        state.harmed = setup.wreck.harmed;
        p.onHarm?.(state.harmed);
      }
      remoteRig.update(dt, time);
      updateWatering(dt, time);
      pose(robot, time, mood);
      pose(reflection, time, mood);

      // Explode / reassemble.
      if (state.explodeAt >= 0) {
        const e = time - state.explodeAt;
        const total = reduce ? 0.8 : EXPLODE_TOTAL;
        robot.bot.visible = reflection.bot.visible = !(e > 0.12 && e < total);
        particleMaterial.uniforms.uPixel.value = f * size.height * renderer.getPixelRatio();
        if (!reduce) updateParticles(e, dt);
        if (e >= total) {
          state.explodeAt = -1;
          state.anger = 0;
          state.flash = 1;
          if (particles.points) particles.points.visible = false;
          p.onReassembled?.();
        } else if (particles.points) {
          particles.points.visible = true;
        }
      }

      // Unfolding room. GridScan runs the clock (openRef = seconds into the sequence, played
      // backwards when we leave) and stops drawing each wall as the matching panel starts to move.
      {
        const u = p.openRef?.current ?? 0;
        const half = aspect / 2;
        const near = Math.max(0, camZ - 2);
        const length = roomDepth - near;
        [walls.left, walls.right].forEach(({ pivot, mesh, material }, side) => {
          const sign = side ? 1 : -1;
          pivot.position.set(sign * half, FLOOR, -(near + length / 2));
          pivot.rotation.set(0, 0, -sign * wallAngle(side ? 'right' : 'left', u));
          mesh.scale.set(length, 1, 1);
          mesh.position.set(0, 0.5, 0);
          material.uniforms.uSize.value.set(length, 1);
        });
        const backAngle = wallAngle('back', u);
        walls.back.pivot.position.set(0, FLOOR, -roomDepth);
        walls.back.pivot.rotation.set(-backAngle, 0, 0);
        walls.back.mesh.scale.set(aspect, 1, 1);
        walls.back.mesh.position.set(0, 0.5, 0);
        walls.back.material.uniforms.uSize.value.set(aspect, 1);
        const lift = ceilingLift(u);
        walls.ceiling.pivot.position.set(0, 0.5 + lift * 2.2, -(near + length / 2));
        walls.ceiling.mesh.scale.set(aspect, length, 1);
        walls.ceiling.material.uniforms.uSize.value.set(aspect, length);
        Object.entries(walls).forEach(([name, { pivot, material }]) => {
          // (The office has its own shell, bigger than these: standing inside it they'd hide its lights.)
          pivot.visible = u > 0 || !p.vanish;
          material.uniforms.uCamZ.value = camZ;
          const shown = handover(name, u);
          // Once a wall lies flat it melts into the endless floor GridScan draws underneath.
          const landed = name === 'ceiling' ? 0 : clamp01((u - landedAt(name)) / 0.35);
          material.uniforms.uOpacity.value = name === 'ceiling' ? shown * (1 - smooth(0.2, 0.9, lift)) : shown * (1 - landed);
        });
        // Only while the room is open to space: closed, the endless floor would hide the
        // city below the horizon, and the stars would show on the walls.
        floorMask.visible = stars.visible = u > 0;
        floorMask.position.set(camera.position.x, FLOOR - 0.001, camera.position.z);
        stars.position.copy(camera.position);
        const open = openness(u);
        stars.children.forEach(points => (points.material.opacity = points.material.userData.max * (0.35 + 0.65 * open)));
        // LUX turns round and follows the back wall with its eyes while it falls (applied on the
        // next frame's pose).
        const watching = u > 0 && u < WALLS.back + 1.6 && !reduce && !p.reduce;
        state.watch += ((watching ? 1 : 0) - state.watch) * (1 - Math.exp(-dt / 0.25));
        if (watching) {
          robot.head.getWorldPosition(tmp);
          const dz = tmp.z - (-roomDepth - Math.sin(backAngle));
          state.watchPitch = -Math.atan2(FLOOR + Math.cos(backAngle) - tmp.y, dz);
        }
      }
      // Bug game: the bugs fly at LUX's head; leaving the open space ends the game.
      robot.head.getWorldPosition(headPos);
      if (bugs.active && (p.openRef?.current ?? 0) < UNFOLD_TIME * 0.9) bugs.stop();
      bugs.update(dt, headPos);

      // Showcase holograms: they materialize from the floor as the camera approaches.
      showcase.forEach(s => {
        const { item, mats, model, holder, cone } = s;
        const wall = Boolean(item.wall);
        const backLanded = (p.openRef?.current ?? 0) >= landedAt('back');
        const dz = (wall ? roomDepth : item.z) - camZ;
        // They only start forming once the camera has gone through their section's portal.
        const crossed = camZ > (item.portal ?? 0) + 0.01;
        // Leaving the room (exit pressed): the wall card first loses its solid body, then its
        // hologram scans away from the top; only then does the room open (onCardGone).
        const dissolving = wall && Boolean(p.cardOut);
        if (dissolving) {
          if (reduce) s.progress = 0;
          else if (s.solidT <= 0) s.progress = Math.max(0, s.progress - dt / 1.1);
          if (s.progress <= 0 && !s.goneSent) {
            s.goneSent = true;
            p.onCardGone?.();
          }
        } else {
          s.goneSent = false;
          if (reduce) s.progress = crossed ? 1 : 0;
          else s.progress = crossed ? Math.min(1, s.progress + dt / 1.4) : Math.max(0, s.progress - dt / 0.3);
        }
        // A wall item goes away with its wall, once that lies flat in the floor outside.
        const visible = s.progress > 0 && dz > 0.25 && !(wall && backLanded);
        holder.visible = visible;
        const label = p.labelsRef?.current?.get(item.id);
        if (!visible || wall) {
          if (label) label.style.visibility = 'hidden';
          if (!visible) {
            s.wallFormed = false;
            return;
          }
        }
        const hovered = s === focused;
        s.hover += ((hovered ? 1 : 0) - s.hover) * (1 - Math.exp(-dt / 0.15));
        // Even slots across the free region, sized to fit their slot (as seen from the stop).
        const depth = EYE + (item.z - item.stop);
        // A compact group centred in the free region (few items don't spread to the edges).
        const room = regionRight - regionLeft;
        const spacing = Math.min(room / item.count, Math.max(240, size.height * 0.36));
        const start = regionLeft + (room - spacing * item.count) / 2;
        // A lone hologram stands in the middle of the corridor, straight ahead.
        // (item.place: 'center' = middle of the room, 'right' = centred in the right half)
        const x =
          item.count === 1 || item.place === 'center'
            ? 0
            : item.place === 'right'
              ? toWorldX((size.width / 2 + regionRight) / 2 + spacing * 0.1, depth)
              : toWorldX(start + spacing * (item.slot + 0.5), depth);
        const fitPx = Math.min(spacing * 0.82, size.height * 0.3);
        const scale = wall ? WALL_CARD_SCALE : Math.min(1.6, Math.max(0.55, ((fitPx / size.height) * (depth / EYE)) / s.width));
        // Wall items hang on the back wall (local to its pivot, at the floor): they fall with it.
        if (wall) holder.position.set(0, WALL_CARD_Y - SHOWCASE_HEIGHT, 0.03);
        else holder.position.set(x, FLOOR, -item.z);
        s.hit.scale.setScalar(scale / SHOWCASE_SCALE);
        s.pad.scale.setScalar(Math.min(1, scale / SHOWCASE_SCALE));
        mats.shared.uColor.value.copy(themeColor);
        mats.shared.uTime.value = time;
        mats.shared.uPixel.value = f * size.height * renderer.getPixelRatio() * scale;
        mats.shared.uReveal.value = s.progress >= 1 ? 10 : FLOOR + s.progress * (wall ? 1.05 : 0.8);
        // Formed: a second scan line climbs the object and leaves it solid and textured; the
        // hologram stays on as a faint sheen (screens and labels keep full strength).
        if (dissolving) s.solidT = reduce ? 0 : Math.max(0, s.solidT - dt / 0.9);
        else if (reduce) s.solidT = s.progress >= 1 ? 1 : 0;
        else if (s.progress >= 1) s.solidT = Math.min(1, s.solidT + dt / 1.8);
        else s.solidT = Math.max(0, s.solidT - dt / 0.3);
        const solidK = smooth(0, 1, s.solidT);
        const baseY = FLOOR + (wall ? WALL_CARD_Y : SHOWCASE_HEIGHT);
        const lowY = baseY + s.minY * scale * 1.1 - 0.01;
        const highY = baseY + s.maxY * scale * 1.1 + 0.03;
        s.solid.shared.uSolidReveal.value = s.solidT <= 0 ? -10 : s.solidT >= 1 ? 10 : lowY + (highY - lowY) * solidK;
        s.solid.shared.uGlow.value.copy(themeColor);
        const holoOpacity = (0.8 + s.hover * 0.7) * (s.progress < 1 && !reduce && Math.sin(time * 60 + s.seed) < -0.7 ? 0.4 : 1);
        mats.shared.uOpacity.value = holoOpacity * (1 - 0.72 * solidK);
        // (a printed object, like the card, carries its text on the solid face)
        mats.screenOpacity.value = holoOpacity * (model.printed ? 1 - solidK : 1);
        const g = model.group;
        g.position.y = SHOWCASE_HEIGHT + (reduce || wall ? 0 : Math.sin(time * 1.2 + s.seed) * 0.012);
        g.rotation.y = reduce || wall ? 0 : Math.sin(time * 0.45 + s.seed) * 0.4 * (1 - s.hover) + s.hover * Math.sin(time * 1.4) * 0.6;
        g.scale.setScalar(scale * (1 + s.hover * (wall ? 0.015 : 0.1)));
        cone.scale.y = 0.85 + Math.sin(time * 3 + s.seed) * 0.08;
        if (!reduce) model.update?.(time);
        if (wall) {
          s.wallFormed = s.solidT >= 1;
          return;
        }
        if (label) {
          const top = FLOOR + SHOWCASE_HEIGHT + model.top * scale * (1 + s.hover * 0.1) + 0.04;
          label.style.maxWidth = `${Math.max(120, Math.min(240, spacing - 12)).toFixed(0)}px`;
          placeLabel(label, x, top, -item.z, smooth(0.55, 1, s.progress) * smooth(0.25, 0.6, dz));
        }
      });

      // The exit button is mounted on the right wall near the end of the tunnel, once the card has
      // formed and only while the room is closed (pressing it dissolves the card, then opens it).
      {
        const el = p.exitRef?.current;
        if (el) {
          const wallCard = showcase.find(s => s.item.wall);
          const shown =
            Boolean(wallCard?.wallFormed) &&
            (p.openRef?.current ?? 0) === 0 &&
            !p.canOpen &&
            !p.cardOut &&
            camZ > (portalDepths.at(-1) ?? 0);
          state.exit = (state.exit ?? 0) + ((shown ? 1 : 0) - (state.exit ?? 0)) * (1 - Math.exp(-dt / 0.25));
          // Flush with the wall: the button's four corners are pinned to a rectangle on the wall
          // (far edge on the left, near edge on the right) and the element is warped onto it.
          const wallX = aspect / 2 - 0.002;
          // (three.js looks down -z: the far edge is the more negative one)
          const zFar = -(roomDepth - WALL_BUTTON_BACK + WALL_BUTTON_LENGTH / 2);
          const zNear = -(roomDepth - WALL_BUTTON_BACK - WALL_BUTTON_LENGTH / 2);
          const yTop = FLOOR + WALL_BUTTON_Y + WALL_BUTTON_HEIGHT / 2;
          const yBottom = FLOOR + WALL_BUTTON_Y - WALL_BUTTON_HEIGHT / 2;
          const corner = (z, y) => {
            tmp.set(wallX, y, z).project(camera);
            return [(tmp.x * 0.5 + 0.5) * size.width, (0.5 - tmp.y * 0.5) * size.height];
          };
          el.style.transform = quadTransform(
            el.offsetWidth || 1,
            el.offsetHeight || 1,
            corner(zFar, yTop),
            corner(zNear, yTop),
            corner(zNear, yBottom),
            corner(zFar, yBottom)
          );
          el.style.opacity = state.exit.toFixed(3);
          el.style.visibility = state.exit < 0.02 ? 'hidden' : 'visible';
          el.style.pointerEvents = shown ? 'auto' : 'none';
        }
      }

      // Stack orbit.
      state.stack += ((p.showStack ? 1 : 0) - state.stack) * (1 - Math.exp(-dt / 0.4));
      labels.forEach(({ sprite, material, ring, slot }) => {
        const n = rings[ring];
        const angle = (ring ? -1 : 1) * time * (reduce ? 0 : 0.45) + (slot / n) * Math.PI * 2 + ring * 0.4;
        const radius = (ring ? 0.34 : 0.27) * (0.6 + 0.4 * state.stack);
        sprite.position.set(Math.cos(angle) * radius, (ring ? -0.1 : 0.05) + Math.sin(angle) * 0.05, Math.sin(angle) * radius);
        material.color.copy(color);
        material.opacity = state.stack * (sprite.position.z > 0 ? 1 : 0.35);
      });
      orbit.visible = state.stack > 0.01;

      const paint = () => (setup.group.visible ? setup.draw(renderer, scene, camera) : renderer.render(scene, camera));
      polish ? polish.draw(paint) : paint();

      // The page's ENTRAR button lies exactly over the one written in light.
      // (And those of the languages.)
      const cover = (button, words, half) => {
        if (!button) return;
        words.localToWorld(tmp.set(-0.5, half, 0)).project(camera);
        const left = (tmp.x * 0.5 + 0.5) * size.width;
        let top = (0.5 - tmp.y * 0.5) * size.height;
        words.localToWorld(tmp.set(0.5, -half, 0)).project(camera);
        let high = (0.5 - tmp.y * 0.5) * size.height - top;
        if (TOUCH && high < 44) (top -= (44 - high) / 2), (high = 44); // (no smaller than a fingertip)
        button.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px)`;
        button.style.width = `${((tmp.x * 0.5 + 0.5) * size.width - left).toFixed(1)}px`;
        button.style.height = `${high.toFixed(1)}px`;
      };
      cover(p.enterRef?.current, title.enter, 0.125);
      title.choices.forEach((words, i) => cover(p.languagesRef?.current?.children[i], words, 0.1));
      if (!state.spoke && t > done + 0.2) {
        state.spoke = true;
        p.onReady?.();
      }
    };
    const unsubscribe = subscribe(frame);

    return () => {
      unlisten?.();
      unsubscribe();
      observer.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('mousemove', onBoardMove);
      if (state.board) propsRef.current.onSetupClick?.('cortica', null);
      document.removeEventListener('pointerlockchange', onLockChange);
      stopTaking?.();
      window.removeEventListener('keydown', onBoardKey, true);
      window.removeEventListener('keydown', onRemoteKey, true);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousemove', onScopeMove);
      window.removeEventListener('wheel', onScopeWheel);
      window.removeEventListener('keydown', onScopeKey, true);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('blur', onBlur);
      document.documentElement.classList.remove('is-robot-hover');
      scene.traverse(object => {
        object.geometry?.dispose();
        const map = object.material?.uniforms?.uMap?.value;
        map?.dispose();
      });
      main.dispose();
      mirror.dispose();
      showcase.forEach(s => {
        s.mats.dispose();
        s.solid.dispose();
      });
      robotSolid.dispose();
      hitMaterial.dispose();
      Object.values(walls).forEach(({ material }) => material.dispose());
      stars.children.forEach(points => points.material.dispose());
      labels.forEach(({ material, texture }) => {
        material.dispose();
        texture.dispose();
      });
      particleMaterial.dispose();
      bugs.dispose();
      if (propsRef.current.gameRef) propsRef.current.gameRef.current = null;
      swordRig.dispose();
      remoteRig.dispose();
      wateringRig.dispose();
      title.dispose();
      gone = true;
      workshop?.dispose();
      polish?.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  // In the real room the holographic glow comes off (the setup is solid, not a hologram).
  return <div ref={mountRef} className={`holo-scene${props.vanish ? ' is-real' : ''}`} />;
}
