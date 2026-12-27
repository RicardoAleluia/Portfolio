import * as THREE from 'three';
import { buildRealHand } from './hand';
import { GRIP, HALF, HOLDING } from './ninjahand';

// Watering a plant: the can comes up in the visitor's right hand, goes over the pot, tilts, pours a thin stream and goes
// away again (it is nowhere in the room otherwise). All in metres, in a frame at the visitor's eye that looks at the plant:
// x right, y up, -z ahead; the visitor can look round meanwhile.
const ease = t => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const M = metres => metres / 2.8;

// The can stands on y = 0, its spout ahead (-z), its handle behind.
const HANDLE = 0.132;
const TIP = new THREE.Vector3(0, 0.2065, -0.327);
const OUT = new THREE.Vector3(0, -0.5, -0.86).normalize();

const tube = (points, radius, segments = 48, around = 18) => {
  const curve = new THREE.CatmullRomCurve3(points.map(([y, z]) => new THREE.Vector3(0, y, z)));
  const g = new THREE.TubeGeometry(curve, segments, 1, around, false);
  const p = g.attributes.position;
  const c = new THREE.Vector3();
  for (let i = 0; i <= segments; i++) {
    curve.getPointAt(i / segments, c);
    const r = typeof radius === 'function' ? radius(i / segments) : radius;
    for (let k = 0; k <= around; k++) {
      const n = i * (around + 1) + k;
      p.setXYZ(n, p.getX(n) * r, c.y + (p.getY(n) - c.y) * r, c.z + (p.getZ(n) - c.z) * r);
    }
  }
  return g;
};
const buildCan = made => {
  const can = new THREE.Group();
  const own = material => (made.push(material), material);
  const enamel = own(new THREE.MeshPhysicalMaterial({ color: '#d5d1c7', roughness: 0.38, clearcoat: 0.5, clearcoatRoughness: 0.25, side: THREE.DoubleSide }));
  const copper = own(new THREE.MeshStandardMaterial({ color: '#c8764a', roughness: 0.26, metalness: 1 }));
  const inside = own(new THREE.MeshStandardMaterial({ color: '#0b0b0b', roughness: 0.9 }));
  const grip = own(new THREE.MeshStandardMaterial({ color: '#17181a', roughness: 0.72 }));
  const water = own(new THREE.MeshStandardMaterial({ color: '#5f7d86', roughness: 0.05, metalness: 0.2 }));
  const add = (geometry, material, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    can.add(m);
    return m;
  };
  const turned = points => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), 72);
  // The body: drawn sheet, a copper ring at its foot and rolled round its open top, half covered.
  add(turned([[0, 0.003], [0.064, 0.003], [0.0695, 0.007], [0.0705, 0.014], [0.0705, 0.13], [0.069, 0.142], [0.064, 0.151], [0.054, 0.156], [0.043, 0.157]]), enamel);
  add(turned([[0.0425, 0.1555], [0.044, 0.1595], [0.0465, 0.1605], [0.049, 0.159], [0.0495, 0.156]]), copper);
  add(turned([[0.0695, 0], [0.0718, 0.001], [0.0722, 0.004], [0.0718, 0.0075], [0.0703, 0.0085]]), copper);
  add(new THREE.CircleGeometry(0.066, 40).rotateX(-Math.PI / 2), water, 0, 0.118);
  // The spout: long and thin, out of the foot of the body, over in a swan's neck.
  add(tube([[0.026, -0.062], [0.036, -0.09], [0.08, -0.142], [0.142, -0.198], [0.19, -0.248], [0.212, -0.288], [0.2165, -0.308], [TIP.y, TIP.z]], t => 0.0095 - 0.0052 * Math.min(1, t * 1.25), 72), copper);
  const mouth = add(new THREE.CircleGeometry(0.0034, 18), inside);
  mouth.position.copy(TIP).addScaledVector(OUT, 0.0006);
  mouth.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), OUT);
  const collar = add(new THREE.TorusGeometry(0.0125, 0.0028, 12, 32), copper, 0, 0.028, -0.071);
  collar.rotation.x = -0.35;
  // The handle: a copper bar from the shoulder to the foot of the body, with a grip on its upright.
  add(tube([[0.142, 0.06], [0.176, 0.078], [0.196, 0.105], [0.192, 0.126], [0.172, HANDLE], [0.1, HANDLE], [0.038, HANDLE], [0.018, 0.124], [0.014, 0.1], [0.018, 0.066]], 0.0062, 96), copper);
  const sleeve = new THREE.CapsuleGeometry(1, 1, 12, 40);
  {
    // (The hand was fitted to this very section: broader ahead than across.)
    const p = sleeve.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const up = Math.sign(p.getY(i));
      const cap = Math.max(0, Math.abs(p.getY(i)) - 0.5);
      p.setXYZ(i, p.getX(i) * HALF[1], 0.106 + up * (0.05 + cap * 0.011), p.getZ(i) * HALF[0]);
    }
    sleeve.computeVertexNormals();
  }
  add(sleeve, grip, 0, 0, HANDLE);
  return can;
};

const [RISE, OVER, TILT, POUR, BACK] = [0.55, 0.75, 0.5, 3.2, 0.75];
const [REST_TILT, FULL_TILT] = [0.1, 0.62];
const TURN = 0.95; // (the can comes in from the right, so that the water is seen)
const GRAVITY = 9.8;
const SPEED = 0.42; // (of the water as it leaves the spout, m/s)
const [ROWS, AROUND] = [18, 8];
const DROPS = 26;

export function buildWateringRig() {
  const root = new THREE.Group();
  root.visible = false;
  root.scale.setScalar(M(1));
  const made = [];
  const can = buildCan(made);
  root.add(can);
  // The hand, on the grip (its own frame is the sword's: x along what it holds, y the way its knuckles face).
  const holder = new THREE.Group();
  holder.position.set(0, 0.186, HANDLE);
  holder.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(-1, 0, 0)));
  can.add(holder);
  // The stream: a thread of water that thins as it falls and wavers a little, and what it throws up where it lands.
  const clear = new THREE.MeshStandardMaterial({ color: '#dcecf2', emissive: '#29414d', emissiveIntensity: 0.25, roughness: 0.03, metalness: 0.1, transparent: true, opacity: 0.62, depthWrite: false });
  made.push(clear);
  const thread = new THREE.CylinderGeometry(1, 1, 1, AROUND, ROWS, true);
  const stream = new THREE.Mesh(thread, clear);
  const drops = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0017, 8, 6), clear, DROPS);
  stream.frustumCulled = drops.frustumCulled = false;
  root.add(stream, drops);

  let hand = null;
  let asked = null;
  let gone = false;
  const ensureHand = () =>
    (asked ??= buildRealHand(HOLDING)
      .then(built => {
        if (gone) return built.dispose();
        hand = built;
        const z = new THREE.Vector3(...GRIP.fingers).normalize().negate();
        const y = new THREE.Vector3(...GRIP.palm);
        y.addScaledVector(z, -y.dot(z)).normalize();
        hand.group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(y, z), y, z));
        hand.group.position.set(...GRIP.wrist);
        hand.group.traverse(o => o.layers.set(root.userData.layer ?? 0));
        holder.add(hand.group);
      })
      .catch(error => console.warn(error)));

  const state = { phase: 'idle', t: 0, soil: new THREE.Vector3(), onPour: null, onDone: null, flow: 0 };
  const set = phase => Object.assign(state, { phase, t: 0 });
  const LOW = new THREE.Vector3(0.2, -0.95, -0.3);
  const CARRY = new THREE.Vector3(0.17, -0.52, -0.42);
  const ELBOW = new THREE.Vector3(0.52, -0.5, -0.12);
  const SHOULDER = new THREE.Vector3(0.34, -0.34, 0.26);
  const X = new THREE.Vector3(1, 0, 0);
  const Y = new THREE.Vector3(0, 1, 0);
  const [soil, tip, out, over, v] = Array.from({ length: 5 }, () => new THREE.Vector3());
  const [q, size, m] = [new THREE.Quaternion(), new THREE.Vector3(), new THREE.Matrix4()];
  // How long the water falls from the spout, which is `high` over the soil.
  const falling = high => (out.y * SPEED + Math.sqrt(Math.max(0, (out.y * SPEED) ** 2 + 2 * GRAVITY * high))) / GRAVITY;

  // flow: 0…1; it begins at the spout and, when it stops, its end falls after it.
  const pour = (time, flow, ending) => {
    const all = falling(tip.y - soil.y);
    const p = thread.attributes.position;
    const [from, to] = ending ? [all * (1 - flow), all] : [0, all * Math.min(1, flow * 1.6)];
    for (let r = 0; r <= ROWS; r++) {
      const t = from + ((to - from) * r) / ROWS;
      const y = tip.y + out.y * SPEED * t - 0.5 * GRAVITY * t * t;
      const z = tip.z + out.z * SPEED * t;
      const x = tip.x + out.x * SPEED * t + Math.sin(time * 9 - t * 40) * 0.0009 * (t / all);
      // (The faster, the thinner: as much passes everywhere.)
      const wide = 0.004 * Math.sqrt(SPEED / (SPEED + GRAVITY * t * 0.8)) * (1 + 0.14 * Math.sin(time * 34 - t * 190)) * (0.4 + 0.6 * flow);
      for (let k = 0; k <= AROUND; k++) {
        const a = (k / AROUND) * Math.PI * 2;
        p.setXYZ(r * (AROUND + 1) + k, x + Math.sin(a) * wide, y, z + Math.cos(a) * wide);
      }
    }
    p.needsUpdate = true;
    thread.computeVertexNormals();
    const landed = to >= all * 0.99;
    for (let i = 0; i < DROPS; i++) {
      const life = 0.2 + 0.1 * ((i * 0.37) % 1);
      const age = ((time / life + i * 0.618) % 1) * life;
      const a = i * 2.4 + Math.floor(time / life + i * 0.618) * 1.7;
      const push = 0.05 + 0.1 * ((i * 0.53) % 1);
      v.set(tip.x + out.x * SPEED * all + Math.cos(a) * push * age, soil.y + (0.45 + 0.4 * ((i * 0.29) % 1)) * age - 0.5 * GRAVITY * age * age, tip.z + out.z * SPEED * all + Math.sin(a) * push * age);
      const seen = landed && v.y > soil.y - 0.002 ? 0.5 + 0.6 * ((i * 0.71) % 1) : 0;
      drops.setMatrixAt(i, m.compose(v, q.identity(), size.setScalar(seen)));
    }
    drops.instanceMatrix.needsUpdate = true;
    return landed;
  };

  return {
    root,
    get busy() {
      return state.phase !== 'idle';
    },
    // How strongly it is pouring, for the ears.
    get flow() {
      return state.phase === 'idle' ? 0 : state.flow;
    },
    prepare: ensureHand,
    setLayer(layer) {
      root.userData.layer = layer;
      root.traverse(o => o.layers.set(layer));
    },
    /** Water what grows at `where` (world: a place on the soil). onPour(dt) while water lands; onDone when the can is gone. */
    start(where, onPour, onDone) {
      if (state.phase !== 'idle') return;
      ensureHand();
      state.soil.copy(where);
      Object.assign(state, { onPour, onDone, flow: 0 });
      root.visible = true;
      set('rise');
    },
    update(dt, time, camera) {
      if (state.phase === 'idle') return;
      state.t += dt;
      const t = state.t;
      root.position.setFromMatrixPosition(camera.matrixWorld);
      root.rotation.y = Math.atan2(root.position.x - state.soil.x, root.position.z - state.soil.z);
      root.updateMatrixWorld(true);
      root.worldToLocal(soil.copy(state.soil));
      let [tilt, reach, rise] = [0, 0, 1];
      if (state.phase === 'rise') {
        rise = ease(t / RISE);
        if (t >= RISE) set('over');
      } else if (state.phase === 'over') {
        reach = ease(t / OVER);
        if (t >= OVER) set('pour');
      } else if (state.phase === 'pour') {
        reach = 1;
        tilt = ease(t / TILT) * (1 - ease((t - TILT - POUR) / TILT));
        if (t >= TILT * 2 + POUR) set('back');
      } else {
        reach = 1 - ease(t / BACK);
        rise = 1 - ease((t - BACK * 0.5) / RISE);
        if (t >= BACK * 0.5 + RISE) {
          root.visible = false;
          const done = state.onDone;
          state.onDone = state.onPour = null;
          set('idle');
          done?.();
          return;
        }
      }
      // Tilted, the spout stays where the water has to come from: the can turns round it.
      can.quaternion.setFromAxisAngle(X, -(REST_TILT + (FULL_TILT - REST_TILT) * tilt) * Math.max(reach, 0.3) + 0.008 * Math.sin(time * 1.9));
      can.quaternion.premultiply(q.setFromAxisAngle(Y, 0.25 + (TURN - 0.25) * reach));
      out.copy(OUT).applyQuaternion(can.quaternion);
      const HIGH = 0.115;
      over.copy(soil);
      over.y += HIGH;
      over.z -= out.z * SPEED * falling(HIGH);
      over.x += 0.0015 * Math.sin(time * 1.3) - out.x * SPEED * falling(HIGH);
      can.position.lerpVectors(LOW, CARRY, rise).lerp(v.copy(TIP).applyQuaternion(can.quaternion).negate().add(over), reach);
      tip.copy(TIP).applyQuaternion(can.quaternion).add(can.position);
      const opening = tilt > 0.72 && t < TILT + POUR + TILT * 0.4;
      state.flow = Math.min(1, Math.max(0, state.flow + (opening ? dt / 0.22 : -dt / 0.16)));
      stream.visible = drops.visible = state.flow > 0;
      if (state.flow > 0 && pour(time, state.flow, !opening)) state.onPour?.(dt);
      if (!hand) return;
      const open = state.phase === 'rise' ? -0.5 * (1 - ease(t / 0.35)) : 0;
      hand.curl(open + 0.01 * Math.sin(time * 1.4), open * 0.7);
      root.updateWorldMatrix(true, true);
      hand.reach(hand.group.worldToLocal(root.localToWorld(v.copy(ELBOW))), hand.group.worldToLocal(root.localToWorld(over.copy(SHOULDER))));
    },
    dispose() {
      gone = true;
      hand?.dispose();
      root.traverse(o => o.geometry?.dispose());
      made.forEach(material => material.dispose());
    }
  };
}
