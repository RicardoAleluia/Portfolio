import * as THREE from 'three';
import { canvasTexture, glowParams } from './kit';
import { buildRows } from './rows';
import { t } from '../i18n';

// The board that opens over the hologram table: what the project shown is, how it works, and what it is made with.
// Metres; the origin is its middle, and it faces +z. It comes round edge on, as the cards do (card.js).
const MONO = "'JetBrains Mono', ui-monospace, monospace";
const SANS = "'Space Grotesk', system-ui, sans-serif";
const [WIDE, HIGH] = [1.36, 0.86];
const PX = 1500;
const [W, H] = [WIDE * PX, HIGH * PX];
const EDGE = 84;
const SPLIT = 1150; // (where the second column begins)
const [CYAN, WARM, SOFT] = ['#7fe3ff', '#ffc88a', '#c3cbd1'];
const ease = t => t * t * (3 - 2 * t);

/** projects: all there are; go(by): the one before or after; code: { value, href }. */
export function buildProjectBoard(kit, parent, { projects, go, code }) {
  const { basic, tex } = kit;
  const root = new THREE.Group();
  parent.add(root);
  const many = projects.length > 1;
  const foot = H - 148;
  const list = [
    ...(many ? [{ id: 'antes', value: '‹  Anterior', left: EDGE, wide: 0.13, pick: () => turn(-1) }, { id: 'seguinte', value: 'Seguinte  ›', left: EDGE + 0.15 * W, wide: 0.13, pick: () => turn(1) }] : []),
    { id: 'voltar', value: 'Voltar à sala', back: true, left: EDGE + (many ? 0.3 * W : 0), wide: 0.17 },
    { id: 'codigo', value: code.value, label: 'GITHUB', href: code.href, left: SPLIT, wide: (W - EDGE - SPLIT) / W }
  ].map(row => ({ ...row, top: foot, high: 84 }));
  let shownNow = 0;
  const paint = g => {
    const project = projects[shownNow];
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#000';
    g.fillRect(0, 0, W, H);
    g.textBaseline = 'alphabetic';
    g.textAlign = 'left';
    const say = (text, x, y, size, colour, weight = 500, font = SANS, most) => {
      g.font = `${weight} ${size}px ${font}`;
      g.fillStyle = colour;
      g.fillText(text, x, y, most);
    };
    const tell = (text, x, y, wide, size, colour, weight, step) => {
      g.font = `${weight} ${size}px ${SANS}`;
      let row = '';
      t(text).split(' ').forEach(word => {
        if (row && g.measureText(`${row} ${word}`).width > wide) (say(row, x, y, size, colour, weight), (y += step), (row = word));
        else row = row ? `${row} ${word}` : word;
      });
      say(row, x, y, size, colour, weight);
      return y + step;
    };
    g.strokeStyle = 'rgba(127, 227, 255, 0.35)';
    g.lineWidth = 2.5;
    g.strokeRect(18, 18, W - 36, H - 36);
    g.strokeStyle = CYAN;
    g.lineWidth = 7;
    [[18, 18, 1, 1], [W - 18, 18, -1, 1], [18, H - 18, 1, -1], [W - 18, H - 18, -1, -1]].forEach(([x, y, a, b]) => {
      g.beginPath();
      g.moveTo(x + a * 60, y);
      g.lineTo(x, y);
      g.lineTo(x, y + b * 60);
      g.stroke();
    });
    say(many ? `PROJETO ${shownNow + 1} / ${projects.length} · ${project.meta}` : `PROJETO · ${project.meta}`, EDGE, 112, 27, CYAN, 500, MONO);
    say(project.title, EDGE, 206, 88, '#ffffff', 600);
    const wide = SPLIT - EDGE - 90;
    let y = tell(project.summary, EDGE, 284, wide, 42, '#ffffff', 500, 54) + 40;
    const how = project.how ?? project.details ?? [];
    if (how.length) {
      say(project.how ? 'COMO FUNCIONA' : 'O QUE FIZ', EDGE, y, 25, CYAN, 500, MONO);
      y += 52;
      how.forEach(text => {
        g.fillStyle = CYAN;
        g.fillRect(EDGE, y - 19, 12, 12);
        y = tell(text, EDGE + 36, y, wide - 36, 34, SOFT, 400, 44) + 14;
      });
    }
    // What it is made with: each with what it does there.
    g.fillStyle = 'rgba(127, 227, 255, 0.22)';
    g.fillRect(SPLIT - 46, 84, 2, foot - 128);
    say('FEITO COM', SPLIT, 112, 25, CYAN, 500, MONO);
    const stack = project.stack ?? (project.tags ?? []).map(tag => [tag]);
    const step = Math.min(116, (foot - 190) / Math.max(1, stack.length));
    stack.forEach(([name, does], i) => {
      const top = 178 + i * step;
      say(name, SPLIT, top, 44, '#ffffff', 600, SANS, W - EDGE - SPLIT);
      if (does) say(does, SPLIT, top + 38, 29, WARM, 400, SANS, W - EDGE - SPLIT);
    });
    g.textAlign = 'center';
    list.forEach(row => {
      const [x, w] = [row.left, row.wide * W];
      g.strokeStyle = row.back ? WARM : 'rgba(127, 227, 255, 0.6)';
      g.lineWidth = 3;
      g.strokeRect(x, row.top, w, row.high);
      say(row.value, x + w / 2, row.top + 54, 34, row.back ? WARM : '#ffffff', 600, SANS, w - 40);
    });
    g.textAlign = 'left';
  };
  const words = tex(canvasTexture(W, H, paint));
  words.anisotropy = 8;
  const repaint = () => {
    paint(words.image.getContext('2d'));
    words.needsUpdate = true;
  };
  const turn = by => {
    go(by);
    shownNow = (shownNow + by + projects.length) % projects.length;
    repaint();
  };
  document.fonts?.ready.then(repaint);
  const face = 0.012;
  const plane = new THREE.PlaneGeometry(WIDE, HIGH);
  const pane = new THREE.Mesh(plane, basic({ color: '#04080c', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
  pane.renderOrder = 16;
  const sheet = new THREE.Mesh(plane, basic({ ...glowParams, map: words, color: '#000000' }));
  sheet.position.z = face;
  root.add(pane, sheet);
  const { rows, whole, hover, update: glow } = buildRows(kit, root, list, { WIDE, HIGH, W, H, face });
  sheet.renderOrder = 18;
  root.children.forEach(o => o.renderOrder || (o.renderOrder = 17));
  root.visible = false;
  let open = false;
  let shown = 0;
  return {
    root,
    rows,
    whole,
    hover,
    face,
    size: [WIDE, HIGH],
    gone: 0, // how far what it takes the place of has gone (0…1)
    get isOpen() {
      return open;
    },
    show(i) {
      shownNow = i;
    },
    open(on) {
      if (on) repaint();
      else hover(-1);
      open = on;
    },
    update(dt) {
      if (shown === (open ? 1 : 0) && !open) return;
      shown = Math.min(1, Math.max(0, shown + (open ? dt / 0.8 : -dt / 0.6)));
      this.gone = ease(Math.min(1, shown * 2));
      const much = ease(Math.max(0, shown * 2 - 1));
      root.visible = much > 0;
      root.rotation.y = (much - 1) * (Math.PI / 2);
      pane.material.opacity = 0.93 * much;
      sheet.material.color.setScalar(much);
      glow(dt, much);
    }
  };
}
