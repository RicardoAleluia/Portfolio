import * as THREE from 'three';
import { lang, onLang, verbatim } from '../i18n';

// The entrance title. Two holographic beams shoot out of projectors on the left and right walls,
// meet in the middle with a flash, and from there their heads run back out, writing
// "PORTFOLIO" and the name between them. The beams then dim to a shimmer, ENTRAR is written below in
// the same light (the page lays its real button over it), and all of it hangs in the air until that
// is pressed (vanish), when it flickers out. Under ENTRAR, the two languages with their flags, written and taken away with it.

const HOLO = new THREE.Color('#5fd4ff');
const NAME = 'Ricardo Miguel Brás Aleluia';

// The words, drawn as a hologram (pale core, cyan glow) on a transparent canvas, 4:1.
const paintTitle = canvas => {
  const g = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  g.clearRect(0, 0, w, h);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const line = (text, font, spacing, y, glow) => {
    g.font = font;
    g.letterSpacing = spacing;
    g.shadowColor = 'rgba(95, 212, 255, 0.95)';
    g.shadowBlur = glow;
    g.fillStyle = '#d9f6ff';
    // Twice: the second pass brightens the glow round the strokes.
    g.fillText(text, w / 2, y);
    g.shadowBlur = glow * 0.35;
    g.fillText(text, w / 2, y);
  };
  line('PORTFOLIO', `700 ${Math.round(h * 0.46)}px "Space Grotesk", system-ui, sans-serif`, `${Math.round(h * 0.06)}px`, h * 0.38, h * 0.09);
  line(NAME.toUpperCase(), `500 ${Math.round(h * 0.12)}px "Space Grotesk", system-ui, sans-serif`, `${Math.round(h * 0.035)}px`, h * 0.79, h * 0.04);
  // A fine rule between the two lines.
  g.shadowBlur = h * 0.02;
  g.fillStyle = 'rgba(160, 230, 255, 0.8)';
  g.fillRect(w * 0.3, h * 0.645, w * 0.4, Math.max(1, h * 0.004));
};

// ENTRAR, between two corner brackets, 4:1.
const paintEnter = canvas => {
  const g = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  g.clearRect(0, 0, w, h);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.shadowColor = 'rgba(95, 212, 255, 0.95)';
  g.fillStyle = g.strokeStyle = '#d9f6ff';
  g.font = `700 ${Math.round(h * 0.4)}px "Space Grotesk", system-ui, sans-serif`;
  g.letterSpacing = `${Math.round(h * 0.13)}px`;
  g.lineWidth = h * 0.014;
  // (Half the spacing to the right: it's also added after the last letter.)
  [0.09, 0.03].forEach(glow => {
    g.shadowBlur = h * glow;
    g.fillText('ENTRAR', w / 2 + h * 0.065, h * 0.52);
    [-1, 1].forEach(side => {
      const x = w / 2 + side * w * 0.44;
      g.beginPath();
      g.moveTo(x - side * h * 0.16, h * 0.16);
      g.lineTo(x, h * 0.16);
      g.lineTo(x, h * 0.84);
      g.lineTo(x - side * h * 0.16, h * 0.84);
      g.stroke();
    });
  });
};

// The two flags, 60 × 40, in their own colours (a little brighter than on cloth: they are light).
const FLAGS = {
  pt(g) {
    g.fillStyle = '#0a9150';
    g.fillRect(0, 0, 24, 40);
    g.fillStyle = '#ee2f24';
    g.fillRect(24, 0, 36, 40);
    g.strokeStyle = '#ffe92e';
    g.lineWidth = 1.5;
    [[9.3, 9.3], [9.3, 3.2], [3.6, 9.3]].forEach(([rx, ry]) => {
      g.beginPath();
      g.ellipse(24, 20, rx, ry, 0, 0, Math.PI * 2);
      g.stroke();
    });
    g.stroke(new Path2D('M17.4 13.4c4 2.7 9.2 2.7 13.2 0M17.4 26.6c4-2.7 9.2-2.7 13.2 0'));
    const shield = new Path2D('M18.6 14.2h10.8v7.200a5.4 5.4 0 0 1-10.8 0z');
    g.fillStyle = '#ee2f24';
    g.fill(shield);
    g.strokeStyle = '#ffffff';
    g.lineWidth = 0.7;
    g.stroke(shield);
    g.fillStyle = '#ffffff';
    g.fill(new Path2D('M20.5 16h7v5.300a3.5 3.5 0 0 1-7 0z'));
    g.fillStyle = '#1450d2';
    [[23.2, 16.7], [21, 19.2], [23.2, 19.2], [25.4, 19.2], [23.2, 21.7]].forEach(([x, y]) => g.fillRect(x, y, 1.6, 2));
  },
  en(g) {
    const [blue, white, red] = ['#1540b4', '#f4fbff', '#ee2440'];
    const line = (path, colour, width) => {
      g.strokeStyle = colour;
      g.lineWidth = width;
      g.stroke(new Path2D(path));
    };
    g.fillStyle = blue;
    g.fillRect(0, 0, 60, 40);
    line('M0 0 60 40M60 0 0 40', white, 8);
    g.save();
    g.clip(new Path2D('M30 20h30v20zM30 20v20H0zM30 20H0V0zM30 20V0h30z'));
    line('M0 0 60 40M60 0 0 40', red, 5.4);
    g.restore();
    line('M30 0v40M0 20h60', white, 13.3);
    line('M30 0v40M0 20h60', red, 8);
  }
};

// A language: its flag, its name and, if it is the one chosen, brackets as ENTRAR has; 5:1.
const LANGUAGES = [['en', 'ENGLISH'], ['pt', 'PORTUGUÊS']];
const paintLanguage = (canvas, [id, name]) => {
  const g = canvas.getContext('2d');
  const { width: w, height: h } = canvas;
  g.clearRect(0, 0, w, h);
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.fillStyle = g.strokeStyle = '#b2ebff';
  g.shadowColor = 'rgba(40, 165, 255, 0.95)';
  g.font = `700 ${Math.round(h * 0.3)}px "Space Grotesk", system-ui, sans-serif`;
  g.letterSpacing = `${Math.round(h * 0.075)}px`;
  g.lineWidth = h * 0.018;
  verbatim(() => {
    const [flag, gap] = [h * 0.6, h * 0.2];
    const x = (w - flag - gap - g.measureText(name).width + h * 0.075) / 2;
    [0.1, 0.035].forEach(glow => {
      g.shadowBlur = h * glow;
      g.fillText(name, x + flag + gap, h * 0.52);
      if (lang() !== id) return;
      [-1, 1].forEach(side => {
        const at = w / 2 + side * w * 0.45;
        g.beginPath();
        g.moveTo(at - side * h * 0.12, h * 0.14);
        g.lineTo(at, h * 0.14);
        g.lineTo(at, h * 0.86);
        g.lineTo(at - side * h * 0.12, h * 0.86);
        g.stroke();
      });
    });
    g.shadowBlur = h * 0.12;
    g.fillRect(x, h * 0.3, flag, h * 0.4);
    g.shadowBlur = 0;
    g.save();
    g.translate(x, h * 0.3);
    g.scale(flag / 60, (h * 0.4) / 40);
    g.beginPath();
    g.rect(0, 0, 60, 40);
    g.clip();
    FLAGS[id](g);
    g.restore();
  });
};

const textVertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

// Revealed outwards from the middle (uReveal: how far, 0..1 of the half width), a hot edge where the
// beams' heads are writing, scanlines, a little flicker and now and then a sideways glitch.
const textFragment = /* glsl */ `
uniform sampler2D uMap;
uniform float uReveal;
uniform float uTime;
uniform float uOpacity;
uniform vec3 uColor;
uniform float uLines;
varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec2 uv = vUv;
  float band = step(0.985, hash(vec2(floor(uv.y * 24.0), floor(uTime * 9.0))));
  uv.x += band * (hash(vec2(uTime, uv.y)) - 0.5) * 0.02;
  vec4 tex = texture2D(uMap, uv);
  float d = abs(uv.x - 0.5) * 2.0;
  float grain = hash(floor(uv * vec2(420.0, 105.0)) + floor(uTime * 20.0));
  float shown = smoothstep(0.0, 0.015, uReveal - d - (grain - 0.5) * 0.025) * step(0.001, uReveal);
  float edge = exp(-pow((d - uReveal) / 0.018, 2.0)) * step(0.001, uReveal) * step(uReveal, 0.999);
  float scan = 0.78 + 0.22 * sin(uv.y * uLines - uTime * 7.0);
  float flick = 0.93 + 0.07 * sin(uTime * 37.0) * sin(uTime * 11.0);
  vec3 col = tex.rgb * tex.a * shown * scan * flick;
  col += (uColor * 2.2 + 0.6) * edge * smoothstep(0.02, 0.4, tex.a);
  gl_FragColor = vec4(col * uOpacity, 1.0);
}`;

// The beams: uv.x along (0 at the projector, 1 at the head), uv.y across.
const beamFragment = /* glsl */ `
uniform float uTime;
uniform float uOpacity;
uniform vec3 uColor;
uniform float uCore;
varying vec2 vUv;
void main() {
  float across = abs(vUv.y - 0.5) * 2.0;
  float body = uCore > 0.5 ? exp(-across * across * 6.0) : (1.0 - across) * 0.55;
  float flow = 0.7 + 0.3 * sin(vUv.x * 60.0 - uTime * 24.0);
  float lines = uCore > 0.5 ? 1.0 : 0.65 + 0.35 * step(0.5, fract(vUv.y * 18.0 + vUv.x * 2.0 - uTime * 1.5));
  float toward = mix(0.35, 1.0, vUv.x);
  vec3 col = (uColor + (uCore > 0.5 ? 0.7 : 0.0)) * body * flow * lines * toward;
  gl_FragColor = vec4(col * uOpacity, 1.0);
}`;

const glowTexture = () => {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  // Light on black (it is added, so black adds nothing).
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, '#ffffff');
  r.addColorStop(0.12, '#bfeeff');
  r.addColorStop(0.3, '#1f5a73');
  r.addColorStop(0.6, '#06161d');
  r.addColorStop(1, '#000000');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};

const clamp01 = v => Math.min(1, Math.max(0, v));
const smooth = (a, b, v) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

// Timeline (seconds after start).
const TRAVEL = [0.3, 1.4]; // the beams cross the room
const MEET = 1.4; // they meet: flash
const WRITE = [1.6, 3.6]; // their heads run back out, writing
const SETTLE = [3.6, 4.6]; // the beams dim
const ENTER = [3.2, 4.1]; // ENTRAR is written
const CHOICE = [3.5, 4.4]; // and the languages

// (touch: read from an arm's length and pressed with a finger, it is all written larger.)
export function buildTitleBeams(touch = false) {
  const group = new THREE.Group();
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 512;
  paintTitle(canvas);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const enterCanvas = document.createElement('canvas');
  enterCanvas.width = 1024;
  enterCanvas.height = 256;
  paintEnter(enterCanvas);
  const enterMap = new THREE.CanvasTexture(enterCanvas);
  enterMap.colorSpace = THREE.SRGBColorSpace;
  enterMap.anisotropy = 4;
  const choices = LANGUAGES.map(which => {
    const page = document.createElement('canvas');
    page.width = 1280;
    page.height = 256;
    const paint = () => paintLanguage(page, which);
    paint();
    // (Its colours go to the screen as they are.)
    const picture = new THREE.CanvasTexture(page);
    picture.anisotropy = 4;
    return { id: which[0], paint, picture, hover: 0 };
  });
  const paintChoices = () => choices.forEach(({ paint, picture }) => (paint(), (picture.needsUpdate = true)));
  // Redraw once the fonts are in.
  document.fonts?.ready.then(() => {
    paintTitle(canvas);
    paintEnter(enterCanvas);
    map.needsUpdate = enterMap.needsUpdate = true;
    paintChoices();
  });

  onLang(() => {
    paintEnter(enterCanvas);
    enterMap.needsUpdate = true;
    paintChoices();
  });

  // Pure light: added to what is there, leaving the canvas's alpha alone (it lies over the room).
  const additive = {
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor
  };
  const wordsMaterial = (texture, lines) =>
    new THREE.ShaderMaterial({
      ...additive,
      uniforms: { uMap: { value: texture }, uReveal: { value: 0 }, uTime: { value: 0 }, uOpacity: { value: 1 }, uColor: { value: HOLO }, uLines: { value: lines } },
      vertexShader: textVertex,
      fragmentShader: textFragment
    });
  const textMaterial = wordsMaterial(map, 520);
  const enterMaterial = wordsMaterial(enterMap, 170);
  const text = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.25), textMaterial);
  text.renderOrder = 10;
  group.add(text);
  const enter = new THREE.Mesh(text.geometry, enterMaterial);
  enter.renderOrder = 10;
  group.add(enter);
  let enterHover = 0;
  const strip = new THREE.PlaneGeometry(1, 0.2);
  choices.forEach(choice => {
    choice.material = wordsMaterial(choice.picture, 130);
    choice.mesh = new THREE.Mesh(strip, choice.material);
    choice.mesh.renderOrder = 10;
    group.add(choice.mesh);
  });

  const beamMaterial = core =>
    new THREE.ShaderMaterial({
      ...additive,
      side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 }, uOpacity: { value: 0 }, uColor: { value: HOLO }, uCore: { value: core ? 1 : 0 } },
      vertexShader: textVertex,
      fragmentShader: beamFragment
    });
  // Each side: a fan (projector → the column being written) and a bright core line inside it.
  const quad = () => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 1, 0, 1, 1]), 2));
    g.setIndex([0, 2, 1, 1, 2, 3]);
    return g;
  };
  const fanMaterial = beamMaterial(false);
  const coreMaterial = beamMaterial(true);
  const glow = glowTexture();
  const sprite = scale => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: HOLO, ...additive }));
    s.scale.setScalar(scale);
    s.renderOrder = 12;
    group.add(s);
    return s;
  };
  const sides = [-1, 1].map(side => {
    const fan = new THREE.Mesh(quad(), fanMaterial);
    const core = new THREE.Mesh(quad(), coreMaterial);
    fan.renderOrder = core.renderOrder = 11;
    fan.frustumCulled = core.frustumCulled = false;
    group.add(fan, core);
    // The projector on the wall: a ring of light and its glow.
    const lens = new THREE.Mesh(new THREE.RingGeometry(0.008, 0.012, 32), new THREE.MeshBasicMaterial({ color: HOLO, ...additive, side: THREE.DoubleSide }));
    lens.rotation.y = Math.PI / 2;
    group.add(lens);
    return { side, fan, core, lens, emitter: sprite(0.09), head: sprite(0.07) };
  });
  const flash = sprite(0.1);

  const setQuad = (mesh, ax, ay0, ay1, bx, by0, by1, z) => {
    const p = mesh.geometry.attributes.position;
    p.setXYZ(0, ax, ay0, z);
    p.setXYZ(1, ax, ay1, z);
    p.setXYZ(2, bx, by0, z);
    p.setXYZ(3, bx, by1, z);
    p.needsUpdate = true;
  };

  // Sprites and lenses fade by darkening (their light is added).
  const dim = (material, k) => {
    material.color.copy(HOLO).multiplyScalar(Math.max(0, k));
    material.opacity = 1;
  };

  // `t`: seconds since the title started (negative: not yet); `aspect`: the room's width (the walls
  // are at ±aspect/2); `depth`: how far into the room the words hang (world z); `out`: 0..1 as
  // ENTRAR takes it away; `hover`: the pointer (or the keyboard's focus) is on ENTRAR;
  // `over`: the same of each language.
  const update = ({ t, time, aspect, depth = -0.55, out = 0, reduce = false, hover = false, over = [] }) => {
    group.visible = t >= 0 && out < 1;
    if (!group.visible) return;
    if (reduce) t = 99;
    const upright = touch && aspect < 1;
    const width = Math.min(aspect * (upright ? 0.94 : 0.78), 1.5);
    const wide = upright ? width * 0.7 : Math.min(width * 0.46, 0.5); // (ENTRAR)
    const height = width / 4;
    const y = 0.21;
    const z = depth;
    const wall = aspect / 2 - 0.004;
    text.scale.set(width, width, 1);
    text.position.set(0, y, z);

    const travel = smooth(TRAVEL[0], TRAVEL[1], t);
    const write = smooth(WRITE[0], WRITE[1], t);
    const settle = smooth(SETTLE[0], SETTLE[1], t);
    const outFlicker = out > 0 ? (Math.sin(time * 61) > -0.2 ? 1 : 0.25) : 1;
    const fade = (1 - out) * outFlicker;
    textMaterial.uniforms.uReveal.value = Math.max(0, write * 1.02 - out * 1.02);
    textMaterial.uniforms.uTime.value = time;
    textMaterial.uniforms.uOpacity.value = fade;

    // ENTRAR, under the words once they're written; it breathes, and lights up under the pointer.
    enterHover += ((hover ? 1 : 0) - enterHover) * 0.18;
    const enterWidth = wide * (1 + 0.05 * enterHover);
    enter.scale.set(enterWidth, enterWidth, 1);
    enter.position.set(0, y - height / 2 - 0.13, z);
    enterMaterial.uniforms.uReveal.value = Math.max(0, smooth(ENTER[0], ENTER[1], t) * 1.02 - out * 1.02);
    enterMaterial.uniforms.uTime.value = time;
    enterMaterial.uniforms.uOpacity.value = fade * (1.15 + 0.15 * Math.sin(time * 2.6) + 1.1 * enterHover);

    // The languages, side by side under it: the one chosen brighter.
    const each = upright ? width * 0.49 : Math.min(width * 0.37, 0.4);
    choices.forEach((choice, i) => {
      choice.hover += ((over[i] ? 1 : 0) - choice.hover) * 0.18;
      choice.mesh.scale.set(each, each, 1);
      choice.mesh.position.set((i - 0.5) * each * 1.04, enter.position.y - wide / 8 - each * 0.1 - 0.018, z);
      const { uReveal, uTime, uOpacity } = choice.material.uniforms;
      uReveal.value = Math.max(0, smooth(CHOICE[0], CHOICE[1], t) * 1.02 - out * 1.02);
      uTime.value = time + i * 3.7;
      uOpacity.value = fade * ((choice.id === lang() ? 1.1 : 0.55) + 0.08 * Math.sin(time * 2.6 + i) + 0.5 * choice.hover);
    });

    // Where the heads are: from the walls to the middle, then back out along the words.
    const reach = (width / 2) * write;
    const headX = t < WRITE[0] ? wall * (1 - travel) : reach;
    // The fan opens to the height of the words while it writes.
    const open = smooth(MEET, WRITE[0] + 0.2, t) * (1 - 0.15 * settle);
    const beam = clamp01((t - TRAVEL[0]) / 0.15) * (1 - 0.82 * settle) * fade;
    fanMaterial.uniforms.uOpacity.value = beam * 0.5;
    coreMaterial.uniforms.uOpacity.value = beam;
    fanMaterial.uniforms.uTime.value = coreMaterial.uniforms.uTime.value = time;
    sides.forEach(({ side, fan, core, lens, emitter, head }) => {
      const ex = side * wall;
      const hx = side * headX;
      const halfH = (height / 2) * 0.9 * open + 0.004;
      setQuad(fan, ex, y - 0.012, y + 0.012, hx, y - halfH, y + halfH, z);
      setQuad(core, ex, y - 0.0035, y + 0.0035, hx, y - 0.002, y + 0.002, z);
      lens.position.set(ex, y, z);
      dim(lens.material, fade * (0.6 + 0.4 * Math.sin(time * 5 + side)));
      emitter.position.set(ex, y, z);
      dim(emitter.material, clamp01(t / TRAVEL[0]) * fade * (0.75 + 0.25 * Math.sin(time * 9 + side)));
      head.position.set(hx, y, z);
      dim(head.material, beam * (t < WRITE[1] ? 1 : 0.4) * (0.8 + 0.2 * Math.sin(time * 40 + side * 2)));
      head.scale.setScalar(0.05 + open * 0.05);
    });
    // The flash where they meet.
    const f = Math.exp(-(((t - MEET) / 0.18) ** 2));
    flash.position.set(0, y, z);
    flash.scale.setScalar(0.08 + f * 0.5);
    dim(flash.material, f * fade);
  };

  const dispose = () => {
    group.traverse(o => {
      o.geometry?.dispose();
      if (o.material && o.material !== textMaterial && o.material !== enterMaterial) o.material.dispose();
    });
    choices.forEach(({ picture }) => picture.dispose());
    [textMaterial, enterMaterial, fanMaterial, coreMaterial].forEach(m => m.dispose());
    map.dispose();
    enterMap.dispose();
    glow.dispose();
  };

  return { group, enter, choices: choices.map(c => c.mesh), update, dispose };
}
