import { feelBits, feelPart, hollow, hullOf } from './hull';
import { layout } from './slice';
import * as THREE from 'three';

// Things that fall, and what they fall on: a real solver (Rapier), so that nothing goes through anything else. Every part
// of the room is there as the hull of its own points; so is every part of what has been cut. In the room's metres.

const LEAST = 0.022; // (a part of the room smaller than this is in nobody's way)
const HULLS = 22; // (of one piece, the biggest)
const HEAVY = { metal: 1500, wood: 620, fabric: 70, plastic: 480, paper: 90, stone: 1900, ceramic: 1700, glass: 1600, leaf: 60, earth: 1100, panel: 700 };
const BOUNCE = { metal: 0.18, wood: 0.16, plastic: 0.2, glass: 0.1, ceramic: 0.1, fabric: 0.02, paper: 0 };
const RUB = { metal: 0.45, glass: 0.35, fabric: 0.9, paper: 0.55 };

/** solid(mesh): whether things rest against it; toRoom(object): its frame to the room's. */
export function buildPhysics({ everything, solid, toRoom }) {
  let R = null;
  let world = null;
  let settled = false;
  let loading = false; // (what is near is in, the rest on its way)
  const entries = new Map(); // mesh → { matrix (when it was entered), now, parts: Map(where it begins → { it: its collider, at: its place then }) }
  const loose = new Set();
  const way = { x: 0, y: -1, z: 0 };
  let ray = null;
  const torn = new Set(); // (what lost a part before it was entered: it is entered whole once mended)
  const [back, place, turn, size] = [new THREE.Matrix4(), new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3()];

  const collider = (hull, dress, body) => {
    try {
      return world.createCollider(dress(R.ColliderDesc.convexHull(hull.points)), body);
    } catch {
      // (Points no hull can be made of: a box then, as big as they are.)
      const { points, half } = hull;
      const mid = [0, 1, 2].map(k => {
        let [low, high] = [Infinity, -Infinity];
        for (let i = k; i < points.length; i += 3) (low = Math.min(low, points[i])), (high = Math.max(high, points[i]));
        return (low + high) / 2;
      });
      return world.createCollider(dress(R.ColliderDesc.cuboid(...half)).setTranslation(...mid), body);
    }
  };
  // What is hollow or bent is made of bits (bits: finds them).
  const colliders = (hull, bits, dress, body) => {
    const list = bits?.().filter(bit => bit && bit.size > 0.004) ?? [];
    return (list.length > 1 ? list : [hull]).map(it => collider(it, dress, body));
  };
  const enter = mesh => {
    const { geometry } = mesh;
    const matrix = toRoom(mesh);
    const at = geometry.attributes.position;
    if (!at) return;
    const lie = layout(at);
    const index = geometry.index?.array ?? null;
    const parts = new Map();
    (mesh.userData.parts ?? [[0, index ? index.length : at.count]]).forEach(([start, many]) => {
      const hull = hullOf(feelPart(geometry, lie, start, many), matrix.elements);
      if (!hull || hull.size < LEAST) return;
      const bits = many > 240 && hull.size > 0.2 && hollow(lie.array, lie, start, many, index, feelPart(geometry, lie, start, many)) ? () => feelBits(lie.array, lie, start, many, index, hull, matrix.elements).map(felt => hullOf(felt, matrix.elements)) : null;
      parts.set(start, colliders(hull, bits, shape => shape.setFriction(0.6)).map(it => ({ it, at: it.translation() })));
    });
    entries.set(mesh, { matrix, now: matrix.clone(), parts });
  };
  const leave = mesh => {
    entries.get(mesh)?.parts.forEach(list => list.forEach(({ it }) => world.removeCollider(it, false)));
    entries.delete(mesh);
  };
  const all = objects => {
    const list = [];
    const walk = x => {
      if (!x.visible || x.userData.wreck || x.userData.spared) return;
      if (solid(x)) list.push(x);
      x.children.forEach(walk);
    };
    objects ? objects.forEach(walk) : everything(walk);
    return list;
  };

  const api = {
    get ready() {
      return settled;
    },
    /** rest: called between one thing and the next, so that the page stays alive. */
    async load(rest, near = null) {
      if (!R) {
        R = (await import('@dimforge/rapier3d-compat')).default;
        await R.init();
        world = new R.World({ x: 0, y: -9.81, z: 0 });
        ray = new R.Ray({ x: 0, y: 0, z: 0 }, way);
        // (Whatever happens, there is a floor.)
        world.createCollider(R.ColliderDesc.cuboid(40, 1, 40).setTranslation(0, -1.0005, 0).setFriction(0.7));
      }
      let since = performance.now();
      const list = all();
      // (near: a place. What is about there first, and from then on things can fall.)
      const away = new Map();
      if (near) {
        list.forEach(mesh => {
          if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
          const { center, radius } = mesh.geometry.boundingSphere;
          away.set(mesh, place.copy(center).applyMatrix4(toRoom(mesh)).distanceTo(near) - radius);
        });
        list.sort((a, b) => away.get(a) - away.get(b));
      }
      for (const mesh of list) {
        if (near && !loading && away.get(mesh) > 2.5) settled = loading = true;
        // (Cut down meanwhile, it is not there any more.)
        if (!entries.has(mesh) && solid(mesh)) enter(mesh);
        if (performance.now() - since > (near ? 7 : 4)) (await rest(), (since = performance.now()));
      }
      settled = true;
      loading = false;
    },
    /** What has been moved, built anew or taken away since it was last looked at (objects: only these). */
    refresh(objects = null) {
      if (!settled) return;
      const now = new Set(all(objects));
      if (!objects) [...entries.keys()].forEach(mesh => now.has(mesh) || entries.get(mesh).away || leave(mesh));
      now.forEach(mesh => {
        const known = entries.get(mesh);
        if (!known) return loading ? undefined : void enter(mesh);
        const matrix = toRoom(mesh);
        if (known.now.elements.every((x, i) => Math.abs(x - matrix.elements[i]) < 1e-4)) return;
        known.now.copy(matrix);
        matrix.multiply(back.copy(known.matrix).invert()).decompose(place, turn, size);
        known.parts.forEach(list => list.forEach(({ it, at }) => (it.setTranslation(size.copy(at).applyQuaternion(turn).add(place)), it.setRotation(turn))));
      });
    },
    /** It is not there any more (from: only the part that begins there), until `restore`. */
    away(mesh, start = null) {
      const it = entries.get(mesh);
      if (!it) return void (start !== null && torn.add(mesh));
      it.away = true;
      it.parts.forEach((c, k) => (start === null || k === start) && c.forEach(({ it: one }) => one.setEnabled(false)));
    },
    restore() {
      torn.forEach(leave);
      torn.clear();
      entries.forEach(it => ((it.away = false), it.parts.forEach(c => c.forEach(({ it: one }) => one.setEnabled(true)))));
    },
    /** Something may have gone from under them. */
    stir() {
      loose.forEach(b => b.wakeUp());
    },
    /** hulls: [{ points (from the piece's middle), size }]; still: it stays where it is. */
    body({ position, quaternion }, hulls, { kind, still }) {
      if (!settled) return null;
      const what = still ? R.RigidBodyDesc.fixed() : R.RigidBodyDesc.dynamic().setLinearDamping(0.1).setAngularDamping(0.5).setCcdEnabled(true);
      const body = world.createRigidBody(what.setTranslation(position.x, position.y, position.z).setRotation(quaternion));
      const big = [...hulls].sort((a, b) => b.size - a.size);
      big.slice(0, HULLS).forEach((h, i) => {
        if (i && h.size < 0.012) return;
        colliders(h, body.numColliders() < 60 ? h.bits : null, shape => shape.setDensity(HEAVY[kind] ?? 600).setFriction(still ? 0.6 : 0.1).setFrictionCombineRule(still ? R.CoefficientCombineRule.Average : R.CoefficientCombineRule.Min).setRestitution(BOUNCE[kind] ?? 0.1), body);
      });
      if (!still) {
        // (Next to nothing would spin like mad.)
        if (body.mass() < 0.004) body.setAdditionalMassProperties(0.01, { x: 0, y: 0, z: 0 }, { x: 2e-5, y: 2e-5, z: 2e-5 }, { x: 0, y: 0, z: 0, w: 1 }, true);
        loose.add(body);
      }
      return body;
    },
    /** Just cut, the two faces slide on each other like glass; from here on it rubs as what it is made of does. */
    grip(body, kind) {
      for (let i = 0; i < body.numColliders(); i++) {
        const c = body.collider(i);
        c.setFriction(RUB[kind] ?? 0.6);
        c.setFrictionCombineRule(R.CoefficientCombineRule.Average);
      }
    },
    /** Does it lie on something (rather than be caught by a corner, with nothing under it)? Else: the way out, x and z. */
    rests(body) {
      let under = false;
      const out = { x: 0, z: 0 };
      for (let i = 0; i < body.numColliders() && !under; i++) {
        const mine = body.collider(i);
        world.contactPairsWith(mine, other =>
          world.contactPair(mine, other, (touch, flipped) => {
            if (!touch.numContacts()) return;
            const n = touch.normal();
            const s = flipped ? -1 : 1; // (from it to what it touches)
            if (n.y * s < -0.25) under = true;
            out.x -= n.x * s;
            out.z -= n.z * s;
          })
        );
      }
      return under ? null : out;
    },
    /** Lets go of whatever holds it: pushed off, and slippery until it `grip`s again. */
    slip(body, { x, z }) {
      for (let i = 0; i < body.numColliders(); i++) body.collider(i).setFriction(0), body.collider(i).setFrictionCombineRule(R.CoefficientCombineRule.Min);
      const long = Math.hypot(x, z) || 1;
      body.setLinvel({ x: (x / long) * 0.55, y: -0.4, z: (z / long) * 0.55 }, true);
      body.setAngvel({ x: (z / long) * 0.7, y: 0, z: (-x / long) * 0.7 }, true);
    },
    /** How far below a place the first thing is (m, no more than `most`), or null. */
    below(p, most, not) {
      if (!settled) return null;
      Object.assign(ray.origin, { x: p.x, y: p.y, z: p.z });
      Object.assign(ray.dir, { x: 0, y: -1, z: 0 });
      const hit = world.castRay(ray, most, true, undefined, undefined, undefined, not ?? undefined);
      return hit ? hit.timeOfImpact : null;
    },
    lose(body) {
      if (!body) return;
      loose.delete(body);
      world.removeRigidBody(body);
    },
    step(dt) {
      if (!settled || !loose.size) return;
      world.timestep = Math.min(1 / 30, Math.max(1 / 240, dt));
      world.step();
    },
    /** From p on by d (a vector): { t (0…1), x, y, z (which way it faces) } of the first thing in the way, or null. */
    meets(p, dx, dy, dz) {
      if (!settled) return p.y + dy < 0 ? { t: 0, x: 0, y: 1, z: 0 } : null;
      Object.assign(ray.origin, { x: p.x, y: p.y, z: p.z });
      Object.assign(ray.dir, { x: dx, y: dy, z: dz });
      const hit = world.castRayAndGetNormal(ray, 1, false);
      // (What it is coming out of is not in its way.)
      return hit && hit.normal.x * dx + hit.normal.y * dy + hit.normal.z * dz < 0 ? { t: hit.timeOfImpact, x: hit.normal.x, y: hit.normal.y, z: hit.normal.z } : null;
    },
    get world() {
      return world;
    },
    get count() {
      let many = 0;
      entries.forEach(e => (many += e.parts.size));
      return { things: entries.size, parts: many };
    },
    entries
  };
  return api;
}
