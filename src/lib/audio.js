// Synthesized sounds (Web Audio, no files). The context only starts after a user gesture.
let ctx = null;
let master = null;
// (Storage may be shut to the page: it opens all the same.)
let muted = false;
try {
  muted = localStorage.getItem('portfolio-muted') === '1';
} catch {
  // (With sound, then.)
}
const listeners = new Set();

export const isMuted = () => muted;

export const onMuteChange = fn => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

export function setMuted(value) {
  muted = value;
  try {
    localStorage.setItem('portfolio-muted', value ? '1' : '0');
  } catch {
    // (It lasts for this visit.)
  }
  if (master) master.gain.setTargetAtTime(value ? 0 : 1, ctx.currentTime, 0.05);
  listeners.forEach(fn => fn(value));
}

function startHum() {
  const out = ctx.createGain();
  out.gain.value = 0;
  out.gain.setTargetAtTime(0.022, ctx.currentTime, 2.5);
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 180;
  [
    [55, 'sawtooth', 0.5],
    [55.35, 'sawtooth', 0.5],
    [110.2, 'sine', 0.35]
  ].forEach(([frequency, type, level]) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = frequency;
    gain.gain.value = level;
    osc.connect(gain).connect(filter);
    osc.start();
  });
  filter.connect(out).connect(master);
}

// The site is silent: the audio context is never created, so every sound below is a no-op.
const SILENT = true;

export function unlock() {
  if (SILENT) return;
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;
  ctx = new AudioCtx();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 1;
  master.connect(ctx.destination);
  startHum();
}

const ready = () => ctx && !muted && ctx.state === 'running';

export function blip(frequency = 1400, duration = 0.03, volume = 0.025, type = 'square') {
  if (!ready()) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = frequency;
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  osc.connect(gain).connect(master);
  osc.start(t);
  osc.stop(t + duration + 0.02);
}

export const typeBeep = () => blip(1100 + Math.random() * 500, 0.022, 0.01);
export const keyClick = () => blip(500 + Math.random() * 150, 0.015, 0.014, 'triangle');

const noiseSource = duration => {
  const length = Math.ceil(ctx.sampleRate * duration);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  return source;
};

export function whoosh(strength = 1) {
  if (!ready()) return;
  const t = ctx.currentTime;
  const duration = 0.45 + strength * 0.5;
  const source = noiseSource(duration);
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  filter.type = 'bandpass';
  filter.Q.value = 1.2;
  filter.frequency.setValueAtTime(300, t);
  filter.frequency.exponentialRampToValueAtTime(2200 + strength * 1400, t + duration * 0.45);
  filter.frequency.exponentialRampToValueAtTime(350, t + duration);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.05 * strength + 0.02, t + duration * 0.35);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  source.connect(filter).connect(gain).connect(master);
  source.start(t);
}

export function crackle() {
  if (!ready()) return;
  const t = ctx.currentTime;
  const source = noiseSource(0.9);
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  filter.type = 'highpass';
  filter.frequency.value = 1800;
  gain.gain.setValueAtTime(0.09, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
  source.connect(filter).connect(gain).connect(master);
  source.start(t);
  blip(90, 0.5, 0.08, 'sawtooth');
}

export function alarm() {
  if (!ready()) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'square';
  for (let i = 0; i < 3; i++) {
    osc.frequency.setValueAtTime(620, t + i * 0.5);
    osc.frequency.linearRampToValueAtTime(920, t + i * 0.5 + 0.25);
    osc.frequency.linearRampToValueAtTime(620, t + i * 0.5 + 0.5);
  }
  gain.gain.setValueAtTime(0.03, t);
  gain.gain.setValueAtTime(0.03, t + 1.4);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
  osc.connect(gain).connect(master);
  osc.start(t);
  osc.stop(t + 1.55);
}
