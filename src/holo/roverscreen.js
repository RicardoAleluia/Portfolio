import * as THREE from 'three';
import { profile } from '../content';
import { lang, locale, t } from '../i18n';
import { byTier } from '../lib/tier';
import { shrunk } from './kit';

// The page on the guide robot's tablet: how it is doing, a sign for the place, what it says, and the line of its round
// with a mark where it is. Few words, large: it is read from a couple of metres away.
const SANS = "'Space Grotesk', system-ui, sans-serif";
export const [PAGE_W, PAGE_H] = [1280, 800];
const PAD = 76;

const line = (g, ...points) => {
  g.beginPath();
  points.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y));
  g.stroke();
};
const box = (g, x, y, w, h, r = 6) => {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.stroke();
};
const ring = (g, x, y, rx, ry = rx) => {
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  g.stroke();
};
// Drawn round the origin, about 100 across.
const SIGNS = {
  bancada(g) {
    line(g, [-40, 46], [20, 46]);
    line(g, [-10, 46], [-10, 30]);
    ring(g, -10, 20, 10);
    line(g, [-16, 11], [-32, -20]);
    ring(g, -36, -28, 9);
    line(g, [-27, -31], [14, -42]);
    line(g, [14, -42], [30, -24]);
    line(g, [30, -24], [20, -10]);
    line(g, [30, -24], [44, -14]);
  },
  areas(g) {
    box(g, -46, -40, 40, 34);
    box(g, 6, -40, 40, 34);
    box(g, -46, 8, 40, 34);
    ring(g, 26, 25, 18);
  },
  projetos(g) {
    line(g, [0, -46], [32, -30], [32, 2], [0, 18], [-32, 2], [-32, -30], [0, -46]);
    line(g, [-32, -30], [0, -14], [32, -30]);
    line(g, [0, -14], [0, 18]);
    g.beginPath();
    g.ellipse(0, 34, 44, 12, 0, -0.35, Math.PI + 0.35);
    g.stroke();
  },
  servidores(g) {
    [-44, -14, 16].forEach(y => {
      box(g, -42, y, 84, 26);
      line(g, [-26, y + 13], [-18, y + 13]);
      line(g, [4, y + 13], [28, y + 13]);
    });
  },
  computador(g) {
    box(g, -48, -40, 96, 62);
    line(g, [0, 22], [0, 42]);
    line(g, [-24, 42], [24, 42]);
  },
  nucleo(g) {
    line(g, [0, -46], [0, 46]);
    [-28, 0, 28].forEach(y => ring(g, 0, y, 40, 10));
  },
  ola(g) {
    box(g, -46, -40, 92, 62, 18);
    line(g, [-14, 22], [-22, 42], [8, 22]);
    line(g, [-20, -18], [-20, -8]);
    line(g, [20, -18], [20, -8]);
  },
  contigo(g) {
    ring(g, 0, -22, 18);
    g.beginPath();
    g.arc(0, 44, 36, Math.PI, 0);
    g.stroke();
  },
  espera(g) {
    ring(g, 0, 0, 44);
    line(g, [-13, -18], [-13, 18]);
    line(g, [13, -18], [13, 18]);
  }
};

/** Returns { texture, show({ state, colour, sign, kicker, title, text, stops, at }) }; at: how far along the round (0…stops). */
export function buildRoverPage() {
  const canvas = document.createElement('canvas');
  const fine = byTier(1, 1, 0.6);
  [canvas.width, canvas.height] = [PAGE_W * fine, PAGE_H * fine];
  const g = canvas.getContext('2d');
  if (fine < 1) shrunk(g, fine);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  let drawn = '';
  let [checked, clock, written] = [0, '', false];
  const fit = (text, weight, size, width) => {
    do g.font = `${weight} ${size}px ${SANS}`;
    while (g.measureText(text).width > width && (size -= 4) > 40);
    return size;
  };
  const show = page => {
    const now = performance.now();
    if (now > checked) {
      checked = now + 1000;
      clock = new Date().toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit', timeZone: profile.timeZone });
      written = document.fonts?.check(`700 40px 'Space Grotesk'`);
    }
    const along = Math.round(page.at * 24) / 24;
    const key = [page.state, page.sign, page.kicker, page.title, page.text, along, clock, written, lang()].join('|');
    if (key === drawn) return;
    drawn = key;
    const right = PAGE_W - PAD;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#07090c';
    g.fillRect(0, 0, PAGE_W, PAGE_H);
    g.textBaseline = 'alphabetic';
    g.lineCap = g.lineJoin = 'round';
    // How it is doing, and the time.
    g.fillStyle = page.colour;
    g.beginPath();
    g.arc(PAD + 12, 92, 12, 0, Math.PI * 2);
    g.fill();
    g.font = `600 42px ${SANS}`;
    g.fillStyle = '#c3ccd6';
    g.textAlign = 'left';
    g.fillText(page.state, PAD + 44, 107);
    g.textAlign = 'right';
    g.fillText(clock, right, 107);
    g.textAlign = 'left';
    // The place: its sign on a tile, its name beside it.
    const TILE = 208;
    const top = 182;
    g.globalAlpha = 0.16;
    g.fillStyle = page.colour;
    g.beginPath();
    g.roundRect(PAD, top, TILE, TILE, 44);
    g.fill();
    g.globalAlpha = 1;
    g.save();
    g.translate(PAD + TILE / 2, top + TILE / 2);
    g.scale(1.22, 1.22);
    g.strokeStyle = page.colour;
    g.lineWidth = 6.5;
    SIGNS[page.sign]?.(g);
    g.restore();
    const x = PAD + TILE + 48;
    g.fillStyle = page.colour;
    g.font = `600 46px ${SANS}`;
    g.fillText(page.kicker, x, top + 62);
    g.fillStyle = '#ffffff';
    fit(page.title, 700, 124, right - x);
    g.fillText(page.title, x - 4, top + 176);
    // What it says.
    g.font = `500 60px ${SANS}`;
    g.fillStyle = '#dbe2ea';
    let [row, y] = ['', 492];
    t(page.text).split(' ').forEach(word => {
      if (row && g.measureText(`${row} ${word}`).width > right - PAD) (g.fillText(row, PAD, y), (row = word), (y += 78));
      else row = row ? `${row} ${word}` : word;
    });
    g.fillText(row, PAD, y);
    // Its round: a stop for each place, and where it is between them.
    const Y = 710;
    const spot = i => PAD + 12 + ((right - PAD - 24) * i) / (page.stops - 1);
    // (From the last stop it goes back to the first.)
    const here = along <= page.stops - 1 ? along : (page.stops - along) * (page.stops - 1);
    g.lineWidth = 6;
    g.strokeStyle = '#2b323b';
    line(g, [spot(0), Y], [spot(page.stops - 1), Y]);
    g.strokeStyle = page.colour;
    line(g, [spot(0), Y], [spot(here), Y]);
    for (let i = 0; i < page.stops; i++) {
      g.fillStyle = i <= here + 0.01 ? page.colour : '#07090c';
      g.strokeStyle = i <= here + 0.01 ? page.colour : '#48525e';
      g.beginPath();
      g.arc(spot(i), Y, 12, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }
    g.fillStyle = '#ffffff';
    g.strokeStyle = '#07090c';
    g.lineWidth = 8;
    g.beginPath();
    g.arc(spot(here), Y, 24, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    texture.needsUpdate = true;
  };
  return { texture, show };
}
