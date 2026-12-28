import * as THREE from 'three';
import { isMuted, onMuteChange } from '../lib/audio.js';
import { isLow } from '../lib/tier';

// What the office sounds like: real recordings (all CC0), each heard from the place of the thing that makes it. Behind them
// the night outside, a calm wind and, far below, the traffic, muffled by the glass and clear out on the balcony; it steps back while
// something else is heard. All are fetched and unpacked with the rest of the page (loadSounds); nothing is
// played before the visitor's first click.
const M = metres => metres / 2.8;
const DIR = '/sounds/';
// The recordings that go round and round: how long each is (s), between 0.15 s of itself at either end.
const LOOPS = { cidade: 21, vento: 12, brisa: 22, sala: 14, nucleo: 12, motor: 7, subir: 9, servo: 11, regar: 6, rodas: 9, relogio: 10 };
const LEAD = 0.15;
const SHOTS = ['porta-abrir', 'porta-fechar', 'gaveta-abrir', 'gaveta-fechar', 'papel', 'papel-cai', 'interruptor', 'botao', 'tecla', 'rato', 'comando', 'sentar', 'levantar', 'espada-tirar', 'espada-guardar', 'golpe-1', 'golpe-2', 'golpe-3', 'passo-1', 'passo-2', 'passo-3', 'passo-4', 'anel', 'campo', 'racha-1', 'racha-2', 'parte-1', 'parte-2', 'vidraca', 'madeira-1', 'madeira-2', 'madeira-3', 'metal-1', 'metal-2', 'metal-3', 'cai-metal', 'cai-madeira', 'loica', 'faisca', 'tecido', 'papel-1', 'papel-2'];

let ctx = null;
let master = null;
let near = null; // (all but the night)
let night = null;
let veil = null; // (the glass between the night and the room)
let busyUntil = 0;
let ducked = 1;
let frame = 0;
const buffers = new Map();
const loops = new Map();
const heard = new Map(); // (when each was last played)
const at = new THREE.Vector3();
const [ahead, above] = [new THREE.Vector3(), new THREE.Vector3()];
const ear = new THREE.Vector3();

// (Unpacked by a context that never sounds: one that does must wait for the visitor's click.)
let unpacker = null;
const fetchSound = async name => {
  try {
    const answer = await fetch(`${DIR}${name}.mp3`);
    if (!answer.ok) return;
    buffers.set(name, await unpacker.decodeAudioData(await answer.arrayBuffer()));
  } catch (error) {
    console.warn('sound', name, error);
  }
};
let loading = null;
/** All the recordings, ready to be played. */
export function loadSounds() {
  if (loading) return loading;
  const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!Offline) return (loading = Promise.resolve());
  // (Half as fine on a phone, where they would take forty megabytes.)
  try {
    unpacker = new Offline(2, 1, isLow ? 24000 : 48000);
  } catch {
    unpacker = new Offline(2, 1, 48000);
  }
  return (loading = Promise.all([...SHOTS, ...Object.keys(LOOPS)].map(fetchSound)));
}

const place = (panner, where) => {
  if (where.isObject3D) where.getWorldPosition(at);
  else at.copy(where);
  if (panner.positionX) {
    panner.positionX.value = at.x;
    panner.positionY.value = at.y;
    panner.positionZ.value = at.z;
  } else panner.setPosition(at.x, at.y, at.z);
};
// near: how far it is heard at its full strength (metres).
const pannerAt = (where, reach) => {
  const panner = ctx.createPanner();
  panner.panningModel = 'equalpower';
  panner.distanceModel = 'inverse';
  panner.refDistance = M(reach);
  panner.rolloffFactor = 1.5;
  place(panner, where);
  return panner;
};

const round = (name, offset = 0) => {
  const source = ctx.createBufferSource();
  source.buffer = buffers.get(name);
  source.loop = true;
  source.loopStart = LEAD;
  source.loopEnd = LEAD + LOOPS[name];
  source.start(0, LEAD + offset);
  return source;
};

const startNight = () => {
  [['cidade', 0.16], ['vento', 0.34], ['brisa', 0.3]].forEach(([name, much]) => {
    if (!buffers.has(name)) return;
    const gain = ctx.createGain();
    gain.gain.value = much;
    round(name, Math.random() * 6).connect(gain).connect(veil);
    // (The wind comes and goes.)
    if (name === 'cidade') return;
    const sway = ctx.createOscillator();
    const depth = ctx.createGain();
    sway.frequency.value = name === 'vento' ? 0.047 : 0.031;
    depth.gain.value = much * 0.45;
    sway.connect(depth).connect(gain.gain);
    sway.start();
  });
};

/** In answer to a click or a key: only then may a page make a sound. */
export function startSounds() {
  if (ctx) {
    if (ctx.state !== 'running' && !document.hidden) ctx.resume(); // (an iPhone calls it 'interrupted')
    return;
  }
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) return;
  ctx = new Context();
  master = ctx.createGain();
  master.gain.value = isMuted() ? 0 : 0.9;
  const limit = ctx.createDynamicsCompressor();
  limit.threshold.value = -10;
  limit.ratio.value = 6;
  master.connect(limit).connect(ctx.destination);
  near = ctx.createGain();
  near.connect(master);
  veil = ctx.createBiquadFilter();
  veil.type = 'lowpass';
  veil.frequency.value = 420;
  veil.Q.value = 0.2;
  night = ctx.createGain();
  night.gain.value = 0;
  veil.connect(night).connect(master);
  onMuteChange(quiet => master.gain.setTargetAtTime(quiet ? 0 : 0.9, ctx.currentTime, 0.06));
  // (A page nobody is looking at says nothing.)
  document.addEventListener('visibilitychange', () => (document.hidden ? ctx.suspend() : ctx.resume()));
  loadSounds().then(startNight);
}

/**
 * One sound, once. at: the object or place (world) it comes from, or nothing for the visitor's own hands.
 * near: metres at which it is still heard whole; every: not again before that many seconds.
 */
export function play(name, { at: where = null, volume = 0.5, rate = 1, near: reach = 1.4, every = 0.04, wait = 0, quiet = false } = {}) {
  if (!ctx || ctx.state !== 'running' || isMuted() || !buffers.has(name)) return;
  const now = ctx.currentTime;
  if (now - (heard.get(name) ?? -9) < every) return;
  heard.set(name, now);
  const source = ctx.createBufferSource();
  source.buffer = buffers.get(name);
  source.playbackRate.value = rate * (0.97 + Math.random() * 0.06);
  const gain = ctx.createGain();
  gain.gain.value = volume;
  source.connect(gain);
  if (where) gain.connect(pannerAt(where, reach)).connect(near);
  else gain.connect(near);
  source.start(now + wait);
  if (!quiet) busyUntil = Math.max(busyUntil, now + wait + source.buffer.duration / rate + 0.25);
}

/**
 * A sound that lasts as long as what makes it, told every frame how strong it is (0: silent) and how fast.
 * id: which thing this is; loud: whether the night steps back for it.
 */
export function sustain(id, name, level, { at: where = null, rate = 1, near: reach = 1.4, soft = 0.12, loud = false } = {}) {
  if (!ctx || !buffers.has(name)) return;
  let it = loops.get(id);
  const now = ctx.currentTime;
  if (!it) {
    if (level <= 0.002) return;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    const panner = where ? pannerAt(where, reach) : null;
    if (panner) gain.connect(panner).connect(near);
    else gain.connect(near);
    it = { gain, panner, source: null, since: now, level: 0, rate: 0 };
    loops.set(id, it);
  }
  if (level > 0.002) {
    it.since = now;
    if (!it.source) {
      it.source = round(name, Math.random() * LOOPS[name] * 0.9);
      it.source.connect(it.gain);
      it.rate = 0;
    }
    if (loud) busyUntil = Math.max(busyUntil, now + 0.4);
  } else if (it.source && now - it.since > soft * 6 + 0.2) {
    // (Long silent: it need not go on turning.)
    it.source.stop();
    it.source.disconnect();
    it.source = null;
  }
  if (Math.abs(it.level - level) > 0.004 || (level === 0 && it.level !== 0)) {
    it.level = level;
    it.gain.gain.setTargetAtTime(level, now, soft);
  }
  if (it.source && Math.abs(it.rate - rate) > 0.01) {
    it.source.playbackRate.setTargetAtTime(rate, now, it.rate ? 0.1 : 0.001);
    it.rate = rate;
  }
  if (it.panner && where.isObject3D && frame % 3 === 0) place(it.panner, where);
}

/**
 * Every frame: where the visitor's ears are; open: 0 shut in the room … 1 out on the balcony; film: one with sound is playing.
 */
export function listen(camera, open, film = false, present = 1) {
  if (!ctx || ctx.state !== 'running') return;
  frame += 1;
  if (frame % 2) return;
  const now = ctx.currentTime;
  const { listener } = ctx;
  camera.getWorldPosition(ear);
  camera.getWorldDirection(ahead);
  above.set(0, 1, 0);
  if (listener.positionX) {
    listener.positionX.value = ear.x;
    listener.positionY.value = ear.y;
    listener.positionZ.value = ear.z;
    listener.forwardX.value = ahead.x;
    listener.forwardY.value = ahead.y;
    listener.forwardZ.value = ahead.z;
    listener.upX.value = above.x;
    listener.upY.value = above.y;
    listener.upZ.value = above.z;
  } else {
    listener.setPosition(ear.x, ear.y, ear.z);
    listener.setOrientation(ahead.x, ahead.y, ahead.z, 0, 1, 0);
  }
  ducked = film ? 0.18 : now < busyUntil ? 0.5 : 1;
  night.gain.setTargetAtTime(present * ducked * (0.15 + 0.15 * open), now, ducked < 1 ? 0.25 : 1.1);
  veil.frequency.setTargetAtTime(420 * 5 ** open, now, 0.2);
}

// (For the tests: what is sounding now.)
export const soundState = () => ({
  state: ctx?.state ?? 'none',
  ready: buffers.size,
  night: night?.gain.value,
  veil: veil?.frequency.value,
  busy: ctx ? busyUntil > ctx.currentTime : false,
  loops: Object.fromEntries([...loops].filter(([, l]) => l.source).map(([id, l]) => [id, [Number(l.gain.gain.value.toFixed(3)), Number(l.rate.toFixed(2))]])),
  heard: Object.fromEntries(heard)
});
if (import.meta.env.DEV) window.__sound = soundState;
