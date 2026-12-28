import * as THREE from 'three';
import { profile, sections } from '../content';
import { getLook, onLook, picture, wallpaperOf, WALLPAPERS } from '../pc/look';
import { iconUrl } from '../pc/icons';
import { allSkills, SKILLS, STUDIES } from '../skills';
import { DEMOS } from './studies';
import { locale, onLang, t, verbatim } from '../i18n';
import { byTier } from '../lib/tier';

// The desk's side screens: more of the same computer (its wallpaper, its theme), each with one program open. On the left
// what Ricardo studied, each subject explained by a small animation; on the right all that they can do, each to be
// clicked for more. They are drawn on a canvas and used on the monitor itself: `touch` takes the pointer.
const SANS = "'Space Grotesk', 'Segoe UI', system-ui, sans-serif";
const TEXT = "'Segoe UI', system-ui, sans-serif";
const MONO = "'JetBrains Mono', ui-monospace, Consolas, monospace";
const [W, H] = [1920, 1140];
const SHARP = 1.25;
const FAR = byTier(SHARP, SHARP, 0.5); // (a phone, short of memory, has it painted that finely only while it is leant in to)
const BAR = 52;
const WIN = { x: 40, y: 36, w: W - 80, h: H - BAR - 68 };

const THEMES = {
  escuro: { window: '#151a22', side: '#0f141b', raised: '#232b37', sunk: 'rgba(255,255,255,0.045)', text: '#f3f6f9', soft: '#a9b5c1', line: 'rgba(255,255,255,0.16)', edge: 'rgba(255,255,255,0.13)', hover: 'rgba(255,255,255,0.075)', accent: '#4aa8ff', onAccent: '#04121f', warm: '#ffb454', good: '#5fd99a', code: '#0b0f15', bar: 'rgba(22,26,34,0.86)', barText: '#ffffff', words: '#8fc7ff', quotes: '#ffc98a', rest: '#dbe4ec' },
  claro: { window: '#f8fafc', side: '#eaeff4', raised: '#ffffff', sunk: 'rgba(20,40,60,0.06)', text: '#151b22', soft: '#4d5a67', line: 'rgba(20,40,60,0.22)', edge: 'rgba(20,40,60,0.18)', hover: 'rgba(20,40,60,0.075)', accent: '#1769d2', onAccent: '#ffffff', warm: '#b75a00', good: '#14804a', code: '#17202b', bar: 'rgba(238,242,247,0.9)', barText: '#1b2027', words: '#8fc7ff', quotes: '#ffc98a', rest: '#dbe4ec' }
};
const KEYWORDS = /^(const|let|type|function|return|export|default|async|await|new|public|record|int|while|if|else|for|var|void|float|vec4|SELECT|FROM|JOIN|ON|GROUP|ORDER|BY|DESC|SUM|AS|CREATE|TABLE|PRIMARY|KEY|REFERENCES|NOT|NULL|WORKDIR|COPY|RUN|CMD|POST|in|print)$/;

const tools = (g, c) => {
  const box = (x, y, w, h, r, fill, edge) => {
    g.beginPath();
    g.roundRect(x, y, w, h, r);
    if (fill) (g.fillStyle = fill), g.fill();
    if (edge) (g.strokeStyle = edge), (g.lineWidth = 2), g.stroke();
  };
  const say = (text, x, y, size, colour, weight = 400, align = 'left', most = 0, font = TEXT) => {
    g.font = `${weight} ${size}px ${font}`;
    const wide = g.measureText(text).width;
    if (most && wide > most) g.font = `${weight} ${(size * most) / wide}px ${font}`;
    g.fillStyle = colour;
    g.textAlign = align;
    g.fillText(text, x, y);
    return Math.min(wide, most || wide);
  };
  // Returns where the next line would stand.
  const wrap = (text, x, y, width, size, colour, step = 1.42) => {
    g.font = `400 ${size}px ${TEXT}`;
    let line = '';
    t(text).split(' ').forEach(word => {
      if (line && g.measureText(`${line} ${word}`).width > width) {
        say(line, x, y, size, colour);
        y += size * step;
        line = word;
      } else line = line ? `${line} ${word}` : word;
    });
    say(line, x, y, size, colour);
    return y + size * step;
  };
  const code = (text, x, y, size, step, plain = c.text) => {
    g.font = `400 ${size}px ${MONO}`;
    const wide = g.measureText('0').width;
    text.split('\n').forEach((line, i) => {
      let at = 0;
      line.split(/('[^']*'|"[^"]*"|\w+)/).forEach(part => {
        say(part, x + at * wide, y + i * step, size, /^['"]/.test(part) ? (plain === c.text ? c.warm : c.quotes) : KEYWORDS.test(part) ? (plain === c.text ? c.accent : c.words) : plain, 400, 'left', 0, MONO);
        at += part.length;
      });
    });
  };
  return { box, say, wrap, code };
};

// --- Left: the degree ------------------------------------------------------------------------------------------
const degree = (g, c, ui) => {
  const { box, say, wrap, code } = tools(g, c);
  const { title, items: [course] } = sections.find(s => s.id === 'ualg');
  const [from, to] = course.meta.match(/\d{4}/g);
  const SIDE = 600;
  box(WIN.x, WIN.y, WIN.w, WIN.h, 18, c.window);
  g.save();
  g.beginPath();
  g.roundRect(WIN.x, WIN.y, WIN.w, WIN.h, 18);
  g.clip();
  g.fillStyle = c.side;
  g.fillRect(WIN.x, WIN.y, SIDE, WIN.h);
  g.restore();
  const X = WIN.x + 52;
  say(course.title, X - 2, WIN.y + 76, 52, c.text, 600, 'left', SIDE - 90, SANS);
  say(`${title}, ${from} – ${to}`, X, WIN.y + 118, 27, c.soft);
  let y = WIN.y + 150;
  STUDIES.forEach((s, i) => {
    if (s.gap) y += 18;
    const on = ui.at === i;
    if (on || ui.hot === i) box(WIN.x + 24, y, SIDE - 48, 45, 10, on ? c.accent : c.hover);
    say(s.name, X, y + 32, 28, on ? c.onAccent : c.text, on ? 600 : 400, 'left', SIDE - 100);
    ui.hit(i, WIN.x, y, SIDE, 47);
    y += 47;
  });
  // The subject: seen, then said.
  const s = STUDIES[ui.at];
  const { x, w } = degree.live;
  const wide = say(s.name, x + 40, WIN.y + 760, 52, c.text, 600, 'left', 0, SANS);
  wrap(s.about, x + 40, WIN.y + 822, w - 80, 33, c.soft);
  say(s.with, x + w - 40, WIN.y + 758, 29, c.accent, 600, 'right', w - 120 - wide);
};
// Where the subject's animation goes: a picture of its own, so that only it is painted and sent again while it moves.
degree.live = { x: WIN.x + 648, y: WIN.y + 40, w: WIN.w - 696, h: 640 };
degree.move = (g, c, ui) => {
  const { box, say, code } = tools(g, c);
  const { w, h } = degree.live;
  g.globalAlpha = 1;
  g.fillStyle = c.window;
  g.fillRect(0, 0, w, h);
  g.globalAlpha = ui.come;
  g.save();
  DEMOS[STUDIES[ui.at].demo](g, ui.since, c, { W: w, H: h, box, say, code });
  g.restore();
};

// --- Right: all that Ricardo can do ------------------------------------------------------------------------------
const COLUMNS = [['Interfaces', '3D', 'Ferramentas de IA'], ['Servidor', 'Dados', 'Sistemas'], ['IA e automação', 'Segurança', 'Produto']];
const abilities = (g, c, ui) => {
  const { box, say, wrap, code } = tools(g, c);
  const SIDE = 690;
  const x1 = WIN.x + WIN.w - SIDE;
  box(WIN.x, WIN.y, WIN.w, WIN.h, 18, c.window);
  g.save();
  g.beginPath();
  g.roundRect(WIN.x, WIN.y, WIN.w, WIN.h, 18);
  g.clip();
  g.fillStyle = c.side;
  g.fillRect(x1, WIN.y, SIDE, WIN.h);
  g.restore();
  say('Competências', WIN.x + 44, WIN.y + 86, 60, c.text, 600, 'left', 0, SANS);
  const now = allSkills[ui.at];
  const widths = [272, 272, 498];
  let x = WIN.x + 24;
  COLUMNS.forEach((groups, k) => {
    let y = WIN.y + 146;
    groups.forEach(name => {
      say(name, x + 20, y, 27, c.soft);
      y += 16;
      SKILLS.find(s => s.group === name).items.forEach(item => {
        const i = allSkills.findIndex(s => s.name === item.name);
        const on = ui.at === i;
        if (on || ui.hot === i) box(x + 2, y + 1, widths[k] - 14, 42, 9, on ? c.accent : c.hover);
        say(item.name, x + 20, y + 32, 29, on ? c.onAccent : c.text, on ? 600 : 400, 'left', widths[k] - 50);
        ui.hit(i, x, y, widths[k], 44);
        y += 44;
      });
      y += 40;
    });
    x += widths[k] + 18;
  });
  // The one chosen.
  g.globalAlpha = ui.come;
  const [px, pw] = [x1 + 48 + 18 * (1 - ui.come), SIDE - 92];
  say(now.group, px, WIN.y + 78, 27, c.soft);
  // (A long name: a smaller letter.)
  say(now.name, px - 3, WIN.y + 146, 66, c.text, 600, 'left', pw, SANS);
  let y = wrap(now.about, px, WIN.y + 204, pw, 31, c.text) + 6;
  if (now.code) {
    const lines = now.code.split('\n');
    const size = Math.min(24, (pw - 56) / (0.6 * Math.max(...lines.map(l => l.length))));
    const step = 33;
    box(px, y - 18, pw, lines.length * step + 40, 14, c.code);
    // (Code is code.)
    verbatim(() => code(now.code, px + 28, y + 26, size, step, c.rest));
    y += lines.length * step + 76;
  } else y += 40;
  say('O que faço com isto', px, y, 27, c.soft);
  if (now.group !== 'Interfaces' && !now.code) y += 4;
  now.does.forEach((text, i) => {
    g.fillStyle = c.accent;
    g.beginPath();
    g.arc(px + 7, y + 41 + i * 46, 5, 0, Math.PI * 2);
    g.fill();
    say(text, px + 30, y + 51 + i * 46, 30, c.text, 400, 'left', pw - 30);
  });
  g.globalAlpha = 1;
};

const PAGES = { formacao: { draw: degree, icon: 'resume', many: STUDIES.length, first: STUDIES.findIndex(s => s.demo === 'learn') }, competencias: { draw: abilities, icon: 'code', many: allSkills.length } };
PAGES.competencias.first = allSkills.findIndex(s => s.name === 'React');

/** One side screen: { texture, live: { texture, x, y, w, h } (0..1 of it, from its top left) or null, attend(on), touch(kind, u, v), update(time) }. */
export function sideScreen(kind) {
  const page = PAGES[kind];
  const canvas = document.createElement('canvas');
  let fine = FAR;
  [canvas.width, canvas.height] = [W * fine, H * fine];
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 16;
  const g = canvas.getContext('2d');
  // The part that moves (painted at the laid-out size: enough for how large it is ever seen).
  const { live: spot, move } = page.draw;
  const small = spot && document.createElement('canvas');
  if (spot) [small.width, small.height] = [spot.w, spot.h];
  const live = spot && { texture: new THREE.CanvasTexture(small), x: spot.x / W, y: spot.y / H, w: spot.w / W, h: spot.h / H };
  if (live) Object.assign(live.texture, { colorSpace: THREE.SRGBColorSpace, anisotropy: 8 });
  const lg = small?.getContext('2d');
  const have = new Map();
  let hits = [];
  const ui = { at: page.first ?? 0, hot: null, come: 1, since: 4.2, hit: (id, x, y, w, h, to = id) => hits.push({ id, x, y, w, h, to }) };
  let bare = true; // (what lies under it has to be painted anew)
  let [stale, attended, last, minute] = [true, false, 0, -1];
  // What lies under the program: wallpaper, the window's shadow, the taskbar. Painted once for all its pictures.
  const under = document.createElement('canvas');
  [under.width, under.height] = [canvas.width, canvas.height];
  const paintUnder = c => {
    const { wallpaper } = getLook();
    const g = under.getContext('2d');
    g.setTransform(fine, 0, 0, fine, 0, 0);
    g.fillStyle = '#0b1420';
    g.fillRect(0, 0, W, H);
    const wall = have.get(wallpaperOf(wallpaper).src) ?? have.get(WALLPAPERS[0].src);
    if (wall) {
      const k = Math.max(W / wall.width, H / wall.height);
      g.imageSmoothingQuality = 'high';
      g.drawImage(wall, (W - wall.width * k) / 2, (H - wall.height * k) / 2, wall.width * k, wall.height * k);
    }
    g.shadowColor = 'rgba(0,0,0,0.5)';
    g.shadowBlur = 40;
    g.shadowOffsetY = 12;
    g.fillStyle = c.window;
    g.beginPath();
    g.roundRect(WIN.x, WIN.y, WIN.w, WIN.h, 18);
    g.fill();
    g.shadowColor = 'transparent';
    g.shadowBlur = g.shadowOffsetY = 0;
    // The taskbar goes on over here.
    g.fillStyle = c.bar;
    g.fillRect(0, H - BAR, W, BAR);
    const icon = have.get(iconUrl(page.icon));
    if (icon) g.drawImage(icon, W / 2 - 17, H - BAR + 7, 34, 34);
    g.fillStyle = c.accent;
    g.fillRect(W / 2 - 11, H - 5, 22, 4);
    const { say } = tools(g, c);
    say(new Date().toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit', timeZone: profile.timeZone }), W - 26, H - 17, 25, c.barText, 400, 'right');
  };
  const paint = () => {
    const c = THEMES[getLook().theme] ?? THEMES.escuro;
    if (bare) paintUnder(c);
    [bare, stale, hits] = [false, false, []];
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(under, 0, 0);
    g.setTransform(fine, 0, 0, fine, 0, 0);
    page.draw(g, c, ui);
    texture.needsUpdate = true;
    paintLive();
  };
  const paintLive = () => {
    if (!live) return;
    move(lg, THEMES[getLook().theme] ?? THEMES.escuro, ui);
    live.texture.needsUpdate = true;
  };
  const fetchAll = async () => {
    const want = [WALLPAPERS[0].src, wallpaperOf(getLook().wallpaper).src, iconUrl(page.icon)];
    await Promise.all(want.map(async src => have.has(src) || have.set(src, await picture(src))));
    stale = bare = true;
  };
  const choose = i => {
    if (i === ui.at) return;
    Object.assign(ui, { at: i, come: 0, since: 0 });
    stale = true;
  };
  paint();
  fetchAll();
  onLang(() => (stale = bare = true));
  document.fonts?.load(`600 90px 'Space Grotesk'`).then(() => (stale = bare = true));
  onLook(fetchAll);
  return {
    texture,
    live,
    attend(on) {
      if (on === attended) return;
      attended = on;
      if (!on) ui.hot = null;
      stale = true;
      const wanted = on ? SHARP : FAR;
      if (wanted === fine) return;
      fine = wanted;
      [canvas, under].forEach(c => ([c.width, c.height] = [W * fine, H * fine]));
      texture.dispose(); // (the card makes room for one of another size)
      bare = true;
    },
    // 'move' and 'press' at (u, v) of the picture; 'up' and 'down' from the keyboard. Returns 'hot' (something to press), 'on'
    // (on the program) or null (only wallpaper there).
    touch(what, u, v) {
      if (what === 'up' || what === 'down') {
        choose((ui.at + (what === 'down' ? 1 : page.many - 1)) % page.many);
        return 'on';
      }
      const [x, y] = [u * W, (1 - v) * H];
      // (What was drawn last lies on top.)
      const hit = hits.findLast(h => x >= h.x && x < h.x + h.w && y >= h.y && y < h.y + h.h);
      if ((hit?.id ?? null) !== ui.hot) (ui.hot = hit?.id ?? null), (stale = true);
      if (what === 'press' && hit) choose(hit.to);
      return hit ? 'hot' : x > WIN.x && x < WIN.x + WIN.w && y > WIN.y && y < WIN.y + WIN.h ? 'on' : null;
    },
    update(time) {
      const dt = Math.min(0.1, Math.max(0, time - last));
      const now = Math.floor(Date.now() / 60000);
      if (now !== minute) (minute = now), (stale = bare = true);
      const busy = attended && (live || ui.come < 1);
      // (An animation at 24 pictures a second, and only while it is being looked at.)
      if (!stale && (!busy || dt < 1 / 25)) return;
      last = time;
      if (attended) (ui.come = Math.min(1, ui.come + dt / 0.22)), (ui.since += dt);
      if (stale || !live) paint();
      else paintLive();
    }
  };
}
