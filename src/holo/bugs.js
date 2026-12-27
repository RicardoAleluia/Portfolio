import * as THREE from 'three';

/*
 * "Asteroides de bugs": bug-ships named after classic errors fly at LUX out in space; click them
 * and LUX shoots them down. Everything lives in HoloScene's three.js scene.
 */

export const BUG_NAMES = [
  'undefined',
  'null',
  'CORS',
  'NaN',
  '404',
  'TypeError',
  'segfault',
  'off-by-one',
  'race condition',
  'memory leak',
  'merge conflict',
  'works on my machine',
  'missing ;',
  'infinite loop',
  'z-index: 9999',
  'stack overflow',
  'npm ERR!',
  'cache stale',
  'timezone',
  'regex'
];

// Endless: no goal. Bugs come more often and faster over time, so the run always ends.
export const GAME = { lives: 3, points: 100, comboWindow: 1.6 };
const spawnEvery = clock => Math.max(0.22, 1.5 - clock * 0.028);
const maxOnScreen = clock => Math.min(16, 4 + Math.floor(clock / 7));
const speedAt = clock => 0.5 + clock * 0.018;

const BUG_COLOR = '#ff6b6b';

// Bug ship: an insect-like hull with legs and the error's name underneath.
const bugTexture = name => {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const font = '700 30px "JetBrains Mono", ui-monospace, monospace';
  ctx.font = font;
  const width = Math.max(160, Math.ceil(ctx.measureText(name).width) + 40);
  canvas.width = width;
  canvas.height = 170;
  const cx = width / 2;
  ctx.strokeStyle = BUG_COLOR;
  ctx.fillStyle = 'rgba(255, 107, 107, 0.22)';
  ctx.lineWidth = 4;
  ctx.shadowColor = BUG_COLOR;
  ctx.shadowBlur = 12;
  // legs
  for (let i = -1; i <= 1; i++) {
    [-1, 1].forEach(side => {
      ctx.beginPath();
      ctx.moveTo(cx + side * 18, 62 + i * 16);
      ctx.lineTo(cx + side * 42, 52 + i * 22);
      ctx.lineTo(cx + side * 50, 64 + i * 26);
      ctx.stroke();
    });
  }
  // body and head
  ctx.beginPath();
  ctx.ellipse(cx, 66, 22, 34, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, 24, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx, 34);
  ctx.lineTo(cx, 98);
  ctx.stroke();
  // antennae
  [-1, 1].forEach(side => {
    ctx.beginPath();
    ctx.moveTo(cx + side * 6, 14);
    ctx.quadraticCurveTo(cx + side * 14, 0, cx + side * 26, 4);
    ctx.stroke();
  });
  // name
  ctx.shadowBlur = 8;
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffe1e1';
  ctx.fillText(name, cx, 140);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return { texture, aspect: width / canvas.height };
};

export function createBugGame({ scene, camera, reduce = false, onEvent }) {
  const group = new THREE.Group();
  scene.add(group);
  const bugs = [];
  const bursts = [];
  const lasers = [];
  const textures = new Map();
  const tmp = new THREE.Vector3();
  const state = { active: false, spawned: 0, killed: 0, lives: GAME.lives, nextSpawn: 0, clock: 0, score: 0, combo: 0, lastKill: -9 };
  const snapshot = () => ({ killed: state.killed, lives: state.lives, score: state.score, combo: state.combo, time: state.clock });

  const textureFor = name => {
    if (!textures.has(name)) textures.set(name, bugTexture(name));
    return textures.get(name);
  };

  const laserMaterial = new THREE.LineBasicMaterial({
    color: '#bff3ff',
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const burstMaterial = new THREE.PointsMaterial({
    color: BUG_COLOR,
    size: 4,
    sizeAttenuation: false,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });

  const removeBug = bug => {
    group.remove(bug.sprite);
    bug.sprite.material.dispose();
    bugs.splice(bugs.indexOf(bug), 1);
  };

  const spawn = target => {
    const name = BUG_NAMES[Math.floor(Math.random() * BUG_NAMES.length)];
    state.spawned += 1;
    const { texture, aspect } = textureFor(name);
    const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, opacity: 0 });
    const sprite = new THREE.Sprite(material);
    const h = 0.13;
    sprite.scale.set(h * aspect, h, 1);
    sprite.renderOrder = 3;
    const angle = (Math.random() - 0.5) * 2.2;
    const distance = 5.5 + Math.random() * 2;
    sprite.position.set(
      target.x + Math.sin(angle) * distance * 0.7,
      target.y + 0.1 + Math.random() * 1.1,
      target.z - Math.cos(angle) * distance
    );
    group.add(sprite);
    bugs.push({ sprite, name, speed: speedAt(state.clock) * (0.85 + Math.random() * 0.35), seed: Math.random() * 10, age: 0 });
  };

  const burst = position => {
    const count = 46;
    const positions = new Float32Array(count * 3);
    const velocity = [];
    for (let i = 0; i < count; i++) {
      positions.set([position.x, position.y, position.z], i * 3);
      velocity.push(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(0.4 + Math.random() * 0.9));
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const points = new THREE.Points(geometry, burstMaterial.clone());
    points.renderOrder = 4;
    group.add(points);
    bursts.push({ points, velocity, age: 0 });
  };

  const laser = (from, to) => {
    const geometry = new THREE.BufferGeometry().setFromPoints([from.clone(), to.clone()]);
    const line = new THREE.Line(geometry, laserMaterial.clone());
    line.renderOrder = 4;
    group.add(line);
    lasers.push({ line, age: 0 });
  };

  const finish = won => {
    state.active = false;
    bugs.slice().forEach(removeBug);
    onEvent?.({ type: 'end', won, ...snapshot() });
  };

  return {
    get active() {
      return state.active;
    },
    start() {
      bugs.slice().forEach(removeBug);
      Object.assign(state, { active: true, spawned: 0, killed: 0, lives: GAME.lives, nextSpawn: 0.6, clock: 0, score: 0, combo: 0, lastKill: -9 });
      onEvent?.({ type: 'start', ...snapshot() });
    },
    stop() {
      if (!state.active) return;
      state.active = false;
      bugs.slice().forEach(removeBug);
      onEvent?.({ type: 'stop' });
    },
    /** Click at screen point (cx, cy): shoots the bug under it, from `origin` (LUX's head). */
    shoot(cx, cy, origin, size) {
      if (!state.active) return false;
      let best = null;
      let bestDistance = Infinity;
      bugs.forEach(bug => {
        tmp.copy(bug.sprite.position).project(camera);
        if (tmp.z > 0) return; // (behind the eye: see shareDepth)
        const x = (tmp.x * 0.5 + 0.5) * size.width;
        const y = (0.5 - tmp.y * 0.5) * size.height;
        const distance = Math.hypot(x - cx, y - cy);
        // Generous hit radius: half the sprite's height on screen, at least 34 px.
        const reach = Math.max(34, (bug.sprite.scale.y * size.height * camera.projectionMatrix.elements[5]) / Math.max(0.1, camera.position.distanceTo(bug.sprite.position)) * 0.6);
        if (distance < reach && distance < bestDistance) {
          best = bug;
          bestDistance = distance;
        }
      });
      if (!best) return false;
      laser(origin, best.sprite.position);
      burst(best.sprite.position);
      // Points: base + a bonus for hitting it far away, times the combo for quick successive kills.
      state.combo = state.clock - state.lastKill < GAME.comboWindow ? Math.min(5, state.combo + 1) : 1;
      state.lastKill = state.clock;
      const far = Math.round(Math.min(3, best.sprite.position.distanceTo(origin)) * 20);
      const points = (GAME.points + far) * state.combo;
      state.score += points;
      removeBug(best);
      state.killed += 1;
      onEvent?.({ type: 'kill', name: best.name, points, ...snapshot() });
      return true;
    },
    update(dt, target) {
      // Effects keep playing after the game ends.
      for (let i = lasers.length - 1; i >= 0; i--) {
        const l = lasers[i];
        l.age += dt;
        l.line.material.opacity = Math.max(0, 1 - l.age / 0.18);
        if (l.age > 0.18) {
          group.remove(l.line);
          l.line.geometry.dispose();
          l.line.material.dispose();
          lasers.splice(i, 1);
        }
      }
      for (let i = bursts.length - 1; i >= 0; i--) {
        const b = bursts[i];
        b.age += dt;
        const positions = b.points.geometry.attributes.position;
        b.velocity.forEach((v, j) => {
          positions.array[j * 3] += v.x * dt;
          positions.array[j * 3 + 1] += v.y * dt;
          positions.array[j * 3 + 2] += v.z * dt;
        });
        positions.needsUpdate = true;
        b.points.material.opacity = Math.max(0, 1 - b.age / 0.7);
        if (b.age > 0.7) {
          group.remove(b.points);
          b.points.geometry.dispose();
          b.points.material.dispose();
          bursts.splice(i, 1);
        }
      }
      if (!state.active) return;

      state.clock += dt;
      state.nextSpawn -= dt;
      if (state.nextSpawn <= 0 && bugs.length < maxOnScreen(state.clock)) {
        spawn(target);
        state.nextSpawn = spawnEvery(state.clock) * (0.7 + Math.random() * 0.6);
      }
      for (let i = bugs.length - 1; i >= 0; i--) {
        const bug = bugs[i];
        bug.age += dt;
        const s = bug.sprite;
        s.material.opacity = Math.min(1, bug.age / 0.5);
        tmp.copy(target).sub(s.position);
        const distance = tmp.length();
        if (distance < 0.22) {
          // A bug got through: it reached production.
          removeBug(bug);
          state.lives -= 1;
          state.combo = 0;
          onEvent?.({ type: 'leak', name: bug.name, ...snapshot() });
          if (state.lives <= 0) finish(false);
          continue;
        }
        tmp.normalize().multiplyScalar(bug.speed * dt);
        s.position.add(tmp);
        if (!reduce) {
          s.position.x += Math.sin(bug.age * 2.3 + bug.seed) * 0.12 * dt;
          s.position.y += Math.cos(bug.age * 1.9 + bug.seed) * 0.08 * dt;
          s.material.rotation = Math.sin(bug.age * 3 + bug.seed) * 0.15;
        }
      }
    },
    dispose() {
      bugs.slice().forEach(removeBug);
      [...lasers.map(l => l.line), ...bursts.map(b => b.points)].forEach(o => {
        o.geometry.dispose();
        o.material.dispose();
      });
      textures.forEach(({ texture }) => texture.dispose());
      laserMaterial.dispose();
      burstMaterial.dispose();
      scene.remove(group);
    }
  };
}
