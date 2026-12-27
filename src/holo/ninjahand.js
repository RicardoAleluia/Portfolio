import * as THREE from 'three';
import { buildRealHand } from './hand';

// The ninjatō in the visitor's right hand (first person, in front of the camera): lifted off its mount,
// held ready, a cut from the right shoulder down to the left, a thrust straight ahead, and put back.
const M = metres => metres / 2.8;
const ease = t => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

// Where the guard is, which way the blade runs and which way its edge faces.
const pose = (position, blade, edge) => {
  const x = new THREE.Vector3(...blade).normalize();
  const y = new THREE.Vector3(...edge);
  y.addScaledVector(x, -y.dot(x)).normalize();
  const z = new THREE.Vector3().crossVectors(x, y);
  return { position: new THREE.Vector3(...position), quaternion: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)) };
};
const READY = pose([0.078, -0.052, -0.25], [-0.42, 0.72, -0.55], [-0.15, -0.6, -0.8]);
const BELOW = pose([0.13, -0.33, -0.2], [-0.25, 0.8, -0.5], [-0.15, -0.6, -0.8]);
const RAISED = pose([0.11, -0.03, -0.235], [0.2, 0.93, 0.05], [-0.35, 0.1, -0.9]);
const THROUGH = pose([0.05, -0.07, -0.27], [-0.74, 0.16, -0.62], [-0.45, -0.5, -0.5]);
const DONE = pose([0.01, -0.1, -0.255], [-0.95, -0.12, -0.2], [-0.12, -0.42, -0.9]);
const DRAWN = pose([0.1, -0.088, -0.175], [-0.12, 0.16, -1], [0.35, -1, 0]);
const OUT = pose([0.028, -0.055, -0.335], [-0.03, 0.05, -1], [0.35, -1, 0]);
// When the edge meets what is in front, after the move begins (s).
const CONTACT = { swing: 0.205, stab: 0.19 };

// How the hand lies round the grip (solved against its real section): the fingers over the edge side, the
// palm on the right, the thumb over the back towards the guard. The sword's axes, metres.
export const HOLDING = {
  index: { bend: [0.777, 1.326, 0.311], spread: -0.079 },
  middle: { bend: [0.862, 1.176, 0.655], spread: 0.009 },
  ring: { bend: [0.838, 1.123, 0.61], spread: -0.02 },
  little: { bend: [0.735, 1.123, 0.457], spread: 0.05 },
  thumb: { bend: [0.407, 0.924, 0.892], spread: -0.398, twist: -0.054 }
};
export const GRIP = { fingers: [0.183, 1, 0.234], palm: [0.038, 0.15, 1], wrist: [-0.096, -0.072, -0.051] };
export const HALF = [0.0236, 0.0166]; // the grip's section, half its height and thickness
const ELBOW = new THREE.Vector3(0.22, -0.26, -0.02);
const SHOULDER = new THREE.Vector3(0.14, -0.2, 0.06); // (beside and behind the eye, so the arm's end is never seen)

/** sword: the one on the wall (copied for the hand), made `scale` times its drawing. */
export function buildNinjaRig(sword, scale) {
  const root = new THREE.Group();
  root.visible = false;
  const held = new THREE.Group();
  held.scale.setScalar(M(1));
  root.add(held);
  const copy = sword.clone(true);
  copy.position.set(0, 0, 0);
  copy.rotation.set(0, 0, 0);
  copy.scale.setScalar(scale);
  copy.visible = true;
  held.add(copy);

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
        held.add(hand.group);
        const back = hand.group.quaternion.clone();
        const at = new THREE.Vector3(...GRIP.wrist);
        const v = new THREE.Vector3();
        hand.shade(p => {
          v.copy(p).applyQuaternion(back).add(at);
          const k0 = Math.hypot(v.y / HALF[0], v.z / HALF[1]);
          return (k0 * (k0 - 1)) / (Math.hypot(v.y / HALF[0] ** 2, v.z / HALF[1] ** 2) || 1e-6);
        });
      })
      .catch(error => console.warn(error)));

  const state = { phase: 'idle', t: 0, holding: false, queued: false, onDone: null, from: null, struck: false, stop: 0, roll: 0 };
  const FORE = new THREE.Vector3(0, 0, 1);
  const lean = new THREE.Quaternion();
  // Leant to one side as it goes: no two cuts are the same.
  const tilt = angle => {
    lean.setFromAxisAngle(FORE, angle);
    held.position.applyQuaternion(lean);
    held.quaternion.premultiply(lean);
  };
  const [elbow, shoulder] = [new THREE.Vector3(), new THREE.Vector3()];
  let swings = 0;
  const set = phase => {
    if (CONTACT[phase]) {
      swings += 1;
      state.move = phase;
      state.roll = phase === 'swing' ? (Math.random() - 0.5) * 0.6 : (Math.random() - 0.5) * 0.3;
    }
    Object.assign(state, { phase, t: 0, struck: false, stop: 0 });
  };
  const begin = move => {
    if (state.phase === 'hold') set(move);
    else if (state.phase === 'take' || CONTACT[state.phase] || state.phase === 'back') state.queued = move;
  };
  const lerp = (a, b, t) => {
    held.position.lerpVectors(a.position, b.position, t);
    held.quaternion.slerpQuaternions(a.quaternion, b.quaternion, t);
  };
  const rig = {
    root,
    // (kind: 'cut' or 'stab', roll) → { hard } or null: the edge has just met what is in front (HoloScene).
    onStrike: null,
    // What it did last: 'swing' or 'stab'.
    get move() {
      return state.move;
    },
    get holding() {
      return state.holding;
    },
    // How many times it has been swung, for the ears.
    get swings() {
      return swings;
    },
    prepare: ensureHand,
    setLayer(layer) {
      root.userData.layer = layer;
      root.traverse(o => o.layers.set(layer));
    },
    pickUp() {
      if (state.holding) return;
      ensureHand();
      Object.assign(state, { holding: true, queued: false });
      root.visible = true;
      set('take');
    },
    swing: () => begin('swing'),
    stab: () => begin('stab'),
    putBack(onDone) {
      if (!state.holding || state.phase === 'away') return;
      state.onDone = onDone;
      state.from = { position: held.position.clone(), quaternion: held.quaternion.clone() };
      set('away');
    },
    update(dt, time) {
      if (!root.visible) return;
      // (Held for an instant by what it bites into.)
      if (state.stop > 0) {
        state.stop -= dt;
        dt *= 0.06;
      }
      state.t += dt;
      const contact = CONTACT[state.phase];
      if (contact && !state.struck && state.t >= contact) {
        state.t = Math.min(state.t, contact + 0.02);
        state.struck = true;
        const met = rig.onStrike?.(state.phase === 'stab' ? 'stab' : 'cut', state.roll);
        if (met) state.stop = 0.035 + 0.05 * met.hard;
        // Off metal and stone it comes back; through the rest it goes on.
        state.bounce = Boolean(met?.hard);
      }
      const t = state.t;
      if (state.phase === 'take') {
        lerp(BELOW, READY, ease(t / 0.55));
        if (t >= 0.55) set('hold');
      } else if (state.phase === 'hold') {
        lerp(READY, READY, 0);
        held.position.y += Math.sin(time * 1.6) * 0.0014;
        held.position.x += Math.sin(time * 0.85) * 0.0008;
        held.rotateZ(Math.sin(time * 1.2) * 0.006);
        if (state.queued) {
          const next = state.queued;
          state.queued = false;
          set(next);
        }
      } else if (state.phase === 'swing') {
        // Raised (0.16 s), through (0.09 s), followed out (0.1 s), back to ready (0.32 s).
        if (t < 0.16) lerp(READY, RAISED, ease(t / 0.16));
        else if (t < 0.25) lerp(RAISED, THROUGH, (t - 0.16) / 0.09);
        else if (t < 0.35) lerp(THROUGH, DONE, Math.sin((((t - 0.25) / 0.1) * Math.PI) / 2));
        else lerp(DONE, READY, ease((t - 0.35) / 0.32));
        tilt(state.roll * Math.min(1, t / 0.12) * Math.min(1, Math.max(0, (0.62 - t) / 0.2)));
        if (state.struck && state.bounce && t > 0.25) {
          state.from = { position: held.position.clone(), quaternion: held.quaternion.clone() };
          set('back');
        } else if (t >= 0.67) set('hold');
      } else if (state.phase === 'back') {
        lerp(state.from, READY, ease(t / 0.3));
        if (t >= 0.3) set('hold');
      } else if (state.phase === 'stab') {
        // Drawn back (0.13 s), out (0.07 s), held in (0.07 s), back to ready (0.28 s).
        if (t < 0.13) lerp(READY, DRAWN, ease(t / 0.13));
        else if (t < 0.2) lerp(DRAWN, OUT, ((t - 0.13) / 0.07) ** 1.6);
        else if (t < 0.27) lerp(OUT, OUT, 0);
        else lerp(OUT, READY, ease((t - 0.27) / 0.28));
        if (t >= 0.55) set('hold');
      } else if (state.phase === 'away') {
        lerp(state.from, BELOW, ease(t / 0.4));
        if (t >= 0.4) {
          root.visible = false;
          state.holding = false;
          const done = state.onDone;
          state.onDone = null;
          set('idle');
          done?.();
          return;
        }
      }
      if (!hand) return;
      const open = state.phase === 'take' ? -0.7 * (1 - ease(t / 0.45)) : state.phase === 'away' ? -0.5 * ease(t / 0.4) : 0;
      hand.curl(open + 0.012 * Math.sin(time * 1.2), open * 0.7);
      root.updateWorldMatrix(true, true);
      hand.reach(hand.group.worldToLocal(root.localToWorld(elbow.copy(ELBOW))), hand.group.worldToLocal(root.localToWorld(shoulder.copy(SHOULDER))));
    },
    dispose() {
      gone = true;
      hand?.dispose();
    }
  };
  return rig;
}
