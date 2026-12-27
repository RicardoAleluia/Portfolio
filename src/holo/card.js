import * as THREE from 'three';
import { canvasTexture, glowParams } from './kit';
import { buildRows } from './rows';
import { t } from '../i18n';

// A card of light that says what a thing in the room stands for. Clicked, the thing turns edge on and comes round as
// the card, which the visitor leans in to: a few words, what goes with it, links to click. Metres; the origin is the
// card's middle, and it faces +z.
const MONO = "'JetBrains Mono', ui-monospace, monospace";
const SANS = "'Space Grotesk', system-ui, sans-serif";
const EDGE = 96;
const PX = 2000; // (its picture: pixels to a metre)
const LOOKS = {
  amber: { main: '#ff9a3c', line: 'rgba(255, 154, 60, 0.4)', warm: '#ffc88a', light: '#4c2608', pane: '#0a0806' },
  cyan: { main: '#7fe3ff', line: 'rgba(127, 227, 255, 0.35)', warm: '#ffc88a', light: '#0d3a4c', pane: '#05090c' }
};
const SOFT = '#b4babf';
const ease = t => t * t * (3 - 2 * t);

// card: { title, kicker, summary, details, does (a list, under its own heading), tags, links: [{ id, label, value, href }] }; mark: a texture drawn beside
// the title.
export function buildCard(kit, parent, card, { look = 'cyan', size = [0.62, 0.84], mark = null } = {}) {
  const { basic, tex } = kit;
  const { main, line, warm, light, pane: dark } = LOOKS[look];
  const [WIDE, HIGH] = size;
  const [W, H] = [WIDE * PX, HIGH * PX];
  const root = new THREE.Group();
  parent.add(root);
  const links = card.links ?? [];
  const list = [
    ...links.map((link, i) => ({ ...link, top: H - 240 - (links.length - i) * 170, high: 160 })),
    { id: 'voltar', value: 'Voltar à sala', back: true, top: H - 194, high: 116, wide: 0.4 }
  ];
  const paint = g => {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#000';
    g.fillRect(0, 0, W, H);
    g.textAlign = 'left';
    g.textBaseline = 'alphabetic';
    const say = (text, x, y, size, colour, weight = 500, font = SANS) => {
      g.font = `${weight} ${size}px ${font}`;
      g.fillStyle = colour;
      g.fillText(text, x, y);
    };
    // As many lines as it takes; returns where the next would stand.
    const tell = (text, y, size, colour, weight, step) => {
      g.font = `${weight} ${size}px ${SANS}`;
      let row = '';
      t(text).split(' ').forEach(word => {
        if (row && g.measureText(`${row} ${word}`).width > W - EDGE * 2) (say(row, EDGE, y, size, colour, weight), (y += step), (row = word));
        else row = row ? `${row} ${word}` : word;
      });
      say(row, EDGE, y, size, colour, weight);
      return y + step;
    };
    // The card's edge: a thin line, heavier at its corners.
    g.strokeStyle = line;
    g.lineWidth = 3;
    g.strokeRect(20, 20, W - 40, H - 40);
    g.strokeStyle = main;
    g.lineWidth = 8;
    [[20, 20, 1, 1], [W - 20, 20, -1, 1], [20, H - 20, 1, -1], [W - 20, H - 20, -1, -1]].forEach(([x, y, a, b]) => {
      g.beginPath();
      g.moveTo(x + a * 70, y);
      g.lineTo(x, y);
      g.lineTo(x, y + b * 70);
      g.stroke();
    });
    const logo = mark?.image;
    const x0 = mark ? EDGE + 166 : EDGE;
    if (logo?.width) g.drawImage(logo, EDGE, 92, (170 * logo.width) / logo.height, 170);
    say(card.kicker, x0 + (mark ? 4 : 0), mark ? 256 : 126, 34, mark ? SOFT : main, 500, MONO);
    say(card.title, x0, mark ? 200 : 228, mark ? 120 : 96, '#ffffff', 600);
    let y = tell(card.summary, mark ? 396 : 330, 58, '#ffffff', 600, 72) + 14;
    card.details.forEach(text => (y = tell(text, y, 42, '#d9dee1', 400, 58) + 12));
    if (card.does) {
      y += 26;
      say('O QUE FAÇO', EDGE, y, 32, main, 500, MONO);
      y += 62;
      card.does.forEach(text => {
        g.fillStyle = main;
        g.fillRect(EDGE, y - 21, 14, 14);
        g.font = `500 42px ${SANS}`;
        say(text, EDGE + 40, y, Math.min(42, (42 * (W - EDGE * 2 - 40)) / g.measureText(text).width), '#ffffff');
        y += 62;
      });
      y += 22;
      say('COM', EDGE, y, 32, main, 500, MONO);
      tell(card.tags.join(' · '), y + 54, 36, warm, 500, 50);
    } else {
      y += 42;
      const half = Math.ceil(card.tags.length / 2);
      card.tags.forEach((tag, i) => {
        const [x, ty] = [EDGE + (i < half ? 0 : (W - EDGE * 2) / 2 + 10), y + (i % half) * 60];
        g.fillStyle = main;
        g.fillRect(x, ty - 20, 12, 12);
        say(tag, x + 32, ty, 36, warm);
      });
    }
    g.lineCap = g.lineJoin = 'round';
    list.forEach(row => {
      const middle = row.top + row.high / 2;
      if (row.back) {
        const wide = row.wide * W;
        g.strokeStyle = warm;
        g.lineWidth = 4;
        g.strokeRect((W - wide) / 2, row.top, wide, row.high);
        g.textAlign = 'center';
        say(row.value, W / 2, middle + 14, 42, warm, 600);
        g.textAlign = 'left';
        return;
      }
      g.fillStyle = line;
      g.fillRect(EDGE, row.top - 1, W - EDGE * 2, 2);
      say(row.label, EDGE, middle - 18, 34, main);
      say(row.value, EDGE, middle + 40, 52, '#ffffff');
      g.strokeStyle = main;
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(W - EDGE - 44, middle + 24);
      g.lineTo(W - EDGE, middle - 20);
      g.moveTo(W - EDGE - 34, middle - 20);
      g.lineTo(W - EDGE, middle - 20);
      g.lineTo(W - EDGE, middle + 14);
      g.stroke();
    });
  };
  const face = 0.012;
  const words = tex(canvasTexture(W, H, paint));
  const repaint = () => {
    paint(words.image.getContext('2d'));
    words.needsUpdate = true;
  };
  document.fonts?.ready.then(repaint);
  const plane = new THREE.PlaneGeometry(WIDE, HIGH);
  // (A smoked pane keeps the words readable on the pale wall.)
  const pane = new THREE.Mesh(plane, basic({ color: dark, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
  pane.renderOrder = 6;
  const sheet = new THREE.Mesh(plane, basic({ ...glowParams, map: words, color: '#000000' }));
  sheet.position.z = face;
  root.add(pane, sheet);
  const { rows, whole, hover, update: glow } = buildRows(kit, root, list, { WIDE, HIGH, W, H, face, light });
  sheet.renderOrder = 8;
  root.children.forEach(o => o.renderOrder || (o.renderOrder = 7));
  root.visible = false;
  let open = false;
  let shown = 0;
  const state = {
    root,
    rows,
    whole,
    hover,
    face,
    size,
    gone: 0, // how far the thing it takes the place of has turned edge on (0…1); past that it is not to be seen
    get up() {
      return shown >= 0.5;
    },
    open(on) {
      if (on) repaint();
      else hover(-1);
      open = on;
    },
    update(dt) {
      if (shown === (open ? 1 : 0) && !open) return;
      shown = Math.min(1, Math.max(0, shown + (open ? dt / 0.75 : -dt / 0.6)));
      state.gone = ease(Math.min(1, shown * 2));
      const much = ease(Math.max(0, shown * 2 - 1));
      root.visible = much > 0;
      root.rotation.y = (much - 1) * (Math.PI / 2);
      pane.material.opacity = 0.88 * much;
      sheet.material.color.setScalar(much);
      glow(dt, much);
    }
  };
  return state;
}
