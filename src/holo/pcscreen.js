import * as THREE from 'three';
import { profile } from '../content';
import { iconUrl, signUrl } from '../pc/icons';
import { CELL, GAP, getLook, ICON, onLook, ON_DESKTOP, picture, PINNED, SEARCH, TASKBAR, TRAY, wallpaperOf, WALLPAPERS } from '../pc/look';
import { focusDistance } from './pcView';
import { locale, onLang } from '../i18n';
import { byTier } from '../lib/tier';

// Main screen: Ricardo's desktop at rest, a copy of HoloDesktop's (same wallpaper, icons, fonts and taskbar, at the
// same CSS pixel positions), laid along the curved glass at the size it has from where the camera stops to use the
// PC, so that when the live desktop is laid over it on arrival nothing moves.
const FONT = "'Segoe UI', system-ui, sans-serif";

// Text on its baseline as CSS places it in a line box `lineHeight` tall whose top is at `top`
// (half the leading above the font's ascent, half below its descent).
const fillLine = (g, text, x, top, lineHeight, maxWidth) => {
  const m = g.measureText(text);
  g.textBaseline = 'alphabetic';
  g.fillText(text, x, top + (lineHeight - m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 + m.fontBoundingBoxAscent, maxWidth);
};

const COLOURS = {
  escuro: { bar: 'rgba(22, 26, 34, 0.86)', edge: 'rgba(255, 255, 255, 0.08)', text: '#ffffff', box: 'rgba(255, 255, 255, 0.08)', soft: '#b9c1ca' },
  claro: { bar: 'rgba(238, 242, 247, 0.9)', edge: 'rgba(0, 0, 0, 0.1)', text: '#1b2027', box: 'rgba(255, 255, 255, 0.75)', soft: '#4d5865' }
};
const signsFor = theme => ['search', 'wifi', 'sound'].map(name => signUrl(name, name === 'search' ? COLOURS[theme].soft : COLOURS[theme].text));

// The desktop (HoloDesktop's .desk-screen) at W × H CSS pixels; `have`: its pictures by address.
const drawDesktop = (g, W, H, { theme, wallpaper }, have) => {
  const c = COLOURS[theme] ?? COLOURS.escuro;
  g.fillStyle = '#0b1420';
  g.fillRect(0, 0, W, H);
  const wall = have.get(wallpaperOf(wallpaper).src) ?? have.get(WALLPAPERS[0].src);
  if (wall) {
    const k = Math.max(W / wall.width, H / wall.height);
    g.imageSmoothingQuality = 'high';
    g.drawImage(wall, (W - wall.width * k) / 2, (H - wall.height * k) / 2, wall.width * k, wall.height * k);
  }
  const put = (src, x, y, size) => have.get(src) && g.drawImage(have.get(src), x, y, size, size);

  // Icons, in columns.
  const rows = Math.max(1, Math.floor((H - TASKBAR - ICON.top * 2 + ICON.gap) / (ICON.high + ICON.gap)));
  g.textAlign = 'center';
  ON_DESKTOP.forEach(([, icon, label], i) => {
    const x = ICON.left + Math.floor(i / rows) * (ICON.wide + ICON.gap);
    const y = ICON.top + (i % rows) * (ICON.high + ICON.gap);
    put(iconUrl(icon), x + (ICON.wide - ICON.size) / 2, y + ICON.down, ICON.size);
    g.font = `400 12px ${FONT}`;
    g.shadowColor = 'rgba(0, 0, 0, 0.85)';
    g.shadowBlur = 3;
    g.shadowOffsetY = 1;
    g.fillStyle = '#ffffff';
    fillLine(g, label, x + ICON.wide / 2, y + ICON.down + ICON.size + 5, 15, 84);
    g.shadowColor = 'transparent';
    g.shadowBlur = g.shadowOffsetY = 0;
  });

  // Taskbar: start, search and the pinned programs in the middle; signs and clock on the right.
  const top = H - TASKBAR;
  g.fillStyle = c.bar;
  g.fillRect(0, top, W, TASKBAR);
  g.fillStyle = c.edge;
  g.fillRect(0, top, W, 1);
  const [find, wifi, sound] = signsFor(theme);
  let x = (W - (CELL + GAP + SEARCH + PINNED.length * (CELL + GAP))) / 2;
  const middle = top + 0.5 + TASKBAR / 2;
  put(iconUrl('start'), x + (CELL - 26) / 2, middle - 13, 26);
  x += CELL + GAP;
  g.fillStyle = c.box;
  g.beginPath();
  g.roundRect(x, middle - 16, SEARCH, 32, 16);
  g.fill();
  put(find, x + 12, middle - 8, 16);
  g.font = `400 13px ${FONT}`;
  g.fillStyle = c.soft;
  g.textAlign = 'left';
  fillLine(g, 'Pesquisar', x + 36, middle - 10, 20);
  x += SEARCH + GAP;
  PINNED.forEach(app => {
    put(iconUrl(app), x + (CELL - 28) / 2, middle - 14, 28);
    x += CELL + GAP;
  });
  const clock = W - TRAY.pad - TRAY.clock;
  const signs = clock - TRAY.signs + (TRAY.signs - TRAY.sign * 2 - 12) / 2;
  put(wifi, signs, middle - TRAY.sign / 2, TRAY.sign);
  put(sound, signs + TRAY.sign + 12, middle - TRAY.sign / 2, TRAY.sign);
  const at = new Date();
  const zone = { timeZone: profile.timeZone };
  g.fillStyle = c.text;
  g.font = `400 12px ${FONT}`;
  g.textAlign = 'right';
  fillLine(g, at.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit', ...zone }), W - TRAY.pad - 10, middle - 16, 16);
  fillLine(g, at.toLocaleDateString(locale(), { day: '2-digit', month: '2-digit', year: 'numeric', ...zone }), W - TRAY.pad - 10, middle, 16);
};

// The ultrawide's screen texture. paint({ width, height, f, scale }) draws it for a window of that
// size, the eye's focal distance f and the setup's scale.
export const makeDesktopScreen = (screenW, screenH, curve) => {
  const TW = byTier(2560, 2560, 1280);
  const TH = Math.round((TW * screenH) / screenW);
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [TW, TH];
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const out = canvas.getContext('2d');
  out.fillStyle = '#0b1420';
  out.fillRect(0, 0, TW, TH);
  let last = null;
  const have = new Map();
  const fetchAll = async () => {
    const { theme, wallpaper } = getLook();
    const want = [WALLPAPERS[0].src, wallpaperOf(wallpaper).src, ...ON_DESKTOP.map(([, icon]) => iconUrl(icon)), ...['start', ...PINNED].map(iconUrl), ...signsFor(theme)];
    await Promise.all(want.map(async src => have.set(src, await picture(src))));
    if (last) paint(last);
  };
  const paint = view => {
    last = view;
    const { width: winW, height: winH, f, scale } = view;
    const w = screenW * scale;
    const h = screenH * scale;
    const R = curve * scale;
    const d = focusDistance({ width: w, height: h, curve: R }, winW / winH, f);
    // (The size, in CSS pixels, that it has at the middle of the screen: see placeScreen in HoloScene.)
    const H = Math.round(((h * f) / d) * winH);
    const W = Math.round((H * w) / h / 12) * 12;
    out.setTransform(TW / W, 0, 0, TH / H, 0, 0);
    drawDesktop(out, W, H, getLook(), have);
    texture.needsUpdate = true;
  };
  fetchAll();
  onLook(fetchAll);
  onLang(() => last && paint(last));
  return { texture, paint };
};
